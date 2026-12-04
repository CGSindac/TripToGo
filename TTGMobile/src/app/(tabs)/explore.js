import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfileButton from '../../components/ProfileButton';
import { useAccount } from '../../data/auth';
import { getPlaces } from '../../data/places';
import { createTrip, createTripTag, getTripTags } from '../../data/trips';

const color = { primary: '#593BFA', ink: '#17133D', muted: '#6B6788', field: '#F8F6FF', border: '#DDD5F5' };
const logo = require('../../../assets/images/logo-mark.png');

function Field({ label, ...input }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...input} accessibilityLabel={label} placeholderTextColor={color.muted} style={styles.input} />
    </View>
  );
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function PreferredPlacePicker({ disabled, onSelect }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const query = search.trim();

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      getPlaces(query, page, controller.signal, { tripEligible: true }).then((places) => {
        if (!controller.signal.aborted) setResult(places);
      }).catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    }, 300);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, page, attempt]);

  return (
    <>
      <Field label="Preferred place (optional)" value={search} editable={!disabled}
        onChangeText={(value) => {
          setSearch(value);
          if (value.trim() === query) return;
          setPage(0);
          setResult(null);
          setFailed(false);
        }}
        maxLength={255} placeholder="Search for a place in Lipa City" />
      <Text style={styles.body}>Choose a result to make it your first stop.</Text>
      {query && (
        <View>
          {failed && (
            <Pressable accessibilityRole="button" disabled={disabled} onPress={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}>
              <Text style={styles.link}>Could not load places. Retry</Text>
            </Pressable>
          )}
          {!failed && !result && <Text style={styles.body}>Searching places…</Text>}
          {result?.content.length === 0 && <Text style={styles.body}>No places found.</Text>}
          {result?.content.map((place) => (
            <Pressable key={place.id} accessibilityRole="button" disabled={disabled}
              style={styles.placeOption} onPress={() => onSelect(place)}>
              <Text style={styles.link}>{place.name}</Text>
              <Text style={styles.body}>{place.address}</Text>
            </Pressable>
          ))}
          {result?.page.totalPages > 1 && (
            <View style={styles.tags}>
              {[{ label: 'Previous', offset: -1 }, { label: 'Next', offset: 1 }].map(({ label, offset }) => {
                const target = page + offset;
                const unavailable = disabled || target < 0 || target >= result.page.totalPages;
                return (
                  <Pressable key={label} accessibilityRole="button" disabled={unavailable}
                    style={[styles.chip, unavailable && styles.disabled]} onPress={() => {
                      setResult(null);
                      setPage(target);
                    }}>
                    <Text style={styles.link}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}
    </>
  );
}

export default function Explore() {
  const account = useAccount();
  return <TripForm key={account?.userID ?? 'guest'} signedIn={!!account} />;
}

function TripForm({ signedIn }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [preferredPlace, setPreferredPlace] = useState(null);
  const [tags, setTags] = useState([]);
  const [selected, setSelected] = useState([]);
  const [newTag, setNewTag] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [tagError, setTagError] = useState('');
  const [tagLoad, setTagLoad] = useState('loading');
  const [tagAttempt, setTagAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getTripTags(controller.signal).then((options) => {
      if (controller.signal.aborted) return;
      setTags(options);
      setTagLoad('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setTagLoad('error');
    });
    return () => controller.abort();
  }, [tagAttempt]);

  const signIn = () => router.push({ pathname: '/login', params: { returnTo: 'explore' } });

  const addTag = async () => {
    if (busy || !newTag.trim()) return;
    setTagError('');
    setBusy('tag');
    try {
      const tag = await createTripTag(newTag.trim());
      setTags((list) => list.some(({ code }) => code === tag.code) ? list : [...list, tag]);
      setSelected((list) => list.includes(tag.code) || list.length >= 10 ? list : [...list, tag.code]);
      setNewTag('');
    } catch (failure) {
      setTagError(failure.message);
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    if (busy) return;
    if (!signedIn) { signIn(); return; }
    const budgetText = budget.trim();
    const startDate = start.trim();
    const endDate = end.trim();
    if (budgetText && !/^\d{1,8}(\.\d{1,2})?$/.test(budgetText)) {
      setError('Enter a budget in pesos, with up to two decimal places.');
      return;
    }
    if ((startDate && !validDate(startDate)) || (endDate && !validDate(endDate))) {
      setError('Enter valid dates in YYYY-MM-DD format.');
      return;
    }
    if (endDate && (!startDate || endDate < startDate)) {
      setError('The end date needs a start date on or before it.');
      return;
    }

    setError('');
    setBusy('trip');
    try {
      await createTrip({
        name: name.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        budgetPhp: budgetText ? Number(budgetText) : undefined,
        tagCodes: selected,
        preferredLocationId: preferredPlace ? Number(preferredPlace.id) : undefined,
      });
      router.navigate('/(tabs)/home');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 120 + insets.bottom }}
      keyboardShouldPersistTaps="handled">
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.row}>
            <Image source={logo} style={styles.logo} resizeMode="contain" />
            <Text style={styles.brand}>Trip<Text style={styles.accent}>To</Text>Go</Text>
          </View>
          <ProfileButton />
        </View>
        <Text accessibilityRole="header" style={styles.title}>Create a trip</Text>
        <Text style={styles.body}>Plan a trip in Lipa City, Batangas.</Text>
        <Field label="Trip name (optional)" value={name} onChangeText={setName} maxLength={80} placeholder="Lipa City trip" />
        <Field label="Budget per person in pesos (optional)" value={budget} onChangeText={setBudget}
          keyboardType="decimal-pad" maxLength={11} placeholder="500" />
        <View style={styles.dateRow}>
          <Field label="Start date (optional)" value={start} onChangeText={setStart} maxLength={10} placeholder="YYYY-MM-DD" />
          <Field label="End date (optional)" value={end} onChangeText={setEnd} maxLength={10} placeholder="YYYY-MM-DD" />
        </View>
        <Text style={styles.body}>Leave the dates blank for a one-day plan.</Text>

        {preferredPlace ? (
          <View style={styles.field}>
            <Text style={styles.label}>Preferred place (optional)</Text>
            <View style={styles.placeOption}>
              <Text style={styles.label}>{preferredPlace.name}</Text>
              <Text style={styles.body}>{preferredPlace.address}</Text>
            </View>
            <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => setPreferredPlace(null)}>
              <Text style={styles.link}>Remove preferred place</Text>
            </Pressable>
          </View>
        ) : <PreferredPlacePicker disabled={!!busy} onSelect={setPreferredPlace} />}

        <Text style={styles.sectionHeading}>Preferences</Text>
        <Text style={styles.body}>Choose up to 10 tags to find matching places.</Text>
        {tagLoad === 'loading' && <Text style={styles.body}>Loading tags…</Text>}
        {tagLoad === 'error' && (
          <Pressable accessibilityRole="button" onPress={() => { setTagLoad('loading'); setTagAttempt(tagAttempt + 1); }}>
            <Text style={styles.link}>Could not load tags. Retry</Text>
          </Pressable>
        )}
        <View style={styles.tags}>
          {tags.map(({ code, name: label }) => {
            const active = selected.includes(code);
            const disabled = !!busy || (!active && selected.length >= 10);
            return (
              <Pressable key={code} accessibilityRole="button" accessibilityState={{ selected: active, disabled }}
                disabled={disabled} style={[styles.chip, active && styles.selected]}
                onPress={() => setSelected(active ? selected.filter((value) => value !== code) : [...selected, code])}>
                <Text style={[styles.link, active && styles.white]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {signedIn && tagLoad === 'ready' && (
          <View style={styles.addRow}>
            <Field label="New tag" value={newTag} onChangeText={setNewTag} maxLength={25}
              onSubmitEditing={addTag} placeholder="e.g. Heritage" />
            <Pressable accessibilityRole="button" disabled={!!busy || !newTag.trim()}
              style={[styles.chip, styles.addButton, (busy || !newTag.trim()) && styles.disabled]} onPress={addTag}>
              <Text style={styles.link}>{busy === 'tag' ? 'Adding…' : 'Add tag'}</Text>
            </Pressable>
          </View>
        )}
        {!!tagError && <Text accessibilityRole="alert" style={styles.error}>{tagError}</Text>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Pressable accessibilityRole="button" disabled={!!busy} style={[styles.primary, busy && styles.disabled]} onPress={save}>
          <Text style={styles.primaryText}>
            {busy === 'trip' ? 'Creating trip…' : signedIn ? 'Create trip' : 'Log in to create a trip'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  content: { paddingHorizontal: 24, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 40, height: 29 },
  brand: { fontSize: 26, fontWeight: '800', color: color.ink },
  accent: { color: '#A83DEB' },
  title: { marginTop: 18, fontSize: 32, fontWeight: '800', color: color.ink },
  body: { marginTop: 6, fontSize: 14, color: color.muted },
  field: { flex: 1, gap: 6, marginTop: 14 },
  label: { fontWeight: '700', color: color.ink },
  input: { minHeight: 46, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: color.border, backgroundColor: color.field, color: color.ink },
  placeOption: { padding: 12, marginTop: 6, borderRadius: 14, borderWidth: 1, borderColor: color.border, backgroundColor: color.field },
  dateRow: { flexDirection: 'row', gap: 12 },
  sectionHeading: { marginTop: 22, fontSize: 18, fontWeight: '800', color: color.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: color.field, borderWidth: 1, borderColor: color.border },
  selected: { backgroundColor: color.primary, borderColor: color.primary },
  link: { color: color.primary, fontWeight: '700' },
  white: { color: '#FFF' },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  addButton: { minHeight: 46, justifyContent: 'center' },
  primary: { borderRadius: 28, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 22, backgroundColor: color.primary },
  primaryText: { color: '#FFF', fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.55 },
  error: { marginTop: 10, color: '#A52749' },
});
