// Estado y acciones del timbre: conexión BT, órdenes con PIN, STATUS, horarios, Wi-Fi y PIN.
// Cada orden se envía con la contraseña/PIN y se espera la respuesta del ESP32 (OK|… o ERR|…).
// Solo un OK cuenta como orden ejecutada; ERR|AUTH_INVALIDA o falta de respuesta se informan claramente.
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectTimbre } from './bt';
import { load, save } from './storage';
import { CMD, DEFAULT_PIN, ERR_TXT, OK_TXT, MAX_ALARMS, byTime, parseStatus, pinOk } from './protocol';

const TIMEOUT_MS = 6000;
const say = (msg, title = 'Timbre') => Alert.alert(title, msg);
const errText = (code) => ERR_TXT[code] || `El timbre respondió un error: ${code}`;

export default function useTimbre() {
  const link = useRef(null);
  const pinRef = useRef(DEFAULT_PIN);
  const pending = useRef(null);            // orden esperando respuesta { resolve }
  const queue = useRef(Promise.resolve()); // las órdenes van de una en una
  const session = useRef({ manual: false, retried: false });
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pin, setPinState] = useState(DEFAULT_PIN);
  const [st, setSt] = useState({});
  const [last, setLast] = useState('');
  const [alarms, setAlarms] = useState([]);
  const [nets, setNets] = useState([]); // [{ ssid, pass }] solo en este teléfono (AsyncStorage)

  useEffect(() => {
    (async () => {
      // El PIN se guarda como texto plano (no JSON) para no perder ceros a la izquierda.
      const p = await AsyncStorage.getItem('pin');
      if (p) setPin(p.startsWith('"') ? JSON.parse(p) : p);
      setAlarms(await load('alarms', []));
      setNets(await load('nets', []));
    })();
    return () => { link.current?.stop(); };
  }, []);

  const setPin = (p) => { pinRef.current = p; setPinState(p); };
  const P = () => pinRef.current;
  const storeAlarms = (l) => { setAlarms(l); save('alarms', l); };
  const storeNets = (l) => { setNets(l); save('nets', l); };

  // --- Recepción ---
  function onLine(line) {
    if (!line) return;
    if (line.startsWith('OK|STATUS')) {
      const { ALARMS, ...rest } = parseStatus(line);
      setSt(rest); // STATUS completo reemplaza el estado (sin datos viejos)
      if (ALARMS) storeAlarms(ALARMS); // lista real de horarios del ESP32
    }
    const [kind, code] = line.split('|');
    if (kind !== 'OK' && kind !== 'ERR') return;
    // Aviso espontáneo del ESP32 (no es respuesta a una orden).
    if (kind === 'ERR' && code === 'ALARMA_BLOQUEADA') { setLast(errText(code)); return; }
    pending.current?.resolve({ ok: kind === 'OK', code, line });
  }

  // --- Envío con espera de respuesta ---
  function request(cmd) {
    const run = () => new Promise((resolve) => {
      const l = link.current;
      if (!l) return resolve({ ok: false, code: 'SIN_CONEXION' });
      const timer = setTimeout(() => { pending.current = null; resolve({ ok: false, code: 'SIN_RESPUESTA' }); }, TIMEOUT_MS);
      pending.current = { resolve: (r) => { clearTimeout(timer); pending.current = null; resolve(r); } };
      l.write(cmd).catch(() => { pending.current?.resolve({ ok: false, code: 'SIN_CONEXION' }); onLost(); });
    });
    const p = queue.current.then(run, run);
    queue.current = p.catch(() => {});
    return p;
  }

  // Envía una orden y explica el resultado. Devuelve { ok, code } o null si no se pudo enviar.
  // opts.quiet: sin ventanas emergentes (refrescos automáticos). opts.refresh: ms para pedir STATUS después (false = no).
  async function act(cmd, { quiet = false, refresh = 700 } = {}) {
    if (!link.current) { if (!quiet) say('Primero pulsa "Conectar" en Inicio.'); return null; }
    if (!pinOk(P())) { if (!quiet) say(ERR_TXT.SIN_PIN, 'Contraseña'); return null; }
    const r = await request(cmd(P()));
    if (r.ok) {
      if (r.code !== 'STATUS') setLast(OK_TXT[r.code] || r.code);
      else setLast(`Estado actualizado ${new Date().toLocaleTimeString('es')}`);
      if (refresh !== false) later(refresh);
    } else if (r.code !== 'SIN_CONEXION' || !quiet) {
      const msg = r.code === 'SIN_CONEXION' ? 'Se perdió la conexión Bluetooth. La orden no se envió.' : errText(r.code);
      setLast((r.code === 'AUTH_INVALIDA' ? 'Contraseña inválida: ' : 'Error: ') + msg);
      if (!quiet || r.code === 'AUTH_INVALIDA') say(msg, r.code === 'AUTH_INVALIDA' ? 'Contraseña inválida' : 'Timbre');
    }
    return r;
  }

  const refresh = (quiet = false) => act(CMD.status, { quiet: quiet === true, refresh: false });
  const later = (ms = 700) => setTimeout(() => { if (link.current) refresh(true); }, ms);

  // --- Conexión ---
  async function disconnect(byUser = true) {
    if (byUser) session.current.manual = true;
    const l = link.current;
    link.current = null;
    pending.current?.resolve({ ok: false, code: 'SIN_CONEXION' });
    setConnected(false);
    await l?.stop();
  }

  function onLost() {
    if (!link.current) return; // ya desconectado a propósito
    const s0 = session.current;
    disconnect(false);
    if (!s0.manual && !s0.retried) { // un reintento automático si se cortó solo
      setLast('Bluetooth desconectado, reconectando…');
      setTimeout(() => connect(true), 2500);
    } else {
      setLast('Bluetooth desconectado');
    }
  }

  async function connect(isRetry = false) {
    if (busy || link.current) return;
    setBusy(true);
    try {
      session.current = { manual: false, retried: isRetry === true };
      link.current = await connectTimbre(onLine, onLost);
      setConnected(true);
      setLast('Conectado');
      // Primer STATUS: si la contraseña es incorrecta se avisa de inmediato.
      setTimeout(() => { if (link.current) refresh(false); }, 400);
    } catch (e) {
      if (isRetry === true) setLast('No se pudo reconectar. Pulsa "Conectar".');
      else say(e.message);
    } finally {
      setBusy(false);
    }
  }

  // --- Contraseña (PIN) ---
  async function savePin(p) {
    const v = (p || '').trim();
    if (!pinOk(v)) return say('La contraseña (PIN) debe tener de 4 a 16 números.', 'Contraseña');
    setPin(v);
    await AsyncStorage.setItem('pin', v);
    if (!link.current) return say('Contraseña guardada en este teléfono. Se usará en todas las órdenes.', 'Contraseña');
    const r = await refresh(true); // comprobarla con el timbre
    if (r?.ok) say('Contraseña guardada y aceptada por el timbre.', 'Contraseña');
  }
  async function changeDevicePin(np) {
    if (!pinOk(np)) return say('La contraseña nueva debe tener de 4 a 16 números.', 'Contraseña');
    const r = await act((p) => CMD.setPin(p, np), { refresh: false });
    if (r?.ok) {
      setPin(np);
      await AsyncStorage.setItem('pin', np);
      say(`El timbre ya usa la contraseña nueva. Este teléfono quedó actualizado. En otros teléfonos escribe ${np.replace(/./g, '•')} (la nueva) en Ajustes.`, 'Contraseña cambiada');
    }
  }

  // --- Control manual (relé GPIO 23) y hora ---
  const on = () => act(CMD.on, { refresh: 500 });
  const off = () => act(CMD.off, { refresh: 500 });
  async function testPulse(sec) {
    const r = await act((p) => CMD.testPulse(p, sec), { refresh: 500 });
    if (r?.ok) later(sec * 1000 + 900);
  }
  const syncNtp = () => act(CMD.syncNtp, { refresh: 3000 });
  const syncPhone = () => act((p) => CMD.setTime(p));

  // --- Horarios (0..15): solo se guardan en la lista si el ESP32 responde OK ---
  const freeId = () => [...Array(MAX_ALARMS).keys()].find((i) => !alarms.some((a) => a.id === i));
  async function saveAlarm(a) {
    const r = await act((p) => CMD.setAlarm(p, a));
    if (!r?.ok) return false;
    storeAlarms([...alarms.filter((x) => x.id !== a.id), a].sort(byTime));
    return true;
  }
  async function delAlarm(id) {
    const r = await act((p) => CMD.delAlarm(p, id));
    if (r?.ok) storeAlarms(alarms.filter((x) => x.id !== id));
  }

  // --- Wi-Fi (lista guardada en AsyncStorage) ---
  const upsertNet = (ssid, pass) => storeNets([{ ssid, pass }, ...nets.filter((x) => x.ssid !== ssid)]);
  const delNet = (ssid) => storeNets(nets.filter((x) => x.ssid !== ssid));
  async function setWifi(ssid, pass) {
    if (!ssid) return say('Escribe el nombre de la red.');
    const r = await act((p) => CMD.setWifi(p, ssid, pass), { refresh: false });
    if (!r?.ok) return;
    upsertNet(ssid, pass);
    say('El timbre se está conectando a la red. En unos segundos pedirá la hora por Internet.', 'Wi-Fi');
    setTimeout(() => { if (link.current) act(CMD.syncNtp, { quiet: true, refresh: 4000 }); }, 10000);
  }
  const clearWifi = () => act(CMD.clearWifi);

  return {
    connected, busy, pin, st, last, alarms, nets,
    connect, disconnect, refresh, on, off, testPulse, syncNtp, syncPhone,
    freeId, saveAlarm, delAlarm, setWifi, clearWifi, upsertNet, delNet, savePin, changeDevicePin,
  };
}
