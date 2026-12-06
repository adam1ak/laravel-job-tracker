# Job Application Tracker API

[English](README.md) | **Polski**

REST API napisane w języku Laravel 13 i PHP 8.4 do służy śledzenia własnych aplikacji o pracę, historii zmian statusów, przypomnień o bieżącej aplikacji oraz statystyk użytkownika.

## Funkcjonalności

- Uwierzytelnianie tokenami Laravel Sanctum (rejestracja, logowanie z rate limitingiem, wylogowanie bieżącego urządzenia)
- Pełna izolacja danych dla konkretnego użytkownika (`404 Not Found` dla cudzych zasobów przez `ApplicationPolicy`)
- CRUD aplikacji z filtrami łączonymi (`status`, `source`, `work_mode`, `q`), sortowaniem, paginacją i ochroną przed N+1
- Maszyna stanów (`ApplicationStatus`) z transakcyjnym zapisem historii zdarzeń (`application_events`)
- Codzienne przypomnienia follow-up przetwarzane asynchronicznie przez kolejkę Redis, scheduler Laravela i Mailpit
- Statystyki użytkownika (`/api/v1/stats`) liczone agregacjami SQL (`GROUP BY` + `EXISTS`), cache'owane w Redisie z jawnym unieważnianiem
- Pipeline CI w GitHub Actions uruchamiający Laravel Pint, Larastan (poziom 8) i Pest z usługami PostgreSQL i Redis

## Stack technologiczny

| Warstwa | Technologia |
| --- | --- |
| Język | PHP 8.4 (`declare(strict_types=1)`) |
| Framework | Laravel 13 (`^13.17`) |
| Uwierzytelnianie | Laravel Sanctum (`^4.5`) |
| Baza danych | PostgreSQL 16 |
| Cache i kolejka | Redis 7 |
| Testy | Pest 4 (`^4.7`) na PHPUnit 12 |
| Analiza statyczna | Larastan 3 (`^3.15`, poziom 8) |
| Styl kodu | Laravel Pint (`^1.27`) |
| Środowisko lokalne | Docker Compose (`php-fpm`, `nginx`, `postgres`, `redis`, `queue`, `scheduler`, `mailpit`) |
| CI | GitHub Actions |

## Szybki start (Docker)

Wymagania: Docker oraz Docker Compose.

```bash
git clone https://github.com/adam1ak/laravel-job-tracker.git
cd laravel-job-tracker

cp .env.example .env
docker compose up -d --build
docker compose exec app composer install
docker compose exec app php artisan key:generate
docker compose exec app php artisan migrate --seed
```

Sprawdzenie działania aplikacji:

```bash
curl -i http://localhost/up
```

Dostępne usługi lokalne:

- API / Aplikacja (Nginx): `http://localhost` (port można zmienić przez `APP_PORT` w `.env`)
- Panel Mailpit (przechwycone maile z przypomnieniami): `http://localhost:8025`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

## Dokumentacja API (`/api/v1`)

Wszystkie endpointy przyjmują i zwracają JSON (`Accept: application/json`). Endpointy chronione wymagają nagłówka `Authorization: Bearer <token>`.

| Metoda | Ścieżka | Opis | Auth |
| --- | --- | --- | --- |
| `POST` | `/api/v1/register` | Rejestracja użytkownika i wydanie tokena Sanctum | Nie |
| `POST` | `/api/v1/login` | Logowanie i wydanie tokena (`throttle:login`: 5/min na `email\|ip`) | Nie |
| `POST` | `/api/v1/logout` | Unieważnienie bieżącego tokena | Tak |
| `GET` | `/api/v1/applications` | Lista własnych aplikacji (filtry: `status`, `source`, `work_mode`, `q`; `sort`, `direction`, `per_page`, `page`) | Tak |
| `POST` | `/api/v1/applications` | Utworzenie aplikacji i początkowego eventu `created` | Tak |
| `GET` | `/api/v1/applications/{id}` | Szczegóły aplikacji wraz z uporządkowaną historią eventów | Tak |
| `PATCH` | `/api/v1/applications/{id}` | Edycja metadanych (zmiana statusu jest tu ignorowana) | Tak |
| `DELETE` | `/api/v1/applications/{id}` | Usunięcie aplikacji wraz z kaskadowym usunięciem eventów | Tak |
| `POST` | `/api/v1/applications/{id}/status` | Zmiana statusu wg maszyny stanów i zapis eventu `status_changed` | Tak |
| `POST` | `/api/v1/applications/{id}/notes` | Dodanie eventu notatki (`note`) do aplikacji | Tak |
| `GET` | `/api/v1/stats` | Zagregowane statystyki użytkownika (cache w Redisie) | Tak |

