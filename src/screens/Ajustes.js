// Ajustes: contraseña de administración (PIN) y módulo Bluetooth del timbre.
import React, { useEffect, useState } from 'react';
import { View, Text, Alert } from 'react-native';
import { Btn, Card, Field, Info, Note, s, C } from '../ui';
import { DEFAULT_PIN } from '../protocol';

export default function Ajustes({ t }) {
  const [pin, setPin] = useState(t.pin);
  const [show, setShow] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [showNew, setShowNew] = useState(false);
  useEffect(() => setPin(t.pin), [t.pin]);

  const confirm = (title, msg, ok, onPress) => Alert.alert(title, msg, [{ text: 'No' }, { text: ok, style: 'destructive', onPress }]);

  return (<>
    <Card title="Contraseña de administración (PIN)">
      <Note>Se envía en TODAS las órdenes (encender, apagar, probar, hora y horarios). Debe ser igual a la del timbre. Por defecto: {DEFAULT_PIN}. Si no coincide, la app muestra "Contraseña incorrecta" y el timbre no hace nada.</Note>
      <Info k="Contraseña que usa este teléfono" v={show ? t.pin : '•'.repeat(t.pin.length)} />
      <Btn light t={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} onPress={() => setShow(!show)} />
      <Field label="Escribir la contraseña del timbre" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry={!show} placeholder="PIN (4 a 16 números)" />
      <View style={s.two}>
        <Btn t="Guardar y comprobar" style={s.grow} onPress={() => t.savePin(pin)} />
        <Btn light t={`Volver a ${DEFAULT_PIN}`} style={s.grow} onPress={() => { setPin(DEFAULT_PIN); t.savePin(DEFAULT_PIN); }} />
      </View>
    </Card>

    <Card title="Cambiar la contraseña en el timbre">
      <Note>Cambia la contraseña guardada en el Arduino (4 a 16 números). Este teléfono se actualiza solo; en otros teléfonos hay que escribir la nueva arriba. Anótela en un lugar seguro.</Note>
      <Field value={newPin} onChangeText={setNewPin} keyboardType="number-pad" secureTextEntry={!showNew} placeholder="Contraseña nueva" />
      <View style={s.two}>
        <Btn light t={showNew ? 'Ocultar' : 'Mostrar'} style={s.grow} onPress={() => setShowNew(!showNew)} />
        <Btn t="Cambiar contraseña" color={C.orange} style={s.grow} onPress={() => confirm('Cambiar contraseña', 'Los demás teléfonos no podrán dar órdenes hasta que escriban la contraseña nueva. ¿Continuar?', 'Sí, cambiar', () => { t.changeDevicePin(newPin.trim()); setNewPin(''); })} />
      </View>
    </Card>

    <Card title="Módulo Bluetooth del timbre">
      <Info k="Módulo elegido" v={t.device ? `${t.device.name} (${t.device.address})` : 'Sin elegir: se busca HC-05 / HC-06'} />
      <Note>Si hay varios módulos cerca o el timbre tiene otro nombre, elija aquí cuál es.</Note>
      <Btn light t="Elegir otro módulo" onPress={t.changeDevice} />
      <Text style={s.note}>Para vincular un teléfono nuevo: Ajustes → Bluetooth del teléfono → vincular el módulo con el PIN 2026 (o 1234 si el módulo no se cambió).</Text>
    </Card>
  </>);
}
