import { request, type Page } from './api';
import { signedInRequest } from './auth';
import type { ReviewTag } from './reviews';

type TripPlan = {
  name?: string;
  startDate?: string;
  endDate?: string;
  budgetPhp?: number;
  tagCodes: string[];
};

type TripStop = {
  locationId: number;
  name: string;
  visitDay: number;
  estimatedCostPhp: number | null;
};

type SavedTrip = TripPlan & {
  tripId: number;
  estimatedCostPhp: number;
  stops: TripStop[];
};

export function getTripTags(signal: AbortSignal) {
  return request<ReviewTag[]>('/locations/tags', 'Could not load tags.', { signal });
}

export function createTripTag(name: string) {
  return signedInRequest<ReviewTag>('/tags', 'Could not create the tag.', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

export function approveTripPlan(plan: TripPlan, stops: TripStop[]) {
  return signedInRequest<SavedTrip>('/trips/approve', 'Could not approve the trip.', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan, stops }),
  });
}

export function getCurrentTrip(signal: AbortSignal) {
  return signedInRequest<SavedTrip | undefined>('/trips/current', 'Could not load your current trip.', { signal });
}

export async function getTrips(signal: AbortSignal) {
  const trips: SavedTrip[] = [];
  let page = 0;
  let totalPages;
  do {
    const result = await signedInRequest<Page<SavedTrip>>(
      `/trips?page=${page}`, 'Could not load your planned trips.', { signal },
    );
    trips.push(...result.content);
    totalPages = result.page.totalPages;
  } while (++page < totalPages);
  return trips;
}

export function cancelTrip(tripId: number) {
  return signedInRequest<void>(`/trips/${tripId}/cancel`, 'Could not cancel the trip.', { method: 'POST' });
}
