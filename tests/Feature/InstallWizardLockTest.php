<?php

namespace Tests\Feature;

use App\Services\ConfigService;
use App\Services\InstallService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class InstallWizardLockTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    /** @return array<int, RoutingRoute> every route named install.* */
    private function installRoutes(): array
    {
        $routes = collect(Route::getRoutes()->getRoutes())
            ->filter(fn (RoutingRoute $route) => str_starts_with((string) $route->getName(), 'install.'))
            ->values()
            ->all();

        $this->assertNotEmpty($routes, 'Expected install.* routes to be registered.');

        return $routes;
    }

    private function fakeInstalled(bool $installed, ?callable $extra = null): void
    {
        $this->mock(InstallService::class, function ($mock) use ($installed, $extra) {
            $mock->shouldReceive('isInstalled')->andReturn($installed);
            if ($extra) {
                $extra($mock);
            }
        });
    }

    // --- Installed: everything is locked ------------------------------------

    public function test_every_install_route_carries_the_lock_middleware(): void
    {
        foreach ($this->installRoutes() as $route) {
            $this->assertContains(
                'install.locked',
                $route->gatherMiddleware(),
                "Route {$route->getName()} is missing the install.locked middleware."
            );
        }
    }

    public function test_every_install_route_is_blocked_once_installed(): void
    {
        $this->fakeInstalled(true, function ($mock) {
            $mock->shouldNotReceive('writeEnv');
            $mock->shouldNotReceive('runMigrations');
            $mock->shouldNotReceive('finish');
            $mock->shouldNotReceive('testDatabaseConnection');
            $mock->shouldNotReceive('checkRequirements');
        });
        $this->mock(ConfigService::class, function ($mock) {
            $mock->shouldNotReceive('updateMcApiUrl');
            $mock->shouldNotReceive('connectWithApiKey');
        });

        $payload = [
            'url' => 'http://attacker.example:8080',
            'apiKey' => 'attacker-key',
            'appUrl' => 'http://attacker.example',
            'driver' => 'sqlite',
        ];

        $checked = 0;

        foreach ($this->installRoutes() as $route) {
            $uri = '/'.ltrim($route->uri(), '/');

            foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                // Even a request carrying a "connected" wizard session must be refused.
                $response = $this->withSession(['install_api_connected' => true])
                    ->call($method, $uri, $method === 'GET' ? [] : $payload);

                if ($method === 'GET') {
                    $response->assertRedirect('/');
                } else {
                    $response->assertNotFound();
                }

                $checked++;
            }
        }

        // 5 GET pages (index, requirements, environment, migrate, finish) plus
        // 5 POST actions (api-key, environment test/save, migrate run, finish run).
        $this->assertGreaterThanOrEqual(10, $checked);
    }

    // --- Not installed: the wizard works as before --------------------------

    public function test_api_key_step_renders_when_not_installed(): void
    {
        $this->fakeInstalled(false);

        $this->get(route('install.index'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Install/ApiKey'));
    }

    public function test_api_key_connect_works_when_not_installed(): void
    {
        $this->fakeInstalled(false);
        $this->mock(ConfigService::class, function ($mock) {
            $mock->shouldReceive('updateMcApiUrl')->once()->with('http://mc.example:8080');
            $mock->shouldReceive('connectWithApiKey')->once()->with('good-key')
                ->andReturn(['success' => true, 'message' => 'ok']);
        });

        $this->post(route('install.api-key'), ['url' => 'http://mc.example:8080', 'apiKey' => 'good-key'])
            ->assertRedirect(route('install.requirements'))
            ->assertSessionHas('install_api_connected', true);
    }

    public function test_later_steps_still_require_the_api_key_step_when_not_installed(): void
    {
        $this->fakeInstalled(false);

        $this->get(route('install.requirements'))->assertRedirect(route('install.index'));
        $this->post(route('install.migrate.run'))->assertRedirect(route('install.index'));
    }

    public function test_full_wizard_runs_when_not_installed(): void
    {
        $this->fakeInstalled(false, function ($mock) {
            $mock->shouldReceive('checkRequirements')->once()->andReturn(['checks' => [], 'allPassed' => true]);
            $mock->shouldReceive('testDatabaseConnection')->once()
                ->andReturn(['success' => true, 'message' => 'SQLite file ready.']);
            $mock->shouldReceive('productionEnv')->once()->with('http://dash.example')
                ->andReturn(['APP_ENV' => 'production', 'APP_DEBUG' => 'false']);
            $mock->shouldReceive('writeEnv')->once();
            $mock->shouldReceive('runMigrations')->once()->andReturn(['success' => true, 'log' => '']);
            $mock->shouldReceive('finish')->once();
        });

        $session = ['install_api_connected' => true];

        $this->withSession($session)->get(route('install.requirements'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Install/Requirements'));

        $this->withSession($session)->get(route('install.environment'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Install/Environment'));

        $this->withSession($session)->post(route('install.environment.test'), ['driver' => 'sqlite'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->withSession($session)
            ->post(route('install.environment.save'), ['appUrl' => 'http://dash.example', 'driver' => 'sqlite'])
            ->assertRedirect(route('install.migrate'));

        $this->withSession($session)->get(route('install.migrate'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Install/Migrate'));

        $this->withSession($session)->post(route('install.migrate.run'))
            ->assertRedirect(route('install.finish'));

        $this->withSession($session)->get(route('install.finish'))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Install/Finish'));

        $this->withSession($session)->post(route('install.finish.run'))
            ->assertRedirect(route('register'))
            ->assertSessionHas('install_bootstrap_admin', true);
    }
}
