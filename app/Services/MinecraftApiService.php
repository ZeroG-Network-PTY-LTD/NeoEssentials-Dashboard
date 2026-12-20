<?php

namespace App\Services;

use App\Exceptions\MinecraftApiUnreachableException;
use App\Models\McConnection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Single point of contact between the dashboard and the mod's embedded
 * HTTP API. Every controller talks to the mod through this class — nothing
 * else in the app should call Http::/... directly against MC_API_URL.
 *
 * Also acts as an anti-corruption layer: the mod's JSON field names/shapes
 * (username-keyed player actions, `world` instead of `dimension`, millisecond
 * timestamps, etc.) are mapped here into the exact shapes the Inertia pages
 * and resources/js/types/minecraft.ts expect, so nothing above this class
 * needs to know about the mod's actual REST contract.
 */
class MinecraftApiService
{
    private string $baseUrl;
    private string $serviceApiKey;
    private int $timeout;
    private int $cacheTtl;

    public function __construct()
    {
        $this->baseUrl = rtrim((string) config('minecraft.api_url'), '/');
        // Pairing credentials live in the mc_connection table, not .env/config — see the
        // mc_connection migration for why (filesystem-write requirements, concurrency safety).
        // McConnection::getAttribute() already fails soft on a DecryptException (see its
        // docblock) — an undecryptable stored key surfaces here as null, not a crash.
        $this->serviceApiKey = (string) (McConnection::current()->api_key ?? '');
        $this->timeout = (int) config('minecraft.timeout');
        $this->cacheTtl = (int) config('minecraft.cache_ttl');
    }

    // --- Status / players -----------------------------------------------

    /**
     * Server name and Minecraft/mod version, from GET /api/server/profile. Cached much longer
     * than status()/players() (5 minutes, not 3 seconds) since this only changes on a server
     * restart or mod update, not every tick. Used by DashboardLayout's sidebar, which used to
     * show this as a hardcoded "survival · 1.21.1" string that never reflected the real server.
     */
    public function serverProfile(): array
    {
        return Cache::remember('mc_api:server_profile', 300, function () {
            $profile = $this->get('api/server/profile');

            return [
                'serverName' => $profile['serverName'] ?? null,
                'minecraftVersion' => $profile['minecraftVersion'] ?? null,
            ];
        });
    }

    /** Server status: TPS, uptime, online count, memory. Cached briefly. */
    public function status(): array
    {
        return Cache::remember('mc_api:status', $this->cacheTtl, function () {
            $status = $this->get('api/server/status');
            $performance = $this->get('api/stats/performance');

            return [
                'online' => (bool) ($status['online'] ?? false),
                'tps' => (float) ($status['tps'] ?? 0),
                'uptimeSeconds' => (int) round(($status['uptimeMillis'] ?? 0) / 1000),
                'onlineCount' => (int) ($status['playersOnline'] ?? 0),
                'maxPlayers' => (int) ($status['playersMax'] ?? 0),
                'memoryUsedMb' => (int) ($performance['memUsedMb'] ?? 0),
                'memoryMaxMb' => (int) ($performance['memMaxMb'] ?? 0),
            ];
        });
    }

    /** Raw /api/player/online payload — {players: [...online], offlinePlayers: [...]}. Cached briefly. */
    private function rawPlayerData(): array
    {
        return Cache::remember('mc_api:players', $this->cacheTtl, fn () => $this->get('api/player/online'));
    }

    /**
     * Online players, shaped to match the McPlayer type. Cached briefly.
     *
     * The mod's response key here is 'players', not 'online' — a stale read of a key that
     * never existed used to silently return an empty list unconditionally, meaning every
     * player-targeting action on the dashboard (kick/ban/mute/teleport/heal, all of which
     * resolve a UUID back to a username via this same list) failed with "player not online"
     * regardless of who was actually connected.
     */
    public function players(): array
    {
        $online = $this->rawPlayerData()['players'] ?? [];

        return array_map(fn (array $p) => [
            'uuid' => $p['uuid'],
            'username' => $p['username'],
            // The mod doesn't have a "rank" concept exposed cheaply for a bulk
            // player list (that would mean one /api/permissions lookup per
            // player) — approximate it from operator status instead.
            'rank' => ($p['operator'] ?? false) ? 'op' : 'player',
            'online' => true,
            'health' => (float) ($p['health'] ?? 20),
            'maxHealth' => (float) ($p['maxHealth'] ?? 20),
            'hunger' => (float) ($p['foodLevel'] ?? 20),
            'dimension' => $p['dimension'] ?? 'minecraft:overworld',
            'x' => (float) ($p['x'] ?? 0),
            'y' => (float) ($p['y'] ?? 0),
            'z' => (float) ($p['z'] ?? 0),
            'playtimeMinutes' => (int) ($p['playtimeMinutes'] ?? 0),
            'firstJoined' => $p['firstJoined'] ?? null,
            'gamemode' => $p['gamemode'] ?? null,
            'balance' => 0, // fetch via economyLeaderboard() if needed
        ], $online);
    }

    /**
     * Recently-active offline players (up to the mod's own cap, currently 50 — anyone beyond
     * that needs the explicit lookup instead). Lets the Players page show a real roster by
     * default without requiring a search, while `lookupPlayer()` covers anyone not in this list.
     */
    public function offlinePlayers(): array
    {
        $offline = $this->rawPlayerData()['offlinePlayers'] ?? [];

        return array_map(fn (array $p) => [
            'uuid' => $p['uuid'],
            'username' => $p['username'],
            'lastSeen' => $p['lastSeen'] ?? 'Unknown',
            'playtimeMinutes' => (int) ($p['playtimeMinutes'] ?? 0),
            'firstJoined' => $p['firstJoined'] ?? null,
            'gamemode' => $p['gamemode'] ?? null,
        ], $offline);
    }

    // --- API keys (ApiKeyEndpoint — used here for self-revoke on unpair, see
    // ConfigService::unpair()) -------------------------------------------------

    public function revokeApiKey(string $keyId): array
    {
        return $this->delete("api/apikeys/{$keyId}");
    }

    /**
     * Look up a single player by name whether or not they're online or in the recent-offline
     * roster above — resolves via the mod's profile cache / Mojang API fallback, for servers
     * with more players than the roster's cap.
     */
    public function lookupPlayer(string $username): array
    {
        return $this->get("api/player/lookup/{$username}");
    }

    // --- Player actions (identifier is a username, per the mod's contract) --

