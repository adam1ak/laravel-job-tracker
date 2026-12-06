# Job Application Tracker API

**English** | [Polski](README.pl.md)

REST API built with Laravel 13 and PHP 8.4 for tracking job applications, status transition history, follow-up reminders, and user statistics.

## Features

- Token-based authentication with Laravel Sanctum (register, login with rate limiting, per-device logout)
- Strict per-user data isolation (`404 Not Found` for unauthorized resources via `ApplicationPolicy`)
- Application CRUD with combined filtering (`status`, `source`, `work_mode`, `q`), sorting, pagination, and N+1 prevention
- Explicit status state machine (`ApplicationStatus`) with transactional audit history (`application_events`)
- Daily follow-up reminders processed asynchronously via Redis queue, Laravel scheduler, and Mailpit
- User statistics (`/api/v1/stats`) using SQL aggregations (`GROUP BY` + `EXISTS`) cached in Redis with explicit invalidation
- Automated CI pipeline running Laravel Pint, Larastan (level 8), and Pest against PostgreSQL and Redis

## Tech Stack

| Layer | Technology |
| --- | --- |
| Language | PHP 8.4 (`declare(strict_types=1)`) |
| Framework | Laravel 13 (`^13.17`) |
| Authentication | Laravel Sanctum (`^4.5`) |
| Database | PostgreSQL 16 |
| Cache and Queue | Redis 7 |
| Testing | Pest 4 (`^4.7`) on PHPUnit 12 |
| Static Analysis | Larastan 3 (`^3.15`, level 8) |
| Code Style | Laravel Pint (`^1.27`) |
| Local Environment | Docker Compose (`php-fpm`, `nginx`, `postgres`, `redis`, `queue`, `scheduler`, `mailpit`) |
| CI | GitHub Actions |

## Quick Start (Docker)

Prerequisites: Docker and Docker Compose.

```bash
git clone https://github.com/adam1ak/laravel-job-tracker.git
cd laravel-job-tracker

cp .env.example .env
docker compose up -d --build
docker compose exec app composer install
docker compose exec app php artisan key:generate
docker compose exec app php artisan migrate --seed
```

Verify that the application is running:

```bash
curl -i http://localhost/up
```

Available local services:

- API / App (Nginx): `http://localhost` (override port with `APP_PORT` in `.env`)
- Mailpit dashboard (captured reminder emails): `http://localhost:8025`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

## API Reference (`/api/v1`)

All endpoints accept and return JSON (`Accept: application/json`). Protected endpoints require `Authorization: Bearer <token>`.

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| `POST` | `/api/v1/register` | Register a user and issue a Sanctum token | No |
| `POST` | `/api/v1/login` | Authenticate and issue a token (`throttle:login`: 5/min per `email\|ip`) | No |
| `POST` | `/api/v1/logout` | Revoke the current access token | Yes |
| `GET` | `/api/v1/applications` | List own applications (filters: `status`, `source`, `work_mode`, `q`; `sort`, `direction`, `per_page`, `page`) | Yes |
| `POST` | `/api/v1/applications` | Create an application and initial `created` event | Yes |
| `GET` | `/api/v1/applications/{id}` | Show application details with ordered event history | Yes |
| `PATCH` | `/api/v1/applications/{id}` | Update metadata fields (status changes are ignored here) | Yes |
| `DELETE` | `/api/v1/applications/{id}` | Delete an application and cascade its events | Yes |
| `POST` | `/api/v1/applications/{id}/status` | Transition status via state machine and record `status_changed` event | Yes |
| `POST` | `/api/v1/applications/{id}/notes` | Add a `note` event to an application | Yes |
| `GET` | `/api/v1/stats` | Aggregated user statistics (cached in Redis) | Yes |

### Example `curl` Workflow

Register a user and copy the `token` field from the JSON response:

```bash
curl -s -X POST http://localhost/api/v1/register \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Jane Doe",
    "email": "jane@example.com",
    "password": "password123",
    "password_confirmation": "password123",
    "device_name": "cli"
  }'

export TOKEN="<paste-token-from-response>"
```

Create an application:

