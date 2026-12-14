# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Run and verify

Use Node.js 22.19.0 or newer (required by the locked Wrangler version). Run `npm install` from the repository root. The browser loads ES modules directly from `public/`; there is no separate frontend build or lint script.

| Command | What it runs |
| --- | --- |
| `npm run dev` | Local Cloudflare Worker, static assets, WebSockets, Durable Objects and `/admin` at `http://127.0.0.1:8787`. No Cloudflare login needed. |
| `npm run dev:static` | Solo play and UI at `http://127.0.0.1:8788` (`PORT` overrides). Serves `/api/config` but not rooms or admin APIs. |
| `npm test` or `npm run check` | Same runner: `node --check` on `.js`/`.mjs` files, then the simulation and mock cloud test. No running app or Supabase required. |
| `node --check public/src/core/state.js` | Syntax-check one file. |
| `node tools/cloud-test.mjs` | Run just the cloud client test against an in-process HTTP server that emulates the two `dorm_saves_*` RPCs. It exits non-zero on any failure, so `npm test` fails with it. |
| `node tools/cloud-live-check.mjs` | Read-only permission check against the real Supabase project using `.dev.vars`: a matching-code RPC must answer, and `anon` must not read the table directly. Needs network; not part of `npm test`. |
| `node tools/render-smoke.mjs` | Runs the menu and both game modes against a fake 2D context in Node. It catches runtime errors in canvas code without a browser; part of `npm test`. |
| `npm run sim` | Run idle, greedy and turtler bots across five fixed seeds each. Compare wave and survival output; there are no pass/fail thresholds. |
| `npm run deploy` | Publish the Worker and `public/` together, including the domain route in `wrangler.jsonc`. Authenticate first with `npx wrangler login`. |

### Verification policy

Do not add headless browsers, automation engines or new runtime/test dependencies (Playwright, Puppeteer, Selenium, …). Verify with what the repository already has: `npm test`, `npm run sim`, `node --check`, `npm run dev` plus `curl`, or `wrangler deploy --dry-run`. `tools/render-smoke.mjs` draws the real canvas code against a stub context, so it catches rendering crashes without a browser. `tools/admin-test.mjs` is plain HTTP and stays usable. The browser-driven scripts (`persist-test.mjs`, `duo-test.mjs`, `cloud-ui-test.mjs`, `duo-screen.mjs`, `*-shot.mjs`) are legacy: keep the files, but do not run them or extend them.

### Integration tests (not part of `npm test`)

Start `npm run dev` in another terminal. These are standalone scripts, not named tests in a test runner.

- `node tools/persist-test.mjs` checks solo reload/resume; `node tools/duo-test.mjs` drives a desktop host and mobile guest. Both default to local port 8787. They use Chrome, a machine-specific absolute Playwright import and Windows screenshot paths, not dependencies installed by `npm install`. They rely on DOM selectors and `window.__dorm` exposed by `main.js`.
- `node tools/cloud-ui-test.mjs` **defaults to the deployed site** and writes a save. Set `BASE=http://127.0.0.1:8787` and configure a test Supabase project for local runs.
- `npm run test:admin` changes room and global settings, including maintenance mode. Use an isolated local Worker. Set `ADMIN_PASSWORD` in both the Worker's `.dev.vars` and the test process environment. The save-list check also requires `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` on the Worker.

## Game state and rendering

`public/index.html` loads `public/src/main.js`, which owns screen transitions, the active session and the animation loop. `ui.js` turns DOM interactions into events; `main.js` maps them to actions. Number keys 1–8 click the same action cards in DOM order, so card order also defines keyboard bindings.

`public/src/core/state.js` owns the seeded simulation (`createGame`, `tick`, `applyAction`). Keep this import path usable from Node: `tools/sim.mjs` runs the same logic without a DOM. The browser advances in 1/60-second steps; the bots use 1/30. Shared geometry and balance formulas live in `core/constants.js`; character passives come from `charMods()` in `core/characters.js`.

A door reaching zero no longer ends the run: `breach()` marks the player `breached`, gives them `hp`, and sends the attacking ghost into the room to feast. A breached player cannot act (`applyAction` refuses) and loses `BAL.breach.drain` HP per second until `eliminate()`. These fields are guest-visible, so keep `netSnapshot()` and `applySnapshot()` in sync.

`main.js` drains simulation events for effects, audio and duo synchronization. The home scene (`menu.js`) and game (`core/render.js`) use separate canvases. For layout changes, distinguish the solo/duo world crops in `VIEWS` from the desktop, portrait and short-landscape DOM layouts in `public/styles.css`.

`core/audio.js` owns the single `AudioContext`: it mixes one-shot SFX and forwards scene/intensity/pause calls to `core/music.js`. Music is synthesized at runtime (no audio files); `setScene("home" | "lobby" | "game" | "over")` crossfades, and `setIntensity(0..1)` adds percussion and arpeggios during a run. It can only start after a user gesture.

## Multiplayer and Worker boundaries

The host browser alone advances a duo match. The guest sends `act` messages; the host applies them to player 1 and sends snapshots with queued events roughly every 50 ms. The guest renders received state. When adding guest-visible fields, update both `netSnapshot()` and `applySnapshot()` in `core/state.js`. Host departure ends the match; there is no host migration.

`net.js` probes `/api/room/<code>/ws` over HTTP before opening a WebSocket on the same path. `worker/index.js` routes each uppercased room code to its own `RoomDO` (`ROOMS`). It manages two seats and relays messages, not game state. Rooms report occupancy to the singleton `HubDO` (`HUB`, name `main`), which stores the registry, bans, announcements, maintenance state and audit log. `public/admin.html` is a separate client for `worker/admin.js`. Bindings and Durable Object migrations live in `wrangler.jsonc`.

## Local and cloud saves

`storage.js` persists the profile under `ghostdorm.profile.v1`. Only solo runs resume: `main.js` saves every five seconds and on pause, hide or exit. `serializeRun()` strips pending events; `restoreRun()` rejects mismatched `SAVE_VERSION` values. Changing that version invalidates existing runs unless a migration is added.

Cloud sync is optional. For a new setup, copy `.dev.vars.example` to `.dev.vars`, set `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and apply all of `supabase/schema.sql`. The browser gets configuration from `/api/config`; `cloud.js` calls the `dorm_saves_get` / `dorm_saves_put` RPCs with a ten-character save code, distinct from a six-character room code. The `dorm_saves` table grants `anon` and `authenticated` nothing: direct REST reads or writes to it return 403, and a row comes back only when the code matches. Re-run `schema.sql` on an existing project to drop the old open policies and apply the revokes — until then the old behaviour stays live.

`storage.js` defines the sync contract: `cloudPayload()` sends name, settings, stats and a timestamp, not the active run or selected character. `profile.char` and the paused run stay local. `mergeCloud()` takes the maximum per numeric stat on pull; pushes upsert the payload without a server-side stats merge.
