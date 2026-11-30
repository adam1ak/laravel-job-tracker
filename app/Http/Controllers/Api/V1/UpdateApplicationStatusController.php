<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\ApplicationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateApplicationStatusRequest;
use App\Http\Resources\ApplicationResource;
use App\Models\Application;
use App\Services\ApplicationStatusService;

class UpdateApplicationStatusController extends Controller
{
    public function __construct(
        private readonly ApplicationStatusService $statusService,
    ) {}

    public function __invoke(
        UpdateApplicationStatusRequest $request,
        Application $application,
    ): ApplicationResource {
        $validated = $request->validated();

        $application = $this->statusService->transition(
            $application,
            ApplicationStatus::from($validated['status']),
            $validated['note'] ?? null,
        );

        $application->load([
            'events' => fn ($query) => $query->orderBy('occurred_at'),
        ]);

        return new ApplicationResource($application);
    }
}
