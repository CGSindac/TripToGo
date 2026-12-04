import { useEffect, useRef, useState } from 'react';
import { Animated, Image, ImageBackground, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfileButton from '../../components/ProfileButton';
import { useAccount } from '../../data/auth';
import { createTrip, createTripTag, getTripTags } from '../../data/trips';

const color = {
  primary: '#593BFA', ink: '#17133D', muted: '#6B6788', field: '#F8F6FF', border: '#E4DDF8',
  soft: '#F1EDFF', error: '#A52749', green: '#1C8A4B', greenSoft: '#E8F8EE',
};
const VIBE_COLORS = ['#593BFA', '#FF5C6A', '#A83DEB', '#2B8CFA', '#E83FD0', '#1FA971'];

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
// the screen working with fake places. Set it to false once the backend is up.
// ---------------------------------------------------------------------------
const API_URL = 'http://10.0.2.2:8080';
const USE_SAMPLE_DATA = true;

const BUDGET_PRESETS = [200, 500, 1000, 2000];
const TIMES = ['Morning', 'Afternoon', 'Evening', 'Night'];
const GROUPS = ['Solo', 'Couple', 'Friends', 'Family'];
const MAX_TAGS = 10;

const SAMPLE_PLACES = [
  { id: 1, name: 'Kapetirya sa Lipa', address: 'Brgy. Sabang, Lipa City', category: 'Café', costPhp: 180, rating: 4.7,
    tags: ['Cafés', 'Chill', 'Local spots'], bestTime: ['Morning', 'Afternoon'],
    description: 'A cozy neighborhood cafe known for its native coffee and quiet corners. Good for slow mornings and catching up.' },
  { id: 2, name: 'Lipa Cathedral Plaza', address: 'Poblacion, Lipa City', category: 'Attraction', costPhp: 0, rating: 4.5,
    tags: ['Attractions', 'Heritage', 'Chill'], bestTime: ['Morning', 'Evening'],
    description: 'The heart of the city. Walk around the cathedral, grab street snacks and enjoy the evening crowd.' },
  { id: 3, name: 'Tapsilogan ni Nena', address: 'Brgy. Marawoy, Lipa City', category: 'Restaurant', costPhp: 120, rating: 4.6,
    tags: ['Restaurants', 'Local spots', 'Foodie'], bestTime: ['Morning', 'Afternoon'],
    description: 'A local favorite serving silog meals and kapeng barako at honest prices.' },
  { id: 4, name: 'Mt. Malarayat View Deck', address: 'Brgy. Tipacan, Lipa City', category: 'Attraction', costPhp: 250, rating: 4.8,
    tags: ['Attractions', 'Nature', 'Adventure'], bestTime: ['Morning', 'Evening'],
    description: 'A short ride up for wide views of the mountain range, cool air and golden-hour photos.' },
  { id: 5, name: 'Lipa Night Market', address: 'Brgy. Bulacnin, Lipa City', category: 'Shops', costPhp: 400, rating: 4.2,
    tags: ['Shops', 'Foodie', 'Nightlife'], bestTime: ['Evening', 'Night'],
    description: 'Browse shops, then end the day with food stalls and live music.' },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

function buildReasons(place, prefs) {
  const reasons = [];
  const hit = place.tags.filter((tag) => prefs.tagNames.some((name) => sameName(name, tag)));
  if (hit.length) reasons.push(`Matches your vibe: ${hit.join(', ')}`);
  if (prefs.budget != null) {
    reasons.push(place.costPhp <= prefs.budget
      ? `Fits your budget (about ₱${place.costPhp} per person)`
      : `A bit over budget (about ₱${place.costPhp} per person)`);
  }
  if (prefs.time && place.bestTime.includes(prefs.time)) reasons.push(`Great for the ${prefs.time.toLowerCase()}`);
  return reasons;
}

async function fetchRecommendations(prefs, signal) {
  if (USE_SAMPLE_DATA) {
    await wait(900);
    if (signal && signal.aborted) throw new Error('aborted');
    const scored = SAMPLE_PLACES.map((place) => {
      const overlap = place.tags.filter((tag) => prefs.tagNames.some((n) => sameName(n, tag))).length;
      let score = 60 + overlap * 12;
      if (prefs.budget != null) score += place.costPhp <= prefs.budget ? 10 : -15;
      if (prefs.time && place.bestTime.includes(prefs.time)) score += 8;
      return { ...place, match: Math.max(40, Math.min(99, score)), reasons: buildReasons(place, prefs) };
    });
    return scored.sort((a, b) => b.match - a.match).slice(0, 4);
  }

  // TODO: add the auth token header here if the endpoint needs it.
  // Request body: { budgetPhp, tagCodes, timeOfDay, group, date }
  // Response: [{ id, name, address, category, costPhp, rating, tags, description, match, reasons }]
  const response = await fetch(`${API_URL}/api/recommendations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      budgetPhp: prefs.budget ?? undefined,
      tagCodes: prefs.tagCodes,
      timeOfDay: prefs.time || undefined,
      group: prefs.group || undefined,
      date: prefs.date || undefined,
    }),
    signal,
  });
  if (!response.ok) throw new Error('Could not get recommendations. Please try again.');
  return response.json();
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const money = (value) => (value ? `≈ ₱${value}` : 'Free');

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

function PickCard({ place, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${place.name}, best match, ${place.match} percent`}
      style={({ pressed }) => [styles.pickCard, pressed && styles.pressed]} onPress={onPress}>
      <ImageBackground source={IMG.pick} resizeMode="stretch" style={styles.pickImage}>
        <View style={styles.bestBadge}>
          <Text style={styles.bestStar}>★</Text>
          <Text style={styles.bestText}>BEST MATCH</Text>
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

function ResultCard({ place, index, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${place.name}, ${place.match} percent match`}
      android_ripple={{ color: 'rgba(89,59,250,0.1)' }}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={onPress}>
      <Image source={IMG.thumbs[index % IMG.thumbs.length]} style={styles.thumb} />
      <View style={{ flex: 1 }}>
        <View style={styles.cardTop}>
          <Text style={styles.cardName} numberOfLines={1}>{place.name}</Text>
          <MatchBadge value={place.match} />
        </View>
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
              <Text style={styles.meta}>{place.costPhp ? `≈ ₱${place.costPhp} per person` : 'Free'}</Text>
            </View>
            {!!place.description && <Text style={styles.sheetBody}>{place.description}</Text>}
            {!!place.reasons?.length && (
              <View style={styles.reasons}>
                <Text style={styles.heading}>Why it matches</Text>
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
            {/* TODO: add an "Open place page" button here that routes to the place details screen. */}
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
  const [time, setTime] = useState('');
  const [group, setGroup] = useState('');
  const [date, setDate] = useState('');
  const [tags, setTags] = useState([]);
  const [selected, setSelected] = useState([]);
  const [newTag, setNewTag] = useState('');
  const [tagLoad, setTagLoad] = useState('loading');
  const [tagAttempt, setTagAttempt] = useState(0);
  const [tagError, setTagError] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [results, setResults] = useState([]);
  const [used, setUsed] = useState(null);
  const [open, setOpen] = useState(null);
  const [saved, setSaved] = useState(false);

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

  useEffect(() => () => abortRef.current && abortRef.current.abort(), []);

  const signIn = () => router.push({ pathname: '/login', params: { returnTo: 'explore' } });
  const toTop = () => scroller.current && scroller.current.scrollTo({ y: 0, animated: true });

  const toggleTag = (code) => setSelected((list) => list.includes(code) ? list.filter((v) => v !== code) : [...list, code]);

  const addTag = async () => {
    if (busy || !newTag.trim()) return;
    setTagError('');
    setBusy('tag');
    try {
      const tag = await createTripTag(newTag.trim());
      setTags((list) => list.some(({ code }) => code === tag.code) ? list : [...list, tag]);
      setSelected((list) => list.includes(tag.code) || list.length >= MAX_TAGS ? list : [...list, tag.code]);
      setNewTag('');
    } catch (failure) {
      setTagError(failure.message);
    } finally {
      setBusy('');
    }
  };

  const readPrefs = () => {
    const budgetText = budget.trim();
    const dateText = date.trim();
    if (budgetText && !/^\d{1,8}(\.\d{1,2})?$/.test(budgetText)) {
      setError('Enter a budget in pesos, with up to two decimal places.');
      return null;
    }
    if (dateText && !validDate(dateText)) {
      setError('Enter the date as YYYY-MM-DD, or leave it blank.');
      return null;
    }
    if (!budgetText && selected.length === 0 && !time && !group) {
      setError('Tell us a little first: a budget, a vibe or a time.');
      return null;
    }
    setError('');
    return {
      budget: budgetText ? Number(budgetText) : null,
      tagCodes: selected,
      tagNames: tags.filter(({ code }) => selected.includes(code)).map(({ name }) => name),
      time, group, date: dateText,
    };
  };

  const generate = async () => {
    if (status === 'loading') return;
    const prefs = readPrefs();
    if (!prefs) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setUsed(prefs);
    setSaved(false);
    setStatus('loading');
    toTop();
    try {
      const list = await fetchRecommendations(prefs, controller.signal);
      if (controller.signal.aborted) return;
      setResults(list);
      setStatus('done');
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure.message);
      setStatus('error');
    }
  };

  const saveTrip = async () => {
    if (busy) return;
    if (!signedIn) { signIn(); return; }
    if (!used) return;
    setBusy('trip');
    try {
      await createTrip({
        startDate: used.date || undefined,
        budgetPhp: used.budget ?? undefined,
        tagCodes: used.tagCodes,
      });
      setSaved(true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy('');
    }
  };

  const edit = () => { // back to the form, keeping every answer
    if (abortRef.current) abortRef.current.abort();
    setError('');
    setStatus('idle');
    toTop();
  };

  const startOver = () => {
    setBudget(''); setTime(''); setGroup(''); setDate(''); setSelected([]);
    setResults([]); setUsed(null); setSaved(false);
    setTagError(''); setNewTag('');
    edit();
  };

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
    used.budget != null ? `₱${used.budget.toLocaleString()}` : null,
    ...used.tagNames, used.time, used.group,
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
                <Text style={styles.heroBody}>Share your budget and vibe.{'\n'}We will find the right spots.</Text>
                <View style={styles.heroPill}><Text style={styles.heroPillText}>Lipa City, Batangas</Text></View>
              </ImageBackground>

              <Heading title="Your budget" note="per person" />
              <View>
                <TextInput accessibilityLabel="Budget per person in pesos" value={budget}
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

              <Heading title="What is the vibe?" note={selected.length ? `${selected.length} picked` : `up to ${MAX_TAGS}`}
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
                  return <Chip key={code} label={label} active={active} tint={VIBE_COLORS[index % VIBE_COLORS.length]}
                    disabled={!!busy || (!active && selected.length >= MAX_TAGS)} onPress={() => toggleTag(code)} />;
                })}
              </View>
              {signedIn && tagLoad === 'ready' && (
                <View style={styles.addRow}>
                  <TextInput accessibilityLabel="New vibe" value={newTag}
                    onChangeText={(value) => { setNewTag(value); if (tagError) setTagError(''); }} maxLength={25}
                    onSubmitEditing={addTag} placeholder="Add your own, e.g. Heritage" placeholderTextColor={color.muted}
                    style={[styles.input, { flex: 1 }]} />
                  <Pressable accessibilityRole="button" disabled={!!busy || !newTag.trim()}
                    style={[styles.addButton, (busy || !newTag.trim()) && styles.dim]} onPress={addTag}>
                    <Text style={styles.addText}>{busy === 'tag' ? 'Adding…' : 'Add'}</Text>
                  </Pressable>
                </View>
              )}
              {!!tagError && <Text accessibilityRole="alert" style={styles.error}>{tagError}</Text>}

              <Heading title="When" note="optional" />
              <View style={styles.segment}>
                {TIMES.map((label) => {
                  const on = time === label;
                  return (
                    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }}
                      style={[styles.segItem, on && styles.segOn]} onPress={() => setTime(on ? '' : label)}>
                      <Text style={[styles.segText, on && styles.segTextOn]} numberOfLines={1}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput accessibilityLabel="Date" value={date} onChangeText={setDate} maxLength={10}
                placeholder="Date (YYYY-MM-DD), optional" placeholderTextColor={color.muted} style={styles.input} />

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
                  <Text style={styles.ctaText}>Find places for me</Text>
                </ImageBackground>
              </Pressable>
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={styles.resultsTitle}>
                {status === 'loading' ? 'Finding your matches…' : status === 'error' ? 'Something went wrong' : results.length ? `${results.length} places for you` : 'No matches yet'}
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

              {status === 'done' && results.length === 0 && (
                <Text style={styles.note}>Try a higher budget or fewer vibes, then search again.</Text>
              )}

              {status === 'done' && results.length > 0 && (
                <>
                  <PickCard place={results[0]} onPress={() => setOpen(results[0])} />
                  {results.slice(1).map((place, index) => (
                    <ResultCard key={place.id} place={place} index={index} onPress={() => setOpen(place)} />
                  ))}
                  <Pressable accessibilityRole="button" disabled={!!busy || saved}
                    style={[styles.save, (busy || saved) && styles.dim]} onPress={saveTrip}>
                    <Text style={styles.saveText}>
                      {saved ? 'Saved to your trips' : busy === 'trip' ? 'Saving…' : signedIn ? 'Save these preferences as a trip' : 'Log in to save this trip'}
                    </Text>
                  </Pressable>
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
  input: { minHeight: 48, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1.5, borderColor: color.border, backgroundColor: color.field, color: color.ink, fontSize: 15 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { paddingVertical: 9, paddingHorizontal: 16, minHeight: 38, justifyContent: 'center', borderRadius: 20, backgroundColor: '#FFF', borderWidth: 1.5, borderColor: color.border },
  chipText: { color: color.ink, fontWeight: '800', fontSize: 14 },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  addButton: { minHeight: 48, paddingHorizontal: 18, borderRadius: 18, justifyContent: 'center', backgroundColor: color.soft },
  addText: { color: color.primary, fontWeight: '800' },

  segment: { flexDirection: 'row', padding: 4, borderRadius: 26, backgroundColor: color.soft },
  segItem: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#FFF', elevation: 2, shadowColor: color.ink, shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  segText: { color: color.muted, fontSize: 13, fontWeight: '600' },
  segTextOn: { color: color.primary, fontWeight: '800' },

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
  cardName: { flex: 1, fontSize: 16.5, fontWeight: '800', color: color.ink },
  address: { fontSize: 13, color: color.muted, marginTop: 2 },
  match: { paddingHorizontal: 10, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: color.greenSoft },
  matchText: { color: color.green, fontSize: 13, fontWeight: '800' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: color.soft },
  pillText: { color: color.primary, fontSize: 12, fontWeight: '800' },
  meta: { color: color.ink, fontSize: 13, fontWeight: '800' },

  save: { marginTop: 4, minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: color.soft },
  saveText: { color: color.primary, fontSize: 15, fontWeight: '800' },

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
});