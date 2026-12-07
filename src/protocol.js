// Protocolo del firmware ESP32 "Timbre-Escolar-BT" (Bluetooth SPP, cada línea termina en "\n").
// La app envía SIEMPRE la contraseña/PIN en el 2.º campo: ORDEN|<PIN>|...
// (el firmware acepta la orden con o sin PIN; si algún día responde ERR|AUTH_INVALIDA, la app lo muestra).
export const DEVICE_NAMES = ['Timbre-Escolar-BT']; // nombre Bluetooth del ESP32
export const DEFAULT_PIN = '2026';
export const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']; // bit0=Dom ... bit6=Sáb
export const MAX_ALARMS = 16; // horarios n.º 0 a 15
export const RELAY_LABEL = 'relé, GPIO 23';
export const MAX_LINE = 250; // el ESP32 descarta líneas de más de 256 caracteres

// SET_WIFI: el ESP32 decodifica %XX. Se codifican los caracteres que romperían la orden
// ("|" separa campos, "%" es el escape, saltos de línea, y espacios que el firmware recortaría).
export const wifiEnc = (v) => String(v).replace(/[%|\r\n ]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
export const utf8Len = (v) => encodeURIComponent(String(v)).replace(/%[0-9A-F]{2}/gi, 'x').length;

export const CMD = {
  status: (p) => `STATUS|${p}`,
  on: (p) => `ON|${p}`,
  off: (p) => `OFF|${p}`,
  testPulse: (p, sec) => `TEST_PULSE|${p}|${sec}`,
  setTime: (p, epoch = Math.floor(Date.now() / 1000)) => `SET_TIME|${p}|${epoch}`,
  setAlarm: (p, a) => `SET_ALARM|${p}|${a.id}|${a.en ? 1 : 0}|${a.hr}|${a.min}|${a.sec}|${a.mask}|${a.date || 'NONE'}`,
  delAlarm: (p, id) => `DEL_ALARM|${p}|${id}`,
  setPin: (p, np) => `SET_PIN|${p}|${np}`,
  scanWifi: (p) => `SCAN_WIFI|${p}`,
  setWifi: (p, ssid, pass) => `SET_WIFI|${p}|${wifiEnc(ssid)}|${wifiEnc(pass)}`,
  clearWifi: (p) => `CLEAR_WIFI|${p}`,
  syncNtp: (p) => `SYNC_NTP|${p}`,
};
// El PIN viaja entre "|": solo números (4 a 16) para que nunca rompa la orden.
export const pinOk = (p) => /^\d{4,16}$/.test(p || '');

export const pad = (n) => String(n).padStart(2, '0');
export const byTime = (a, b) => a.hr * 60 + a.min - (b.hr * 60 + b.min) || a.id - b.id;
export const clamp = (n, lo, hi, def) => (Number.isFinite(+n) && String(n).trim() !== '' ? Math.min(hi, Math.max(lo, Math.round(+n))) : def);

// Claves de STATUS. Ej.: OK|STATUS|WIFI=1|SSID=Escuela|IP=192.168.1.40|RSSI=-61|TIME=2026-12-07 07:30:00|EPOCH=…|
// RELIABLE=1|TSRC=NTP|TSTAT=NTP_OK|RTC=OK|RTC_TIME=…|RELAY=0|EVT=SISTEMA_LISTO|ALARMS=0:1@7:30(5s,d=62,dt=-),…
const KEYS = ['FAULT', 'NTP_LAST', 'WIFI', 'SSID', 'IP', 'RSSI', 'TIME', 'HORA', 'EPOCH', 'RELIABLE', 'TSRC', 'TSTAT', 'RTC', 'RTC_TIME', 'RELAY', 'RELE', 'EVT'];
const KEY_RE = new RegExp(`(?:^|\\|)(${KEYS.join('|')}|ALARMS)=`, 'g');
const ALARM_RE = /(\d{1,2}):([01])@(\d{1,2}):(\d{1,2})\((\d{1,2})s?,d=(\d{1,3}),dt=([^)]*)\)/g;

