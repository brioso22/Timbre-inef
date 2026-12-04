// Bluetooth Classic SPP (no BLE) con react-native-bluetooth-classic.
import { PermissionsAndroid, Platform } from 'react-native';
import BT from 'react-native-bluetooth-classic';
import { DEVICE_NAME } from './protocol';

async function askPerms() {
  if (Platform.OS !== 'android') return true;
  const p = PermissionsAndroid.PERMISSIONS;
  const list = Platform.Version >= 31 ? [p.BLUETOOTH_CONNECT, p.BLUETOOTH_SCAN] : [p.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(list);
  return list.every((k) => r[k] === PermissionsAndroid.RESULTS.GRANTED);
}

// Conecta al equipo vinculado; devuelve { device, stop() }.
export async function connectTimbre(onLine, onLost) {
  if (!(await askPerms())) throw new Error('Permite el acceso a Bluetooth en Ajustes del teléfono.');
  if (!(await BT.isBluetoothEnabled()) && !(await BT.requestBluetoothEnabled())) throw new Error('Activa el Bluetooth del teléfono.');
  const d = (await BT.getBondedDevices()).find((x) => x.name === DEVICE_NAME);
  if (!d) throw new Error(`Primero vincula "${DEVICE_NAME}" en Ajustes → Bluetooth del teléfono (si pide PIN, escribe 2026) y vuelve a pulsar "Conectar".`);
  let ok = false;
  try {
    ok = (await d.isConnected()) || (await d.connect({ delimiter: '\n', charset: 'utf-8' }));
  } catch {
    ok = false; // la librería lanza errores técnicos en inglés: se muestra el mensaje de abajo
  }
  if (!ok) throw new Error('No se pudo conectar. Comprueba que el timbre tenga corriente, acércate y vuelve a intentarlo.');
  // onDeviceDisconnected avisa de cualquier equipo: solo cuenta si es el timbre.
  const subs = [
    d.onDataReceived(({ data }) => onLine(String(data).trim())),
    BT.onDeviceDisconnected((e) => { if (!e?.device?.address || e.device.address === d.address) onLost(); }),
  ];
  return {
    write: (cmd) => d.write(cmd + '\n'),
    stop: async () => { subs.forEach((x) => x?.remove()); try { await d.disconnect(); } catch {} },
  };
}
