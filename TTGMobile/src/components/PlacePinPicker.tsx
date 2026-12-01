import { useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { insideLipa, useLipaBoundary } from '../data/lipa-map';
import type { MapPoint } from '../data/places';
import LocationMap from './LocationMap';

export default function PlacePinPicker({ point, onChoose, onClose }: {
  point?: MapPoint; onChoose: (point: MapPoint) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { boundary, failed, retry } = useLipaBoundary();
  const [selected, setSelected] = useState(point);
  const [outside, setOutside] = useState(false);
  const invalid = outside || Boolean(boundary && selected && !insideLipa(boundary, selected));
  const canConfirm = Boolean(boundary && selected && !invalid);

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 12 }]}>
        <Pressable accessibilityRole="button" style={styles.action} onPress={onClose}><Text style={styles.link}>Cancel</Text></Pressable>
        <Text accessibilityRole="header" style={styles.title}>Choose a map pin</Text>
        <Text style={styles.body}>{Platform.OS === 'android'
          ? 'Move the map so the circle is over the place, then tap Drop pin here.'
          : 'Tap the place inside the outline of Lipa City.'}</Text>
        <View style={styles.map}>
          {boundary ? <LocationMap boundary={boundary} pickedPoint={selected} onPick={(value) => {
            const inside = insideLipa(boundary, value);
            setOutside(!inside);
            if (inside) setSelected(value);
          }} /> : failed ? <Pressable accessibilityRole="button" style={styles.action} onPress={retry}>
            <Text style={styles.link}>Could not load the map. Try again.</Text>
          </Pressable> : <ActivityIndicator color="#593BFA" accessibilityLabel="Loading location picker" />}
        </View>
        {invalid && <Text accessibilityRole="alert" style={styles.error}>Select a point inside Lipa City.</Text>}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canConfirm }} disabled={!canConfirm}
          style={({ pressed }) => [styles.button, pressed && styles.pressed, !canConfirm && styles.disabled]}
          onPress={() => { if (selected) onChoose(selected); }}>
          <Text style={styles.buttonText}>Use this pin</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF', gap: 8, paddingHorizontal: 24, width: '100%', maxWidth: 840, alignSelf: 'center' },
  title: { color: '#17133D', fontSize: 30, fontWeight: '900' },
  body: { color: '#6B6788', fontSize: 14, lineHeight: 20 },
  action: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  link: { color: '#593BFA', fontSize: 15, fontWeight: '800' },
  map: { flex: 1, minHeight: 120, backgroundColor: '#F8F6FF', overflow: 'hidden', borderRadius: 14 },
  error: { color: '#A03454', fontSize: 14, lineHeight: 20 },
  button: { backgroundColor: '#593BFA', paddingHorizontal: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.5 },
});
