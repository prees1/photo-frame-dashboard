# Home HQ: how this setup works

The family dashboard on the Frameo frame: a Vite web app served by a Cloudflare Worker, shown
full-screen on the frame by the `kiosk/` app. This page is the map: where things live, what's
secret, and how to change, deploy and undo. No secrets or personal details are in this repo.

## What's where

| Piece | Where |
|---|---|
| Dashboard pages | `index.html`, `js/`, `css/` (one file per tab in `js/views/` and `css/views/`) |
| Worker (serves the page, keeps secrets) | `worker/index.js`; `calendar.js`, `library.js`, `photos.js`, `plan.js`, `recipe.js`, `route.js` |
| Your family's settings | `public/family.json` (git-ignored). Start from `public/family.example.json`, which documents every field |
| Meal plans | Cloudflare KV `MEAL_PLANS`, written by the meal-planning agent: see `worker/MEAL-PLAN-API.md` |
| Recipe library | The same KV store, its own `recipe:` records: see `worker/RECIPES-API.md` |
| Frame app | `kiosk/` (see `kiosk/README.md`) |
| What the frame's browser can do | `../docs/building-for-the-frame.md` |

Tabs: Today, Calendar, Meals, Recipes, Weather, Photos, Routines, plus the idle (ambient) and night screens.
Today changes with the time of day: getting out the door until 10 AM, the usual view in the day,
dinner and tomorrow from 4 PM. Settings has three other layouts for it: Timeline, Week and Photo
(`js/views/home-layouts.js`).

Untouched, the frame goes back to Today after 1 minute and to the idle screen after 2. With a recipe
or the prep steps open in Meals or Recipes it stays there for 40 minutes, and holds off updates, so it doesn't
need a touch while cooking (`COOKING` in `js/recipe-card.js`). Recipes show as steps or as a table
(Settings, or the switch on the recipe);
the arrow above the week folds it to a strip of dates for a bigger recipe; the table needs `table` in the plan, see
`worker/MEAL-PLAN-API.md`.

Recipes is the whole library, kept apart from the weekly plans: search by name, ingredient or tag. Add
to it with "Save recipe" on a dinner in Meals, or through the API. The frame keeps a copy, so it works
offline (`js/library.js`).

## Data sources

| Data | From | Needs |
|---|---|---|
| Calendar | your calendar's `.ics` subscription, through the Worker | `CALENDAR_FEEDS` secret |
| Dinners | KV, put there by the meal-planning agent | `PLAN_TOKEN` secret |
| Recipes | KV, saved from Meals or put there through `/api/recipes` | `PLAN_TOKEN` secret for the API |
| Photos | Google Photos shared albums, through the Worker | `PHOTO_ALBUMS` secret |
| Weather, UV, sunrise, air quality | Open-Meteo, straight from the frame | nothing (free, no key) |
| Weather alerts | Environment Canada (MSC GeoMet), straight from the frame every 5 minutes; Canada only | nothing (free, no key) |
| Streetcar times | the TTC's live feed, straight from the frame | stops in `family.json` "transit" |
| Leave-by times | Google Routes (drives with traffic, streetcar ride times) through the Worker; the TTC feed picks the car; walks are fixed minutes | `GOOGLE_MAPS_KEY` secret, `family.json` "commutes" |
| Bin days | events in the calendar | nothing |

## Secrets

Set on the Worker with `npx wrangler secret put <NAME>`; never in git.

| Secret | What it is |
|---|---|
| `ACCESS_KEY` | long random string; the dashboard lives at `https://<worker>/<ACCESS_KEY>/` |
| `CALENDAR_FEEDS` | the calendar's `.ics` subscription link |
| `PLAN_TOKEN` | the meal-planning agent's token (writes plans and recipes, can't open the dashboard) |
| `PHOTO_ALBUMS` | Google Photos shared-album links, space-separated |
| `GOOGLE_MAPS_KEY` | Google Maps Platform key, restricted to the Routes API |

Local copies, all git-ignored, in this folder:

| File | Holds |
|---|---|
| `.access-key` | the `ACCESS_KEY` |
| `.plan-token` | the `PLAN_TOKEN` |
| `.photo-albums` | the album links |
| `.google-maps-key` | the Maps key |
| `.dev-worker` | the full dashboard address, so `npm run dev` can borrow the live calendar, meals, recipes, photos and routes |
| `public/family.json` | your settings: location, night hours, stops, commutes, routines |

To change a secret: `Get-Content .google-maps-key | npx wrangler secret put GOOGLE_MAPS_KEY`
(same pattern for the others). It takes effect at once; no deploy needed.

## Google Maps costs

- Google Cloud project with the Routes API only; the key is restricted to it.
- Daily cap on Compute Routes requests (about 150) under Google Maps Platform → Quotas. This is
  what stops spending: past it, Google refuses, and the cards fall back to `family.json` minutes.
- $1 budget alert under Billing → Budgets & alerts (emails only).
- Usage: about 90 requests a weekday morning, only while a commute card is showing. The Worker
  caches drives for 4 minutes and rides for 10. That stays within Google's free monthly allowance.

## Everyday tasks

