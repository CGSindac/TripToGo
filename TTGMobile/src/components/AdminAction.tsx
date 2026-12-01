import { Pressable, StyleSheet, Text } from 'react-native';

export function Action({ label, accessibilityLabel, selected, disabled, onPress }: {
  label: string; accessibilityLabel?: string; selected?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, selected && styles.selected, (disabled || pressed) && styles.dim]}>
    <Text style={[styles.buttonText, selected && styles.selectedText]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44, borderRadius: 10,
    paddingHorizontal: 12, backgroundColor: '#EBE4FB' },
  selected: { backgroundColor: '#5033D1' },
  dim: { opacity: 0.55 },
  buttonText: { color: '#35246C', fontSize: 15, fontWeight: '800' },
  selectedText: { color: '#FFF' },
});

