import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert, PermissionsAndroid, Platform, StatusBar, Switch } from 'react-native';
import BT from 'react-native-bluetooth-classic';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEVICE_NAME = 'Timbre-Escolar-BT';
const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']; // bit0=Dom ... bit6=Sáb
const pad = (n) => String(n).padStart(2, '0');
const EMPTY = { id: 0, en: true, hr: 7, min: 0, sec: 5, mask: 62, date: 'NONE' };

async function askPerms() {
  if (Platform.OS !== 'android') return true;
  const p = PermissionsAndroid.PERMISSIONS;
  const list = Platform.Version >= 31 ? [p.BLUETOOTH_CONNECT, p.BLUETOOTH_SCAN] : [p.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(list);
  return list.every((k) => r[k] === PermissionsAndroid.RESULTS.GRANTED);
}

function parseStatus(line) {
  const out = {};
  line.split(/[|;\n]/).forEach((part) => {
    const m = part.match(/^\s*([A-Z_]+)\s*[=:]\s*(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  });
  return out;
}

const yes = (v) => /^(1|true|on|ok|yes|si|connected)$/i.test(v || '');

const Btn = ({ t, onPress, color = '#1565c0', style, disabled }) => (
  <TouchableOpacity disabled={disabled} onPress={onPress} style={[s.btn, { backgroundColor: color }, style]}>
    <Text style={s.btnT}>{t}</Text>
  </TouchableOpacity>
);
const Row = ({ k, v }) => (<View style={s.row}><Text style={s.k}>{k}</Text><Text style={s.v}>{v || '—'}</Text></View>);
const Field = ({ label, ...p }) => (<View style={{ flex: 1 }}>{!!label && <Text style={s.lbl}>{label}</Text>}<TextInput style={s.in} {...p} /></View>);

export default function App() {
  const dev = useRef(null);
  const sub = useRef(null);
  const [tab, setTab] = useState('inicio');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('2026');
  const [st, setSt] = useState({});
  const [last, setLast] = useState('');
  const [alarms, setAlarms] = useState([]);
  const [form, setForm] = useState(null);
  const [ssid, setSsid] = useState('');
  const [pass, setPass] = useState('');
  const [pulse, setPulse] = useState('3');

  useEffect(() => {
    (async () => {
      const [p, a] = await Promise.all([AsyncStorage.getItem('pin'), AsyncStorage.getItem('alarms')]);
      if (p) setPin(p);
      if (a) setAlarms(JSON.parse(a));
    })();
    return () => disconnect();
  }, []);

  const saveAlarms = (list) => { setAlarms(list); AsyncStorage.setItem('alarms', JSON.stringify(list)); };

  const onData = ({ data }) => {
    const line = String(data).trim();
    if (!line) return;
    setLast(line);
    if (/WIFI|RELAY|TIME/.test(line)) setSt(parseStatus(line));
  };

  async function connect() {
    setBusy(true);
    try {
      if (!(await askPerms())) throw new Error('Permite el acceso a Bluetooth en Ajustes del teléfono.');
      if (!(await BT.isBluetoothEnabled()) && !(await BT.requestBluetoothEnabled())) throw new Error('Activa el Bluetooth.');
      const bonded = await BT.getBondedDevices();
      const d = bonded.find((x) => x.name === DEVICE_NAME);
      if (!d) throw new Error(`Primero vincula "${DEVICE_NAME}" en Ajustes > Bluetooth del teléfono.`);
      const ok = (await d.isConnected()) || (await d.connect({ delimiter: '\n', charset: 'utf-8' }));
      if (!ok) throw new Error('No se pudo conectar.');
      dev.current = d;
      sub.current = d.onDataReceived(onData);
      setConnected(true);
      setTimeout(() => send(`STATUS|${pin}`), 400);
    } catch (e) {
      Alert.alert('Timbre', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    sub.current?.remove();
    sub.current = null;
    try { await dev.current?.disconnect(); } catch {}
    dev.current = null;
    setConnected(false);
  }

  async function send(cmd) {
    if (!dev.current) return Alert.alert('Timbre', 'Primero conecta con el timbre.');
    try { await dev.current.write(cmd + '\n'); }
    catch (e) { Alert.alert('Timbre', 'Se perdió la conexión.'); disconnect(); }
  }

  const status = () => send(`STATUS|${pin}`);
  const syncTime = async () => {
    await send(`SET_TIME|${pin}|${Math.floor(Date.now() / 1000)}`);
    setTimeout(status, 600);
  };

  async function saveAlarm() {
    const f = form;
    const n = { id: +f.id, en: f.en, hr: +f.hr, min: +f.min, sec: +f.sec, mask: f.mask, date: (f.date || '').trim() || 'NONE' };
    if (!(n.id >= 0 && n.id <= 15 && n.hr >= 0 && n.hr <= 23 && n.min >= 0 && n.min <= 59 && n.sec >= 1 && n.sec <= 60))
      return Alert.alert('Revisa los datos', 'Número 0-15, hora 0-23, minutos 0-59, duración 1-60 seg.');
    if (n.date !== 'NONE' && !/^\d{4}-\d{2}-\d{2}$/.test(n.date)) return Alert.alert('Revisa la fecha', 'Usa el formato AAAA-MM-DD o déjala vacía.');
    if (n.date === 'NONE' && !n.mask) return Alert.alert('Elige días', 'Marca al menos un día o pon una fecha.');
    await send(`SET_ALARM|${pin}|${n.id}|${n.en ? 1 : 0}|${n.hr}|${n.min}|${n.sec}|${n.mask}|${n.date}`);
    saveAlarms([...alarms.filter((a) => a.id !== n.id), n].sort((a, b) => a.hr * 60 + a.min - (b.hr * 60 + b.min)));
    setForm(null);
  }

  function delAlarm(a) {
    Alert.alert('Borrar timbre', `¿Borrar el timbre de las ${pad(a.hr)}:${pad(a.min)}?`, [
      { text: 'No' },
      { text: 'Sí, borrar', style: 'destructive', onPress: async () => { await send(`DEL_ALARM|${pin}|${a.id}`); saveAlarms(alarms.filter((x) => x.id !== a.id)); } },
    ]);
  }

  function newAlarm() {
    const used = alarms.map((a) => a.id);
    const id = [...Array(16).keys()].find((i) => !used.includes(i));
    if (id === undefined) return Alert.alert('Timbre', 'Ya hay 16 timbres. Borra uno primero.');
    setForm({ ...EMPTY, id });
  }

  const daysText = (a) => (a.date !== 'NONE' ? `Solo el ${a.date}` : DAYS.filter((_, i) => a.mask & (1 << i)).join(' '));

  const wifiOk = yes(st.WIFI);
  const relayOn = yes(st.RELAY);

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0d47a1" />
      <View style={s.head}>
        <Text style={s.title}>Timbre Escolar</Text>
        <Text style={{ color: connected ? '#a5d6a7' : '#ffcdd2' }}>{connected ? '● Conectado' : '● Sin conexión'}</Text>
      </View>
      <View style={s.tabs}>
        {[['inicio', 'Inicio'], ['alarmas', 'Horarios'], ['ajustes', 'Ajustes']].map(([k, t]) => (
          <TouchableOpacity key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]}>
            <Text style={[s.tabT, tab === k && { color: '#0d47a1' }]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
        {tab === 'inicio' && (<>
          <Btn disabled={busy} t={connected ? 'Desconectar' : busy ? 'Conectando…' : 'Conectar con el timbre'} color={connected ? '#757575' : '#2e7d32'} onPress={connected ? disconnect : connect} />
          <View style={s.card}>
            <Text style={s.h}>Estado</Text>
            <Row k="Internet (Wi-Fi)" v={st.WIFI === undefined ? '' : wifiOk ? `Conectado${st.SSID ? ' a ' + st.SSID : ''}` : 'Sin conexión'} />
            <Row k="Hora del timbre" v={st.TIME} />
            <Row k="¿Hora correcta?" v={st.RELIABLE === undefined ? '' : yes(st.RELIABLE) ? 'Sí' : 'No, sincroniza la hora'} />
            <Row k="Timbre" v={st.RELAY === undefined ? '' : relayOn ? 'SONANDO' : 'Apagado'} />
            <Row k="Último evento" v={st.EVT} />
            <Row k="Horarios guardados" v={st.ALARMS} />
          </View>
          <View style={s.two}>
            <Btn t="Encender" color="#c62828" style={{ flex: 1 }} onPress={() => send('ON')} />
            <Btn t="Apagar" color="#424242" style={{ flex: 1 }} onPress={() => send('OFF')} />
          </View>
          <View style={s.two}>
            <TextInput style={[s.in, { width: 70, textAlign: 'center' }]} keyboardType="number-pad" value={pulse} onChangeText={setPulse} />
            <Btn t="Probar timbre (seg)" color="#ef6c00" style={{ flex: 1 }} onPress={() => send(`TEST_PULSE|${pin}|${Math.min(60, Math.max(1, +pulse || 3))}`)} />
          </View>
          <View style={s.two}>
            <Btn t="Actualizar estado" style={{ flex: 1 }} onPress={status} />
            <Btn t="Poner hora del teléfono" style={{ flex: 1 }} onPress={syncTime} />
          </View>
          {!!last && <Text style={s.last}>Respuesta: {last}</Text>}
        </>)}

        {tab === 'alarmas' && (<>
          {!form && <Btn t="+ Agregar horario" color="#2e7d32" onPress={newAlarm} />}
          {form && (
            <View style={s.card}>
              <Text style={s.h}>{alarms.some((a) => a.id === form.id) ? 'Editar' : 'Nuevo'} horario (n.º {form.id})</Text>
              <View style={s.two}>
                <Field label="Hora (0-23)" keyboardType="number-pad" value={String(form.hr)} onChangeText={(v) => setForm({ ...form, hr: v })} />
                <Field label="Minutos" keyboardType="number-pad" value={String(form.min)} onChangeText={(v) => setForm({ ...form, min: v })} />
                <Field label="Duración (seg)" keyboardType="number-pad" value={String(form.sec)} onChangeText={(v) => setForm({ ...form, sec: v })} />
              </View>
              <Text style={s.lbl}>Días</Text>
              <View style={s.days}>
                {DAYS.map((d, i) => {
                  const on = form.mask & (1 << i);
                  return (
                    <TouchableOpacity key={d} onPress={() => setForm({ ...form, mask: form.mask ^ (1 << i) })} style={[s.day, on && s.dayOn]}>
                      <Text style={{ color: on ? '#fff' : '#333', fontWeight: '600' }}>{d}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Field label="Fecha única (AAAA-MM-DD, opcional)" placeholder="Vacío = todos los días marcados" value={form.date === 'NONE' ? '' : form.date} onChangeText={(v) => setForm({ ...form, date: v })} />
              <View style={[s.row, { marginTop: 8 }]}>
                <Text style={s.k}>Activo</Text>
                <Switch value={form.en} onValueChange={(v) => setForm({ ...form, en: v })} />
              </View>
              <View style={s.two}>
                <Btn t="Guardar" color="#2e7d32" style={{ flex: 1 }} onPress={saveAlarm} />
                <Btn t="Cancelar" color="#757575" style={{ flex: 1 }} onPress={() => setForm(null)} />
              </View>
            </View>
          )}
          {alarms.length === 0 && !form && <Text style={s.empty}>No hay horarios guardados.</Text>}
          {alarms.map((a) => (
            <View key={a.id} style={[s.card, s.alarm, !a.en && { opacity: 0.5 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.alarmT}>{pad(a.hr)}:{pad(a.min)}</Text>
                <Text style={{ color: '#555' }}>{daysText(a)} · {a.sec} seg{a.en ? '' : ' · desactivado'}</Text>
              </View>
              <TouchableOpacity onPress={() => setForm({ ...a })} style={s.small}><Text style={s.smallT}>Editar</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => delAlarm(a)} style={[s.small, { backgroundColor: '#ffebee' }]}><Text style={[s.smallT, { color: '#c62828' }]}>Borrar</Text></TouchableOpacity>
            </View>
          ))}
        </>)}

        {tab === 'ajustes' && (<>
          <View style={s.card}>
            <Text style={s.h}>Internet (Wi-Fi) del timbre</Text>
            <Field label="Nombre de la red" value={ssid} onChangeText={setSsid} autoCapitalize="none" />
            <Field label="Contraseña" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" />
            <Btn t="Guardar Wi-Fi" onPress={() => { if (!ssid) return Alert.alert('Timbre', 'Escribe el nombre de la red.'); send(`SET_WIFI|${pin}|${ssid}|${pass}`); }} />
            <Btn t="Olvidar Wi-Fi" color="#757575" onPress={() => send(`CLEAR_WIFI|${pin}`)} />
            <Btn t="Poner hora desde Internet" color="#00838f" onPress={() => { send(`SYNC_NTP|${pin}`); setTimeout(status, 1500); }} />
          </View>
          <View style={s.card}>
            <Text style={s.h}>Clave del timbre (PIN)</Text>
            <Field value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry />
            <Btn t="Guardar PIN" onPress={() => { AsyncStorage.setItem('pin', pin); Alert.alert('Timbre', 'PIN guardado.'); }} />
          </View>
        </>)}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f2f4f7' },
  head: { backgroundColor: '#0d47a1', paddingTop: 36, paddingBottom: 12, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  title: { color: '#fff', fontSize: 22, fontWeight: '700' },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', elevation: 2 },
  tab: { flex: 1, padding: 12, alignItems: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  tabOn: { borderColor: '#0d47a1' },
  tabT: { fontSize: 16, color: '#666', fontWeight: '600' },
  btn: { padding: 14, borderRadius: 10, alignItems: 'center', marginVertical: 5 },
  btnT: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginVertical: 6, elevation: 1 },
  h: { fontSize: 17, fontWeight: '700', marginBottom: 8, color: '#0d47a1' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5 },
  k: { color: '#555', fontSize: 15 },
  v: { fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 8 },
  two: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  lbl: { color: '#555', marginTop: 6, marginBottom: 2 },
  in: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 10, fontSize: 16, backgroundColor: '#fff', marginBottom: 4 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  day: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#e0e0e0' },
  dayOn: { backgroundColor: '#1565c0' },
  alarm: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alarmT: { fontSize: 26, fontWeight: '700' },
  small: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#e3f2fd' },
  smallT: { color: '#1565c0', fontWeight: '700' },
  empty: { textAlign: 'center', color: '#777', marginTop: 20 },
  last: { marginTop: 10, color: '#777', fontSize: 12 },
});
