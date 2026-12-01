<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Follow-up Reminder</title>
</head>
<body>
    <h1>Follow-up Reminder</h1>

    <p>
        It is time to follow up on your application for
        <strong>{{ $application->position }}</strong> at
        <strong>{{ $application->company }}</strong>.
    </p>

    <ul>
        <li><strong>Status:</strong> {{ $application->status->value }}</li>
        @if ($application->follow_up_at !== null)
            <li><strong>Follow-up date:</strong> {{ $application->follow_up_at->toDateString() }}</li>
        @endif
        @if ($application->url !== null)
            <li><strong>job-description:</strong> <a href="{{ $application->url }}">{{ $application->url }}</a></li>
        @endif
    </ul>
</body>
</html>
