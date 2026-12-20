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
        // Whether the mod has a dashboard password for this account (identity.hasPassword).
        // Null means "not known yet" (accounts that have not logged in since this column
        // existed); the Profile page then lets the player try without being told either way.
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('mod_has_password')->nullable()->after('mod_username');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('mod_has_password');
        });
    }
};
