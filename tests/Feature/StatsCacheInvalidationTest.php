<?php

declare(strict_types=1);

use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use App\Models\Application;
use App\Models\User;
use App\Services\StatsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('invalidates stats cache when creating an application', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.total', 0);

    $this->postJson('/api/v1/applications', [
        'company' => 'Acme Corp',
        'position' => 'PHP Developer',
        'source' => ApplicationSource::JustJoin->value,
        'work_mode' => WorkMode::Remote->value,
    ])->assertCreated();

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.total', 1)
        ->assertJsonPath('data.by_source.justjoin', 1)
        ->assertJsonPath('data.by_work_mode.remote', 1);
});

it('invalidates stats cache when updating an application', function (): void {
    $user = User::factory()->create();
    $application = Application::factory()->for($user)->create([
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Office,
    ]);

    Sanctum::actingAs($user);

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.by_source.justjoin', 1)
        ->assertJsonPath('data.by_work_mode.office', 1);

    $this->patchJson("/api/v1/applications/{$application->id}", [
        'source' => ApplicationSource::NoFluff->value,
        'work_mode' => WorkMode::Remote->value,
    ])->assertSuccessful();

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.by_source.justjoin', 0)
        ->assertJsonPath('data.by_source.nofluff', 1)
        ->assertJsonPath('data.by_work_mode.office', 0)
        ->assertJsonPath('data.by_work_mode.remote', 1);
});

it('invalidates stats cache when deleting an application', function (): void {
    $user = User::factory()->create();
    $application = Application::factory()->for($user)->create();

    Sanctum::actingAs($user);

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.total', 1);

    $this->deleteJson("/api/v1/applications/{$application->id}")
        ->assertNoContent();

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.total', 0);
});

it('invalidates stats cache when changing application status', function (): void {
    $user = User::factory()->create();
    $application = Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Applied,
    ]);

    Sanctum::actingAs($user);

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.by_status.applied', 1)
        ->assertJsonPath('data.interview_rate', 0);

    $this->postJson("/api/v1/applications/{$application->id}/status", [
        'status' => ApplicationStatus::Interview->value,
    ])->assertSuccessful();

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.by_status.applied', 0)
        ->assertJsonPath('data.by_status.interview', 1)
        ->assertJsonPath('data.interview_rate', 100);
});

it('does not invalidate another users stats cache', function (): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();

    $statsService = app(StatsService::class);
    $statsService->forUser($userB->id);

    expect(Cache::has($statsService->cacheKey($userB->id)))->toBeTrue();

    Sanctum::actingAs($userA);

    $this->postJson('/api/v1/applications', [
        'company' => 'Acme Corp',
        'position' => 'PHP Developer',
        'source' => ApplicationSource::LinkedIn->value,
        'work_mode' => WorkMode::Hybrid->value,
    ])->assertCreated();

    expect(Cache::has($statsService->cacheKey($userB->id)))->toBeTrue();
});
