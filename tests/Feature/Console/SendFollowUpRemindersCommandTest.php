<?php

declare(strict_types=1);

use App\Enums\ApplicationStatus;
use App\Jobs\SendFollowUpReminder;
use App\Mail\FollowUpReminderMail;
use App\Models\Application;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

it('dispatches reminder jobs only for due active unreminded applications', function (): void {
    Queue::fake();

    $dueApplied = Application::factory()->create([
        'status' => ApplicationStatus::Applied,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => null,
    ]);

    $overdueScreening = Application::factory()->create([
        'status' => ApplicationStatus::Screening,
        'follow_up_at' => today()->subDays(3),
        'follow_up_reminded_at' => null,
    ]);

    $dueInterview = Application::factory()->create([
        'status' => ApplicationStatus::Interview,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => null,
    ]);

    Application::factory()->create([
        'status' => ApplicationStatus::Applied,
        'follow_up_at' => today()->addDay(),
        'follow_up_reminded_at' => null,
    ]);

    Application::factory()->create([
        'status' => ApplicationStatus::Applied,
        'follow_up_at' => null,
        'follow_up_reminded_at' => null,
    ]);

    Application::factory()->create([
        'status' => ApplicationStatus::Applied,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => now()->subHour(),
    ]);

    Application::factory()->create([
        'status' => ApplicationStatus::Saved,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => null,
    ]);

    Application::factory()->create([
        'status' => ApplicationStatus::Rejected,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => null,
    ]);

    $this->artisan('applications:send-follow-up-reminders')
        ->expectsOutput('Dispatched 3 follow-up reminder(s).')
        ->assertSuccessful();

    Queue::assertPushedTimes(SendFollowUpReminder::class, 3);
    Queue::assertPushed(SendFollowUpReminder::class, fn (SendFollowUpReminder $job): bool => $job->applicationId === $dueApplied->id);
    Queue::assertPushed(SendFollowUpReminder::class, fn (SendFollowUpReminder $job): bool => $job->applicationId === $overdueScreening->id);
    Queue::assertPushed(SendFollowUpReminder::class, fn (SendFollowUpReminder $job): bool => $job->applicationId === $dueInterview->id);
});

it('does not send duplicate reminders when run twice', function (): void {
    Mail::fake();

    Application::factory()->create([
        'status' => ApplicationStatus::Applied,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => null,
    ]);

    $this->artisan('applications:send-follow-up-reminders')->assertSuccessful();
    $this->artisan('applications:send-follow-up-reminders')
        ->expectsOutput('Dispatched 0 follow-up reminder(s).')
        ->assertSuccessful();

    Mail::assertSentTimes(FollowUpReminderMail::class, 1);
});

it('dispatches nothing when no applications are due', function (): void {
    Queue::fake();

    $this->artisan('applications:send-follow-up-reminders')
        ->expectsOutput('Dispatched 0 follow-up reminder(s).')
        ->assertSuccessful();

    Queue::assertNothingPushed();
});
