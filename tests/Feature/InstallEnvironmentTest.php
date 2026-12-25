<?php

namespace Tests\Feature;

use App\Providers\AppServiceProvider;
use App\Services\InstallService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * Covers the production .env values the /install wizard's Environment step
 * writes, APP_KEY handling, and the production-only https URL scheme.
 * Every test points the app at a throwaway .env in a temp directory, so the
 * real .env of whoever runs the suite is never touched.
 */
class InstallEnvironmentTest extends TestCase
{
    use RefreshDatabase;

    private string $envDir;

    private array $originalEnvKey = [];

    protected function setUp(): void
    {
        parent::setUp();

        $this->envDir = sys_get_temp_dir().DIRECTORY_SEPARATOR.'ne-install-env-'.bin2hex(random_bytes(6));
        File::ensureDirectoryExists($this->envDir);
        File::put(
            $this->envDir.DIRECTORY_SEPARATOR.'.env',
            File::get(base_path('.env.example')),
        );
        $this->app->useEnvironmentPath($this->envDir);

        $this->originalEnvKey = [
            'server' => $_SERVER['APP_KEY'] ?? null,
            'env' => $_ENV['APP_KEY'] ?? null,
            'getenv' => getenv('APP_KEY'),
        ];
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->envDir);

        foreach (['server' => '_SERVER', 'env' => '_ENV'] as $k => $global) {
            if ($this->originalEnvKey[$k] === null) {
                unset($GLOBALS[$global]['APP_KEY']);
            } else {
                $GLOBALS[$global]['APP_KEY'] = $this->originalEnvKey[$k];
            }
        }
        $this->originalEnvKey['getenv'] === false
            ? putenv('APP_KEY')
            : putenv('APP_KEY='.$this->originalEnvKey['getenv']);

