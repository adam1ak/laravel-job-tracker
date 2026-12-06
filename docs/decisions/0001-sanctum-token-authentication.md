# ADR 0001: Use Laravel Sanctum Personal Access Tokens for API Authentication

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

The REST API (`/api/v1`) needs user authentication to isolate each user's job applications, status history, and statistics. The API should work cleanly with any HTTP client (curl, Postman, mobile apps, or a future browser extension) without relying on browser-only cookies or CSRF tokens.

## Decision

Use Laravel Sanctum (`laravel/sanctum`) with personal access tokens (`Authorization: Bearer <token>`):

- `POST /api/v1/register` and `POST /api/v1/login` issue a token named by `device_name` (defaulting to `api`).
- `POST /api/v1/login` is protected by a named rate limiter (`throttle:login`, 5 attempts per minute per `email|ip`).
- `POST /api/v1/logout` revokes only the current token (`currentAccessToken()->delete()`), leaving other active devices signed in.
- Tokens are stored hashed (SHA-256) in `personal_access_tokens` and validated via `auth:sanctum` middleware.

## Alternatives Considered

- **Stateless JWT:** Avoids a database lookup on every request, but cannot immediately revoke a compromised or logged-out token without adding a blacklist (which reintroduces a stateful lookup).
- **Session cookies only:** Works well for same-origin web apps, but complicates non-browser API clients and browser extensions.

## Consequences

- **Positive:** Official first-party Laravel package with minimal setup, instant per-device token revocation on logout, and straightforward testing (`Sanctum::actingAs()`).
- **Negative:** Every authenticated request performs a token lookup in PostgreSQL. At this project's scale, the overhead is negligible.
- **Future note:** If a web frontend (e.g., Inertia) is added later, session-based web authentication can live alongside Sanctum API tokens.
