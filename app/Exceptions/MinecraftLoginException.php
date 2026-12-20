<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * A Minecraft login step that cannot go on, with a short machine code (the login page and the
 * error page switch on it) and a plain-English message that is safe to show to the visitor.
 * See App\Services\MinecraftLoginService for the codes.
 */
class MinecraftLoginException extends RuntimeException
{
    public function __construct(public readonly string $errorCode, string $message, public readonly int $httpStatus = 422)
    {
        parent::__construct($message);
    }
}
