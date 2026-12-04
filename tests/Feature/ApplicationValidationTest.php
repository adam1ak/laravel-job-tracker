<?php

declare(strict_types=1);

use App\Enums\ApplicationEventType;
use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('rejects edge-case invalid payloads when creating an application', function (
    array $overrides,
    array $expectedErrors,
): void {
    Sanctum::actingAs(User::factory()->create());

    $validPayload = [
        'company' => 'Acme Corp',
        'position' => 'Junior PHP Developer',
        'source' => ApplicationSource::JustJoin->value,
    ];

    $this->postJson('/api/v1/applications', [...$validPayload, ...$overrides])
        ->assertUnprocessable()
        ->assertJsonValidationErrors($expectedErrors);

    $this->assertDatabaseCount('applications', 0);
})->with([
    'company exceeds max length' => [['company' => str_repeat('a', 256)], ['company']],
    'position exceeds max length' => [['position' => str_repeat('a', 256)], ['position']],
    'invalid url format' => [['url' => 'not-a-valid-url'], ['url']],
    'url exceeds max length' => [['url' => 'https://example.com/'.str_repeat('a', 2030)], ['url']],
    'invalid work_mode enum' => [['work_mode' => 'spaceship'], ['work_mode']],
    'negative salary_min' => [['salary_min' => -1], ['salary_min']],
    'negative salary_max' => [['salary_max' => -1], ['salary_max']],
    'non-integer salary_min' => [['salary_min' => 'ten-thousand'], ['salary_min']],
    'currency too short' => [['currency' => 'PL'], ['currency']],
    'currency too long' => [['currency' => 'PLNN'], ['currency']],
    'status outside allowed initial values' => [['status' => ApplicationStatus::Screening->value], ['status']],
    'invalid applied_at date' => [['applied_at' => 'not-a-date'], ['applied_at']],
    'invalid follow_up_at date' => [['follow_up_at' => '2026-99-99'], ['follow_up_at']],
]);

it('accepts valid boundary values when creating an application', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $this->postJson('/api/v1/applications', [
        'company' => str_repeat('C', 255),
        'position' => str_repeat('P', 255),
        'source' => ApplicationSource::NoFluff->value,
        'work_mode' => WorkMode::Remote->value,
        'salary_min' => 0,
        'salary_max' => 0,
        'currency' => 'PLN',
        'status' => ApplicationStatus::Applied->value,
    ])
        ->assertCreated()
        ->assertJsonPath('data.status', ApplicationStatus::Applied->value)
        ->assertJsonPath('data.salary_min', 0)
        ->assertJsonPath('data.salary_max', 0)
        ->assertJsonPath('data.events.0.type', ApplicationEventType::Created->value)
        ->assertJsonPath('data.events.0.to_status', ApplicationStatus::Applied->value);

    $this->assertDatabaseHas('applications', [
        'user_id' => $user->id,
        'status' => ApplicationStatus::Applied->value,
        'salary_min' => 0,
        'salary_max' => 0,
    ]);
});

it('rejects invalid payloads when updating an application', function (
    array $payload,
    array $expectedErrors,
): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create([
        'company' => 'Original Company',
        'position' => 'Original Position',
    ]);

    $this->patchJson("/api/v1/applications/{$application->id}", $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors($expectedErrors);

    $this->assertDatabaseHas('applications', [
        'id' => $application->id,
        'company' => 'Original Company',
        'position' => 'Original Position',
    ]);
})->with([
    'empty company' => [['company' => ''], ['company']],
    'company exceeds max length' => [['company' => str_repeat('a', 256)], ['company']],
    'empty position' => [['position' => ''], ['position']],
    'position exceeds max length' => [['position' => str_repeat('a', 256)], ['position']],
    'invalid url' => [['url' => 'not-a-url'], ['url']],
    'invalid source' => [['source' => 'unknown_board'], ['source']],
    'null source' => [['source' => null], ['source']],
    'invalid work_mode' => [['work_mode' => 'orbital'], ['work_mode']],
    'null work_mode' => [['work_mode' => null], ['work_mode']],
    'negative salary_min' => [['salary_min' => -100], ['salary_min']],
    'salary_max lower than salary_min' => [['salary_min' => 10000, 'salary_max' => 9000], ['salary_max']],
    'currency wrong size' => [['currency' => 'EURO'], ['currency']],
    'invalid applied_at date' => [['applied_at' => 'yesterday-ish'], ['applied_at']],
    'invalid follow_up_at date' => [['follow_up_at' => '2026-13-40'], ['follow_up_at']],
]);

it('allows clearing nullable fields when updating an application', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create([
        'url' => 'https://example.com/offer',
        'salary_min' => 8000,
        'salary_max' => 12000,
        'currency' => 'PLN',
        'notes' => 'Initial notes',
    ]);

    $this->patchJson("/api/v1/applications/{$application->id}", [
        'url' => null,
        'salary_min' => null,
        'salary_max' => null,
        'currency' => null,
        'notes' => null,
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.url', null)
        ->assertJsonPath('data.salary_min', null)
        ->assertJsonPath('data.salary_max', null)
        ->assertJsonPath('data.currency', null)
        ->assertJsonPath('data.notes', null);

    $this->assertDatabaseHas('applications', [
        'id' => $application->id,
        'url' => null,
        'salary_min' => null,
        'salary_max' => null,
        'currency' => null,
        'notes' => null,
    ]);
});

it('rejects invalid index query parameters for every filter and pagination rule', function (
    array $query,
    array $expectedErrors,
): void {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/applications?'.http_build_query($query))
        ->assertUnprocessable()
        ->assertJsonValidationErrors($expectedErrors);
})->with([
    'invalid status' => [['status' => 'hired'], ['status']],
    'invalid source' => [['source' => 'olx'], ['source']],
    'invalid work_mode' => [['work_mode' => 'beach'], ['work_mode']],
    'invalid direction' => [['direction' => 'sideways'], ['direction']],
    'per_page zero' => [['per_page' => 0], ['per_page']],
    'per_page negative' => [['per_page' => -5], ['per_page']],
    'per_page above max' => [['per_page' => 101], ['per_page']],
    'per_page non-integer' => [['per_page' => 'many'], ['per_page']],
    'search query exceeds max length' => [['q' => str_repeat('x', 256)], ['q']],
]);

it('rejects invalid status transition payloads', function (
    array $payload,
    array $expectedErrors,
): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Saved,
    ]);

    $this->postJson("/api/v1/applications/{$application->id}/status", $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors($expectedErrors);
})->with([
    'missing status' => [[], ['status']],
    'non-string note' => [['status' => ApplicationStatus::Applied->value, 'note' => ['invalid']], ['note']],
]);
