<?php

declare(strict_types=1);

use App\Enums\ApplicationEventType;
use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use App\Models\Application;
use App\Models\User;
use App\Services\StatsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

it('computes aggregated stats and interview rate for a user', function (): void {
    $user = User::factory()->create();

    Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Applied,
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Remote,
    ]);

    Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Interview,
        'source' => ApplicationSource::NoFluff,
        'work_mode' => WorkMode::Hybrid,
    ]);

    $rejectedAfterInterview = Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Rejected,
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Remote,
    ]);

    $rejectedAfterInterview->events()->create([
        'type' => ApplicationEventType::StatusChanged,
        'from_status' => ApplicationStatus::Screening,
        'to_status' => ApplicationStatus::Interview,
        'note' => null,
        'occurred_at' => now()->subDays(2),
    ]);

    $stats = app(StatsService::class)->forUser($user->id);

    expect($stats['total'])->toBe(3);
    expect($stats['by_status'])->toMatchArray([
        'saved' => 0,
        'applied' => 1,
        'screening' => 0,
        'interview' => 1,
        'offer' => 0,
        'accepted' => 0,
        'rejected' => 1,
        'withdrawn' => 0,
    ]);
    expect($stats['by_source'])->toMatchArray([
        'justjoin' => 2,
        'nofluff' => 1,
        'pracuj' => 0,
        'linkedin' => 0,
        'other' => 0,
    ]);
    expect($stats['by_work_mode'])->toMatchArray([
        'remote' => 2,
        'hybrid' => 1,
        'office' => 0,
        'unknown' => 0,
    ]);
    expect($stats['interview_rate'])->toBe(66.67);
});

it('returns zeros and 0.0 interview rate when user has no applications', function (): void {
    $user = User::factory()->create();

    $stats = app(StatsService::class)->forUser($user->id);

    expect($stats['total'])->toBe(0);
    expect($stats['interview_rate'])->toBe(0.0);
    expect(array_sum($stats['by_status']))->toBe(0);
});

it('scopes statistics strictly to the given user', function (): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();

    Application::factory()->for($userA)->create(['status' => ApplicationStatus::Applied]);
    Application::factory()->count(4)->for($userB)->create(['status' => ApplicationStatus::Offer]);

    $stats = app(StatsService::class)->forUser($userA->id);

    expect($stats['total'])->toBe(1);
    expect($stats['by_status']['offer'])->toBe(0);
    expect($stats['interview_rate'])->toBe(0.0);
});

it('caches computed stats so the second call runs zero database queries', function (): void {
    $user = User::factory()->create();
    Application::factory()->for($user)->create(['status' => ApplicationStatus::Interview]);

    $service = app(StatsService::class);

    $first = $service->forUser($user->id);

    DB::enableQueryLog();
    DB::flushQueryLog();

    $second = $service->forUser($user->id);

    $queries = DB::getQueryLog();
    DB::disableQueryLog();

    expect($second)->toBe($first);
    expect($queries)->toHaveCount(0);
});

it('recomputes stats after cache is invalidated with forgetForUser', function (): void {
    $user = User::factory()->create();
    Application::factory()->for($user)->create(['status' => ApplicationStatus::Applied]);

    $service = app(StatsService::class);

    expect($service->forUser($user->id)['total'])->toBe(1);

    Application::factory()->for($user)->create(['status' => ApplicationStatus::Offer]);

    expect($service->forUser($user->id)['total'])->toBe(1);

    $service->forgetForUser($user->id);

    expect($service->forUser($user->id)['total'])->toBe(2);
});