    public function teleportPlayer(string $username, array $payload): array
    {
        return $this->post("api/player/teleport/{$username}", $payload);
    }

    public function healPlayer(string $username): array
    {
        return $this->post("api/player/heal/{$username}", []);
    }

    public function kickPlayer(string $username, string $reason): array
    {
        return $this->post("api/player/kick/{$username}", ['reason' => $reason]);
    }

    public function banPlayer(string $username, string $reason, ?string $duration = null): array
    {
        return $this->post('api/moderation/ban', [
            'target' => $username,
            'playerName' => $username,
            'reason' => $reason,
            'type' => 'NAME',
            'duration' => $duration ? (int) $duration : -1, // seconds; -1 = permanent
        ]);
    }

    public function mutePlayer(string $username, ?string $duration = null): array
    {
        return $this->post('api/moderation/mute', [
            'targetName' => $username,
            'duration' => $duration ? (int) $duration : null, // seconds; omit = indefinite
        ]);
    }

    public function setGamemode(string $username, string $gamemode): array
    {
        return $this->post("api/player/gamemode/{$username}", ['gamemode' => $gamemode]);
    }

    public function getBalance(string $username): array
    {
        return $this->get("api/economy/{$username}");
    }

    public function getInventory(string $username): array
    {
        return $this->get("api/player/inventory/{$username}");
    }

    // --- Player state toggles (online players only) ------------------------

    public function setFly(string $username, ?bool $enable = null): array
    {
        return $this->post("api/player/fly/{$username}", $enable === null ? [] : ['enable' => $enable]);
    }

    public function setGod(string $username, ?bool $enable = null): array
    {
        return $this->post("api/player/god/{$username}", $enable === null ? [] : ['enable' => $enable]);
    }

    public function feedPlayer(string $username): array
    {
        return $this->post("api/player/feed/{$username}", []);
    }

    public function extinguishPlayer(string $username): array
    {
        return $this->post("api/player/extinguish/{$username}", []);
    }

    public function setSpeed(string $username, string $type, float $speed): array
    {
        return $this->post("api/player/speed/{$username}", ['type' => $type, 'speed' => $speed]);
    }

    public function setNickname(string $username, ?string $nickname): array
    {
        return $this->post("api/player/nickname/{$username}", ['nickname' => $nickname]);
    }

    // --- Freeze / vanish / jail ---------------------------------------------

    public function freezeStatus(string $username): array
    {
        return $this->get("api/moderation/freeze/{$username}");
    }

    public function freezePlayer(string $targetName, ?string $reason = null): array
    {
        return $this->post('api/moderation/freeze', ['targetName' => $targetName, 'reason' => $reason]);
    }

    public function unfreezePlayer(string $username): array
    {
        return $this->delete("api/moderation/freeze/{$username}");
    }

    public function vanishStatus(string $username): array
    {
        return $this->get("api/moderation/vanish/{$username}");
    }

    public function vanishPlayer(string $targetName): array
    {
        return $this->post('api/moderation/vanish', ['targetName' => $targetName]);
    }

    public function unvanishPlayer(string $username): array
    {
        return $this->delete("api/moderation/vanish/{$username}");
    }

    public function jailLocations(): array
    {
        return $this->get('api/moderation/jails')['jails'] ?? [];
    }

    public function jailStatus(string $username): array
    {
        return $this->get("api/moderation/jail/{$username}");
    }

    public function jailPlayer(string $targetName, string $jailName, ?string $reason = null, ?int $durationSeconds = null): array
    {
        return $this->post('api/moderation/jail', [
            'targetName' => $targetName,
            'jailName' => $jailName,
            'reason' => $reason,
            'duration' => $durationSeconds,
        ]);
    }

    public function unjailPlayer(string $username): array
    {
        return $this->delete("api/moderation/jail/{$username}");
    }

    // --- Jail LOCATIONS (admin-only) — defining the cell itself (name, dimension, shape,
    // coordinates), as opposed to jailPlayer() above which sends a PLAYER to an
    // already-defined one. Lets an admin create a jail cell by typed-in coordinates
    // without needing to physically stand there in-game first (the in-game /setjail +
    // jail wand flow still works exactly as before, writing to the same store). --------

    public function jailLocationsDetailed(): array
    {
        return $this->get('api/moderation/jail-locations')['jailLocations'] ?? [];
    }

    public function createJailLocationSphere(string $name, string $dimension, array $position, ?float $radius = null): array
    {
        return $this->post('api/moderation/jail-location', [
            'name' => $name,
            'dimension' => $dimension,
            'shape' => 'SPHERE',
            'position' => $position,
            'radius' => $radius,
        ]);
    }

    public function createJailLocationCuboid(string $name, string $dimension, array $corner1, array $corner2): array
    {
        return $this->post('api/moderation/jail-location', [
            'name' => $name,
            'dimension' => $dimension,
            'shape' => 'CUBOID',
            'corner1' => $corner1,
            'corner2' => $corner2,
        ]);
    }

    public function removeJailLocation(string $name): array
    {
        return $this->delete('api/moderation/jail-location/' . urlencode($name));
    }

    /** Loaded dimensions ({dimension, name} pairs), for the jail-creation dimension dropdown. */
    public function serverWorlds(): array
    {
        return $this->get('api/server/worlds')['worlds'] ?? [];
    }

    // --- Items / fun commands (online players only) -------------------------

    public function giveItem(string $username, string $item, int $amount = 1): array
    {
        return $this->post("api/player/give/{$username}", ['item' => $item, 'amount' => $amount]);
    }

    public function burnPlayer(string $username, int $seconds = 10): array
    {
        return $this->post("api/player/burn/{$username}", ['seconds' => $seconds]);
    }

    public function killPlayer(string $username): array
    {
        return $this->post("api/player/kill/{$username}", []);
    }

    public function applyEffect(string $username, string $effect, int $duration = 30, int $amplifier = 0): array
    {
        return $this->post("api/player/effect/{$username}", ['effect' => $effect, 'duration' => $duration, 'amplifier' => $amplifier]);
    }

    public function clearEffects(string $username): array
    {
        return $this->post("api/player/effect/{$username}", ['clear' => true]);
    }

    public function strikeLightning(string $username): array
    {
        return $this->post("api/player/lightning/{$username}", []);
    }

    public function spawnMob(string $username, string $mob, int $amount = 1): array
    {
        return $this->post("api/player/spawnmob/{$username}", ['mob' => $mob, 'amount' => $amount]);
    }