export function parseStatus(line) {
  const out = {};
  const marks = [...line.matchAll(KEY_RE)].map((m) => ({ k: m[1], from: m.index + m[0].length, at: m.index }));
  marks.forEach((m, i) => {
    out[m.k] = line.slice(m.from, i + 1 < marks.length ? marks[i + 1].at : line.length).trim();
  });
  if (out.HORA !== undefined && out.TIME === undefined) out.TIME = out.HORA;
  if (out.RELE !== undefined && out.RELAY === undefined) out.RELAY = out.RELE;
  delete out.HORA; delete out.RELE;
  if (out.ALARMS !== undefined) {
    out.ALARMS = [...out.ALARMS.matchAll(ALARM_RE)]
      .map((m) => ({ id: +m[1], en: m[2] === '1', hr: +m[3], min: +m[4], sec: +m[5], mask: +m[6] & 127, date: /^\d{4}-\d{2}-\d{2}$/.test(m[7].trim()) ? m[7].trim() : 'NONE' }))
      .filter((a) => a.id >= 0 && a.id < MAX_ALARMS)
      .sort(byTime);
  }
  return out;
}

// "OK|WIFI_LIST|Escuela:-48,Sala, profes:-70" → [{ ssid, rssi }] sin repetidos, de mejor a peor señal.
// Un SSID puede contener "," o ":"; cada red termina en ":<rssi>" seguido de "," o fin de línea.
export function parseWifiList(line) {
  const body = line.replace(/^OK\|WIFI_LIST\|?/, '');
  if (!body || body === 'NINGUNA') return [];
  const best = new Map();
  for (const m of body.matchAll(/(.*?):(-?\d+)(?=,|$),?/g)) {
    const ssid = m[1], rssi = +m[2];
    if (ssid && (!best.has(ssid) || best.get(ssid) < rssi)) best.set(ssid, rssi);
  }
  return [...best].map(([ssid, rssi]) => ({ ssid, rssi })).sort((a, b) => b.rssi - a.rssi);
}

// --- Textos legibles ---
export const yes = (v) => /^(1|true|on|ok|yes|si|sí|encendido)$/i.test(v || '');
export const val = (v) => (v === undefined || v === '' || v === '-' || v === 'NONE' || v === 'NO_SET' || v === '0.0.0.0' ? undefined : v);
export const epochText = (e) => (+e > 1e9 ? new Date(+e * 1000).toLocaleString('es') : undefined);
export const daysText = (a) => (a.date !== 'NONE' ? `Solo el ${a.date}` : a.mask === 127 ? 'Todos los días' : a.mask === 62 ? 'Lunes a viernes' : DAYS.filter((_, i) => a.mask & (1 << i)).join(' '));
export function signalText(rssi) {
  const r = +rssi;
  if (!Number.isFinite(r) || r === 0) return undefined;
  const q = r >= -55 ? 'Excelente' : r >= -67 ? 'Buena' : r >= -75 ? 'Regular' : 'Débil';
  return `${q} (${r} dBm)`;
}
export const signalBars = (rssi) => { const r = +rssi; return r >= -55 ? '▮▮▮▮' : r >= -67 ? '▮▮▮▯' : r >= -75 ? '▮▮▯▯' : '▮▯▯▯'; };
// "2026-12-07 07:30:05" → { time: "07:30:05", date: "07/12/2026" }
export function splitTime(t) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/.exec(t || '');
  return m ? { time: m[4], date: `${m[3]}/${m[2]}/${m[1]}` } : undefined;
}

export const TSTAT_TXT = {
  NTP_OK: 'Sincronizada por Internet', HORA_TELEFONO_OK: 'Puesta desde el teléfono', RTC_OK: 'Tomada del reloj RTC',
  CONFIABLE: 'Confiable', SIN_SINCRONIZAR: 'Sin sincronizar', SIN_HORA_VALIDA: 'Sin hora válida', HORA_DESACTUALIZADA: 'Hora desactualizada',
};
export const TSRC_TXT = { NTP: 'Internet (NTP)', TELEFONO: 'Teléfono', RTC: 'Reloj RTC DS3231', NINGUNO: 'Ninguna' };
export const RTC_TXT = { OK: 'OK', SIN_HORA: 'Sin hora', NO_DETECTADO: 'No detectado' };

