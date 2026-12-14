<p align="center">
  <img src="docs/assets/banner.svg" alt="sK Frequenz – self-hosted music dashboard and Discord bot with shared queues, random discovery and private playlists" width="100%">
</p>

<p align="center"><a href="#what-it-does">What it does</a> · <a href="#quick-start">Quick start</a> · <a href="#make-it-yours">Make it yours</a> · <a href="#development-and-tests">Development</a> · <a href="#contributing-and-license">Contributing</a></p>

A customizable, self-hosted music dashboard and Discord bot. Discover songs, manage shared queues and keep private playlists. Sign in with Discord, GitHub or Google. Optional TeamSpeak bridge support is included for a compatible existing bot.

**MIT licensed · Node.js 24 · Docker · English / Deutsch**

## What it does

- Separate queues for Discord servers, with pause/resume, skip, shuffle, reorder and persisted queues.
- Random Home discovery across Pop, Rock, Electronic and Lo-fi; up to 24 suggestions, with recently shown tracks deprioritized.
- Song and artist search, private playlists, mobile layouts and a persistent player.
- YouTube, SoundCloud and direct HTTPS audio files. Spotify and Apple Music **song links** resolve metadata and match a YouTube recording; they do not play subscription audio. Albums, full playlists and livestreams are not imported.
- Discord sign-in with PKCE. Optional GitHub and Google logins can explicitly link to an existing Discord music account. Provider secrets stay on the server.
- Configurable name, initials or logo, accent color, login motto, default language, operator contact and TeamSpeak room label.

## Quick start

