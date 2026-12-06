# ADR 0005: Cache User Statistics in Redis with TTL and Explicit Invalidation

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

`GET /api/v1/stats` runs four SQL aggregation queries (`GROUP BY` for status, source, and work mode, plus an `EXISTS` subquery for `interview_rate`). Statistics are read frequently on dashboard views, while writes (creating, editing, deleting, or transitioning an application) happen much less often.

## Decision

Cache each user's computed statistics payload in Redis via `App\Services\StatsService`:

- Cache key format: `stats:user:{id}`.
- Read path uses `Cache::remember($key, 600, ...)` (10-minute TTL as a safety net).
- Write paths call `StatsService::forgetForUser($userId)` explicitly **after** the database transaction commits:
  - `ApplicationController::store()`
  - `ApplicationController::update()`
  - `ApplicationController::destroy()`
  - `ApplicationStatusService::transition()`
- Adding a note (`POST /api/v1/applications/{id}/notes`) does not affect statistics and intentionally leaves the cache intact.

## Alternatives Considered

- **TTL-only caching (no explicit invalidation):** Simpler write paths, but users would see stale counters immediately after creating or updating an application.
- **Cache tags (`Cache::tags([...])`):** Useful when invalidating many related keys at once, but unnecessary here because each user has a single deterministic key (`stats:user:{id}`).
- **Invalidating inside Eloquent model observers:** Hides cache side effects from controllers/services and risks firing before a transaction commits if not wrapped carefully.

## Consequences

- **Positive:** Repeated `GET /api/v1/stats` requests execute zero SQL queries (verified by feature tests), mutations reflect immediately on the next read, and one user's writes never evict another user's cache.
- **Negative:** Any future write path that mutates `applications` must remember to call `StatsService::forgetForUser()`.
