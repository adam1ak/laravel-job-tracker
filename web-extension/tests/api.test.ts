import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  createApplication,
  login,
  logout,
  register,
  type FetchLike,
} from '../src/shared/api';
import type { CreateApplicationPayload } from '../src/shared/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Laravel API client', () => {
  it('logs in and returns auth session', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(
      jsonResponse({
        token: '1|secret-token',
        user: { id: 1, name: 'Jane Doe', email: 'jane@example.com' },
      }),
    );

    const session = await login('http://localhost/', 'jane@example.com', 'password123', fetchMock);

    expect(session).toEqual({
      token: '1|secret-token',
      user: { id: 1, name: 'Jane Doe', email: 'jane@example.com' },
    });

    expect(fetchMock).toHaveBeenCalledWith('http://localhost/api/v1/login', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: 'jane@example.com',
        password: 'password123',
        device_name: 'chrome-extension',
      }),
    });
  });

  it('throws ApiError with field errors on 422 validation failure', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(
      jsonResponse(
        {
          message: 'The provided credentials are incorrect.',
          errors: {
            email: ['The provided credentials are incorrect.'],
          },
        },
        422,
      ),
    );

    await expect(
      login('http://localhost', 'jane@example.com', 'wrong-password', fetchMock),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      message: 'The provided credentials are incorrect.',
      fieldErrors: {
        email: ['The provided credentials are incorrect.'],
      },
    });
  });

  it('logs out with bearer token and handles 204 response', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(new Response(null, { status: 204 }));

    await expect(logout('http://localhost', '1|secret-token', fetchMock)).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith('http://localhost/api/v1/logout', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer 1|secret-token',
      },
      body: undefined,
    });
  });

  it('creates an application and unwraps resource data', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(
      jsonResponse(
        {
          data: {
            id: 42,
            company: 'Acme Labs',
            position: 'Junior PHP Developer',
            status: 'saved',
          },
        },
        201,
      ),
    );

    const payload: CreateApplicationPayload = {
      company: 'Acme Labs',
      position: 'Junior PHP Developer',
      url: 'https://justjoin.it/job-offer/acme-php',
      source: 'justjoin',
      work_mode: 'remote',
      salary_min: 9000,
      salary_max: 12000,
      currency: 'PLN',
      status: 'saved',
      notes: null,
    };

    const created = await createApplication('http://localhost', '1|secret-token', payload, fetchMock);

    expect(created).toEqual({
      id: 42,
      company: 'Acme Labs',
      position: 'Junior PHP Developer',
      status: 'saved',
    });

    expect(fetchMock).toHaveBeenCalledWith('http://localhost/api/v1/applications', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer 1|secret-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  });

  it('throws ApiError with status 401 when unauthorized', async () => {
    const fetchMock = vi
      .fn<FetchLike>()
      .mockResolvedValue(jsonResponse({ message: 'Unauthenticated.' }, 401));

    const payload: CreateApplicationPayload = {
      company: 'Acme Labs',
      position: 'Junior PHP Developer',
      url: null,
      source: 'other',
      work_mode: 'unknown',
      salary_min: null,
      salary_max: null,
      currency: null,
      status: 'saved',
      notes: null,
    };

    await expect(
      createApplication('http://localhost', 'bad-token', payload, fetchMock),
    ).rejects.toEqual(new ApiError(401, 'Unauthenticated.'));
  });

  it('throws ApiError with status 0 on network failure', async () => {
    const fetchMock = vi.fn<FetchLike>().mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      login('http://localhost', 'jane@example.com', 'password123', fetchMock),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
    });
  });

  it('registers a user and returns auth session', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(
      jsonResponse(
        {
          token: '2|new-user-token',
          user: { id: 2, name: 'Alex Morgan', email: 'alex@studio.io' },
        },
        201,
      ),
    );

    const session = await register(
      'http://localhost/',
      'Alex Morgan',
      'alex@studio.io',
      'password123',
      'password123',
      fetchMock,
    );

    expect(session).toEqual({
      token: '2|new-user-token',
      user: { id: 2, name: 'Alex Morgan', email: 'alex@studio.io' },
    });

    expect(fetchMock).toHaveBeenCalledWith('http://localhost/api/v1/register', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Alex Morgan',
        email: 'alex@studio.io',
        password: 'password123',
        password_confirmation: 'password123',
        device_name: 'chrome-extension',
      }),
    });
  });

  it('throws ApiError with field errors on 422 register failure', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(
      jsonResponse(
        {
          message: 'The email has already been taken.',
          errors: {
            email: ['The email has already been taken.'],
          },
        },
        422,
      ),
    );

    await expect(
      register(
        'http://localhost',
        'Alex',
        'alex@studio.io',
        'password123',
        'password123',
        fetchMock,
      ),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      fieldErrors: {
        email: ['The email has already been taken.'],
      },
    });
  });
});