PowerShell, in this folder. If `npm` isn't found, refresh the PATH first:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
```

- **Try changes locally:** `npm run dev`, then open http://localhost:5174/. Live data comes
  through the real Worker (`.dev-worker`).
- **Deploy:** push to `main` on GitHub (see [Production](#production)). `npm run deploy` from
  here still works for a quick fix. Either way the frame reloads within about 5 minutes, once
  nobody is touching it; `family.json` changes need a deploy too.
- **Undo a bad deploy:** `npx wrangler deployments list`, then
  `npx wrangler rollback <version-id>`.
- **Test a time of day:** in the browser console,
  `var b=Date.now(), t=new Date(2026,11,22,7,50).getTime(); App.now=()=>new Date(t+(Date.now()-b))`,
  then switch tabs. Reload to go back to real time.
- **Point the frame at a new address:** with the frame on USB,
  `adb shell am start -n com.wesbos.homehq/.MainActivity --es url '<dashboard address>'`.
  Its built-in page is `http://127.0.0.1:8765/`.

## Frame limits worth remembering

Android 6 with WebView 107 at 1280×800. No CSS nesting, `:has()`, `color-mix()`, `oklch()`, or
4/8-digit hex colours; Vite builds for Chrome 106. Every tab must fit 1280×800 without scrolling.

## Production

### How a change reaches the frame

1. **Here:** edit, check on `npm run dev`, commit.
2. **GitHub:** `git push` to `main` of the fork. The pre-push check (below) refuses anything private.
3. **Cloudflare:** `.github/workflows/deploy-dashboard.yml` builds and deploys. It needs three
   repository secrets: `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare Workers" template),
   `CLOUDFLARE_ACCOUNT_ID`, and `FAMILY_JSON` (the whole of `public/family.json`). After editing
   `family.json`, update that secret too: `gh secret set FAMILY_JSON < public/family.json`.
4. **Frame:** the page asks the Worker for its version (`/version`) every 5 minutes. When it
   changes, the page reloads the next time the screen has been untouched for 30 seconds.

The kiosk app itself (`kiosk/`) is the one thing that doesn't update over the air: rebuild with
`kiosk\build.ps1` and install over USB with `adb install -r kiosk\build\homehq.apk`. Its settings
(address, Access token, Home) survive a reinstall.

### Keeping secrets out of GitHub

The fork is public. Before every push, `tools/pre-push` checks each new commit's changes, message
and emails against the secret files listed above, `.private-words` at the repo root (git-ignored:
names, streets, stop numbers) and common key shapes, and refuses commits not authored with the
GitHub no-reply address. Install it once per clone:
`Copy-Item dashboard\tools\pre-push .git\hooks\pre-push`.

### Cloudflare Access

Access sits in front of the whole `workers.dev` address, on top of the `ACCESS_KEY` path.

- **Turn on:** Workers & Pages → home-dashboard → Settings → Domains & Routes → workers.dev →
  Enable Cloudflare Access. Set the application's session duration to 1 month.
- **Phones and laptops:** add your email to the policy; you sign in with a one-time code.
- **The frame:** Zero Trust → Access → Service auth → create a service token "frame", and add a
  policy to the application with action **Service Auth** that includes that token. Give it to the
  frame over USB with `tools\set-access-token.ps1 -Frame` (it asks for the Client ID and Secret;
  the kiosk keeps them in its private settings and never logs them). Do this **before** enabling
  Access, or the frame shows "Can't reach the dashboard" until it has it.
- **This PC:** a second token, "dev", saved with `tools\set-access-token.ps1 -Dev`, so `npm run dev`
  still gets live data through the Worker.
- **The meal-planning agent** calls `/api/meal-plan` with only its `PLAN_TOKEN` (its runtime can't
  send several stored credentials in one request). A second Access application covers just that
  path, host `home-dashboard.<subdomain>.workers.dev`, path `api/meal-plan`, with one policy:
  **Bypass**, include **Everyone**. Put that policy on this application, not the main one: on the
  main one it switches Access off for the whole site. For the recipe API, add the path `api/recipes`
  to that same application. Policy changes take about a minute to apply.
- **Undo:** disable Access on the same settings page. Revoke a token under Service auth.

### The frame (MQQC/SciShion P200, Android 6)

Its vendor software was cleaned up on 2026-12-22 (each step approved by the owner):

| What | State | Undo (over USB, root) |
| --- | --- | --- |
| `iotv`, a hidden root agent that held a connection to a cloud server | Stopped; `/system/bin/iotv` renamed `iotv.disabled` (mode 000); `run_iotv.sh` now just exits. Originals in `diagnostics/iotv-backup-20261222/` (git-ignored) | Rename back, `chmod 755`, copy the saved `run_iotv.sh` back (remount `/system` rw first) |
| Frameo app (`net.frameo.frame`): had root, an open port, cloud traffic | Disabled | `pm enable net.frameo.frame` |
| Vendor updaters (`com.adups.fota`, `com.adups.fota.sysoper`, `android.rockchip.update.service`) | Disabled (before this) | `pm enable <package>` |
| Kiosk as the Home app (it was started by Frameo before) | On (`--ez home true`) | `--ez home false`, then enable Frameo |

The Frameo logo still shows while it boots: that's the boot animation in the firmware, not the app.
`tools/frame-audit.ps1` repeats the read-only check (packages, root processes, connections, kiosk
settings) any time the frame is on USB. ADB and `su` are still open to anything on USB, so keep
the frame where only you can plug into it.