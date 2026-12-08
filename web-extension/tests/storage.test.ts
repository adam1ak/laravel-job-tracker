import { describe, expect, it } from 'vitest';
import {
  clearAuthSession,
  clearOfferDraft,
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  getAuthSession,
  getOfferDraft,
  normalizeApiBaseUrl,
  setApiBaseUrl,
  setAuthSession,
  setOfferDraft,
  type OfferDraft,
  type StorageAreaLike,
} from '../src/shared/storage';
import type { AuthSession } from '../src/shared/types';

function createMemoryStorage(initial: Record<string, unknown> = {}): StorageAreaLike {
  const data = new Map<string, unknown>(Object.entries(initial));

  return {
    async get(keys: string | string[]): Promise<Record<string, unknown>> {
      const keyList = Array.isArray(keys) ? keys : [keys];
      const output: Record<string, unknown> = {};

      for (const key of keyList) {
        if (data.has(key)) {
          output[key] = data.get(key);
        }
      }

      return output;
    },
    async set(items: Record<string, unknown>): Promise<void> {
      for (const [key, value] of Object.entries(items)) {
        data.set(key, value);
      }
    },
    async remove(keys: string | string[]): Promise<void> {
      const keyList = Array.isArray(keys) ? keys : [keys];

      for (const key of keyList) {
        data.delete(key);
      }
    },
  };
}

describe('storage helper', () => {
  it('normalizes api base url', () => {
    expect(normalizeApiBaseUrl('  http://localhost:8080///  ')).toBe('http://localhost:8080');
    expect(normalizeApiBaseUrl('   ')).toBe(DEFAULT_API_BASE_URL);
  });

  it('returns default api base url when not configured', async () => {
    const storage = createMemoryStorage();

    await expect(getApiBaseUrl(storage)).resolves.toBe('http://localhost');
  });

  it('stores and reads normalized api base url', async () => {
    const storage = createMemoryStorage();

    const saved = await setApiBaseUrl('http://127.0.0.1:8000/', storage);

    expect(saved).toBe('http://127.0.0.1:8000');
    await expect(getApiBaseUrl(storage)).resolves.toBe('http://127.0.0.1:8000');
  });

  it('stores, reads and clears auth session', async () => {
    const storage = createMemoryStorage();
    const session: AuthSession = {
      token: '1|sanctum-secret-token',
      user: {
        id: 7,
        name: 'Jane Doe',
        email: 'jane@example.com',
      },
    };

    await expect(getAuthSession(storage)).resolves.toBeNull();

    await setAuthSession(session, storage);
    await expect(getAuthSession(storage)).resolves.toEqual(session);

    await clearAuthSession(storage);
    await expect(getAuthSession(storage)).resolves.toBeNull();
  });

  it('returns null when stored auth session is malformed', async () => {
    const storage = createMemoryStorage({
      authSession: { token: '', user: { id: 'not-a-number' } },
    });

    await expect(getAuthSession(storage)).resolves.toBeNull();
  });

  it('stores, reads and clears offer draft', async () => {
    const storage = createMemoryStorage();
    const draft: OfferDraft = {
      url: 'https://justjoin.it/job-offer/acme-php',
      company: 'Acme Labs',
      position: 'Junior PHP Developer',
      source: 'justjoin',
      workMode: 'remote',
      salaryMin: '10000',
      salaryMax: '14000',
      currency: 'PLN',
      status: 'saved',
      notes: 'B2B',
    };

    await expect(getOfferDraft(storage)).resolves.toBeNull();

    await setOfferDraft(draft, storage);
    await expect(getOfferDraft(storage)).resolves.toEqual(draft);

    await clearOfferDraft(storage);
    await expect(getOfferDraft(storage)).resolves.toBeNull();
  });
});