### Przykładowy przepływ `curl`

Rejestracja użytkownika i zapisanie tokena z odpowiedzi JSON:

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

export TOKEN="<wklej-token-z-odpowiedzi>"
```

Utworzenie aplikacji:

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

Zmiana statusu (`saved` -> `applied`):

```bash
curl -s -X POST http://localhost/api/v1/applications/1/status \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "status": "applied",
    "note": "Wysłane CV przez JustJoin"
  }'
```

Filtrowanie i paginacja aplikacji:

```bash
curl -s "http://localhost/api/v1/applications?status=applied&work_mode=remote&q=php&sort=company&direction=asc&per_page=10" \
  -H "Accept: application/json" \
  -H "Authorization: Bearer $TOKEN"
```

Pobranie statystyk z cache:

```bash
curl -s http://localhost/api/v1/stats \
  -H "Accept: application/json" \
  -H "Authorization: Bearer $TOKEN"
```

## Zadania w tle i przypomnienia follow-up

- Kontener `scheduler` uruchamia `php artisan schedule:work` i codziennie o `09:00` wywołuje komendę `applications:send-follow-up-reminders` (`withoutOverlapping()`).
- Komenda wyszukuje aktywne aplikacje (`applied`, `screening`, `interview`) z `follow_up_at <= dziś` oraz `follow_up_reminded_at IS NULL` i dispatchuje joby `SendFollowUpReminder` na kolejkę Redis.
- Kontener `queue` uruchamia `php artisan queue:work --tries=3 --timeout=90`, wysyła mail `FollowUpReminderMail` do Mailpit (`http://localhost:8025`) i zapisuje `follow_up_reminded_at` (idempotencja).
- Zmiana `follow_up_at` przez `PATCH /api/v1/applications/{id}` automatycznie zeruje `follow_up_reminded_at` na `null`.

Ręczne wywołanie przypomnień w trakcie developmentu:

```bash
docker compose exec app php artisan applications:send-follow-up-reminders
```

## Schemat bazy danych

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

## Jakość kodu i testy

Pełny pakiet weryfikacji (testy Pest + Pint lint + Larastan poziom 8):

```bash
docker compose exec app composer check
```

Pojedyncze komendy:

```bash
docker compose exec app composer test      # Testy Pest
docker compose exec app composer lint      # Sprawdzenie stylu Laravel Pint (bez zapisu)
docker compose exec app composer format    # Automatyczne formatowanie Laravel Pint
docker compose exec app composer analyse   # Analiza statyczna Larastan (poziom 8)
```

### Dlaczego Larastan na poziomie 8?

Plik `phpstan.neon` wymusza **poziom 8** dla katalogów `app/`, `bootstrap/`, `config/`, `database/` i `routes/`. Poziom 8 pilnuje jawnych typów parametrów, wartości zwracanych, tablic i generyków, sprawdza wszystkie warianty typów unii oraz bezpieczeństwo `null` (null safety), bez wymuszania nadmiarowych adnotacji `@var` dla typów `mixed` (poziom 9+).

## Decyzje architektoniczne (ADR)

Kluczowe decyzje projektowe są udokumentowane (po angielsku) w katalogu `docs/decisions/`:

- [0001: Use Laravel Sanctum Personal Access Tokens for API Authentication](docs/decisions/0001-sanctum-token-authentication.md)
- [0002: Return 404 Not Found for Unauthorized Access to Another User's Application](docs/decisions/0002-return-404-for-unauthorized-resources.md)
- [0003: Encapsulate Status Transitions and Audit Events in a Service Class](docs/decisions/0003-status-transitions-in-service-layer.md)
- [0004: Store PHP Backed Enums as String Columns in PostgreSQL](docs/decisions/0004-backed-enums-stored-as-strings.md)
- [0005: Cache User Statistics in Redis with TTL and Explicit Invalidation](docs/decisions/0005-explicit-stats-cache-invalidation.md)
