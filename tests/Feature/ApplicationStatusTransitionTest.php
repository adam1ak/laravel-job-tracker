<?php

declare(strict_types=1);

use App\Enums\ApplicationEventType;
use App\Enums\ApplicationStatus;
use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('transitions application status through HTTP for every allowed transition', function (
    ApplicationStatus $from,
    ApplicationStatus $to,
): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create([
        'status' => $from,
        'applied_at' => null,
    ]);

    $response = $this->postJson("/api/v1/applications/{$application->id}/status", [
        'status' => $to->value,
        'note' => 'Moved forward',
    ]);

    $response
        ->assertSuccessful()
        ->assertJsonPath('data.status', $to->value)
        ->assertJsonCount(1, 'data.events')
        ->assertJsonPath('data.events.0.type', ApplicationEventType::StatusChanged->value)
        ->assertJsonPath('data.events.0.from_status', $from->value)
        ->assertJsonPath('data.events.0.to_status', $to->value)
        ->assertJsonPath('data.events.0.note', 'Moved forward');

    if ($to === ApplicationStatus::Applied) {
        $response->assertJsonPath('data.applied_at', today()->toDateString());
    }

    $this->assertDatabaseHas('application_events', [
        'application_id' => $application->id,
        'type' => ApplicationEventType::StatusChanged->value,
        'from_status' => $from->value,
        'to_status' => $to->value,
    ]);
})->with([
    'saved -> applied' => [ApplicationStatus::Saved, ApplicationStatus::Applied],
    'saved -> withdrawn' => [ApplicationStatus::Saved, ApplicationStatus::Withdrawn],
    'applied -> screening' => [ApplicationStatus::Applied, ApplicationStatus::Screening],
    'applied -> interview' => [ApplicationStatus::Applied, ApplicationStatus::Interview],
    'applied -> rejected' => [ApplicationStatus::Applied, ApplicationStatus::Rejected],
    'applied -> withdrawn' => [ApplicationStatus::Applied, ApplicationStatus::Withdrawn],
    'screening -> interview' => [ApplicationStatus::Screening, ApplicationStatus::Interview],
    'screening -> rejected' => [ApplicationStatus::Screening, ApplicationStatus::Rejected],
    'screening -> withdrawn' => [ApplicationStatus::Screening, ApplicationStatus::Withdrawn],
    'interview -> offer' => [ApplicationStatus::Interview, ApplicationStatus::Offer],
    'interview -> rejected' => [ApplicationStatus::Interview, ApplicationStatus::Rejected],
    'interview -> withdrawn' => [ApplicationStatus::Interview, ApplicationStatus::Withdrawn],
    'offer -> accepted' => [ApplicationStatus::Offer, ApplicationStatus::Accepted],
    'offer -> rejected' => [ApplicationStatus::Offer, ApplicationStatus::Rejected],
    'offer -> withdrawn' => [ApplicationStatus::Offer, ApplicationStatus::Withdrawn],
]);

it('returns 422 and creates no event for disallowed status transitions', function (
    ApplicationStatus $from,
    ApplicationStatus $to,
): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create([
        'status' => $from,
    ]);

    $this->postJson("/api/v1/applications/{$application->id}/status", [
        'status' => $to->value,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['status']);

    expect($application->refresh()->status)->toBe($from);
    $this->assertDatabaseCount('application_events', 0);
})->with([
    'saved -> offer (skip)' => [ApplicationStatus::Saved, ApplicationStatus::Offer],
    'interview -> applied (backward)' => [ApplicationStatus::Interview, ApplicationStatus::Applied],
    'applied -> applied (same status)' => [ApplicationStatus::Applied, ApplicationStatus::Applied],
    'accepted -> rejected (terminal)' => [ApplicationStatus::Accepted, ApplicationStatus::Rejected],
    'rejected -> applied (terminal)' => [ApplicationStatus::Rejected, ApplicationStatus::Applied],
    'withdrawn -> applied (terminal)' => [ApplicationStatus::Withdrawn, ApplicationStatus::Applied],
]);

it('validates the status transition payload', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create();

    $this->postJson("/api/v1/applications/{$application->id}/status", [
        'status' => 'invalid_status',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['status']);
});

it('rejects unauthenticated status transitions', function (): void {
    $application = Application::factory()->create();

    $this->postJson("/api/v1/applications/{$application->id}/status", [
        'status' => ApplicationStatus::Applied->value,
    ])->assertUnauthorized();
});

it('returns 404 when transitioning another users application', function (array $payload): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();
    $otherApplication = Application::factory()->for($userB)->create([
        'status' => ApplicationStatus::Saved,
    ]);

    Sanctum::actingAs($userA);

    $this->postJson("/api/v1/applications/{$otherApplication->id}/status", $payload)
        ->assertNotFound();

    expect($otherApplication->refresh()->status)->toBe(ApplicationStatus::Saved);
    $this->assertDatabaseCount('application_events', 0);
})->with([
    'valid status' => [['status' => ApplicationStatus::Applied->value]],
    'invalid status' => [['status' => 'invalid_status']],
]);
