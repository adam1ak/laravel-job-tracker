<?php

declare(strict_types=1);

use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('rejects unauthenticated access to application endpoints', function (string $method, string $uri): void {
    $application = Application::factory()->create();
    $resolvedUri = str_replace('{id}', (string) $application->id, $uri);

    $this->json($method, $resolvedUri)
        ->assertUnauthorized();
})->with([
    'index' => ['GET', '/api/v1/applications'],
    'store' => ['POST', '/api/v1/applications'],
    'show' => ['GET', '/api/v1/applications/{id}'],
    'update' => ['PATCH', '/api/v1/applications/{id}'],
    'destroy' => ['DELETE', '/api/v1/applications/{id}'],
]);

it('lists only applications belonging to the authenticated user', function (): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();

    $ownApplication = Application::factory()->for($userA)->create();
    Application::factory()->count(2)->for($userB)->create();

    Sanctum::actingAs($userA);

    $this->getJson('/api/v1/applications')
        ->assertSuccessful()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $ownApplication->id);
});

it('returns 404 when viewing another users application', function (): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();
    $otherApplication = Application::factory()->for($userB)->create();

    Sanctum::actingAs($userA);

    $this->getJson("/api/v1/applications/{$otherApplication->id}")
        ->assertNotFound();
});

it('returns 404 when updating another users application even with invalid payload', function (array $payload): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();
    $otherApplication = Application::factory()->for($userB)->create([
        'company' => 'Original Company',
    ]);

    Sanctum::actingAs($userA);

    $this->patchJson("/api/v1/applications/{$otherApplication->id}", $payload)
        ->assertNotFound();

    $this->assertDatabaseHas('applications', [
        'id' => $otherApplication->id,
        'company' => 'Original Company',
    ]);
})->with([
    'valid payload' => [['company' => 'Hacked Company']],
    'invalid payload' => [['source' => 'invalid_portal']],
]);

it('returns 404 when deleting another users application', function (): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();
    $otherApplication = Application::factory()->for($userB)->create();

    Sanctum::actingAs($userA);

    $this->deleteJson("/api/v1/applications/{$otherApplication->id}")
        ->assertNotFound();

    $this->assertDatabaseHas('applications', [
        'id' => $otherApplication->id,
    ]);
});
