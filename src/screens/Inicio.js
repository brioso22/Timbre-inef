// Inicio: conexión con el módulo HC-05/HC-06, estado (STATUS), control manual del relé y hora.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Info, Field, Note, Badge, Section, Wrap, T, s, C } from '../ui';
import { RELAY_LABEL, RTC_TXT, TSRC_TXT, TSTAT_TXT, clamp, daysText, epochText, evtText, pad, val, yes } from '../protocol';

export default function Inicio({ t }) {
  const { st, connected, busy, alarms, device, devices } = t;
  const [secs, setSecs] = useState('3');
  const relayOn = st.RELAY === undefined ? undefined : yes(st.RELAY);
  const reliable = st.RELIABLE === undefined ? undefined : yes(st.RELIABLE);
  const tstat = val(st.TSTAT) && (TSTAT_TXT[st.TSTAT] || st.TSTAT);
  const source = val(st.TSRC) && (TSRC_TXT[st.TSRC] || st.TSRC);
  const rtc = val(st.RTC) && (RTC_TXT[st.RTC] || st.RTC);
  const active = alarms.filter((a) => a.en);
  const sec = clamp(secs, 1, 60, 3);
  const off = !connected; // sin conexión los botones de órdenes se ven desactivados

  return (<>
    <Card title="Conexión Bluetooth" subtitle={device ? `Módulo: ${device.name}` : 'Módulo HC-05 / HC-06 sin elegir'}
      right={<Badge t={connected ? 'Conectado' : 'Desconectado'} tone={connected ? 'ok' : 'bad'} />}>
      <Btn disabled={busy} t={connected ? 'Desconectar' : busy ? 'Conectando…' : 'Conectar al timbre'}
        color={connected ? C.neutral : C.primary} variant={connected ? 'outline' : 'solid'} onPress={connected ? t.disconnect : t.connect} />
      {!connected && !devices && (
        <Note>Primera vez: vincule el módulo en Ajustes → Bluetooth del teléfono (PIN 2026, o 1234 si no se cambió) y pulse "Conectar al timbre".</Note>
      )}
      {devices && (
        <View style={s.divider} />
      )}
      {devices && (<>
        <Section>¿Cuál es el timbre?</Section>
        {devices.length === 0 && <Note tone="warn">No hay equipos vinculados. Vincule el módulo en el Bluetooth del teléfono.</Note>}
        {devices.map((d) => (
          <Btn key={d.address} variant="outline" color={d.known ? C.primary : C.neutral}
            t={`${d.name}${d.known ? ' · recomendado' : ''}`} onPress={() => t.chooseDevice(d)} />
        ))}
        <Btn variant="outline" color={C.neutral} t="Cancelar" onPress={t.hideDevices} />
      </>)}
    </Card>

    <Card title="Estado del timbre" subtitle="Datos que responde el Arduino (STATUS)">
      <View style={s.grid}>
        <Info k="Fecha y hora del timbre" v={val(st.TIME) || epochText(st.EPOCH)} />
        <Info k="Reloj RTC (DS3231)" v={rtc && (val(st.RTC_TIME) ? `${rtc} · ${st.RTC_TIME}` : rtc)} tone={st.RTC === 'OK' ? 'ok' : rtc ? 'bad' : undefined} />
        <Info k={`Timbre (${RELAY_LABEL})`} v={relayOn === undefined ? undefined : relayOn ? 'Encendido · sonando' : 'Apagado'} tone={relayOn === undefined ? undefined : relayOn ? 'warn' : 'off'} />
        {reliable !== undefined && <Info k="Hora" v={`${reliable ? 'Confiable' : 'No confiable'}${tstat ? ' · ' + tstat : ''}`} tone={reliable ? 'ok' : 'bad'} />}
        {source !== undefined && <Info k="Origen de la hora" v={source} />}
        {val(st.EVT) !== undefined && <Info k="Último evento" v={evtText(val(st.EVT))} />}
      </View>
      {st.RTC === 'SIN_HORA' && <Note tone="warn">El reloj RTC no tiene hora (¿pila agotada?). Pulse "Poner la hora con este teléfono", más abajo.</Note>}
      {st.RTC === 'NO_DETECTADO' && <Note tone="bad">El reloj RTC no responde: avise al técnico (cables A4/A5 o alimentación).</Note>}

      <Section>Horarios activos · {active.length} de {alarms.length}</Section>
      {active.length === 0 && <Note>No hay horarios activos.</Note>}
      {active.map((a) => (
        <View key={a.id} style={s.listItem}>
          <T style={s.time}>{pad(a.hr)}:{pad(a.min)}</T>
          <T style={[s.shrink, { color: C.muted }]}>{daysText(a)} · {a.sec} s</T>
        </View>
      ))}
      <Btn variant="outline" t="Actualizar estado" disabled={off} onPress={() => t.refresh()} />
      {!!t.last && <T style={s.last} accessibilityLiveRegion="polite">{t.last}</T>}
    </Card>

    <Card title="Control manual" subtitle="Activa directamente el relé del timbre (pin 8)">
      <Wrap>
        <Btn t="Encender" color={C.danger} style={s.grow} disabled={off} onPress={t.on} accessibilityLabel="Encender timbre" />
        <Btn t="Apagar" color={C.neutral} style={s.grow} disabled={off} onPress={t.off} accessibilityLabel="Apagar timbre" />
      </Wrap>
      <Note>"Encender" deja el timbre sonando hasta pulsar "Apagar".</Note>
      <View style={s.divider} />
      <Section>Pulso de prueba</Section>
      <Wrap style={{ alignItems: 'flex-end' }}>
        <Field style={{ flexGrow: 0, flexBasis: 96 }} label="Segundos" keyboardType="number-pad" maxLength={2} value={secs} onChangeText={setSecs} accessibilityLabel="Segundos de prueba" />
        <Btn t={`Probar ${sec} s`} color={C.accent} style={s.grow} disabled={off} onPress={() => t.testPulse(sec)} accessibilityLabel={`Probar timbre ${sec} segundos`} />
      </Wrap>
      <Note>Suena de 1 a 60 segundos y se apaga solo. No crea horarios.</Note>
    </Card>

    <Card title="Hora del timbre" subtitle="Reloj RTC DS3231 con pila de respaldo">
      <Note>Envía la hora de este teléfono al Arduino y al reloj RTC. Úselo la primera vez, al cambiar la pila o si la hora no es correcta.</Note>
      <Btn t="Poner la hora con este teléfono" color={C.teal} disabled={off} onPress={t.syncPhone} />
    </Card>

    <Note tone="info">Todas las órdenes llevan la contraseña (PIN) de Ajustes; por defecto 2026. Si es incorrecta, la app lo avisa y el timbre no hace nada.</Note>
  </>);
}
