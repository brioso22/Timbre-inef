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
    const { ALARMS, ...rest } = parseStatus(line);
    const isStatus = Object.keys(rest).length > 0 || ALARMS;
    // STATUS completo reemplaza el estado (evita datos viejos, p. ej. señal tras perder Wi-Fi).
    if (line.startsWith('OK|STATUS')) setSt(rest);
    else if (Object.keys(rest).length) setSt((prev) => ({ ...prev, ...rest }));
    if (ALARMS) storeAlarms(ALARMS); // el ESP32 manda la lista real de horarios
    if (isStatus) return setLast('Estado actualizado');
    const [kind, code] = line.split('|');
    if (kind === 'ERR') { setLast('Error: ' + (ERR_TXT[code] || code)); say(ERR_TXT[code] || line); }
    else setLast(OK_TXT[code] || line);
  }

  async function disconnect() {
    const l = link.current;
    link.current = null;
    setConnected(false);
    await l?.stop();
  }

  async function connect() {
    setBusy(true);
    try {
      link.current = await connectTimbre(onLine, () => { setLast('Bluetooth desconectado'); disconnect(); });
      setConnected(true);
      setTimeout(refresh, 400);
    } catch (e) {
      say(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function send(cmd) {
    if (!link.current) { say('Primero pulsa "Conectar BT" en Inicio.'); return false; }
    try { await link.current.write(cmd); return true; }
    catch { say('Se perdió la conexión Bluetooth.'); disconnect(); return false; }
  }

  const P = () => pinRef.current;
  const refresh = () => send(CMD.status(P()));
  const later = (ms = 700) => setTimeout(refresh, ms);
  const run = async (cmd, ms) => { if (await send(cmd)) later(ms); };

  // --- Control manual y hora ---
  const on = () => run(CMD.on());
  const off = () => run(CMD.off());
  const testPulse = (sec) => run(CMD.testPulse(P(), sec));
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
    setTimeout(() => send(CMD.syncNtp(P())), 10000);
    later(15000);
  }
  const clearWifi = () => run(CMD.clearWifi(P()));

  return {
    connected, busy, pin, st, last, alarms, nets,
    connect, disconnect, refresh, on, off, testPulse, syncNtp, syncPhone,
    freeId, saveAlarm, delAlarm, setWifi, clearWifi, upsertNet, delNet, savePin,
  };
}
