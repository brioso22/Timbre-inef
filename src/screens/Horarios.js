// Horarios (0..9, máximo 10): crear, editar, activar/desactivar y borrar.
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Switch, Alert } from 'react-native';
import { Btn, Card, Field, Note, s, C } from '../ui';
import { DAYS, MAX_ALARMS, clamp, daysText, pad } from '../protocol';

const NEW = { en: true, hr: 7, min: 0, sec: 5, mask: 62, date: 'NONE' };
const PRESETS = [['Lun a Vie', 62], ['Todos', 127], ['Ninguno', 0]];

function Editor({ init, isNew, onSave, onCancel }) {
  const [f, setF] = useState({ ...init, hr: String(init.hr), min: String(init.min), sec: String(init.sec), date: init.date === 'NONE' ? '' : init.date });
  const set = (k) => (v) => setF({ ...f, [k]: v });

  function save() {
    const hr = clamp(f.hr, 0, 23, -1), min = clamp(f.min, 0, 59, -1), sec = clamp(f.sec, 1, 60, -1);
    const date = f.date.trim() || 'NONE';
    if (hr < 0 || min < 0 || sec < 0) return Alert.alert('Revisa los datos', 'Hora 0 a 23, minutos 0 a 59 y duración 1 a 60 segundos.');
    if (date !== 'NONE' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return Alert.alert('Revisa la fecha', 'Usa el formato AAAA-MM-DD o déjala vacía.');
    if (date === 'NONE' && !f.mask) return Alert.alert('Elige días', 'Marca al menos un día o escribe una fecha.');
    onSave({ id: f.id, en: f.en, hr, min, sec, mask: f.mask, date });
  }

  return (
    <Card title={`${isNew ? 'Nuevo' : 'Editar'} horario (n.º ${f.id})`}>
      <View style={s.two}>
        <Field style={s.fieldRow} label="Hora (0-23)" keyboardType="number-pad" value={f.hr} onChangeText={set('hr')} />
        <Field style={s.fieldRow} label="Minutos" keyboardType="number-pad" value={f.min} onChangeText={set('min')} />
        <Field style={s.fieldRow} label="Segundos sonando" keyboardType="number-pad" value={f.sec} onChangeText={set('sec')} />
      </View>
      <Text style={s.lbl}>Días</Text>
      <View style={s.days}>
        {DAYS.map((d, i) => {
          const on = f.mask & (1 << i);
          return (
            <TouchableOpacity key={d} onPress={() => setF({ ...f, mask: f.mask ^ (1 << i) })} style={[s.day, on && s.dayOn]} accessibilityState={{ selected: !!on }}>
              <Text style={{ color: on ? '#FFFFFF' : C.text, fontWeight: '700' }}>{d}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={s.two}>
        {PRESETS.map(([t, m]) => <Btn key={t} light t={t} style={s.grow} onPress={() => setF({ ...f, mask: m })} />)}
      </View>
      <Field label="Fecha única (opcional)" placeholder="AAAA-MM-DD · vacío = días marcados" value={f.date} onChangeText={set('date')} />
      <View style={s.row}>
        <Text style={s.k}>Activo</Text>
        <Switch value={f.en} onValueChange={set('en')} />
      </View>
      <View style={s.two}>
        <Btn t="Guardar" color={C.green} style={s.grow} onPress={save} />
        <Btn light t="Cancelar" style={s.grow} onPress={onCancel} />
      </View>
    </Card>
  );
}

export default function Horarios({ t }) {
  const [edit, setEdit] = useState(null); // { a, isNew }

  function add() {
    const id = t.freeId();
    if (id === undefined) return Alert.alert('Timbre', `Ya hay ${MAX_ALARMS} horarios (el máximo). Borre uno primero.`);
    setEdit({ a: { ...NEW, id }, isNew: true });
  }
  const confirmDel = (a) => Alert.alert('Borrar horario', `¿Borrar el horario de las ${pad(a.hr)}:${pad(a.min)}?`, [
    { text: 'No' }, { text: 'Sí, borrar', style: 'destructive', onPress: () => t.delAlarm(a.id) },
  ]);

  if (edit) return <Editor init={edit.a} isNew={edit.isNew} onCancel={() => setEdit(null)} onSave={async (a) => { if (await t.saveAlarm(a)) setEdit(null); }} />;

  return (<>
    <Btn t="+ Agregar horario" color={C.green} onPress={add} />
    <Btn light t="Leer horarios del timbre" onPress={t.refresh} />
    <Note>Hasta {MAX_ALARMS} horarios. La lista muestra lo que tiene guardado el timbre; solo se cambia si el timbre responde OK.</Note>
    {t.alarms.length === 0 && <Text style={s.empty}>No hay horarios guardados.</Text>}
    {t.alarms.map((a) => (
      <Card key={a.id}>
        <View style={s.row}>
          <Text style={[s.big, !a.en && { color: C.ph }]}>{pad(a.hr)}:{pad(a.min)}</Text>
          <View style={{ alignItems: 'center' }}>
            <Switch value={a.en} onValueChange={(en) => t.saveAlarm({ ...a, en })} />
            <Text style={s.note}>{a.en ? 'Activo' : 'Desactivado'}</Text>
          </View>
        </View>
        <Text style={s.k}>{daysText(a)} · suena {a.sec} s</Text>
        <View style={s.two}>
          <Btn light t="Editar" style={s.grow} onPress={() => setEdit({ a, isNew: false })} />
          <Btn light t="Borrar" color={C.red} style={s.grow} onPress={() => confirmDel(a)} />
        </View>
      </Card>
    ))}
  </>);
}