export function evtText(e) {
  if (!e) return undefined;
  const fixed = {
    SISTEMA_LISTO: 'Sistema listo', MANUAL_ON: 'Timbre encendido a mano', MANUAL_OFF: 'Timbre apagado a mano',
    HORA_DESDE_RTC: 'Hora recuperada del reloj RTC', HORA_ACTUALIZADA: 'Hora puesta desde el teléfono', WIFI_BORRADO: 'Red Wi-Fi olvidada',
    'ALERTA:SIN_NTP_USANDO_RESPALDO': 'Sin Internet: usa el reloj RTC de respaldo', 'ALERTA:SIN_NTP': 'No se pudo sincronizar por Internet',
  };
  if (fixed[e]) return fixed[e];
  let m = e.match(/^TIMBRE_ACTIVO:(\d+)s$/);
  if (m) return `Timbre sonó ${m[1]} s`;
  m = e.match(/^BLOQUEADA#(\d+):/);
  if (m) return `Horario n.º ${m[1]} no sonó: hora no confiable`;
  return e.startsWith('BLOQUEADO') ? 'No sonó: hora no confiable' : e;
}

const PIN_HINT = ' Si ocurre siempre, compruebe que la contraseña de Ajustes sea la del timbre.';
export const ERR_TXT = {
  AUTH_INVALIDA: 'Contraseña (PIN) incorrecta. La orden NO se ejecutó. Revise la contraseña en Ajustes (por defecto 2026).',
  SIN_HORA_CONFIABLE: 'El timbre no tiene una hora confiable, por eso no hizo la prueba. Sincronice la hora (Internet o teléfono) o use Encender y Apagar.',
  NO_WIFI: 'El timbre no está conectado a Wi-Fi, así que no puede tomar la hora de Internet. Configure el Wi-Fi en Ajustes o use "Poner la hora con este teléfono".',
  SSID_INVALIDO: 'Nombre de red (SSID) no válido: de 1 a 32 caracteres.',
  SIN_HORA: 'El reloj RTC no tiene hora. Sincronice la hora.', RTC_ERROR: 'El reloj RTC no responde. Avise al técnico.',
  EPOCH_INVALIDO: 'El timbre no aceptó la hora.' + PIN_HINT, ID_INVALIDO: `Número de horario no válido (0 a ${MAX_ALARMS - 1}).` + PIN_HINT,
  HORA_INVALIDA: 'Hora no válida.' + PIN_HINT, FECHA_INVALIDA: 'Fecha no válida.',
  ALARMA_BLOQUEADA: 'Un horario no sonó porque la hora no es confiable.',
  PIN_CORTO: 'La contraseña debe tener al menos 4 números.', PIN_LARGO: 'La contraseña es demasiado larga.',
  COMANDO_DESCONOCIDO: 'El timbre no entendió la orden.' + PIN_HINT,
  SIN_RESPUESTA: 'El timbre no respondió. La orden puede no haberse ejecutado; pulse "Actualizar estado".',
  SIN_PIN: 'Falta la contraseña (PIN). Escríbala en Ajustes.',
};
export const OK_TXT = {
  RELE_ON: 'Timbre encendido', RELE_OFF: 'Timbre apagado', PULSO_INICIADO: 'Probando timbre…',
  HORA_ACTUALIZADA: 'Hora puesta en el timbre y en el reloj RTC', HORA_ACTUALIZADA_SIN_RTC: 'Hora puesta, pero el reloj RTC no respondió',
  ALARMA_GUARDADA: 'Horario guardado', ALARMA_ELIMINADA: 'Horario borrado', PIN_ACTUALIZADO: 'Contraseña cambiada', PONG: 'Timbre responde',
  WIFI_LIST: 'Redes Wi-Fi encontradas', WIFI_GUARDADO_CONECTANDO: 'Wi-Fi guardado; el timbre se está conectando…',
  WIFI_BORRADO: 'Red Wi-Fi olvidada', NTP_SOLICITADO: 'Sincronizando la hora por Internet…',
};

// --- Detector de fallas ---
// Se calcula con el último STATUS (st._at = momento en que llegó) y la hora del teléfono.
// El firmware puede además informar FAULT=COD1,COD2 y NTP_LAST=<epoch de la última sincronización NTP>.
export const MAX_DRIFT_SEC = 120; // más de 2 min de diferencia con el teléfono = hora mal
const FAULT_TXT = {
  SIN_HORA: ['El timbre no tiene fecha ni hora', 'Pulse "Sincronizar con Internet" o "Poner la hora con este teléfono".'],
  FECHA_INVALIDA: ['La fecha del timbre es incorrecta', 'Sincronice la hora. Mientras tanto los horarios NO suenan.'],
  HORA_NO_CONFIABLE: ['Hora no confiable: los horarios NO sonarán', 'Sincronice la hora (Internet o teléfono).'],
  RTC_SIN_HORA: ['Reloj RTC sin hora (¿pila agotada?)', 'Cambie la pila CR2032 y sincronice la hora.'],
  RTC_NO_DETECTADO: ['Reloj RTC no detectado', 'Avise al técnico: revise los cables GPIO 21/22 y la alimentación del RTC.'],
  NTP_FALLO: ['No se pudo tomar la hora de Internet (NTP)', 'Revise el Wi-Fi y el acceso a Internet del router.'],
  NTP_VIEJO: ['Hace más de 24 h que no se sincroniza por Internet', 'Revise el Wi-Fi o pulse "Sincronizar con Internet".'],
  WIFI_CAIDO: ['El Wi-Fi guardado no conecta', 'El timbre funciona con el reloj RTC. Revise el router o la contraseña Wi-Fi en Ajustes.'],
  ALARMA_BLOQUEADA: ['Un horario no sonó por hora incorrecta', 'Sincronice la hora para que vuelvan a sonar.'],
};
const WARN_CODES = /^(WIFI|NTP|RTC_SIN_HORA)/; // avisos: el timbre sigue sonando con normalidad
const fault = (code, level, extra) => {
  const [title, fix] = FAULT_TXT[code] || [`Falla informada por el timbre: ${code}`, 'Avise al técnico.'];
  return { code, level, title: extra ? `${title} ${extra}` : title, fix };
};

// Devuelve [{ code, level: 'bad' | 'warn', title, fix }]; vacío = sin fallas.
export function detectFaults(st, nowMs = Date.now()) {
  if (!st || st._at === undefined) return [];
  const out = [];
  const add = (code, level, extra) => { if (!out.some((f) => f.code === code)) out.push(fault(code, level, extra)); };
  const epoch = +st.EPOCH || 0;
  const hasTime = !!val(st.TIME) && epoch > 0;
  if (!hasTime) add('SIN_HORA', 'bad');
  else {
    const year = new Date(epoch * 1000).getUTCFullYear();
    const drift = epoch - (st._at / 1000);
    if (year < 2025 || year > 2099) add('FECHA_INVALIDA', 'bad', `(${st.TIME})`);
    else if (Math.abs(drift) > MAX_DRIFT_SEC) {
      const min = Math.round(Math.abs(drift) / 60);
      const d = min >= 1440 ? `${Math.round(min / 1440)} día(s)` : min >= 60 ? `${Math.round(min / 60)} h` : `${min} min`;
      out.push({ code: 'DESFASE', level: 'bad', title: `La hora del timbre está ${d} ${drift > 0 ? 'adelantada' : 'atrasada'} respecto al teléfono`, fix: 'Pulse "Sincronizar con Internet" o "Poner la hora con este teléfono".' });
    }
  }
  if (st.RELIABLE !== undefined && !yes(st.RELIABLE)) add('HORA_NO_CONFIABLE', 'bad');
  if (st.RTC === 'NO_DETECTADO') add('RTC_NO_DETECTADO', 'bad');
  if (st.RTC === 'SIN_HORA') add('RTC_SIN_HORA', 'warn');
  if (st.WIFI === '0' && val(st.SSID)) add('WIFI_CAIDO', 'warn');
  if (/^ALERTA:SIN_NTP/.test(st.EVT || '')) add('NTP_FALLO', 'warn');
  if (/^BLOQUEAD/.test(st.EVT || '')) add('ALARMA_BLOQUEADA', 'bad');
  if (+st.NTP_LAST > 1e9 && val(st.SSID) && epoch - +st.NTP_LAST > 86400) add('NTP_VIEJO', 'warn');
  (val(st.FAULT) || '').split(',').map((c) => c.trim()).filter((c) => c && c !== 'NINGUNA').forEach((c) => add(c, WARN_CODES.test(c) ? 'warn' : 'bad'));
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1));
}