    // --- Admin tools ---------------------------------------------------------

    public function runSudo(string $username, string $command, bool $isChat = false): array
    {
        return $this->post("api/player/sudo/{$username}", ['command' => $command, 'isChat' => $isChat]);
    }

    public function clearInventory(string $username): array
    {
        return $this->post("api/player/clearinventory/{$username}", []);
    }

    public function getPtime(string $username): array
    {
        return $this->get("api/player/ptime/{$username}");
    }

    public function setPtime(string $username, ?int $ticks): array
    {
        return $this->post("api/player/ptime/{$username}", ['ticks' => $ticks]);
    }

    public function getPweather(string $username): array
    {
        return $this->get("api/player/pweather/{$username}");
    }

    public function setPweather(string $username, ?string $type): array
    {
        return $this->post("api/player/pweather/{$username}", ['type' => $type]);
    }

    // --- Moderation history (per-player) ------------------------------------
    // Bans are keyed by UUID on the mod side; mutes/kicks/warns/notes by username.

    public function banHistory(string $uuid): array
    {
        return $this->get("api/moderation/bans/{$uuid}")['bans'] ?? [];
    }

    public function unban(string $uuid): array
    {
        return $this->delete("api/moderation/ban/{$uuid}");
    }

    public function muteHistory(string $username): array
    {
        return $this->get("api/moderation/mutes/{$username}")['mutes'] ?? [];
    }

    public function unmute(string $username): array
    {
        return $this->delete("api/moderation/mute/{$username}");
    }

    public function kickHistory(string $username): array
    {
        return $this->get("api/moderation/kicks/{$username}")['kicks'] ?? [];
    }

    public function warnsForPlayer(string $username): array
    {
        return $this->get("api/moderation/warns/{$username}")['warns'] ?? [];
    }

    public function removeWarn(string $warnId, string $targetName): array
    {
        return $this->deleteWithBody("api/moderation/warn/{$warnId}", ['targetName' => $targetName]);
    }

    public function notesForPlayer(string $username): array
    {
        return $this->get("api/moderation/notes/{$username}")['notes'] ?? [];
    }

    public function createNote(string $targetName, string $text): array
    {
        return $this->post('api/moderation/note', ['targetName' => $targetName, 'text' => $text]);
    }

    public function removeNote(string $noteId, string $targetName): array
    {
        return $this->deleteWithBody("api/moderation/note/{$noteId}", ['targetName' => $targetName]);
    }

    // --- Player reports (in-game /report — filing is open to any logged-in dashboard
    // account, matching the in-game permission node's default grant; every GET route plus
    // reviewing one is admin-only, enforced by the mod itself) -------------------------

    public function pendingReports(): array
    {
        return $this->get('api/moderation/reports')['reports'] ?? [];
    }

    public function fileReport(string $targetName, string $reason): array
    {
        return $this->post('api/moderation/report', ['targetName' => $targetName, 'reason' => $reason]);
    }

    public function allReports(): array
    {
        return $this->get('api/moderation/reports/all')['reports'] ?? [];
    }

    public function reportsForPlayer(string $username): array
    {
        return $this->get('api/moderation/reports/player/' . urlencode($username))['reports'] ?? [];
    }

    public function reviewReport(string $id, string $status, ?string $notes = null): array
    {
        return $this->post("api/moderation/reports/{$id}/review", ['status' => $status, 'notes' => $notes]);
    }

    // --- IP bans/mutes (admin-only, matches the in-game equivalents) -------------------

    public function ipBans(bool $all = false): array
    {
        return $this->get($all ? 'api/moderation/ipbans' : 'api/moderation/ipbans/active')['ipBans'] ?? [];
    }

    public function banIp(string $ip, string $reason, ?string $duration = null): array
    {
        return $this->post('api/moderation/ipban', [
            'ip' => $ip,
            'reason' => $reason,
            'duration' => $duration ? (int) $duration : -1, // seconds; -1 = permanent
        ]);
    }

    public function unbanIp(string $ip): array
    {
        return $this->delete('api/moderation/ipban/' . urlencode($ip));
    }

    public function ipMutes(): array
    {
        return $this->get('api/moderation/ipmutes')['ipMutes'] ?? [];
    }

    public function muteIp(string $ip, string $reason, ?string $duration = null): array
    {
        return $this->post('api/moderation/ipmute', [
            'ip' => $ip,
            'reason' => $reason,
            'duration' => $duration ? (int) $duration : null, // seconds; omit = indefinite
        ]);
    }

    public function unmuteIp(string $ip): array
    {
        return $this->delete('api/moderation/ipmute/' . urlencode($ip));
    }

    // --- Public moderation lookup (no dashboard login required on either side —
    // the mod's /api/public/moderation/* routes are registered without the
    // Bearer-token check, so these deliberately skip the service-account session
    // machinery entirely rather than calling request()/get()) -------------------

    /** Bans/mutes/kicks/warns for one player, by name. Never includes IP bans/mutes. */
    public function publicLookup(string $username): array
    {
        return $this->publicGet("api/public/moderation/lookup/{$username}");
    }

    /** Recent active bans + mutes across all players, newest first. */
    public function publicRecent(): array
    {
        $data = $this->publicGet('api/public/moderation/recent');

        return $data['recent'] ?? [];
    }

    /** Active IP bans — the mod redacts the address itself before this ever reaches us. */
    public function publicIpBans(): array
    {
        $data = $this->publicGet('api/public/moderation/ip-bans');

        return $data['ipBans'] ?? [];
    }

    /** Active IP mutes — same redaction as publicIpBans(). */
    public function publicIpMutes(): array
    {
        $data = $this->publicGet('api/public/moderation/ip-mutes');

        return $data['ipMutes'] ?? [];
    }

    private function publicGet(string $path): array
    {
        try {
            $response = Http::timeout($this->timeout)->retry(2, 150, throw: false)->get("{$this->baseUrl}/{$path}");
        } catch (\Throwable $e) {
            Log::warning('Minecraft public API unreachable', ['path' => $path, 'error' => $e->getMessage()]);
            throw new MinecraftApiUnreachableException('Could not reach the Minecraft server API. Is the server online?');
        }

        if ($response->failed()) {
            Log::warning('Minecraft public API error', ['path' => $path, 'status' => $response->status()]);
            throw new RuntimeException("Minecraft API returned an error ({$response->status()}).");
        }

        return $response->json() ?? [];
    }

