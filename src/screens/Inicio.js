// Inicio: conexión BT, control manual, estado y reloj del ESP32.
import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Btn, Card, Info, Field, Note, s, C } from '../ui';
import { DEVICE_NAME, TSTAT_TXT, clamp, epochText, evtText, pick, signalText, val, yes } from '../protocol';

export default function Inicio({ t }) {
  const { st, connected, busy, alarms } = t;
  const [secs, setSecs] = useState('3');
  const known = st.WIFI !== undefined;
  const wifiOk = yes(st.WIFI);
  // El firmware no marca RELAY=1 con "ON" manual: se deduce del último evento.
  const relay = st.RELAY === undefined ? undefined : yes(st.RELAY) ? 'Encendido' : st.EVT === 'MANUAL_ON' ? 'Encendido (manual)' : 'Apagado';
  const reliable = st.RELIABLE === undefined ? undefined : yes(st.RELIABLE);

  return (<>
    <Card title="Bluetooth">
      <View style={s.grid}>
        <Info k="Estado" v={connected ? 'Conectado' : 'Desconectado'} color={connected ? C.green : C.red} />
        <Info k="Equipo" v={DEVICE_NAME} />
        <Info k="Señal BT" v={signalText(pick(st, 'BT_RSSI', 'BTRSSI', 'SIGNAL', 'CALIDAD'))} />
      </View>
      <Btn disabled={busy} t={connected ? 'Desconectar BT' : busy ? 'Conectando…' : 'Conectar BT'} color={connected ? C.gray : C.green} onPress={connected ? t.disconnect : t.connect} />
      {!connected && <Note tip>Primera vez o equipo nuevo: vincula "{DEVICE_NAME}" en Ajustes → Bluetooth del teléfono. Android pedirá el PIN 2026.</Note>}
    </Card>

    <Card title="Control del timbre">
      <View style={s.grid}>
        <Info k="Timbre" v={relay} color={relay && relay !== 'Apagado' ? C.red : undefined} />
        <Info k="Último evento" v={evtText(val(st.EVT))} />
        <Info k="Horarios activos" v={`${alarms.filter((a) => a.en).length} de ${alarms.length}`} />
      </View>
      <View style={s.two}>
        <Btn t="Encender" color={C.red} style={s.grow} onPress={t.on} />
        <Btn t="Apagar" color={C.gray} style={s.grow} onPress={t.off} />
      </View>
      <Note>"Encender" lo deja sonando hasta pulsar "Apagar".</Note>
      <Text style={s.lbl}>Probar timbre</Text>
      <Note>Suena solo los segundos indicados (1 a 60) y se apaga solo. No crea horario ni lo deja encendido.</Note>
      <View style={s.two}>
        <Field style={{ flexBasis: 80 }} placeholder="seg" keyboardType="number-pad" value={secs} onChangeText={setSecs} accessibilityLabel="Segundos de prueba" />
        <Btn t={`Probar ${clamp(secs, 1, 60, 3)} s`} color={C.orange} style={s.grow} onPress={() => t.testPulse(clamp(secs, 1, 60, 3))} />
      </View>
    </Card>

    <Card title="Fecha y hora del timbre">
      <View style={s.grid}>
        <Info k="Fecha y hora" v={val(st.TIME) || epochText(st.EPOCH)} />
        <Info k="Hora" v={reliable === undefined ? undefined : reliable ? 'Confiable' : 'No confiable'} color={reliable === undefined ? undefined : reliable ? C.green : C.red} />
        <Info k="Origen" v={val(st.TSTAT) && (TSTAT_TXT[st.TSTAT] || st.TSTAT)} />
      </View>
      {reliable === false && <Note tip>Sin hora confiable los horarios y la prueba no suenan. Sincroniza la hora.</Note>}
      <Text style={s.lbl}>Sincronizar hora</Text>
      <View style={s.two}>
        <Btn t="Internet (NTP)" color={C.teal} style={s.grow} onPress={t.syncNtp} />
        <Btn t="Este teléfono" color={C.teal} style={s.grow} onPress={t.syncPhone} />
      </View>
    </Card>

    <Card title="Internet (Wi-Fi) del timbre">
      <View style={s.grid}>
        <Info k="Estado" v={known ? (wifiOk ? 'Conectado' : 'Desconectado') : undefined} color={known ? (wifiOk ? C.green : C.red) : undefined} />
        <Info k="Red" v={val(st.SSID) || (known ? 'Ninguna guardada' : undefined)} />
        <Info k="IP" v={val(st.IP) || (known ? 'Sin IP' : undefined)} />
        <Info k="Señal Wi-Fi" v={signalText(pick(st, 'WIFI_RSSI', 'WRSSI', 'RSSI'))} />
      </View>
    </Card>

    <Btn t="Actualizar estado" onPress={t.refresh} />
    {!!t.last && <Text style={s.last}>{t.last}</Text>}
  </>);
}
