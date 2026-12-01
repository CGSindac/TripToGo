import type { Address } from './api';
import { signedInRequest } from './auth';
import type { LocationResponse } from './places';

export type DirectoryUser = {
  userId: number;
  username: string;
  email: string;
  active: boolean;
};

export type LocationInput = {
  name: string;
  address: Address;
  description: string;
  tagCodes: string[];
  latitude: number | null;
  longitude: number | null;
  estimatedCostPhp: number | null;
};

export function getDirectory(page: number, signal: AbortSignal) {
  return signedInRequest<{ content: DirectoryUser[]; totalPages: number; totalElements: number }>(
    `/users/all?page=${page}&limit=15`, 'Could not load accounts.', { signal },
  );
}

export function saveLocation(input: LocationInput, id?: number) {
  return signedInRequest<LocationResponse>(id === undefined ? '/locations' : `/locations/${id}`,
    'Could not save the place.', {
      method: id === undefined ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
}

export function deleteLocation(id: number) {
  return signedInRequest<void>(`/locations/${id}`, 'Could not delete the place.', { method: 'DELETE' });
}
