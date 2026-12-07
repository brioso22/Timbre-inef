// Horarios (0..15, máximo 16): crear, editar, activar/desactivar y borrar.
import React, { useState } from 'react';
import { View, Alert } from 'react-native';
import { Btn, Card, Field, Note, Badge, Chip, Section, Switch, Row, Wrap, T, s, C } from '../ui';
import { DAYS, MAX_ALARMS, clamp, daysText, pad } from '../protocol';

const NEW = { en: true, hr: 7, min: 0, sec: 5, mask: 62, date: 'NONE' };
const PRESETS = [['Lun a Vie', 62], ['Todos', 127], ['Ninguno', 0]];

function Editor({ init, isNew, onSave, onCancel, connected }) {
  const [f, setF] = useState({ ...init, hr: String(init.hr), min: pad(init.min), sec: String(init.sec), date: init.date === 'NONE' ? '' : init.date });
  const [saving, setSaving] = useState(false);
  const set = (k) => (v) => setF({ ...f, [k]: v });

  async function save() {
    const hr = clamp(f.hr, 0, 23, -1), min = clamp(f.min, 0, 59, -1), sec = clamp(f.sec, 1, 60, -1);
    const date = f.date.trim() || 'NONE';
    if (hr < 0 || min < 0 || sec < 0) return Alert.alert('Revise los datos', 'Hora 0 a 23, minutos 0 a 59 y duración 1 a 60 segundos.');
    if (date !== 'NONE' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return Alert.alert('Revise la fecha', 'Use el formato AAAA-MM-DD o déjela vacía.');
    if (date === 'NONE' && !f.mask) return Alert.alert('Elija los días', 'Marque al menos un día o escriba una fecha.');
    setSaving(true);
    // El ESP32 exige fecha Y día de la semana si hay ambos: con fecha única se envían 0 días.
    try { await onSave({ id: f.id, en: f.en, hr, min, sec, mask: date === 'NONE' ? f.mask : 0, date }); } finally { setSaving(false); }
  }

  return (
    <Card title={isNew ? 'Nuevo horario' : 'Editar horario'} subtitle={`Horario n.º ${f.id} de 0 a ${MAX_ALARMS - 1}`}>
      <Wrap>
        <Field style={s.grow} label="Hora (0-23)" keyboardType="number-pad" maxLength={2} value={f.hr} onChangeText={set('hr')} />
        <Field style={s.grow} label="Minutos (0-59)" keyboardType="number-pad" maxLength={2} value={f.min} onChangeText={set('min')} />
        <Field style={s.grow} label="Suena (seg.)" keyboardType="number-pad" maxLength={2} value={f.sec} onChangeText={set('sec')} hint="1 a 60" />
      </Wrap>

      <Section>Días</Section>
      <Wrap>
        {DAYS.map((d, i) => <Chip key={d} t={d} on={!!(f.mask & (1 << i))} onPress={() => setF({ ...f, mask: f.mask ^ (1 << i) })} />)}
      </Wrap>
      <Wrap style={{ marginTop: 4 }}>
        {PRESETS.map(([t, m]) => <Btn key={t} variant="outline" t={t} style={s.grow} onPress={() => setF({ ...f, mask: m })} />)}
      </Wrap>

      <Field label="Fecha única (opcional)" placeholder="AAAA-MM-DD" value={f.date} onChangeText={set('date')} maxLength={10}
        hint="Si la escribe, suena solo ese día. Vacío = los días marcados." />

      <Row style={{ marginTop: 12 }}>
        <T style={s.shrink}>Horario activo</T>
        <Switch value={f.en} onValueChange={set('en')} accessibilityLabel="Horario activo" />
      </Row>

      <View style={s.divider} />
      <Wrap>
        <Btn t={saving ? 'Guardando…' : 'Guardar en el timbre'} color={C.success} style={s.grow} disabled={saving || !connected} onPress={save} />
        <Btn variant="outline" color={C.neutral} t="Cancelar" style={s.grow} onPress={onCancel} />
      </Wrap>
      {!connected && <Note tone="warn">Conéctese al timbre (Inicio) para guardar.</Note>}
    </Card>
  );
}

export default function Horarios({ t }) {
  const [edit, setEdit] = useState(null); // { a, isNew }
  const full = t.alarms.length >= MAX_ALARMS;

  function add() {
    const id = t.freeId();
    if (id === undefined) return Alert.alert('Timbre', `Ya hay ${MAX_ALARMS} horarios (el máximo). Borre uno primero.`);
    setEdit({ a: { ...NEW, id }, isNew: true });
  }
  const confirmDel = (a) => Alert.alert('Borrar horario', `¿Borrar el horario de las ${pad(a.hr)}:${pad(a.min)}?`, [
    { text: 'No', style: 'cancel' }, { text: 'Sí, borrar', style: 'destructive', onPress: () => t.delAlarm(a.id) },
  ]);

  if (edit) {
    return <Editor init={edit.a} isNew={edit.isNew} connected={t.connected} onCancel={() => setEdit(null)}
      onSave={async (a) => { if (await t.saveAlarm(a)) setEdit(null); }} />;
  }

  return (<>
    <Card title="Horarios del timbre" subtitle={`${t.alarms.length} de ${MAX_ALARMS} usados`}
      right={<Badge t={full ? 'Completo' : `${MAX_ALARMS - t.alarms.length} libres`} tone={full ? 'warn' : 'info'} />}>
      <Wrap>
        <Btn t="+ Agregar horario" color={C.success} style={s.grow} disabled={full || !t.connected} onPress={add} />
        <Btn variant="outline" t="Leer del timbre" style={s.grow} disabled={!t.connected} onPress={() => t.refresh()} />
      </Wrap>
      <Note>La lista muestra lo que tiene guardado el timbre; solo cambia si el timbre responde OK.</Note>
      {!t.connected && <Note tone="warn">Conéctese al timbre (Inicio) para crear, editar o borrar horarios.</Note>}
    </Card>

    {t.alarms.length === 0 && <T style={s.empty}>No hay horarios guardados.</T>}

    {t.alarms.map((a) => (
      <Card key={a.id} style={!a.en && { backgroundColor: '#F6F7F9' }}>
        <Row>
          <View style={s.shrink}>
            <T style={[s.big, !a.en && { color: C.muted }]}>{pad(a.hr)}:{pad(a.min)}</T>
            <T style={{ color: C.muted }}>{daysText(a)} · suena {a.sec} s</T>
          </View>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Switch value={a.en} disabled={!t.connected} onValueChange={(en) => t.saveAlarm({ ...a, en })} accessibilityLabel={`Activar horario de las ${pad(a.hr)}:${pad(a.min)}`} />
            <Badge t={a.en ? 'Activo' : 'Desactivado'} tone={a.en ? 'ok' : 'off'} />
          </View>
        </Row>
        <View style={s.divider} />
        <Wrap>
          <Btn variant="outline" t="Editar" style={s.grow} disabled={!t.connected} onPress={() => setEdit({ a, isNew: false })} />
          <Btn variant="outline" color={C.danger} t="Borrar" style={s.grow} disabled={!t.connected} onPress={() => confirmDel(a)} />
        </Wrap>
      </Card>
    ))}
  </>);
}
