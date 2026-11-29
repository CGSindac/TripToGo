import Constants from 'expo-constants';
import { Platform } from 'react-native';

const privateMetroHost = /^((?:10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3})(?::\d+)?$/;
const lanHost = __DEV__ && Platform.OS !== 'web'
  ? Constants.expoConfig?.hostUri?.match(privateMetroHost)?.[1]
  : undefined;
const apiHost = lanHost ?? (Platform.OS === 'android' ? '10.0.2.2' : 'localhost');
const defaultApiUrl = `http://${apiHost}:8080`;
export const apiUrl = (process.env.EXPO_PUBLIC_API_URL?.trim() || defaultApiUrl).replace(/\/+$/, '');

export type Page<T> = {
  content: T[];
  page: { number: number; totalElements: number; totalPages: number };
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function request<T>(path: string, message: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, options);
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const detail = response.status < 500 ? problem?.detail : null;
    throw new ApiError(response.status, typeof detail === 'string' ? detail : message);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export type Address = {
  barangay: string | null;
  city: string | null;
  province: string;
  country: string;
};

export function formatAddress({ barangay, city, province, country }: Address) {
  return [barangay, city, province, country].filter(Boolean).join(', ');
}