You need Docker Compose, a domain with HTTPS, and your own [Discord application](https://discord.com/developers/applications).

```sh
git clone https://github.com/ITspLiX/sk-frequenz.git
cd sk-frequenz
cp .env.example .env
mkdir -p data
sudo chown 1000:1000 data
```

1. Fill in `.env`: `DISCORD_CLIENT_ID`, `DISCORD_TOKEN`, `PUBLIC_URL`, `OPERATOR_NAME` and `OPERATOR_EMAIL`. Use your own application and bot, not another installation's IDs or tokens.
2. In the Discord application's OAuth2 settings, register exactly `https://music.example.com/auth/discord/callback`, replacing the origin with your `PUBLIC_URL`.
3. Run `docker compose up -d --build`.
4. Configure an HTTPS reverse proxy. The default container port is published on **127.0.0.1:8787** only. For a Caddy instance on the same host:

```caddyfile
music.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

For a proxy on another private-network host, set `BIND_ADDRESS` deliberately to that private interface and restrict access with your network rules. Do not expose the HTTP service directly to the Internet.

Invite the bot with `bot` and `applications.commands` scopes. It needs View Channel, Connect, Speak and Use Voice Activity; no administrator or privileged gateway intents are needed. Join a voice channel and use `/play link:URL`. Tracks queued through the website wait until the bot has a voice connection; `/join` starts a saved queue.

## Make it yours

Set these values in `.env`, then run `docker compose up -d --force-recreate musicbot`. No frontend rebuild or source edits are required.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_NAME` | `sK Frequenz` | Browser title, brand and fallback artwork |
| `APP_SHORT_NAME` | `sK` | Initials, up to 4 characters |
| `APP_LOGO_URL` | empty | Optional HTTPS image URL for the brand mark |
| `APP_ACCENT` | `#85edb0` | Six-digit hex accent color |
| `APP_MOTTO` | `One Bot, One Solution` | Small text on the login screen |
| `DEFAULT_LANGUAGE` | `en` | `en` or `de`; individual browser preference takes priority |
| `OPERATOR_NAME` | `Server operator` | Name in the public information pages |
| `OPERATOR_EMAIL` | empty | Contact link in public information pages |
| `TS_ROOM_NAME` | `TeamSpeak` | Optional TeamSpeak room display name |
| `BIND_ADDRESS` | `127.0.0.1` | Host interface for Docker's published port |
| `HOST_PORT` | `8787` | Host port for the reverse proxy |

Example:

```dotenv
APP_NAME=Community Radio
APP_SHORT_NAME=CR
APP_MOTTO=Your friends. Your soundtrack.
APP_ACCENT='#f0b467'
DEFAULT_LANGUAGE=de
OPERATOR_NAME=Your community
OPERATOR_EMAIL=admin@example.com
```

Public branding values are validated and escaped. OAuth credentials and bot tokens are never included in the public configuration. Review and adapt the included privacy/usage information for your installation, hosting and actual data processing.

## Optional logins

Register your own OAuth clients and configure the corresponding ID and secret:

| Provider | Variables | Exact callback path |
| --- | --- | --- |
| Discord | `DISCORD_CLIENT_ID` | `/auth/discord/callback` |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `/auth/github/callback` |
| Google (Web application) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `/auth/google/callback` |

Prefix each callback path with your `PUBLIC_URL`. Unconfigured optional providers stay disabled. GitHub requests `read:user`; Google requests only `openid profile`. Discord requests `identify guilds`. Set up Google's branding and production audience before relying on it for other users.

To share an existing Discord library and its rooms, **sign in with Discord first**, open **Account logins**, then link GitHub or Google. Later sign-ins use the same Discord identity and server permissions. Accounts are never merged by email address. Unlinked social logins can browse music and use their own playlists, but cannot control private rooms. Existing unlinked playlists remain with their original account; there is no automatic playlist migration.

## Optional Spotify catalog search

Set `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` for Spotify search results. Otherwise the existing YouTube search path is used. Song-link matching does not require these credentials.

## Optional TeamSpeak bridge

`teamspeak/index.mjs` is a plugin for an existing compatible bot exposing `bot.adapter`, `bot.services.get('audio')`, `bot.runCommandAs`, and command contexts with `senderUid`. The TeamSpeak bot itself is not bundled or started by this Compose file.

Set `TS_BRIDGE_URL`, `TS_BRIDGE_TOKEN`, `TS_DISCORD_GUILD_ID`, and optionally `TS_ROOM_NAME`. Use a private network for the bridge and a random token with at least 32 characters. Install the plugin in the compatible bot and configure its `frequenz-bridge.json` with `host`, `port` and `token`.

Only members of the configured Discord server see this target. Each person verifies their TeamSpeak identity through the private `!linkdiscord CODE` command shown by the dashboard. Actions execute as that linked, connected user with the bot's existing permissions and channel limits. Linking does not grant extra TeamSpeak rights.

## Development and tests

```sh
npm ci
npm test
```

For local HTTP development, use `PUBLIC_URL=http://localhost:8787` and `COOKIE_SECURE=false` with a separate development OAuth application. Production requires HTTPS. Node 24, FFmpeg and yt-dlp are required to run without Docker; the Dockerfile installs the audio tools.

Tests cover OAuth state/PKCE, issuer checks, account isolation, queue persistence and ordering, private playlists, source URL validation, song matching, random discovery and UI request races. Actual voice playback and provider availability still depend on your bot, server and sources.

The code is organized under `src/` (server, auth, media, queues), `public/` (dashboard and templates), `test/`, and `teamspeak/` (optional plugin). [Flow diagrams](docs/diagrams/programmablaufplan.svg) document the Discord playback path.

## Operations

- `docker compose logs --tail=80` — inspect service logs.
- `docker compose up -d --build` — deploy source changes.
- `docker compose down` — stop containers; persisted data remains.
- Privately back up `data/` and `.env`. They contain account links, sessions' supporting data, playlists, queues and credentials. Do not publish them.
- Sessions expire within eight hours and are cleared by server restarts. Account links persist in `data/login-links.json`.
- Queues hold up to 100 tracks; single tracks are limited to two hours. Discovery filters long mixes and livestreams.
- Source providers can reject server IPs or change behavior. No DRM, paywall or account restrictions are bypassed.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and [CHANGELOG.md](CHANGELOG.md). The application source is licensed under [MIT](LICENSE). Dependencies and external audio tools keep their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No rights to music recordings, artwork or provider trademarks are granted by this repository.
