// Inicio: conexión con el módulo HC-05/HC-06, estado (STATUS), control manual del relé y hora.
import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Btn, Card, Info, Field, Note, s, C } from '../ui';
import { RELAY_LABEL, RTC_TXT, TSRC_TXT, TSTAT_TXT, clamp, daysText, epochText, evtText, pad, val, yes } from '../protocol';

export default function Inicio({ t }) {
  const { st, connected, busy, alarms, device, devices } = t;
  const [secs, setSecs] = useState('3');
  const relay = st.RELAY === undefined ? undefined : yes(st.RELAY) ? 'Encendido (sonando)' : 'Apagado';
  const reliable = st.RELIABLE === undefined ? undefined : yes(st.RELIABLE);
  const tstat = val(st.TSTAT) && (TSTAT_TXT[st.TSTAT] || st.TSTAT);
  const source = val(st.TSRC) && (TSRC_TXT[st.TSRC] || st.TSRC);
  const rtc = val(st.RTC) && (RTC_TXT[st.RTC] || st.RTC);
  const active = alarms.filter((a) => a.en);
  const sec = clamp(secs, 1, 60, 3);

  return (<>
    <Note tip>
      Todas las órdenes usan la contraseña (PIN) guardada en Ajustes; por defecto 2026. El reloj RTC DS3231 necesita su pila para conservar la hora cuando se va la luz.
    </Note>

    <Card title="Conexión Bluetooth">
      <View style={s.grid}>
        <Info k="Estado" v={connected ? 'Conectado' : 'Desconectado'} color={connected ? C.green : C.red} />
        <Info k="Módulo del timbre" v={device ? device.name : 'Sin elegir'} />
      </View>
      <Btn disabled={busy} t={connected ? 'Desconectar' : busy ? 'Conectando…' : 'Conectar'} color={connected ? C.gray : C.green} onPress={connected ? t.disconnect : t.connect} />
      {!connected && <Note>Primera vez: vincule el módulo (HC-05 / HC-06) en Ajustes → Bluetooth del teléfono con el PIN 2026 (o 1234 si el módulo no se cambió) y pulse "Conectar".</Note>}
      {devices && (
        <View style={s.item}>
          <Text style={s.lbl}>¿Cuál es el timbre?</Text>
          {devices.length === 0 && <Note>No hay equipos vinculados. Vincule el módulo en el Bluetooth del teléfono.</Note>}
          {devices.map((d) => (
            <Btn key={d.address} light t={`${d.name}${d.known ? '  (recomendado)' : ''}`} onPress={() => t.chooseDevice(d)} />
          ))}
          <Btn light t="Cancelar" color={C.gray} onPress={t.hideDevices} />
        </View>
      )}
    </Card>

    <Card title="Estado del timbre">
      <View style={s.grid}>
        <Info k="Fecha y hora del timbre" v={val(st.TIME) || epochText(st.EPOCH)} />
        <Info k="Reloj RTC (DS3231)" v={rtc && (val(st.RTC_TIME) ? `${rtc} · ${st.RTC_TIME}` : rtc)} color={st.RTC === 'OK' ? C.green : rtc ? C.red : undefined} />
        {source !== undefined && <Info k="Origen de la hora" v={source} />}
        {reliable !== undefined && <Info k="Hora" v={`${reliable ? 'Confiable' : 'No confiable'}${tstat ? ' · ' + tstat : ''}`} color={reliable ? C.green : C.red} />}
        <Info k={`Timbre (${RELAY_LABEL})`} v={relay} color={relay && relay !== 'Apagado' ? C.red : undefined} />
        {val(st.EVT) !== undefined && <Info k="Último evento" v={evtText(val(st.EVT))} />}
      </View>
      {st.RTC === 'SIN_HORA' && <Note tip>El reloj RTC no tiene hora (¿sin pila?). Pulse "Poner la hora con este teléfono" (abajo).</Note>}
      {st.RTC === 'NO_DETECTADO' && <Note tip>El reloj RTC no responde: avise al técnico (cables A4/A5 o alimentación).</Note>}
      <Text style={s.lbl}>Horarios activos ({active.length} de {alarms.length})</Text>
      {active.length === 0 && <Note>No hay horarios activos.</Note>}
      {active.map((a) => (
        <Text key={a.id} style={s.k}>{pad(a.hr)}:{pad(a.min)} · {daysText(a)} · {a.sec} s</Text>
      ))}
      <Btn t="Actualizar estado" onPress={() => t.refresh()} />
      {!!t.last && <Text style={s.last}>{t.last}</Text>}
    </Card>

    <Card title="Control manual del timbre">
      <Note>Estos botones activan directamente el relé del timbre (pin 8 del Arduino). Si la contraseña es incorrecta la app lo avisa y el timbre no hace nada.</Note>
      <View style={s.two}>
        <Btn t="Encender timbre" color={C.red} style={s.grow} onPress={t.on} />
        <Btn t="Apagar timbre" color={C.gray} style={s.grow} onPress={t.off} />
      </View>
      <Note>"Encender" deja el timbre sonando hasta pulsar "Apagar".</Note>
      <Text style={s.lbl}>Pulso de prueba</Text>
      <Note>Hace sonar el timbre los segundos indicados (1 a 60) y lo apaga solo. No crea horarios.</Note>
      <View style={s.two}>
        <Field style={{ flexBasis: 80 }} placeholder="seg" keyboardType="number-pad" value={secs} onChangeText={setSecs} accessibilityLabel="Segundos de prueba" />
        <Btn t={`Probar timbre ${sec} s`} color={C.orange} style={s.grow} onPress={() => t.testPulse(sec)} />
      </View>
    </Card>

    <Card title="Hora del timbre">
      <Note>Pone la hora de este teléfono en el Arduino y en el reloj RTC DS3231. Úsela la primera vez, si cambió la pila o si la hora no es correcta.</Note>
      <Btn t="Poner la hora con este teléfono" color={C.teal} onPress={t.syncPhone} />
    </Card>
  </>);
}