    // --- Economy -----------------------------------------------------------

    /** Balance leaderboard, shaped to match LeaderboardEntry[]. Cached briefly. */
    public function economyLeaderboard(): array
    {
        $data = Cache::remember('mc_api:economy_leaderboard', $this->cacheTtl,
            fn () => $this->get('api/stats/economy'));
        $top = $data['topPlayers'] ?? [];

        return array_map(fn (array $e) => [
            'uuid' => $e['uuid'],
            'username' => $e['name'],
            'balance' => (float) $e['balance'],
        ], $top);
    }

    /**
     * Full /api/stats/economy payload (total wealth, account count, average balance,
     * distribution histogram) — economyLeaderboard() above only extracts topPlayers, this
     * exposes everything else the Economy page's overview cards/distribution chart need.
     */
    public function economyStats(): array
    {
        $data = Cache::remember('mc_api:economy_stats', $this->cacheTtl,
            fn () => $this->get('api/stats/economy'));

        return [
            'totalWealth' => $data['totalWealth'] ?? '0.00',
            'accountCount' => (int) ($data['accountCount'] ?? 0),
            'currencySymbol' => $data['currencySymbol'] ?? '$',
            'startingBalance' => (float) ($data['startingBalance'] ?? 0),
            'averageBalance' => $data['averageBalance'] ?? '0.00',
            'topPlayers' => array_map(fn (array $e) => [
                'uuid' => $e['uuid'],
                'username' => $e['name'],
                'balance' => (float) $e['balance'],
            ], $data['topPlayers'] ?? []),
            'distribution' => $data['distribution'] ?? [],
        ];
    }

    /** $identifier may be a username or a raw UUID — the mod accepts either. */
    public function economyAdjust(string $identifier, string $action, float $amount): array
    {
        return $this->post("api/economy/{$identifier}", [
            'action' => $action, // give | take | set
            'amount' => $amount,
        ]);
    }

    // --- Warps ---------------------------------------------------------------

    /** Public warps, shaped to match the Warp type. Cached briefly. */
    public function warps(): array
    {
        $data = Cache::remember('mc_api:warps', $this->cacheTtl, fn () => $this->get('api/warps'));
        $warps = $data['warps'] ?? [];

        return array_map(fn (array $w) => [
            'name' => $w['name'],
            'x' => (float) $w['x'],
            'y' => (float) $w['y'],
            'z' => (float) $w['z'],
            'dimension' => $w['world'] ?? 'minecraft:overworld',
            'createdBy' => $w['createdBy'] ?? 'Unknown',
        ], $warps);
    }

    public function createWarp(string $name, array $location): array
    {
        return $this->post('api/warps', array_merge(['name' => $name], $location));
    }

    public function deleteWarp(string $name): array
    {
        return $this->delete("api/warps/{$name}");
    }

    /**
     * Every player's `/pwarp` warps. Unlike public warps, the mod's endpoint requires ADMIN for
     * this even on GET — player warps are personal, not public. Cached briefly.
     */
    public function playerWarps(): array
    {
        $data = Cache::remember('mc_api:player_warps', $this->cacheTtl, fn () => $this->get('api/warps/players'));

        return $data['players'] ?? [];
    }

    public function deletePlayerWarp(string $uuid, string $name): array
    {
        return $this->delete("api/warps/players/{$uuid}/{$name}");
    }

    // --- Kits (read-only — the mod's KitsEndpoint has no create/update/delete/
    // give routes, only list/stats/single-view) --------------------------------

    /** All configured kits, shaped to match KitsEndpoint's kitJson. Cached briefly. */
    public function kits(): array
    {
        $data = Cache::remember('mc_api:kits', $this->cacheTtl, fn () => $this->get('api/kits/list'));

        return $data['kits'] ?? [];
    }

    public function kitStats(): array
    {
        return Cache::remember('mc_api:kit_stats', $this->cacheTtl, fn () => $this->get('api/kits/stats'));
    }

    // --- Holograms (full CRUD, no admin gate on the mod side — same rule as
    // Warps: any logged-in dashboard account can manage them) ------------------

    public function holograms(): array
    {
        $data = Cache::remember('mc_api:holograms', $this->cacheTtl, fn () => $this->get('api/holograms/list'));

        return $data['holograms'] ?? [];
    }

    public function hologramStats(): array
    {
        return Cache::remember('mc_api:hologram_stats', $this->cacheTtl, fn () => $this->get('api/holograms/stats'));
    }

    public function hologram(string $id): array
    {
        return $this->get("api/holograms/{$id}")['hologram'] ?? [];
    }

    public function createHologram(array $hologram): array
    {
        return $this->post('api/holograms/create', $hologram);
    }

    public function updateHologram(string $id, array $hologram): array
    {
        return $this->put("api/holograms/{$id}", $hologram);
    }

    public function deleteHologram(string $id): array
    {
        return $this->delete("api/holograms/{$id}");
    }

    public function spawnHologram(string $id): array
    {
        return $this->post("api/holograms/{$id}/spawn", []);
    }

    public function despawnHologram(string $id): array
    {
        return $this->post("api/holograms/{$id}/despawn", []);
    }

    public function toggleHologramVisibility(string $id): array
    {
        return $this->post("api/holograms/{$id}/visible", []);
    }

    // --- Discord integration (status/events readable by any logged-in account;
    // clearing events, sending a test message, and auth-config are admin-only,
    // mirroring the mod's own DiscordEndpoint restrictions) ---------------------

    public function discordStatus(): array
    {
        return Cache::remember('mc_api:discord_status', $this->cacheTtl, fn () => $this->get('api/discord/status'));
    }

    public function discordEvents(int $limit = 50): array
    {
        $data = $this->get('api/discord/events', ['limit' => $limit]);

        return $data['events'] ?? [];
    }

    public function clearDiscordEvents(): array
    {
        return $this->delete('api/discord/events');
    }

    public function sendDiscordTestMessage(?string $channel, ?string $message): array
    {
        return $this->post('api/discord/test', array_filter([
            'channel' => $channel,
            'message' => $message,
        ], fn ($v) => $v !== null && $v !== ''));
    }

    public function discordAuthConfig(): array
    {
        return $this->get('api/discord/auth-config');
    }

    public function updateDiscordAuthConfig(array $config): array
    {
        return $this->post('api/discord/auth-config', $config);
    }

