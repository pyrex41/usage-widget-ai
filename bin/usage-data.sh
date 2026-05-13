#!/usr/bin/env bash
# usage-data.sh — the FAST entry point. Runs in well under 1s. Emits cached
# JSON immediately, kicks off the slow refresher in the background if data is
# stale. Übersicht polls this on refreshFrequency; the widget never blocks
# on ccusage/sqlite.

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"

CACHE="${USAGE_WIDGET_CACHE:-/tmp/usage-widget-cache.json}"
LOCK="${CACHE}.lock"
MAX_AGE="${USAGE_WIDGET_MAX_AGE:-60}"   # seconds before cache is considered stale
HERE="$(cd "$(dirname "$0")" && pwd -P)"
REFRESH="$HERE/usage-refresh.sh"

# Emit cache if present, else a placeholder so the widget can render
# something instead of erroring.
if [ -f "$CACHE" ]; then
  cat "$CACHE"
else
  echo '{"updated_at":null,"claude":{"label":"Claude","block":null,"weekly":null},"codex":{"label":"Codex","usage":null},"_pending":true}'
fi

# Kick off async refresh if cache is missing or older than MAX_AGE and no
# other refresher is currently running (atomic lock via mkdir).
need_refresh=1
if [ -f "$CACHE" ]; then
  age=$(( $(date +%s) - $(stat -f %m "$CACHE" 2>/dev/null || echo 0) ))
  [ "$age" -lt "$MAX_AGE" ] && need_refresh=0
fi

if [ "$need_refresh" = "1" ]; then
  if mkdir "$LOCK" 2>/dev/null; then
    (
      trap 'rmdir "$LOCK" 2>/dev/null' EXIT
      "$REFRESH" >/dev/null 2>>/tmp/usage-widget-refresh.err
    ) &
    disown
  fi
fi
