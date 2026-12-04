// Protocolo del firmware Automatizacion_INEF.ino (cada línea termina en "\n").
// TODA orden lleva la contraseña/PIN en el 2.º campo: ORDEN|<PIN>|... Sin PIN válido el ESP32 responde ERR|AUTH_INVALIDA.
export const DEVICE_NAME = 'Timbre-Escolar-BT';
export const DEFAULT_PIN = '2026';
export const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']; // bit0=Dom ... bit6=Sáb
export const MAX_ALARMS = 16;

// El firmware decodifica %XX en SET_WIFI (urlDecodeSimple): permite |, espacios y símbolos.
const enc = encodeURIComponent;
export const CMD = {
  on: (p) => `ON|${p}`,
  off: (p) => `OFF|${p}`,
  status: (p) => `STATUS|${p}`,
  setWifi: (p, ssid, pass) => `SET_WIFI|${p}|${enc(ssid)}|${enc(pass)}`,
  clearWifi: (p) => `CLEAR_WIFI|${p}`,
  syncNtp: (p) => `SYNC_NTP|${p}`,
  setTime: (p, epoch = Math.floor(Date.now() / 1000)) => `SET_TIME|${p}|${epoch}`,
  setAlarm: (p, a) => `SET_ALARM|${p}|${a.id}|${a.en ? 1 : 0}|${a.hr}|${a.min}|${a.sec}|${a.mask}|${a.date || 'NONE'}`,
  delAlarm: (p, id) => `DEL_ALARM|${p}|${id}`,
  testPulse: (p, sec) => `TEST_PULSE|${p}|${sec}`,
  setPin: (p, np) => `SET_PIN|${p}|${np}`,
};
// El PIN viaja entre "|": no puede contener | ni saltos de línea.
export const pinOk = (p) => /^\d{4,16}$/.test(p || '');

export const pad = (n) => String(n).padStart(2, '0');
export const byTime = (a, b) => a.hr * 60 + a.min - (b.hr * 60 + b.min) || a.id - b.id;
export const clamp = (n, lo, hi, def) => (Number.isFinite(+n) && String(n).trim() !== '' ? Math.min(hi, Math.max(lo, Math.round(+n))) : def);

const KEYS = ['WIFI', 'SSID', 'IP', 'TIME', 'EPOCH', 'RELIABLE', 'TSRC', 'TSTAT', 'RTC', 'RTC_TIME', 'RELAY', 'EVT', 'RSSI', 'WIFI_RSSI', 'WRSSI', 'BT_RSSI', 'BTRSSI', 'SIGNAL', 'CALIDAD'];
const KEY_RE = new RegExp(`(?:^|[\\s|;,])(${KEYS.join('|')}|ALARMS)=`, 'g');
const ALARM_RE = /(\d{1,2}):([01])@(\d{1,2}):(\d{1,2})\((\d{1,2})s?,d=(\d{1,3}),dt=([^)]*)\)/g;

// "OK|STATUS|WIFI=1|SSID=Escuela|...|ALARMS=0:1@7:30(5s,d=62,dt=-),1:1@12:0(3s,d=0,dt=2026-12-01)"
export function parseStatus(line) {
  const out = {};
  const marks = [...line.matchAll(KEY_RE)].map((m) => ({ k: m[1], from: m.index + m[0].length, at: m.index }));
  marks.forEach((m, i) => {
    const raw = line.slice(m.from, i + 1 < marks.length ? marks[i + 1].at : line.length);
    out[m.k] = m.k === 'ALARMS' ? raw : raw.replace(/[\s|;,]+$/, '').trim();
  });
  if (out.ALARMS !== undefined) {
    out.ALARMS = [...out.ALARMS.matchAll(ALARM_RE)]
      .map((m) => ({ id: +m[1], en: m[2] === '1', hr: +m[3], min: +m[4], sec: +m[5], mask: +m[6] & 127, date: /^\d{4}-\d{2}-\d{2}$/.test(m[7].trim()) ? m[7].trim() : 'NONE' }))
      .filter((a) => a.id >= 0 && a.id < MAX_ALARMS)
      .sort(byTime);
  }
  return out;
}

// --- Textos legibles ---
export const yes = (v) => /^(1|true|on|ok|yes|si|connected)$/i.test(v || '');
export const val = (v) => (v === undefined || v === '' || v === '-' || v === 'NONE' || v === 'NO_SET' || v === '0.0.0.0' ? undefined : v);
export const pick = (o, ...k) => k.map((x) => val(o[x])).find((v) => v !== undefined);
export const epochText = (e) => (+e > 1e9 ? new Date(+e * 1000).toLocaleString('es') : undefined);
export const daysText = (a) => (a.date !== 'NONE' ? `Solo el ${a.date}` : a.mask === 127 ? 'Todos los días' : a.mask === 62 ? 'Lunes a viernes' : DAYS.filter((_, i) => a.mask & (1 << i)).join(' '));

