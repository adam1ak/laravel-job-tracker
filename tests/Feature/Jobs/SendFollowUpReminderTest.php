<?php

declare(strict_types=1);

use App\Enums\ApplicationStatus;
use App\Jobs\SendFollowUpReminder;
use App\Mail\FollowUpReminderMail;
use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;

uses(RefreshDatabase::class);

it('sends follow-up reminder email and marks application as reminded', function (): void {
    Mail::fake();

    $user = User::factory()->create(['email' => 'candidate@example.com']);
    $application = Application::factory()->for($user)->create([
        'status' => ApplicationStatus::Applied,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => null,
    ]);

    SendFollowUpReminder::dispatch($application->id);

    Mail::assertSent(FollowUpReminderMail::class, function (FollowUpReminderMail $mail) use ($user, $application): bool {
        return $mail->hasTo($user->email)
            && $mail->application->is($application);
    });

    expect($application->fresh()->follow_up_reminded_at)->not->toBeNull();
});

it('is idempotent and does not send duplicate reminder when already reminded', function (): void {
    Mail::fake();

    $application = Application::factory()->create([
        'status' => ApplicationStatus::Screening,
        'follow_up_at' => today()->subDay(),
        'follow_up_reminded_at' => null,
    ]);

    SendFollowUpReminder::dispatch($application->id);
    $firstRemindedAt = $application->fresh()->follow_up_reminded_at;

    SendFollowUpReminder::dispatch($application->id);

    Mail::assertSentTimes(FollowUpReminderMail::class, 1);
    expect($application->fresh()->follow_up_reminded_at?->equalTo($firstRemindedAt))->toBeTrue();
});

it('does not send reminder for non-active application statuses', function (ApplicationStatus $status): void {
    Mail::fake();

    $application = Application::factory()->create([
        'status' => $status,
        'follow_up_at' => today(),
        'follow_up_reminded_at' => null,
    ]);

    SendFollowUpReminder::dispatch($application->id);

    Mail::assertNothingSent();
    expect($application->fresh()->follow_up_reminded_at)->toBeNull();
})->with([
    'saved' => ApplicationStatus::Saved,
    'offer' => ApplicationStatus::Offer,
    'accepted' => ApplicationStatus::Accepted,
    'rejected' => ApplicationStatus::Rejected,
    'withdrawn' => ApplicationStatus::Withdrawn,
]);

it('does not send reminder when follow-up date is in the future or null', function (?string $followUpAt): void {
    Mail::fake();

    $application = Application::factory()->create([
        'status' => ApplicationStatus::Interview,
        'follow_up_at' => $followUpAt,
        'follow_up_reminded_at' => null,
    ]);

    SendFollowUpReminder::dispatch($application->id);

    Mail::assertNothingSent();
    expect($application->fresh()->follow_up_reminded_at)->toBeNull();
})->with([
    'future date' => [fn (): string => today()->addDay()->toDateString()],
    'null date' => [null],
]);

it('does nothing when application no longer exists', function (): void {
    Mail::fake();

    SendFollowUpReminder::dispatch(999999);

    Mail::assertNothingSent();
});
