// Protocolo del firmware Arduino Uno + módulo Bluetooth HC-05 / HC-06 (SPP, cada línea termina en "\n").
// TODA orden lleva la contraseña/PIN en el 2.º campo: ORDEN|<PIN>|...
// Con PIN incorrecto o ausente el Arduino responde ERR|AUTH_INVALIDA y no ejecuta nada.
export const DEVICE_NAMES = ['Timbre-Escolar-BT', 'HC-05', 'HC-06']; // nombres que se reconocen solos
export const DEFAULT_PIN = '2026';
export const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']; // bit0=Dom ... bit6=Sáb
export const MAX_ALARMS = 10; // horarios n.º 0 a 9
export const RELAY_LABEL = 'relé, pin 8';

export const CMD = {
  status: (p) => `STATUS|${p}`,
  on: (p) => `ON|${p}`,
  off: (p) => `OFF|${p}`,
  testPulse: (p, sec) => `TEST_PULSE|${p}|${sec}`,
  setTime: (p, epoch = Math.floor(Date.now() / 1000)) => `SET_TIME|${p}|${epoch}`,
  setAlarm: (p, a) => `SET_ALARM|${p}|${a.id}|${a.en ? 1 : 0}|${a.hr}|${a.min}|${a.sec}|${a.mask}|${a.date || 'NONE'}`,
  delAlarm: (p, id) => `DEL_ALARM|${p}|${id}`,
  setPin: (p, np) => `SET_PIN|${p}|${np}`,
};
// El PIN viaja entre "|": solo números (4 a 16) para que nunca rompa la orden.
export const pinOk = (p) => /^\d{4,16}$/.test(p || '');

export const pad = (n) => String(n).padStart(2, '0');
export const byTime = (a, b) => a.hr * 60 + a.min - (b.hr * 60 + b.min) || a.id - b.id;
export const clamp = (n, lo, hi, def) => (Number.isFinite(+n) && String(n).trim() !== '' ? Math.min(hi, Math.max(lo, Math.round(+n))) : def);

// Claves reconocidas en STATUS (se aceptan también variantes en español).
const KEYS = ['TIME', 'HORA', 'EPOCH', 'RELIABLE', 'TSRC', 'TSTAT', 'RTC', 'RTC_TIME', 'RELAY', 'RELE', 'EVT'];
const KEY_RE = new RegExp(`(?:^|[\\s|;,])(${KEYS.join('|')}|ALARMS)=`, 'g');
const ALARM_RE = /(\d{1,2}):([01])@(\d{1,2}):(\d{1,2})\((\d{1,2})s?,d=(\d{1,3}),dt=([^)]*)\)/g;

// "OK|STATUS|TIME=2026-12-04 07:30:00|RTC=OK|RELAY=0|ALARMS=0:1@7:30(5s,d=62,dt=-),1:1@12:0(3s,d=0,dt=2026-12-24)"
export function parseStatus(line) {
  const out = {};
  const marks = [...line.matchAll(KEY_RE)].map((m) => ({ k: m[1], from: m.index + m[0].length, at: m.index }));
  marks.forEach((m, i) => {
    const raw = line.slice(m.from, i + 1 < marks.length ? marks[i + 1].at : line.length);
    out[m.k] = m.k === 'ALARMS' ? raw : raw.replace(/[\s|;,]+$/, '').trim();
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

// --- Textos legibles ---
export const yes = (v) => /^(1|true|on|ok|yes|si|sí|encendido)$/i.test(v || '');
export const val = (v) => (v === undefined || v === '' || v === '-' || v === 'NONE' || v === 'NO_SET' ? undefined : v);
export const epochText = (e) => (+e > 1e9 ? new Date(+e * 1000).toLocaleString('es') : undefined);
export const daysText = (a) => (a.date !== 'NONE' ? `Solo el ${a.date}` : a.mask === 127 ? 'Todos los días' : a.mask === 62 ? 'Lunes a viernes' : DAYS.filter((_, i) => a.mask & (1 << i)).join(' '));

export const TSTAT_TXT = {
  CONFIABLE: 'Confiable', HORA_TELEFONO_OK: 'Puesta desde el teléfono', RTC_OK: 'Tomada del reloj RTC',
  SIN_SINCRONIZAR: 'Sin sincronizar', SIN_HORA_VALIDA: 'Sin hora válida', HORA_DESACTUALIZADA: 'Hora desactualizada',
};
export const TSRC_TXT = { TELEFONO: 'Teléfono', RTC: 'Reloj RTC DS3231', NINGUNO: 'Ninguno' };
export const RTC_TXT = { OK: 'OK · con hora válida', SIN_HORA: 'SIN_HORA · ponga la hora', NO_DETECTADO: 'No detectado' };

export function evtText(e) {
  if (!e) return undefined;
  const fixed = { SISTEMA_LISTO: 'Sistema listo', MANUAL_ON: 'Timbre encendido a mano', MANUAL_OFF: 'Timbre apagado a mano',
    HORA_DESDE_RTC: 'Hora recuperada del reloj RTC', HORA_ACTUALIZADA: 'Hora puesta desde el teléfono' };
  if (fixed[e]) return fixed[e];
  let m = e.match(/^TIMBRE_ACTIVO:(\d+)s$/);
  if (m) return `Timbre sonó ${m[1]} s`;
  m = e.match(/^BLOQUEADA#(\d+):/);
  if (m) return `Horario n.º ${m[1]} no sonó: hora no confiable`;
  return e.startsWith('BLOQUEADO') ? 'No sonó: hora no confiable' : e;
}
export const ERR_TXT = {
  AUTH_INVALIDA: 'Contraseña (PIN) incorrecta. La orden NO se ejecutó. Revise la contraseña en Ajustes (por defecto 2026).',
  SIN_HORA_CONFIABLE: 'El timbre no tiene la hora puesta, por eso no hizo la prueba. Pulse "Poner la hora con este teléfono" o use Encender y Apagar.',
  SIN_HORA: 'El reloj RTC no tiene hora. Pulse "Poner la hora con este teléfono".',
  RTC_ERROR: 'El reloj RTC no responde. Avise al técnico.',
  EPOCH_INVALIDO: 'Hora no válida.', ID_INVALIDO: `Número de horario no válido (0 a ${MAX_ALARMS - 1}).`,
  HORA_INVALIDA: 'Hora no válida.', FECHA_INVALIDA: 'Fecha no válida.',
  ALARMA_BLOQUEADA: 'Un horario no sonó porque la hora no es confiable.',
  PIN_CORTO: 'La contraseña debe tener al menos 4 números.', PIN_LARGO: 'La contraseña es demasiado larga.',
  COMANDO_DESCONOCIDO: 'El timbre no entendió la orden.',
  SIN_RESPUESTA: 'El timbre no respondió. La orden puede no haberse ejecutado; pulse "Actualizar estado".',
  SIN_PIN: 'Falta la contraseña (PIN). Escríbala en Ajustes.',
};
export const OK_TXT = {
  RELE_ON: 'Timbre encendido', RELE_OFF: 'Timbre apagado', PULSO_INICIADO: 'Probando timbre…',
  HORA_ACTUALIZADA: 'Hora puesta en el timbre y en el reloj RTC', HORA_ACTUALIZADA_SIN_RTC: 'Hora puesta, pero el reloj RTC no respondió',
  ALARMA_GUARDADA: 'Horario guardado', ALARMA_ELIMINADA: 'Horario borrado', PIN_ACTUALIZADO: 'Contraseña cambiada', PONG: 'Timbre responde',
};
