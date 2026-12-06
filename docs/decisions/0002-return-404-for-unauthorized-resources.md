# ADR 0002: Return 404 Not Found for Unauthorized Access to Another User's Application

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Each `Application` belongs to a single `User`. When an authenticated user requests another user's application by numeric ID (e.g., `GET /api/v1/applications/42`), the API must deny access without leaking whether record `42` exists in the database.

## Decision

Return HTTP `404 Not Found` via `Response::denyAsNotFound()` in `App\Policies\ApplicationPolicy` for `view`, `update`, and `delete` actions when `$application->user_id !== $user->id`:

- Controllers (`show`, `destroy`) call `Gate::authorize(...)` before returning or modifying the model.
- FormRequests (`UpdateApplicationRequest`, `UpdateApplicationStatusRequest`, `StoreApplicationNoteRequest`) call `Gate::authorize('update', $this->route('application'))` inside `authorize()`, which runs **before** input validation. As a result, even an invalid payload sent to another user's application returns `404` instead of `422`.
- Collection endpoints (`GET /api/v1/applications`, `GET /api/v1/stats`) scope queries strictly to `$request->user()->id`.

## Alternatives Considered

- **HTTP `403 Forbidden` (`Response::deny()`):** Standard for role-based access where resource existence is not sensitive, but confirms to an attacker that a specific ID exists (ID enumeration).
- **UUIDs instead of auto-incrementing IDs:** Reduces guessability, but does not eliminate the need for ownership checks and adds index overhead on PostgreSQL.

## Consequences

- **Positive:** Non-existent IDs and other users' IDs produce identical `404` responses, preventing ID enumeration. Authorization running before validation avoids leaking existence through `422` errors.
- **Negative:** Slightly harder to distinguish "wrong ID" from "wrong owner" during manual debugging (tests cover both cases explicitly).
