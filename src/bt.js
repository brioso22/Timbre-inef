// Bluetooth Classic SPP (HC-05 / HC-06) con react-native-bluetooth-classic.
import { PermissionsAndroid, Platform } from 'react-native';
import BT from 'react-native-bluetooth-classic';
import { DEVICE_NAMES } from './protocol';

async function askPerms() {
  if (Platform.OS !== 'android') return true;
  const p = PermissionsAndroid.PERMISSIONS;
  const list = Platform.Version >= 31 ? [p.BLUETOOTH_CONNECT, p.BLUETOOTH_SCAN] : [p.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(list);
  return list.every((k) => r[k] === PermissionsAndroid.RESULTS.GRANTED);
}

async function ready() {
  if (!(await askPerms())) throw new Error('Permita el acceso a Bluetooth / Dispositivos cercanos en los ajustes del teléfono.');
  if (!(await BT.isBluetoothEnabled()) && !(await BT.requestBluetoothEnabled())) throw new Error('Active el Bluetooth del teléfono.');
}

// Equipos ya vinculados en el teléfono: [{ name, address, known }]
export async function listBonded() {
  await ready();
  return (await BT.getBondedDevices())
    .map((d) => ({ name: d.name || d.address, address: d.address, known: DEVICE_NAMES.includes(d.name) }))
    .sort((a, b) => b.known - a.known || a.name.localeCompare(b.name));
}

// Conecta al timbre. address: el equipo elegido por la directora (o null para buscarlo por nombre).
// Si no hay forma de saber cuál es, lanza un error con code = 'ELEGIR' para que la app muestre la lista.
export async function connectTimbre(address, onLine, onLost) {
  await ready();
  const bonded = await BT.getBondedDevices();
  let d = address && bonded.find((x) => x.address === address);
  if (!d) {
    const known = bonded.filter((x) => DEVICE_NAMES.includes(x.name));
    if (known.length === 1) d = known[0];
  }
  if (!d) {
    const e = new Error(bonded.length
      ? 'Elija en la lista cuál es el timbre (módulo HC-05 / HC-06).'
      : 'Primero vincule el módulo del timbre (HC-05 / HC-06) en Ajustes → Bluetooth del teléfono. El PIN de vinculación es 2026 (o 1234 si el módulo no se cambió).');
    e.code = bonded.length ? 'ELEGIR' : 'SIN_VINCULAR';
    throw e;
  }
  let ok = false;
  try {
    ok = (await d.isConnected()) || (await d.connect({ delimiter: '\n', charset: 'utf-8' }));
  } catch {
    ok = false; // la librería lanza errores técnicos en inglés: se muestra el mensaje de abajo
  }
  if (!ok) throw new Error(`No se pudo conectar con "${d.name}". Compruebe que el timbre tenga corriente, acérquese y vuelva a intentarlo.`);
  // onDeviceDisconnected avisa de cualquier equipo: solo cuenta si es el timbre.
  const subs = [
    d.onDataReceived(({ data }) => onLine(String(data).trim())),
    BT.onDeviceDisconnected((e) => { if (!e?.device?.address || e.device.address === d.address) onLost(); }),
  ];
  return {
    name: d.name, address: d.address,
    write: (cmd) => d.write(cmd + '\n'),
    stop: async () => { subs.forEach((x) => x?.remove()); try { await d.disconnect(); } catch {} },
  };
}
