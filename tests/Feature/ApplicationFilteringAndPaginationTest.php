<?php

declare(strict_types=1);

use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use App\Models\Application;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

it('applies all combined filters simultaneously using logical AND', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $matching = Application::factory()->for($user)->create([
        'company' => 'Acme Laravel Studio',
        'position' => 'Junior PHP Developer',
        'status' => ApplicationStatus::Applied,
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Remote,
    ]);

    Application::factory()->for($user)->create([
        'company' => 'Acme Laravel Studio',
        'position' => 'Junior PHP Developer',
        'status' => ApplicationStatus::Screening,
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Remote,
    ]);

    Application::factory()->for($user)->create([
        'company' => 'Acme Laravel Studio',
        'position' => 'Junior PHP Developer',
        'status' => ApplicationStatus::Applied,
        'source' => ApplicationSource::LinkedIn,
        'work_mode' => WorkMode::Remote,
    ]);

    Application::factory()->for($user)->create([
        'company' => 'Acme Laravel Studio',
        'position' => 'Junior PHP Developer',
        'status' => ApplicationStatus::Applied,
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Hybrid,
    ]);

    Application::factory()->for($user)->create([
        'company' => 'Python House',
        'position' => 'FastAPI Developer',
        'status' => ApplicationStatus::Applied,
        'source' => ApplicationSource::JustJoin,
        'work_mode' => WorkMode::Remote,
    ]);

    $this->getJson('/api/v1/applications?status=applied&source=justjoin&work_mode=remote&q=laravel')
        ->assertSuccessful()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $matching->id);
});

it('matches search query case-insensitively on company or position without leaking status or user scope', function (): void {
    $userA = User::factory()->create();
    $userB = User::factory()->create();
    Sanctum::actingAs($userA);

    $matchedByCompany = Application::factory()->for($userA)->create([
        'company' => 'Laravel House',
        'position' => 'Backend Developer',
        'status' => ApplicationStatus::Applied,
    ]);

    $matchedByPosition = Application::factory()->for($userA)->create([
        'company' => 'Beta Corp',
        'position' => 'Junior Laravel Engineer',
        'status' => ApplicationStatus::Applied,
    ]);

    Application::factory()->for($userA)->create([
        'company' => 'Gamma Corp',
        'position' => 'Senior Laravel Engineer',
        'status' => ApplicationStatus::Rejected,
    ]);

    Application::factory()->for($userB)->create([
        'company' => 'Other Corp',
        'position' => 'Laravel Architect',
        'status' => ApplicationStatus::Applied,
    ]);

    $response = $this->getJson('/api/v1/applications?status=applied&q=LARAVEL');

    $response
        ->assertSuccessful()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('meta.total', 2);

    $returnedIds = array_column($response->json('data'), 'id');

    expect($returnedIds)->toEqualCanonicalizing([
        $matchedByCompany->id,
        $matchedByPosition->id,
    ]);
});

it('sorts applications by every allowed column in ascending and descending order', function (
    string $column,
    string $direction,
    array $expectedOrder,
): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $first = Application::factory()->for($user)->create([
        'company' => 'Alpha Corp',
        'salary_max' => 8000,
        'applied_at' => '2026-10-01',
        'follow_up_at' => '2026-10-10',
        'created_at' => now()->subDays(3),
    ]);

    $second = Application::factory()->for($user)->create([
        'company' => 'Beta Corp',
        'salary_max' => 12000,
        'applied_at' => '2026-10-05',
        'follow_up_at' => '2026-10-15',
        'created_at' => now()->subDays(2),
    ]);

    $third = Application::factory()->for($user)->create([
        'company' => 'Gamma Corp',
        'salary_max' => 16000,
        'applied_at' => '2026-10-10',
        'follow_up_at' => '2026-10-20',
        'created_at' => now()->subDay(),
    ]);

    $idMap = [
        'first' => $first->id,
        'second' => $second->id,
        'third' => $third->id,
    ];

    $response = $this->getJson("/api/v1/applications?sort={$column}&direction={$direction}");

    $response->assertSuccessful();

    $returnedIds = array_column($response->json('data'), 'id');
    $expectedIds = array_map(fn (string $key): int => $idMap[$key], $expectedOrder);

    expect($returnedIds)->toBe($expectedIds);
})->with([
    'company asc' => ['company', 'asc', ['first', 'second', 'third']],
    'company desc' => ['company', 'desc', ['third', 'second', 'first']],
    'salary_max asc' => ['salary_max', 'asc', ['first', 'second', 'third']],
    'salary_max desc' => ['salary_max', 'desc', ['third', 'second', 'first']],
    'applied_at asc' => ['applied_at', 'asc', ['first', 'second', 'third']],
    'applied_at desc' => ['applied_at', 'desc', ['third', 'second', 'first']],
    'follow_up_at asc' => ['follow_up_at', 'asc', ['first', 'second', 'third']],
    'follow_up_at desc' => ['follow_up_at', 'desc', ['third', 'second', 'first']],
    'created_at asc' => ['created_at', 'asc', ['first', 'second', 'third']],
    'created_at desc' => ['created_at', 'desc', ['third', 'second', 'first']],
]);

it('paginates to a middle page without duplicating items from earlier pages', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    $companies = ['Alpha', 'Beta', 'Delta', 'Epsilon', 'Gamma'];

    foreach ($companies as $company) {
        Application::factory()->for($user)->create(['company' => $company]);
    }

    $response = $this->getJson('/api/v1/applications?sort=company&direction=asc&per_page=2&page=2');

    $response
        ->assertSuccessful()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.company', 'Delta')
        ->assertJsonPath('data.1.company', 'Epsilon')
        ->assertJsonPath('meta.current_page', 2)
        ->assertJsonPath('meta.last_page', 3)
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonPath('meta.total', 5)
        ->assertJsonPath('meta.from', 3)
        ->assertJsonPath('meta.to', 4);

    expect($response->json('links.prev'))->not->toBeNull()
        ->and($response->json('links.next'))->not->toBeNull();
});

it('returns an empty data array when requesting a page beyond the last page', function (): void {
    $user = User::factory()->create();
    Sanctum::actingAs($user);

    Application::factory()->count(3)->for($user)->create();

    $this->getJson('/api/v1/applications?per_page=2&page=99')
        ->assertSuccessful()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.current_page', 99)
        ->assertJsonPath('meta.last_page', 2)
        ->assertJsonPath('meta.total', 3);
});

it('handles boundary per_page values and empty application lists', function (): void {
    $emptyUser = User::factory()->create();
    Sanctum::actingAs($emptyUser);

    $this->getJson('/api/v1/applications')
        ->assertSuccessful()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.total', 0);

    $user = User::factory()->create();
    Sanctum::actingAs($user);
    Application::factory()->count(2)->for($user)->create();

    $this->getJson('/api/v1/applications?per_page=1')
        ->assertSuccessful()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('meta.per_page', 1)
        ->assertJsonPath('meta.last_page', 2);

    $this->getJson('/api/v1/applications?per_page=100')
        ->assertSuccessful()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('meta.per_page', 100)
        ->assertJsonPath('meta.last_page', 1);
});
