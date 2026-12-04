import { useEffect, useRef, useState } from 'react';
import { Animated, Image, ImageBackground, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfileButton from '../../components/ProfileButton';
import { useAccount } from '../../data/auth';
import { cancelTrip, createTrip, getCurrentTrip, getTripTags } from '../../data/trips';

const color = {
  primary: '#593BFA', ink: '#17133D', muted: '#6B6788', field: '#F8F6FF', border: '#E4DDF8',
  soft: '#F1EDFF', error: '#A52749', green: '#1C8A4B', greenSoft: '#E8F8EE',
  warn: '#9A5B00', warnSoft: '#FFF4E0',
};
const VIBE_COLORS = ['#593BFA', '#FF5C6A', '#A83DEB', '#2B8CFA', '#E83FD0'];

const IMG = {
  logo: require('../../../assets/images/logo-mark.png'),
  hero: require('../../../assets/images/plan-hero.png'),
  cta: require('../../../assets/images/plan-cta.png'),
  pick: require('../../../assets/images/plan-pick.png'),
  sparkle: require('../../../assets/images/icon-sparkle-white.png'),
  thumbs: [
    require('../../../assets/images/plan-thumb-1.png'),
    require('../../../assets/images/plan-thumb-2.png'),
    require('../../../assets/images/plan-thumb-3.png'),
  ],
  groups: {
    Solo: require('../../../assets/images/icon-solo.png'),
    Couple: require('../../../assets/images/icon-couple.png'),
    Friends: require('../../../assets/images/icon-friends.png'),
    Family: require('../../../assets/images/icon-family.png'),
  },
};

// ---------------------------------------------------------------------------
// Backend hookup
// While the recommendations endpoint is not ready, USE_SAMPLE_DATA = true keeps
// the screen working with sample places. Set it to false once the backend is up.
// ---------------------------------------------------------------------------
const API_URL = 'http://10.0.2.2:8080';
const USE_SAMPLE_DATA = true;

const BUDGET_PRESETS = [200, 500, 1000, 2000];
const GROUPS = ['Solo', 'Couple', 'Friends', 'Family'];
const MAX_TAGS = 5;
const MIN_PLACES_PER_DAY = 1;
const MAX_PLACES_PER_DAY = 3;

const CATEGORY_ORDER = {
  Café: 1,
  Attraction: 2,
  Restaurant: 3,
  Shops: 4,
};

const SAMPLE_PLACES = [
  { id: 1, name: 'Kapetirya sa Lipa', address: 'Brgy. Sabang, Lipa City', category: 'Café', costPhp: 120, rating: 4.7,
    tags: ['Cafés', 'Chill', 'Local spots'],
    description: 'A cozy neighborhood cafe known for its native coffee and quiet corners. Good for slow mornings and catching up.' },
  { id: 2, name: 'Lipa Cathedral Plaza', address: 'Poblacion, Lipa City', category: 'Attraction', costPhp: 0, rating: 4.5,
    tags: ['Attractions', 'Heritage', 'Chill'],
    description: 'The heart of the city. Walk around the cathedral, grab street snacks and enjoy the evening crowd.' },
  { id: 3, name: 'Tapsilogan ni Nena', address: 'Brgy. Marawoy, Lipa City', category: 'Restaurant', costPhp: 100, rating: 4.6,
    tags: ['Restaurants', 'Local spots', 'Foodie'],
    description: 'A local favorite serving silog meals and kapeng barako at honest prices.' },
  { id: 4, name: 'Mt. Malarayat View Deck', address: 'Brgy. Tipacan, Lipa City', category: 'Attraction', costPhp: 150, rating: 4.8,
    tags: ['Attractions', 'Nature', 'Adventure'],
    description: 'A short ride up for wide views of the mountain range, cool air and golden-hour photos.' },
  { id: 5, name: 'Lipa Night Market', address: 'Brgy. Bulacnin, Lipa City', category: 'Shops', costPhp: 150, rating: 4.2,
    tags: ['Shops', 'Foodie', 'Nightlife'],
    description: 'Browse shops, then end the day with food stalls and live music.' },
  { id: 6, name: 'Museo de Lipa', address: 'Poblacion, Lipa City', category: 'Attraction', costPhp: 0, rating: 4.4,
    tags: ['Attractions', 'Heritage', 'Chill'],
    description: 'Learn about Lipa heritage, old architecture, and local cultural exhibits.' },
  { id: 7, name: 'Kape Barako Roastery', address: 'Brgy. Mataas na Lupa, Lipa City', category: 'Café', costPhp: 110, rating: 4.7,
    tags: ['Cafés', 'Foodie', 'Local spots', 'Nature'],
    description: 'Freshly roasted Batangas barako served in a calm garden courtyard.' },
  { id: 8, name: 'Lomi House sa Sabang', address: 'Brgy. Sabang, Lipa City', category: 'Restaurant', costPhp: 90, rating: 4.6,
    tags: ['Restaurants', 'Foodie', 'Local spots'],
    description: 'Thick Batangas lomi bowls loaded with toppings at budget-friendly prices.' },
  { id: 9, name: 'Carmel Monastery Grounds', address: 'Brgy. Tamayo, Lipa City', category: 'Attraction', costPhp: 0, rating: 4.8,
    tags: ['Attractions', 'Chill', 'Nature', 'Heritage'],
    description: 'Peaceful tree-lined grounds ideal for quiet reflection and morning walks.' },
  { id: 10, name: 'SM City Lipa Sky Garden', address: 'Brgy. Marawoy, Lipa City', category: 'Shops', costPhp: 130, rating: 4.3,
    tags: ['Shops', 'Chill', 'Nightlife'],
    description: 'Open-air dining and casual shopping spots great for group hangouts.' },
  { id: 11, name: 'Bulalo Stop sa Ayala', address: 'Ayala Highway, Lipa City', category: 'Restaurant', costPhp: 180, rating: 4.7,
    tags: ['Restaurants', 'Foodie', 'Chill'],
    description: 'Warm Batangas bulalo and grilled specialties in a spacious family dining spot.' },
  { id: 12, name: 'Malarayat Eco Trail', address: 'Brgy. Tambo, Lipa City', category: 'Attraction', costPhp: 80, rating: 4.5,
    tags: ['Attractions', 'Nature', 'Adventure'],
    description: 'Shaded morning trail with cool breeze and scenic forest viewpoints.' },
  { id: 13, name: 'Barako & Panaderia', address: 'Poblacion, Lipa City', category: 'Café', costPhp: 95, rating: 4.6,
    tags: ['Cafés', 'Heritage', 'Foodie'],
    description: 'Classic panaderia pastries paired with freshly brewed Batangas barako.' },
  { id: 14, name: 'Lipa Pasalubong Hub', address: 'Brgy. Marawoy, Lipa City', category: 'Shops', costPhp: 120, rating: 4.4,
    tags: ['Shops', 'Local spots', 'Heritage', 'Foodie'],
    description: 'Pick up tablea, kapeng barako beans, and local Batangas delicacies.' },
  { id: 15, name: 'Kubo Garden Grill', address: 'Brgy. Tambo, Lipa City', category: 'Restaurant', costPhp: 140, rating: 4.5,
    tags: ['Restaurants', 'Nature', 'Chill', 'Nightlife'],
    description: 'Open-air nipa huts serving grilled favorites surrounded by greenery.' },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const roundPeso = (value) => Math.round(value * 100) / 100;
const formatPeso = (value) => {
  const rounded = roundPeso(value);
  return Number.isInteger(rounded) ? rounded.toLocaleString() : rounded.toFixed(2);
};

const normalizeTag = (value = '') =>
  String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

const tagsMatch = (a, b) => {
  const na = normalizeTag(a);
  const nb = normalizeTag(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  return (na.length >= 4 && nb.startsWith(na)) || (nb.length >= 4 && na.startsWith(nb));
};

// DATE HELPERS
const toDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const dateFromKey = (value) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const formatDate = (
  value,
  options = { month: 'short', day: 'numeric', year: 'numeric' }
) => (value ? dateFromKey(value).toLocaleDateString('en-US', options) : '');

const getTripDates = (start, end) => {
  if (!start || !end) return [];
  const dates = [];
  const current = dateFromKey(start);
  const last = dateFromKey(end);
  while (current <= last) {
    dates.push(toDateKey(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
};

function DateRangeCalendar({
  visible,
  startDate,
  endDate,
  onSelectDate,
  onClose,
}) {
  const [visibleMonth, setVisibleMonth] = useState(() => new Date());
  const todayKey = toDateKey(new Date());

  useEffect(() => {
    if (visible) {
      const initial = startDate ? dateFromKey(startDate) : new Date();
      setVisibleMonth(new Date(initial.getFullYear(), initial.getMonth(), 1));
    }
  }, [visible, startDate]);

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const monthName = visibleMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);

  const changeMonth = (amount) => setVisibleMonth(new Date(year, month + amount, 1));
  const isInRange = (key) => !!(startDate && endDate && key > startDate && key < endDate);
  const isEndpoint = (key) => key === startDate || key === endDate;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.calendarBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.calendarModal}>
          <View style={styles.calendarTop}>
            <Text style={styles.calendarLabel}>SELECT TRAVEL DATES</Text>
            <Pressable onPress={onClose}><Text style={styles.calendarClose}>✕</Text></Pressable>
          </View>

          <View style={styles.selectedDateBox}>
            <Text style={styles.selectedDateText}>
              {startDate ? formatDate(startDate) : 'Start date'}
              {'  –  '}
              {endDate ? formatDate(endDate) : 'End date'}
            </Text>
            <Text style={styles.calendarIcon}>▦</Text>
          </View>

          <View style={styles.calendarMonthRow}>
            <Text style={styles.calendarMonth}>{monthName}</Text>
            <View style={styles.monthControls}>
              <Pressable onPress={() => changeMonth(-1)} style={styles.monthArrow}>
                <Text style={styles.monthArrowText}>‹</Text>
              </Pressable>
              <Pressable onPress={() => changeMonth(1)} style={styles.monthArrow}>
                <Text style={styles.monthArrowText}>›</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.calendarGrid}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => (
              <View key={label} style={styles.calendarCell}>
                <Text style={styles.weekdayText}>{label}</Text>
              </View>
            ))}

            {cells.map((day, index) => {
              if (!day) return <View key={`empty-${index}`} style={styles.calendarCell} />;
              const key = toDateKey(new Date(year, month, day));
              const disabled = key < todayKey;
              const endpoint = isEndpoint(key);
              const inRange = isInRange(key);

              return (
                <View key={key} style={[styles.calendarCell, inRange && styles.calendarRangeCell]}>
                  <Pressable
                    disabled={disabled}
                    onPress={() => onSelectDate(key)}
                    style={[styles.calendarDay, endpoint && styles.calendarEndpoint, disabled && styles.calendarDisabled]}
                  >
                    <Text style={[styles.calendarDayText, endpoint && styles.calendarEndpointText, disabled && styles.calendarDisabledText]}>
                      {day}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <Text style={styles.calendarHint}>
            {!startDate || endDate ? 'Select your starting date' : 'Now select your ending date'}
          </Text>

          <Pressable style={styles.calendarDone} onPress={onClose}>
            <Text style={styles.calendarDoneText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Deterministic trip plan builder
// ---------------------------------------------------------------------------
function getMatchedTags(place, prefs) {
  const wanted = [...(prefs.tagNames || []), ...(prefs.tagCodes || [])];
  return (place.tags || []).filter((tag) => wanted.some((w) => tagsMatch(tag, w)));
}

function buildReasons(place, matchedTags, dailyBudget) {
  const reasons = [];
  if (matchedTags.length) reasons.push(`Matches your vibe: ${matchedTags.join(', ')}`);
  if (dailyBudget != null) {
    reasons.push(
      place.costPhp <= dailyBudget
        ? `Fits daily budget (₱${place.costPhp} of ₱${formatPeso(dailyBudget)}/day)`
        : `Exceeds daily budget (₱${place.costPhp} vs ₱${formatPeso(dailyBudget)}/day)`
    );
  }
  return reasons;
}

function scorePlace(place, prefs, dailyBudget) {
  const matchedTags = getMatchedTags(place, prefs);
  const hasTagFilter = (prefs.tagCodes?.length || 0) > 0;
  let score = hasTagFilter
    ? 60 + matchedTags.length * 14 + Math.round((place.rating || 4) * 2)
    : 65 + Math.round((place.rating || 4) * 4);

  if (dailyBudget != null) {
    score += place.costPhp <= dailyBudget ? 8 : -20;
  }

  return {
    ...place,
    matchedTags,
    match: Math.max(40, Math.min(99, score)),
    reasons: buildReasons(place, matchedTags, dailyBudget),
  };
}

function buildTripPlan(placesPool, prefs) {
  const dates = prefs.tripDates.length ? prefs.tripDates : [toDateKey(new Date())];
  const daysCount = dates.length;
  const dailyBudget = prefs.budget != null ? roundPeso(prefs.budget / daysCount) : null;
  const hasTagFilter = (prefs.tagCodes?.length || 0) > 0;

  const scoredAll = placesPool
    .map((place) => scorePlace(place, prefs, dailyBudget))
    .sort((a, b) => (
      b.matchedTags.length - a.matchedTags.length ||
      b.match - a.match ||
      Number(b.rating) - Number(a.rating) ||
      a.costPhp - b.costPhp ||
      a.id - b.id
    ));

  const alignedPool = hasTagFilter
    ? scoredAll.filter((place) => place.matchedTags.length > 0)
    : scoredAll;
  const activePool = alignedPool.length > 0 ? alignedPool : scoredAll;

  const usedAcrossTrip = new Set();

  const days = dates.map((date, dayIndex) => {
    const dayPlaces = [];
    const usedToday = new Set();
    const usedCategoriesToday = new Set();
    let remainingBudget = dailyBudget;

    const pickCandidates = (allowReuseAcrossDays) => activePool.filter((place) => {
      const cat = normalizeTag(place.category);
      if (usedToday.has(place.id)) return false;
      if (usedCategoriesToday.has(cat)) return false;
      if (!allowReuseAcrossDays && usedAcrossTrip.has(place.id)) return false;
      return dailyBudget == null || place.costPhp <= remainingBudget;
    });

    for (const allowReuseAcrossDays of [false, true]) {
      while (dayPlaces.length < MAX_PLACES_PER_DAY) {
        const candidates = pickCandidates(allowReuseAcrossDays);
        if (!candidates.length) break;

        const chosen = candidates[0];
        dayPlaces.push(chosen);
        usedToday.add(chosen.id);
        usedCategoriesToday.add(normalizeTag(chosen.category));
        usedAcrossTrip.add(chosen.id);
        if (remainingBudget != null) {
          remainingBudget = roundPeso(remainingBudget - chosen.costPhp);
        }
      }
      if (dayPlaces.length >= MIN_PLACES_PER_DAY) break;
    }

    if (dayPlaces.length === 0 && activePool.length > 0) {
      const fallback = [...activePool].sort((a, b) => (
        a.costPhp - b.costPhp ||
        b.matchedTags.length - a.matchedTags.length ||
        b.match - a.match
      ))[0];
      dayPlaces.push(fallback);
      usedAcrossTrip.add(fallback.id);
    }

    dayPlaces.sort((a, b) => (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9));

    const totalCostPhp = roundPeso(dayPlaces.reduce((sum, p) => sum + (Number(p.costPhp) || 0), 0));
    return {
      dayNumber: dayIndex + 1,
      date,
      dailyBudgetPhp: dailyBudget,
      totalCostPhp,
      overBudget: dailyBudget != null && totalCostPhp > dailyBudget,
      places: dayPlaces,
    };
  });

  const totalEstimatedCostPhp = roundPeso(days.reduce((sum, d) => sum + d.totalCostPhp, 0));

  return {
    destination: prefs.destination,
    startDate: prefs.startDate,
    endDate: prefs.endDate,
    daysCount,
    totalBudgetPhp: prefs.budget,
    dailyBudgetPhp: dailyBudget,
    totalEstimatedCostPhp,
    days,
  };
}

async function fetchTripPlan(prefs, signal) {
  if (USE_SAMPLE_DATA) {
    await wait(700);
    if (signal && signal.aborted) throw new Error('aborted');
    return buildTripPlan(SAMPLE_PLACES, prefs);
  }

  const daysCount = prefs.tripDates.length || 1;
  const dailyBudgetPhp = prefs.budget != null ? roundPeso(prefs.budget / daysCount) : undefined;

  const response = await fetch(`${API_URL}/api/recommendations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      budgetPhp: prefs.budget ?? undefined,
      dailyBudgetPhp,
      startDate: prefs.startDate,
      endDate: prefs.endDate,
      daysCount,
      tagCodes: prefs.tagCodes,
      group: prefs.group || undefined,
    }),
    signal,
  });
  if (!response.ok) throw new Error('Could not generate your trip plan. Please try again.');
  const payload = await response.json();

  if (Array.isArray(payload)) {
    return buildTripPlan(payload, prefs);
  }
  if (Array.isArray(payload?.days)) {
    return {
      ...payload,
      days: payload.days.map((day, idx) => {
        const seenCats = new Set();
        const uniqueCatPlaces = [];
        for (const place of day.places || []) {
          const cat = normalizeTag(place.category);
          if (seenCats.has(cat)) continue;
          seenCats.add(cat);
          uniqueCatPlaces.push(place);
          if (uniqueCatPlaces.length >= MAX_PLACES_PER_DAY) break;
        }
        return {
          ...day,
          dayNumber: day.dayNumber ?? idx + 1,
          places: uniqueCatPlaces.length ? uniqueCatPlaces : (day.places || []).slice(0, MIN_PLACES_PER_DAY),
        };
      }),
    };
  }
  return buildTripPlan([], prefs);
}

const money = (value) => (value ? `≈ ₱${formatPeso(value)}` : 'Free');

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------
function Heading({ title, note, noteColor }) {
  return (
    <View style={styles.headingRow}>
      <Text style={styles.heading}>{title}</Text>
      {!!note && <Text style={[styles.note, noteColor && { color: noteColor, fontWeight: '700' }]}>{note}</Text>}
    </View>
  );
}

function Chip({ label, active, tint = color.primary, disabled, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active, disabled }} disabled={disabled}
      style={[styles.chip, active && { backgroundColor: tint, borderColor: tint }, disabled && styles.dim]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.white]}>{label}</Text>
    </Pressable>
  );
}

function Skeleton() {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[styles.skeleton, { opacity: pulse }]} />;
}

function MatchBadge({ value, label }) {
  return (
    <View style={styles.match}>
      <Text style={styles.matchText}>{value}%{label ? ` ${label}` : ''}</Text>
    </View>
  );
}

function PickCard({ place, stopLabel = 'STOP 1', onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${place.name}, ${stopLabel}, ${place.match} percent`}
      style={({ pressed }) => [styles.pickCard, pressed && styles.pressed]} onPress={onPress}>
      <ImageBackground source={IMG.pick} resizeMode="stretch" style={styles.pickImage}>
        <View style={styles.bestBadge}>
          <Text style={styles.bestStar}>★</Text>
          <Text style={styles.bestText}>{stopLabel}</Text>
        </View>
        <View style={styles.pickPct}><Text style={styles.matchText}>{place.match}%</Text></View>
      </ImageBackground>
      <View style={styles.pickBody}>
        <Text style={styles.pickName} numberOfLines={1}>{place.name}</Text>
        <Text style={styles.address} numberOfLines={1}>{place.address}</Text>
        <View style={styles.metaRow}>
          <View style={styles.pill}><Text style={styles.pillText}>{place.category}</Text></View>
          <Text style={styles.meta}>★ {Number(place.rating).toFixed(1)}</Text>
          <Text style={styles.meta}>{money(place.costPhp)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function ResultCard({ place, index, stopNumber, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Stop ${stopNumber}, ${place.name}, ${place.match} percent match`}
      android_ripple={{ color: 'rgba(89,59,250,0.1)' }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={onPress}>
      <Image source={IMG.thumbs[index % IMG.thumbs.length]} style={styles.thumb} />
      <View style={{ flex: 1 }}>
        <View style={styles.cardTop}>
          <Text style={styles.stopLabel}>STOP {stopNumber}</Text>
          <MatchBadge value={place.match} />
        </View>
        <Text style={styles.cardName} numberOfLines={1}>{place.name}</Text>
        <Text style={styles.address} numberOfLines={1}>{place.address}</Text>
        <View style={styles.metaRow}>
          <View style={styles.pill}><Text style={styles.pillText}>{place.category}</Text></View>
          <Text style={styles.meta}>★ {Number(place.rating).toFixed(1)}  ·  {money(place.costPhp)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function PlaceDetails({ place, onClose }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!place} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close details" />
      {!!place && (
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.grabber} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Image source={IMG.pick} resizeMode="stretch" style={styles.sheetImage} />
            <View style={styles.sheetTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{place.name}</Text>
                <Text style={styles.address}>{place.address}</Text>
              </View>
              <MatchBadge value={place.match} label="match" />
            </View>
            <View style={[styles.metaRow, { marginTop: 14 }]}>
              <View style={styles.pill}><Text style={styles.pillText}>{place.category}</Text></View>
              <Text style={styles.meta}>★ {Number(place.rating).toFixed(1)}</Text>
              <Text style={styles.meta}>{place.costPhp ? `≈ ₱${formatPeso(place.costPhp)} per person` : 'Free'}</Text>
            </View>
            {!!place.description && <Text style={styles.sheetBody}>{place.description}</Text>}
            {!!place.reasons?.length && (
              <View style={styles.reasons}>
                <Text style={styles.heading}>Why it fits your plan</Text>
                {place.reasons.map((line) => (
                  <View key={line} style={styles.reasonRow}>
                    <View style={styles.dot} />
                    <Text style={styles.reasonLine}>{line}</Text>
                  </View>
                ))}
              </View>
            )}
            {!!place.tags?.length && (
              <View style={[styles.tags, { marginTop: 16 }]}>
                {place.tags.map((tag) => <View key={tag} style={styles.pill}><Text style={styles.pillText}>{tag}</Text></View>)}
              </View>
            )}
          </ScrollView>
          <Pressable accessibilityRole="button" style={[styles.save, { marginTop: 16 }]} onPress={onClose}>
            <Text style={styles.saveText}>Close</Text>
          </Pressable>
        </View>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------
export default function Explore() {
  const account = useAccount();
  return <TripPlanner key={account?.userID ?? 'guest'} signedIn={!!account} />;
}

function TripPlanner({ signedIn }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scroller = useRef(null);
  const abortRef = useRef(null);

  const [budget, setBudget] = useState('');
  const [group, setGroup] = useState('');
  const [tags, setTags] = useState([]);
  const [selected, setSelected] = useState([]);
  const [tagLoad, setTagLoad] = useState('loading');
  const [tagAttempt, setTagAttempt] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [plan, setPlan] = useState(null);
  const [used, setUsed] = useState(null);
  const [open, setOpen] = useState(null);
  const [tripName, setTripName] = useState('');
  const [nameError, setNameError] = useState('');
  const [approvedTrip, setApprovedTrip] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [activeDay, setActiveDay] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getTripTags(controller.signal).then((options) => {
      if (controller.signal.aborted) return;
      setTags((options || []).slice(0, MAX_TAGS));
      setTagLoad('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setTagLoad('error');
    });
    return () => controller.abort();
  }, [tagAttempt]);

  useEffect(() => () => abortRef.current && abortRef.current.abort(), []);

  const signIn = () => router.push({ pathname: '/login', params: { returnTo: 'explore' } });
  const toTop = () => scroller.current && scroller.current.scrollTo({ y: 0, animated: true });

  const toggleTag = (code) => {
    setSelected((list) => {
      if (list.includes(code)) return list.filter((v) => v !== code);
      if (list.length >= MAX_TAGS) return list;
      return [...list, code];
    });
  };

  const selectTripDate = (date) => {
    if (!startDate || endDate || date < startDate) {
      setStartDate(date);
      setEndDate('');
      return;
    }
    setEndDate(date);
    setDatePickerVisible(false);
  };

  const readPrefs = () => {
    const budgetText = budget.trim();

    if (budgetText && !/^\d{1,8}(\.\d{1,2})?$/.test(budgetText)) {
      setError('Enter a budget in pesos, with up to two decimal places.');
      return null;
    }

    if (!budgetText && selected.length === 0 && !group) {
      setError('Tell us a little first: a budget, a vibe or who is going.');
      return null;
    }

    setError('');

    return {
      budget: budgetText ? Number(budgetText) : null,
      tagCodes: selected,
      tagNames: tags.filter(({ code }) => selected.includes(code)).map(({ name }) => name),
      group,
      destination: 'Lipa City, Batangas',
      startDate,
      endDate,
      tripDates: getTripDates(startDate, endDate),
    };
  };

  const generate = async () => {
    if (!startDate || !endDate) {
      setError('Please select your travel start and end dates.');
      return;
    }
    if (endDate < startDate) {
      setError('Your end date must be after your start date.');
      return;
    }
    if (status === 'loading') return;

    const prefs = readPrefs();
    if (!prefs) return;

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setUsed(prefs);
    setApprovedTrip(null);
    setTripName('');
    setNameError('');
    setActiveDay(0);
    setStatus('loading');
    toTop();

    try {
      const tripPlan = await fetchTripPlan(prefs, controller.signal);
      if (controller.signal.aborted) return;
      setPlan(tripPlan);
      setStatus('done');
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure.message);
      setStatus('error');
    }
  };

  const approveTrip = async () => {
    if (busy || approvedTrip) return;
    if (!signedIn) { signIn(); return; }
    if (!used || !plan) return;

    const cleanName = tripName.trim();
    if (!cleanName) {
      setNameError('Please enter a trip name before approving.');
      return;
    }

    const stops = plan.days.flatMap((day) =>
      day.places.map((place) => ({
        locationId: place.id,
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

    setNameError('');
    setBusy('trip');
    setError('');
    try {
      const created = await createTrip({
        name: cleanName,
        destination: plan.destination,
        startDate: plan.startDate,
        endDate: plan.endDate,
        daysCount: plan.daysCount,
        budgetPhp: used.budget ?? undefined,
        dailyBudgetPhp: plan.dailyBudgetPhp ?? undefined,
        estimatedCostPhp: plan.totalEstimatedCostPhp,
        totalEstimatedCostPhp: plan.totalEstimatedCostPhp,
        group: used.group || undefined,
        tagCodes: used.tagCodes,
        tagNames: used.tagNames,
        days: plan.days,
        stops,
        status: 'active',
      });
      setApprovedTrip(created || { ...plan, name: cleanName, stops, status: 'active' });
    } catch (failure) {
      setError(failure.message || 'Could not approve this trip.');
    } finally {
      setBusy('');
    }
  };

  const handleCancelTrip = async () => {
    if (busy || !approvedTrip) return;
    setBusy('cancel');
    setCancelError('');
    try {
      let tripId = approvedTrip.tripId ?? approvedTrip.id ?? approvedTrip.tripID;
      if (tripId == null) {
        const current = await getCurrentTrip();
        tripId = current?.tripId ?? current?.id;
      }
      if (tripId == null) {
        throw new Error('Could not find the active trip ID to cancel.');
      }
      await cancelTrip(tripId);
      setApprovedTrip(null);
      setConfirmCancel(false);
    } catch (failure) {
      setCancelError(failure.message || 'Could not cancel this trip.');
    } finally {
      setBusy('');
    }
  };

  const edit = () => {
    if (abortRef.current) abortRef.current.abort();
    setError('');
    setStatus('idle');
    toTop();
  };

  const startOver = () => {
    setBudget('');
    setGroup('');
    setSelected([]);
    setStartDate('');
    setEndDate('');
    setDatePickerVisible(false);
    setActiveDay(0);
    setPlan(null);
    setUsed(null);
    setTripName('');
    setNameError('');
    setApprovedTrip(null);
    setConfirmCancel(false);
    setCancelError('');
    edit();
  };

  const tripDaysCount = startDate && endDate ? getTripDates(startDate, endDate).length : 0;
  const parsedBudget = budget.trim() && /^\d{1,8}(\.\d{1,2})?$/.test(budget.trim()) ? Number(budget.trim()) : null;
  const previewDailyBudget = tripDaysCount > 0 && parsedBudget != null ? roundPeso(parsedBudget / tripDaysCount) : null;

  const currentDayPlan = plan?.days?.[activeDay] ?? plan?.days?.[0] ?? null;

  const header = (
    <View style={styles.header}>
      <View style={styles.row}>
        <Image source={IMG.logo} style={styles.logo} resizeMode="contain" />
        <Text style={styles.brand}>Trip<Text style={styles.accent}>To</Text>Go</Text>
      </View>
      <ProfileButton />
    </View>
  );

  const summary = used ? [
    `${used.tripDates.length} ${used.tripDates.length === 1 ? 'day' : 'days'}`,
    used.budget != null ? `₱${formatPeso(used.budget)} total` : null,
    plan?.dailyBudgetPhp != null ? `₱${formatPeso(plan.dailyBudgetPhp)}/day` : null,
    ...used.tagNames,
    used.group,
  ].filter(Boolean) : [];

  return (
    <>
      <ScrollView ref={scroller} style={styles.screen} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 120 + insets.bottom }}>
        <View style={styles.content}>
          {header}

          {status === 'idle' ? (
            <>
              <ImageBackground source={IMG.hero} resizeMode="stretch" style={styles.hero} imageStyle={styles.heroImage}>
                <Text accessibilityRole="header" style={styles.heroTitle}>Plan my trip</Text>
                <Text style={styles.heroBody}>Share your dates, budget and vibe.{'\n'}We will build your day-by-day plan.</Text>
                <View style={styles.heroPill}><Text style={styles.heroPillText}>Lipa City, Batangas</Text></View>
              </ImageBackground>

              {/* DESTINATION */}
              <Heading title="Destination" />
              <View style={styles.destinationField}>
                <View style={styles.destinationIcon}>
                  <Text style={styles.destinationPin}>⌖</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.destinationName}>Lipa City, Batangas</Text>
                  <Text style={styles.destinationSub}>Your trip destination</Text>
                </View>
                <View style={styles.fixedTag}>
                  <Text style={styles.fixedTagText}>FIXED</Text>
                </View>
              </View>

              {/* TRAVEL DATES */}
              <Heading title="When are you going?" note="select a date range" />
              <Pressable accessibilityRole="button" onPress={() => setDatePickerVisible(true)} style={styles.dateField}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.dateValue, !startDate && styles.datePlaceholder]}>
                    {startDate && endDate
                      ? `${formatDate(startDate)} – ${formatDate(endDate)}`
                      : startDate
                        ? `${formatDate(startDate)} – Select end date`
                        : 'Choose your travel dates'}
                  </Text>
                  <Text style={styles.dateCaption}>
                    {tripDaysCount
                      ? `${tripDaysCount} ${tripDaysCount === 1 ? 'day' : 'days'}`
                      : 'Choose your start and end dates'}
                  </Text>
                </View>
                <Text style={styles.dateCalendarIcon}>▦</Text>
              </Pressable>

              {/* TOTAL BUDGET */}
              <Heading
                title="Your total budget"
                note={previewDailyBudget != null ? `≈ ₱${formatPeso(previewDailyBudget)}/day` : 'split across trip days'}
                noteColor={previewDailyBudget != null ? color.primary : undefined}
              />
              <View>
                <TextInput accessibilityLabel="Total trip budget in pesos" value={budget}
                  onChangeText={(v) => setBudget(v.replace(/[^0-9.]/g, ''))}
                  keyboardType="decimal-pad" maxLength={11} placeholder="0" placeholderTextColor="#C4BDE3"
                  style={styles.budgetInput} />
                <Text pointerEvents="none" style={styles.peso}>₱</Text>
              </View>
              <View style={styles.tags}>
                {BUDGET_PRESETS.map((value) => (
                  <Chip key={value} label={`₱${value.toLocaleString()}${value === 2000 ? '+' : ''}`} active={budget === String(value)}
                    onPress={() => setBudget(budget === String(value) ? '' : String(value))} />
                ))}
              </View>

              {/* VIBES (5 available tags only) */}
              <Heading title="What is the vibe?" note={selected.length ? `${selected.length} of ${MAX_TAGS} picked` : `${MAX_TAGS} vibes available`}
                noteColor={selected.length ? color.primary : undefined} />
              {tagLoad === 'loading' && <Text style={styles.note}>Loading vibes…</Text>}
              {tagLoad === 'error' && (
                <Pressable accessibilityRole="button" onPress={() => { setTagLoad('loading'); setTagAttempt(tagAttempt + 1); }}>
                  <Text style={styles.link}>Could not load vibes. Retry</Text>
                </Pressable>
              )}
              <View style={styles.tags}>
                {tags.map(({ code, name: label }, index) => {
                  const active = selected.includes(code);
                  return (
                    <Chip
                      key={code}
                      label={label}
                      active={active}
                      tint={VIBE_COLORS[index % VIBE_COLORS.length]}
                      disabled={!!busy || (!active && selected.length >= MAX_TAGS)}
                      onPress={() => toggleTag(code)}
                    />
                  );
                })}
              </View>

              <Heading title="Who is going?" note="optional" />
              <View style={styles.groupRow}>
                {GROUPS.map((label) => {
                  const on = group === label;
                  return (
                    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }}
                      style={[styles.groupTile, on && styles.groupOn]} onPress={() => setGroup(on ? '' : label)}>
                      <Image source={IMG.groups[label]} style={[styles.groupIcon, { tintColor: on ? '#FFF' : color.primary }]} />
                      <Text style={[styles.groupText, on && styles.white]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

              <Pressable accessibilityRole="button" onPress={generate}
                style={({ pressed }) => [styles.ctaWrap, pressed && styles.pressed]}>
                <ImageBackground source={IMG.cta} resizeMode="stretch" style={styles.cta} imageStyle={styles.ctaImage}>
                  <Image source={IMG.sparkle} style={styles.ctaIcon} />
                  <Text style={styles.ctaText}>Build my trip plan</Text>
                </ImageBackground>
              </Pressable>
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={styles.resultsTitle}>
                {status === 'loading'
                  ? 'Building your trip plan…'
                  : status === 'error'
                    ? 'Something went wrong'
                    : plan
                      ? `Your ${plan.daysCount}-day trip plan`
                      : 'No plan generated'}
              </Text>
              <View style={styles.summaryRow}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
                  {summary.map((label) => <View key={label} style={styles.summaryChip}><Text style={styles.summaryText}>{label}</Text></View>)}
                </ScrollView>
                <Pressable accessibilityRole="button" onPress={edit} hitSlop={8}><Text style={styles.edit}>Edit</Text></Pressable>
              </View>

              {status === 'loading' && <><Skeleton /><Skeleton /><Skeleton /></>}

              {status === 'error' && (
                <>
                  <Text accessibilityRole="alert" style={styles.error}>{error || 'Please try again.'}</Text>
                  <Pressable accessibilityRole="button" onPress={generate}><Text style={styles.link}>Try again</Text></Pressable>
                </>
              )}

              {status === 'done' && plan && currentDayPlan && (
                <>
                  {/* OVERVIEW CARD */}
                  <View style={styles.planSummaryCard}>
                    <View style={styles.planSummaryRow}>
                      <View>
                        <Text style={styles.planSummaryLabel}>TRIP ESTIMATE</Text>
                        <Text style={styles.planSummaryValue}>₱{formatPeso(plan.totalEstimatedCostPhp)}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.planSummaryLabel}>DAILY BUDGET LIMIT</Text>
                        <Text style={styles.planSummaryValue}>
                          {plan.dailyBudgetPhp != null ? `₱${formatPeso(plan.dailyBudgetPhp)}/day` : 'Flexible'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.planSummarySub}>
                      {formatDate(plan.startDate)} – {formatDate(plan.endDate)} · 1–3 balanced stops per day
                    </Text>
                  </View>

                  {/* DAY TABS */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayTabRow}>
                    {plan.days.map((day, idx) => {
                      const isActive = idx === activeDay;
                      return (
                        <Pressable
                          key={day.date}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isActive }}
                          onPress={() => setActiveDay(idx)}
                          style={[styles.dayTab, isActive && styles.dayTabActive]}
                        >
                          <Text style={[styles.dayTabTitle, isActive && styles.white]}>Day {day.dayNumber}</Text>
                          <Text style={[styles.dayTabSub, isActive && styles.white]}>
                            {formatDate(day.date, { month: 'short', day: 'numeric' })}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* ACTIVE DAY HEADER */}
                  <View style={styles.dayHeaderRow}>
                    <View>
                      <Text style={styles.heading}>
                        Day {currentDayPlan.dayNumber} · {formatDate(currentDayPlan.date, { month: 'short', day: 'numeric' })}
                      </Text>
                      <Text style={styles.note}>
                        {currentDayPlan.places.length} {currentDayPlan.places.length === 1 ? 'stop' : 'stops'} planned
                      </Text>
                    </View>
                    <View style={[styles.budgetPill, currentDayPlan.overBudget ? styles.budgetPillWarn : styles.budgetPillOk]}>
                      <Text style={[styles.budgetPillText, currentDayPlan.overBudget ? { color: color.warn } : { color: color.green }]}>
                        Est. ₱{formatPeso(currentDayPlan.totalCostPhp)}
                        {currentDayPlan.dailyBudgetPhp != null ? ` / ₱${formatPeso(currentDayPlan.dailyBudgetPhp)}` : ''}
                      </Text>
                    </View>
                  </View>

                  {/* PLACES FOR ACTIVE DAY */}
                  <PickCard
                    place={currentDayPlan.places[0]}
                    stopLabel="STOP 1 · TOP PICK"
                    onPress={() => setOpen(currentDayPlan.places[0])}
                  />
                  {currentDayPlan.places.slice(1).map((place, index) => (
                    <ResultCard
                      key={`${currentDayPlan.dayNumber}-${place.id}`}
                      place={place}
                      index={index}
                      stopNumber={index + 2}
                      onPress={() => setOpen(place)}
                    />
                  ))}

                  {/* TRIP NAME + APPROVE / CANCEL TRIP */}
                  {!approvedTrip ? (
                    <View style={styles.approveCard}>
                      <View style={styles.headingRow}>
                        <Text style={styles.heading}>Name your trip</Text>
                        <Text style={styles.note}>required</Text>
                      </View>
                      <TextInput
                        accessibilityLabel="Trip name"
                        value={tripName}
                        onChangeText={(v) => {
                          setTripName(v);
                          if (nameError) setNameError('');
                        }}
                        maxLength={60}
                        placeholder="e.g. Lipa Weekend Getaway"
                        placeholderTextColor="#A7A0C3"
                        style={[styles.tripNameInput, !!nameError && styles.tripNameInputError]}
                      />
                      {!!nameError && <Text accessibilityRole="alert" style={styles.error}>{nameError}</Text>}
                      <Pressable
                        accessibilityRole="button"
                        disabled={!!busy}
                        style={[styles.approveBtn, !!busy && styles.dim]}
                        onPress={approveTrip}
                      >
                        <Text style={styles.approveBtnText}>
                          {busy === 'trip'
                            ? 'Approving trip…'
                            : signedIn
                              ? 'Approve & Start This Trip'
                              : 'Log in to Approve This Trip'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.approvedBox}>
                      <Text style={styles.approvedTitle}>
                        “{approvedTrip.name || tripName.trim()}” approved!
                      </Text>
                      <Text style={styles.approvedSub}>
                        Your trip is now active in Current Trip on Home, or you can cancel it anytime.
                      </Text>
                      <View style={styles.approvedActions}>
                        <Pressable
                          accessibilityRole="button"
                          style={styles.viewHomeBtn}
                          onPress={() => router.navigate('/(tabs)/home')}
                        >
                          <Text style={styles.viewHomeText}>Go to Home</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={!!busy}
                          style={styles.cancelTripBtn}
                          onPress={() => {
                            setCancelError('');
                            setConfirmCancel(true);
                          }}
                        >
                          <Text style={styles.cancelTripText}>Cancel Trip</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                  <Pressable accessibilityRole="button" onPress={startOver} style={{ alignSelf: 'center', padding: 8 }}>
                    <Text style={styles.link}>Start over</Text>
                  </Pressable>
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <PlaceDetails place={open} onClose={() => setOpen(null)} />
      <DateRangeCalendar
        visible={datePickerVisible}
        startDate={startDate}
        endDate={endDate}
        onSelectDate={selectTripDate}
        onClose={() => setDatePickerVisible(false)}
      />

      {/* CANCEL CONFIRMATION MODAL */}
      <Modal visible={confirmCancel} transparent animationType="fade" onRequestClose={() => !busy && setConfirmCancel(false)}>
        <View style={styles.calendarBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} disabled={!!busy} onPress={() => setConfirmCancel(false)} />
          <View style={styles.confirmModal}>
            <Text style={styles.sheetTitle}>Cancel this trip?</Text>
            <Text style={styles.confirmBody}>
              This will remove your current active trip from Home. You can plan a new one anytime.
            </Text>
            {!!cancelError && <Text accessibilityRole="alert" style={styles.error}>{cancelError}</Text>}
            <View style={styles.confirmActions}>
              <Pressable disabled={!!busy} style={styles.keepBtn} onPress={() => setConfirmCancel(false)}>
                <Text style={styles.keepBtnText}>Keep Trip</Text>
              </Pressable>
              <Pressable disabled={!!busy} style={styles.confirmCancelBtn} onPress={handleCancelTrip}>
                <Text style={styles.confirmCancelText}>{busy === 'cancel' ? 'Cancelling…' : 'Yes, Cancel'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  content: { paddingHorizontal: 24, width: '100%', maxWidth: 640, alignSelf: 'center', gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 40, height: 29 },
  brand: { fontSize: 26, fontWeight: '800', color: color.ink },
  accent: { color: '#A83DEB' },
  link: { color: color.primary, fontWeight: '700' },
  white: { color: '#FFF' },
  dim: { opacity: 0.55 },
  pressed: { opacity: 0.75 },
  error: { color: color.error, lineHeight: 20 },
  note: { fontSize: 13, color: color.muted },

  hero: { minHeight: 176, borderRadius: 30, overflow: 'hidden', paddingTop: 22, paddingHorizontal: 24, paddingBottom: 22, marginTop: 6, elevation: 6, shadowColor: color.primary, shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  heroImage: { borderRadius: 30 },
  heroTitle: { fontSize: 32, fontWeight: '800', color: '#FFF', letterSpacing: -0.5 },
  heroBody: { marginTop: 10, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.92)' },
  heroPill: { alignSelf: 'flex-start', marginTop: 16, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.22)' },
  heroPillText: { color: '#FFF', fontSize: 12.5, fontWeight: '700' },

  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 12 },
  heading: { fontSize: 18, fontWeight: '800', color: color.ink },

  budgetInput: { minHeight: 92, paddingLeft: 52, paddingRight: 16, borderRadius: 26, borderWidth: 1.5, borderColor: color.border, backgroundColor: color.field, color: color.ink, fontSize: 46, fontWeight: '800' },
  peso: { position: 'absolute', left: 24, top: 0, bottom: 0, textAlignVertical: 'center', color: color.primary, fontSize: 30, fontWeight: '800' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { paddingVertical: 9, paddingHorizontal: 16, minHeight: 38, justifyContent: 'center', borderRadius: 20, backgroundColor: '#FFF', borderWidth: 1.5, borderColor: color.border },
  chipText: { color: color.ink, fontWeight: '800', fontSize: 14 },

  groupRow: { flexDirection: 'row', gap: 10 },
  groupTile: { flex: 1, height: 88, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: color.field, borderWidth: 1.5, borderColor: color.border },
  groupOn: { backgroundColor: color.primary, borderColor: color.primary },
  groupIcon: { width: 30, height: 30 },
  groupText: { color: color.ink, fontSize: 13, fontWeight: '800' },

  ctaWrap: { marginTop: 10, borderRadius: 30, elevation: 6, shadowColor: color.primary, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  cta: { height: 60, borderRadius: 30, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  ctaImage: { borderRadius: 30 },
  ctaIcon: { width: 22, height: 22 },
  ctaText: { color: '#FFF', fontSize: 18, fontWeight: '800' },

  resultsTitle: { marginTop: 10, fontSize: 28, fontWeight: '800', color: color.ink, letterSpacing: -0.5 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: color.soft },
  summaryText: { color: color.primary, fontSize: 13, fontWeight: '800' },
  edit: { color: color.primary, fontSize: 14, fontWeight: '800' },
  skeleton: { height: 108, borderRadius: 26, backgroundColor: color.soft },

  planSummaryCard: { padding: 18, borderRadius: 24, backgroundColor: color.field, borderWidth: 1.5, borderColor: color.border, gap: 10 },
  planSummaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planSummaryLabel: { fontSize: 11, fontWeight: '800', color: color.muted, letterSpacing: 0.5 },
  planSummaryValue: { fontSize: 20, fontWeight: '800', color: color.ink, marginTop: 2 },
  planSummarySub: { fontSize: 12.5, color: color.muted, fontWeight: '600' },

  dayTabRow: { gap: 10, paddingVertical: 2 },
  dayTab: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: color.field, borderWidth: 1.5, borderColor: color.border, alignItems: 'center' },
  dayTabActive: { backgroundColor: color.primary, borderColor: color.primary },
  dayTabTitle: { fontSize: 14, fontWeight: '800', color: color.ink },
  dayTabSub: { fontSize: 11.5, fontWeight: '600', color: color.muted, marginTop: 2 },

  dayHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 4 },
  budgetPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  budgetPillOk: { backgroundColor: color.greenSoft },
  budgetPillWarn: { backgroundColor: color.warnSoft },
  budgetPillText: { fontSize: 12.5, fontWeight: '800' },

  pickCard: { borderRadius: 30, backgroundColor: '#FFF', elevation: 6, shadowColor: color.primary, shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 8 } },
  pickImage: { height: 186, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden', padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bestBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: '#FFF' },
  bestStar: { color: '#FFB13D', fontSize: 13 },
  bestText: { color: color.ink, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  pickPct: { paddingHorizontal: 12, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF' },
  pickBody: { padding: 18, gap: 4 },
  pickName: { fontSize: 20, fontWeight: '800', color: color.ink },

  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 26, borderWidth: 1, borderColor: color.border, backgroundColor: '#FFF' },
  thumb: { width: 80, height: 80, borderRadius: 20 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stopLabel: { fontSize: 11, fontWeight: '800', color: color.primary, letterSpacing: 0.5 },
  cardName: { fontSize: 16.5, fontWeight: '800', color: color.ink, marginTop: 2 },
  address: { fontSize: 13, color: color.muted, marginTop: 2 },
  match: { paddingHorizontal: 10, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: color.greenSoft },
  matchText: { color: color.green, fontSize: 13, fontWeight: '800' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: color.soft },
  pillText: { color: color.primary, fontSize: 12, fontWeight: '800' },
  meta: { color: color.ink, fontSize: 13, fontWeight: '800' },

  save: { marginTop: 4, minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: color.soft },
  saveText: { color: color.primary, fontSize: 15, fontWeight: '800' },

  approveCard: { marginTop: 6, gap: 10 },
  tripNameInput: {
    minHeight: 52, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1.5,
    borderColor: color.border, backgroundColor: color.field, color: color.ink, fontSize: 15.5, fontWeight: '700',
  },
  tripNameInputError: { borderColor: color.error },

  approveBtn: { marginTop: 2, minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: color.primary },
  approveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  approvedBox: { marginTop: 6, padding: 18, borderRadius: 24, backgroundColor: color.greenSoft, gap: 8 },
  approvedTitle: { color: color.green, fontSize: 16, fontWeight: '800' },
  approvedSub: { color: color.ink, fontSize: 13.5, lineHeight: 19 },
  approvedActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  viewHomeBtn: { flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' },
  viewHomeText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  cancelTripBtn: { flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#FFF', borderWidth: 1.5, borderColor: color.error, alignItems: 'center', justifyContent: 'center' },
  cancelTripText: { color: color.error, fontSize: 14, fontWeight: '800' },

  confirmModal: { width: '100%', maxWidth: 360, borderRadius: 26, backgroundColor: '#FFF', padding: 22, gap: 12 },
  confirmBody: { color: color.muted, fontSize: 14, lineHeight: 20 },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  keepBtn: { flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: color.soft, alignItems: 'center', justifyContent: 'center' },
  keepBtnText: { color: color.primary, fontSize: 14, fontWeight: '800' },
  confirmCancelBtn: { flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: color.error, alignItems: 'center', justifyContent: 'center' },
  confirmCancelText: { color: '#FFF', fontSize: 14, fontWeight: '800' },

  backdrop: { flex: 1, backgroundColor: 'rgba(23,19,61,0.45)' },
  sheet: { maxHeight: '86%', paddingHorizontal: 24, paddingTop: 10, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#FFF' },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 14, backgroundColor: color.border },
  sheetImage: { width: '100%', height: 150, borderRadius: 24, marginBottom: 16 },
  sheetTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  sheetTitle: { fontSize: 24, fontWeight: '800', color: color.ink },
  sheetBody: { marginTop: 16, fontSize: 15, lineHeight: 22, color: color.ink },
  reasons: { marginTop: 18, gap: 8 },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.primary },
  reasonLine: { flex: 1, fontSize: 14, color: color.ink },

  // FIXED DESTINATION
  destinationField: {
    minHeight: 70, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 22, borderWidth: 1.5,
    borderColor: color.border, backgroundColor: color.field, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  destinationIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: color.soft, alignItems: 'center', justifyContent: 'center' },
  destinationPin: { color: color.primary, fontSize: 25, fontWeight: '800' },
  destinationName: { color: color.ink, fontSize: 15, fontWeight: '800' },
  destinationSub: { color: color.muted, fontSize: 12, marginTop: 3 },
  fixedTag: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, backgroundColor: color.soft },
  fixedTagText: { color: color.primary, fontSize: 10, fontWeight: '800' },

  // DATE FIELD
  dateField: {
    minHeight: 70, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 22, borderWidth: 1.5,
    borderColor: color.border, backgroundColor: color.field, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  dateValue: { color: color.ink, fontSize: 15, fontWeight: '800' },
  datePlaceholder: { color: '#A7A0C3' },
  dateCaption: { color: color.muted, fontSize: 12, marginTop: 4 },
  dateCalendarIcon: { color: color.primary, fontSize: 25 },

  // CALENDAR MODAL
  calendarBackdrop: { flex: 1, backgroundColor: 'rgba(23,19,61,0.38)', justifyContent: 'center', alignItems: 'center', padding: 18 },
  calendarModal: {
    width: '100%', maxWidth: 390, borderRadius: 30, backgroundColor: '#FFF', padding: 20,
    elevation: 12, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 20, shadowOffset: { width: 0, height: 10 },
  },
  calendarTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  calendarLabel: { color: color.ink, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  calendarClose: { color: color.muted, fontSize: 19, paddingHorizontal: 4 },
  selectedDateBox: { minHeight: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: color.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectedDateText: { color: color.ink, fontSize: 13, fontWeight: '700' },
  calendarIcon: { color: color.muted, fontSize: 19 },
  calendarMonthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 14 },
  calendarMonth: { color: color.ink, fontSize: 18, fontWeight: '800' },
  monthControls: { flexDirection: 'row', gap: 8 },
  monthArrow: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: color.border, alignItems: 'center', justifyContent: 'center' },
  monthArrowText: { color: color.ink, fontSize: 24, lineHeight: 27 },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCell: { width: '14.2857%', height: 43, alignItems: 'center', justifyContent: 'center' },
  weekdayText: { color: '#A7A0B5', fontSize: 11, fontWeight: '600' },
  calendarRangeCell: { backgroundColor: '#FCE5F0' },
  calendarDay: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  calendarEndpoint: { backgroundColor: '#F05A9D' },
  calendarDayText: { color: color.ink, fontSize: 14, fontWeight: '600' },
  calendarEndpointText: { color: '#FFF', fontWeight: '800' },
  calendarDisabled: { opacity: 0.35 },
  calendarDisabledText: { color: '#AAA' },
  calendarHint: { color: color.muted, fontSize: 12, textAlign: 'center', marginTop: 12 },
  calendarDone: { height: 46, borderRadius: 23, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  calendarDoneText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
});
