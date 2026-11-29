<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'company' => ['required', 'string', 'max:255'],
            'position' => ['required', 'string', 'max:255'],
            'url' => ['nullable', 'url', 'max:2048'],
            'source' => ['required', Rule::enum(ApplicationSource::class)],
            'work_mode' => ['sometimes', Rule::enum(WorkMode::class)],
            'salary_min' => ['nullable', 'integer', 'min:0'],
            'salary_max' => [
                'nullable',
                'integer',
                'min:0',
                Rule::when($this->filled('salary_min'), ['gte:salary_min']),
            ],
            'currency' => ['nullable', 'string', 'size:3'],
            'status' => ['sometimes', Rule::in([ApplicationStatus::Saved->value, ApplicationStatus::Applied->value])],
            'applied_at' => ['nullable', 'date'],
            'follow_up_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ];
    }
}
