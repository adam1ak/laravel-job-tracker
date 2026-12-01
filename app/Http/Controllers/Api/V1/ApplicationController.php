<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\ApplicationEventType;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use App\Http\Controllers\Controller;
use App\Http\Requests\IndexApplicationRequest;
use App\Http\Requests\StoreApplicationRequest;
use App\Http\Requests\UpdateApplicationRequest;
use App\Http\Resources\ApplicationResource;
use App\Models\Application;
use App\Models\User;
use App\Services\StatsService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ApplicationController extends Controller
{
    public function __construct(
        private readonly StatsService $statsService,
    ) {}

    public function index(IndexApplicationRequest $request): AnonymousResourceCollection
    {
        $validated = $request->validated();

        /** @var User $user */
        $user = $request->user();

        $sort = $validated['sort'] ?? 'created_at';
        $direction = $validated['direction'] ?? 'desc';
        $perPage = isset($validated['per_page']) ? (int) $validated['per_page'] : 15;

        $applications = $user->applications()
            ->withCount('events')
            ->when(
                isset($validated['status']),
                fn (Builder $query): Builder => $query->where('status', $validated['status']),
            )
            ->when(
                isset($validated['source']),
                fn (Builder $query): Builder => $query->where('source', $validated['source']),
            )
            ->when(
                isset($validated['work_mode']),
                fn (Builder $query): Builder => $query->where('work_mode', $validated['work_mode']),
            )
            ->when(
                isset($validated['q']),
                function (Builder $query) use ($validated): void {
                    $search = '%'.$validated['q'].'%';

                    $query->where(function (Builder $subQuery) use ($search): void {
                        $subQuery
                            ->whereLike('company', $search)
                            ->orWhereLike('position', $search);
                    });
                },
            )
            ->orderBy($sort, $direction)
            ->paginate($perPage);

        return ApplicationResource::collection($applications);
    }

    public function store(StoreApplicationRequest $request): JsonResponse
    {
        $validated = $request->validated();

        /** @var User $user */
        $user = $request->user();

        $status = isset($validated['status'])
            ? ApplicationStatus::from($validated['status'])
            : ApplicationStatus::Saved;

        $workMode = isset($validated['work_mode'])
            ? WorkMode::from($validated['work_mode'])
            : WorkMode::Unknown;

        $application = DB::transaction(function () use ($validated, $user, $status, $workMode): Application {
            $application = $user->applications()->create([
                ...$validated,
                'status' => $status,
                'work_mode' => $workMode,
            ]);

            $application->events()->create([
                'type' => ApplicationEventType::Created,
                'from_status' => null,
                'to_status' => $status,
                'note' => null,
                'occurred_at' => now(),
            ]);

            return $application;
        });

        $this->statsService->forgetForUser($user->id);

        $application->load('events');

        return (new ApplicationResource($application))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Application $application): ApplicationResource
    {
        Gate::authorize('view', $application);

        $application->load([
            'events' => fn ($query) => $query->orderBy('occurred_at'),
        ]);

        return new ApplicationResource($application);
    }

    public function update(UpdateApplicationRequest $request, Application $application): ApplicationResource
    {
        $previousFollowUpAt = $application->follow_up_at?->toDateString();

        $application->fill($request->validated());

        if ($application->follow_up_at?->toDateString() !== $previousFollowUpAt) {
            $application->follow_up_reminded_at = null;
        }

        $application->save();

        $this->statsService->forgetForUser($application->user_id);

        return new ApplicationResource($application);
    }

    public function destroy(Application $application): Response
    {
        Gate::authorize('delete', $application);

        $application->delete();

        $this->statsService->forgetForUser($application->user_id);

        return response()->noContent();
    }
}