    /**
     * Reverse lookup for "Login with Discord": given a real Discord snowflake ID (from this
     * app's own Socialite OAuth2 exchange, never the mod's bot integration), resolve the
     * Minecraft account already linked to it in-game, if any. Returns null when the mod has
     * no link for this Discord ID yet (a brand-new Discord identity) — callers should leave
     * mc_uuid/mc_username null in that case and fall back to a Minecraft login (MinecraftLoginController) to fill them in.
     */
    public function discordLinkLookup(string $discordId): ?array
    {
        $data = $this->get('api/discord/link-lookup', ['discordId' => $discordId]);

        if (! ($data['linked'] ?? false)) {
            return null;
        }

        return [
            'mc_uuid' => $data['minecraftUuid'] ?? null,
            'mc_username' => $data['minecraftUsername'] ?? null,
        ];
    }

    // --- Permissions (PermissionEndpoint — GET is open to any logged-in
    // account, every write requires the mod's own admin session, so all
    // mutation methods here are only ever called from gated controller
    // actions) ------------------------------------------------------------

    public function permissionOverview(): array
    {
        return Cache::remember('mc_api:permission_overview', $this->cacheTtl, fn () => $this->get('api/permissions/overview'));
    }

    public function permissionGroups(): array
    {
        return $this->get('api/permissions/groups')['groups'] ?? [];
    }

    public function permissionUsers(): array
    {
        return $this->get('api/permissions/users')['users'] ?? [];
    }

    /**
     * Look up a single player by username whether or not they're currently online — the mod's
     * PermissionEndpoint resolves offline players via its profile cache / Mojang API fallback.
     * Returns ['success' => false, 'message' => ...] if the name can't be resolved at all.
     */
    public function permissionUserLookup(string $username): array
    {
        return $this->get("api/permissions/user/{$username}");
    }

    /**
     * Resolves an in-game permission GROUP (not a player) to its configured dashboard tab
     * permissions, via the mod's `webDashboard.groupPermissions[]` config
     * (GET /api/permissions/dashboard-mapping?group=...). Used by ConfigService::resolveLocalPermissions()
     * to populate this app's own per-user `permissions` column, mirroring the mod's own bundled
     * dashboard's custom per-group tab access. Returns ['success' => ..., 'found' => false, 'tabs' => []]
     * shape on any failure, matching permissionUserLookup()'s defensive style.
     */
    public function permissionDashboardMapping(string $group): array
    {
        return $this->get('api/permissions/dashboard-mapping', ['group' => $group]);
    }

    public function permissionAliases(): array
    {
        $data = $this->get('api/permissions/aliases');

        return $data['aliases'] ?? [];
    }

    /**
     * Real permission-node catalog (node/description/defaultValue, grouped by category),
     * sourced from the mod's own PermissionRegistry — powers the node search/picker when
     * adding a permission to a group or user instead of requiring the raw string from memory.
     * Cached longer than the live-data endpoints since this basically never changes at runtime.
     */
    public function permissionNodeCatalog(): array
    {
        return Cache::remember('mc_api:permission_catalog', 300, fn () => $this->get('api/permissions/permissions/all')['categories'] ?? []);
    }

    public function reloadPermissions(): array
    {
        return $this->post('api/permissions/reload', []);
    }

    public function createPermissionGroup(
        string $name,
        string $prefix = '',
        string $suffix = '',
        bool $isDefault = false,
        ?int $priority = null,
        array $inherits = [],
    ): array {
        return $this->post('api/permissions/group/create', array_filter([
            'name' => $name,
            'prefix' => $prefix,
            'suffix' => $suffix,
            'isDefault' => $isDefault,
            'priority' => $priority,
            'inherits' => $inherits,
        ], fn ($v) => $v !== null && $v !== []));
    }

    /** $data may include prefix/suffix/priority/inherits (full replace)/isDefault. */
    public function updatePermissionGroup(string $name, array $data): array
    {
        return $this->put("api/permissions/group/{$name}/update", $data);
    }

    public function renamePermissionGroup(string $name, string $newName): array
    {
        return $this->post("api/permissions/group/{$name}/rename", ['newName' => $newName]);
    }

    public function deletePermissionGroup(string $name): array
    {
        return $this->delete("api/permissions/group/{$name}");
    }

    public function addGroupPermission(string $group, string $permission): array
    {
        return $this->post("api/permissions/group/{$group}/permission/add", ['permission' => $permission]);
    }

    public function removeGroupPermission(string $group, string $permission): array
    {
        return $this->delete("api/permissions/group/{$group}/permission/remove/{$permission}");
    }

    public function setUserGroup(string $username, string $group): array
    {
        return $this->post("api/permissions/user/{$username}/group/set", ['group' => $group]);
    }

    public function addUserPermission(string $username, string $permission): array
    {
        return $this->post("api/permissions/user/{$username}/permission/add", ['permission' => $permission]);
    }

    public function removeUserPermission(string $username, string $permission): array
    {
        return $this->delete("api/permissions/user/{$username}/permission/remove/{$permission}");
    }

    public function addPermissionAlias(string $alias, string $canonical): array
    {
        return $this->post('api/permissions/aliases', ['alias' => $alias, 'canonical' => $canonical]);
    }

    public function removePermissionAlias(string $alias): array
    {
        return $this->delete("api/permissions/aliases/{$alias}");
    }

    // --- Backups (BackupEndpoint — status/list are readable by any logged-in
    // account, create/restore/delete require the mod's own admin session) -----

    public function backupStatus(): array
    {
        return $this->get('api/backup/status');
    }

    public function backupList(): array
    {
        $result = $this->get('api/backup/list');

        // The mod returns a bare JSON array for this endpoint, not an object —
        // Http::json() decodes that as a numerically-indexed array already.
        return array_is_list($result) ? $result : ($result['snapshots'] ?? []);
    }

    public function createBackup(string $name, array $targets): array
    {
        return $this->post('api/backup/create', ['name' => $name, 'targets' => $targets]);
    }

    public function restoreBackup(string $name): array
    {
        return $this->post('api/backup/restore', ['name' => $name]);
    }

    public function deleteBackup(string $name): array
    {
        return $this->delete('api/backup/delete?name=' . urlencode($name));
    }

    /** Streams the raw ZIP response back — callers pipe this straight to the browser. */
    public function downloadBackup(string $name): \Illuminate\Http\Client\Response
    {
        return $this->rawGet('api/backup/download?name=' . urlencode($name));
    }

