<?php

namespace Tests\Feature;

use App\Http\Middleware\HandleInertiaRequests;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Tests\TestCase;

/**
 * The auth.user Inertia prop is sent to the browser on every page, so it must be
 * an explicit allow-list rather than the serialized User model.
 */
class SharedAuthUserPropTest extends TestCase
{
    use RefreshDatabase;

    private const ALLOWED_KEYS = [
        'id',
        'name',
        'email',
        'email_verified_at',
        'role',
        'discord_id',
        'mc_uuid',
        'mc_username',
        'permissions',
    ];

    private function sharedProps(?User $user): array
    {
        $request = Request::create('/profile');
        $request->setLaravelSession($this->app['session.store']);
        $request->setUserResolver(fn () => $user);

        return app(HandleInertiaRequests::class)->share($request);
    }

    public function test_shared_auth_user_contains_only_allow_listed_keys(): void
    {
        $user = User::factory()->create();
        $user->forceFill([
            'role' => 'admin',
            'discord_id' => 'fake-discord-id',
            'mc_uuid' => '069a79f4-44e9-4726-a5be-fca90e38aaf5',
            'mc_username' => 'Notch',
            'permissions' => [['tab' => 'players', 'canRead' => true, 'canWrite' => false]],
            'remember_token' => 'secret-remember-token',
        ])->save();

        $shared = $this->sharedProps($user->fresh())['auth']['user'];

        $this->assertIsArray($shared);
        $this->assertEqualsCanonicalizing(self::ALLOWED_KEYS, array_keys($shared));
        $this->assertArrayNotHasKey('password', $shared);
        $this->assertArrayNotHasKey('remember_token', $shared);

        $this->assertSame($user->id, $shared['id']);
        $this->assertSame('admin', $shared['role']);
        $this->assertSame('Notch', $shared['mc_username']);
        $this->assertSame('fake-discord-id', $shared['discord_id']);
        $this->assertSame([['tab' => 'players', 'canRead' => true, 'canWrite' => false]], $shared['permissions']);
        $this->assertIsString($shared['email_verified_at']);
    }

    public function test_shared_auth_user_is_null_when_logged_out(): void
    {
        $this->assertNull($this->sharedProps(null)['auth']['user']);
    }

    public function test_rendered_page_never_exposes_password_or_remember_token(): void
    {
        $user = User::factory()->create(['remember_token' => 'secret-remember-token']);

        $response = $this->actingAs($user)->get('/profile');

        $response->assertOk();

        $shared = $response->viewData('page')['props']['auth']['user'];
        $this->assertEqualsCanonicalizing(self::ALLOWED_KEYS, array_keys($shared));

        $response->assertDontSee('secret-remember-token');
        $response->assertDontSee($user->password, false);
    }
}
