// Estado y acciones del timbre ESP32: conexión BT, órdenes con PIN, STATUS, Wi-Fi/NTP, horarios y PIN.
// Cada orden se envía con la contraseña/PIN y se espera la respuesta del ESP32 (OK|… o ERR|…).
// Solo un OK cuenta como orden ejecutada; ERR|AUTH_INVALIDA o falta de respuesta se informan claramente.
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectTimbre, listBonded } from './bt';
import { load, save } from './storage';
import { CMD, DEFAULT_PIN, ERR_TXT, detectFaults, OK_TXT, MAX_ALARMS, MAX_LINE, byTime, parseStatus, parseWifiList, pinOk, utf8Len } from './protocol';

const TIMEOUT_MS = 6000;
const POLL_MS = 30000;        // con conexión, el estado se relee solo cada 30 s
const SCAN_TIMEOUT_MS = 20000; // el escaneo Wi-Fi del ESP32 tarda varios segundos
const say = (msg, title = 'Timbre') => Alert.alert(title, msg);
const errText = (code) => ERR_TXT[code] || `El timbre respondió un error: ${code}`;

export default function useTimbre() {
  const link = useRef(null);
  const pinRef = useRef(DEFAULT_PIN);
  const deviceRef = useRef(null);         // módulo elegido (evita valores viejos al reconectar)
  const pending = useRef(null);            // orden esperando respuesta { resolve }
  const queue = useRef(Promise.resolve()); // las órdenes van de una en una
  const session = useRef({ manual: false, retried: false });
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pin, setPinState] = useState(DEFAULT_PIN);
  const [st, setSt] = useState({});
  const [last, setLast] = useState('');
  const [alarms, setAlarms] = useState([]);
  const [device, setDevice] = useState(null);   // { name, address } del módulo elegido (AsyncStorage)
  const [devices, setDevices] = useState(null); // lista para elegir el módulo, o null
  const [wifiList, setWifiList] = useState(null); // redes encontradas [{ ssid, rssi }], o null
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    (async () => {
      // El PIN se guarda como texto plano (no JSON) para no perder ceros a la izquierda.
      const p = await AsyncStorage.getItem('pin');
      if (p) setPin(p.startsWith('"') ? JSON.parse(p) : p);
      setAlarms(await load('alarms', []));
      const d = await load('device', null);
      deviceRef.current = d; setDevice(d);
    })();
    return () => { link.current?.stop(); };
  }, []);

  // Avisa con una ventana solo cuando aparece una falla grave NUEVA (no en cada lectura).
  const shownFaults = useRef('');
  function warnFaults(next) {
    const bad = detectFaults(next).filter((f) => f.level === 'bad');
    const key = bad.map((f) => f.code).join(',');
    if (key && key !== shownFaults.current) {
      say(bad.map((f) => `• ${f.title}\n  → ${f.fix}`).join('\n\n'), '⚠ Falla en el timbre');
    }
    shownFaults.current = key;
  }

  // Lectura automática del estado mientras haya conexión (para detectar fallas a tiempo).
  useEffect(() => {
    if (!connected) return undefined;
    const id = setInterval(() => { if (link.current && !pending.current) refresh(true); }, POLL_MS);
    return () => clearInterval(id);
  }, [connected]);

  const setPin = (p) => { pinRef.current = p; setPinState(p); };
  const P = () => pinRef.current;
  const storeAlarms = (l) => { setAlarms(l); save('alarms', l); };
  const storeDevice = (d) => { deviceRef.current = d; setDevice(d); save('device', d); };

  // --- Recepción ---
  function onLine(line) {
    if (!line) return;
    if (line.startsWith('OK|STATUS')) {
      const { ALARMS, ...rest } = parseStatus(line);
      const next = { ...rest, _at: Date.now() }; // STATUS completo reemplaza el estado (sin datos viejos)
      setSt(next);
      warnFaults(next);
      if (ALARMS) storeAlarms(ALARMS); // lista real de horarios del ESP32
    }
    const [kind, code] = line.split('|');
    if (kind !== 'OK' && kind !== 'ERR') return;
    // Aviso espontáneo del ESP32 (no es respuesta a una orden).
    if (kind === 'ERR' && (code === 'ALARMA_BLOQUEADA' || code === 'FALLA')) {
      const id = (line.match(/ID=(\d+)/) || [])[1];
      const detail = code === 'FALLA' ? (line.split('|')[2] || '') : '';
      const msg = code === 'FALLA' ? `El timbre informa una falla: ${detail}` : `El horario${id ? ` n.º ${id}` : ''} NO sonó porque la fecha/hora del timbre no es confiable. Sincronice la hora.`;
      setLast(msg);
      say(msg, '⚠ Falla en el timbre');
      later(500);
      return;
    }
    pending.current?.resolve({ ok: kind === 'OK', code, line });
  }

  // --- Envío con espera de respuesta ---
  function request(cmd, timeoutMs = TIMEOUT_MS) {
    const run = () => new Promise((resolve) => {
      const l = link.current;
      if (!l) return resolve({ ok: false, code: 'SIN_CONEXION' });
      const timer = setTimeout(() => { pending.current = null; resolve({ ok: false, code: 'SIN_RESPUESTA' }); }, timeoutMs);
      pending.current = { resolve: (r) => { clearTimeout(timer); pending.current = null; resolve(r); } };
      l.write(cmd).catch(() => { pending.current?.resolve({ ok: false, code: 'SIN_CONEXION' }); onLost(); });
    });
    const p = queue.current.then(run, run);
    queue.current = p.catch(() => {});
    return p;
  }

  // Envía una orden y explica el resultado. Devuelve { ok, code } o null si no se pudo enviar.
  // opts.quiet: sin ventanas emergentes (refrescos automáticos). opts.refresh: ms para pedir STATUS después (false = no).
  async function act(cmd, { quiet = false, refresh = 700, timeout = TIMEOUT_MS } = {}) {
    if (!link.current) { if (!quiet) say('Primero pulse "Conectar" en Inicio.'); return null; }
    if (!pinOk(P())) { if (!quiet) say(ERR_TXT.SIN_PIN, 'Contraseña'); return null; }
    const line = cmd(P());
    if (line.length > MAX_LINE) { if (!quiet) say('Los datos son demasiado largos para enviarlos al timbre.'); return null; }
    const r = await request(line, timeout);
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

  async function connect(isRetry = false, address) {
    if (busy || link.current) return;
    setBusy(true);
    try {
      session.current = { manual: false, retried: isRetry === true };
      shownFaults.current = ''; // en cada conexión se vuelven a avisar las fallas graves
      link.current = await connectTimbre(address || deviceRef.current?.address, onLine, onLost);
      storeDevice({ name: link.current.name, address: link.current.address });
      setDevices(null);
      setConnected(true);
      setLast(`Conectado a ${link.current.name}`);
      // Primer STATUS: si la contraseña es incorrecta se avisa de inmediato.
      setTimeout(() => { if (link.current) refresh(false); }, 400);
    } catch (e) {
      if (isRetry === true) setLast('No se pudo reconectar. Pulse "Conectar".');
      else if (e.code === 'ELEGIR') { setLast(e.message); await showDevices(); }
      else say(e.message);
    } finally {
      setBusy(false);
    }
  }

  // --- Elegir el equipo Bluetooth del timbre ---
  async function showDevices() {
    try { setDevices(await listBonded()); } catch (e) { say(e.message); }
  }
  const chooseDevice = (d) => { setDevices(null); connect(false, d.address); };
  const changeDevice = async () => { await disconnect(true); storeDevice(null); await showDevices(); };

  // --- Contraseña (PIN) ---
  async function savePin(p) {
    const v = (p || '').trim();
    if (!pinOk(v)) return say('La contraseña (PIN) debe tener de 4 a 16 números.', 'Contraseña');
    setPin(v);
    await AsyncStorage.setItem('pin', v);
    if (!link.current) return say('Contraseña guardada en este teléfono. Se usará en todas las órdenes.', 'Contraseña');
    const r = await refresh(true); // si el timbre la rechaza, act() ya avisa "Contraseña inválida"
    if (r?.ok) say('Contraseña guardada en este teléfono. Se usará en todas las órdenes.', 'Contraseña');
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

  // --- Control manual (relé GPIO 23) y hora (NTP / teléfono / RTC DS3231) ---
  const on = () => act(CMD.on, { refresh: 500 });
  const off = () => act(CMD.off, { refresh: 500 });
  async function testPulse(sec) {
    const r = await act((p) => CMD.testPulse(p, sec), { refresh: 500 });
    if (r?.ok) later(sec * 1000 + 900);
  }
  const syncPhone = () => act((p) => CMD.setTime(p));
  async function syncNtp() {
    const r = await act(CMD.syncNtp, { refresh: 4000 });
    if (r?.ok) later(12000); // el NTP puede tardar hasta 15 s en el ESP32
  }

  // --- Wi-Fi del timbre ---
  async function scanWifi() {
    if (scanning) return;
    setScanning(true);
    try {
      const r = await act(CMD.scanWifi, { refresh: false, timeout: SCAN_TIMEOUT_MS });
      if (!r?.ok) return;
      const list = parseWifiList(r.line);
      setWifiList(list);
      if (!list.length) say('El timbre no encontró redes Wi-Fi. Acérquelo al router o escriba el nombre de la red a mano.', 'Wi-Fi');
      else setLast(`${list.length} redes Wi-Fi encontradas`);
    } finally {
      setScanning(false);
    }
  }
  async function setWifi(ssid, pass) {
    const n = (ssid || '').trim();
    if (!n || utf8Len(n) > 32) return say('Escriba o elija el nombre de la red (SSID), de 1 a 32 caracteres.', 'Wi-Fi'), false;
    if (pass && (pass.length < 8 || utf8Len(pass) > 63)) return say('La contraseña Wi-Fi debe tener de 8 a 63 caracteres (o dejarla vacía si la red es abierta).', 'Wi-Fi'), false;
    const r = await act((p) => CMD.setWifi(p, n, pass || ''), { refresh: 8000 });
    if (!r?.ok) return false;
    later(16000); // segunda lectura: la conexión y el NTP automático tardan unos segundos
    return true;
  }
  const clearWifi = () => act(CMD.clearWifi, { refresh: 1500 });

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

  return {
    connected, busy, pin, st, faults: detectFaults(st), last, alarms, device, devices, wifiList, scanning,
    connect, disconnect, refresh, on, off, testPulse, syncPhone, syncNtp, scanWifi, setWifi, clearWifi,
    freeId, saveAlarm, delAlarm, savePin, changeDevicePin, showDevices, chooseDevice, changeDevice,
    hideDevices: () => setDevices(null),
  };
}
