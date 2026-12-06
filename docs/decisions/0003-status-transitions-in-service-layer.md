# ADR 0003: Encapsulate Status Transitions and Audit Events in a Service Class

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Changing an application's status is not a plain field update. It must:
1. Validate the transition against the state machine in `ApplicationStatus::canTransitionTo()`.
2. Automatically set `applied_at = today()` on the first transition to `applied` when `applied_at` is `null` (without overwriting a manually entered date).
3. Update `applications.status` and insert a `status_changed` row in `application_events` atomically.
4. Invalidate the user's cached statistics after the database write succeeds.

## Decision

Keep status changes off `PATCH /api/v1/applications/{id}` and handle them exclusively through `POST /api/v1/applications/{id}/status` backed by `App\Services\ApplicationStatusService`:

- The controller validates input via `UpdateApplicationStatusRequest` and delegates to `ApplicationStatusService::transition()`.
- Disallowed transitions throw a domain exception (`InvalidStatusTransitionException`), which is rendered globally in `bootstrap/app.php` as HTTP `422` with a JSON validation error on the `status` field.
- The status update and `application_events` insert run inside `DB::transaction()` so a failure in either operation rolls back both.
- `StatsService::forgetForUser()` runs immediately after the transaction commits.

## Alternatives Considered

- **Logic directly in the controller:** Couples HTTP concerns with domain rules and makes reuse from CLI commands, jobs, or Inertia controllers harder.
- **Eloquent model observers / events:** Splits side effects across hidden hooks, making transaction boundaries and failure behavior less explicit.
- **Allowing `status` updates in `PATCH /api/v1/applications/{id}`:** Mixes simple metadata edits with stateful workflow transitions and audit logging.

## Consequences

- **Positive:** Single entry point for status transitions, easy to test in isolation (including transaction rollback), and ready for reuse by future controllers or jobs.
- **Negative:** One extra class (`ApplicationStatusService`) and a dedicated endpoint compared to a plain CRUD update.
