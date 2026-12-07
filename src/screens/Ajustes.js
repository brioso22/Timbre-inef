// Ajustes: Wi-Fi del timbre (escanear, conectar, NTP), contraseña de administración (PIN) y equipo Bluetooth.
import React, { useEffect, useState } from 'react';
import { View, Pressable, Alert } from 'react-native';
import { Btn, Card, Field, Info, Note, Badge, Section, Wrap, T, s, C } from '../ui';
import { DEFAULT_PIN, signalBars, signalText, val, yes } from '../protocol';

function WifiCard({ t }) {
  const [ssid, setSsid] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const off = !t.connected;
  const wifiOn = t.st.WIFI === undefined ? undefined : yes(t.st.WIFI);
  const saved = val(t.st.SSID);

  async function save() {
    setSaving(true);
    try { if (await t.setWifi(ssid, pass)) setPass(''); } finally { setSaving(false); }
  }
  const forget = () => Alert.alert('Olvidar red Wi-Fi', `El timbre dejará de usar "${saved}". Seguirá funcionando con el reloj RTC. ¿Continuar?`, [
    { text: 'No', style: 'cancel' }, { text: 'Sí, olvidar', style: 'destructive', onPress: t.clearWifi },
  ]);

  return (
    <Card title="Configuración de red Wi-Fi del timbre" subtitle="El Wi-Fi sirve para tomar la hora de Internet (NTP)"
      right={wifiOn !== undefined && <Badge t={wifiOn ? 'Conectado' : 'Desconectado'} tone={wifiOn ? 'ok' : 'bad'} />}>
      <View style={s.grid}>
        <Info k="Red guardada en el timbre" v={wifiOn === undefined ? undefined : saved || 'Ninguna'} />
        <Info k="Dirección IP" v={wifiOn ? val(t.st.IP) : wifiOn === false ? 'Sin conexión' : undefined} />
        {wifiOn && val(t.st.RSSI) && <Info k="Señal" v={signalText(t.st.RSSI)} />}
      </View>

      <Btn t={t.scanning ? 'Escaneando… (unos segundos)' : 'Escanear redes Wi-Fi'} variant="outline" disabled={off || t.scanning} onPress={t.scanWifi} />
      {t.wifiList && t.wifiList.length > 0 && (<>
        <Section>Redes encontradas · toque una para elegirla</Section>
        <View accessibilityRole="radiogroup">
          {t.wifiList.map((n) => {
            const on = n.ssid === ssid;
            return (
              <Pressable key={n.ssid} onPress={() => setSsid(n.ssid)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                accessibilityLabel={`${n.ssid}, señal ${signalText(n.rssi)}`} style={({ pressed }) => [s.option, on && s.optionOn, pressed && { opacity: 0.85 }]}>
                <T style={[s.optionMark, on && s.optionTextOn]}>{on ? '◉' : '○'}</T>
                <T style={[s.shrink, s.optionText, on && s.optionTextOn]} numberOfLines={2}>{n.ssid}</T>
                <T style={[s.optionSub, on && s.optionTextOn]}>{signalBars(n.rssi)} {n.rssi}</T>
              </Pressable>
            );
          })}
        </View>
      </>)}

      <Field label="Nombre de la red (SSID)" value={ssid} onChangeText={setSsid} placeholder="Elíjala arriba o escríbala" autoCapitalize="none" autoCorrect={false} maxLength={32} />
      <Field label="Contraseña del Wi-Fi" value={pass} onChangeText={setPass} placeholder="Vacía si la red es abierta" secureTextEntry={!showPass}
        autoCapitalize="none" autoCorrect={false} maxLength={63} />
      <Wrap style={{ marginTop: 8 }}>
        <Btn variant="outline" color={C.neutral} t={showPass ? 'Ocultar' : 'Mostrar'} style={[s.grow, { flexBasis: 100, flexGrow: 0 }]} onPress={() => setShowPass(!showPass)} />
        <Btn t={saving ? 'Enviando…' : 'Guardar y conectar Wi-Fi'} color={C.success} style={s.grow} disabled={off || saving || !ssid.trim()} onPress={save} />
      </Wrap>

      <View style={s.divider} />
      <Btn t="Sincronizar hora con Internet (NTP)" color={C.primary} disabled={off} onPress={t.syncNtp} />
      <Note>Necesita que el timbre esté conectado al Wi-Fi. La hora se guarda también en el reloj RTC.</Note>
      {!!saved && <Btn variant="outline" color={C.danger} t="Olvidar red Wi-Fi" disabled={off} onPress={forget} />}
      {off && <Note tone="warn">Conéctese al timbre (Inicio) para configurar el Wi-Fi.</Note>}
    </Card>
  );
}

export default function Ajustes({ t }) {
  const [pin, setPin] = useState(t.pin);
  const [show, setShow] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [showNew, setShowNew] = useState(false);
  useEffect(() => setPin(t.pin), [t.pin]);

  const confirm = (title, msg, ok, onPress) => Alert.alert(title, msg, [{ text: 'No', style: 'cancel' }, { text: ok, style: 'destructive', onPress }]);
  const digits = (v) => v.replace(/\D/g, '');

  return (<>
    <WifiCard t={t} />

    <Card title="Contraseña de administración" subtitle={`PIN que va en cada orden · por defecto ${DEFAULT_PIN}`}>
      <View style={s.grid}>
        <Info k="Contraseña de este teléfono" v={show ? t.pin : '•'.repeat(t.pin.length)} />
      </View>
      <Btn variant="outline" t={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} onPress={() => setShow(!show)} />
      <Field label="Escribir la contraseña del timbre" value={pin} onChangeText={(v) => setPin(digits(v))} keyboardType="number-pad"
        secureTextEntry={!show} maxLength={16} placeholder="4 a 16 números" hint="Debe ser igual a la del timbre." />
      <Wrap style={{ marginTop: 8 }}>
        <Btn t="Guardar" style={s.grow} onPress={() => t.savePin(pin)} />
        <Btn variant="outline" color={C.neutral} t={`Volver a ${DEFAULT_PIN}`} style={s.grow} onPress={() => { setPin(DEFAULT_PIN); t.savePin(DEFAULT_PIN); }} />
      </Wrap>
    </Card>

    <Card title="Cambiar la contraseña del timbre" subtitle="Se guarda dentro del ESP32">
      <Field label="Contraseña nueva" value={newPin} onChangeText={(v) => setNewPin(digits(v))} keyboardType="number-pad"
        secureTextEntry={!showNew} maxLength={16} placeholder="4 a 16 números" />
      <Wrap style={{ marginTop: 8 }}>
        <Btn variant="outline" color={C.neutral} t={showNew ? 'Ocultar' : 'Mostrar'} style={s.grow} onPress={() => setShowNew(!showNew)} />
        <Btn t="Cambiar contraseña" color={C.accent} style={s.grow} disabled={!t.connected || newPin.length < 4}
          onPress={() => confirm('Cambiar contraseña', 'Los demás teléfonos tendrán que escribir la contraseña nueva en Ajustes. ¿Continuar?', 'Sí, cambiar', () => { t.changeDevicePin(newPin.trim()); setNewPin(''); })} />
      </Wrap>
      <Note>Este teléfono se actualiza solo. Anótela en un lugar seguro.</Note>
      {!t.connected && <Note tone="warn">Conéctese al timbre (Inicio) para cambiarla.</Note>}
    </Card>

    <Card title="Equipo Bluetooth" subtitle={'Normalmente "Timbre-Escolar-BT"'}>
      <View style={s.grid}>
        <Info k="Equipo elegido" v={t.device ? t.device.name : 'Sin elegir · se busca Timbre-Escolar-BT'} />
        {t.device && <Info k="Dirección" v={t.device.address} />}
      </View>
      <Btn variant="outline" t="Elegir otro equipo" onPress={t.changeDevice} />
      <Note>Para un teléfono nuevo: Ajustes → Bluetooth del teléfono → vincular "Timbre-Escolar-BT" con el PIN 2026.</Note>
    </Card>
  </>);
}
