import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';
import { Icon } from './icons';

// Цвета совпадают с сайтом (web/styles.css). brand — заливка, link — оранжевый текст
const light = { bg: '#f5f5f5', card: '#ffffff', text: '#1b1b1b', muted: '#6b6b6b', line: '#e9e9e9', brand: '#e8590c', link: '#c2410c', tint: '#fdebe1', ok: '#12805c', warn: '#9a6200', bad: '#d92d20', input: '#f5f5f5' };
const dark = { ...light, bg: '#131313', card: '#1e1e1e', text: '#f1f1f1', muted: '#a3a3a3', line: '#333333', link: '#ff9259', tint: '#3b2418', ok: '#4cc38a', warn: '#e0ac3f', bad: '#ff6b5e', input: '#131313' };
// На Android у своего шрифта каждая толщина — отдельное семейство
export const FONT = { regular: 'Onest-Regular', bold: 'Onest-SemiBold' };
export const useTheme = () => (useColorScheme() === 'dark' ? dark : light);

export function Card({ children, style }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderColor: t.line, borderWidth: 1, borderRadius: 16, padding: 16, gap: 6 }, style]}>{children}</View>;
}
export function T({ children, muted, bold, size, color, style, ...p }) {
  const t = useTheme();
  return <Text {...p} style={[{ color: color || (muted ? t.muted : t.text), fontSize: size || 15, fontFamily: bold ? FONT.bold : FONT.regular }, style]}>{children}</Text>;
}
export function H({ children, style }) {
  return <T bold size={20} style={[{ marginBottom: 4 }, style]}>{children}</T>;
}
export function Button({ title, onPress, kind = 'brand', small, disabled, style }) {
  const t = useTheme();
  const [busy, setBusy] = React.useState(false);
  const bg = { brand: t.brand, ghost: t.card, bad: t.bad }[kind];
  const fg = kind === 'ghost' ? t.text : '#fff';
  const press = async () => {
    if (busy) return;
    setBusy(true);
    try { await onPress?.(); } finally { setBusy(false); }
  };
  return (
    <Pressable onPress={press} disabled={disabled || busy} accessibilityRole="button"
      style={({ pressed }) => [{ backgroundColor: bg, borderRadius: 999, paddingVertical: small ? 8 : 13, paddingHorizontal: small ? 14 : 20, alignItems: 'center', justifyContent: 'center', minHeight: small ? 40 : 48, opacity: disabled ? 0.5 : pressed ? 0.8 : 1, borderWidth: kind === 'ghost' ? 1 : 0, borderColor: t.line }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontFamily: FONT.bold, fontSize: small ? 14 : 16 }}>{title}</Text>}
    </Pressable>
  );
}
export function Input({ label, style, ...p }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4 }}>
      {label ? <T bold size={14}>{label}</T> : null}
      <TextInput placeholderTextColor={t.muted} {...p}
        style={[{ borderWidth: 1, borderColor: t.line, backgroundColor: t.input, color: t.text, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 46, fontFamily: FONT.regular }, p.multiline && { minHeight: 80, textAlignVertical: 'top' }, style]} />
    </View>
  );
}
export function Chips({ options, value, onChange }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(([k, label]) => (
        <Pressable key={k} onPress={() => onChange(k)}
          style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: value === k ? t.brand : t.card, borderWidth: 1, borderColor: value === k ? t.brand : t.line }}>
          <Text style={{ color: value === k ? '#fff' : t.text, fontFamily: FONT.bold }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const BADGE = { new: ['#fff1c7', '#7a5600'], ready: ['#fdebe1', '#a33a08'], assigned: ['#e3ecff', '#234aa8'], picked_up: ['#e3ecff', '#234aa8'], delivered: ['#dcf3e5', '#17663a'], cancelled: ['#fbe2e2', '#9b2626'], open: ['#fff1c7', '#7a5600'], answered: ['#fdebe1', '#a33a08'], closed: ['#dcf3e5', '#17663a'] };
export function Badge({ status, text }) {
  const [bg, fg] = BADGE[status] || ['#e9e9e9', '#1b1b1b'];
  return <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontFamily: FONT.bold, fontSize: 13 }}>{text}</Text></View>;
}
// Строка с иконкой: адрес, посылка, курьер
export function Line({ icon, children, muted }) {
  const t = useTheme();
  return <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ marginTop: 2 }}><Icon name={icon} size={16} color={t.muted} /></View><T size={14} muted={muted} style={{ flex: 1 }}>{children}</T></View>;
}
export function Stat({ v, l }) {
  return <Card style={{ flexBasis: '45%', flexGrow: 1 }}><T bold size={24}>{v}</T><T muted size={13}>{l}</T></Card>;
}
export function Logo({ size = 18 }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.4 }}>
      <T bold size={size}>Жеткіз</T>
      <View style={{ backgroundColor: t.brand, borderRadius: size * 0.45, paddingHorizontal: size * 0.4, paddingVertical: 1 }}><T bold size={size} color="#fff">750</T></View>
    </View>
  );
}
export function Err({ children }) {
  const t = useTheme();
  return children ? <T color={t.bad} size={14}>{children}</T> : null;
}
export function Empty({ children }) {
  return <Card><T muted>{children}</T></Card>;
}
export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  list: { padding: 16, gap: 12, paddingBottom: 32 },
});
