#!/usr/bin/env bash
# usage-refresh.sh — the SLOW worker. Runs ccusage + sqlite + config parsing
# and writes a JSON cache file. Invoked asynchronously by usage-data.sh; the
# widget never waits on this.

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"

CACHE="${USAGE_WIDGET_CACHE:-/tmp/usage-widget-cache.json}"
CACHE_TMP="${CACHE}.tmp.$$"

CLAUDE_WEEKLY_TOKEN_BUDGET="${CLAUDE_WEEKLY_TOKEN_BUDGET:-7000000000}"
CODEX_WEEKLY_TOKEN_BUDGET="${CODEX_WEEKLY_TOKEN_BUDGET:-5000000}"
CLAUDE_ACCOUNT_OVERRIDE="${CLAUDE_ACCOUNT_OVERRIDE:-}"
CODEX_ACCOUNT_OVERRIDE="${CODEX_ACCOUNT_OVERRIDE:-}"

# --- Claude account label --------------------------------------------------
claude_label="$CLAUDE_ACCOUNT_OVERRIDE"
if [ -z "$claude_label" ]; then
  claude_label=$(security find-generic-password -s "Claude Code-credentials" -a "$USER" -w 2>/dev/null \
    | python3 -c "
import json,sys
try:
  d=json.loads(sys.stdin.read()).get('claudeAiOauth',{})
  tier=d.get('rateLimitTier','').replace('default_claude_','').replace('_',' ').title()
  sub=d.get('subscriptionType','').title()
  print(tier or sub or 'Claude')
except Exception:
  print('Claude')
" 2>/dev/null)
  claude_label="${claude_label:-Claude}"
fi

# --- Claude active 5h block ------------------------------------------------
claude_block=$(ccusage blocks --json --token-limit max 2>/dev/null \
  | python3 -c "
import json,sys
try:
  d=json.loads(sys.stdin.read())
  b=next((x for x in d.get('blocks',[]) if x.get('isActive')),None)
  if not b: print('null'); sys.exit(0)
  tls=b.get('tokenLimitStatus') or {}
  from datetime import datetime, timezone
  end=b.get('endTime'); rem=None
  if end:
    try:
      t=datetime.fromisoformat(end.replace('Z','+00:00'))
      rem=max(0,int((t-datetime.now(timezone.utc)).total_seconds()//60))
    except Exception: pass
  print(json.dumps({'tokens':b.get('totalTokens',0),'cost_usd':b.get('costUSD',0),
                    'pct':tls.get('percentUsed'),'remaining_min':rem}))
except Exception:
  print('null')
" 2>/dev/null)
[ -z "$claude_block" ] && claude_block="null"

# --- Claude 7-day totals ---------------------------------------------------
since=$(date -v-7d +%Y%m%d 2>/dev/null || date -d '-7 days' +%Y%m%d)
claude_weekly=$(ccusage daily --json --since "$since" 2>/dev/null \
  | CLAUDE_WEEKLY_TOKEN_BUDGET="$CLAUDE_WEEKLY_TOKEN_BUDGET" python3 -c "
import json,os,sys
budget=int(os.environ.get('CLAUDE_WEEKLY_TOKEN_BUDGET','7000000000'))
try:
  d=json.loads(sys.stdin.read()).get('totals',{})
  tok=d.get('totalTokens',0); cost=d.get('totalCost',0)
  pct=round(100.0*tok/budget,1) if budget else None
  from datetime import datetime, timezone, timedelta
  now=datetime.now(timezone.utc)
  days=(7-now.weekday())%7 or 7
  reset=(now+timedelta(days=days)).replace(hour=0,minute=0,second=0,microsecond=0)
  rem=int((reset-now).total_seconds()//60)
  print(json.dumps({'tokens':tok,'cost_usd':cost,'pct':pct,'remaining_min':rem}))
except Exception:
  print('null')
" 2>/dev/null)
[ -z "$claude_weekly" ] && claude_weekly="null"

# --- Codex label -----------------------------------------------------------
codex_label="$CODEX_ACCOUNT_OVERRIDE"
if [ -z "$codex_label" ] && [ -f "$HOME/.codex/config.toml" ]; then
  codex_label=$(python3 -c "
import re,pathlib
t=(pathlib.Path.home()/'.codex/config.toml').read_text(errors='ignore')
def g(k):
  m=re.search(rf'^\s*{k}\s*=\s*\"([^\"]+)\"',t,re.M); return m.group(1) if m else None
prov=g('model_provider') or 'codex'; mod=g('model') or '?'
m=re.search(rf'\[model_providers\.{re.escape(prov)}\][^\[]*?name\s*=\s*\"([^\"]+)\"',t,re.S)
print(f'{(m.group(1) if m else prov)} / {mod}')
" 2>/dev/null)
fi
codex_label="${codex_label:-Codex}"

# --- Codex usage from sqlite -----------------------------------------------
codex_usage="null"
if [ -f "$HOME/.codex/state_5.sqlite" ]; then
  read today_tokens week_tokens <<<"$(sqlite3 -separator ' ' "$HOME/.codex/state_5.sqlite" \
    "SELECT COALESCE((SELECT SUM(tokens_used) FROM threads WHERE updated_at>=strftime('%s','now','start of day')),0),
            COALESCE((SELECT SUM(tokens_used) FROM threads WHERE updated_at>=strftime('%s','now','-7 days')),0);" 2>/dev/null)"
  if [ -n "${week_tokens:-}" ]; then
    codex_usage=$(CODEX_WEEK="$week_tokens" CODEX_TODAY="$today_tokens" CODEX_BUDGET="$CODEX_WEEKLY_TOKEN_BUDGET" python3 -c "
import json,os
w=int(os.environ['CODEX_WEEK']); t=int(os.environ['CODEX_TODAY']); b=int(os.environ['CODEX_BUDGET'])
pct=round(100.0*w/b,1) if b else None
print(json.dumps({'today_tokens':t,'week_tokens':w,'pct':pct}))
")
  fi
fi

now_iso=$(date -u +%Y-%m-%dT%H:%M:%SZ)
cat >"$CACHE_TMP" <<EOF
{
  "updated_at": "$now_iso",
  "claude": { "label": "$claude_label", "block": $claude_block, "weekly": $claude_weekly },
  "codex":  { "label": "$codex_label",  "usage": $codex_usage }
}
EOF
mv "$CACHE_TMP" "$CACHE"
