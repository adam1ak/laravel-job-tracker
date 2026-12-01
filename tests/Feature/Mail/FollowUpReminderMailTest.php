<?php

declare(strict_types=1);

use App\Enums\ApplicationStatus;
use App\Mail\FollowUpReminderMail;
use App\Models\Application;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('renders follow-up reminder email with application details', function (): void {
    $application = Application::factory()->create([
        'company' => 'Acme Corp',
        'position' => 'Junior PHP Developer',
        'status' => ApplicationStatus::Applied,
        'follow_up_at' => '2026-12-01',
        'url' => 'https://example.com/jobs/123',
    ]);

    $mailable = new FollowUpReminderMail($application);

    $mailable->assertHasSubject('Follow-up reminder: Acme Corp — Junior PHP Developer');
    $mailable->assertSeeInHtml('Acme Corp');
    $mailable->assertSeeInHtml('Junior PHP Developer');
    $mailable->assertSeeInHtml('applied');
    $mailable->assertSeeInHtml('2026-12-01');
    $mailable->assertSeeInHtml('job-description:');
    $mailable->assertSeeInHtml('https://example.com/jobs/123');
});

it('omits job description link when application url is null', function (): void {
    $application = Application::factory()->create([
        'company' => 'Beta Ltd',
        'position' => 'Backend Developer',
        'status' => ApplicationStatus::Interview,
        'follow_up_at' => '2026-12-01',
        'url' => null,
    ]);

    $mailable = new FollowUpReminderMail($application);

    $mailable->assertSeeInHtml('Beta Ltd');
    $mailable->assertDontSeeInHtml('job-description:');
});
