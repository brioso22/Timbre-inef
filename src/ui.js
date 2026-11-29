// Componentes y estilos comunes: alto contraste, texto que envuelve, nada cortado.
import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';

export const C = { text: '#111827', sub: '#4B5563', ph: '#6B7280', bg: '#F2F4F7', card: '#FFFFFF', line: '#D1D5DB',
  blue: '#1565C0', navy: '#0D47A1', green: '#2E7D32', red: '#C62828', gray: '#616161', teal: '#00838F', orange: '#E65100' };

// light: botón secundario (fondo blanco, borde, texto oscuro o del color indicado).
export const Btn = ({ t, onPress, color = C.blue, style, disabled, light }) => (
  <TouchableOpacity disabled={disabled} onPress={onPress} accessibilityRole="button"
    style={[s.btn, light ? s.btnLight : { backgroundColor: color }, disabled && { opacity: 0.6 }, style]}>
    <Text style={[s.btnT, light && { color: color === C.blue ? C.text : color }]}>{t}</Text>
  </TouchableOpacity>
);

export const Card = ({ title, children, style }) => (
  <View style={[s.card, style]}>
    {!!title && <Text style={s.h}>{title}</Text>}
    {children}
  </View>
);

// Etiqueta arriba, valor debajo: nunca compiten por ancho.
export const Info = ({ k, v, color }) => (
  <View style={s.tile}>
    <Text style={s.tileK}>{k}</Text>
    <Text style={[s.tileV, color && { color }]}>{v === undefined || v === '' ? 'Sin dato' : v}</Text>
  </View>
);

export const Field = ({ label, style, ...p }) => (
  <View style={[{ minWidth: 0 }, style]}>
    {!!label && <Text style={s.lbl}>{label}</Text>}
    <TextInput style={s.in} placeholderTextColor={C.ph} selectionColor={C.blue} {...p} />
  </View>
);

export const Note = ({ children, tip }) => <Text style={tip ? s.tip : s.note}>{children}</Text>;

export const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { backgroundColor: C.navy, paddingTop: 36, paddingBottom: 12, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 6 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', flexShrink: 1 },
  tabs: { flexDirection: 'row', backgroundColor: C.card, elevation: 2 },
  tab: { flex: 1, paddingVertical: 12, paddingHorizontal: 4, alignItems: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  tabOn: { borderColor: C.navy },
  tabT: { fontSize: 16, color: C.sub, fontWeight: '600', textAlign: 'center' },
  scroll: { padding: 14, paddingBottom: 40 },
  btn: { paddingVertical: 14, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginVertical: 5, minWidth: 0 },
  btnT: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  btnLight: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#9CA3AF' },
  card: { backgroundColor: C.card, borderRadius: 12, padding: 14, marginVertical: 6, elevation: 1 },
  h: { fontSize: 17, fontWeight: '700', marginBottom: 8, color: C.navy },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5, gap: 8 },
  k: { color: C.text, fontSize: 15, flexShrink: 1 },
  two: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'stretch' },
  grow: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
  fieldRow: { flexGrow: 1, flexBasis: 90 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  tile: { flexGrow: 1, flexBasis: 140, minWidth: 0, backgroundColor: '#F3F4F6', borderRadius: 8, padding: 10 },
  tileK: { color: C.sub, fontSize: 13, marginBottom: 2 },
  tileV: { color: C.text, fontSize: 16, fontWeight: '700' },
  lbl: { color: C.text, fontWeight: '600', marginTop: 6, marginBottom: 2 },
  in: { borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 10, fontSize: 16, color: C.text, backgroundColor: '#FFFFFF', marginBottom: 4 },
  note: { color: C.sub, fontSize: 13, marginBottom: 4 },
  tip: { color: C.text, backgroundColor: '#FFF8E1', borderRadius: 8, padding: 8, fontSize: 13, marginTop: 4 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  day: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#E5E7EB' },
  dayOn: { backgroundColor: C.blue },
  big: { fontSize: 28, fontWeight: '700', color: C.text },
  item: { borderTopWidth: 1, borderColor: '#E5E7EB', paddingTop: 8, marginTop: 6 },
  itemT: { color: C.text, fontSize: 16, fontWeight: '700' },
  empty: { textAlign: 'center', color: C.sub, marginTop: 20, fontSize: 15 },
  last: { marginTop: 10, color: C.sub, fontSize: 13, textAlign: 'center' },
});
