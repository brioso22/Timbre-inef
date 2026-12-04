// Inicio: panel de estado (Wi-Fi, hora, RTC, relé, horarios), Bluetooth y control manual.
import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Btn, Card, Info, Field, Note, s, C } from '../ui';
import { DEVICE_NAME, RTC_TXT, TSRC_TXT, TSTAT_TXT, clamp, epochText, evtText, pick, signalText, val, yes } from '../protocol';

export default function Inicio({ t }) {
  const { st, connected, busy, alarms } = t;
  const [secs, setSecs] = useState('3');
  const known = st.WIFI !== undefined;
  const wifiOk = yes(st.WIFI);
  // Firmware antiguo no marcaba RELAY=1 con "ON" manual: se deduce del último evento.
  const relay = st.RELAY === undefined ? undefined : yes(st.RELAY) ? 'Encendido' : st.EVT === 'MANUAL_ON' ? 'Encendido (manual)' : 'Apagado';
  const reliable = st.RELIABLE === undefined ? undefined : yes(st.RELIABLE);
  const tstat = val(st.TSTAT) && (TSTAT_TXT[st.TSTAT] || st.TSTAT);
  const reliability = reliable === undefined ? undefined : `${reliable ? 'Confiable' : 'No confiable'}${tstat ? ' · ' + tstat : ''}`;
  const source = val(st.TSRC) && (TSRC_TXT[st.TSRC] || st.TSRC);
  const rtc = val(st.RTC) && (RTC_TXT[st.RTC] || st.RTC);
  const pairOpen = st.PAIR === undefined ? undefined : yes(st.PAIR);
  const active = alarms.filter((a) => a.en).length;

  return (<>
    <Note tip>
      Recuerda: instala la pila del reloj RTC para que el timbre conserve la hora sin luz. Para vincular un teléfono nuevo, mantén presionado 3 s el pulsador del timbre (GPIO 4) hasta que el LED verde parpadee rápido (60 s para vincular). No lo mantengas presionado al encender el timbre.
    </Note>

    <Card title="Estado del timbre">
      <View style={s.grid}>
        <Info k="Red Wi-Fi" v={val(st.SSID) || (known ? 'Ninguna guardada' : undefined)} />
        <Info k="Wi-Fi" v={known ? (wifiOk ? 'Conectado' : 'Desconectado') : undefined} color={known ? (wifiOk ? C.green : C.red) : undefined} />
        <Info k="IP" v={val(st.IP) || (known ? 'Sin IP' : undefined)} />
        <Info k="Señal Wi-Fi" v={signalText(pick(st, 'WIFI_RSSI', 'WRSSI', 'RSSI'))} />
        <Info k="Fecha y hora del ESP32" v={val(st.TIME) || epochText(st.EPOCH)} />
        <Info k="Origen de la hora" v={source} />
        <Info k="Confiabilidad" v={reliability} color={reliable === undefined ? undefined : reliable ? C.green : C.red} />
        <Info k="Reloj RTC" v={rtc && (val(st.RTC_TIME) ? `${rtc} · ${st.RTC_TIME}` : rtc)} color={st.RTC === 'OK' ? C.green : rtc ? C.orange : undefined} />
        <Info k="Relé (timbre)" v={relay} color={relay && relay !== 'Apagado' ? C.red : undefined} />
        <Info k="Último evento" v={evtText(val(st.EVT))} />
        <Info k="Horarios activos" v={`${active} de ${alarms.length}`} />
      </View>
      {reliable === false && <Note tip>Sin hora confiable los horarios y la prueba no suenan. Sincroniza la hora (abajo).</Note>}
      {st.RTC === 'SIN_HORA' && <Note tip>El RTC perdió la hora (probablemente sin pila). Se repone al sincronizar por Internet o desde el teléfono.</Note>}
      <Btn t="Actualizar estado" onPress={t.refresh} />
      {!!t.last && <Text style={s.last}>{t.last}</Text>}
    </Card>

    <Card title="Bluetooth">
      <View style={s.grid}>
        <Info k="Estado" v={connected ? 'Conectado' : 'Desconectado'} color={connected ? C.green : C.red} />
        <Info k="Equipo" v={DEVICE_NAME} />
        <Info k="Emparejamiento" v={pairOpen === undefined ? undefined : pairOpen ? `Abierto (${st.PAIR_LEFT || 0} s)` : 'Cerrado: solo teléfonos ya vinculados'} color={pairOpen ? C.orange : undefined} />
      </View>
      <Btn disabled={busy} t={connected ? 'Desconectar BT' : busy ? 'Conectando…' : 'Conectar BT'} color={connected ? C.gray : C.green} onPress={connected ? t.disconnect : t.connect} />
      {!connected && <Note>Teléfono nuevo: usa el pulsador (GPIO 4) y luego vincula "{DEVICE_NAME}" en Ajustes → Bluetooth del teléfono con el PIN 2026.</Note>}
    </Card>

    <Card title="Control manual">
      <View style={s.two}>
        <Btn t="Encender" color={C.red} style={s.grow} onPress={t.on} />
        <Btn t="Apagar" color={C.gray} style={s.grow} onPress={t.off} />
      </View>
      <Note>"Encender" deja el timbre sonando hasta pulsar "Apagar".</Note>
      <Text style={s.lbl}>Probar timbre</Text>
      <Note>Suena solo los segundos indicados (1 a 60) y se apaga solo. No crea horarios. Necesita hora confiable.</Note>
      <View style={s.two}>
        <Field style={{ flexBasis: 80 }} placeholder="seg" keyboardType="number-pad" value={secs} onChangeText={setSecs} accessibilityLabel="Segundos de prueba" />
        <Btn t={`Probar ${clamp(secs, 1, 60, 3)} s`} color={C.orange} style={s.grow} onPress={() => t.testPulse(clamp(secs, 1, 60, 3))} />
      </View>
    </Card>

    <Card title="Sincronizar hora">
      <Note>Actualiza el reloj del ESP32 y también el RTC de respaldo.</Note>
      <View style={s.two}>
        <Btn t="Internet (NTP)" color={C.teal} style={s.grow} onPress={t.syncNtp} />
        <Btn t="Este teléfono" color={C.teal} style={s.grow} onPress={t.syncPhone} />
      </View>
    </Card>
  </>);
}
