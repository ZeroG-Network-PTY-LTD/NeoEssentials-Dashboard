<?php

use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Auth\ConfirmablePasswordController;
use App\Http\Controllers\Auth\DiscordAuthController;
use App\Http\Controllers\Auth\EmailVerificationNotificationController;
use App\Http\Controllers\Auth\EmailVerificationPromptController;
use App\Http\Controllers\Auth\MinecraftLoginController;
use App\Http\Controllers\Auth\NewPasswordController;
use App\Http\Controllers\Auth\PasswordController;
use App\Http\Controllers\Auth\PasswordResetLinkController;
use App\Http\Controllers\Auth\TwoFactorAuthenticationController;
use App\Http\Controllers\Auth\TwoFactorChallengeController;
use App\Http\Controllers\Auth\VerifyEmailController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('login', [AuthenticatedSessionController::class, 'create'])
        ->name('login');

    // Per-IP line in front of LoginRequest's own per-account limiter.
    Route::post('login', [AuthenticatedSessionController::class, 'store'])
        ->middleware('throttle:login-password');

    // Log in with Minecraft, from the website: ask the player to confirm in game, then poll.
    Route::post('login/minecraft/start', [MinecraftLoginController::class, 'start'])
        ->middleware('throttle:minecraft-login-start')
        ->name('login.minecraft.start');

    Route::get('login/minecraft/status', [MinecraftLoginController::class, 'status'])
        ->middleware('throttle:minecraft-login-status')
        ->name('login.minecraft.status');

    Route::get('auth/discord/redirect', [DiscordAuthController::class, 'redirect'])
        ->name('discord.redirect');

    // Second login step for accounts with 2FA, after a correct password or Discord login.
    // Failed attempts are rate limited per account inside the controller.
    Route::get('two-factor-challenge', [TwoFactorChallengeController::class, 'create'])
        ->name('two-factor.login');

    Route::post('two-factor-challenge', [TwoFactorChallengeController::class, 'store'])
        ->name('two-factor.login.store');

    Route::get('forgot-password', [PasswordResetLinkController::class, 'create'])
        ->name('password.request');

    Route::post('forgot-password', [PasswordResetLinkController::class, 'store'])
        ->name('password.email');

    Route::get('reset-password/{token}', [NewPasswordController::class, 'create'])
        ->name('password.reset');

    Route::post('reset-password', [NewPasswordController::class, 'store'])
        ->name('password.store');
});

// The link from the in-game /dashboard command. Reachable whether or not someone is already
// signed in on this browser; the token (single use, 5 minutes, checked by the mod) is the proof.
Route::get('login/minecraft', [MinecraftLoginController::class, 'redeem'])
    ->middleware('throttle:minecraft-login-redeem')
    ->name('login.minecraft.redeem');

// Reachable regardless of auth state — Discord's OAuth2 redirect_uri must be
// one fixed URL registered in the Developer Portal, shared by both the guest
// "log in with Discord" flow (auth/discord/redirect above) and the
// authenticated "connect Discord to my account" flow (auth/discord/connect
// below). DiscordAuthController::callback() branches on Auth::check() itself
// rather than this being two different callback routes.
Route::get('auth/discord/callback', [DiscordAuthController::class, 'callback'])
    ->name('discord.callback');

Route::middleware('auth')->group(function () {
    Route::get('auth/discord/connect', [DiscordAuthController::class, 'connect'])
        ->name('discord.connect');

    Route::delete('auth/discord/disconnect', [DiscordAuthController::class, 'disconnect'])
        ->name('discord.disconnect');

    Route::get('verify-email', EmailVerificationPromptController::class)
        ->name('verification.notice');

    Route::get('verify-email/{id}/{hash}', VerifyEmailController::class)
        ->middleware(['signed', 'throttle:6,1'])
        ->name('verification.verify');

    Route::post('email/verification-notification', [EmailVerificationNotificationController::class, 'store'])
        ->middleware('throttle:6,1')
        ->name('verification.send');

    Route::get('confirm-password', [ConfirmablePasswordController::class, 'show'])
        ->name('password.confirm');

    Route::post('confirm-password', [ConfirmablePasswordController::class, 'store']);

    Route::put('password', [PasswordController::class, 'update'])->name('password.update');

    // Each 2FA action has its own named limiter (AppServiceProvider::registerRateLimiters),
    // so they do not share one budget with each other or with email verification.
    Route::post('user/two-factor-authentication', [TwoFactorAuthenticationController::class, 'store'])
        ->name('two-factor.enable');

    Route::post('user/confirmed-two-factor-authentication', [TwoFactorAuthenticationController::class, 'confirm'])
        ->middleware('throttle:two-factor-confirm')
        ->name('two-factor.confirm');

    Route::post('user/two-factor-recovery-codes', [TwoFactorAuthenticationController::class, 'regenerateRecoveryCodes'])
        ->middleware('throttle:two-factor-recovery-codes')
        ->name('two-factor.recovery-codes');

    Route::delete('user/two-factor-authentication', [TwoFactorAuthenticationController::class, 'destroy'])
        ->middleware('throttle:two-factor-disable')
        ->name('two-factor.disable');

    Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])
        ->name('logout');
});
