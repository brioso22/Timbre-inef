// Ajustes: contraseña de administración (PIN) y módulo Bluetooth del timbre.
import React, { useEffect, useState } from 'react';
import { View, Alert } from 'react-native';
import { Btn, Card, Field, Info, Note, Wrap, s, C } from '../ui';
import { DEFAULT_PIN } from '../protocol';

export default function Ajustes({ t }) {
  const [pin, setPin] = useState(t.pin);
  const [show, setShow] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [showNew, setShowNew] = useState(false);
  useEffect(() => setPin(t.pin), [t.pin]);

  const confirm = (title, msg, ok, onPress) => Alert.alert(title, msg, [{ text: 'No', style: 'cancel' }, { text: ok, style: 'destructive', onPress }]);
  const digits = (v) => v.replace(/\D/g, '');

  return (<>
    <Card title="Contraseña de administración" subtitle={`PIN que va en cada orden · por defecto ${DEFAULT_PIN}`}>
      <View style={s.grid}>
        <Info k="Contraseña de este teléfono" v={show ? t.pin : '•'.repeat(t.pin.length)} />
      </View>
      <Btn variant="outline" t={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} onPress={() => setShow(!show)} />
      <Field label="Escribir la contraseña del timbre" value={pin} onChangeText={(v) => setPin(digits(v))} keyboardType="number-pad"
        secureTextEntry={!show} maxLength={16} placeholder="4 a 16 números" hint="Debe ser igual a la del timbre. Si no coincide, la app avisa y el timbre no hace nada." />
      <Wrap style={{ marginTop: 8 }}>
        <Btn t="Guardar y comprobar" style={s.grow} onPress={() => t.savePin(pin)} />
        <Btn variant="outline" color={C.neutral} t={`Volver a ${DEFAULT_PIN}`} style={s.grow} onPress={() => { setPin(DEFAULT_PIN); t.savePin(DEFAULT_PIN); }} />
      </Wrap>
    </Card>

    <Card title="Cambiar la contraseña del timbre" subtitle="Se guarda dentro del Arduino">
      <Field label="Contraseña nueva" value={newPin} onChangeText={(v) => setNewPin(digits(v))} keyboardType="number-pad"
        secureTextEntry={!showNew} maxLength={16} placeholder="4 a 16 números" />
      <Wrap style={{ marginTop: 8 }}>
        <Btn variant="outline" color={C.neutral} t={showNew ? 'Ocultar' : 'Mostrar'} style={s.grow} onPress={() => setShowNew(!showNew)} />
        <Btn t="Cambiar contraseña" color={C.accent} style={s.grow} disabled={!t.connected || newPin.length < 4}
          onPress={() => confirm('Cambiar contraseña', 'Los demás teléfonos no podrán dar órdenes hasta que escriban la contraseña nueva. ¿Continuar?', 'Sí, cambiar', () => { t.changeDevicePin(newPin.trim()); setNewPin(''); })} />
      </Wrap>
      <Note>Este teléfono se actualiza solo; en otros teléfonos hay que escribir la nueva arriba. Anótela en un lugar seguro.</Note>
      {!t.connected && <Note tone="warn">Conéctese al timbre (Inicio) para cambiarla.</Note>}
    </Card>

    <Card title="Módulo Bluetooth" subtitle="HC-05 / HC-06 del timbre">
      <View style={s.grid}>
        <Info k="Módulo elegido" v={t.device ? t.device.name : 'Sin elegir · se busca HC-05 / HC-06'} />
        {t.device && <Info k="Dirección" v={t.device.address} />}
      </View>
      <Btn variant="outline" t="Elegir otro módulo" onPress={t.changeDevice} />
      <Note>Para vincular un teléfono nuevo: Ajustes → Bluetooth del teléfono → vincular el módulo con el PIN 2026 (o 1234 si el módulo no se cambió).</Note>
    </Card>
  </>);
}
