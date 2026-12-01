<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\ApplicationController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\StatsController;
use App\Http\Controllers\Api\V1\StoreApplicationNoteController;
use App\Http\Controllers\Api\V1\UpdateApplicationStatusController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::apiResource('applications', ApplicationController::class);
        Route::post('/applications/{application}/status', UpdateApplicationStatusController::class);
        Route::post('/applications/{application}/notes', StoreApplicationNoteController::class);
        Route::get('/stats', StatsController::class);
    });
});
