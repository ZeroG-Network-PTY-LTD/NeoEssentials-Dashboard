<?php

namespace App\Http\Controllers;

use App\Exceptions\MinecraftApiUnreachableException;
use App\Http\Requests\MinecraftPasswordRequest;
use App\Services\MinecraftApiService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * The optional dashboard password (only for logging in while not in game), set, changed or
 * removed on the Profile page. The password lives in the mod; this app asks it as the server
 * caller (POST/DELETE /api/auth/password with the account's mcUuid), so it works for a player
 * who signed in with Minecraft and has no mod session of their own.
 */
class MinecraftPasswordController extends Controller
{
    public function __construct(private MinecraftApiService $mc) {}

    /** Set a first password or change the current one. */
    public function update(MinecraftPasswordRequest $request): RedirectResponse
    {
        $user = $request->user();
        $newPassword = $request->validated('password');

        $this->guarded(fn () => $this->mc->setAccountPassword(
            $user->mc_uuid,
            $request->validated('current_password'),
            $newPassword,
        ));

        // Keep the local copy that the "mod is down" fallback in LoginRequest uses in step.
        $user->forceFill(['password' => Hash::make($newPassword), 'mod_has_password' => true])->save();

        return back()->with('success', 'Password saved. You can now log in with your Minecraft name and this password.');
    }

    /** Back to Minecraft-only login. */
    public function destroy(MinecraftPasswordRequest $request): RedirectResponse
    {
        $user = $request->user();

        $this->guarded(fn () => $this->mc->removeAccountPassword(
            $user->mc_uuid,
            $request->validated('current_password'),
        ));

        // No usable local password any more either, or the offline fallback would still accept it.
        $user->forceFill(['password' => Hash::make(Str::random(40)), 'mod_has_password' => false])->save();

        return back()->with('success', 'Password removed. Log in with Minecraft from now on.');
    }

    /**
     * Runs a mod call and turns its answer into a form error: the mod refusing (wrong current
     * password, too short, no such account) shows under the field, an unreachable mod as a
     * plain "try again" message.
     *
     * @param  callable(): array{status: int, body: array<string, mixed>}  $call
     */
    private function guarded(callable $call): void
    {
        try {
            $answer = $call();
        } catch (MinecraftApiUnreachableException|\RuntimeException) {
            throw ValidationException::withMessages([
                'current_password' => 'The Minecraft server cannot be reached right now. Try again in a moment.',
            ]);
        }

        if ($answer['status'] < 400) {
            return;
        }

        $message = match (true) {
            $answer['status'] === 404 => 'The server does not know this account yet. Log in with Minecraft once more, then try again.',
            $answer['status'] === 429 => 'Too many attempts. Wait a minute and try again.',
            default => 'The server did not accept this. If you already have a password, check that the current one is right.',
        };

        throw ValidationException::withMessages(['current_password' => $message]);
    }
}
