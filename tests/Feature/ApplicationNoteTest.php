<?php

declare(strict_types=1);

use App\Enums\ApplicationEventType;
use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('creates a note event for an application', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create();

    $response = $this->postJson("/api/v1/applications/{$application->id}/notes", [
        'note' => 'Technical interview scheduled for Thursday at 10:00.',
    ]);

    $response
        ->assertCreated()
        ->assertJsonStructure([
            'data' => ['id', 'type', 'from_status', 'to_status', 'note', 'occurred_at', 'created_at'],
        ])
        ->assertJsonPath('data.type', ApplicationEventType::Note->value)
        ->assertJsonPath('data.from_status', null)
        ->assertJsonPath('data.to_status', null)
        ->assertJsonPath('data.note', 'Technical interview scheduled for Thursday at 10:00.');

    $this->assertDatabaseHas('application_events', [
        'application_id' => $application->id,
        'type' => ApplicationEventType::Note->value,
        'from_status' => null,
        'to_status' => null,
        'note' => 'Technical interview scheduled for Thursday at 10:00.',
    ]);
});

it('validates the note payload', function (array $payload): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $application = Application::factory()->for($user)->create();

    $this->postJson("/api/v1/applications/{$application->id}/notes", $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['note']);

    $this->assertDatabaseCount('application_events', 0);
})->with([
    'missing note' => [[]],
    'empty note' => [['note' => '']],
    'whitespace only' => [['note' => '   ']],
    'exceeds max length' => [['note' => str_repeat('a', 5001)]],
]);

it('rejects unauthenticated requests when adding a note', function (): void {
    $application = Application::factory()->create();

    $this->postJson("/api/v1/applications/{$application->id}/notes", [
        'note' => 'Unauthorized note',
    ])->assertUnauthorized();
});

it('returns 404 when adding a note to another users application', function (array $payload): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();
    $otherApplication = Application::factory()->for($userB)->create();

    Sanctum::actingAs($userA);

    $this->postJson("/api/v1/applications/{$otherApplication->id}/notes", $payload)
        ->assertNotFound();

    $this->assertDatabaseCount('application_events', 0);
})->with([
    'valid note' => [['note' => 'Hacked note']],
    'invalid note' => [['note' => '']],
]);
