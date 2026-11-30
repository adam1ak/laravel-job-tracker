<?php

declare(strict_types=1);

use App\Enums\ApplicationEventType;
use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use App\Models\Application;
use App\Models\ApplicationEvent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('lists paginated applications with events count', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $applications = Application::factory()
        ->count(3)
        ->for($user)
        ->create();

    ApplicationEvent::factory()
        ->count(2)
        ->for($applications[0])
        ->create();

    $response = $this->getJson('/api/v1/applications?per_page=2');

    $response
        ->assertSuccessful()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('meta.total', 3)
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonStructure([
            'data' => [
                '*' => ['id', 'company', 'position', 'source', 'work_mode', 'status', 'events_count'],
            ],
            'links',
            'meta',
        ]);
});

it('filters and sorts applications', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $matching = Application::factory()->for($user)->create([
        'company' => 'Acme Labs',
        'position' => 'Junior PHP Developer',
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Remote,
        'status' => ApplicationStatus::Applied,
    ]);

    Application::factory()->for($user)->create([
        'company' => 'Other Corp',
        'position' => 'Senior PHP Engineer',
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Remote,
        'status' => ApplicationStatus::Rejected,
    ]);

    $response = $this->getJson('/api/v1/applications?status=applied&source=justjoin&work_mode=remote&q=php&sort=company&direction=asc');

    $response
        ->assertSuccessful()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $matching->id);
});

it('rejects invalid index query parameters', function (): void {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/applications?sort=invalid_column&per_page=500')
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['sort', 'per_page']);
});

it('executes a constant number of queries when listing applications', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $applications = Application::factory()
        ->count(10)
        ->for($user)
        ->create();

    foreach ($applications as $application) {
        ApplicationEvent::factory()->count(3)->for($application)->create();
    }

    DB::flushQueryLog();
    DB::enableQueryLog();

    $this->getJson('/api/v1/applications')->assertSuccessful();

    $queriesCount = count(DB::getQueryLog());
    DB::disableQueryLog();

    expect($queriesCount)->toBeLessThanOrEqual(2);
});

it('creates an application and records a created event', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $payload = [
        'company' => 'Acme Corp',
        'position' => 'Junior Laravel Developer',
        'url' => 'https://example.com/jobs/1',
        'source' => 'justjoin',
        'salary_min' => 8000,
        'salary_max' => 11000,
        'currency' => 'PLN',
        'notes' => 'Interesting stack',
    ];

    $response = $this->postJson('/api/v1/applications', $payload);

    $response
        ->assertCreated()
        ->assertJsonPath('data.company', 'Acme Corp')
        ->assertJsonPath('data.status', 'saved')
        ->assertJsonPath('data.work_mode', 'unknown')
        ->assertJsonCount(1, 'data.events')
        ->assertJsonPath('data.events.0.type', 'created')
        ->assertJsonPath('data.events.0.to_status', 'saved');

    $this->assertDatabaseHas('applications', [
        'user_id' => $user->id,
        'company' => 'Acme Corp',
        'status' => ApplicationStatus::Saved->value,
        'work_mode' => WorkMode::Unknown->value,
    ]);

    $this->assertDatabaseHas('application_events', [
        'type' => ApplicationEventType::Created->value,
        'to_status' => ApplicationStatus::Saved->value,
    ]);
});

it('validates payload when creating an application', function (): void {
    Sanctum::actingAs(User::factory()->create());

    $this->postJson('/api/v1/applications', [
        'source' => 'invalid_portal',
        'salary_min' => 12000,
        'salary_max' => 8000,
        'status' => 'accepted',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['company', 'position', 'source', 'salary_max', 'status']);
});

it('shows a single application with ordered events', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create();

    $later = ApplicationEvent::factory()->for($application)->note('Second')->create([
        'occurred_at' => now()->subDay(),
    ]);
    $earlier = ApplicationEvent::factory()->for($application)->create([
        'occurred_at' => now()->subDays(3),
    ]);

    $this->getJson("/api/v1/applications/{$application->id}")
        ->assertSuccessful()
        ->assertJsonPath('data.id', $application->id)
        ->assertJsonPath('data.events.0.id', $earlier->id)
        ->assertJsonPath('data.events.1.id', $later->id);
});

it('returns 404 json when application does not exist', function (): void {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/applications/999999')->assertNotFound();
});

it('updates application fields without allowing status changes', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create([
        'company' => 'Old Name',
        'status' => ApplicationStatus::Saved,
        'work_mode' => WorkMode::Unknown,
    ]);

    $this->patchJson("/api/v1/applications/{$application->id}", [
        'company' => 'New Name',
        'work_mode' => 'hybrid',
        'status' => 'accepted',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.company', 'New Name')
        ->assertJsonPath('data.work_mode', 'hybrid')
        ->assertJsonPath('data.status', 'saved');

    $this->assertDatabaseHas('applications', [
        'id' => $application->id,
        'company' => 'New Name',
        'status' => ApplicationStatus::Saved->value,
    ]);
});

it('deletes an application and cascades its events', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create();
    $event = ApplicationEvent::factory()->for($application)->create();

    $this->deleteJson("/api/v1/applications/{$application->id}")
        ->assertNoContent();

    $this->assertDatabaseMissing('applications', ['id' => $application->id]);
    $this->assertDatabaseMissing('application_events', ['id' => $event->id]);
});
