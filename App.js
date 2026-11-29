import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StatusBar } from 'react-native';
import useTimbre from './src/useTimbre';
import { s, C } from './src/ui';
import Inicio from './src/screens/Inicio';
import Horarios from './src/screens/Horarios';
import Ajustes from './src/screens/Ajustes';

const TABS = [['inicio', 'Inicio', Inicio], ['horarios', 'Horarios', Horarios], ['ajustes', 'Ajustes', Ajustes]];

export default function App() {
  const t = useTimbre();
  const [tab, setTab] = useState('inicio');
  const Screen = TABS.find((x) => x[0] === tab)[2];

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.navy} />
      <View style={s.head}>
        <Text style={s.title}>Timbre Escolar</Text>
        <Text style={{ color: t.connected ? '#A5D6A7' : '#FFCDD2', fontWeight: '700' }}>{t.connected ? '● Conectado' : '● Desconectado'}</Text>
      </View>
      <View style={s.tabs}>
        {TABS.map(([k, label]) => (
          <TouchableOpacity key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}>
            <Text style={[s.tabT, tab === k && { color: C.navy }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Screen t={t} />
      </ScrollView>
    </View>
  );
}