    // --- Cloud storage (CloudStorageEndpoint — status/config/file-listing are
    // readable by any logged-in account, everything else is admin-only) -------

    public function cloudStatus(): array
    {
        return $this->get('api/cloud/status');
    }

    public function cloudConfig(): array
    {
        return $this->get('api/cloud/config');
    }

    public function configureDropbox(string $accessToken, string $uploadPath): array
    {
        return $this->post('api/cloud/config/dropbox', ['accessToken' => $accessToken, 'uploadPath' => $uploadPath]);
    }

    public function configureGoogleDrive(string $refreshToken, string $clientId, string $clientSecret, string $folderId): array
    {
        return $this->post('api/cloud/config/google', [
            'refreshToken' => $refreshToken,
            'clientId' => $clientId,
            'clientSecret' => $clientSecret,
            'folderId' => $folderId,
        ]);
    }

    public function testDropbox(): array
    {
        return $this->post('api/cloud/test/dropbox', []);
    }

    public function testGoogleDrive(): array
    {
        return $this->post('api/cloud/test/google', []);
    }

    public function cloudDropboxFiles(): array
    {
        return $this->get('api/cloud/files/dropbox')['files'] ?? [];
    }

    public function cloudGoogleFiles(): array
    {
        return $this->get('api/cloud/files/google')['files'] ?? [];
    }

    public function uploadBackupToDropbox(string $backupId): array
    {
        return $this->post("api/cloud/upload/dropbox/{$backupId}", []);
    }

    public function uploadBackupToGoogleDrive(string $backupId): array
    {
        return $this->post("api/cloud/upload/google/{$backupId}", []);
    }

    public function deleteDropboxFile(string $filePath): array
    {
        return $this->delete('api/cloud/files/dropbox/' . rawurlencode($filePath));
    }

    public function deleteGoogleDriveFile(string $fileId): array
    {
        return $this->delete("api/cloud/files/google/{$fileId}");
    }

    public function configureOneDrive(string $refreshToken, string $clientId, string $clientSecret, string $uploadPath): array
    {
        return $this->post('api/cloud/config/onedrive', [
            'refreshToken' => $refreshToken,
            'clientId' => $clientId,
            'clientSecret' => $clientSecret,
            'uploadPath' => $uploadPath,
        ]);
    }

    public function testOneDrive(): array
    {
        return $this->post('api/cloud/test/onedrive', []);
    }

    public function cloudOneDriveFiles(): array
    {
        return $this->get('api/cloud/files/onedrive')['files'] ?? [];
    }

    public function uploadBackupToOneDrive(string $backupId): array
    {
        return $this->post("api/cloud/upload/onedrive/{$backupId}", []);
    }

    public function deleteOneDriveFile(string $itemId): array
    {
        return $this->delete("api/cloud/files/onedrive/{$itemId}");
    }

    // --- Mod dashboard accounts (UserManagementEndpoint — entirely admin-only
    // on the mod side; distinct from THIS app's own users table/roles) ---------

    /** Accounts that can log into the mod's OWN dashboard (not this app's). */
    public function modUsers(): array
    {
        $data = $this->get('api/users/list');

        return $data['users'] ?? [];
    }

    public function modUserSessions(): array
    {
        $data = $this->get('api/users/sessions');

        return $data['sessions'] ?? [];
    }

    public function createModUser(string $username, string $password, string $email, string $role): array
    {
        return $this->post('api/users/create', [
            'username' => $username,
            'password' => $password,
            'email' => $email,
            'role' => $role, // ADMIN | OPERATOR | MODERATOR | VIEWER
        ]);
    }

    /**
     * Idempotent create-or-update, purpose-built for mirroring THIS app's own
     * accounts onto the mod's dashboard-account store — unlike createModUser(),
     * safe to call on every registration/role-change without an "already
     * exists" error on repeat calls. Matches purely by username (the mod has
     * no external-ID field), never touches password (the mod generates its
     * own unusable placeholder for new accounts — this app's own login is the
     * real auth surface for anyone created this way), and only mutates role +
     * email on an existing match. Does not touch enabled/disabled state.
     */
    public function syncModUser(string $username, string $email, string $role): array
    {
        return $this->post('api/users/sync', [
            'username' => $username,
            'email' => $email,
            'role' => $role, // ADMIN | OPERATOR | MODERATOR | VIEWER
        ]);
    }

    public function setModUserRole(string $id, string $role): array
    {
        return $this->post("api/users/{$id}/role", ['role' => $role]);
    }

    /** Omit/blank $password to have the mod generate and return a temp one. */
    public function setModUserPassword(string $id, ?string $password = null): array
    {
        return $this->post("api/users/{$id}/password", ['password' => $password ?? '']);
    }

    public function enableModUser(string $id): array
    {
        return $this->post("api/users/{$id}/enable", []);
    }

    public function disableModUser(string $id): array
    {
        return $this->post("api/users/{$id}/disable", []);
    }

    public function deleteModUser(string $id): array
    {
        return $this->delete("api/users/{$id}");
    }

    public function revokeModUserSession(string $sessionId): array
    {
        return $this->delete("api/users/sessions/{$sessionId}");
    }

    // --- Minecraft-based dashboard login (docs/dashboard-login.md in the mod repo) ----------
    //
    // These are the only mod calls for the login flow. Each one acts as the SERVER caller (the
    // paired API key as Bearer) and returns the mod's answer as ['status' => int, 'body' => array]
    // without throwing on 4xx, because the status and the body's error code ARE the answer here
    // (not_online, no_access, invalid_or_expired, ...). Only "could not reach the mod" and "the
    // paired key was refused" throw MinecraftApiUnreachableException.

    /** POST /api/auth/link/redeem: spend the single-use token from the in-game /dashboard link. */
    public function redeemLoginLink(string $token): array
    {
        return $this->authRequest('post', 'api/auth/link/redeem', ['token' => $token]);
    }

    /** POST /api/auth/confirm/start: ask the player in game to confirm a website login. */
    public function startLoginConfirmation(string $minecraftName, ?string $clientIp): array
    {
        return $this->authRequest('post', 'api/auth/confirm/start', array_filter([
            'minecraftName' => $minecraftName,
            'clientIp' => $clientIp,
        ], fn ($v) => $v !== null));
    }

    /** GET /api/auth/confirm/status: pending, denied, expired, or the identity once confirmed (given once). */
    public function loginConfirmationStatus(string $requestId): array
    {
        return $this->authRequest('get', 'api/auth/confirm/status', ['requestId' => $requestId]);
    }

