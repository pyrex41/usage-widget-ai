# usage-widget-ai

A floating macOS desktop instrument that shows live Claude Code and Codex
usage. Built as an [Übersicht](https://tracesof.net/uebersicht/) widget — one
JSX file, one shell script, no extra hardware, no menu-bar app.

<p align="center">
  <img src="docs/widget.png" alt="Usage widget on a dark desktop" width="380" />
</p>

It tells you, at a glance:

- **Current 5-hour block %** with $ spent and time to reset — plus a tiny
  `→ 148%` projection mark on the gauge axis showing where you'll land if
  you keep burning at the current rate
- **Rolling 7-day %** with tokens accumulated and time to reset
- **Codex** tokens this week / today, with the active provider and model
- **Footer telemetry**: projected end-of-block % (color-coded green / amber
  / red) and current **$/hour burn rate**

---

## ⚠️ Token limits are unverified — calibrate them

> **Anthropic does not publish the real token budget for the 5-hour block
> or rolling-7-day window for any subscription tier.** The percentages this
> widget shows are computed against best-guess defaults and may be off by a
> significant margin from what Anthropic actually enforces.

What's used as the denominator:

| Metric | Source of "100%" | Configurable via |
| --- | --- | --- |
| Claude 5-hour block | `ccusage`'s observed-max heuristic — your largest historical 5h block | (intrinsic to `ccusage --token-limit max`) |
| Claude weekly | env var, default **7,000,000,000 tokens** | `CLAUDE_WEEKLY_TOKEN_BUDGET` |
| Codex weekly | env var, default **5,000,000 tokens** | `CODEX_WEEKLY_TOKEN_BUDGET` |

**Calibrate after a week of normal use.** Watch when Anthropic actually
throttles you (or when `/status` inside Claude Code reports near-limit) and
adjust `CLAUDE_WEEKLY_TOKEN_BUDGET` so the widget's "100%" lines up with
reality. Same for Codex if you're using a token-billed provider — for users
on a flat-rate proxy (like Cursor's headless agent) the % is purely
informational.

Treat the numbers as a **trend indicator**, not a hard quota.

---

## Install

```sh
brew install --cask ubersicht
npm install -g ccusage          # global install avoids npx fetch latency
git clone https://github.com/pyrex41/usage-widget-ai.git
cd usage-widget-ai
ln -s "$PWD" "$HOME/Library/Application Support/Übersicht/widgets/usage-tracker"
open -a Übersicht
```

First load shows `AWAITING TELEMETRY` for ~30s while the background
refresher populates the cache, then real data appears and refreshes every
15 seconds.

## How it works

Two files do the real work:

- `widgets/usage-tracker.widget.jsx` — the Übersicht widget. Pure inline
  styles, one segmented-LED gauge per metric, a projection tick on the
  gauge axis, a derived burn-rate footer.
- `bin/usage-data.sh` — the fast (<20ms) entry point Übersicht polls.
  Reads a JSON cache file, returns it instantly, and kicks off an async
  refresh if the cache is stale (>60s). Never blocks on `ccusage`.
- `bin/usage-refresh.sh` — the slow worker. Calls `ccusage blocks` and
  `ccusage daily`, parses `~/.codex/config.toml`, queries
  `~/.codex/state_5.sqlite`, writes the cache atomically.

The split exists because `ccusage` invocations take 15–20s each and
Übersicht's command-execution timeout will kill anything slower than its
refresh frequency. The fast/slow split keeps the widget responsive.

### Data sources

| Field | Where it comes from |
| --- | --- |
| Claude tier label (`MAX 20X`) | `Claude Code-credentials` keychain entry — `rateLimitTier` field only, no tokens leave the script |
| Claude block / weekly | `ccusage blocks --json --token-limit max` + `ccusage daily --json --since <7d>` |
| Projection (`→ 148%`) | Computed: `pct × 300 / (300 - remaining_min)` for the block; analogous for weekly |
| Burn rate ($/hr) | `cost_usd × 60 / elapsed_min_in_block` |
| Codex provider/model | Regex-parsed from `~/.codex/config.toml` |
| Codex tokens today/week | `SUM(tokens_used)` from `~/.codex/state_5.sqlite` |

### Tunable env vars

| Var | Default | Effect |
| --- | --- | --- |
| `CLAUDE_WEEKLY_TOKEN_BUDGET` | `7000000000` | Denominator for Claude weekly % |
| `CODEX_WEEKLY_TOKEN_BUDGET` | `5000000` | Denominator for Codex weekly % (if you add one) |
| `CLAUDE_ACCOUNT_OVERRIDE` | derived | Force a custom Claude pane label |
| `CODEX_ACCOUNT_OVERRIDE` | derived | Force a custom Codex pane label |
| `USAGE_WIDGET_MAX_AGE` | `60` | Seconds before the cache is considered stale and a refresh is kicked off |

Set them in `bin/usage-data.sh` / `bin/usage-refresh.sh` directly, or wrap
the widget command in a small launcher that exports them.

## Customizing

The whole visual layer lives in `widgets/usage-tracker.widget.jsx`. Notable
tunables:

- Position: `left` / `top` at the bottom of the `className` block
- Width: 380px default; readable down to ~340px
- Colors: the `C` palette object near the top (amber / phosphor / steel)
- Gauge cell count: `cells = 28` in the `Gauge` component
- Refresh cadence: `refreshFrequency = 15000` (ms)

## Caveats

- The "% of plan" denominators are not authoritative — see the calibration
  note above.
- `Codex` here means OpenAI's `codex` CLI; on a flat-rate proxy (e.g.
  Cursor's headless agent) the token numbers are diagnostic, not billed.
- The widget reads your Claude OAuth keychain entry to extract only the
  tier label — no tokens are logged or transmitted. Inspect
  `bin/usage-refresh.sh` if you want to verify.
- First launch needs `ccusage` globally installed; if it isn't, the
  refresher will silently produce no data. `npm install -g ccusage` fixes
  it.

## License

MIT.
