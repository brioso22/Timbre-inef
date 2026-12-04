// Inicio: estado del timbre, conexión Bluetooth, control manual del relé y hora.
import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Btn, Card, Info, Field, Note, s, C } from '../ui';
import { DEVICE_NAME, RTC_TXT, TSRC_TXT, TSTAT_TXT, clamp, epochText, evtText, pick, signalText, val, yes } from '../protocol';

export default function Inicio({ t }) {
  const { st, connected, busy, alarms } = t;
  const [secs, setSecs] = useState('3');
  const known = st.WIFI !== undefined;
  const wifiOk = yes(st.WIFI);
  const relay = st.RELAY === undefined ? undefined : yes(st.RELAY) ? 'Sonando (encendido)' : 'Apagado';
  const reliable = st.RELIABLE === undefined ? undefined : yes(st.RELIABLE);
  const tstat = val(st.TSTAT) && (TSTAT_TXT[st.TSTAT] || st.TSTAT);
  const reliability = reliable === undefined ? undefined : `${reliable ? 'Confiable' : 'No confiable'}${tstat ? ' · ' + tstat : ''}`;
  const source = val(st.TSRC) && (TSRC_TXT[st.TSRC] || st.TSRC);
  const rtc = val(st.RTC) && (RTC_TXT[st.RTC] || st.RTC);
  const active = alarms.filter((a) => a.en).length;
  const sec = clamp(secs, 1, 60, 3);

  return (<>
    <Note tip>
      Recuerda: el reloj RTC necesita su pila instalada para conservar la hora cuando se va la luz. Todas las órdenes usan la contraseña (PIN) de Ajustes; por defecto 2026.
    </Note>

    <Card title="Conexión Bluetooth">
      <View style={s.grid}>
        <Info k="Estado" v={connected ? 'Conectado' : 'Desconectado'} color={connected ? C.green : C.red} />
        <Info k="Equipo" v={DEVICE_NAME} />
      </View>
      <Btn disabled={busy} t={connected ? 'Desconectar' : busy ? 'Conectando…' : 'Conectar'} color={connected ? C.gray : C.green} onPress={connected ? t.disconnect : t.connect} />
      {!connected && <Note>Primera vez: vincula "{DEVICE_NAME}" en Ajustes → Bluetooth del teléfono (si pide PIN, es 2026) y luego pulsa "Conectar".</Note>}
    </Card>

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
        <Info k="Timbre (relé GPIO 23)" v={relay} color={relay && relay !== 'Apagado' ? C.red : undefined} />
        <Info k="Último evento" v={evtText(val(st.EVT))} />
        <Info k="Horarios activos" v={`${active} de ${alarms.length}`} />
      </View>
      {reliable === false && <Note tip>Sin hora confiable los horarios automáticos no suenan. Sincroniza la hora (abajo).</Note>}
      {st.RTC === 'SIN_HORA' && <Note tip>El reloj RTC perdió la hora (probablemente sin pila). Se repone al sincronizar la hora.</Note>}
      {st.RTC === 'NO_DETECTADO' && <Note tip>El reloj RTC no responde: revisa sus cables. Sin él, tras un corte de luz hace falta Internet o sincronizar desde el teléfono.</Note>}
      <Btn t="Actualizar estado" onPress={() => t.refresh()} />
      {!!t.last && <Text style={s.last}>{t.last}</Text>}
    </Card>

    <Card title="Control manual del timbre">
      <Note>Estos botones encienden y apagan el timbre (relé del ESP32, GPIO 23). La app avisa si la contraseña es incorrecta y en ese caso el timbre no hace nada.</Note>
      <View style={s.two}>
        <Btn t="Encender timbre" color={C.red} style={s.grow} onPress={t.on} />
        <Btn t="Apagar timbre" color={C.gray} style={s.grow} onPress={t.off} />
      </View>
      <Note>"Encender" deja el timbre sonando hasta pulsar "Apagar".</Note>
      <Text style={s.lbl}>Probar timbre</Text>
      <Note>Hace sonar el timbre los segundos indicados (1 a 60) y lo apaga solo. No crea horarios. Solo funciona si la hora del timbre es confiable; si no, sincroniza la hora abajo o usa "Encender" y "Apagar".</Note>
      <View style={s.two}>
        <Field style={{ flexBasis: 80 }} placeholder="seg" keyboardType="number-pad" value={secs} onChangeText={setSecs} accessibilityLabel="Segundos de prueba" />
        <Btn t={`Probar timbre ${sec} s`} color={C.orange} style={s.grow} onPress={() => t.testPulse(sec)} />
      </View>
    </Card>

    <Card title="Sincronizar hora">
      <Note>Pone en hora el ESP32 y también el reloj RTC de respaldo.</Note>
      <View style={s.two}>
        <Btn t="Por Internet (NTP)" color={C.teal} style={s.grow} onPress={t.syncNtp} />
        <Btn t="Con este teléfono" color={C.teal} style={s.grow} onPress={t.syncPhone} />
      </View>
    </Card>
  </>);
}
