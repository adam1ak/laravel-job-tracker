<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\ApplicationEventType;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreApplicationNoteRequest;
use App\Http\Resources\ApplicationEventResource;
use App\Models\Application;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class StoreApplicationNoteController extends Controller
{
    public function __invoke(
        StoreApplicationNoteRequest $request,
        Application $application,
    ): JsonResponse {
        $validated = $request->validated();

        $event = $application->events()->create([
            'type' => ApplicationEventType::Note,
            'from_status' => null,
            'to_status' => null,
            'note' => $validated['note'],
            'occurred_at' => now(),
        ]);

        return (new ApplicationEventResource($event))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }
}
