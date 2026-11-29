<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Application;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Application
 */
class ApplicationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'company' => $this->company,
            'position' => $this->position,
            'url' => $this->url,
            'source' => $this->source->value,
            'work_mode' => $this->work_mode->value,
            'salary_min' => $this->salary_min,
            'salary_max' => $this->salary_max,
            'currency' => $this->currency,
            'status' => $this->status->value,
            'applied_at' => $this->applied_at?->toDateString(),
            'follow_up_at' => $this->follow_up_at?->toDateString(),
            'follow_up_reminded_at' => $this->follow_up_reminded_at?->toIso8601String(),
            'notes' => $this->notes,
            'events_count' => $this->whenCounted('events'),
            'events' => ApplicationEventResource::collection($this->whenLoaded('events')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
