<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

uses(RefreshDatabase::class);

it('registers a user and returns a sanctum token', function (): void {
    $response = $this->postJson('/api/v1/register', [
        'name' => 'Jan Kowalski',
        'email' => 'jan@example.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
        'device_name' => 'laptop',
    ]);

    $response
        ->assertCreated()
        ->assertJsonStructure([
            'token',
            'user' => ['id', 'name', 'email', 'created_at'],
        ])
        ->assertJsonPath('user.name', 'Jan Kowalski')
        ->assertJsonPath('user.email', 'jan@example.com')
        ->assertJsonMissingPath('user.password');

    $user = User::query()->where('email', 'jan@example.com')->first();

    expect($user)->not->toBeNull()
        ->and($user->password)->not->toBe('password123')
        ->and(Hash::check('password123', $user->password))->toBeTrue();

    $this->assertDatabaseHas('personal_access_tokens', [
        'tokenable_id' => $user->id,
        'name' => 'laptop',
    ]);
});

it('validates registration payload', function (array $payload, array $expectedErrors): void {
    $this->postJson('/api/v1/register', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors($expectedErrors);
})->with([
    'missing required fields' => [
        [],
        ['name', 'email', 'password'],
    ],
    'invalid email format' => [
        [
            'name' => 'Jan',
            'email' => 'not-an-email',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ],
        ['email'],
    ],
    'password too short' => [
        [
            'name' => 'Jan',
            'email' => 'jan@example.com',
            'password' => 'short',
            'password_confirmation' => 'short',
        ],
        ['password'],
    ],
    'password confirmation mismatch' => [
        [
            'name' => 'Jan',
            'email' => 'jan@example.com',
            'password' => 'password123',
            'password_confirmation' => 'different123',
        ],
        ['password'],
    ],
]);

it('rejects registration with an already taken email', function (): void {
    User::factory()->create(['email' => 'jan@example.com']);

    $this->postJson('/api/v1/register', [
        'name' => 'Inny Jan',
        'email' => 'jan@example.com',
        'password' => 'password123',
        'password_confirmation' => 'password123',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email']);
});

it('logs in a user with valid credentials and returns a token', function (): void {
    $user = User::factory()->create([
        'email' => 'jan@example.com',
        'password' => 'password123',
    ]);

    $response = $this->postJson('/api/v1/login', [
        'email' => 'jan@example.com',
        'password' => 'password123',
    ]);

    $response
        ->assertSuccessful()
        ->assertJsonStructure([
            'token',
            'user' => ['id', 'name', 'email', 'created_at'],
        ])
        ->assertJsonPath('user.id', $user->id);

    $this->assertDatabaseHas('personal_access_tokens', [
        'tokenable_id' => $user->id,
        'name' => 'api',
    ]);
});

it('rejects login with invalid credentials', function (string $email, string $password): void {
    User::factory()->create([
        'email' => 'jan@example.com',
        'password' => 'password123',
    ]);

    $this->postJson('/api/v1/login', [
        'email' => $email,
        'password' => $password,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email']);
})->with([
    'unknown email' => ['unknown@example.com', 'password123'],
    'wrong password' => ['jan@example.com', 'wrong-password'],
]);

it('revokes only the current token on logout and rejects subsequent requests', function (): void {
    $user = User::factory()->create();
    $laptopToken = $user->createToken('laptop')->plainTextToken;
    $user->createToken('phone');

    $this->withToken($laptopToken)
        ->postJson('/api/v1/logout')
        ->assertNoContent();

    expect(PersonalAccessToken::query()->count())->toBe(1);

    $this->assertDatabaseHas('personal_access_tokens', [
        'tokenable_id' => $user->id,
        'name' => 'phone',
    ]);

    auth()->forgetGuards();

    $this->withToken($laptopToken)
        ->postJson('/api/v1/logout')
        ->assertUnauthorized();
});

it('rejects logout for unauthenticated requests', function (): void {
    $this->postJson('/api/v1/logout')
        ->assertUnauthorized();
});

it('rate limits login attempts after five requests per minute', function (): void {
    User::factory()->create([
        'email' => 'jan@example.com',
        'password' => 'password123',
    ]);

    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->postJson('/api/v1/login', [
            'email' => 'jan@example.com',
            'password' => 'wrong-password',
        ])->assertUnprocessable();
    }

    $this->postJson('/api/v1/login', [
        'email' => 'JAN@example.com',
        'password' => 'wrong-password',
    ])->assertTooManyRequests();

    $this->postJson('/api/v1/login', [
        'email' => 'anna@example.com',
        'password' => 'wrong-password',
    ])->assertUnprocessable();
});

it('validates login payload', function (array $payload, array $expectedErrors): void {
    $this->postJson('/api/v1/login', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors($expectedErrors);
})->with([
    'missing required fields' => [
        [],
        ['email', 'password'],
    ],
    'invalid email format' => [
        [
            'email' => 'not-an-email',
            'password' => 'password123',
        ],
        ['email'],
    ],
    'device_name exceeds max length' => [
        [
            'email' => 'jan@example.com',
            'password' => 'password123',
            'device_name' => str_repeat('d', 256),
        ],
        ['device_name'],
    ],
]);
