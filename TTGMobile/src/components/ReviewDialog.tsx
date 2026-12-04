import { useEffect, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import {
  ActivityIndicator, Image, ImageBackground, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, formatAddress } from '../data/api';
import { placeCategories } from '../data/places';
import type { MapPoint } from '../data/places';
import { getReviewTags, submitReview } from '../data/reviews';
import type { Review, ReviewPlace, ReviewTag } from '../data/reviews';
import PlacePinPicker from './PlacePinPicker';

const placeBackground = require('../../assets/images/review-place-bg.png');
const pinWhite = require('../../assets/images/icon-pin-white.png');

export type ReviewDialogState =
  | { mode: 'compose'; place?: ReviewPlace; query?: string }
  | { mode: 'correct'; review: Review }
  | { mode: 'view'; review: Review };

const reviewStatuses = {
  VERIFIED: { label: 'Published', color: '#176748', background: '#E8F6EE' },
  PENDING: { label: 'Awaiting review approval', color: '#80500C', background: '#FFF2D9' },
  PENDING_LOCATION: { label: 'Awaiting location approval', color: '#80500C', background: '#FFF2D9' },
  REJECTED: { label: 'Rejected', color: '#A03454', background: '#FCEBF0' },
};

export function ReviewButton({ label, onPress, disabled, large }: { label: string; onPress: () => void; disabled?: boolean; large?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, large && styles.buttonLarge, pressed && styles.pressed, disabled && styles.disabled]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function ReviewCard({ review, onPress }: { review: Review; onPress: () => void }) {
  return (
    <View style={styles.card}>
      <ReviewSummary review={review} />
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <Text style={styles.link}>{review.status === 'REJECTED' && review.locationId == null
          ? 'Correct Submission' : 'View Review'}</Text>
      </Pressable>
    </View>
  );
}

function ReviewSummary({ review }: { review: Review }) {
  const status = reviewStatuses[review.status];
  return (
    <>
      <Text accessibilityRole="header" style={styles.placeName}>{review.locationName ?? 'Location unavailable'}</Text>
      {review.tagNames.length > 0 && <Text style={styles.body}>Tags: {review.tagNames.join(', ')}</Text>}
      <Text style={styles.body}>Enjoyment: {review.enjoymentRating}/10 · Budget: {review.budgetRating}/10</Text>
      <Text style={[styles.status, { color: status.color, backgroundColor: status.background }]}>{status.label}</Text>
    </>
  );
}

function ReviewForm({ dialog, saving, onSaving, onSubmitted, onSignIn }: {
  dialog: Exclude<ReviewDialogState, { mode: 'view' }>;
  saving: boolean;
  onSaving: (saving: boolean) => void;
  onSubmitted: (review: Review) => void;
  onSignIn: () => void;
}) {
  const review = dialog.mode === 'correct' ? dialog.review : undefined;
  const place = dialog.mode === 'compose' ? dialog.place : undefined;
  const proposal = review?.proposedLocation;
  const [name, setName] = useState(proposal?.name ?? (dialog.mode === 'compose' ? dialog.query : '') ?? '');
  const [barangay, setBarangay] = useState(proposal?.address.barangay ?? '');
  const [description, setDescription] = useState(proposal?.description ?? '');
  const [price, setPrice] = useState(proposal?.estimatedCostPhp?.toString() ?? '');
  const [category, setCategory] = useState(() => placeCategories.find((item) => review?.tagCodes.includes(item.code))?.code ?? '');
  const [point, setPoint] = useState<MapPoint | undefined>(() =>
    typeof proposal?.latitude === 'number' && typeof proposal.longitude === 'number'
      ? { latitude: proposal.latitude, longitude: proposal.longitude } : undefined);
  const [pickingPin, setPickingPin] = useState(false);
  const [tagOptions, setTagOptions] = useState<ReviewTag[]>([]);
  const [tagStatus, setTagStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [tagAttempt, setTagAttempt] = useState(0);
  const [tagCodes, setTagCodes] = useState(review?.tagCodes ?? []);
  const [enjoyment, setEnjoyment] = useState(review?.enjoymentRating.toString() ?? '');
  const [budget, setBudget] = useState(review?.budgetRating.toString() ?? '');
  const [text, setText] = useState(review?.writtenReview ?? '');
  const [error, setError] = useState('');
  const [signInRequired, setSignInRequired] = useState(false);
  const submitting = useRef(false);
  const availableCategories = placeCategories.filter((item) => tagOptions.some((tag) => tag.code === item.code));

  useEffect(() => {
    const controller = new AbortController();
    getReviewTags(controller.signal).then((options) => {
      if (!controller.signal.aborted) {
        setTagOptions(options);
        setTagStatus('ready');
      }
    }).catch(() => {
      if (!controller.signal.aborted) setTagStatus('error');
    });
    return () => controller.abort();
  }, [tagAttempt]);

  const submit = async () => {
    if (submitting.current) return;
    const rating = /^(?:[1-9]|10)$/;
    const address = { barangay: barangay.trim(), city: 'Lipa City', province: 'Batangas', country: 'Philippines' };
    if (!place && tagStatus !== 'ready') {
      return setError('Load the place categories before submitting.');
    }
    if (!place && availableCategories.length === 0) {
      return setError('No place categories are configured on the server.');
    }
    if (!place && (!name.trim() || !address.barangay || !point || !category)) {
      return setError('Enter a place name and barangay, choose a category, and select a map pin.');
    }
    if (!place && !availableCategories.some((item) => item.code === category)) {
      return setError('That category is no longer available. Choose another category.');
    }
    if (!place && price.trim() && !/^\d{1,8}(?:\.\d{1,2})?$/.test(price.trim())) {
      return setError('Enter a nonnegative price in pesos with up to two decimal places.');
    }
    if (!rating.test(enjoyment.trim()) || !rating.test(budget.trim())) {
      return setError('Choose a rating from 1 to 10 for both Enjoyment and Budget.');
    }
    if (!text.trim()) return setError('Write a comment about your visit.');

    submitting.current = true;
    onSaving(true);
    setError('');
    try {
      const saved = await submitReview({
        ...(place ? { locationId: place.id } : { newLocation: {
          name: name.trim(), address, ...point, description: description.trim(),
          estimatedCostPhp: price.trim() ? Number(price) : undefined,
        } }),
        tagCodes: place ? tagCodes : [category, ...tagCodes.filter((code) => !placeCategories.some((item) => item.code === code))],
        enjoymentRating: Number(enjoyment), budgetRating: Number(budget), writtenReview: text.trim(),
      });
      onSubmitted(saved);
    } catch (error) {
      setError(error instanceof ApiError ? error.message : 'Could not submit your review. Please try again.');
      setSignInRequired(error instanceof ApiError && error.status === 401);
    } finally {
      submitting.current = false;
      onSaving(false);
    }
  };

  return (
    <View style={[styles.form, styles.formRoomy]}>
      {place ? (
        <ImageBackground source={placeBackground} resizeMode="stretch" style={styles.placeCard} imageStyle={styles.placeCardImage}>
          <View style={styles.placeLabelRow}>
            <Image source={pinWhite} style={styles.pinIcon} />
            <Text style={styles.placeLabel}>REVIEWING</Text>
          </View>
          <Text style={styles.placeNameOnCard} numberOfLines={2}>{place.name}</Text>
          <Text style={styles.placeAddress} numberOfLines={2}>{place.address}</Text>
        </ImageBackground>
      ) : (
        <>
          <ImageBackground source={placeBackground} resizeMode="stretch" style={styles.placeCard} imageStyle={styles.placeCardImage}>
            <View style={styles.placeLabelRow}>
              <Image source={pinWhite} style={styles.pinIcon} />
              <Text style={styles.placeLabel}>NEW PLACE</Text>
            </View>
            <Text style={styles.placeNameOnCard}>Suggest a place</Text>
            <Text style={styles.placeAddress}>In Lipa City, Batangas. An admin reviews it before it is published.</Text>
          </ImageBackground>

          <View style={styles.section}>
            <SectionTitle>The place</SectionTitle>
            <Field label="Place name" value={name} onChangeText={setName} maxLength={255} editable={!saving}
              placeholder="e.g. Kapetirya sa Lipa" />
            <Field label="Barangay" value={barangay} onChangeText={setBarangay} maxLength={255} editable={!saving}
              placeholder="e.g. Sabang" />
            <Field label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={2000}
              editable={!saving} counter placeholder="What kind of place is it?" />
          </View>

          <View style={styles.section}>
            <SectionTitle>Details</SectionTitle>
            <Field label="Cost per person (optional)" value={price} onChangeText={setPrice}
              keyboardType="decimal-pad" maxLength={11} editable={!saving} prefix="₱" placeholder="0" />
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Category</Text>
              {tagStatus === 'ready' && availableCategories.length === 0 && (
                <Text style={styles.body}>No place categories are configured on the server.</Text>
              )}
              <View style={styles.tags}>
                {availableCategories.map((item) => (
                  <Pressable key={item.code} accessibilityRole="button" accessibilityState={{ selected: category === item.code }}
                    disabled={saving} style={[styles.tag, category === item.code && styles.tagSelected]} onPress={() => setCategory(item.code)}>
                    <Text style={[styles.fieldLabel, category === item.code && styles.tagTextSelected]}>{item.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <SectionTitle>Location</SectionTitle>
            <Pressable accessibilityRole="button" disabled={saving}
              android_ripple={{ color: 'rgba(89,59,250,0.12)' }}
              style={({ pressed }) => [styles.pinCard, !!point && styles.pinCardSet, pressed && styles.pressed]}
              onPress={() => {
                Keyboard.dismiss();
                setPickingPin(true);
              }}>
              <View style={[styles.pinBadge, !!point && styles.pinBadgeSet]}>
                <Image source={pinWhite} style={[styles.pinBadgeIcon, !point && { tintColor: '#593BFA' }]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pinTitle}>{point ? 'Pin placed' : 'Drop a pin on the map'}</Text>
                <Text style={styles.pinHint}>
                  {point ? `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}` : 'Required so people can find it.'}
                </Text>
              </View>
              <Text style={styles.link}>{point ? 'Change' : 'Choose'}</Text>
            </Pressable>
            {pickingPin && <PlacePinPicker point={point} onClose={() => setPickingPin(false)} onChoose={(value) => {
              setPoint(value);
              setPickingPin(false);
            }} />}
          </View>
        </>
      )}
      {!place && <SectionTitle>Your review</SectionTitle>}
      <RatingScale label="Enjoyment" value={enjoyment} onChange={setEnjoyment} disabled={saving}
        colors={enjoymentColors} lowLabel="Not great" highLabel="Loved it" />
      <RatingScale label="Budget" value={budget} onChange={setBudget} disabled={saving} colors={budgetColors}
        lowLabel="Expensive" highLabel="Cheap" />
      <Field label="Comment" value={text} onChangeText={setText} maxLength={2000} multiline editable={!saving}
        counter big placeholder="What did you like? What should others know before they go?" />
      {tagStatus === 'loading' && <Text style={styles.body}>Loading tags…</Text>}
      {tagStatus === 'error' && (
        <Pressable accessibilityRole="button" style={styles.action} onPress={() => {
          setTagStatus('loading');
          setTagAttempt((attempt) => attempt + 1);
        }}>
          <Text style={styles.link}>Could not load tags. Try again.</Text>
        </Pressable>
      )}
      {tagOptions.some((tag) => !placeCategories.some((item) => item.code === tag.code)) && (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Tags (optional)</Text>
          <View style={styles.tags}>
            {tagOptions.filter((tag) => !placeCategories.some((item) => item.code === tag.code)).map((tag) => {
              const selected = tagCodes.includes(tag.code);
              return (
                <Pressable key={tag.code} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
                  disabled={saving} style={[styles.tag, selected && styles.tagSelected]}
                  onPress={() => setTagCodes((codes) => selected ? codes.filter((code) => code !== tag.code) : [...codes, tag.code])}>
                  <Text style={[styles.fieldLabel, selected && styles.tagTextSelected]}>{tag.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {signInRequired ? <ReviewButton label="Log In" onPress={onSignIn} large />
        : <ReviewButton label={saving ? 'Saving…' : review ? 'Resubmit Review' : 'Submit Review'} onPress={submit} disabled={saving} large />}
    </View>
  );
}

function mixColor(from: string, to: string, t: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const part = (i: number) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * t).toString(16).padStart(2, '0');
  return `#${part(0)}${part(1)}${part(2)}`;
}
const ramp = (from: string, to: string) => Array.from({ length: 10 }, (_, i) => mixColor(from, to, i / 9));
const enjoymentColors = ramp('#8B5BFF', '#E83FD0');
const budgetColors = ramp('#FF5C6A', '#FFB13D');

// Readable text on a colored circle: dark on light colors, white on dark ones
function textOn(color: string) {
  const channel = (i: number) => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
  const luminance = (0.299 * channel(0) + 0.587 * channel(1) + 0.114 * channel(2)) / 255;
  return luminance > 0.62 ? '#17133D' : '#FFFFFF';
}

// A row of 10 circles, 1 to 10. Every number has its own color; the chosen one fills in.
function RatingScale({ label, value, onChange, disabled, colors, lowLabel, highLabel }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  colors: string[];
  lowLabel?: string;
  highLabel?: string;
}) {
  return (
    <View style={styles.rating} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={styles.ratingLabel}>{label}</Text>
      <View style={styles.scaleRow}>
        {colors.map((color, i) => {
          const n = i + 1;
          const selected = value === String(n);
          return (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${label} ${n} out of 10`}
              accessibilityState={{ selected, disabled: !!disabled }} disabled={disabled} hitSlop={{ top: 8, bottom: 8 }}
              onPress={() => onChange(String(n))}
              style={({ pressed }) => [
                styles.dot,
                { backgroundColor: selected ? color : mixColor(color, '#FFFFFF', 0.82), borderColor: selected ? color : mixColor(color, '#FFFFFF', 0.55) },
                selected && styles.dotSelected,
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.dotText, { color: selected ? textOn(color) : '#17133D' }]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      {(!!lowLabel || !!highLabel) && (
        <View style={styles.scaleEnds}>
          <Text style={styles.scaleEnd}>{lowLabel}</Text>
          <Text style={styles.scaleEnd}>{highLabel}</Text>
        </View>
      )}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>;
}

function Field({ label, counter, big, prefix, ...props }: ComponentProps<typeof TextInput> & { label: string; counter?: boolean; big?: boolean; prefix?: string }) {
  const [focused, setFocused] = useState(false);
  const showCounter = !!counter && !!props.maxLength;
  return (
    <View style={styles.field}>
      <Text style={big ? styles.ratingLabel : styles.fieldLabel}>{label}</Text>
      <View>
        <TextInput {...props} accessibilityLabel={label} placeholderTextColor="#6B6788"
          onFocus={(event) => { setFocused(true); props.onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
          style={[styles.input, props.multiline && styles.multiline, showCounter && styles.inputWithCounter, !!prefix && styles.inputWithPrefix, focused && styles.inputFocused]} />
        {!!prefix && <Text pointerEvents="none" style={styles.prefix}>{prefix}</Text>}
        {showCounter && (
          <Text pointerEvents="none" style={styles.counterInside}>{(props.value ?? '').length}/{props.maxLength}</Text>
        )}
      </View>
    </View>
  );
}

export default function ReviewDialog({ dialog, onClose, onSubmitted, onSignIn, onViewPlace }: {
  dialog: ReviewDialogState;
  onClose: () => void;
  onSubmitted: (review: Review) => void;
  onSignIn: () => void;
  onViewPlace?: (id: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const title = dialog.mode === 'compose' ? 'Write a Review'
    : dialog.mode === 'correct' ? 'Correct Submission' : 'View Review';
  const address = dialog.mode === 'view' ? dialog.review.locationAddress ?? dialog.review.proposedLocation?.address : null;
  const locationId = dialog.mode === 'view' ? dialog.review.locationId : null;

  return (
    <Modal animationType="slide" onRequestClose={() => { if (!saving) onClose(); }}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}>
          <View style={styles.content}>
            <Pressable accessibilityRole="button" onPress={onClose} disabled={saving} style={styles.action}>
              <Text style={styles.backLink}>‹ Back</Text>
            </Pressable>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {dialog.mode === 'view' ? (
              <View style={styles.card}>
                <ReviewSummary review={dialog.review} />
                {address && <Text style={styles.body}>{formatAddress(address)}</Text>}
                {!!dialog.review.writtenReview && <Text style={styles.writtenReview}>{dialog.review.writtenReview}</Text>}
                {locationId != null && onViewPlace && (
                  <Pressable accessibilityRole="button" onPress={() => onViewPlace(locationId)} style={styles.action}>
                    <Text style={styles.link}>View Place</Text>
                  </Pressable>
                )}
              </View>
            ) : <ReviewForm dialog={dialog} saving={saving} onSaving={setSaving} onSubmitted={onSubmitted} onSignIn={onSignIn} />}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 24, gap: 12 },
  title: { color: '#17133D', fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.6 },
  backLink: { color: '#593BFA', fontSize: 16, fontWeight: '800' },
  card: { padding: 12, gap: 3, borderWidth: 1, borderColor: '#DDD5F5', borderRadius: 16, backgroundColor: '#FFF' },
  placeName: { color: '#17133D', fontSize: 18, fontWeight: '800' },
  body: { color: '#6B6788', fontSize: 14, lineHeight: 20 },
  status: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, marginVertical: 2 },
  writtenReview: { color: '#17133D', fontSize: 16, lineHeight: 24, marginTop: 6 },
  action: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  link: { color: '#593BFA', fontSize: 15, fontWeight: '800' },
  button: { backgroundColor: '#593BFA', paddingHorizontal: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  buttonLarge: { minHeight: 56, borderRadius: 28, elevation: 4, shadowColor: '#593BFA', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.5 },
  form: { gap: 14 },
  ratingRow: { flexDirection: 'row', gap: 12 },
  field: { flex: 1, minWidth: 0, gap: 5 },
  fieldLabel: { color: '#17133D', fontSize: 14, fontWeight: '700' },
  input: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, borderColor: '#DDD5F5', borderWidth: 1.5, borderRadius: 16, backgroundColor: '#F8F6FF', color: '#17133D', fontSize: 16 },
  inputFocused: { borderColor: '#593BFA', backgroundColor: '#FFF' },
  multiline: { minHeight: 130, textAlignVertical: 'top' },
  inputWithCounter: { minHeight: 104, borderRadius: 20, paddingTop: 14, paddingBottom: 30, fontSize: 15, lineHeight: 21 },
  counterInside: { position: 'absolute', right: 16, bottom: 9, color: '#6B6788', fontSize: 12 },
  placeCard: { borderRadius: 26, overflow: 'hidden', paddingTop: 20, paddingHorizontal: 22, paddingBottom: 22 },
  placeCardImage: { borderRadius: 26 },
  placeLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pinIcon: { width: 16, height: 16 },
  placeLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  placeNameOnCard: { marginTop: 8, maxWidth: '78%', color: '#FFF', fontSize: 24, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3 },
  placeAddress: { marginTop: 4, maxWidth: '78%', color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 20, fontWeight: '500' },
  formRoomy: { gap: 30 },
  section: { gap: 16 },
  sectionTitle: { color: '#593BFA', fontSize: 12, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  inputWithPrefix: { paddingLeft: 38 },
  prefix: { position: 'absolute', left: 16, top: 0, bottom: 0, textAlignVertical: 'center', color: '#593BFA', fontSize: 16, fontWeight: '800' },
  pinCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B9A9F5', backgroundColor: '#F8F6FF' },
  pinCardSet: { borderStyle: 'solid', borderColor: '#593BFA', backgroundColor: '#F1EDFF' },
  pinBadge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E6DFFF' },
  pinBadgeSet: { backgroundColor: '#593BFA' },
  pinBadgeIcon: { width: 22, height: 22 },
  pinTitle: { color: '#17133D', fontSize: 15, fontWeight: '800' },
  pinHint: { color: '#6B6788', fontSize: 13, marginTop: 2 },
  rating: { gap: 14 },
  ratingLabel: { color: '#17133D', fontSize: 18, fontWeight: '800' },
  scaleRow: { flexDirection: 'row', gap: 4 },
  dot: { flex: 1, aspectRatio: 1, borderRadius: 999, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dotSelected: { transform: [{ scale: 1.12 }], elevation: 3, shadowColor: '#17133D', shadowOpacity: 0.2, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  dotText: { fontSize: 14, fontWeight: '800', includeFontPadding: false },
  scaleEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  scaleEnd: { color: '#6B6788', fontSize: 13 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, backgroundColor: '#F1EDFF' },
  tagSelected: { backgroundColor: '#593BFA' },
  tagTextSelected: { color: '#FFF' },
  error: { color: '#A03454', fontSize: 14, lineHeight: 20, backgroundColor: '#FCEBF0', padding: 12, borderRadius: 14 },
});
