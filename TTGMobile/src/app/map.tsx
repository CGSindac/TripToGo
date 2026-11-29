import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LocationMap from '../components/LocationMap';
import { insideLipa, useLipaBoundary } from '../data/lipa-map';
import { getPlaces, placeCategories, placeDetailsHref } from '../data/places';
import type { MapPoint, PlaceDetails } from '../data/places';

const C = { ink: '#17133D', primary: '#593BFA', muted: '#6B6788', soft: '#F4F0FF', border: '#DDD5F5', error: '#A52749' };

export default function PlacesMap() {
  const router = useRouter();
  const { search } = useLocalSearchParams<{ search?: string }>();
  const insets = useSafeAreaInsets();
  const { boundary, failed, retry } = useLipaBoundary();
  const [query, setQuery] = useState(search ?? '');
  const [category, setCategory] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const [result, setResult] = useState<{ status: 'loading' | 'ready' | 'error'; places: PlaceDetails[] }>({
    status: 'loading', places: [],
  });
  const [attempt, setAttempt] = useState(0);
  const [userPoint, setUserPoint] = useState<MapPoint>();
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const places: PlaceDetails[] = [];
        let page = 0;
        let totalPages;
        do {
          const matches = await getPlaces(query.trim(), page, controller.signal, { mapped: true });
          places.push(...matches.content);
          totalPages = matches.page.totalPages;
        } while (++page < totalPages && !controller.signal.aborted);
        if (!controller.signal.aborted) setResult({ status: 'ready', places });
      } catch {
        if (!controller.signal.aborted) setResult({ status: 'error', places: [] });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [attempt, query]);

  const resetResults = () => {
    setSelectedId(undefined);
    setResult({ status: 'loading', places: [] });
  };

  const locate = async () => {
    if (locating || !boundary) return;
    setLocating(true);
    setLocationMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocationMessage('Location access is off. You can still browse Lipa City.');
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const point = { latitude: coords.latitude, longitude: coords.longitude };
      if (insideLipa(boundary, point)) setUserPoint(point);
      else {
        setUserPoint(undefined);
        setLocationMessage('Your current position is outside TripToGo’s Lipa City coverage.');
      }
    } catch {
      setLocationMessage('Could not get your current location. Try again when location services are available.');
    } finally {
      setLocating(false);
    }
  };

  const categoryName = placeCategories.find((item) => item.code === category)?.name;
  const places = result.places.filter((place) => !categoryName || place.category === categoryName);
  const pins = places.flatMap((place) => place.coordinates ? [{
    id: place.id, point: place.coordinates, name: place.name,
    color: placeCategories.find((item) => item.name === place.category)?.color ?? '#593BFA',
  }] : []);
  const selected = places.find((place) => place.id === selectedId);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/browse')}>
          <Text style={styles.link}>‹ Browse</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.heading}>Lipa City map</Text>
        <TextInput accessibilityLabel="Search map places" placeholder="Search names, barangays, or categories"
          placeholderTextColor={C.muted} returnKeyType="search" value={query} style={styles.input}
          onChangeText={(value) => { resetResults(); setQuery(value); }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {[{ code: '', name: 'All' }, ...placeCategories].map((item) => (
            <Pressable key={item.code} accessibilityRole="button" accessibilityState={{ selected: category === item.code }}
              onPress={() => { setSelectedId(undefined); setCategory(item.code); }}
              style={[styles.filter, category === item.code && styles.filterSelected]}>
              <Text style={[styles.filterText, category === item.code && styles.filterTextSelected]}>{item.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={styles.map}>
        {boundary ? <LocationMap boundary={boundary} pins={pins} onSelect={setSelectedId} userPoint={userPoint} /> : (
          <View style={styles.center}>
            {failed ? <Pressable accessibilityRole="button" onPress={retry}><Text style={styles.link}>Could not load the Lipa map. Try again.</Text></Pressable>
              : <ActivityIndicator color={C.primary} accessibilityLabel="Loading Lipa boundary" />}
          </View>
        )}
      </View>

      <ScrollView style={styles.footer} contentContainerStyle={styles.footerContent} keyboardShouldPersistTaps="handled">
        <View style={styles.row}>
          {result.status === 'loading' ? <Text style={styles.body}>Finding places…</Text> : result.status === 'error' ? (
            <Pressable accessibilityRole="button" onPress={() => { resetResults(); setAttempt((value) => value + 1); }}>
              <Text style={styles.link}>Could not load places. Retry</Text>
            </Pressable>
          ) : <Text accessibilityLiveRegion="polite" style={styles.body}>{pins.length ? `${pins.length} ${pins.length === 1 ? 'place' : 'places'}` : 'No matching map pins.'}</Text>}
          <Pressable accessibilityRole="button" accessibilityHint="Shows your position on the map while you use it"
            disabled={locating || !boundary} onPress={locate} style={styles.locate}>
            <Text style={styles.link}>{locating ? 'Locating…' : 'My location'}</Text>
          </Pressable>
        </View>
        {!!locationMessage && <Text accessibilityLiveRegion="polite" style={styles.notice}>{locationMessage}</Text>}
        {selected && (
          <View style={styles.card}>
            {selected.imageUrl && <Image source={{ uri: selected.imageUrl }} style={styles.thumbnail} />}
            <View style={styles.details}>
              <Text style={styles.placeName}>{selected.name}</Text>
              <Text style={styles.body}>{selected.category ?? 'Place'}{selected.enjoymentRating != null ? ` · ${selected.enjoymentRating.toFixed(1)}/10` : ''}</Text>
              <Text style={styles.body}>{selected.address}</Text>
              <Pressable accessibilityRole="link" onPress={() => router.push(placeDetailsHref(selected.id, 'map'))}>
                <Text style={styles.link}>View place details</Text>
              </Pressable>
            </View>
          </View>
        )}
        <Text style={styles.credit}>Lipa boundary by NAMRIA, PSA and OCHA, via geoBoundaries (2020)</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF', width: '100%', maxWidth: 840, alignSelf: 'center' },
  header: { paddingHorizontal: 20, gap: 8, paddingBottom: 10 },
  heading: { fontSize: 30, fontWeight: '900', color: C.ink },
  input: { borderWidth: 1, borderColor: C.border, borderRadius: 15, minHeight: 46, paddingHorizontal: 12, color: C.ink, backgroundColor: C.soft },
  filters: { gap: 8 },
  filter: { borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14, backgroundColor: C.soft },
  filterSelected: { backgroundColor: C.primary },
  filterText: { color: C.ink, fontWeight: '700' },
  filterTextSelected: { color: '#FFF' },
  map: { flex: 1, minHeight: 130, backgroundColor: C.soft },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  footer: { flexGrow: 0, maxHeight: '36%' },
  footerContent: { paddingHorizontal: 20, paddingTop: 6, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  locate: { backgroundColor: C.soft, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 },
  link: { fontWeight: '800', color: C.primary, fontSize: 15, paddingVertical: 3 },
  body: { color: C.muted, flexShrink: 1 },
  notice: { color: C.error, fontSize: 13 },
  card: { flexDirection: 'row', gap: 10, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 10 },
  details: { flex: 1, gap: 3 },
  thumbnail: { height: 66, width: 66, borderRadius: 10 },
  placeName: { color: C.ink, fontSize: 17, fontWeight: '900' },
  credit: { color: C.muted, fontSize: 11 },
});
