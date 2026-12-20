<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password'])]
// The two_factor_* columns must never reach the browser (Inertia's shared auth.user
// serializes this model): the secret and recovery codes are encrypted at rest on top
// of being hidden here. Pages that need to know whether 2FA is on get a server-side
// boolean instead, see hasEnabledTwoFactorAuthentication().
#[Hidden(['password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes', 'two_factor_confirmed_at'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'permissions' => 'array',
            'mod_has_password' => 'boolean',
            'two_factor_secret' => 'encrypted',
            // A list of SHA-256 hashes, not the plaintext codes, see TwoFactorAuthentication.
            'two_factor_recovery_codes' => 'encrypted:array',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }

    /**
     * True only once setup has been confirmed with a valid code. A secret alone (setup
     * started but never confirmed) does not count: such an account logs in without a
     * challenge, and admins in that state are still sent back to finish setup.
     */
    public function hasEnabledTwoFactorAuthentication(): bool
    {
        return $this->two_factor_secret !== null && $this->two_factor_confirmed_at !== null;
    }

    /**
     * 'role' is deliberately NOT in the #[Fillable] list above — it must only ever
     * be set via direct assignment (e.g. MinecraftLoginService, or manually by
     * an existing admin), never through a mass-assigned request payload.
     * Same reasoning for 'discord_id'/'mc_uuid'/'mc_username'/'mod_username': only
     * DiscordAuthController (Socialite's verified response, the mod's own link-lookup) and
     * MinecraftLoginService (the identity the mod vouches for) set these, never a request
     * payload a visitor controls directly.
     */
    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    /**
     * The users table's `role` column has a DB-level default of 'moderator', but
     * on this Laravel version Eloquent inserts an explicit empty string for any
     * unset attribute instead of omitting the column — which silently defeats
     * that DB default for every User::create() call site (registration, seeders,
     * factories, etc.), leaving new users with role === '' rather than
     * 'moderator'. Enforced here instead, in one place, rather than trusting
     * every call site to remember to pass 'role' explicitly.
     */
    protected static function booted(): void
    {
        static::creating(function (User $user): void {
            if (empty($user->role)) {
                $user->role = 'moderator';
            }
        });
    }
}
