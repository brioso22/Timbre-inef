// Estado y acciones del timbre: conexión BT, STATUS, horarios, Wi-Fi y PIN.
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectTimbre } from './bt';
import { load, save } from './storage';
import { CMD, DEFAULT_PIN, ERR_TXT, OK_TXT, MAX_ALARMS, byTime, parseStatus } from './protocol';

const say = (msg, title = 'Timbre') => Alert.alert(title, msg);

export default function useTimbre() {
  const link = useRef(null);
  const pinRef = useRef(DEFAULT_PIN);
  const pendingPin = useRef(null);   // PIN nuevo esperando OK|PIN_ACTUALIZADO
  const session = useRef({ at: 0, gotData: false, manual: false, retried: false });
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pin, setPinState] = useState(DEFAULT_PIN);
  const [st, setSt] = useState({});
  const [last, setLast] = useState('');
  const [alarms, setAlarms] = useState([]);
  const [nets, setNets] = useState([]); // [{ ssid, pass }] solo en este teléfono

  useEffect(() => {
    (async () => {
      // El PIN antiguo se guardaba como texto plano: no usar JSON.parse (perdería ceros a la izquierda).
      const p = await AsyncStorage.getItem('pin');
      if (p) setPin(p.startsWith('"') ? JSON.parse(p) : p);
      setAlarms(await load('alarms', []));
      setNets(await load('nets', []));
    })();
    return () => { link.current?.stop(); };
  }, []);

  const setPin = (p) => { pinRef.current = p; setPinState(p); };
  const savePin = (p) => {
    if (!p || p.includes('|')) return say('Escribe un PIN válido.');
    setPin(p); AsyncStorage.setItem('pin', p); say('PIN guardado en este teléfono.');
  };
  const storeAlarms = (l) => { setAlarms(l); save('alarms', l); };
  const storeNets = (l) => { setNets(l); save('nets', l); };

  function onLine(line) {
    if (!line) return;
    session.current.gotData = true;
    if (line === 'OK|PIN_ACTUALIZADO' && pendingPin.current) {
      setPin(pendingPin.current); AsyncStorage.setItem('pin', pendingPin.current); pendingPin.current = null;
    }
    const { ALARMS, ...rest } = parseStatus(line);
    const isStatus = Object.keys(rest).length > 0 || ALARMS;
    // STATUS completo reemplaza el estado (evita datos viejos, p. ej. señal tras perder Wi-Fi).
    if (line.startsWith('OK|STATUS')) setSt(rest);
    else if (Object.keys(rest).length) setSt((prev) => ({ ...prev, ...rest }));
    if (ALARMS) storeAlarms(ALARMS); // el ESP32 manda la lista real de horarios
    if (isStatus) return setLast('Estado actualizado');
    const [kind, code] = line.split('|');
    if (kind === 'ERR') {
      if (code?.startsWith('PIN_')) pendingPin.current = null;
      setLast('Error: ' + (ERR_TXT[code] || code)); say(ERR_TXT[code] || line);
    }
    else setLast(OK_TXT[code] || line);
  }

  async function disconnect(byUser = true) {
    if (byUser) session.current.manual = true;
    const l = link.current;
    link.current = null;
    setConnected(false);
    await l?.stop();
  }

  function onLost() {
    if (!link.current) return; // ya desconectado a propósito
    const s0 = session.current;
    disconnect(false);
    if (!s0.gotData && Date.now() - s0.at < 4000) {
      // El ESP32 corta al instante a los teléfonos no autorizados.
      setLast('Conexión rechazada por el timbre');
      say('El timbre rechazó este teléfono porque no fue emparejado con el pulsador.\n\n1. En Ajustes → Bluetooth del teléfono, olvida "Timbre-Escolar-BT".\n2. Mantén 3 s el pulsador del timbre (GPIO 4) hasta que el LED verde parpadee rápido.\n3. Vuelve a vincularlo con el PIN 2026 y pulsa "Conectar BT".', 'Teléfono no autorizado');
      return;
    }
    setLast('Bluetooth desconectado');
    if (!s0.manual && !s0.retried) { // un reintento automático si se cortó solo
      setLast('Bluetooth desconectado, reconectando…');
      setTimeout(() => connect(true), 2500);
    }
  }

  async function connect(isRetry = false) {
    if (busy || link.current) return;
    setBusy(true);
    try {
      session.current = { at: Date.now(), gotData: false, manual: false, retried: isRetry === true };
      link.current = await connectTimbre(onLine, onLost);
      setConnected(true);
      setLast('Conectado');
      setTimeout(() => refresh(true), 400);
    } catch (e) {
      if (isRetry === true) setLast('No se pudo reconectar. Pulsa "Conectar BT".');
      else say(e.message);
    } finally {
      setBusy(false);
    }
  }

  // quiet: no molestar con avisos (p. ej. refrescos programados tras desconectarse).
  async function send(cmd, quiet = false) {
    if (!link.current) { if (!quiet) say('Primero pulsa "Conectar BT" en Inicio.'); return false; }
    try { await link.current.write(cmd); return true; }
    catch { onLost(); return false; } // misma lógica que un corte: aviso, rechazo o reconexión
  }

  const P = () => pinRef.current;
  const refresh = (quiet = false) => send(CMD.status(P()), quiet === true);
  const later = (ms = 700) => setTimeout(() => refresh(true), ms);
  const run = async (cmd, ms) => { if (await send(cmd)) later(ms); };

  // --- Control manual y hora ---
  const on = () => run(CMD.on());
  const off = () => run(CMD.off());
  const testPulse = async (sec) => { if (await send(CMD.testPulse(P(), sec))) { later(500); later(sec * 1000 + 900); } };
  const syncNtp = () => run(CMD.syncNtp(P()), 3000);
  const syncPhone = () => run(CMD.setTime(P()));

  // --- Horarios ---
  const freeId = () => [...Array(MAX_ALARMS).keys()].find((i) => !alarms.some((a) => a.id === i));
  async function saveAlarm(a) {
    if (!(await send(CMD.setAlarm(P(), a)))) return false;
    storeAlarms([...alarms.filter((x) => x.id !== a.id), a].sort(byTime));
    later();
    return true;
  }
  async function delAlarm(id) {
    if (!(await send(CMD.delAlarm(P(), id)))) return;
    storeAlarms(alarms.filter((x) => x.id !== id));
    later();
  }

  // --- Wi-Fi ---
  const upsertNet = (ssid, pass) => storeNets([{ ssid, pass }, ...nets.filter((x) => x.ssid !== ssid)]);
  const delNet = (ssid) => storeNets(nets.filter((x) => x.ssid !== ssid));
  async function setWifi(ssid, pass) {
    if (!ssid) return say('Escribe el nombre de la red.');
    if (!(await send(CMD.setWifi(P(), ssid, pass)))) return;
    upsertNet(ssid, pass);
    say('Conectando el timbre a la red. En unos segundos se pedirá la hora por Internet y se revisará el estado.', 'Wi-Fi');
    setTimeout(() => send(CMD.syncNtp(P()), true), 10000);
    later(15000);
  }
  const clearWifi = () => run(CMD.clearWifi(P()));

  // --- Seguridad ---
  async function changeDevicePin(np) {
    if (!/^\d{4,16}$/.test(np || '')) return say('El PIN nuevo debe tener de 4 a 16 números.');
    pendingPin.current = np;
    if (!(await send(CMD.setPin(P(), np)))) pendingPin.current = null;
  }
  const btReset = () => run(CMD.btReset(P()));

  return {
    connected, busy, pin, st, last, alarms, nets,
    connect, disconnect, refresh, on, off, testPulse, syncNtp, syncPhone,
    freeId, saveAlarm, delAlarm, setWifi, clearWifi, upsertNet, delNet, savePin, changeDevicePin, btReset,
  };
}