```bash
curl -s -X POST http://localhost/api/v1/applications \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "company": "Acme Labs",
    "position": "Junior PHP Developer",
    "source": "justjoin",
    "work_mode": "remote",
    "salary_min": 9000,
    "salary_max": 12000,
    "currency": "PLN",
    "follow_up_at": "2026-12-10"
  }'
```

Transition status (`saved` -> `applied`):

```bash
curl -s -X POST http://localhost/api/v1/applications/1/status \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "status": "applied",
    "note": "Submitted CV via JustJoin"
  }'
```

Filter and paginate applications:

```bash
curl -s "http://localhost/api/v1/applications?status=applied&work_mode=remote&q=php&sort=company&direction=asc&per_page=10" \
  -H "Accept: application/json" \
  -H "Authorization: Bearer $TOKEN"
```

Fetch cached statistics:

```bash
curl -s http://localhost/api/v1/stats \
  -H "Accept: application/json" \
  -H "Authorization: Bearer $TOKEN"
```

## Background Jobs and Follow-Up Reminders

- The `scheduler` container runs `php artisan schedule:work` and triggers `applications:send-follow-up-reminders` daily at `09:00` (`withoutOverlapping()`).
- The command selects active applications (`applied`, `screening`, `interview`) where `follow_up_at <= today` and `follow_up_reminded_at IS NULL`, and dispatches `SendFollowUpReminder` jobs onto the Redis queue.
- The `queue` container runs `php artisan queue:work --tries=3 --timeout=90`, sends `FollowUpReminderMail` to Mailpit (`http://localhost:8025`), and stamps `follow_up_reminded_at` for idempotency.
- Updating `follow_up_at` via `PATCH /api/v1/applications/{id}` automatically resets `follow_up_reminded_at` to `null`.

To trigger reminders manually during development:

```bash
docker compose exec app php artisan applications:send-follow-up-reminders
```

## Database Schema

```mermaid
erDiagram
    users ||--o{ applications : owns
    applications ||--o{ application_events : has

    users {
        bigint id PK
        string name
        string email UK
        string password
        timestamp created_at
        timestamp updated_at
    }

    applications {
        bigint id PK
        bigint user_id FK
        string company
        string position
        string url
        string source
        string work_mode
        int salary_min
        int salary_max
        string currency
        string status
        date applied_at
        date follow_up_at
        timestamp follow_up_reminded_at
        text notes
        timestamp created_at
        timestamp updated_at
    }

    application_events {
        bigint id PK
        bigint application_id FK
        string type
        string from_status
        string to_status
        text note
        timestamp occurred_at
        timestamp created_at
        timestamp updated_at
    }
```

## Quality Checks and Testing

Run the full verification suite (Pest tests + Pint lint + Larastan level 8):

```bash
docker compose exec app composer check
```

Individual commands:

```bash
docker compose exec app composer test      # Pest test suite
docker compose exec app composer lint      # Laravel Pint check (read-only)
docker compose exec app composer format    # Laravel Pint auto-fix
docker compose exec app composer analyse   # Larastan static analysis (level 8)
```

### Why Larastan Level 8?

`phpstan.neon` enforces **level 8** across `app/`, `bootstrap/`, `config/`, `database/`, and `routes/`. Level 8 enforces explicit parameter, return, array, and generic types, validates all branches of union types, and checks null safety without requiring noisy `@var` annotations for mixed-type boundaries (level 9+).

## Architecture Decision Records (ADRs)

Key design decisions are documented in `docs/decisions/`:

- [0001: Use Laravel Sanctum Personal Access Tokens for API Authentication](docs/decisions/0001-sanctum-token-authentication.md)
- [0002: Return 404 Not Found for Unauthorized Access to Another User's Application](docs/decisions/0002-return-404-for-unauthorized-resources.md)
- [0003: Encapsulate Status Transitions and Audit Events in a Service Class](docs/decisions/0003-status-transitions-in-service-layer.md)
- [0004: Store PHP Backed Enums as String Columns in PostgreSQL](docs/decisions/0004-backed-enums-stored-as-strings.md)
- [0005: Cache User Statistics in Redis with TTL and Explicit Invalidation](docs/decisions/0005-explicit-stats-cache-invalidation.md)
