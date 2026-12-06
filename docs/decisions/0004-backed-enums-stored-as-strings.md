# ADR 0004: Store PHP Backed Enums as String Columns in PostgreSQL

- **Status:** Accepted
- **Date:** 2026-11-27

## Context

The domain model uses four closed sets of values: `ApplicationStatus`, `ApplicationSource`, `WorkMode`, and `ApplicationEventType`. We want strong type safety and autocomplete in PHP (including Larastan checks), while keeping schema evolution straightforward in PostgreSQL.

## Decision

Define all four domain sets as PHP 8 string-backed enums under `App\Enums\*`, cast them in Eloquent models via `casts()`, validate HTTP inputs with `Rule::enum(...)`, and store them as plain `string` (`VARCHAR`) columns in PostgreSQL migrations.

## Alternatives Considered

- **PostgreSQL native `ENUM` types (`CREATE TYPE ... AS ENUM`):** Enforces allowed values at the database layer, but modifying or removing enum values later requires custom `ALTER TYPE` DDL statements that are awkward to roll back and poorly abstracted by Laravel's Schema Builder.
- **Database `CHECK` constraints:** Enforces allowed values without custom types, but duplicates the list of values across both PHP enums and SQL migrations, creating a second source of truth to keep in sync.
- **Lookup tables with foreign keys:** Useful when values are user-managed at runtime, but adds unnecessary joins for fixed domain states like `ApplicationStatus`.

## Consequences

- **Positive:** Adding or renaming enum values is a simple PHP change (plus an optional data migration), Larastan verifies enum types across the entire codebase, and migrations stay portable and reversible.
- **Negative:** Direct SQL inserts bypassing Laravel are not constrained by PostgreSQL at the column type level. All application writes go through validated requests, services, and typed Eloquent casts.
