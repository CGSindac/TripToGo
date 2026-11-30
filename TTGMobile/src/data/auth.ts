import { useSyncExternalStore } from 'react';
import { ApiError, request } from './api';
import { placeDetailsHref } from './places';

export type Account = { userID: number; username: string; email: string; admin?: boolean };
type Session = { token: string; account: Account };
type Profile = Pick<Account, 'username' | 'email'>;

const AUTH_TIMEOUT_MS = 12_000;
const AUTH_NETWORK_ERROR = 'Could not reach the TripToGo server. Check your connection and try again.';

let session: Session | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setSession(value: Session | undefined) {
  session = value;
  listeners.forEach((listener) => listener());
}

export function useAccount() {
  return useSyncExternalStore(subscribe, () => session?.account, () => undefined);
}

export function isSignedIn() {
  return session !== undefined;
}

export function signedInDestination(returnTo?: string, placeId?: string) {
  if (returnTo === 'place' && typeof placeId === 'string' && /^[1-9]\d{0,9}$/.test(placeId)) {
    return placeDetailsHref(placeId, 'reviews');
  }
  if (returnTo === 'profile') return '/profile' as const;
  if (returnTo === 'explore') return '/(tabs)/explore' as const;
  return returnTo === 'reviews' ? '/(tabs)/reviews' as const : '/(tabs)/home' as const;
}

export function signedInWelcome(returnTo?: string, placeId?: string) {
  return { pathname: '/signed-in-welcome' as const, params: { returnTo, placeId } };
}

export async function login(login: string, password: string) {
  await startSession('/auth/login', { login, password });
}

export async function register(username: string, email: string, password: string) {
  await startSession('/auth/register', { username, email, password });
}

async function startSession(path: string, details: Record<string, string>) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('The TripToGo server took too long to respond. Please try again.'));
      controller.abort();
    }, AUTH_TIMEOUT_MS);
  });

  try {
    const result = await Promise.race([
      request<Session>(path, 'Could not connect to your account.', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
        signal: controller.signal,
      }),
      deadline,
    ]);
    if (!result?.token || !result.account?.username) {
      throw new Error('The TripToGo server returned an incomplete sign-in response.');
    }
    setSession(result);
  } catch (error) {
    if (error instanceof TypeError) throw new Error(AUTH_NETWORK_ERROR);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function signedInRequest<T>(path: string, message: string, options?: RequestInit) {
  const token = session?.token;
  if (!token) throw new ApiError(401, 'Log in to continue.');
  const headers = new Headers(options?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  try {
    const result = await request<T>(path, message, { ...options, headers });
    if (session?.token !== token) throw new ApiError(401, 'Log in to continue.');
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && session?.token === token) {
      setSession(undefined);
    }
    throw error;
  }
}

export async function accountDetails(signal: AbortSignal) {
  const current = session;
  const account = await signedInRequest<Account>('/users/me', 'Could not load your account.', { signal });
  if (!signal.aborted && current && session === current) setSession({ ...current, account });
  return account;
}

export async function updateProfile(profile: Profile) {
  const current = session;
  const account = await signedInRequest<Account>('/users/me', 'Could not save your profile.', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (current && session?.token === current.token) setSession({ ...current, account });
  return account;
}

export function changePassword(currentPassword: string, newPassword: string) {
  return signedInRequest<void>('/auth/change-password', 'Could not change your password.', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function logout() {
  const token = session?.token;
  if (!token) return;
  await request<void>('/auth/logout', 'Could not log out. Please try again.', {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
  });
  if (session?.token === token) setSession(undefined);
}
