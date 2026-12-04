// src/app/(tabs)/index.js  — Home
import { useCallback, useEffect, useState } from 'react';
import {
  Animated, AppState, ImageBackground, Image, Modal, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import ProfileButton from '../../components/ProfileButton';
import { useAccount } from '../../data/auth';
import { getPlaces, getRecommendedPlace, placeDetailsHref } from '../../data/places';
import { cancelTrip, getTrips } from '../../data/trips';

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

const getTripId = (trip) => trip?.tripId ?? trip?.id ?? trip?.tripID;

const localDateKey = (date) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const getTripStatus = (trip, today) => {
  if (!trip.startDate) return 'FLEXIBLE DATES';
  if (trip.startDate > today) return 'UPCOMING TRIP';
  if ((trip.endDate ?? trip.startDate) >= today) return 'CURRENT TRIP';
  return null;
};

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
    <Pressable accessibilityRole="link" accessibilityLabel={`View ${place.name}`} style={s.card} onPress={onPress}>
      <View>
        <RemoteImage uri={place.imageUrl} fallback={IMG.placeFallback} style={s.placeImg} />
        <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Unsave place' : 'Save place'}
          style={s.heartBtn} onPress={onToggleSave} hitSlop={8}>
          <Image source={saved ? IMG.heartFilled : IMG.heart} style={s.icon20} />
        </Pressable>
      </View>
      <View style={s.cardBody}>
        <View style={s.rowBetween}>
          <Text style={s.cardTitle} numberOfLines={1}>{place.name}</Text>
          {place.enjoymentRating != null && (
            <View style={s.row}>
              <Image source={IMG.star} style={s.icon16} />
              <Text style={s.rating}>{place.enjoymentRating.toFixed(1)}/10</Text>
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

function TripStatusBadge({ status }) {
  if (!status) return null;
  const current = status === 'CURRENT TRIP';
  return (
    <View style={[s.tripBadge, current && s.currentTripBadge]}>
      <Text style={[s.tripBadgeText, current && s.currentTripBadgeText]}>{status}</Text>
    </View>
  );
}

function TripCard({ trip, status, onOpenDetails, onRequestCancel }) {
  const stops = getTripStops(trip);
  const partial = stops.some((stop) => stop.estimatedCostPhp == null);
  const totalCost = trip.estimatedCostPhp ?? trip.totalEstimatedCostPhp ?? 0;

  return (
    <View style={s.card}>
      <Pressable
        style={s.tripCard}
        accessibilityRole="button"
        accessibilityLabel={`Open details for ${trip.name || 'Saved trip'}`}
        onPress={onOpenDetails}
      >
        <Image source={IMG.tripFallback} style={s.tripImg} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <View style={s.rowBetween}>
            <Text style={s.cardTitle} numberOfLines={1}>{trip.name || trip.destination || 'Planned Trip'}</Text>
            <TripStatusBadge status={status} />
          </View>
          <View style={[s.row, { marginTop: 6 }]}>
            <Image source={IMG.calendar} style={s.icon16} />
            <Text style={s.tripDates}>{formatRange(trip.startDate, trip.endDate)}</Text>
          </View>
          <Text style={s.desc}>
            {stops.length} {stops.length === 1 ? 'stop' : 'stops'} · ₱{Number(totalCost).toLocaleString('en-PH')} {partial ? 'known cost' : 'est. total'}
          </Text>
          <Text style={s.retry}>View trip details ›</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.tripCancelAction} onPress={onRequestCancel}>
        <Text style={s.cancelLink}>Cancel trip</Text>
      </Pressable>
    </View>
  );
}

function TripDetails({ trip, status, onClose, onSelectPlace, onRequestCancel }) {
  const insets = useSafeAreaInsets();
  const stops = getTripStops(trip);
  const partial = stops.some((stop) => stop.estimatedCostPhp == null);
  const totalCost = trip.estimatedCostPhp ?? trip.totalEstimatedCostPhp ?? 0;

  const groupedDays = stops.reduce((acc, stop) => {
    const dayNum = stop.visitDay ?? 1;
    if (!acc[dayNum]) acc[dayNum] = [];
    acc[dayNum].push(stop);
    return acc;
  }, {});
  const dayNumbers = Object.keys(groupedDays).map(Number).sort((a, b) => a - b);

  return (
    <>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close trip details" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <View style={s.grabber} />
        <ScrollView showsVerticalScrollIndicator={false}>
          <Image source={IMG.tripFallback} style={s.sheetImage} resizeMode="cover" />
          <View style={s.rowBetween}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={s.sheetTitle}>{trip.name || trip.destination || 'Saved Trip'}</Text>
              <View style={[s.row, { marginTop: 6 }]}>
                <Image source={IMG.calendar} style={s.icon16} />
                <Text style={s.tripDates}>{formatRange(trip.startDate, trip.endDate)}</Text>
              </View>
            </View>
            <TripStatusBadge status={status} />
          </View>

          <View style={s.tripMetaBox}>
            <View>
              <Text style={s.metaLabel}>{partial ? 'KNOWN COST' : 'EST. TOTAL'}</Text>
              <Text style={s.metaValue}>₱{Number(totalCost).toLocaleString('en-PH')}</Text>
            </View>
            {trip.budgetPhp != null && (
              <View>
                <Text style={s.metaLabel}>TRIP BUDGET</Text>
                <Text style={s.metaValue}>₱{Number(trip.budgetPhp).toLocaleString('en-PH')}</Text>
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
                      {stop.estimatedCostPhp == null ? 'Cost unavailable'
                        : stop.estimatedCostPhp === 0 ? 'Free' : `₱${Number(stop.estimatedCostPhp).toLocaleString('en-PH')}`}
                    </Text>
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
    </>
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
    <Pressable accessibilityRole="link" style={[s.card, s.tripCard]} onPress={onPress}>
      <RemoteImage uri={place.imageUrl} fallback={IMG.placeFallback} style={s.tripImg} />
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={s.cardTitle} numberOfLines={1}>{place.name}</Text>
        <Text style={s.desc}>{place.category || place.address}</Text>
        <View style={[s.row, { marginTop: 6 }]}>
          {place.enjoymentRating != null && (
            <>
              <Image source={IMG.star} style={s.icon16} />
              <Text style={s.rating}>{place.enjoymentRating.toFixed(1)}</Text>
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
  const [savedPlaces, setSavedPlaces] = useState(() => new Set());
  const [recommendation, setRecommendation] = useState(null);
  const [recommendationAttempt, setRecommendationAttempt] = useState(0);
  const account = useAccount();
  const userId = account?.userID;
  const [today, setToday] = useState(() => localDateKey(new Date()));
  const [tripState, setTripState] = useState(null);
  const [tripAttempt, setTripAttempt] = useState(0);

  const [viewingTrip, setViewingTrip] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    getRecommendedPlace(controller.signal).then((place) => {
      if (!controller.signal.aborted) setRecommendation({ place, attempt: recommendationAttempt });
    }).catch((failure) => {
      if (!controller.signal.aborted) setRecommendation({ error: failure.message, attempt: recommendationAttempt });
    });
    return () => controller.abort();
  }, [recommendationAttempt]));

  useFocusEffect(useCallback(() => {
    let timer;
    const updateDay = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(localDateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(updateDay, midnight.getTime() - now.getTime());
    };
    updateDay();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') updateDay();
    });
    return () => {
      clearTimeout(timer);
      appState.remove();
    };
  }, []));

  useFocusEffect(useCallback(() => {
    if (userId == null) return;
    const controller = new AbortController();
    getTrips(controller.signal).then((trips) => {
      if (!controller.signal.aborted) {
        setTripState({ userId, tripAttempt, trips });
      }
    }).catch((failure) => {
      if (!controller.signal.aborted) {
        setTripState({ userId, tripAttempt, error: failure.message });
      }
    });
    return () => controller.abort();
  }, [tripAttempt, userId]));

  const loadedTrips = userId != null && tripState?.userId === userId && tripState.tripAttempt === tripAttempt
    ? tripState : null;
  const plannedTrips = (loadedTrips?.trips ?? [])
    .map((trip) => ({ trip, status: getTripStatus(trip, today) }))
    .filter(({ status }) => status !== null)
    .sort((a, b) => (a.trip.startDate ?? '9999-12-31').localeCompare(b.trip.startDate ?? '9999-12-31'));
  const refreshTrips = () => setTripAttempt((value) => value + 1);
  const refreshRecommendation = () => setRecommendationAttempt((value) => value + 1);
  const refreshHome = () => {
    refreshRecommendation();
    refreshTrips();
  };
  const recommendedPlace = recommendation?.place;
  const toggleSavePlace = (id) => setSavedPlaces((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const tripToCancel = userId != null && cancelTarget?.userId === userId ? cancelTarget.trip : null;
  const tripDetails = userId != null && viewingTrip?.userId === userId ? viewingTrip.trip : null;

  const requestCancel = (trip) => {
    setViewingTrip(null);
    setCancelError('');
    setCancelTarget({ userId, trip });
  };

  const closeCancellation = () => {
    if (!cancelling) setCancelTarget(null);
  };

  const handleCancelTrip = async () => {
    if (!tripToCancel || cancelling) return;

    setCancelling(true);
    setCancelError('');
    try {
      const targetId = getTripId(tripToCancel);
      await cancelTrip(targetId);
      setTripState((prev) => prev
        ? { ...prev, trips: (prev.trips || []).filter((t) => getTripId(t) !== targetId) }
        : prev);
      setCancelTarget(null);
      refreshTrips();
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
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const { content } = await getPlaces(trimmed, 0, controller.signal);
        if (!controller.signal.aborted) setSearch({ query: trimmed, status: 'ready', results: content });
      } catch {
        if (!controller.signal.aborted) setSearch({ query: trimmed, status: 'error' });
      }
    }, 400);
    return () => { controller.abort(); clearTimeout(t); };
  }, [trimmed]);

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: '#FFFFFF' }}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 120 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={(userId != null && tripAttempt > 0 && !loadedTrips)
          || (recommendationAttempt > 0 && recommendation?.attempt !== recommendationAttempt)} onRefresh={refreshHome}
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
                        onPress={() => router.navigate(placeDetailsHref(p.id, 'home'))}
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
              {recommendation?.attempt !== recommendationAttempt ? (
                <TripSkeleton />
              ) : recommendation.error ? (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>{recommendation.error}</Text>
                  <Pressable accessibilityRole="button" onPress={refreshRecommendation}><Text style={s.retry}>Retry</Text></Pressable>
                </View>
              ) : recommendedPlace ? (
                <PlaceCard place={recommendedPlace} saved={savedPlaces.has(recommendedPlace.id)}
                  onToggleSave={() => toggleSavePlace(recommendedPlace.id)}
                  onPress={() => router.navigate(placeDetailsHref(recommendedPlace.id, 'home'))} />
              ) : (
                <EmptyCard title="No places available" text="Check back for new places." />
              )}
            </View>

            <View style={s.sectionHeaderRow}>
              <Text accessibilityRole="header" style={s.sectionTitleInline}>Your planned Trips:</Text>
              <Pressable accessibilityRole="link" onPress={() => router.navigate('/(tabs)/explore')}>
                <Text style={s.planLink}>+ Plan trip</Text>
              </Pressable>
            </View>

            <View style={s.sectionBody}>
              {userId != null && !loadedTrips ? (
                <TripSkeleton />
              ) : loadedTrips?.error ? (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>{loadedTrips.error}</Text>
                  <Pressable accessibilityRole="button" onPress={refreshTrips}><Text style={s.retry}>Retry</Text></Pressable>
                </View>
              ) : plannedTrips.length > 0 ? (
                <View style={s.tripsList}>
                  {plannedTrips.map(({ trip, status }) => (
                    <TripCard
                      key={getTripId(trip)}
                      trip={trip}
                      status={status}
                      onOpenDetails={() => setViewingTrip({ userId, trip })}
                      onRequestCancel={() => requestCancel(trip)}
                    />
                  ))}
                </View>
              ) : (
                <Pressable accessibilityRole="link" onPress={() => router.navigate('/(tabs)/explore')}>
                  <EmptyCard title="No trips planned" text="Create and approve a trip in Explore" />
                </Pressable>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <Modal visible={Boolean(tripToCancel || tripDetails)} transparent animationType="fade"
        onRequestClose={tripToCancel ? closeCancellation : () => setViewingTrip(null)}>
        {tripToCancel ? (
          <View style={s.confirmBackdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={closeCancellation} disabled={cancelling}
              accessibilityRole="button" accessibilityLabel="Close cancellation" />
            <View style={s.confirmModal}>
              <Text style={s.sheetTitle}>Cancel this trip?</Text>
              <Text style={s.desc}>{tripToCancel.name || 'This trip'} will be removed from your saved trips.</Text>
              {!!cancelError && <Text accessibilityRole="alert" style={s.cancelErrorText}>{cancelError}</Text>}
              <View style={s.confirmActions}>
                <Pressable accessibilityRole="button" disabled={cancelling} style={s.keepBtn} onPress={closeCancellation}>
                  <Text style={s.keepBtnText}>Keep Trip</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={cancelling} style={s.confirmCancelBtn} onPress={handleCancelTrip}>
                  <Text style={s.confirmCancelText}>{cancelling ? 'Cancelling…' : 'Yes, Cancel'}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : tripDetails && (
          <TripDetails
            trip={tripDetails}
            status={getTripStatus(tripDetails, today)}
            onClose={() => setViewingTrip(null)}
            onSelectPlace={(id) => router.navigate(placeDetailsHref(id, 'home'))}
            onRequestCancel={() => requestCancel(tripDetails)}
          />
        )}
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
  sectionHeaderRow: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    marginTop: 28, marginHorizontal: 24,
  },
  sectionTitleInline: { fontSize: 18, fontWeight: '800', color: C.ink },
  planLink: { color: C.primary, fontWeight: '800', fontSize: 13 },
  sectionBody: { marginTop: 12, paddingHorizontal: 24 },
  tripsList: { gap: 12 },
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
  tripCancelAction: {
    alignItems: 'flex-end', justifyContent: 'center', minHeight: 44, paddingHorizontal: 16,
    borderTopWidth: 1, borderTopColor: C.border,
  },
  tripBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: C.soft },
  tripBadgeText: { fontSize: 10, fontWeight: '800', color: C.primary },
  currentTripBadge: { backgroundColor: C.greenSoft },
  currentTripBadgeText: { color: C.green },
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
