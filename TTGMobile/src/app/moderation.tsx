import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LocationMap from '../components/LocationMap';
import { formatAddress } from '../data/api';
import type { Page } from '../data/api';
import { useLipaBoundary } from '../data/lipa-map';
import { getPendingReviews, moderateReview } from '../data/reviews';
import type { Review } from '../data/reviews';

type Decision = Parameters<typeof moderateReview>[1];

export default function Moderation() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { boundary, failed: boundaryFailed, retry } = useLipaBoundary();
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Page<Review>>();
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState<number>();
  const [showPin, setShowPin] = useState<number>();

  useEffect(() => {
    const controller = new AbortController();
    getPendingReviews(page, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'Could not load submissions.');
    });
    return () => controller.abort();
  }, [attempt, page]);

  const loadPage = (number: number) => {
    setResult(undefined);
    setLoadError('');
    setShowPin(undefined);
    setPage(number);
    setAttempt((value) => value + 1);
  };

  const decide = async (review: Review, action: Decision) => {
    if (busy !== undefined) return;
    setBusy(review.reviewId);
    setFeedback('');
    try {
      await moderateReview(review.reviewId, action);
      setFeedback(action === 'location' ? 'Place approved.' : action === 'approval' ? 'Review published.' : 'Submission rejected.');
      loadPage(0);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Could not save the decision.');
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
      <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/admin')}>
        <Text style={styles.link}>Admin workspace</Text>
      </Pressable>
      <Text accessibilityRole="header" style={styles.heading}>Moderation queue</Text>
      {!!feedback && <Text accessibilityLiveRegion="polite" style={styles.body}>{feedback}</Text>}
      {loadError ? <Pressable accessibilityRole="button" onPress={() => loadPage(page)}>
        <Text style={styles.link}>{loadError} Try again</Text>
      </Pressable> : !result ? <ActivityIndicator accessibilityLabel="Loading submissions" color="#593BFA" /> : (
        <>
          {result.content.length === 0 && <Text style={styles.body}>No pending submissions.</Text>}
          {result.content.map((review) => {
            const proposal = review.proposedLocation;
            const address = proposal?.address ?? review.locationAddress;
            const point = typeof proposal?.latitude === 'number' && typeof proposal.longitude === 'number'
              ? { latitude: proposal.latitude, longitude: proposal.longitude } : undefined;
            const locationPending = review.status === 'PENDING_LOCATION';
            return (
              <View key={review.reviewId} style={styles.card}>
                <Text style={styles.body}>{locationPending ? 'Place proposal' : 'Review awaiting publication'}</Text>
                <Text style={styles.name}>{review.locationName ?? 'Proposed place'}</Text>
                {address && <Text style={styles.body}>{formatAddress(address)}</Text>}
                {proposal?.description && <Text style={styles.body}>{proposal.description}</Text>}
                {proposal?.estimatedCostPhp != null && <Text style={styles.body}>Estimated ₱{proposal.estimatedCostPhp} per person</Text>}
                {review.tagNames.length > 0 && <Text style={styles.body}>{review.tagNames.join(' · ')}</Text>}
                {point ? (
                  <Pressable accessibilityRole="button" onPress={() => setShowPin(showPin === review.reviewId ? undefined : review.reviewId)}>
                    <Text style={styles.link}>{showPin === review.reviewId ? 'Hide pin' : 'View proposed pin'}</Text>
                  </Pressable>
                ) : locationPending && <Text style={styles.body}>This submission has no map pin.</Text>}
                {point && showPin === review.reviewId && (
                  <View style={styles.map}>
                    {boundary ? <LocationMap boundary={boundary} pickedPoint={point} />
                      : boundaryFailed ? <Pressable accessibilityRole="button" onPress={retry}>
                        <Text style={styles.link}>Could not load the map. Try again.</Text>
                      </Pressable> : <ActivityIndicator color="#593BFA" accessibilityLabel="Loading proposed map pin" />}
                  </View>
                )}
                {review.writtenReview && <Text style={styles.body}>{review.writtenReview}</Text>}
                {review.authorUsername && <Text style={styles.body}>Submitted by {review.authorUsername}</Text>}
                <Text style={styles.body}>Enjoyment {review.enjoymentRating}/10 · Budget {review.budgetRating}/10</Text>
                <View style={styles.actions}>
                  <Pressable accessibilityRole="button" disabled={busy !== undefined} style={styles.primary}
                    onPress={() => decide(review, locationPending ? 'location' : 'approval')}>
                    <Text style={styles.primaryLabel}>{busy === review.reviewId ? 'Saving…' : locationPending ? 'Approve place' : 'Publish review'}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={busy !== undefined} style={styles.secondary} onPress={() => decide(review, 'rejection')}>
                    <Text style={styles.reject}>Reject</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          <View style={styles.actions}>
            {page > 0 && <Pressable accessibilityRole="button" onPress={() => loadPage(page - 1)}><Text style={styles.link}>Previous page</Text></Pressable>}
            {page + 1 < result.page.totalPages && <Pressable accessibilityRole="button" onPress={() => loadPage(page + 1)}><Text style={styles.link}>Next page</Text></Pressable>}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 24, gap: 14 },
  heading: { color: '#17133D', fontSize: 30, fontWeight: '900' },
  card: { gap: 7, borderColor: '#DDD5F5', borderWidth: 1, borderRadius: 16, padding: 14 },
  name: { color: '#17133D', fontSize: 18, fontWeight: '900' },
  body: { color: '#6B6788', fontSize: 14, lineHeight: 20 },
  link: { color: '#593BFA', fontWeight: '800', paddingVertical: 7 },
  map: { height: 230, borderRadius: 12, overflow: 'hidden', backgroundColor: '#F8F6FF' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 3 },
  primary: { backgroundColor: '#593BFA', borderRadius: 13, padding: 11 },
  primaryLabel: { color: '#FFF', fontWeight: '800' },
  secondary: { padding: 11 },
  reject: { color: '#A52749', fontWeight: '800' },
});
