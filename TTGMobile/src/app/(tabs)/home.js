// src/app/(tabs)/index.js  — Home
import { useCallback, useEffect, useState } from 'react';
import {
  Animated, ImageBackground, Image, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import ProfileButton from '../../components/ProfileButton';
import { useAccount } from '../../data/auth';
import { placeDetailsHref, sampleRecommendedPlace } from '../../data/places';
import { cancelTrip, getCurrentTrip } from '../../data/trips';

// ---------- CONFIG ----------
const API_URL = 'http://10.0.2.2:8080';
const USE_SAMPLE_DATA = true; // set to false once your backend has GET /api/search

const IMG = {
  logo: require('../../../assets/images/splash-logo.png'),
  hero: require('../../../assets/images/hero-banner.png'),
  placeFallback: require('../../../assets/images/place-fallback.png'),
  tripFallback: require('../../../assets/images/trip-fallback.png'),
  searchWhite: require('../../../assets/images/icon-search-white.png'),
  heart: require('../../../assets/images/icon-heart.png'),
  heartFilled: require('../../../assets/images/icon-heart-filled.png'),
  star: require('../../../assets/images/icon-star.png'),
  calendar: require('../../../assets/images/icon-calendar.png'),
};

const C = {
  primary: '#593BFA', ink: '#17133D', muted: '#6B6788', border: '#DDD5F5',
  field: '#F8F6FF', soft: '#F1EDFF', error: '#D93B4A',
};

const SEARCH_SAMPLE = [
  { id: 's1', name: 'Lipa Cathedral Plaza', type: 'Attraction', imageUrl: null, rating: 4.7, estimatedCost: 0, currency: 'PHP' },
  { id: 's2', name: 'Barako Coffee House', type: 'Restaurant', imageUrl: null, rating: 4.6, estimatedCost: 250, currency: 'PHP' },
  { id: 's3', name: 'Lipa Public Market', type: 'Shop', imageUrl: null, rating: 4.4, estimatedCost: 150, currency: 'PHP' },
  { id: 's4', name: 'Sampaguita Garden Park', type: 'Destination', imageUrl: null, rating: 4.5, estimatedCost: 100, currency: 'PHP' },
  { id: 's5', name: 'Lipa Heritage Walk', type: 'Experience', imageUrl: null, rating: 4.7, estimatedCost: 300, currency: 'PHP' },
];

// GET /api/search?q=...  ->  { results: [{ id, name, type, imageUrl, rating, estimatedCost, currency }] }
async function fetchSearch(q) {
  if (USE_SAMPLE_DATA) {
    await new Promise((r) => setTimeout(r, 600));
    const needle = q.toLowerCase();
    return {
      results: SEARCH_SAMPLE.filter(
        (p) => p.name.toLowerCase().includes(needle) || p.type.toLowerCase().includes(needle)
      ),
    };
  }
  // TODO: add the auth token: headers: { Authorization: `Bearer ${token}` }
  const res = await fetch(`${API_URL}/api/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json();
}

// ---------- HELPERS ----------
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

const formatMoney = (amount, currency = 'PHP') => {
  if (amount == null) return '';
  const symbol = currency === 'PHP' ? '₱' : currency === 'USD' ? '$' : `${currency} `;
  return `${symbol}${Number(amount).toLocaleString('en-US')} est. cost`;
};

const formatRange = (start, end) => {
  if (!start) return 'One day · Dates flexible';
  const format = (value) => new Date(value).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  return end && end !== start ? `${format(start)} – ${format(end)}` : format(start);
};

// ---------- SMALL COMPONENTS ----------
function Skeleton({ style }) {
  const [o] = useState(() => new Animated.Value(0.45));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View style={[{ backgroundColor: '#E8E1FA', borderRadius: 8, opacity: o }, style]} />;
}

// Shows the API image, or a fallback picture if missing / failed
function RemoteImage({ uri, fallback, style }) {
  const [failedUri, setFailedUri] = useState(null);
  const source = uri && failedUri !== uri ? { uri } : fallback;
  return <Image source={source} style={style} resizeMode="cover" onError={() => setFailedUri(uri)} />;
}

function PlaceCard({ place, saved, onToggleSave, onPress }) {
  return (
    <Pressable style={s.card} onPress={onPress}>
      <View>
        <RemoteImage uri={place.imageUrl} fallback={IMG.placeFallback} style={s.placeImg} />
        <Pressable style={s.heartBtn} onPress={onToggleSave} hitSlop={8}>
          <Image source={saved ? IMG.heartFilled : IMG.heart} style={s.icon20} />
        </Pressable>
      </View>
      <View style={s.cardBody}>
        <View style={s.rowBetween}>
          <Text style={s.cardTitle} numberOfLines={1}>{place.name}</Text>
          {place.rating != null && (
            <View style={s.row}>
              <Image source={IMG.star} style={s.icon16} />
              <Text style={s.rating}>{Number(place.rating).toFixed(1)}</Text>
            </View>
          )}
        </View>
        {place.estimatedCost != null && (
          <Text style={s.cost}>{formatMoney(place.estimatedCost, place.currency)}</Text>
        )}
        {!!place.description && <Text style={s.desc} numberOfLines={1}>{place.description}</Text>}
      </View>
    </Pressable>
  );
}

function TripCard({ trip, onSelectPlace, onCancelled }) {
  const [expanded, setExpanded] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const partial = trip.stops.some((stop) => stop.estimatedCostPhp == null);

  async function handleCancel() {
    setCancelling(true);
    setCancelError('');
    try {
      await cancelTrip(trip.tripId);
      onCancelled();
    } catch (failure) {
      setCancelError(failure.message);
      setCancelling(false);
    }
  }

  return (
    <View style={s.card}>
      <Pressable style={s.tripCard} accessibilityRole="button" accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}>
        <Image source={IMG.tripFallback} style={s.tripImg} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={s.cardTitle}>{trip.name}</Text>
          <View style={[s.row, { marginTop: 6 }]}>
            <Image source={IMG.calendar} style={s.icon16} />
            <Text style={s.tripDates}>{formatRange(trip.startDate, trip.endDate)}</Text>
          </View>
          <Text style={s.desc}>{trip.stops.length} stops · ₱{trip.estimatedCostPhp.toLocaleString('en-PH')} {partial ? 'known cost' : 'estimated per person'}</Text>
          <Text style={s.retry}>{expanded ? 'Hide itinerary' : 'View itinerary'}</Text>
        </View>
      </Pressable>
      {expanded && <View style={s.tripStops}>
        {trip.stops.map((stop) => (
          <Pressable key={stop.locationId} accessibilityRole="link" onPress={() => onSelectPlace(stop.locationId)}>
            <Text style={s.retry}>Day {stop.visitDay} · {stop.name}</Text>
          </Pressable>
        ))}
      </View>}
      <View style={s.tripActions}>
        {cancelError ? <Text accessibilityRole="alert" style={s.tripCancelText}>{cancelError}</Text> : null}
        {confirmCancel ? (
          <View style={s.tripConfirmActions}>
            <Pressable accessibilityRole="button" disabled={cancelling} style={s.tripAction}
              onPress={() => { setConfirmCancel(false); setCancelError(''); }}>
              <Text style={s.retry}>Keep trip</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={cancelling} style={s.tripAction} onPress={handleCancel}>
              <Text style={s.tripCancelText}>{cancelling ? 'Cancelling…' : 'Confirm cancellation'}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable accessibilityRole="button" style={s.tripAction} onPress={() => setConfirmCancel(true)}>
            <Text style={s.tripCancelText}>Cancel trip</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function TripSkeleton() {
  return (
    <View style={[s.card, s.tripCard]}>
      <Skeleton style={s.tripImg} />
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Skeleton style={{ height: 18, width: '55%' }} />
        <Skeleton style={{ height: 14, width: '45%', marginTop: 10 }} />
        <Skeleton style={{ height: 14, width: '80%', marginTop: 10 }} />
      </View>
    </View>
  );
}

function SearchRow({ place, onPress }) {
  return (
    <Pressable style={[s.card, s.tripCard]} onPress={onPress}>
      <RemoteImage uri={place.imageUrl} fallback={IMG.placeFallback} style={s.tripImg} />
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={s.cardTitle} numberOfLines={1}>{place.name}</Text>
        <Text style={s.desc}>{place.type}</Text>
        <View style={[s.row, { marginTop: 6 }]}>
          {place.rating != null && (
            <>
              <Image source={IMG.star} style={s.icon16} />
              <Text style={s.rating}>{Number(place.rating).toFixed(1)}</Text>
              <Text style={{ marginHorizontal: 5, color: '#B9B3D1' }}>•</Text>
            </>
          )}
          <Text style={s.desc}>
            {place.estimatedCost === 0 ? 'Free entrance' : formatMoney(place.estimatedCost, place.currency).replace(' est. cost', '')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function EmptyCard({ title, text }) {
  return (
    <View style={[s.card, s.emptyCard]}>
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.desc}>{text}</Text>
    </View>
  );
}

// ---------- SCREEN ----------
export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(false);
  const account = useAccount();
  const userId = account?.userID;
  const [tripState, setTripState] = useState(null);
  const [tripAttempt, setTripAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    if (userId == null) return;
    const controller = new AbortController();
    getCurrentTrip(controller.signal).then((trip) => {
      if (!controller.signal.aborted) setTripState({ userId, tripAttempt, trip });
    }).catch((failure) => {
      if (!controller.signal.aborted) setTripState({ userId, tripAttempt, error: failure.message });
    });
    return () => controller.abort();
  }, [tripAttempt, userId]));

  const currentTrip = userId != null && tripState?.userId === userId && tripState.tripAttempt === tripAttempt
    ? tripState : null;
  const refreshTrip = () => setTripAttempt((value) => value + 1);

  const username = account?.username ?? 'traveler';

  const trimmed = query.trim();
  const [search, setSearch] = useState(null);
  const searchStatus = search?.query === trimmed ? search.status : 'loading';
  const searchResults = search?.results ?? [];

  useEffect(() => {
    if (!trimmed) return;
    let active = true;
    const t = setTimeout(async () => {
      try {
        const data = await fetchSearch(trimmed);
        if (active) setSearch({ query: trimmed, status: 'ready', results: data.results ?? [] });
      } catch {
        if (active) setSearch({ query: trimmed, status: 'error' });
      }
    }, 400); // wait until the user stops typing
    return () => { active = false; clearTimeout(t); };
  }, [trimmed]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#FFFFFF' }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 120 + insets.bottom }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={userId != null && tripAttempt > 0 && !currentTrip} onRefresh={refreshTrip}
        tintColor={C.primary} colors={[C.primary]} />}
    >
      {/* Header */}
      <View style={[s.rowBetween, { paddingHorizontal: 24 }]}>
        <View style={s.row}>
          <Image source={IMG.logo} style={s.logo} resizeMode="contain" />
          <Text style={s.brand}>Trip<Text style={{ color: '#A83DEB' }}>To</Text>Go</Text>
        </View>
        <ProfileButton />
      </View>

      {/* Greeting banner */}
      <View style={{ paddingHorizontal: 24, marginTop: 16 }}>
        <ImageBackground source={IMG.hero} style={s.hero} imageStyle={{ borderRadius: 28 }}>
          <Text style={s.heroTitle}>{greeting()}, {username}</Text>
          <Text style={s.heroSub}>Where do you want to go today?</Text>
        </ImageBackground>
      </View>

      {/* Search */}
      <View style={s.searchWrap}>
        <TextInput
          style={s.searchInput}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={Keyboard.dismiss}
          placeholder="Search places, restaurants, shops"
          placeholderTextColor={C.muted}
          returnKeyType="search"
        />
        <Pressable
          style={s.filterBtn}
          onPress={Keyboard.dismiss}
          accessibilityRole="button"
          accessibilityLabel="Search"
        >
          <Image source={IMG.searchWhite} style={s.icon20} />
        </Pressable>
      </View>

{trimmed ? (
  <>
    <Text style={s.sectionTitle}>Results for “{trimmed}”</Text>
    <View style={s.sectionBody}>
      {searchStatus === 'loading' && [0, 1, 2].map((i) => (
        <View key={i} style={{ marginBottom: 12 }}>
          <TripSkeleton />
        </View>
      ))}

      {searchStatus === 'error' && (
        <EmptyCard
          title="Search failed"
          text="Please check your connection and try again."
        />
      )}

      {searchStatus === 'ready' && (
        searchResults.length ? (
          searchResults.map((p) => (
            <View key={p.id} style={{ marginBottom: 12 }}>
              <SearchRow
                place={p}
                onPress={() => {
                  /* TODO: open place details */
                }}
              />
            </View>
          ))
        ) : (
          <EmptyCard
            title="No results found"
            text="Try a different name, or browse by category."
          />
        )
      )}
    </View>
  </>
) : (
  <>
    {/* Recommended */}
    <Text style={s.sectionTitle}>Recommended place</Text>
    <View style={s.sectionBody}>
      <PlaceCard place={sampleRecommendedPlace} saved={saved} onToggleSave={() => setSaved((value) => !value)}
        onPress={() => router.navigate(placeDetailsHref(sampleRecommendedPlace.locationId ?? sampleRecommendedPlace.id, 'home'))} />
    </View>

    {/* Current trip */}
    <Text style={s.sectionTitle}>Current trip</Text>
    <View style={s.sectionBody}>
      {userId != null && !currentTrip ? (
        <TripSkeleton />
      ) : currentTrip?.error ? (
        <View style={s.errorBox}>
          <Text style={s.errorText}>{currentTrip.error}</Text>
          <Pressable accessibilityRole="button" onPress={refreshTrip}><Text style={s.retry}>Retry</Text></Pressable>
        </View>
      ) : currentTrip?.trip ? (
        <TripCard key={currentTrip.trip.tripId} trip={currentTrip.trip}
          onCancelled={refreshTrip}
          onSelectPlace={(id) => router.navigate(placeDetailsHref(id, 'home'))} />
      ) : (
        <Pressable accessibilityRole="link" onPress={() => router.navigate('/(tabs)/explore')}>
          <EmptyCard title="No trip planned" text="Create a trip in Explore" />
        </Pressable>
      )}
    </View>
  </>
)}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  logo: { width: 40, height: 29, marginRight: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon16: { width: 16, height: 16 },
  icon20: { width: 20, height: 20 },
  brand: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  hero: { height: 184, borderRadius: 28, padding: 22, justifyContent: 'flex-start' },
  heroTitle: { color: '#FFF', fontSize: 24, fontWeight: '800', marginTop: 6, maxWidth: '75%' },
  heroSub: { color: 'rgba(255,255,255,0.9)', fontSize: 15, marginTop: 6, maxWidth: '65%' },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', height: 56, marginHorizontal: 40, marginTop: -28,
    backgroundColor: '#FFF', borderRadius: 28, paddingLeft: 18, paddingRight: 6,
    borderWidth: 1, borderColor: C.border, elevation: 4,
    shadowColor: C.primary, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
  },
  searchInput: { flex: 1, marginLeft: 0, fontSize: 14, color: C.ink },
  filterBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: C.ink, marginTop: 28, marginHorizontal: 24 },
  sectionBody: { marginTop: 12, paddingHorizontal: 24 },
  card: { backgroundColor: '#FFF', borderRadius: 24, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  placeImg: { width: '100%', height: 104 },
  heartBtn: {
    position: 'absolute', top: 10, right: 10, width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { padding: 16 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: C.ink },
  rating: { marginLeft: 4, fontSize: 14, fontWeight: '700', color: C.ink },
  cost: { marginTop: 4, fontSize: 13, fontWeight: '700', color: C.primary },
  desc: { marginTop: 6, fontSize: 13, color: C.muted },
  tripCard: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  tripImg: { width: 88, height: 88, borderRadius: 18, overflow: 'hidden' },
  tripDates: { marginLeft: 6, fontSize: 13, fontWeight: '600', color: C.primary },
  tripStops: { paddingHorizontal: 16, paddingBottom: 14, gap: 12 },
  tripActions: { paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: C.border },
  tripConfirmActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  tripAction: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
  tripCancelText: { color: C.error, fontSize: 13, fontWeight: '800' },
  emptyCard: { padding: 20 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: C.ink },
  errorBox: { marginHorizontal: 24, marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: '#FDECEE', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  errorText: { flex: 1, color: C.error, fontSize: 13, marginRight: 10 },
  retry: { color: C.primary, fontWeight: '800', fontSize: 13 },
});
