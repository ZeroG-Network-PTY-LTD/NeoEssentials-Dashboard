<?php

namespace Tests\Feature;

use App\Http\Controllers\Auth\TwoFactorAuthenticationController;
use App\Http\Middleware\EnsureTwoFactorEnabled;
use App\Models\User;
use App\Services\MinecraftApiService;
use App\Services\TwoFactorAuthentication;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Socialite\Contracts\Provider;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use Mockery;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

class TwoFactorAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // These tests are about redirects and session state, not the built frontend.
        $this->withoutVite();
    }

    private function currentCode(User $user): string
    {
        return (new Google2FA)->getCurrentOtp($user->fresh()->two_factor_secret);
    }

    /** A 6-digit code guaranteed not to be the current one (nor its neighbours). */
    private function wrongCode(User $user): string
    {
        return str_pad((string) (((int) $this->currentCode($user) + 500000) % 1000000), 6, '0', STR_PAD_LEFT);
    }

    /** Mod API unreachable, so LoginRequest falls back to the local password copy. */
    private function mockModApiUnreachable(): void
    {
        $this->mock(MinecraftApiService::class, function ($mock) {
            $mock->shouldReceive('authenticateUser')->andThrow(new \RuntimeException('unreachable'));
        });
    }

    private function passwordLogin(User $user): TestResponse
    {
        return $this->post('/login', [
            'login' => $user->email,
            'password' => 'password',
        ]);
    }

    public function test_two_factor_can_be_enabled_and_confirmed(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->post(route('two-factor.enable'))
            ->assertRedirect(route('profile.edit'));

        $user->refresh();
        $this->assertNotNull($user->two_factor_secret);
        $this->assertNull($user->two_factor_confirmed_at);
        $this->assertFalse($user->hasEnabledTwoFactorAuthentication());

        // Stored encrypted, never as the plain secret.
        $raw = DB::table('users')->where('id', $user->id)->value('two_factor_secret');
        $this->assertStringNotContainsString($user->two_factor_secret, $raw);

        $this->actingAs($user)
            ->get(route('profile.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Profile/Edit')
                ->where('twoFactor.enabled', false)
                ->where('twoFactor.pending', true)
                ->where('twoFactor.setupKey', $user->two_factor_secret)
                ->where('twoFactor.qrCode', fn ($qr) => str_starts_with($qr, 'data:image/svg+xml;base64,'))
                ->missing('auth.user.two_factor_secret')
                ->missing('auth.user.two_factor_recovery_codes'));

        $response = $this->actingAs($user)
            ->post(route('two-factor.confirm'), ['code' => $this->currentCode($user)]);

        $response->assertRedirect(route('profile.edit'))->assertSessionHasNoErrors();

        $codes = session(TwoFactorAuthenticationController::RECOVERY_CODES_FLASH);
        $this->assertCount(TwoFactorAuthentication::RECOVERY_CODE_COUNT, $codes);

        $user->refresh();
        $this->assertTrue($user->hasEnabledTwoFactorAuthentication());
        // Only hashes are kept: none of the plaintext codes is stored.
        foreach ($codes as $code) {
            $this->assertNotContains($code, $user->two_factor_recovery_codes);
        }
    }

    public function test_wrong_code_is_rejected_during_confirmation(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->post(route('two-factor.enable'));

        $this->actingAs($user)
            ->from(route('profile.edit'))
            ->post(route('two-factor.confirm'), ['code' => $this->wrongCode($user)])
            ->assertSessionHasErrors('code');

        $this->assertNull($user->fresh()->two_factor_confirmed_at);
    }

    public function test_two_factor_columns_are_never_serialized(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        app(TwoFactorAuthentication::class)->replaceRecoveryCodes($user);

        $array = $user->fresh()->toArray();

        $this->assertArrayNotHasKey('two_factor_secret', $array);
        $this->assertArrayNotHasKey('two_factor_recovery_codes', $array);
        $this->assertArrayNotHasKey('two_factor_confirmed_at', $array);

        // Once confirmed, the profile page no longer hands out the secret either.
        $this->actingAs($user)
            ->get(route('profile.edit'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('twoFactor.enabled', true)
                ->where('twoFactor.setupKey', null)
                ->where('twoFactor.qrCode', null)
                ->where('twoFactor.recoveryCodesRemaining', TwoFactorAuthentication::RECOVERY_CODE_COUNT)
                ->missing('auth.user.two_factor_secret'));
    }

    public function test_password_login_without_two_factor_logs_in_directly(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->create();

        $this->passwordLogin($user)->assertRedirect(route('dashboard', absolute: false));

        $this->assertAuthenticatedAs($user);
    }

    public function test_unconfirmed_setup_does_not_trigger_the_challenge(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->create();
        $user->forceFill(['two_factor_secret' => app(TwoFactorAuthentication::class)->generateSecretKey()])->save();

        $this->passwordLogin($user)->assertRedirect(route('dashboard', absolute: false));

        $this->assertAuthenticatedAs($user);
    }

    public function test_password_login_requires_the_two_factor_challenge(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();

        $this->passwordLogin($user)->assertRedirect(route('two-factor.login'));

        $this->assertGuest();
        $this->assertSame($user->id, session(TwoFactorAuthentication::SESSION_KEY)['id']);

        // A dashboard route is not reachable with only the password step done.
        $this->get(route('dashboard'))->assertRedirect(route('login'));

        $this->get(route('two-factor.login'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Auth/TwoFactorChallenge'));

        $this->post(route('two-factor.login.store'), ['code' => $this->wrongCode($user)])
            ->assertSessionHasErrors('code');
        $this->assertGuest();

        $this->post(route('two-factor.login.store'), ['code' => $this->currentCode($user)])
            ->assertRedirect(route('dashboard', absolute: false));

        $this->assertAuthenticatedAs($user);
        $this->assertNull(session(TwoFactorAuthentication::SESSION_KEY));
    }

    public function test_a_used_code_cannot_be_replayed(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();
        $code = $this->currentCode($user);

        $this->passwordLogin($user);
        $this->post(route('two-factor.login.store'), ['code' => $code]);
        $this->assertAuthenticatedAs($user);

        $this->post('/logout');
        $this->assertGuest();

        $this->passwordLogin($user)->assertRedirect(route('two-factor.login'));
        $this->post(route('two-factor.login.store'), ['code' => $code])
            ->assertSessionHasErrors('code');

        $this->assertGuest();
    }

    public function test_parallel_requests_cannot_both_use_the_same_code(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $service = app(TwoFactorAuthentication::class);
        $code = $this->currentCode($user);

        $this->assertTrue($service->verify($user, $code));

        // A second request that read the "last used" step before the first one wrote it
        // looks exactly like this: the fast filter has nothing in it yet.
        Cache::forget('two-factor-last-used:'.$user->id);

        $this->assertFalse($service->verify($user, $code));
    }

    public function test_challenge_is_throttled_after_five_failed_attempts(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();

        $this->passwordLogin($user);

        for ($i = 0; $i < 5; $i++) {
            $this->post(route('two-factor.login.store'), ['code' => $this->wrongCode($user)])
                ->assertSessionHasErrors('code');
        }

        // Even the right code is refused while locked out.
        $this->post(route('two-factor.login.store'), ['code' => $this->currentCode($user)])
            ->assertSessionHasErrors('code');
        $this->assertStringContainsString('Too many', session('errors')->first('code'));

        $this->assertGuest();
    }

    public function test_challenge_attempt_is_counted_before_the_code_is_checked(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();
        $key = 'two-factor-challenge|'.$user->id;

        $this->passwordLogin($user);

        // If the attempt were only counted after a failed check, parallel requests could all
        // get past the limit check before any of them was counted.
        $this->partialMock(TwoFactorAuthentication::class, function ($mock) use ($key) {
            $mock->shouldReceive('verify')->once()->andReturnUsing(function () use ($key) {
                $this->assertSame(1, RateLimiter::attempts($key));

                return false;
            });
        });

        $this->post(route('two-factor.login.store'), ['code' => '000000'])
            ->assertSessionHasErrors('code');

        $this->assertSame(1, RateLimiter::attempts($key));
    }

    public function test_attempts_over_the_budget_are_refused_without_checking_the_code(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();

        $this->passwordLogin($user);

        // Four failures so far, then a burst of requests: only one more may be checked.
        for ($i = 0; $i < 4; $i++) {
            RateLimiter::hit('two-factor-challenge|'.$user->id, 60);
        }

        $this->partialMock(TwoFactorAuthentication::class, function ($mock) {
            $mock->shouldReceive('verify')->once()->andReturn(false);
        });

        $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertSessionHasErrors('code');
        $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertSessionHasErrors('code');
        $this->assertStringContainsString('Too many', session('errors')->first('code'));
    }

    public function test_challenge_is_capped_at_twenty_failed_attempts_per_hour(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();

        $this->passwordLogin($user);

        // Stay under the per-minute limit by waiting out each minute.
        for ($round = 0; $round < 4; $round++) {
            for ($i = 0; $i < 5; $i++) {
                $this->post(route('two-factor.login.store'), ['code' => $this->wrongCode($user)])
                    ->assertSessionHasErrors('code');
            }
            $this->travel(61)->seconds();
        }

        $this->post(route('two-factor.login.store'), ['code' => $this->currentCode($user)])
            ->assertSessionHasErrors('code');
        $this->assertStringContainsString('Too many', session('errors')->first('code'));
        $this->assertGuest();
    }

    public function test_challenge_page_without_a_pending_login_redirects_to_login(): void
    {
        $this->get(route('two-factor.login'))->assertRedirect(route('login'));

        $this->post(route('two-factor.login.store'), ['code' => '123456'])
            ->assertRedirect(route('login'));

        $this->assertGuest();
    }

    public function test_expired_pending_login_is_rejected(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();

        $this->passwordLogin($user);

        $this->travel(TwoFactorAuthentication::CHALLENGE_TTL_SECONDS + 1)->seconds();

        $this->post(route('two-factor.login.store'), ['code' => $this->currentCode($user)])
            ->assertRedirect(route('login'));

        $this->assertGuest();
    }

    public function test_discord_login_requires_the_two_factor_challenge(): void
    {
        $user = User::factory()->withTwoFactor()->create(['email' => 'discord-2fa@example.com']);
        $user->forceFill(['discord_id' => '123456789'])->save();

        $provider = Mockery::mock(Provider::class);
        $provider->shouldReceive('user')->andReturn((new SocialiteUser)->map(['id' => '123456789']));
        Socialite::shouldReceive('driver')->with('discord')->andReturn($provider);

        $this->mock(MinecraftApiService::class, function ($mock) {
            $mock->shouldReceive('discordLinkLookup')->andReturn(null);
        });

        $this->get(route('discord.callback'))->assertRedirect(route('two-factor.login'));

        $this->assertGuest();

        // Hitting the callback again (the only other way in) still does not log in.
        $this->get(route('discord.callback'))->assertRedirect(route('two-factor.login'));
        $this->assertGuest();

        $this->post(route('two-factor.login.store'), ['code' => $this->currentCode($user)])
            ->assertRedirect(route('dashboard', absolute: false));

        $this->assertAuthenticatedAs($user);
    }

    public function test_recovery_code_works_only_once(): void
    {
        $this->mockModApiUnreachable();
        $user = User::factory()->withTwoFactor()->create();
        $codes = app(TwoFactorAuthentication::class)->replaceRecoveryCodes($user);

        $this->passwordLogin($user);
        $this->post(route('two-factor.login.store'), ['recovery_code' => $codes[0]])
            ->assertRedirect(route('dashboard', absolute: false));
        $this->assertAuthenticatedAs($user);
        $this->assertCount(TwoFactorAuthentication::RECOVERY_CODE_COUNT - 1, $user->fresh()->two_factor_recovery_codes);

        $this->post('/logout');

        $this->passwordLogin($user);
        $this->post(route('two-factor.login.store'), ['recovery_code' => $codes[0]])
            ->assertSessionHasErrors('recovery_code');
        $this->assertGuest();

        $this->post(route('two-factor.login.store'), ['recovery_code' => $codes[1]])
            ->assertRedirect(route('dashboard', absolute: false));
        $this->assertAuthenticatedAs($user);
    }

    public function test_recovery_codes_can_be_regenerated_with_the_current_password(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $old = app(TwoFactorAuthentication::class)->replaceRecoveryCodes($user);

        $this->actingAs($user)
            ->from(route('profile.edit'))
            ->post(route('two-factor.recovery-codes'), ['password' => 'wrong-password'])
            ->assertSessionHasErrors('password');

        $this->actingAs($user)
            ->post(route('two-factor.recovery-codes'), ['password' => 'password'])
            ->assertRedirect(route('profile.edit'));

        $new = session(TwoFactorAuthenticationController::RECOVERY_CODES_FLASH);
        $this->assertCount(TwoFactorAuthentication::RECOVERY_CODE_COUNT, $new);
        $this->assertEmpty(array_intersect($old, $new));
        $this->assertFalse(app(TwoFactorAuthentication::class)->useRecoveryCode($user->fresh(), $old[0]));
    }

    public function test_confirming_two_factor_logs_out_other_devices(): void
    {
        $user = User::factory()->create(['remember_token' => 'old-remember-token']);

        $this->actingAs($user)->post(route('two-factor.enable'));

        $this->actingAs($user)
            ->post(route('two-factor.confirm'), ['code' => $this->currentCode($user)])
            ->assertSessionHasNoErrors();

        $this->assertNotSame('old-remember-token', $user->fresh()->remember_token);
        $this->assertNotEmpty($user->fresh()->remember_token);
    }

    public function test_regenerating_recovery_codes_deletes_other_database_sessions(): void
    {
        config(['session.driver' => 'database']);
        $user = User::factory()->withTwoFactor()->create(['remember_token' => 'old-remember-token']);
        $other = User::factory()->create();

        foreach (['other-device' => $user->id, 'someone-else' => $other->id] as $id => $userId) {
            DB::table('sessions')->insert([
                'id' => $id,
                'user_id' => $userId,
                'ip_address' => '127.0.0.1',
                'user_agent' => 'test',
                'payload' => base64_encode(serialize([])),
                'last_activity' => now()->getTimestamp(),
            ]);
        }

        $this->actingAs($user)
            ->post(route('two-factor.recovery-codes'), ['password' => 'password'])
            ->assertRedirect(route('profile.edit'));

        $this->assertDatabaseMissing('sessions', ['id' => 'other-device']);
        $this->assertDatabaseHas('sessions', ['id' => 'someone-else']);
        $this->assertNotSame('old-remember-token', $user->fresh()->remember_token);
        // The session that made the change is still logged in.
        $this->assertAuthenticatedAs($user);
    }

    public function test_two_factor_can_be_disabled_with_an_authenticator_code_instead_of_the_password(): void
    {
        // Discord-only accounts have a random password nobody knows.
        $user = User::factory()->withTwoFactor()->create(['password' => bcrypt(str()->random(40))]);

        $this->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('two-factor.disable'), ['code' => $this->wrongCode($user)])
            ->assertSessionHasErrors('code');

        $this->assertTrue($user->fresh()->hasEnabledTwoFactorAuthentication());

        $this->actingAs($user)
            ->delete(route('two-factor.disable'), ['code' => $this->currentCode($user)])
            ->assertRedirect(route('profile.edit'))
            ->assertSessionHasNoErrors();

        $this->assertFalse($user->fresh()->hasEnabledTwoFactorAuthentication());
    }

    public function test_recovery_codes_can_be_regenerated_with_an_authenticator_code(): void
    {
        $user = User::factory()->withTwoFactor()->create(['password' => bcrypt(str()->random(40))]);

        $this->actingAs($user)
            ->post(route('two-factor.recovery-codes'), ['code' => $this->currentCode($user)])
            ->assertRedirect(route('profile.edit'))
            ->assertSessionHasNoErrors();

        $this->assertCount(TwoFactorAuthentication::RECOVERY_CODE_COUNT, session(TwoFactorAuthenticationController::RECOVERY_CODES_FLASH));
    }

    public function test_disabling_two_factor_without_password_or_code_is_refused(): void
    {
        $user = User::factory()->withTwoFactor()->create();

        $this->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('two-factor.disable'))
            ->assertSessionHasErrors('password');

        $this->assertTrue($user->fresh()->hasEnabledTwoFactorAuthentication());
    }

    public function test_two_factor_management_actions_have_separate_rate_limits(): void
    {
        $user = User::factory()->withTwoFactor()->create();

        for ($i = 0; $i < 6; $i++) {
            $this->actingAs($user)
                ->from(route('profile.edit'))
                ->delete(route('two-factor.disable'), ['password' => 'wrong-password']);
        }

        $this->actingAs($user)
            ->delete(route('two-factor.disable'), ['password' => 'wrong-password'])
            ->assertStatus(429);

        // A different action still has its own budget.
        $this->actingAs($user)
            ->post(route('two-factor.recovery-codes'), ['password' => 'password'])
            ->assertRedirect(route('profile.edit'));
    }

    public function test_disabling_two_factor_requires_the_current_password(): void
    {
        $user = User::factory()->withTwoFactor()->create();

        $this->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('two-factor.disable'), ['password' => 'wrong-password'])
            ->assertSessionHasErrors('password');

        $this->assertTrue($user->fresh()->hasEnabledTwoFactorAuthentication());

        $this->actingAs($user)
            ->delete(route('two-factor.disable'), ['password' => 'password'])
            ->assertRedirect(route('profile.edit'));

        $user->refresh();
        $this->assertFalse($user->hasEnabledTwoFactorAuthentication());
        $this->assertNull($user->two_factor_secret);
        $this->assertNull($user->two_factor_recovery_codes);
    }

    public function test_admin_without_two_factor_is_redirected_from_dashboard_routes(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)
            ->get(route('dashboard'))
            ->assertRedirect(route('profile.edit'))
            ->assertSessionHas('error', EnsureTwoFactorEnabled::MESSAGE);

        $this->actingAs($admin)
            ->get(route('dashboard.discord.index'))
            ->assertRedirect(route('profile.edit'));

        $this->actingAs($admin)
            ->getJson(route('lookup.manage.groups'))
            ->assertForbidden();

        // The way out stays open: profile (with the setup section), setup itself, logout.
        $this->actingAs($admin)->get(route('profile.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('twoFactor.required', true));

        $this->actingAs($admin)->post(route('two-factor.enable'))
            ->assertRedirect(route('profile.edit'));

        $this->actingAs($admin)->post('/logout')->assertRedirect('/');
    }

    public function test_admin_with_two_factor_is_not_redirected(): void
    {
        $admin = User::factory()->admin()->withTwoFactor()->create();

        $this->mock(MinecraftApiService::class, function ($mock) {
            $mock->shouldReceive('discordStatus')->once()->andReturn([
                'anyActive' => false, 'adapterCount' => 0, 'eventCount' => 0, 'adapters' => [],
            ]);
            $mock->shouldReceive('discordEvents')->once()->andReturn([]);
            $mock->shouldReceive('discordAuthConfig')->andReturn([]);
        });

        $this->actingAs($admin)
            ->get(route('dashboard.discord.index'))
            ->assertOk();
    }

    public function test_moderator_without_two_factor_is_not_redirected(): void
    {
        $moderator = User::factory()->linked()->create();

        $this->mock(MinecraftApiService::class, function ($mock) {
            $mock->shouldReceive('discordStatus')->once()->andReturn([
                'anyActive' => false, 'adapterCount' => 0, 'eventCount' => 0, 'adapters' => [],
            ]);
            $mock->shouldReceive('discordEvents')->once()->andReturn([]);
        });

        $this->actingAs($moderator)
            ->get(route('dashboard.discord.index'))
            ->assertOk();
    }
}
