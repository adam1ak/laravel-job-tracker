<?php

declare(strict_types=1);

use App\Console\Commands\SendFollowUpRemindersCommand;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function (): void {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command(SendFollowUpRemindersCommand::class)
    ->dailyAt('09:00')
    ->withoutOverlapping();