    /**
     * POST /api/auth/password as a server: sets or changes the password of the account with this
     * Minecraft UUID. $currentPassword is required by the mod whenever the account already has one.
     */
    public function setAccountPassword(string $mcUuid, ?string $currentPassword, string $newPassword): array
    {
        return $this->authRequest('post', 'api/auth/password', array_filter([
            'mcUuid' => $mcUuid,
            'currentPassword' => $currentPassword,
            'newPassword' => $newPassword,
        ], fn ($v) => $v !== null && $v !== ''));
    }

    /** DELETE /api/auth/password as a server: back to Minecraft-only login. */
    public function removeAccountPassword(string $mcUuid, ?string $currentPassword): array
    {
        return $this->authRequest('delete', 'api/auth/password', array_filter([
            'mcUuid' => $mcUuid,
            'currentPassword' => $currentPassword,
        ], fn ($v) => $v !== null && $v !== ''));
    }

    /**
     * @return array{status: int, body: array<string, mixed>}
     *
     * @throws MinecraftApiUnreachableException if the mod cannot be reached or refuses our key
     */
    private function authRequest(string $method, string $path, array $data): array
    {
        $token = $this->serviceToken();

        try {
            $response = Http::withToken($token)->timeout($this->timeout)
                ->{$method}("{$this->baseUrl}/{$path}", $data);
        } catch (\Throwable $e) {
            Log::warning('Minecraft API unreachable during login call', ['path' => $path, 'error' => $e->getMessage()]);
            $this->markReachable(false);
            throw new MinecraftApiUnreachableException('Could not reach the Minecraft server API.');
        }

        if ($response->status() === 401) {
            throw new MinecraftApiUnreachableException('Minecraft API rejected our paired API key.');
        }

        $this->markReachable(true);

        return ['status' => $response->status(), 'body' => $response->json() ?? []];
    }

    // --- Homes / console -----------------------------------------------------

    public function homes(string $username): array
    {
        return $this->get("api/player/homes/{$username}")['homes'] ?? [];
    }

    public function runCommand(string $command): array
    {
        return $this->post('api/commands/execute', ['command' => $command]);
    }

    /** Recent join/leave/chat/command activity, shaped to match LogEntry[]. */
    public function logs(?int $since = null): array
    {
        $data = $this->get('api/game/events');
        $events = $data['events'] ?? [];

        // Types with a LogEntry equivalent — anything else (e.g. block.break, which
        // the mod also queues for the activity-summary/top-blocks endpoints) has no
        // matching LogEntryType and is dropped here rather than mismapped.
        $typeMap = [
            'player.join' => 'join',
            'player.leave' => 'leave',
            'player.chat' => 'chat',
            'player.command' => 'command',
        ];

        $entries = [];
        foreach ($events as $e) {
            $type = $typeMap[$e['type'] ?? ''] ?? null;
            if ($type === null) {
                continue;
            }

            $message = $e['message'] ?? '';
            // Every message the mod generates for these types starts with the
            // player's name (e.g. "Steve joined the game", "Steve: hi", "Steve ran:
            // /tp"). Extracting it from there — rather than looking the uuid up in
            // the online-players list — works for `leave` and any historical event
            // whose player has since disconnected, not just currently-online ones.
            $username = str_contains($message, ' ') ? strstr($message, ' ', true) : $message;
            // Chat messages are formatted "<name>: <text>" - the colon lands immediately
            // before the space we split on, so strip it or every chat row's username
            // comes out as "Steve:" and doubles up with the ": " already in $message.
            if (str_ends_with($username, ':')) {
                $username = substr($username, 0, -1);
            }

            $entries[] = [
                'timestamp' => (int) round(($e['timestamp'] ?? 0) / 1000), // ms -> seconds
                'type' => $type,
                'username' => $username ?: '',
                'message' => $message,
            ];
        }

        if ($since !== null) {
            $entries = array_values(array_filter($entries, fn (array $e) => $e['timestamp'] >= $since));
        }

        return $entries;
    }

    /**
     * Authenticate a real dashboard visitor directly against the mod's own
     * /api/auth/login — NOT the paired API key used by serviceToken() above.
     * Returns the mod's raw response (success/user/sessionId) for both accepted and
     * rejected credentials; only throws when the mod's API couldn't be reached at
     * all, which LoginRequest uses to decide whether to fall back to this user's
     * locally-cached credential copy instead of hard-failing the login.
     */
    public function authenticateUser(string $username, string $password): array
    {
        try {
            $response = Http::timeout($this->timeout)
                ->post("{$this->baseUrl}/api/auth/login", [
                    'username' => $username,
                    'password' => $password,
                ]);
        } catch (\Throwable $e) {
            Log::warning('Minecraft API unreachable during user login', ['username' => $username, 'error' => $e->getMessage()]);
            $this->markReachable(false);
            throw new MinecraftApiUnreachableException('Could not reach the Minecraft server API to log in.');
        }

        $this->markReachable(true);

        return $response->json() ?? ['success' => false];
    }

    /**
     * Change the password of a mod account that has no Minecraft link (such as the mod's default
     * "admin" account), keeping it in sync with the local copy PasswordController also updates.
     * Uses the mod's server-caller form of POST /api/auth/password, naming the account by its
     * mod username; the mod still checks $oldPassword itself. Minecraft-linked accounts use
     * setAccountPassword() with their mcUuid instead.
     *
     * @throws MinecraftApiUnreachableException if the mod API can't be reached at all
     * @throws RuntimeException if the mod rejects the old password or the change itself
     */
    public function changePassword(string $modUsername, string $oldPassword, string $newPassword): array
    {
        $answer = $this->authRequest('post', 'api/auth/password', [
            'username' => $modUsername,
            'currentPassword' => $oldPassword,
            'newPassword' => $newPassword,
        ]);

        if ($answer['status'] >= 400 || ! ($answer['body']['success'] ?? false)) {
            throw new RuntimeException($answer['body']['message'] ?? $answer['body']['error']
                ?? "Minecraft API returned an error ({$answer['status']}).");
        }

        return $answer['body'];
    }

    // --- internals ---------------------------------------------------

    private function cachedGet(string $cacheKey, string $path): array
    {
        return Cache::remember("mc_api:{$cacheKey}", $this->cacheTtl, fn () => $this->get($path));
    }

    private function get(string $path, array $query = []): array
    {
        return $this->request('get', $path, $query);
    }

