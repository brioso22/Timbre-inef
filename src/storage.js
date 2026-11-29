import AsyncStorage from '@react-native-async-storage/async-storage';

export const load = async (key, def) => {
  try { const v = await AsyncStorage.getItem(key); return v == null ? def : JSON.parse(v); } catch { return def; }
};
export const save = (key, v) => AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {});
