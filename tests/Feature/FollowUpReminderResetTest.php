<?php

declare(strict_types=1);

use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('resets follow_up_reminded_at when follow_up_at changes', function (): void {
    $user = User::factory()->create();
    $application = Application::factory()->for($user)->create([
        'follow_up_at' => '2026-12-01',
        'follow_up_reminded_at' => now()->subDay(),
    ]);

    Sanctum::actingAs($user);

    $this->patchJson("/api/v1/applications/{$application->id}", [
        'follow_up_at' => '2026-12-10',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.follow_up_at', '2026-12-10')
        ->assertJsonPath('data.follow_up_reminded_at', null);

    expect($application->fresh()->follow_up_reminded_at)->toBeNull();
});

it('resets follow_up_reminded_at when follow_up_at is cleared', function (): void {
    $user = User::factory()->create();
    $application = Application::factory()->for($user)->create([
        'follow_up_at' => '2026-12-01',
        'follow_up_reminded_at' => now()->subDay(),
    ]);

    Sanctum::actingAs($user);

    $this->patchJson("/api/v1/applications/{$application->id}", [
        'follow_up_at' => null,
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.follow_up_at', null)
        ->assertJsonPath('data.follow_up_reminded_at', null);

    expect($application->fresh()->follow_up_reminded_at)->toBeNull();
});

it('keeps follow_up_reminded_at when follow_up_at is unchanged', function (): void {
    $user = User::factory()->create();
    $remindedAt = now()->subDay()->startOfSecond();

    $application = Application::factory()->for($user)->create([
        'follow_up_at' => '2026-12-01',
        'follow_up_reminded_at' => $remindedAt,
    ]);

    Sanctum::actingAs($user);

    $this->patchJson("/api/v1/applications/{$application->id}", [
        'follow_up_at' => '2026-12-01',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.follow_up_at', '2026-12-01');

    expect($application->fresh()->follow_up_reminded_at?->equalTo($remindedAt))->toBeTrue();
});

it('keeps follow_up_reminded_at when updating unrelated fields', function (): void {
    $user = User::factory()->create();
    $remindedAt = now()->subDay()->startOfSecond();

    $application = Application::factory()->for($user)->create([
        'follow_up_at' => '2026-12-01',
        'follow_up_reminded_at' => $remindedAt,
        'notes' => 'Old note',
    ]);

    Sanctum::actingAs($user);

    $this->patchJson("/api/v1/applications/{$application->id}", [
        'notes' => 'Updated note',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.notes', 'Updated note');

    expect($application->fresh()->follow_up_reminded_at?->equalTo($remindedAt))->toBeTrue();
});
