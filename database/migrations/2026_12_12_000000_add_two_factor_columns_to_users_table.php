<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // TOTP shared secret, stored encrypted with APP_KEY (User casts it as
            // 'encrypted'). Set as soon as setup starts, but 2FA only counts as
            // active once two_factor_confirmed_at is set too.
            $table->text('two_factor_secret')->nullable()->after('password');
            // Encrypted JSON list of SHA-256 hashes of the single-use recovery
            // codes. The plaintext codes are only ever shown once, right after
            // they are generated.
            $table->text('two_factor_recovery_codes')->nullable()->after('two_factor_secret');
            $table->timestamp('two_factor_confirmed_at')->nullable()->after('two_factor_recovery_codes');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'two_factor_secret',
                'two_factor_recovery_codes',
                'two_factor_confirmed_at',
            ]);
        });
    }
};
