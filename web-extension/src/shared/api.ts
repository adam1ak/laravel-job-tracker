import { normalizeApiBaseUrl } from './storage';
import type { AuthSession, CreateApplicationPayload } from './types';

export type FetchLike = typeof fetch;

export interface CreatedApplication {
  id: number;
  company: string;
  position: string;
  status: string;
}

export class ApiError extends Error {
  public constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  apiBaseUrl: string;
  path: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  token?: string;
  body?: unknown;
  fetchFn: FetchLike;
}

interface LaravelErrorBody {
  message?: unknown;
  errors?: unknown;
}

function parseFieldErrors(rawErrors: unknown): Record<string, string[]> {
  if (typeof rawErrors !== 'object' || rawErrors === null) {
    return {};
  }

  const parsed: Record<string, string[]> = {};

  for (const [field, messages] of Object.entries(rawErrors as Record<string, unknown>)) {
    if (Array.isArray(messages)) {
      const stringMessages = messages.filter((item): item is string => typeof item === 'string');

      if (stringMessages.length > 0) {
        parsed[field] = stringMessages;
      }
    }
  }

  return parsed;
}

async function requestJson<T>(options: RequestOptions): Promise<T> {
  const baseUrl = normalizeApiBaseUrl(options.apiBaseUrl);
  const url = `${baseUrl}${options.path}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.token !== undefined) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;

  const fetchFn = options.fetchFn;

  try {
    response = await fetchFn(url, {
      method: options.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Cannot connect to API at ${baseUrl}. Check if Docker is running.`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;

  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errorBody = (typeof data === 'object' && data !== null ? data : {}) as LaravelErrorBody;
    const message =
      typeof errorBody.message === 'string' && errorBody.message.length > 0
        ? errorBody.message
        : `Request failed with status ${response.status}.`;

    throw new ApiError(response.status, message, parseFieldErrors(errorBody.errors));
  }

  return data as T;
}

export async function login(
  apiBaseUrl: string,
  email: string,
  password: string,
  fetchFn: FetchLike = fetch,
): Promise<AuthSession> {
  return requestJson<AuthSession>({
    apiBaseUrl,
    path: '/api/v1/login',
    method: 'POST',
    body: {
      email,
      password,
      device_name: 'chrome-extension',
    },
    fetchFn,
  });
}

export async function register(
  apiBaseUrl: string,
  name: string,
  email: string,
  password: string,
  passwordConfirmation: string,
  fetchFn: FetchLike = fetch,
): Promise<AuthSession> {
  return requestJson<AuthSession>({
    apiBaseUrl,
    path: '/api/v1/register',
    method: 'POST',
    body: {
      name,
      email,
      password,
      password_confirmation: passwordConfirmation,
      device_name: 'chrome-extension',
    },
    fetchFn,
  });
}

export async function logout(
  apiBaseUrl: string,
  token: string,
  fetchFn: FetchLike = fetch,
): Promise<void> {
  await requestJson<void>({
    apiBaseUrl,
    path: '/api/v1/logout',
    method: 'POST',
    token,
    fetchFn,
  });
}

export async function createApplication(
  apiBaseUrl: string,
  token: string,
  payload: CreateApplicationPayload,
  fetchFn: FetchLike = fetch,
): Promise<CreatedApplication> {
  const response = await requestJson<{ data: CreatedApplication }>({
    apiBaseUrl,
    path: '/api/v1/applications',
    method: 'POST',
    token,
    body: payload,
    fetchFn,
  });

  return response.data;
}
