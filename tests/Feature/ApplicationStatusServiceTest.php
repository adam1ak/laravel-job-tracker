<?php

declare(strict_types=1);

use App\Enums\ApplicationEventType;
use App\Enums\ApplicationStatus;
use App\Exceptions\InvalidStatusTransitionException;
use App\Models\Application;
use App\Models\ApplicationEvent;
use App\Services\ApplicationStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('transitions status, sets applied_at when null, and records a status_changed event', function (): void {
    $application = Application::factory()->create([
        'status' => ApplicationStatus::Saved,
        'applied_at' => null,
    ]);

    $service = new ApplicationStatusService;
    $updated = $service->transition($application, ApplicationStatus::Applied, 'Sent via JustJoin');

    expect($updated->status)->toBe(ApplicationStatus::Applied)
        ->and($updated->applied_at?->toDateString())->toBe(today()->toDateString());

    $this->assertDatabaseHas('application_events', [
        'application_id' => $application->id,
        'type' => ApplicationEventType::StatusChanged->value,
        'from_status' => ApplicationStatus::Saved->value,
        'to_status' => ApplicationStatus::Applied->value,
        'note' => 'Sent via JustJoin',
    ]);
});

it('preserves an existing applied_at date when transitioning to applied', function (): void {
    $application = Application::factory()->create([
        'status' => ApplicationStatus::Saved,
        'applied_at' => '2026-10-01',
    ]);

    $service = new ApplicationStatusService;
    $updated = $service->transition($application, ApplicationStatus::Applied);

    expect($updated->status)->toBe(ApplicationStatus::Applied)
        ->and($updated->applied_at?->toDateString())->toBe('2026-10-01');
});

it('throws InvalidStatusTransitionException and creates no event for disallowed transition', function (): void {
    $application = Application::factory()->create([
        'status' => ApplicationStatus::Saved,
    ]);

    $service = new ApplicationStatusService;

    expect(fn (): Application => $service->transition($application, ApplicationStatus::Offer))
        ->toThrow(
            InvalidStatusTransitionException::class,
            "Cannot transition application status from 'saved' to 'offer'.",
        );

    expect($application->refresh()->status)->toBe(ApplicationStatus::Saved);
    $this->assertDatabaseCount('application_events', 0);
});

it('rolls back the status update when creating the event fails', function (): void {
    $application = Application::factory()->create([
        'status' => ApplicationStatus::Saved,
        'applied_at' => null,
    ]);

    ApplicationEvent::creating(function (): never {
        throw new RuntimeException('Simulated database failure');
    });

    $service = new ApplicationStatusService;

    try {
        expect(fn (): Application => $service->transition($application, ApplicationStatus::Applied))
            ->toThrow(RuntimeException::class, 'Simulated database failure');
    } finally {
        ApplicationEvent::flushEventListeners();
    }

    $application->refresh();

    expect($application->status)->toBe(ApplicationStatus::Saved)
        ->and($application->applied_at)->toBeNull();

    $this->assertDatabaseCount('application_events', 0);
});
