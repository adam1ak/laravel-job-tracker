import type {
  ApplicationSource,
  AuthSession,
  InitialApplicationStatus,
  WorkMode,
} from './types';

export const DEFAULT_API_BASE_URL = 'http://localhost';

const STORAGE_KEYS = {
  apiBaseUrl: 'apiBaseUrl',
  authSession: 'authSession',
  offerDraft: 'offerDraft',
} as const;

export interface OfferDraft {
  url: string;
  company: string;
  position: string;
  source: ApplicationSource;
  workMode: WorkMode;
  salaryMin: string;
  salaryMax: string;
  currency: string;
  status: InitialApplicationStatus;
  notes: string;
}

export interface StorageAreaLike {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

function getDefaultStorageArea(): StorageAreaLike {
  return chrome.storage.local;
}

export function normalizeApiBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');

  return trimmed.length > 0 ? trimmed : DEFAULT_API_BASE_URL;
}

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const user = candidate.user;

  if (typeof candidate.token !== 'string' || candidate.token.length === 0) {
    return false;
  }

  if (typeof user !== 'object' || user === null) {
    return false;
  }

  const userRecord = user as Record<string, unknown>;

  return (
    typeof userRecord.id === 'number' &&
    typeof userRecord.name === 'string' &&
    typeof userRecord.email === 'string'
  );
}

export async function getApiBaseUrl(
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<string> {
  const result = await storage.get(STORAGE_KEYS.apiBaseUrl);
  const stored = result[STORAGE_KEYS.apiBaseUrl];

  if (typeof stored !== 'string') {
    return DEFAULT_API_BASE_URL;
  }

  return normalizeApiBaseUrl(stored);
}

export async function setApiBaseUrl(
  rawUrl: string,
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<string> {
  const normalized = normalizeApiBaseUrl(rawUrl);

  await storage.set({ [STORAGE_KEYS.apiBaseUrl]: normalized });

  return normalized;
}

export async function getAuthSession(
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<AuthSession | null> {
  const result = await storage.get(STORAGE_KEYS.authSession);
  const stored = result[STORAGE_KEYS.authSession];

  return isAuthSession(stored) ? stored : null;
}

export async function setAuthSession(
  session: AuthSession,
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<void> {
  await storage.set({ [STORAGE_KEYS.authSession]: session });
}

export async function clearAuthSession(
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<void> {
  await storage.remove(STORAGE_KEYS.authSession);
}

function isOfferDraft(value: unknown): value is OfferDraft {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.url === 'string' &&
    typeof candidate.company === 'string' &&
    typeof candidate.position === 'string' &&
    typeof candidate.source === 'string' &&
    typeof candidate.workMode === 'string' &&
    typeof candidate.salaryMin === 'string' &&
    typeof candidate.salaryMax === 'string' &&
    typeof candidate.currency === 'string' &&
    typeof candidate.status === 'string' &&
    typeof candidate.notes === 'string'
  );
}

export async function getOfferDraft(
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<OfferDraft | null> {
  const result = await storage.get(STORAGE_KEYS.offerDraft);
  const stored = result[STORAGE_KEYS.offerDraft];

  return isOfferDraft(stored) ? stored : null;
}

export async function setOfferDraft(
  draft: OfferDraft,
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<void> {
  await storage.set({ [STORAGE_KEYS.offerDraft]: draft });
}

export async function clearOfferDraft(
  storage: StorageAreaLike = getDefaultStorageArea(),
): Promise<void> {
  await storage.remove(STORAGE_KEYS.offerDraft);
}
