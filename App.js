import React, { useState } from 'react';
import { View, Pressable, ScrollView, StatusBar, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import useTimbre from './src/useTimbre';
import { T, Badge } from './src/ui';
import { colors, space, radius, font, weight, MAX_CONTENT_WIDTH } from './src/theme';
import Inicio from './src/screens/Inicio';
import Horarios from './src/screens/Horarios';
import Ajustes from './src/screens/Ajustes';

const TABS = [
  { key: 'inicio', label: 'Inicio', Screen: Inicio },
  { key: 'horarios', label: 'Horarios', Screen: Horarios },
  { key: 'ajustes', label: 'Ajustes', Screen: Ajustes },
];

function Main() {
  const t = useTimbre();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('inicio');
  const { Screen } = TABS.find((x) => x.key === tab);

  return (
    <View style={st.root}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primaryDark} translucent />
      {/* Encabezado: fondo azul oscuro, texto blanco (10:1) */}
      <SafeAreaView edges={['top', 'left', 'right']} style={st.headWrap}>
        <View style={st.head}>
          <View style={st.headText}>
            <T style={st.title} numberOfLines={1} accessibilityRole="header">Timbre Escolar</T>
            <T style={st.subtitle} numberOfLines={1}>{t.device ? t.device.name : 'ESP32 · Timbre-Escolar-BT'}</T>
          </View>
          <View style={st.headBadges}>
            <Badge t={t.connected ? '● Conectado' : '● Desconectado'} tone={t.connected ? 'ok' : 'bad'} />
            {t.faults.some((f) => f.level === 'bad') && (
              <Pressable onPress={() => setTab('inicio')} accessibilityRole="button" accessibilityLabel="Ver fallas del timbre">
                <Badge t={`⚠ ${t.faults.filter((f) => f.level === 'bad').length} falla(s)`} tone="warn" />
              </Pressable>
            )}
          </View>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView style={st.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={st.flex} contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <View style={st.content}>
            <Screen t={t} go={setTab} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Pestañas: activa = fondo azul suave + texto azul oscuro + barra superior; inactiva = texto gris oscuro */}
      <View style={[st.tabs, { paddingBottom: Math.max(insets.bottom, space.sm), paddingLeft: insets.left, paddingRight: insets.right }]} accessibilityRole="tablist">
        {TABS.map(({ key, label }) => {
          const on = tab === key;
          return (
            <Pressable key={key} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}
              style={({ pressed }) => [st.tab, on && st.tabOn, pressed && { opacity: 0.8 }]}>
              <View style={[st.tabBar, on && st.tabBarOn]} />
              <T style={[st.tabT, on && st.tabTOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  headWrap: { backgroundColor: colors.primary },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.lg },
  headText: { flex: 1, minWidth: 0 },
  headBadges: { alignItems: 'flex-end', gap: space.xs },
  title: { color: colors.headerText, fontSize: font.header, fontWeight: weight.bold },
  subtitle: { color: colors.headerSub, fontSize: font.caption, marginTop: 2 },
  scroll: { padding: space.lg, paddingBottom: space.xxl, flexGrow: 1 },
  content: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.divider, paddingTop: space.xs, paddingHorizontal: space.xs, gap: space.xs },
  tab: { flex: 1, minWidth: 0, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, paddingHorizontal: space.xs, paddingBottom: space.xs },
  tabOn: { backgroundColor: colors.primarySoft },
  tabBar: { position: 'absolute', top: 0, left: '25%', right: '25%', height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  tabBarOn: { backgroundColor: colors.primary },
  tabT: { fontSize: font.button, fontWeight: weight.medium, color: colors.textMuted, textAlign: 'center' },
  tabTOn: { color: colors.primaryOnSoft, fontWeight: weight.bold },
});
