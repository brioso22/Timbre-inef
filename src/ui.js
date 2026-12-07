// Componentes comunes. Todos los colores, espaciados y tamaños salen de ./theme.
// Reglas: texto blanco solo sobre colores fuertes; textos que envuelven (nunca cortados);
// minWidth: 0 + flexShrink: 1 en todo lo que comparte fila.
import React from 'react';
import { View, Text, TextInput, Pressable, Switch as RNSwitch, StyleSheet } from 'react-native';
import { colors, space, radius, font, weight, MAX_FONT_SCALE } from './theme';

// Alias de colores para las pantallas.
export const C = {
  primary: colors.primary, success: colors.success, danger: colors.danger,
  neutral: colors.neutral, accent: colors.accent, teal: colors.teal,
  text: colors.text, muted: colors.textMuted, placeholder: colors.placeholder,
};

// Texto con límite de escalado (el texto grande del sistema no rompe el diseño).
export const T = ({ style, ...p }) => <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[s.body, style]} {...p} />;

// variant: 'solid' (fondo de color + texto blanco) | 'outline' (fondo blanco + borde + texto del color)
export function Btn({ t, onPress, color = colors.primary, variant = 'solid', style, disabled, icon, accessibilityLabel }) {
  const solid = variant === 'solid';
  return (
    <Pressable
      disabled={disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel || t}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        s.btn,
        solid ? { backgroundColor: disabled ? colors.neutralSoft : color } : { backgroundColor: colors.surface, borderColor: disabled ? colors.divider : color },
        !solid && s.btnOutline,
        pressed && !disabled && { opacity: 0.85, transform: [{ scale: 0.99 }] },
        style,
      ]}>
      <T style={[s.btnT, { color: disabled ? colors.textMuted : solid ? colors.onDark : color }]}>
        {icon ? `${icon}  ${t}` : t}
      </T>
    </Pressable>
  );
}

export const Card = ({ title, subtitle, right, children, style }) => (
  <View style={[s.card, style]}>
    {(!!title || right) && (
      <View style={s.cardHead}>
        <View style={s.shrink}>
          {!!title && <T style={s.h} accessibilityRole="header">{title}</T>}
          {!!subtitle && <T style={s.sub}>{subtitle}</T>}
        </View>
        {right}
      </View>
    )}
    {children}
  </View>
);

// Insignia de estado: fondo suave + texto oscuro del mismo tono (siempre ≥ 7:1).
const TONES = {
  ok: [colors.successSoft, colors.successOnSoft], bad: [colors.dangerSoft, colors.dangerOnSoft],
  warn: [colors.warningSoft, colors.warningOnSoft], info: [colors.primarySoft, colors.primaryOnSoft],
  off: [colors.neutralSoft, colors.neutralOnSoft],
};
export const Badge = ({ t, tone = 'off', style }) => {
  const [bg, fg] = TONES[tone] || TONES.off;
  return (
    <View style={[s.badge, { backgroundColor: bg }, style]}>
      <T style={[s.badgeT, { color: fg }]}>{t}</T>
    </View>
  );
};

// Dato: etiqueta arriba, valor debajo; tone colorea con insignia.
export const Info = ({ k, v, tone }) => {
  const empty = v === undefined || v === null || v === '' || v === false;
  return (
    <View style={s.tile}>
      <T style={s.tileK}>{k}</T>
      {tone && !empty ? <Badge t={v} tone={tone} style={s.tileBadge} /> : <T style={[s.tileV, empty && s.tileEmpty]}>{empty ? 'Sin dato' : v}</T>}
    </View>
  );
};

export const Field = ({ label, hint, style, inputStyle, ...p }) => (
  <View style={[s.field, style]}>
    {!!label && <T style={s.lbl}>{label}</T>}
    <TextInput maxFontSizeMultiplier={MAX_FONT_SCALE} style={[s.in, inputStyle]} placeholderTextColor={colors.placeholder}
      selectionColor={colors.primary} accessibilityLabel={p.accessibilityLabel || label} {...p} />
    {!!hint && <T style={s.hint}>{hint}</T>}
  </View>
);

// Nota: texto secundario. tone: 'warn' | 'info' | 'bad' → recuadro de aviso.
export const Note = ({ children, tone, style }) => {
  if (!tone) return <T style={[s.note, style]}>{children}</T>;
  const [bg, fg] = TONES[tone] || TONES.info;
  return <T style={[s.callout, { backgroundColor: bg, color: fg, borderColor: fg }, style]}>{children}</T>;
};

export const Section = ({ children }) => <T style={s.section}>{children}</T>;
export const Row = ({ children, style }) => <View style={[s.row, style]}>{children}</View>;
export const Wrap = ({ children, style }) => <View style={[s.wrap, style]}>{children}</View>;

export const Switch = (p) => (
  <RNSwitch trackColor={{ false: '#9AA3B2', true: colors.success }} thumbColor={colors.surface} ios_backgroundColor="#9AA3B2" {...p} />
);

