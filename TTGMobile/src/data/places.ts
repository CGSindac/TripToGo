import { ApiError, formatAddress, request } from './api';
import type { Address, Page } from './api';
import type { Review } from './reviews';

export type MapPoint = { latitude: number; longitude: number };

export const placeCategories = [
  { code: 'ATRC', name: 'Attractions', color: '#593BFA', aliases: ['attraction', 'attractions'] },
  { code: 'CAFE', name: 'Cafés', color: '#975322', aliases: ['cafe', 'cafes', 'café', 'cafés'] },
  { code: 'REST', name: 'Restaurants', color: '#AD4519', aliases: ['restaurant', 'restaurants'] },
  { code: 'SHOP', name: 'Shops', color: '#97328B', aliases: ['shop', 'shops'] },
  { code: 'LOCL', name: 'Local spots', color: '#17755D', aliases: ['local spots'] },
];

export type PlaceDetails = {
  id: string;
  name: string;
  address: string;
  description: string | null;
  tags: string[];
  enjoymentRating: number | null;
  budgetRating: number | null;
  category?: string;
  imageUrl?: string | null;
  estimatedCost?: number;
  currency?: string;
  coordinates?: MapPoint;
};

type SamplePlace = PlaceDetails & {
  rating: number;
  saved?: boolean;
};

export type LocationResponse = {
  locationId: number;
  name: string;
  address: Address;
  description: string | null;
  tags: { code: string; name: string }[];
  enjoymentRating: number;
  budgetRating: number;
  latitude: number | null;
  longitude: number | null;
  estimatedCostPhp: number | null;
};

const LIPA_ADDRESS = 'Lipa City, Batangas, Philippines';

export const sampleRecommendedPlace: SamplePlace = {
  id: 'p1', name: 'El Nido, Palawan', category: 'Attractions', imageUrl: null,
  rating: 4.8, estimatedCost: 12500, currency: 'PHP', enjoymentRating: null, budgetRating: null,
  address: 'El Nido, Palawan, Philippines', tags: ['Beach', 'Island hopping'],
  description: 'Limestone cliffs, hidden lagoons and island hopping.',
};

export const sampleBrowsePlaces: SamplePlace[] = [
  {
    id: 'a1', name: 'Lipa Cathedral Plaza', category: 'Attractions', imageUrl: null,
    rating: 4.7, estimatedCost: 0, currency: 'PHP', saved: false, enjoymentRating: null, budgetRating: null,
    address: LIPA_ADDRESS, tags: ['Heritage', 'Walking'],
    description: 'An open plaza outside the cathedral with space to walk and take in the architecture.',
  },
  {
    id: 'a2', name: 'Barako Coffee House', category: 'Restaurants', imageUrl: null,
    rating: 4.6, estimatedCost: 250, currency: 'PHP', saved: true, enjoymentRating: null, budgetRating: null,
    address: LIPA_ADDRESS, tags: ['Coffee', 'Local food'],
    description: 'A café stop for barako coffee and a light snack.',
  },
  {
    id: 'a3', name: 'Lipa Public Market', category: 'Shops', imageUrl: null,
    rating: 4.4, estimatedCost: 150, currency: 'PHP', saved: false, enjoymentRating: null, budgetRating: null,
    address: LIPA_ADDRESS, tags: ['Market', 'Local shopping'],
    description: 'A public market with produce, snacks and goods from local vendors.',
  },
  {
    id: 'a4', name: 'Sampaguita Garden Park', category: 'Attractions', imageUrl: null,
    rating: 4.5, estimatedCost: 100, currency: 'PHP', saved: false, enjoymentRating: null, budgetRating: null,
    address: LIPA_ADDRESS, tags: ['Nature', 'Walking', 'Family-friendly'],
    description: 'A garden stop for a stroll and a break outdoors.',
  },
];

const samplePlaces = [sampleRecommendedPlace, ...sampleBrowsePlaces];

export function placeDetailsHref(id: string | number, from: 'home' | 'browse' | 'explore' | 'reviews' | 'map') {
  return { pathname: '/(tabs)/places/[id]' as const, params: { id: String(id), from } };
}

export function isSamplePlace(id: string) {
  return samplePlaces.some((place) => place.id === id);
}

export async function getPlaceDetails(id: string, signal: AbortSignal): Promise<PlaceDetails | null> {
  const sample = samplePlaces.find((place) => place.id === id);
  if (sample) return sample;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) return null;

  try {
    return toPlaceDetails(await request<LocationResponse>(`/locations/${id}`, 'Could not load place details.', { signal }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

function toPlaceDetails(location: LocationResponse): PlaceDetails {
  const category = placeCategories.find(({ code, aliases }) =>
    location.tags.some((tag) => tag.code === code || aliases.includes(tag.name.toLowerCase())));
  return {
    id: String(location.locationId),
    name: location.name,
    address: formatAddress(location.address),
    description: location.description,
    tags: location.tags.map((tag) => tag.name),
    enjoymentRating: location.enjoymentRating || null,
    budgetRating: location.budgetRating || null,
    category: category?.name,
    coordinates: typeof location.latitude === 'number' && Number.isFinite(location.latitude)
      && typeof location.longitude === 'number' && Number.isFinite(location.longitude)
      ? { latitude: location.latitude, longitude: location.longitude } : undefined,
    estimatedCost: location.estimatedCostPhp ?? undefined,
    currency: 'PHP',
  };
}

type CatalogOptions = { mapped?: boolean; tripEligible?: boolean };

export async function getPlaces(query: string, page: number, signal: AbortSignal, options?: CatalogOptions): Promise<Page<PlaceDetails>> {
  const result = await getLocationPage(query, page, signal, options);
  return { ...result, content: result.content.map(toPlaceDetails) };
}

export async function getRecommendedPlace(signal: AbortSignal): Promise<PlaceDetails | undefined> {
  const first = await getPlaces('', 0, signal);
  const pageSize = first.content.length;
  if (!pageSize) return undefined;

  const index = Math.floor(Math.random() * first.page.totalElements);
  const page = Math.floor(index / pageSize);
  const { content } = page === 0 ? first : await getPlaces('', page, signal);
  return content[index % pageSize] ?? first.content[0];
}

export function getLocationPage(query: string, page: number, signal: AbortSignal, options?: CatalogOptions) {
  const params = new URLSearchParams({ search: query, page: String(page) });
  if (options?.mapped) params.set('mapped', 'true');
  if (options?.tripEligible) params.set('tripEligible', 'true');
  return request<Page<LocationResponse>>(
    `/locations?${params.toString()}`, 'Could not load places.', { signal },
  );
}

export function getPlaceReviews(id: string, page: number, signal: AbortSignal) {
  return request<Page<Review>>(`/locations/${id}/reviews?page=${page}`, 'Could not load community reviews.', { signal });
}
