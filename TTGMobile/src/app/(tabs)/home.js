import { useCallback, useEffect, useState } from 'react';
import {
  Animated, ImageBackground, Image, Modal, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import ProfileButton from '../../components/ProfileButton';
import { useAccount } from '../../data/auth';
import { placeDetailsHref, sampleRecommendedPlace } from '../../data/places';
import { cancelTrip, getCurrentTrip } from '../../data/trips';
import * as tripsApi from '../../data/trips';

// ---------- CONFIG ----------
const API_URL = 'http://10.0.2.2:8080';
const USE_SAMPLE_DATA = false; // set to false once your backend has GET /api/search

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
  field: '#F8F6FF', soft: '#F1EDFF', error: '#D93B4A', green: '#1C8A4B', greenSoft: '#E8F8EE',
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

// Normalize stops whether the trip comes from Explore (days[]) or backend (stops[]).
const getTripStops = (trip) => {
  if (Array.isArray(trip?.stops) && trip.stops.length) return trip.stops;
  if (Array.isArray(trip?.days)) {
    return trip.days.flatMap((day) =>
      (day.places || []).map((place) => ({
        locationId: place.locationId ?? place.id,
        visitDay: day.dayNumber,
        date: day.date,
        name: place.name,
        category: place.category,
        address: place.address,
        rating: place.rating,
        estimatedCostPhp: place.costPhp,
        description: place.description,
      }))
    );
  }
  return [];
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
function TripCard({ trip, onOpenDetails, onRequestCancel }) {
  const stops = getTripStops(trip);
  const partial = stops.some((stop) => stop.estimatedCostPhp == null);
  const totalCost = trip.estimatedCostPhp ?? trip.totalEstimatedCostPhp ?? 0;

  return (
    <View style={s.card}>
      <Pressable
        style={s.tripCard}
        accessibilityRole="button"
        accessibilityLabel={`Open details for ${trip.name || 'Current trip'}`}
        onPress={onOpenDetails}
      >
        <Image source={IMG.tripFallback} style={s.tripImg} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <View style={s.rowBetween}>
            <Text style={s.cardTitle} numberOfLines={1}>{trip.name || trip.destination || 'Planned Trip'}</Text>
            <View style={s.activeBadge}><Text style={s.activeBadgeText}>ACTIVE</Text></View>
          </View>
          <View style={[s.row, { marginTop: 6 }]}>
            <Image source={IMG.calendar} style={s.icon16} />
            <Text style={s.tripDates}>{formatRange(trip.startDate, trip.endDate)}</Text>
          </View>
          <Text style={s.desc}>
            {stops.length} {stops.length === 1 ? 'stop' : 'stops'} · ₱{Number(totalCost).toLocaleString('en-PH')} {partial ? 'known cost' : 'est. total'}
          </Text>
          <View style={s.tripActionsRow}>
            <Text style={s.retry}>View trip details ›</Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onRequestCancel}>
              <Text style={s.cancelLink}>Cancel trip</Text>
            </Pressable>
          </View>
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

function TripDetailsModal({ trip, onClose, onSelectPlace, onRequestCancel }) {
  const insets = useSafeAreaInsets();
  if (!trip) return null;

  const stops = getTripStops(trip);
  const totalCost = trip.estimatedCostPhp ?? trip.totalEstimatedCostPhp ?? 0;

  // Group stops by visitDay
  const groupedDays = stops.reduce((acc, stop) => {
    const dayNum = stop.visitDay ?? 1;
    if (!acc[dayNum]) acc[dayNum] = [];
    acc[dayNum].push(stop);
    return acc;
  }, {});
  const dayNumbers = Object.keys(groupedDays).map(Number).sort((a, b) => a - b);

  return (
    <Modal visible={!!trip} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close trip details" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <View style={s.grabber} />
        <ScrollView showsVerticalScrollIndicator={false}>
          <Image source={IMG.tripFallback} style={s.sheetImage} resizeMode="cover" />
          <View style={s.rowBetween}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={s.sheetTitle}>{trip.name || trip.destination || 'Current Trip'}</Text>
              <View style={[s.row, { marginTop: 6 }]}>
                <Image source={IMG.calendar} style={s.icon16} />
                <Text style={s.tripDates}>{formatRange(trip.startDate, trip.endDate)}</Text>
              </View>
            </View>
            <View style={s.activeBadge}><Text style={s.activeBadgeText}>ACTIVE</Text></View>
          </View>

          <View style={s.tripMetaBox}>
            <View>
              <Text style={s.metaLabel}>EST. TOTAL</Text>
              <Text style={s.metaValue}>₱{Number(totalCost).toLocaleString('en-PH')}</Text>
            </View>
            {trip.dailyBudgetPhp != null && (
              <View>
                <Text style={s.metaLabel}>DAILY LIMIT</Text>
                <Text style={s.metaValue}>₱{Number(trip.dailyBudgetPhp).toLocaleString('en-PH')}/day</Text>
              </View>
            )}
            <View>
              <Text style={s.metaLabel}>STOPS</Text>
              <Text style={s.metaValue}>{stops.length}</Text>
            </View>
          </View>

          <Text style={[s.emptyTitle, { marginTop: 18, marginBottom: 10 }]}>Itinerary</Text>
          {dayNumbers.length ? dayNumbers.map((dayNum) => (
            <View key={dayNum} style={s.dayGroup}>
              <Text style={s.dayGroupTitle}>Day {dayNum}</Text>
              {groupedDays[dayNum].map((stop, idx) => (
                <Pressable
                  key={`${dayNum}-${stop.locationId ?? stop.name}-${idx}`}
                  style={s.stopRow}
                  onPress={() => {
                    if (stop.locationId != null) {
                      onClose();
                      onSelectPlace(stop.locationId);
                    }
                  }}
                >
                  <View style={s.stopBadge}><Text style={s.stopBadgeText}>{idx + 1}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.stopName}>{stop.name}</Text>
                    <Text style={s.stopMeta}>
                      {stop.category ? `${stop.category} · ` : ''}
                      {stop.estimatedCostPhp ? `₱${Number(stop.estimatedCostPhp).toLocaleString('en-PH')}` : 'Free'}
                    </Text>
                    {!!stop.address && <Text style={s.stopAddress}>{stop.address}</Text>}
                  </View>
                </Pressable>
              ))}
            </View>
          )) : (
            <Text style={s.desc}>No stops attached to this trip yet.</Text>
          )}
        </ScrollView>

        <View style={s.sheetFooter}>
          <Pressable accessibilityRole="button" style={s.cancelModalBtn} onPress={onRequestCancel}>
            <Text style={s.cancelModalBtnText}>Cancel Trip</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={s.closeModalBtn} onPress={onClose}>
            <Text style={s.closeModalBtnText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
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

  const [viewingTrip, setViewingTrip] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  useFocusEffect(useCallback(() => {
    if (userId == null) return;
    const controller = new AbortController();
    tripsApi.getCurrentTrip(controller.signal).then((trip) => {
      if (!controller.signal.aborted) setTripState({ userId, tripAttempt, trip });
    }).catch((failure) => {
      if (!controller.signal.aborted) setTripState({ userId, tripAttempt, error: failure.message });
    });
    return () => controller.abort();
  }, [tripAttempt, userId]));

  const currentTrip = userId != null && tripState?.userId === userId && tripState.tripAttempt === tripAttempt
    ? tripState : null;
  const refreshTrip = () => setTripAttempt((value) => value + 1);

  const handleCancelCurrentTrip = async () => {
    const trip = currentTrip?.trip;
    if (!trip || cancelling) return;

    setCancelling(true);
    setCancelError('');
    try {
      if (typeof tripsApi.cancelTrip !== 'function') {
        throw new Error('cancelTrip is not exported from src/data/trips.js yet.');
      }
      await tripsApi.cancelTrip(trip.tripId ?? trip.id ?? trip.tripID);
      setConfirmCancel(false);
      setViewingTrip(null);
      setTripState({ userId, tripAttempt, trip: null });
    } catch (failure) {
      setCancelError(failure.message || 'Could not cancel this trip.');
    } finally {
      setCancelling(false);
    }
  };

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
    }, 400);
    return () => { active = false; clearTimeout(t); };
  }, [trimmed]);

  return (
    <>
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
                <TripCard
                  key={currentTrip.trip.tripId ?? currentTrip.trip.id}
                  trip={currentTrip.trip}
                  onOpenDetails={() => setViewingTrip(currentTrip.trip)}
                  onRequestCancel={() => {
                    setCancelError('');
                    setConfirmCancel(true);
                  }}
                />
              ) : (
                <Pressable accessibilityRole="link" onPress={() => router.navigate('/(tabs)/explore')}>
                  <EmptyCard title="No trip planned" text="Create a trip in Explore" />
                </Pressable>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <TripDetailsModal
        trip={viewingTrip}
        onClose={() => setViewingTrip(null)}
        onSelectPlace={(id) => router.navigate(placeDetailsHref(id, 'home'))}
        onRequestCancel={() => {
          setCancelError('');
          setConfirmCancel(true);
        }}
      />

      {/* CANCEL CONFIRMATION MODAL */}
      <Modal visible={confirmCancel} transparent animationType="fade" onRequestClose={() => setConfirmCancel(false)}>
        <View style={s.confirmBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmCancel(false)} />
          <View style={s.confirmModal}>
            <Text style={s.sheetTitle}>Cancel current trip?</Text>
            <Text style={s.desc}>
              This will remove your active trip from Home. You can plan a new one in Explore anytime.
            </Text>
            {!!cancelError && <Text style={s.cancelErrorText}>{cancelError}</Text>}
            <View style={s.confirmActions}>
              <Pressable style={s.keepBtn} onPress={() => setConfirmCancel(false)}>
                <Text style={s.keepBtnText}>Keep Trip</Text>
              </Pressable>
              <Pressable disabled={cancelling} style={s.confirmCancelBtn} onPress={handleCancelCurrentTrip}>
                <Text style={s.confirmCancelText}>{cancelling ? 'Cancelling…' : 'Yes, Cancel'}</Text>
              </Pressable>
            </View>
          </View>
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
      </Modal>
    </>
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
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: C.ink, marginRight: 8 },
  rating: { marginLeft: 4, fontSize: 14, fontWeight: '700', color: C.ink },
  cost: { marginTop: 4, fontSize: 13, fontWeight: '700', color: C.primary },
  desc: { marginTop: 6, fontSize: 13, color: C.muted, lineHeight: 19 },
  tripCard: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  tripImg: { width: 88, height: 88, borderRadius: 18, overflow: 'hidden' },
  tripDates: { marginLeft: 6, fontSize: 13, fontWeight: '600', color: C.primary },
  tripStops: { paddingHorizontal: 16, paddingBottom: 14, gap: 12 },
  tripActions: { paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: C.border },
  tripConfirmActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  tripAction: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
  tripCancelText: { color: C.error, fontSize: 13, fontWeight: '800' },
  tripActionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  activeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: C.greenSoft },
  activeBadgeText: { fontSize: 10, fontWeight: '800', color: C.green },
  cancelLink: { color: C.error, fontWeight: '800', fontSize: 13 },
  emptyCard: { padding: 20 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: C.ink },
  errorBox: { marginHorizontal: 24, marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: '#FDECEE', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  errorText: { flex: 1, color: C.error, fontSize: 13, marginRight: 10 },
  retry: { color: C.primary, fontWeight: '800', fontSize: 13 },

  backdrop: { flex: 1, backgroundColor: 'rgba(23,19,61,0.45)' },
  sheet: { maxHeight: '88%', paddingHorizontal: 24, paddingTop: 10, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#FFF' },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 14, backgroundColor: C.border },
  sheetImage: { width: '100%', height: 140, borderRadius: 22, marginBottom: 14 },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: C.ink },
  tripMetaBox: {
    flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, padding: 14,
    borderRadius: 18, backgroundColor: C.field, borderWidth: 1, borderColor: C.border,
  },
  metaLabel: { fontSize: 10.5, fontWeight: '800', color: C.muted, letterSpacing: 0.5 },
  metaValue: { fontSize: 16, fontWeight: '800', color: C.ink, marginTop: 2 },
  dayGroup: { marginBottom: 14, gap: 8 },
  dayGroupTitle: { fontSize: 14, fontWeight: '800', color: C.primary },
  stopRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
    borderRadius: 16, backgroundColor: C.field, borderWidth: 1, borderColor: C.border,
  },
  stopBadge: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  stopBadgeText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  stopName: { fontSize: 14.5, fontWeight: '800', color: C.ink },
  stopMeta: { fontSize: 12.5, fontWeight: '600', color: C.muted, marginTop: 2 },
  stopAddress: { fontSize: 12, color: C.muted, marginTop: 2 },
  sheetFooter: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cancelModalBtn: {
    flex: 1, minHeight: 48, borderRadius: 24, borderWidth: 1.5, borderColor: C.error,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF',
  },
  cancelModalBtnText: { color: C.error, fontSize: 14, fontWeight: '800' },
  closeModalBtn: { flex: 1, minHeight: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  closeModalBtnText: { color: C.primary, fontSize: 14, fontWeight: '800' },

  confirmBackdrop: { flex: 1, backgroundColor: 'rgba(23,19,61,0.45)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  confirmModal: { width: '100%', maxWidth: 360, borderRadius: 26, backgroundColor: '#FFF', padding: 22, gap: 10 },
  cancelErrorText: { color: C.error, fontSize: 13, fontWeight: '600' },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  keepBtn: { flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  keepBtnText: { color: C.primary, fontSize: 14, fontWeight: '800' },
  confirmCancelBtn: { flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: C.error, alignItems: 'center', justifyContent: 'center' },
  confirmCancelText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
});