// Chip seleccionable (días): activo = fondo fuerte + texto blanco; inactivo = blanco + borde + texto oscuro.
export const Chip = ({ t, on, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: !!on }} accessibilityLabel={t}
    style={({ pressed }) => [s.chip, on ? s.chipOn : s.chipOff, pressed && { opacity: 0.85 }]}>
    <T style={[s.chipT, { color: on ? colors.onDark : colors.text }]}>{on ? `✓ ${t}` : t}</T>
  </Pressable>
);

export const s = StyleSheet.create({
  body: { color: colors.text, fontSize: font.body },
  shrink: { flex: 1, minWidth: 0 },

  btn: { minHeight: 48, paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginVertical: space.xs, minWidth: 0, flexShrink: 1 },
  btnOutline: { borderWidth: 2 },
  btnT: { fontSize: font.button, fontWeight: weight.bold, textAlign: 'center', flexShrink: 1 },

  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md, borderWidth: 1, borderColor: colors.divider },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginBottom: space.md },
  h: { fontSize: font.title, fontWeight: weight.bold, color: colors.primary },
  sub: { fontSize: font.caption, color: colors.textMuted, marginTop: 2 },

  badge: { alignSelf: 'flex-start', paddingVertical: space.xs, paddingHorizontal: space.md, borderRadius: radius.pill, maxWidth: '100%' },
  badgeT: { fontSize: font.caption, fontWeight: weight.bold, flexShrink: 1 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.sm },
  tile: { flexGrow: 1, flexBasis: 150, minWidth: 0, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: space.md, borderWidth: 1, borderColor: colors.divider },
  tileK: { color: colors.textMuted, fontSize: font.caption, fontWeight: weight.medium, marginBottom: space.xs },
  tileV: { color: colors.text, fontSize: font.button, fontWeight: weight.bold, flexShrink: 1 },
  tileEmpty: { color: colors.placeholder, fontWeight: weight.regular },
  tileBadge: { marginTop: 2 },

  field: { minWidth: 0, flexShrink: 1 },
  lbl: { color: colors.text, fontWeight: weight.medium, fontSize: font.label, marginTop: space.sm, marginBottom: space.xs },
  in: { minHeight: 48, borderWidth: 2, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: space.sm, fontSize: font.button, color: colors.text, backgroundColor: colors.surface },
  hint: { color: colors.textMuted, fontSize: font.caption, marginTop: space.xs },

  note: { color: colors.textMuted, fontSize: font.caption, lineHeight: 19, marginVertical: space.xs },
  callout: { fontSize: font.caption, lineHeight: 19, padding: space.md, borderRadius: radius.sm, borderLeftWidth: 4, marginVertical: space.xs, overflow: 'hidden' },
  section: { color: colors.text, fontSize: font.label, fontWeight: weight.bold, marginTop: space.md, marginBottom: space.xs },

  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'stretch' },
  grow: { flexGrow: 1, flexBasis: 140, minWidth: 0 },

  chip: { minHeight: 44, minWidth: 58, paddingHorizontal: space.md, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipOff: { backgroundColor: colors.surface, borderColor: colors.border },
  chipT: { fontSize: font.body, fontWeight: weight.bold },

  divider: { height: 1, backgroundColor: colors.divider, marginVertical: space.md },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderTopWidth: 1, borderColor: colors.divider, minWidth: 0 },
  time: { fontSize: font.title, fontWeight: weight.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  big: { fontSize: font.display, fontWeight: weight.bold, color: colors.text, fontVariant: ['tabular-nums'] },
  fault: { borderRadius: radius.sm, borderLeftWidth: 5, padding: space.md, marginVertical: space.xs },
  faultBad: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  faultWarn: { backgroundColor: colors.warningSoft, borderColor: colors.warningOnSoft },
  faultTitle: { fontSize: font.body, fontWeight: weight.bold },
  faultFix: { fontSize: font.caption, marginTop: space.xs, lineHeight: 19 },
  faultBadText: { color: colors.dangerOnSoft },
  faultWarnText: { color: colors.warningOnSoft },
  clock: { alignItems: 'center', paddingVertical: space.md, marginBottom: space.sm, backgroundColor: colors.primarySoft, borderRadius: radius.md },
  clockTime: { fontSize: 44, fontWeight: weight.bold, color: colors.primaryOnSoft, fontVariant: ['tabular-nums'], letterSpacing: 1 },
  clockDate: { fontSize: font.body, fontWeight: weight.medium, color: colors.primaryOnSoft, marginTop: 2, textAlign: 'center', paddingHorizontal: space.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingHorizontal: space.md, paddingVertical: space.sm, marginBottom: space.xs, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.divider, backgroundColor: colors.surface },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionMark: { fontSize: font.title, color: colors.textMuted },
  optionText: { fontSize: font.button, fontWeight: weight.medium, color: colors.text },
  optionSub: { fontSize: font.caption, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  optionTextOn: { color: colors.primaryOnSoft, fontWeight: weight.bold },
  empty: { textAlign: 'center', color: colors.textMuted, fontSize: font.body, paddingVertical: space.xl },
  last: { marginTop: space.sm, color: colors.textMuted, fontSize: font.caption, textAlign: 'center' },
});
