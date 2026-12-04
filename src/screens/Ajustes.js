// Ajustes: redes Wi-Fi guardadas en el teléfono, Wi-Fi del timbre y PIN.
import React, { useEffect, useState } from 'react';
import { View, Text, Alert } from 'react-native';
import { Btn, Card, Field, Info, Note, s, C } from '../ui';
import { DEFAULT_PIN, val, yes } from '../protocol';

export default function Ajustes({ t }) {
  const { st, nets } = t;
  const [ssid, setSsid] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [pin, setPin] = useState(t.pin);
  const [newPin, setNewPin] = useState('');
  useEffect(() => setPin(t.pin), [t.pin]);
  const cur = val(st.SSID);
  const choose = (x) => { setSsid(x.ssid); setPass(x.pass || ''); };

  const confirm = (title, msg, ok, onPress) => Alert.alert(title, msg, [{ text: 'No' }, { text: ok, style: 'destructive', onPress }]);

  return (<>
    <Card title="Wi-Fi del timbre">
      <Info k="Red actual del timbre" v={`${cur || 'Ninguna'} · ${st.WIFI === undefined ? 'Sin dato' : yes(st.WIFI) ? 'Conectado' : 'Desconectado'}`} />
      {!!cur && (
        <View style={s.two}>
          <Btn light t="Elegir esta red" style={s.grow} onPress={() => choose(nets.find((x) => x.ssid === cur) || { ssid: cur })} />
          {!nets.some((x) => x.ssid === cur) && (
            <Btn light t="Guardar en la lista" style={s.grow} onPress={() => {
              const pw = ssid.trim() === cur ? pass : '';
              t.upsertNet(cur, pw);
              if (!pw) Alert.alert('Wi-Fi', 'Guardada sin contraseña. Elígela, escribe la contraseña y pulsa "Guardar y conectar Wi-Fi".');
            }} />
          )}
        </View>
      )}
      <Field label="Nombre de la red" placeholder="Ej.: Escuela" value={ssid} onChangeText={setSsid} autoCapitalize="none" autoCorrect={false} />
      <Text style={s.lbl}>Contraseña</Text>
      <View style={s.two}>
        <Field style={[s.fieldRow, { flexBasis: 150 }]} placeholder="Contraseña de la red" value={pass} onChangeText={setPass} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} />
        <Btn light t={show ? 'Ocultar' : 'Mostrar'} style={{ flexBasis: 110 }} onPress={() => setShow(!show)} />
      </View>
      <Btn t="Guardar y conectar Wi-Fi" onPress={() => t.setWifi(ssid.trim(), pass)} />
      <Btn t="Comprobar Wi-Fi y hora" color={C.teal} onPress={t.syncNtp} />
      <Btn light t="Olvidar red del timbre" color={C.red} onPress={() => confirm('Olvidar red', 'El timbre dejará de usar Internet hasta que guardes otra red. ¿Seguro?', 'Sí, olvidar', t.clearWifi)} />
    </Card>

    <Card title="Redes guardadas en este teléfono">
      {nets.length === 0 && <Note>Aún no hay redes. Se guardan solas al usar "Guardar y conectar Wi-Fi".</Note>}
      {nets.map((x) => (
        <View key={x.ssid} style={s.item}>
          <Text style={s.itemT}>{x.ssid}{x.ssid === cur ? '  (actual)' : ''}</Text>
          {!x.pass && <Note>Sin contraseña guardada</Note>}
          <View style={s.two}>
            <Btn light t="Elegir" style={s.grow} onPress={() => choose(x)} />
            <Btn t="Conectar" style={s.grow} onPress={() => t.setWifi(x.ssid, x.pass || '')} />
            <Btn light t="Borrar" color={C.red} style={s.grow} onPress={() => confirm('Borrar red', `¿Quitar "${x.ssid}" de este teléfono? El timbre no cambia.`, 'Sí, quitar', () => t.delNet(x.ssid))} />
          </View>
        </View>
      ))}
    </Card>

    <Card title="Clave del timbre (PIN)">
      <Note>Debe ser igual a la del timbre. Por defecto: {DEFAULT_PIN}. El PIN que pide Android al vincular por Bluetooth es siempre 2026.</Note>
      <Field value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry placeholder="PIN" />
      <View style={s.two}>
        <Btn t="Guardar PIN" style={s.grow} onPress={() => t.savePin(pin)} />
        <Btn light t={`Restablecer ${DEFAULT_PIN}`} style={s.grow} onPress={() => { setPin(DEFAULT_PIN); t.savePin(DEFAULT_PIN); }} />
      </View>
      <Text style={s.lbl}>Cambiar el PIN dentro del timbre</Text>
      <Note>Cambia la clave de órdenes del ESP32 (4 a 16 números). Este teléfono se actualiza solo. Los demás teléfonos deben escribir el PIN nuevo arriba.</Note>
      <Field value={newPin} onChangeText={setNewPin} keyboardType="number-pad" secureTextEntry placeholder="PIN nuevo" />
      <Btn t="Cambiar PIN del timbre" color={C.orange} onPress={() => confirm('Cambiar PIN', 'Los demás teléfonos dejarán de poder dar órdenes hasta que escriban el PIN nuevo. ¿Continuar?', 'Sí, cambiar', () => { t.changeDevicePin(newPin.trim()); setNewPin(''); })} />
    </Card>

    <Card title="Teléfonos autorizados (Bluetooth)">
      <Info k="Teléfonos autorizados en el timbre" v={val(st.BT_TRUSTED)} />
      <Note>Solo pueden conectarse los teléfonos emparejados con el pulsador del timbre (GPIO 4, mantener 3 s). Cualquier otro es rechazado.</Note>
      <Btn light t="Dejar autorizado solo este teléfono" color={C.red} onPress={() => confirm('Quitar otros teléfonos', 'Todos los demás teléfonos quedarán desautorizados y tendrán que emparejarse de nuevo con el pulsador. ¿Continuar?', 'Sí, quitar', t.btReset)} />
    </Card>
  </>);
}
