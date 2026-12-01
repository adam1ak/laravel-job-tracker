<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\ApplicationStatus;
use App\Jobs\SendFollowUpReminder;
use App\Models\Application;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Collection;

class SendFollowUpRemindersCommand extends Command
{
    protected $signature = 'applications:send-follow-up-reminders';

    protected $description = 'Dispatch follow-up reminder jobs for due active applications';

    public function handle(): int
    {
        $dispatchedCount = 0;

        Application::query()
            ->select(['id'])
            ->whereIn('status', ApplicationStatus::activeForFollowUp())
            ->whereDate('follow_up_at', '<=', today())
            ->whereNull('follow_up_reminded_at')
            ->chunkById(100, function (Collection $applications) use (&$dispatchedCount): void {
                /** @var Application $application */
                foreach ($applications as $application) {
                    SendFollowUpReminder::dispatch($application->id);
                    $dispatchedCount++;
                }
            });

        $this->info("Dispatched {$dispatchedCount} follow-up reminder(s).");

        return self::SUCCESS;
    }
}