    private function post(string $path, array $payload): array
    {
        $result = $this->request('post', $path, $payload);
        $this->bustCaches();
        return $result;
    }

    private function put(string $path, array $payload): array
    {
        $result = $this->request('put', $path, $payload);
        $this->bustCaches();
        return $result;
    }

    private function delete(string $path): array
    {
        $result = $this->request('delete', $path);
        $this->bustCaches();
        return $result;
    }

    /** Like delete(), but with a JSON body — the mod's warn/note removal routes need one. */
    private function deleteWithBody(string $path, array $data): array
    {
        $result = $this->request('delete', $path, $data);
        $this->bustCaches();
        return $result;
    }

    private function request(string $method, string $path, array $data = []): array
    {
        $token = $this->serviceToken();

        try {
            $request = Http::withToken($token)->timeout($this->timeout);

            // Only GETs are safe to retry blind — a read timeout on a POST/PUT/DELETE can mean
            // the mod already applied the change (economy grant, ban, etc.) and only the
            // response got lost, so retrying it here could double it up. GETs have no such risk.
            // throw: false — retry()'s default throws a RequestException on any non-2xx status
            // once retries are exhausted, which the catch below can't tell apart from a genuine
            // connection failure and would misreport as "API unreachable" (confirmed live: an
            // expected 400 "Dropbox not configured" response on the Backups page flipped the
            // whole app's connectivity badge). Let it return the response instead, so ordinary
            // error statuses fall through to the $response->failed() handling below.
            if ($method === 'get') {
                $request = $request->retry(2, 150, throw: false);
            }

            $response = $request->{$method}("{$this->baseUrl}/{$path}", $data);
        } catch (\Throwable $e) {
            Log::warning('Minecraft API unreachable', ['path' => $path, 'error' => $e->getMessage()]);
            $this->markReachable(false);
            throw new MinecraftApiUnreachableException('Could not reach the Minecraft server API. Is the server online?');
        }

        if ($response->status() === 401) {
            throw new MinecraftApiUnreachableException('Minecraft API rejected our paired API key. It may have been revoked on the server. Re-pair from Configuration → Minecraft Server Connection.');
        }

        if ($response->failed()) {
            Log::warning('Minecraft API error', ['path' => $path, 'status' => $response->status(), 'body' => $response->body()]);
            // The mod's own error payloads (e.g. {"success":false,"error":"Failed to create
            // warp: unsafe_location"}) carry a specific, actionable reason — surface that
            // instead of just the bare HTTP status where one exists, since "the server said no"
            // with no explanation isn't enough for an admin to know what to actually change.
            $reason = $response->json('error');
            throw new RuntimeException($reason
                ? "Minecraft API: {$reason}"
                : "Minecraft API returned an error ({$response->status()}).");
        }

        $this->markReachable(true);

        return $response->json() ?? [];
    }

    /** Like request(), but returns the raw response for binary payloads (backup ZIP downloads). */
    private function rawGet(string $path): \Illuminate\Http\Client\Response
    {
        $token = $this->serviceToken();

        try {
            $response = Http::withToken($token)->timeout($this->timeout)->retry(2, 150, throw: false)->get("{$this->baseUrl}/{$path}");
        } catch (\Throwable $e) {
            Log::warning('Minecraft API unreachable', ['path' => $path, 'error' => $e->getMessage()]);
            $this->markReachable(false);
            throw new MinecraftApiUnreachableException('Could not reach the Minecraft server API. Is the server online?');
        }

        if ($response->status() === 401) {
            throw new MinecraftApiUnreachableException('Minecraft API rejected our paired API key. It may have been revoked on the server. Re-pair from Configuration → Minecraft Server Connection.');
        }

        if ($response->failed()) {
            Log::warning('Minecraft API error', ['path' => $path, 'status' => $response->status()]);
            throw new RuntimeException("Minecraft API returned an error ({$response->status()}).");
        }

        $this->markReachable(true);

        return $response;
    }

    /**
     * Returns the API key minted for us during pairing — no login round-trip, no session
     * cache, since API keys don't idle-expire the way the mod's human-login sessions do.
     */
    private function serviceToken(): string
    {
        if (empty($this->serviceApiKey)) {
            throw new RuntimeException('Not paired with a Minecraft server yet: visit Configuration → Minecraft Server Connection to pair.');
        }

        return $this->serviceApiKey;
    }

    private function bustCaches(): void
    {
        foreach (['status', 'players', 'economy_leaderboard', 'warps', 'holograms', 'hologram_stats', 'discord_status', 'permission_overview'] as $key) {
            Cache::forget("mc_api:{$key}");
        }
    }

    /**
     * Tracks the outcome of the most recent real request/login attempt made
     * during this process, so the sidebar's "API connected/unreachable"
     * indicator (a shared Inertia prop, see HandleInertiaRequests) can read a
     * cheap cached flag instead of making its own extra network call on every
     * page load — it just reflects whatever the current page's own
     * controller calls already found out.
     *
     * TTL is longer than a single request/response cycle needs, on purpose: it has to outlive
     * the gap between two runs of the independent health-check schedule (see checkHealth() /
     * CheckMcHealth) so the flag doesn't quietly revert to the optimistic default in between.
     */
    private function markReachable(bool $reachable): void
    {
        Cache::put('mc_api:reachable', $reachable, now()->addSeconds(90));
    }

    /** Optimistic (true) until the first real attempt reports otherwise. */
    public function isReachable(): bool
    {
        return Cache::get('mc_api:reachable', true);
    }

    /**
     * Independent liveness probe, meant to run on a schedule (see CheckMcHealth /
     * routes/console.php) rather than piggyback on whatever a page's own controller happens to
     * call. Without this, isReachable() only ever reflects the last real request some admin's
     * page load triggered — if nobody's browsing the dashboard when the mod goes down, the flag
     * just stays stuck on whatever it last was (or the optimistic default if nothing's called
     * the API yet at all in this cache's lifetime).
     */
    public function checkHealth(): bool
    {
        if (empty($this->serviceApiKey)) {
            return false; // not paired — nothing to check yet
        }

        try {
            $response = Http::withToken($this->serviceApiKey)
                ->timeout($this->timeout)
                ->retry(2, 150)
                ->get("{$this->baseUrl}/api/server/status");
        } catch (\Throwable $e) {
            $this->markReachable(false);

            return false;
        }

        $reachable = $response->successful();
        $this->markReachable($reachable);

        return $reachable;
    }
}
