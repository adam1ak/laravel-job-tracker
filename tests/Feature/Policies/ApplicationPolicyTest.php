<?php

declare(strict_types=1);

use App\Models\Application;
use App\Models\User;
use App\Policies\ApplicationPolicy;

it('allows the owner to perform policy actions on their application', function (string $ability): void {
    $owner = (new User)->forceFill(['id' => 1]);
    $application = (new Application)->forceFill(['user_id' => 1]);
    $policy = new ApplicationPolicy;

    $response = match ($ability) {
        'view' => $policy->view($owner, $application),
        'update' => $policy->update($owner, $application),
        'delete' => $policy->delete($owner, $application),
    };

    expect($response->allowed())->toBeTrue()
        ->and($response->denied())->toBeFalse()
        ->and($response->status())->toBeNull();
})->with([
    'view' => ['view'],
    'update' => ['update'],
    'delete' => ['delete'],
]);

it('denies another user with 404 status for all policy actions', function (string $ability): void {
    $otherUser = (new User)->forceFill(['id' => 2]);
    $application = (new Application)->forceFill(['user_id' => 1]);
    $policy = new ApplicationPolicy;

    $response = match ($ability) {
        'view' => $policy->view($otherUser, $application),
        'update' => $policy->update($otherUser, $application),
        'delete' => $policy->delete($otherUser, $application),
    };

    expect($response->denied())->toBeTrue()
        ->and($response->allowed())->toBeFalse()
        ->and($response->status())->toBe(404);
})->with([
    'view' => ['view'],
    'update' => ['update'],
    'delete' => ['delete'],
]);