// Solo lo que envía el ESP32: dBm (negativo) o porcentaje; nunca inventa valores.
export function signalText(v) {
  if (v === undefined) return 'No reportada por ESP32';
  const n = parseFloat(v);
  if (isNaN(n)) return v;
  if (n < 0) return `${n} dBm (${n >= -60 ? 'Buena' : n >= -75 ? 'Regular' : 'Débil'})`;
  return `${n}% (${n >= 60 ? 'Buena' : n >= 30 ? 'Regular' : 'Débil'})`;
}

export const TSTAT_TXT = {
  CONFIABLE: 'Confiable', NTP_OK: 'Sincronizada por Internet', HORA_TELEFONO_OK: 'Puesta desde el teléfono', RTC_OK: 'Tomada del reloj RTC (respaldo)',
  SIN_SINCRONIZAR: 'Sin sincronizar', SIN_HORA_VALIDA: 'Sin hora válida', HORA_DESACTUALIZADA: 'Hora desactualizada', WIFI_DESCONECTADO: 'Wi-Fi desconectado',
};
export const TSRC_TXT = { NTP: 'Internet (NTP)', TELEFONO: 'Teléfono', RTC: 'Reloj RTC (respaldo)', NINGUNO: 'Ninguno' };
export const RTC_TXT = { OK: 'Con hora válida', SIN_HORA: 'Sin hora (¿sin pila?)', NO_DETECTADO: 'No detectado' };

export function evtText(e) {
  if (!e) return undefined;
  const fixed = { SISTEMA_LISTO: 'Sistema listo', MANUAL_ON: 'Timbre activado a mano', MANUAL_OFF: 'Timbre apagado a mano', AUTO_OFF_SEGURIDAD: 'Apagado automático de seguridad', 'ALERTA:SIN_NTP': 'No se pudo poner la hora por Internet',
    'ALERTA:SIN_NTP_USANDO_RESPALDO': 'Sin Internet: se usa la hora guardada', HORA_DESDE_RTC: 'Hora recuperada del reloj RTC',
    WIFI_BORRADO: 'Red Wi-Fi olvidada' };
  if (fixed[e]) return fixed[e];
  let m = e.match(/^TIMBRE_ACTIVO:(\d+)s$/);
  if (m) return `Timbre sonó ${m[1]} s`;
  m = e.match(/^BLOQUEADA#(\d+):/);
  if (m) return `Horario n.º ${m[1]} no sonó: hora no confiable`;
  return e.startsWith('BLOQUEADO') ? 'No sonó: hora no confiable' : e;
}
export const ERR_TXT = {
  AUTH_INVALIDA: 'Contraseña (PIN) inválida. La orden NO se ejecutó. Escribe el PIN correcto en Ajustes (por defecto 2026).', SIN_HORA_CONFIABLE: 'El timbre no tiene la hora confiable, por eso no hizo la prueba. Sincroniza la hora (Inicio → Sincronizar hora) o usa "Encender" y "Apagar".',
  NO_WIFI: 'El timbre no tiene Internet.', SSID_INVALIDO: 'Nombre de red no válido.', EPOCH_INVALIDO: 'Hora no válida.',
  ID_INVALIDO: 'Número de horario no válido.', HORA_INVALIDA: 'Hora no válida.', FECHA_INVALIDA: 'Fecha no válida.',
  ALARMA_BLOQUEADA: 'Un horario no sonó porque la hora no es confiable.', PIN_CORTO: 'El PIN debe tener al menos 4 dígitos.', PIN_LARGO: 'El PIN puede tener como máximo 16 dígitos.', PIN_SOLO_NUMEROS: 'El PIN solo puede tener números.', COMANDO_DESCONOCIDO: 'El timbre no entendió la orden.',
  SIN_RESPUESTA: 'El timbre no respondió. La orden puede no haberse ejecutado; pulsa "Actualizar estado".', SIN_PIN: 'Falta la contraseña (PIN). Escríbela en Ajustes.',
};
export const OK_TXT = {
  RELE_ON: 'Timbre encendido (relé GPIO 23)', RELE_OFF: 'Timbre apagado (relé GPIO 23)', WIFI_GUARDADO_CONECTANDO: 'Wi-Fi guardado, conectando…', WIFI_BORRADO: 'Red olvidada',
  NTP_SOLICITADO: 'Pidiendo hora a Internet…', HORA_ACTUALIZADA: 'Hora actualizada (también en el RTC)',
  HORA_ACTUALIZADA_SIN_RTC: 'Hora actualizada, pero el RTC no respondió', PIN_ACTUALIZADO: 'PIN actualizado', PULSO_INICIADO: 'Probando timbre (relé GPIO 23)…',
  ALARMA_GUARDADA: 'Horario guardado', ALARMA_ELIMINADA: 'Horario borrado', PONG: 'Timbre responde',
};
