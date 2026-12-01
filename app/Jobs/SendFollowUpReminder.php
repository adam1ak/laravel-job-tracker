<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Mail\FollowUpReminderMail;
use App\Models\Application;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class SendFollowUpReminder implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(
        public readonly int $applicationId,
    ) {}

    /**
     * @return list<int>
     */
    public function backoff(): array
    {
        return [10, 60, 300];
    }

    public function handle(): void
    {
        $application = Application::query()
            ->with('user')
            ->find($this->applicationId);

        if ($application === null) {
            return;
        }

        if ($application->follow_up_reminded_at !== null) {
            return;
        }

        if (! $application->status->isActiveForFollowUp()) {
            return;
        }

        if ($application->follow_up_at === null || $application->follow_up_at->isAfter(today())) {
            return;
        }

        Mail::to($application->user)->send(new FollowUpReminderMail($application));

        $application->update([
            'follow_up_reminded_at' => now(),
        ]);
    }

    public function failed(?Throwable $exception): void
    {
        Log::error('Failed to send follow-up reminder.', [
            'application_id' => $this->applicationId,
            'exception' => $exception?->getMessage(),
        ]);
    }
}