        parent::tearDown();
    }

    private function writtenEnv(): string
    {
        return File::get($this->envDir.DIRECTORY_SEPARATOR.'.env');
    }

    /** Simulates a host whose process environment provides no APP_KEY. */
    private function withoutProcessAppKey(): void
    {
        $_SERVER['APP_KEY'] = '';
        $_ENV['APP_KEY'] = '';
        putenv('APP_KEY=');
    }

    private function fakeKey(): string
    {
        // Fixed, obviously-fake test key: not a secret.
        return 'base64:'.base64_encode(str_repeat('t', 32));
    }

    private function saveEnvironment(string $appUrl)
    {
        config(['app.key' => $this->fakeKey()]);
        $this->partialMock(InstallService::class, fn ($mock) => $mock->shouldReceive('isInstalled')->andReturn(false));

        return $this->withSession(['install_api_connected' => true])
            ->post(route('install.environment.save'), [
                'appUrl' => $appUrl,
                'driver' => 'sqlite',
            ]);
    }

    public function test_environment_step_writes_production_values_for_an_https_url(): void
    {
        $this->saveEnvironment('https://dash.example.com')
            ->assertRedirect(route('install.migrate'));

        $env = $this->writtenEnv();
        $this->assertMatchesRegularExpression('/^APP_URL=https:\/\/dash\.example\.com$/m', $env);
        $this->assertMatchesRegularExpression('/^APP_ENV=production$/m', $env);
        $this->assertMatchesRegularExpression('/^APP_DEBUG=false$/m', $env);
        $this->assertMatchesRegularExpression('/^SESSION_SECURE_COOKIE=true$/m', $env);
        $this->assertMatchesRegularExpression('/^SESSION_HTTP_ONLY=true$/m', $env);
        $this->assertMatchesRegularExpression('/^SESSION_SAME_SITE=lax$/m', $env);
        $this->assertDoesNotMatchRegularExpression('/^APP_DEBUG=true$/m', $env);
        $this->assertDoesNotMatchRegularExpression('/^APP_ENV=local$/m', $env);
    }

    public function test_environment_step_does_not_mark_the_cookie_secure_for_a_plain_http_url(): void
    {
        $this->saveEnvironment('http://192.168.1.10:8000')
            ->assertRedirect(route('install.migrate'));

        $env = $this->writtenEnv();
        $this->assertMatchesRegularExpression('/^APP_ENV=production$/m', $env);
        $this->assertMatchesRegularExpression('/^APP_DEBUG=false$/m', $env);
        $this->assertMatchesRegularExpression('/^SESSION_SECURE_COOKIE=false$/m', $env);
    }

    public function test_environment_step_response_never_contains_the_app_key(): void
    {
        $response = $this->saveEnvironment('https://dash.example.com');

        $this->assertStringNotContainsString($this->fakeKey(), (string) $response->getContent());
        $this->assertStringNotContainsString($this->fakeKey(), json_encode($response->headers->all()));
    }

    public function test_requirements_page_reports_app_key_without_revealing_it(): void
    {
        config(['app.key' => $this->fakeKey()]);
        $this->withoutVite();
        $this->partialMock(InstallService::class, fn ($mock) => $mock->shouldReceive('isInstalled')->andReturn(false));

        $response = $this->withSession(['install_api_connected' => true])
            ->get(route('install.requirements'))
            ->assertOk();

        $content = (string) $response->getContent();
        $this->assertStringNotContainsString($this->fakeKey(), $content);
        $this->assertStringNotContainsString(base64_encode(str_repeat('t', 32)), $content);
    }

    public function test_writing_env_generates_an_app_key_when_none_is_set(): void
    {
        $this->withoutProcessAppKey();
        config(['app.key' => null]);
        $this->assertMatchesRegularExpression('/^APP_KEY=$/m', $this->writtenEnv());

        app(InstallService::class)->writeEnv(['APP_URL' => 'https://dash.example.com']);

        $this->assertMatchesRegularExpression('/^APP_KEY=base64:(\S+)$/m', $this->writtenEnv(), 'APP_KEY must never be left blank');
        preg_match('/^APP_KEY=base64:(\S+)$/m', $this->writtenEnv(), $m);
        $this->assertSame(32, strlen(base64_decode($m[1], true)));
        $this->assertSame('base64:'.$m[1], config('app.key'));
    }

    public function test_writing_env_keeps_an_existing_app_key(): void
    {
        $this->withoutProcessAppKey();
        $existing = $this->fakeKey();
        File::put(
            $this->envDir.DIRECTORY_SEPARATOR.'.env',
            preg_replace('/^APP_KEY=.*$/m', 'APP_KEY='.$existing, $this->writtenEnv()),
        );
        config(['app.key' => null]);

        app(InstallService::class)->writeEnv(['APP_URL' => 'https://dash.example.com']);

        $this->assertMatchesRegularExpression('/^APP_KEY='.preg_quote($existing, '/').'$/m', $this->writtenEnv());
        $this->assertSame(1, preg_match_all('/^APP_KEY=/m', $this->writtenEnv()));
    }

    public function test_writing_env_persists_a_config_only_app_key_instead_of_replacing_it(): void
    {
        $this->withoutProcessAppKey();
        config(['app.key' => $this->fakeKey()]);

        app(InstallService::class)->writeEnv(['APP_URL' => 'https://dash.example.com']);

        $this->assertMatchesRegularExpression('/^APP_KEY='.preg_quote($this->fakeKey(), '/').'$/m', $this->writtenEnv());
    }

    public function test_production_env_values(): void
    {
        $service = app(InstallService::class);

        $this->assertSame([
            'APP_ENV' => 'production',
            'APP_DEBUG' => 'false',
            'SESSION_SECURE_COOKIE' => 'true',
            'SESSION_HTTP_ONLY' => 'true',
            'SESSION_SAME_SITE' => 'lax',
        ], $service->productionEnv('HTTPS://Dash.Example.com/'));

        $this->assertSame('false', $service->productionEnv('http://192.168.1.10')['SESSION_SECURE_COOKIE']);
        $this->assertSame('production', $service->productionEnv('http://dash.example.com')['APP_ENV']);
    }

    public function test_production_env_leaves_local_development_urls_alone(): void
    {
        $service = app(InstallService::class);

        foreach ([
            'http://localhost',
            'http://localhost:8000',
            'http://127.0.0.1:8000',
            'http://[::1]:8000',
            'http://neoessentials-dashboard.test',
            'https://dash.localhost',
        ] as $url) {
            $this->assertSame([
                'SESSION_HTTP_ONLY' => 'true',
                'SESSION_SAME_SITE' => 'lax',
            ], $service->productionEnv($url), $url);
        }
    }

    public function test_environment_step_keeps_local_values_for_a_localhost_url(): void
    {
        $this->saveEnvironment('http://localhost:8000')
            ->assertRedirect(route('install.migrate'));

        $env = $this->writtenEnv();
        $this->assertMatchesRegularExpression('/^APP_URL=http:\/\/localhost:8000$/m', $env);
        $this->assertMatchesRegularExpression('/^APP_ENV=local$/m', $env);
        $this->assertMatchesRegularExpression('/^APP_DEBUG=true$/m', $env);
        $this->assertDoesNotMatchRegularExpression('/^SESSION_SECURE_COOKIE=/m', $env);
        $this->assertMatchesRegularExpression('/^SESSION_HTTP_ONLY=true$/m', $env);
    }

    public function test_https_scheme_is_forced_in_production_when_app_url_is_https(): void
    {
        $this->app['env'] = 'production';
        config(['app.url' => 'https://dash.example.com']);
        $this->partialMock(InstallService::class, fn ($mock) => $mock->shouldReceive('isInstalled')->andReturn(true));

        (new AppServiceProvider($this->app))->boot();

        $this->assertStringStartsWith('https://', url('/dashboard'));
    }

    public function test_https_scheme_is_not_forced_while_the_wizard_runs_over_plain_http(): void
    {
        $this->app['env'] = 'production';
        config(['app.url' => 'https://dash.example.com']);
        $this->partialMock(InstallService::class, fn ($mock) => $mock->shouldReceive('isInstalled')->andReturn(false));

        (new AppServiceProvider($this->app))->boot();

        $this->assertStringStartsWith('http://', url('/install'));
    }

    public function test_https_scheme_is_forced_before_install_when_the_request_is_already_secure(): void
    {
        $this->app['env'] = 'production';
        config(['app.url' => 'https://dash.example.com']);
        $this->partialMock(InstallService::class, fn ($mock) => $mock->shouldNotReceive('isInstalled'));
        $this->app->instance('request', Request::create('https://dash.example.com/install'));

        (new AppServiceProvider($this->app))->boot();

        // Even for a later plain-http request (e.g. a proxy hop), URLs stay https.
        $this->app->instance('request', Request::create('http://dash.example.com/install'));
        $this->assertStringStartsWith('https://', url('/install'));
    }

    public function test_deciding_the_url_scheme_never_breaks_boot(): void
    {
        $this->app['env'] = 'production';
        config(['app.url' => 'https://dash.example.com']);
        $this->partialMock(InstallService::class, fn ($mock) => $mock->shouldReceive('isInstalled')->andThrow(new \RuntimeException('no database yet')));

        (new AppServiceProvider($this->app))->boot();

        $this->assertStringStartsWith('http://', url('/install'));
    }

    public function test_https_scheme_is_not_forced_outside_production(): void
    {
        $this->app['env'] = 'local';
        config(['app.url' => 'https://dash.example.com']);

        (new AppServiceProvider($this->app))->boot();

        $this->assertStringStartsWith('http://', url('/dashboard'));
    }

    public function test_https_scheme_is_not_forced_in_production_when_app_url_is_http(): void
    {
        $this->app['env'] = 'production';
        config(['app.url' => 'http://192.168.1.10:8000']);

        (new AppServiceProvider($this->app))->boot();

        $this->assertStringStartsWith('http://', url('/dashboard'));
    }

    public function test_writing_env_keeps_backslashes_in_a_windows_sqlite_path(): void
    {
        // The wizard writes database_path('database.sqlite'), which on Windows is full of
        // backslashes. preg_replace used to eat one of each escaped pair, leaving "\A"-style
        // sequences that phpdotenv refuses ("unexpected escape sequence"), so the next page 500'd.
        $path = 'D:\\Games\\Minecraft Mod Development\\Dashboard\\database\\database.sqlite';
        // Only replacing a line that is already there went wrong; appending was fine.
        File::append($this->envDir.DIRECTORY_SEPARATOR.'.env', "\nDB_DATABASE=laravel\n");

        app(InstallService::class)->writeEnv(['DB_DATABASE' => $path]);

        $parsed = \Dotenv\Dotenv::parse(File::get($this->envDir.DIRECTORY_SEPARATOR.'.env'));
        $this->assertSame($path, $parsed['DB_DATABASE']);
    }

    public function test_writing_env_keeps_dollar_signs_and_backslashes_in_a_password(): void
    {
        $password = 'p$1 se\\cret$&';
        File::append($this->envDir.DIRECTORY_SEPARATOR.'.env', "\nDB_PASSWORD=old\n");

        app(InstallService::class)->writeEnv(['DB_PASSWORD' => $password]);

        $parsed = \Dotenv\Dotenv::parse(File::get($this->envDir.DIRECTORY_SEPARATOR.'.env'));
        $this->assertSame($password, $parsed['DB_PASSWORD']);
    }
}
