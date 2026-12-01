<?php

declare(strict_types=1);

use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('rejects unauthenticated access to stats endpoint', function (): void {
    $this->getJson('/api/v1/stats')
        ->assertUnauthorized();
});

it('returns aggregated stats for the authenticated user', function (): void {
    $user = User::factory()->create();
    $otherUser = User::factory()->create();

    Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Applied,
        'source' => ApplicationSource::LinkedIn,
        'work_mode' => WorkMode::Remote,
    ]);

    Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Offer,
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Hybrid,
    ]);

    Application::factory()->count(3)->for($otherUser)->create([
        'status' => ApplicationStatus::Accepted,
    ]);

    Sanctum::actingAs($user);

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.total', 2)
        ->assertJsonPath('data.by_status.applied', 1)
        ->assertJsonPath('data.by_status.offer', 1)
        ->assertJsonPath('data.by_status.accepted', 0)
        ->assertJsonPath('data.by_source.linkedin', 1)
        ->assertJsonPath('data.by_source.justjoin', 1)
        ->assertJsonPath('data.by_work_mode.remote', 1)
        ->assertJsonPath('data.by_work_mode.hybrid', 1)
        ->assertJsonPath('data.interview_rate', 50);
});

it('serves second http request from cache without running aggregation queries', function (): void {
    $user = User::factory()->create();
    Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Interview,
    ]);

    Sanctum::actingAs($user);

    $this->getJson('/api/v1/stats')->assertSuccessful();

    DB::enableQueryLog();
    DB::flushQueryLog();

    $this->getJson('/api/v1/stats')
        ->assertSuccessful()
        ->assertJsonPath('data.total', 1)
        ->assertJsonPath('data.interview_rate', 100);

    $queries = DB::getQueryLog();
    DB::disableQueryLog();

    expect($queries)->toHaveCount(0);
});
