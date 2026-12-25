<?php

namespace App\Support;

use Illuminate\Encryption\Encrypter;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Env;
use Illuminate\Support\Facades\File;

/**
 * Shared by InstallService (setup wizard) and ConfigService (post-install
 * runtime config edits) — both need to upsert KEY=value pairs into .env.
 */
trait WritesEnvFile
{
    /**
     * Upserts KEY=value pairs into .env, quoting any value containing
     * whitespace. Creates .env from .env.example first if it's somehow
     * still missing (the shipped installer package always includes a
     * working one, but this keeps callers from hard-crashing if someone
     * deleted it by hand).
     */
    public function writeEnv(array $updates): void
    {
        // environmentFilePath() rather than base_path('.env') so this honours
        // Application::useEnvironmentPath()/loadEnvironmentFrom(), the same
        // file Laravel itself (and key:generate) reads.
        $path = app()->environmentFilePath();

        if (! File::exists($path)) {
            $example = base_path('.env.example');
            File::put($path, File::exists($example) ? File::get($example) : '');
        }

        $contents = File::get($path);

        foreach ($updates as $key => $value) {
            $contents = $this->upsertEnvLine($contents, $key, $value);
        }

        $contents = $this->ensureAppKey($contents);

        File::put($path, $contents);

        Artisan::call('config:clear');
    }

    private function upsertEnvLine(string $contents, string $key, mixed $value): string
    {
        $formatted = preg_match('/\s/', (string) $value) ? '"'.addslashes((string) $value).'"' : $value;
        $line = "{$key}={$formatted}";

        if (preg_match("/^{$key}=.*$/m", $contents)) {
            // A callback, not a replacement string: preg_replace reads "\\" and "$1" in the
            // replacement, which turned an escaped Windows path ("D:\\ADrive...") back into
            // "D:\ADrive...", an escape sequence .env can't parse, and would mangle a password
            // containing "$" or "\".
            return preg_replace_callback("/^{$key}=.*$/m", fn () => $line, $contents);
        }

        return rtrim($contents)."\n{$line}\n";
    }

    /**
     * Never leaves APP_KEY blank in the written file. Without a key every
     * request 500s (cookie/session encryption), and a key that only lived in
     * the cached config would be lost on the next config:clear. The key is
     * generated here, written to .env only, and never returned to a caller,
     * so it can't end up in a response or an Inertia prop. A key supplied
     * through the real process environment (the host's env vars, which
     * Dotenv never overrides) is left alone. A key that is only present in
     * the running config (e.g. a cached config) is persisted as-is instead
     * of being replaced, so already-encrypted data stays readable.
     */
    private function ensureAppKey(string $contents): string
    {
        if (preg_match('/^APP_KEY=["\']?[^"\'\s]+/m', $contents) === 1) {
            return $contents;
        }

        if (filled(Env::get('APP_KEY'))) {
            return $contents;
        }

        $key = config('app.key')
            ?: 'base64:'.base64_encode(Encrypter::generateKey((string) config('app.cipher', 'AES-256-CBC')));
        config(['app.key' => $key]);

        return $this->upsertEnvLine($contents, 'APP_KEY', $key);
    }

    /** Shows only the last 4 characters of a secret, for a "you already have one set" UI. */
    protected function maskSecret(?string $value): ?string
    {
        if (! $value) {
            return null;
        }

        return strlen($value) <= 4
            ? str_repeat('•', strlen($value))
            : str_repeat('•', strlen($value) - 4).substr($value, -4);
    }
}
