const defaultApiUrl = 'https://triptogo-production.up.railway.app';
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
