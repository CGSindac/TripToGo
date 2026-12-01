import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';

import { Action } from './AdminAction';
import PlacePinPicker from './PlacePinPicker';
import { deleteLocation, saveLocation } from '../data/admin';
import type { LocationResponse } from '../data/places';
import { getTripTags } from '../data/trips';
import type { ReviewTag } from '../data/reviews';

const fields = [
  { key: 'name', label: 'Place name', maxLength: 255 },
  { key: 'barangay', label: 'Barangay', maxLength: 255 },
  { key: 'city', label: 'City', maxLength: 255 },
  { key: 'province', label: 'Province', maxLength: 255 },
  { key: 'country', label: 'Country', maxLength: 25 },
  { key: 'description', label: 'Description', maxLength: 2000 },
  { key: 'latitude', label: 'Latitude (optional)', maxLength: 24 },
  { key: 'longitude', label: 'Longitude (optional)', maxLength: 24 },
  { key: 'cost', label: 'Estimated cost per person (PHP)', maxLength: 11 },
] as const;

export function LocationEditor({ place, onCancel, onDone }: {
  place?: LocationResponse; onCancel: () => void; onDone: (message: string) => void;
}) {
  const [values, setValues] = useState({
    name: place?.name ?? '', barangay: place?.address.barangay ?? '',
    city: place?.address.city ?? 'Lipa City', province: place?.address.province ?? 'Batangas',
    country: place?.address.country ?? 'Philippines', description: place?.description ?? '',
    latitude: String(place?.latitude ?? ''), longitude: String(place?.longitude ?? ''),
    cost: String(place?.estimatedCostPhp ?? ''),
  });
  const [codes, setCodes] = useState(place?.tags.map((tag) => tag.code) ?? []);
  const [tags, setTags] = useState<ReviewTag[]>();
  const [tagError, setTagError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickingPin, setPickingPin] = useState(false);
  const pending = useRef(false);

  const latitude = values.latitude.trim() ? Number(values.latitude) : null;
  const longitude = values.longitude.trim() ? Number(values.longitude) : null;
  const point = latitude !== null && Math.abs(latitude) <= 90 && longitude !== null && Math.abs(longitude) <= 180
    ? { latitude, longitude } : undefined;

  useEffect(() => {
    const controller = new AbortController();
    setTagError('');
    getTripTags(controller.signal).then((data) => {
      if (!controller.signal.aborted) setTags(data);
    }).catch(() => {
      if (!controller.signal.aborted) setTagError('Could not load tags.');
    });
    return () => controller.abort();
  }, [attempt]);

  async function submit(remove = false) {
    if (pending.current) return;
    const { name, barangay, city, province, country, description } = values;
    const cost = values.cost.trim();
    if (!remove) {
      if (![name, barangay, city, province, country].every((field) => field.trim())) {
        setError('Enter the place name and all address fields.');
        return;
      }
      if ((latitude !== null || longitude !== null) && !point) {
        setError('Enter a valid latitude and longitude together.');
        return;
      }
      if (cost && !/^\d{1,8}(\.\d{1,2})?$/.test(cost)) {
        setError('Enter a nonnegative cost with up to eight digits and two decimal places.');
        return;
      }
    }

    pending.current = true;
    setSaving(true);
    setError('');
    try {
      if (remove && place) {
        await deleteLocation(place.locationId);
        onDone('Place deleted.');
      } else {
        await saveLocation({ name, address: { barangay, city, province, country }, description,
          tagCodes: codes, latitude, longitude, estimatedCostPhp: cost ? Number(cost) : null }, place?.locationId);
        onDone(place ? 'Place updated.' : 'Place added.');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not update the place.');
      setConfirmDelete(false);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>{place ? 'Edit place' : 'Add place'}</Text>
    <View style={styles.fields}>
      {fields.map(({ key, label, maxLength }) => (
        <View key={key} style={[styles.field, key === 'description' && styles.wide]}>
          <Text style={styles.label}>{label}</Text>
          <TextInput accessibilityLabel={label} value={values[key]} maxLength={maxLength}
            editable={!saving && !confirmDelete} multiline={key === 'description'}
            style={[styles.input, key === 'description' && styles.description]}
            onChangeText={(value) => setValues((current) => ({ ...current, [key]: value }))} />
        </View>
      ))}
    </View>
    <Action label={point ? 'Change pin' : 'Drop a pin'} disabled={saving || confirmDelete} onPress={() => {
      Keyboard.dismiss();
      setPickingPin(true);
    }} />
    {pickingPin && <PlacePinPicker point={point} onClose={() => setPickingPin(false)} onChoose={(pin) => {
      setValues((current) => ({ ...current, latitude: String(pin.latitude), longitude: String(pin.longitude) }));
      setPickingPin(false);
    }} />}
    {place && (place.latitude != null || place.estimatedCostPhp != null) &&
      <Text style={styles.label}>Blank coordinates or cost keep the saved values.</Text>}
    <Text style={styles.label}>Tags</Text>
    {tags ? <View style={styles.row}>
      {tags.length === 0 && <Text style={styles.label}>No tags available.</Text>}
      {tags.map((tag) => <Action key={tag.code} label={tag.name} selected={codes.includes(tag.code)}
        disabled={saving || confirmDelete} onPress={() => setCodes((current) => current.includes(tag.code)
          ? current.filter((code) => code !== tag.code) : [...current, tag.code])} />)}
    </View> : tagError ? <View style={styles.row}>
      <Text style={styles.label}>{tagError}</Text>
      <Action label="Retry tags" onPress={() => setAttempt((current) => current + 1)} />
    </View> : <ActivityIndicator color="#593BFA" accessibilityLabel="Loading tags" />}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {confirmDelete && <Text style={styles.error}>Permanently delete {place?.name} from the catalog?</Text>}
    <View style={styles.row}>
      {confirmDelete ? <>
        <Action label={saving ? 'Deleting…' : 'Confirm deletion'} selected disabled={saving} onPress={() => submit(true)} />
        <Action label="Keep place" disabled={saving} onPress={() => setConfirmDelete(false)} />
      </> : <>
        <Action label={saving ? 'Saving…' : 'Save place'} selected disabled={saving} onPress={() => submit()} />
        <Action label="Cancel" disabled={saving} onPress={onCancel} />
        {place && <Action label="Delete place" disabled={saving} onPress={() => { setError(''); setConfirmDelete(true); }} />}
      </>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  panel: { borderColor: '#D8D0E9', backgroundColor: '#FFF', borderWidth: 1, borderRadius: 18, padding: 18, gap: 12 },
  title: { color: '#21183D', fontSize: 28, fontWeight: '900' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  field: { flexBasis: 230, flexGrow: 1, flexShrink: 1, gap: 4 },
  wide: { flexBasis: '100%' },
  label: { color: '#504568', fontSize: 15 },
  input: { borderColor: '#D8D0E9', borderWidth: 1, borderRadius: 10, minHeight: 44, padding: 10,
    color: '#21183D', fontSize: 16 },
  description: { minHeight: 88, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  error: { color: '#982747', fontSize: 16 },
});
