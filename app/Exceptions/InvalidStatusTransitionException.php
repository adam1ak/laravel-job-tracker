<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Enums\ApplicationStatus;
use DomainException;

class InvalidStatusTransitionException extends DomainException
{
    public function __construct(
        public readonly ApplicationStatus $from,
        public readonly ApplicationStatus $to,
    ) {
        parent::__construct(
            sprintf(
                "Cannot transition application status from '%s' to '%s'.",
                $from->value,
                $to->value,
            ),
        );
    }
}
