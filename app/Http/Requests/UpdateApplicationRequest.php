<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\ApplicationSource;
use App\Enums\WorkMode;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class UpdateApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('update', $this->route('application'));

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'company' => ['sometimes', 'required', 'string', 'max:255'],
            'position' => ['sometimes', 'required', 'string', 'max:255'],
            'url' => ['sometimes', 'nullable', 'url', 'max:2048'],
            'source' => ['sometimes', 'required', Rule::enum(ApplicationSource::class)],
            'work_mode' => ['sometimes', 'required', Rule::enum(WorkMode::class)],
            'salary_min' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'salary_max' => [
                'sometimes',
                'nullable',
                'integer',
                'min:0',
                Rule::when($this->filled('salary_min'), ['gte:salary_min']),
            ],
            'currency' => ['sometimes', 'nullable', 'string', 'size:3'],
            'applied_at' => ['sometimes', 'nullable', 'date'],
            'follow_up_at' => ['sometimes', 'nullable', 'date'],
            'notes' => ['sometimes', 'nullable', 'string'],
        ];
    }
}
