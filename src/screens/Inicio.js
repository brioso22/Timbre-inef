// Inicio: hora del ESP32 y su fuente (NTP / teléfono / RTC), estado Wi-Fi, RTC y relé, control manual.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Info, Field, Note, Badge, Section, Wrap, T, s, C } from '../ui';
import { RELAY_LABEL, RTC_TXT, TSRC_TXT, TSTAT_TXT, clamp, daysText, evtText, pad, signalText, splitTime, val, yes } from '../protocol';

const SRC_TONE = { NTP: 'ok', TELEFONO: 'info', RTC: 'info', NINGUNO: 'bad' };

export default function Inicio({ t, go }) {
  const { st, connected, busy, alarms, device, devices } = t;
  const [secs, setSecs] = useState('3');
  const has = st.TIME !== undefined || st.RTC !== undefined; // ya llegó un STATUS
  const now = splitTime(val(st.TIME));
  const wifiOn = st.WIFI === undefined ? undefined : yes(st.WIFI);
  const relayOn = st.RELAY === undefined ? undefined : yes(st.RELAY);
  const reliable = st.RELIABLE === undefined ? undefined : yes(st.RELIABLE);
  const ssid = val(st.SSID);
  const src = st.TSRC || 'NINGUNO';
  const active = alarms.filter((a) => a.en);
  const sec = clamp(secs, 1, 60, 3);
  const off = !connected;

  return (<>
    <Card title="Conexión Bluetooth" subtitle={device ? `Equipo: ${device.name}` : 'Timbre-Escolar-BT'}
      right={<Badge t={connected ? 'Conectado' : 'Desconectado'} tone={connected ? 'ok' : 'bad'} />}>
      <Btn disabled={busy} t={connected ? 'Desconectar' : busy ? 'Conectando…' : 'Conectar al timbre'}
        color={connected ? C.neutral : C.primary} variant={connected ? 'outline' : 'solid'} onPress={connected ? t.disconnect : t.connect} />
      {!connected && !devices && (
        <Note>Primera vez: vincule "Timbre-Escolar-BT" en Ajustes → Bluetooth del teléfono (PIN 2026) y pulse "Conectar al timbre".</Note>
      )}
      {devices && (<>
        <View style={s.divider} />
        <Section>¿Cuál es el timbre?</Section>
        {devices.length === 0 && <Note tone="warn">No hay equipos vinculados. Vincule "Timbre-Escolar-BT" en el Bluetooth del teléfono.</Note>}
        {devices.map((d) => (
          <Btn key={d.address} variant="outline" color={d.known ? C.primary : C.neutral}
            t={`${d.name}${d.known ? ' · recomendado' : ''}`} onPress={() => t.chooseDevice(d)} />
        ))}
        <Btn variant="outline" color={C.neutral} t="Cancelar" onPress={t.hideDevices} />
      </>)}
    </Card>

    {has && (
      <Card title="Diagnóstico" subtitle={connected ? 'Se revisa solo cada 30 segundos' : 'Último estado recibido (sin conexión)'}
        right={<Badge t={t.faults.length ? `${t.faults.length} ${t.faults.length === 1 ? 'falla' : 'fallas'}` : 'Todo correcto'} tone={t.faults.some((f) => f.level === 'bad') ? 'bad' : t.faults.length ? 'warn' : 'ok'} />}>
        {t.faults.length === 0 && <Note tone="ok">✓ Fecha, hora, reloj RTC y Wi-Fi correctos. Los horarios sonarán con normalidad.</Note>}
        {t.faults.some((f) => f.level === 'bad') && (
          <Note tone="bad">El timbre NO suena en los horarios mientras la fecha/hora sea incorrecta, para no sonar a deshoras.</Note>
        )}
        {t.faults.map((f) => (
          <View key={f.code} style={[s.fault, f.level === 'bad' ? s.faultBad : s.faultWarn]} accessibilityRole="alert">
            <T style={[s.faultTitle, f.level === 'bad' ? s.faultBadText : s.faultWarnText]}>{f.level === 'bad' ? '⛔ ' : '⚠ '}{f.title}</T>
            <T style={[s.faultFix, f.level === 'bad' ? s.faultBadText : s.faultWarnText]}>→ {f.fix}</T>
          </View>
        ))}
      </Card>
    )}

    <Card title="Hora del timbre" subtitle="Reloj interno del ESP32 (campo TIME del estado)">
      <View style={s.clock}>
        <T style={s.clockTime} accessibilityLabel={now ? `Hora del timbre ${now.time}` : 'Hora sin dato'}>{now ? now.time : '--:--:--'}</T>
        <T style={s.clockDate}>{now ? now.date : has ? 'El timbre no tiene hora válida' : 'Conéctese para ver la hora'}</T>
      </View>
      {has && (
        <Wrap style={{ justifyContent: 'center', marginBottom: 8 }}>
          <Badge t={`Fuente: ${TSRC_TXT[src] || src}`} tone={SRC_TONE[src] || 'off'} />
          {reliable !== undefined && <Badge t={reliable ? 'Hora confiable' : 'Hora NO confiable'} tone={reliable ? 'ok' : 'bad'} />}
        </Wrap>
      )}

      <Section>Estado del sistema</Section>
      <View style={s.grid}>
        <Info k="Wi-Fi" v={wifiOn === undefined ? undefined : wifiOn ? 'Conectado' : 'Desconectado'} tone={wifiOn === undefined ? undefined : wifiOn ? 'ok' : 'bad'} />
        <Info k="Reloj RTC DS3231" v={val(st.RTC) && (RTC_TXT[st.RTC] || st.RTC)} tone={!val(st.RTC) ? undefined : st.RTC === 'OK' ? 'ok' : 'bad'} />
        <Info k={`Timbre (${RELAY_LABEL})`} v={relayOn === undefined ? undefined : relayOn ? 'Sonando' : 'Apagado'} tone={relayOn === undefined ? undefined : relayOn ? 'bad' : 'ok'} />
      </View>

      {/* Respaldo: sin Wi-Fi el ESP32 sigue con la hora del RTC (pila) */}
      {wifiOn === false && st.RTC === 'OK' && (
        <Note tone="info">🔋 Sin Wi-Fi: el timbre sigue funcionando con la hora del reloj RTC DS3231, respaldado por su batería. Los horarios suenan con normalidad y el ESP32 reintenta el Wi-Fi cada 5 minutos.</Note>
      )}
      {wifiOn === false && st.RTC !== undefined && st.RTC !== 'OK' && (
        <Note tone="bad">Sin Wi-Fi y el reloj RTC {st.RTC === 'SIN_HORA' ? 'no tiene hora (¿pila agotada?)' : 'no responde'}: pulse "Poner la hora con este teléfono" más abajo{st.RTC === 'NO_DETECTADO' ? ' y avise al técnico (GPIO 21/22)' : ''}.</Note>
      )}
      {wifiOn === true && st.RTC === 'SIN_HORA' && <Note tone="warn">El reloj RTC no tiene hora. Pulse "Sincronizar con Internet" para guardarla también en el RTC.</Note>}
      {wifiOn === true && st.RTC === 'NO_DETECTADO' && <Note tone="warn">El reloj RTC no responde: si se corta el Wi-Fi no habrá respaldo. Avise al técnico (GPIO 21/22).</Note>}

      <View style={s.grid}>
        {wifiOn !== undefined && <Info k="Red Wi-Fi" v={ssid || 'Sin red guardada'} />}
        {wifiOn && <Info k="Dirección IP" v={val(st.IP)} />}
        {wifiOn && val(st.RSSI) && <Info k="Señal Wi-Fi" v={signalText(st.RSSI)} />}
        {val(st.RTC_TIME) && <Info k="Hora guardada en el RTC" v={st.RTC_TIME} />}
        {val(st.TSTAT) && <Info k="Detalle de la hora" v={TSTAT_TXT[st.TSTAT] || st.TSTAT} />}
        {val(st.EVT) && <Info k="Último evento" v={evtText(val(st.EVT))} />}
      </View>
      <Btn variant="outline" t="Actualizar estado" disabled={off} onPress={() => t.refresh()} />
      {!!t.last && <T style={s.last} accessibilityLiveRegion="polite">{t.last}</T>}
    </Card>

    <Card title="Wi-Fi del timbre" subtitle="Hora de Internet (NTP) automática"
      right={wifiOn !== undefined && <Badge t={wifiOn ? 'Conectado' : 'Desconectado'} tone={wifiOn ? 'ok' : 'bad'} />}>
      <Note>{wifiOn ? `Conectado a "${ssid}". El timbre revisa la hora por Internet periódicamente.` : ssid ? `Red guardada: "${ssid}", pero sin conexión.` : 'Sin red Wi-Fi configurada.'}</Note>
      <Btn t={ssid ? 'Cambiar o ajustar Wi-Fi' : 'Configurar Wi-Fi'} variant="outline" onPress={() => go?.('ajustes')} />
    </Card>

    <Card title="Sincronizar hora" subtitle="Se guarda también en el reloj RTC DS3231">
      <Wrap>
        <Btn t="Sincronizar con Internet (NTP)" color={C.primary} style={s.grow} disabled={off} onPress={t.syncNtp} />
        <Btn t="Poner la hora con este teléfono" color={C.teal} style={s.grow} disabled={off} onPress={t.syncPhone} />
      </Wrap>
      <Note>Con Wi-Fi el timbre se sincroniza solo por Internet de forma periódica. Sin Internet, use la hora del teléfono.</Note>
    </Card>

    <Card title="Control manual" subtitle={`Activa directamente el relé del timbre (${RELAY_LABEL.replace('relé, ', '')})`}>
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
      <Note>Suena de 1 a 60 segundos y se apaga solo. Necesita que la hora sea confiable.</Note>
    </Card>

    <Card title="Próximos horarios" subtitle={`${active.length} activos de ${alarms.length} guardados`}>
      {active.length === 0 && <Note>No hay horarios activos. Créelos en la pestaña Horarios.</Note>}
      {active.map((a) => (
        <View key={a.id} style={s.listItem}>
          <T style={s.time}>{pad(a.hr)}:{pad(a.min)}</T>
          <T style={[s.shrink, { color: C.muted }]}>{daysText(a)} · {a.sec} s</T>
        </View>
      ))}
    </Card>

    <Note tone="info">Todas las órdenes llevan la contraseña (PIN) de Ajustes; por defecto 2026.</Note>
  </>);
}
