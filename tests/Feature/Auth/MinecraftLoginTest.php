<?php

namespace Tests\Feature\Auth;

use App\Models\McConnection;
use App\Models\User;
use App\Services\TwoFactorAuthentication;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

/**
 * The Minecraft-based login (docs/dashboard-login.md in the mod repo): website confirm flow,
 * the in-game /dashboard link, and the optional password section. Every call to the mod is
 * faked with Http::fake(), so these pin the contract this app relies on.
 */
class MinecraftLoginTest extends TestCase
{
    use RefreshDatabase;

    private const UUID = '069a79f4-44e9-4726-a5be-fca90e38aaf5';

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();

        McConnection::current()->update(['api_key' => 'neo_testkey_secret']);
    }

    /** @return array<string, mixed> */
    private function identity(array $overrides = []): array
    {
        return array_merge([
            'username' => 'Notch',
            'mcUuid' => self::UUID,
            'mcUsername' => 'Notch',
            'role' => 'VIEWER',
            'hasPassword' => false,
        ], $overrides);
    }

    /** Fake the mod: the given answers first, anything else (permission lookups, ...) is a 404. */
    private function fakeMod(array $answers): void
    {
        // A fresh client each time: stubs from an earlier fake() in the same test would win.
        Http::swap(new HttpFactory);
        Http::fake($answers + ['*' => Http::response(['success' => false], 404)]);
    }

    private function startLogin(string $name = 'Notch')
    {
        return $this->postJson(route('login.minecraft.start'), ['minecraft_name' => $name]);
    }

    // --- login page -------------------------------------------------------

    public function test_login_page_offers_minecraft_login_and_hides_discord_when_off(): void
    {
        $this->fakeMod(['*/api/discord/auth-config' => Http::response(['enabled' => false])]);

        $this->get(route('login'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Auth/Login')->where('discordEnabled', false));
    }

    public function test_login_page_shows_discord_when_the_server_has_it_on(): void
    {
        $this->fakeMod(['*/api/discord/auth-config' => Http::response(['enabled' => true])]);

        $this->get(route('login'))
            ->assertInertia(fn (Assert $page) => $page->where('discordEnabled', true));
    }

    public function test_login_page_still_loads_when_the_mod_is_down(): void
    {
        Http::fake(fn () => throw new ConnectionException('down'));

        $this->get(route('login'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('discordEnabled', false));
    }

    public function test_registration_is_gone(): void
    {
        $this->assertFalse(Route::has('register'));
        $this->get('/register')->assertNotFound();
        $this->post('/register', ['name' => 'x', 'email' => 'x@example.com', 'password' => 'password12', 'password_confirmation' => 'password12'])
            ->assertStatus(404);
    }

    public function test_dashboard_no_longer_needs_linked_accounts(): void
    {
        $this->assertNotContains('account.linked', Route::getRoutes()->getByName('dashboard')->gatherMiddleware());
    }

    // --- confirm in game --------------------------------------------------

    public function test_confirm_start_asks_the_mod_with_the_visitor_ip_and_shows_the_code(): void
    {
        $this->fakeMod([
            '*/api/auth/confirm/start' => Http::response(['requestId' => 'req-1', 'matchCode' => 'K7QD', 'expiresIn' => 120]),
        ]);

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.9'])
            ->startLogin()
            ->assertOk()
            ->assertExactJson(['matchCode' => 'K7QD', 'expiresIn' => 120]);

        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/api/auth/confirm/start')
            && $r->hasHeader('Authorization', 'Bearer neo_testkey_secret')
            && $r['minecraftName'] === 'Notch'
            && $r['clientIp'] === '203.0.113.9');
    }

    public function test_confirm_pending_then_confirmed_signs_in_and_creates_the_user(): void
    {
        $this->fakeMod([
            '*/api/auth/confirm/start' => Http::response(['requestId' => 'req-1', 'matchCode' => 'K7QD', 'expiresIn' => 120]),
            '*/api/auth/confirm/status*' => Http::sequence()
                ->push(['status' => 'pending'])
                ->push(['status' => 'confirmed', 'identity' => $this->identity()]),
        ]);

        $this->startLogin()->assertOk();

        $this->getJson(route('login.minecraft.status'))->assertOk()->assertExactJson(['status' => 'pending']);
        $this->assertGuest();

        $this->getJson(route('login.minecraft.status'))
            ->assertOk()
            ->assertJson(['status' => 'confirmed', 'redirect' => route('dashboard', absolute: false)]);

        $user = User::where('mc_uuid', self::UUID)->firstOrFail();
        $this->assertAuthenticatedAs($user);
        $this->assertSame('Notch', $user->mod_username);
        $this->assertSame('Notch', $user->mc_username);
        $this->assertSame('moderator', $user->role);
        $this->assertSame(false, $user->mod_has_password);
        // No mailbox behind a Minecraft account, so nobody is stuck on a verify-email page.
        $this->assertNotNull($user->email_verified_at);
        $this->assertSame('notch@mod.local', $user->email);

        // The status request carries the request id the server gave, not anything from the browser.
        Http::assertSent(fn (Request $r) => str_contains($r->url(), '/api/auth/confirm/status')
            && str_contains($r->url(), 'requestId=req-1'));
    }

    public function test_status_without_a_started_request_is_expired(): void
    {
        $this->fakeMod([]);
        $this->getJson(route('login.minecraft.status'))->assertOk()->assertExactJson(['status' => 'expired']);

        Http::assertSentCount(0);
    }

    public function test_confirm_denied_and_expired_are_reported_and_do_not_sign_in(): void
    {
        foreach (['denied', 'expired'] as $state) {
            $this->fakeMod([
                '*/api/auth/confirm/start' => Http::response(['requestId' => 'req-'.$state, 'matchCode' => 'ABCD', 'expiresIn' => 120]),
                '*/api/auth/confirm/status*' => Http::response(['status' => $state]),
            ]);

            $this->startLogin()->assertOk();
            $this->getJson(route('login.minecraft.status'))->assertExactJson(['status' => $state]);
            $this->assertGuest();

            // The request is over, a second poll does not ask the mod again.
            $this->getJson(route('login.minecraft.status'))->assertExactJson(['status' => 'expired']);
        }
    }

    public function test_player_not_online_is_reported(): void
    {
        $this->fakeMod(['*/api/auth/confirm/start' => Http::response(['success' => false, 'error' => 'not_online'], 404)]);

        $this->startLogin()
            ->assertStatus(422)
            ->assertJson(['status' => 'error', 'code' => 'not_online']);
    }

    public function test_no_access_from_the_mod_is_reported(): void
    {
        $this->fakeMod(['*/api/auth/confirm/start' => Http::response(['error' => 'no_access'], 403)]);

        $this->startLogin()->assertStatus(403)->assertJson(['code' => 'no_access']);
    }

    public function test_mod_rate_limit_is_reported(): void
    {
        $this->fakeMod(['*/api/auth/confirm/start' => Http::response(['error' => 'rate_limited'], 429)]);

        $this->startLogin()->assertStatus(429)->assertJson(['code' => 'rate_limited']);
    }

    public function test_unreachable_mod_is_reported(): void
    {
        Http::fake(fn () => throw new ConnectionException('down'));

        $this->startLogin()->assertStatus(503)->assertJson(['code' => 'unreachable']);
    }

    public function test_laravel_limits_confirm_requests_per_minecraft_name(): void
    {
        $this->fakeMod([
            '*/api/auth/confirm/start' => Http::response(['requestId' => 'r', 'matchCode' => 'ABCD', 'expiresIn' => 120]),
        ]);

        $this->startLogin()->assertOk();
        $this->startLogin()->assertOk();
        $this->startLogin()->assertOk();
        $this->startLogin()->assertStatus(429)->assertJson(['code' => 'rate_limited']);

        Http::assertSentCount(3);
    }

    public function test_laravel_limits_confirm_requests_per_ip(): void
    {
        $this->fakeMod([
            '*/api/auth/confirm/start' => Http::response(['requestId' => 'r', 'matchCode' => 'ABCD', 'expiresIn' => 120]),
        ]);

        foreach (range(1, 5) as $i) {
            $this->startLogin("Player{$i}")->assertOk();
        }
        $this->startLogin('Player6')->assertStatus(429);
    }

    public function test_minecraft_name_is_validated(): void
    {
        $this->fakeMod([]);

        $this->startLogin('not a name!')->assertStatus(422)->assertJson(['status' => 'error', 'code' => 'invalid']);
        $this->postJson(route('login.minecraft.start'), [])->assertStatus(422);

        Http::assertSentCount(0);
    }

    public function test_confirmed_login_of_an_admin_with_two_factor_goes_to_the_challenge(): void
    {
        $admin = User::factory()->admin()->withTwoFactor()->create([
            'mc_uuid' => self::UUID,
            'mod_username' => 'Notch',
        ]);

        $this->fakeMod([
            '*/api/auth/confirm/start' => Http::response(['requestId' => 'req-1', 'matchCode' => 'K7QD', 'expiresIn' => 120]),
            '*/api/auth/confirm/status*' => Http::response(['identity' => $this->identity(['role' => 'ADMIN'])]),
        ]);

        $this->startLogin()->assertOk();
        $this->getJson(route('login.minecraft.status'))
            ->assertJson(['status' => 'confirmed', 'redirect' => route('two-factor.login', absolute: false)]);

        // Not signed in until the second factor has been given.
        $this->assertGuest();

        $code = (new Google2FA)->getCurrentOtp($admin->fresh()->two_factor_secret);
        $this->post(route('two-factor.login.store'), ['code' => $code])
            ->assertRedirect(route('dashboard', absolute: false));
        $this->assertAuthenticatedAs($admin);
    }

    // --- the in-game /dashboard link --------------------------------------

    public function test_link_redeem_signs_in_and_creates_the_user(): void
    {
        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity()])]);

        $this->get(route('login.minecraft.redeem', ['token' => 'abc_DEF-123']))
            ->assertRedirect(route('dashboard', absolute: false));

        $user = User::where('mc_uuid', self::UUID)->firstOrFail();
        $this->assertAuthenticatedAs($user);
        $this->assertSame('moderator', $user->role);

        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/api/auth/link/redeem')
            && $r->hasHeader('Authorization', 'Bearer neo_testkey_secret')
            && $r['token'] === 'abc_DEF-123');
    }

    public function test_link_redeem_keeps_an_existing_user_in_step(): void
    {
        $existing = User::factory()->create([
            'name' => 'OldName',
            'role' => 'moderator',
        ]);
        $existing->forceFill(['mc_uuid' => self::UUID, 'mc_username' => 'OldName', 'mod_username' => 'OldName'])->save();

        // Name change in game, and the mod now says ADMIN.
        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity([
            'username' => 'OldName',
            'mcUsername' => 'NewName',
            'role' => 'ADMIN',
            'hasPassword' => true,
        ])])]);

        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertRedirect();

        $this->assertSame(1, User::count());
        $existing->refresh();
        $this->assertSame('NewName', $existing->mc_username);
        $this->assertSame('admin', $existing->role);
        $this->assertTrue($existing->mod_has_password);
        $this->assertAuthenticatedAs($existing);
    }

    public function test_link_redeem_matches_an_old_account_by_mod_username(): void
    {
        $legacy = User::factory()->create(['mod_username' => 'Notch']);
        $legacy->forceFill(['mod_username' => 'Notch'])->save();

        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity()])]);

        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertRedirect();

        $this->assertSame(1, User::count());
        $this->assertSame(self::UUID, $legacy->fresh()->mc_uuid);
        $this->assertAuthenticatedAs($legacy);
    }

    public function test_link_redeem_refuses_a_name_that_belongs_to_another_minecraft_account(): void
    {
        $other = User::factory()->create();
        $other->forceFill(['mc_uuid' => '11111111-1111-1111-1111-111111111111', 'mod_username' => 'Notch'])->save();

        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity()])]);

        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertStatus(409);

        $this->assertGuest();
        $this->assertSame('11111111-1111-1111-1111-111111111111', $other->fresh()->mc_uuid);
    }

    public function test_link_redeem_errors_show_a_friendly_page(): void
    {
        $cases = [
            [Http::response(['error' => 'invalid_or_expired'], 400), 400, 'invalid_or_expired'],
            [Http::response(['error' => 'no_access'], 403), 403, 'no_access'],
        ];

        foreach ($cases as [$answer, $status, $code]) {
            $this->fakeMod(['*/api/auth/link/redeem' => $answer]);

            $this->get(route('login.minecraft.redeem', ['token' => 'tok']))
                ->assertStatus($status)
                ->assertInertia(fn (Assert $page) => $page->component('Auth/MinecraftLoginError')->where('code', $code)->has('message'));
            $this->assertGuest();
        }
    }

    public function test_link_redeem_without_a_token_or_with_the_mod_down(): void
    {
        $this->get(route('login.minecraft.redeem'))
            ->assertStatus(400)
            ->assertInertia(fn (Assert $page) => $page->component('Auth/MinecraftLoginError')->where('code', 'invalid_or_expired'));

        Http::fake(fn () => throw new ConnectionException('down'));
        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))
            ->assertStatus(503)
            ->assertInertia(fn (Assert $page) => $page->where('code', 'unreachable'));
    }

    public function test_link_redeem_is_rate_limited_per_ip(): void
    {
        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['error' => 'invalid_or_expired'], 400)]);

        foreach (range(1, 10) as $i) {
            $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertStatus(400);
        }
        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertStatus(429);
    }

    public function test_link_redeem_of_an_admin_with_two_factor_goes_to_the_challenge(): void
    {
        $admin = User::factory()->admin()->withTwoFactor()->create();
        $admin->forceFill(['mc_uuid' => self::UUID, 'mod_username' => 'Notch'])->save();

        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity(['role' => 'ADMIN'])])]);

        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertRedirect(route('two-factor.login'));
        $this->assertGuest();
    }

    public function test_a_new_admin_must_still_set_up_two_factor_after_minecraft_login(): void
    {
        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity(['role' => 'ADMIN'])])]);

        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertRedirect(route('dashboard', absolute: false));

        $user = User::where('mc_uuid', self::UUID)->firstOrFail();
        $this->assertSame('admin', $user->role);
        $this->assertAuthenticatedAs($user);

        // EnsureTwoFactorEnabled still sends the admin to Profile before any dashboard page.
        $this->get(route('dashboard'))->assertRedirect(route('profile.edit'));
    }

    public function test_session_id_changes_on_login(): void
    {
        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity()])]);

        $this->get(route('login'));
        $before = session()->getId();

        $this->get(route('login.minecraft.redeem', ['token' => 'tok']))->assertRedirect();

        $this->assertNotSame($before, session()->getId());
    }

    public function test_unusable_random_password_for_minecraft_accounts(): void
    {
        $this->fakeMod(['*/api/auth/link/redeem' => Http::response(['identity' => $this->identity()])]);
        $this->get(route('login.minecraft.redeem', ['token' => 'tok']));
        auth()->logout();

        // With the mod down, the local fallback must not let a Minecraft-only account in.
        Http::fake(fn () => throw new ConnectionException('down'));
        $this->post(route('login'), ['login' => 'Notch', 'password' => 'password'])->assertSessionHasErrors('login');
        $this->assertGuest();
    }

    // --- password section on Profile ---------------------------------------

    private function minecraftUser(?bool $hasPassword = false): User
    {
        $user = User::factory()->create();
        $user->forceFill(['mc_uuid' => self::UUID, 'mod_username' => 'Notch', 'mod_has_password' => $hasPassword])->save();

        return $user;
    }

    public function test_profile_page_tells_the_form_whether_a_password_is_set(): void
    {
        $this->actingAs($this->minecraftUser(true))
            ->get(route('profile.edit'))
            ->assertInertia(fn (Assert $page) => $page
                ->where('minecraftPassword.managed', true)
                ->where('minecraftPassword.hasPassword', true));

        $this->actingAs(User::factory()->create())
            ->get(route('profile.edit'))
            ->assertInertia(fn (Assert $page) => $page->where('minecraftPassword.managed', false));
    }

    public function test_first_password_is_set_through_the_mod_as_a_server_caller(): void
    {
        $user = $this->minecraftUser(false);
        $this->fakeMod(['*/api/auth/password' => Http::response(['identity' => $this->identity(['hasPassword' => true])])]);

        $this->actingAs($user)
            ->put(route('profile.minecraft-password.update'), [
                'password' => 'a-good-password',
                'password_confirmation' => 'a-good-password',
            ])
            ->assertSessionHasNoErrors();

        Http::assertSent(fn (Request $r) => $r->method() === 'POST'
            && str_ends_with($r->url(), '/api/auth/password')
            && $r->hasHeader('Authorization', 'Bearer neo_testkey_secret')
            && $r['mcUuid'] === self::UUID
            && $r['newPassword'] === 'a-good-password'
            && ! isset($r['currentPassword']));

        $this->assertTrue($user->fresh()->mod_has_password);
    }

    public function test_changing_a_password_needs_and_sends_the_current_one(): void
    {
        $user = $this->minecraftUser(true);
        $this->fakeMod(['*/api/auth/password' => Http::response(['identity' => $this->identity(['hasPassword' => true])])]);

        $this->actingAs($user)
            ->put(route('profile.minecraft-password.update'), ['password' => 'a-good-password', 'password_confirmation' => 'a-good-password'])
            ->assertSessionHasErrors('current_password');
        Http::assertSentCount(0);

        $this->actingAs($user)
            ->put(route('profile.minecraft-password.update'), [
                'current_password' => 'old-password',
                'password' => 'a-good-password',
                'password_confirmation' => 'a-good-password',
            ])
            ->assertSessionHasNoErrors();

        Http::assertSent(fn (Request $r) => $r['currentPassword'] === 'old-password' && $r['newPassword'] === 'a-good-password');
    }

    public function test_mod_refusing_the_password_change_shows_an_error_and_changes_nothing(): void
    {
        $user = $this->minecraftUser(true);
        $oldHash = $user->password;
        $this->fakeMod(['*/api/auth/password' => Http::response(['error' => 'wrong_password'], 403)]);

        $this->actingAs($user)
            ->put(route('profile.minecraft-password.update'), [
                'current_password' => 'wrong',
                'password' => 'a-good-password',
                'password_confirmation' => 'a-good-password',
            ])
            ->assertSessionHasErrors('current_password');

        $this->assertSame($oldHash, $user->fresh()->password);
        $this->assertTrue($user->fresh()->mod_has_password);
    }

    public function test_short_passwords_are_rejected_before_the_mod_is_asked(): void
    {
        $this->fakeMod([]);
        $this->actingAs($this->minecraftUser(false))
            ->put(route('profile.minecraft-password.update'), ['password' => 'short', 'password_confirmation' => 'short'])
            ->assertSessionHasErrors('password');

        Http::assertSentCount(0);
    }

    public function test_password_can_be_removed(): void
    {
        $user = $this->minecraftUser(true);
        $oldHash = $user->password;
        $this->fakeMod(['*/api/auth/password' => Http::response(['identity' => $this->identity(['hasPassword' => false])])]);

        $this->actingAs($user)
            ->delete(route('profile.minecraft-password.destroy'), ['current_password' => 'old-password'])
            ->assertSessionHasNoErrors();

        Http::assertSent(fn (Request $r) => $r->method() === 'DELETE'
            && $r['mcUuid'] === self::UUID
            && $r['currentPassword'] === 'old-password');

        $user->refresh();
        $this->assertFalse($user->mod_has_password);
        $this->assertNotSame($oldHash, $user->password);
    }

    public function test_password_section_is_only_for_minecraft_accounts(): void
    {
        $this->fakeMod([]);
        $this->actingAs(User::factory()->create())
            ->put(route('profile.minecraft-password.update'), ['password' => 'a-good-password', 'password_confirmation' => 'a-good-password'])
            ->assertForbidden();

        Http::assertSentCount(0);
    }

    public function test_the_two_factor_service_is_still_what_parks_the_login(): void
    {
        // Guards the contract this file relies on: startChallenge() stores the pending account.
        $this->assertTrue(method_exists(TwoFactorAuthentication::class, 'startChallenge'));
    }
}
