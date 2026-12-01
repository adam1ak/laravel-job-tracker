<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ApplicationEventType;
use App\Enums\ApplicationStatus;
use App\Exceptions\InvalidStatusTransitionException;
use App\Models\Application;
use Illuminate\Support\Facades\DB;

class ApplicationStatusService
{
    public function __construct(
        private readonly StatsService $statsService = new StatsService,
    ) {}

    public function transition(
        Application $application,
        ApplicationStatus $newStatus,
        ?string $note = null,
    ): Application {
        $previousStatus = $application->status;

        if (! $previousStatus->canTransitionTo($newStatus)) {
            throw new InvalidStatusTransitionException($previousStatus, $newStatus);
        }

        $updatedApplication = DB::transaction(function () use ($application, $previousStatus, $newStatus, $note): Application {
            $attributes = [
                'status' => $newStatus,
            ];

            if ($newStatus === ApplicationStatus::Applied && $application->applied_at === null) {
                $attributes['applied_at'] = today();
            }

            $application->update($attributes);

            $application->events()->create([
                'type' => ApplicationEventType::StatusChanged,
                'from_status' => $previousStatus,
                'to_status' => $newStatus,
                'note' => $note,
                'occurred_at' => now(),
            ]);

            return $application->refresh();
        });

        $this->statsService->forgetForUser($application->user_id);

        return $updatedApplication;
    }
}
