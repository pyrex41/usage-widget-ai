// usage-tracker.widget.jsx — Übersicht desktop instrument for Claude Code +
// Codex usage. Aesthetic: floating dark CRT/instrument panel, monospace
// telemetry, segmented LED gauges. One file, inline styles only.

const SCRIPT = "usage-tracker/bin/usage-data.sh";
export const command = SCRIPT;
export const refreshFrequency = 15000;

const MONO = `"SF Mono","JetBrains Mono","Menlo","Cascadia Mono","Roboto Mono",ui-monospace,monospace`;
const DISP = `"SF Pro Display","SF Compact Display",-apple-system,"Helvetica Neue",sans-serif`;

const C = {
  bg1:      "#0F0F13",
  bg2:      "#07070A",
  divider:  "rgba(255,255,255,0.06)",
  bright:   "#F4F1E9",
  mid:      "#A0A0A6",
  dim:      "#5C5C64",
  amber:    "#FF8E3D",
  phosphor: "#9CE85F",
  steel:    "#8FC4F0",
  red:      "#FF5454",
  cellOff:  "rgba(255,255,255,0.055)",
};

export const className = `
  left: 40px;
  top: 60px;
  width: 380px;
  font-family: ${DISP};
  color: ${C.bright};
  padding: 18px 22px 16px;
  background: linear-gradient(180deg, ${C.bg1} 0%, ${C.bg2} 100%);
  border-radius: 26px;
  box-shadow:
    0 38px 90px rgba(0,0,0,0.70),
    0 60px 160px rgba(0,0,0,0.35),
    0 0 90px rgba(156,232,95,0.035),
    inset 0 1px 0 rgba(255,255,255,0.06),
    inset 0 -1px 0 rgba(0,0,0,0.45),
    inset 0 0 0 1px rgba(255,255,255,0.04);
  box-sizing: border-box;
  overflow: hidden;
`;

// ── formatters ────────────────────────────────────────────────────────────
const fmtMins = (m) => {
  if (m == null) return "—";
  if (m < 60) return `${m}M`;
  const h = Math.floor(m / 60), mm = m % 60;
  if (h < 24) return mm ? `${h}H ${String(mm).padStart(2,"0")}M` : `${h}H`;
  const d = Math.floor(h / 24), hh = h % 24;
  return hh ? `${d}D ${hh}H` : `${d}D`;
};
const fmtUSD = (n) => (n == null ? "—" : `$${n.toFixed(2)}`);
const fmtCompact = (n) => {
  if (n == null) return { v: "—", u: "" };
  if (n >= 1e9) return { v: (n / 1e9).toFixed(2), u: "B" };
  if (n >= 1e6) return { v: (n / 1e6).toFixed(1), u: "M" };
  if (n >= 1e3) return { v: (n / 1e3).toFixed(1), u: "K" };
  return { v: String(Math.round(n)), u: "" };
};
const fmtClock = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

// Projected end-of-5h-block usage + live $/hr burn rate, derived from the
// active block's elapsed time (5h = 300 min total).
const deriveBlock = (b) => {
  if (!b || b.pct == null || b.remaining_min == null) return null;
  const elapsed = Math.max(1, 300 - b.remaining_min);
  return {
    burnPerHr: (b.cost_usd || 0) * 60 / elapsed,
    projPct:   b.pct * 300 / elapsed,
  };
};

const zoneColor = (pct) => {
  if (pct == null) return C.dim;
  if (pct < 75)  return C.phosphor;
  if (pct < 100) return C.amber;
  return C.red;
};

// ── primitives ────────────────────────────────────────────────────────────
const SmallCaps = ({ children, color = C.mid, size = 11.5, track = "0.22em", weight = 600 }) => (
  <span style={{
    fontFamily: MONO, fontSize: size, fontWeight: weight,
    letterSpacing: track, textTransform: "uppercase", color,
  }}>{children}</span>
);

const Chip = ({ label, dot }) => (
  <span style={{
    display: "inline-flex", alignItems: "center", gap: 6,
    padding: "3px 8px 3px 7px", borderRadius: 3,
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.08)",
    fontFamily: MONO, fontSize: 10.5, fontWeight: 600,
    letterSpacing: "0.18em", textTransform: "uppercase",
    color: C.bright, whiteSpace: "nowrap",
  }}>
    {dot && <span style={{
      width: 5, height: 5, borderRadius: "50%",
      background: dot, boxShadow: `0 0 6px ${dot}`,
    }} />}
    {label}
  </span>
);

const Divider = ({ label, right }) => (
  <div style={{
    display: "flex", alignItems: "center", gap: 10,
    margin: "26px 0 14px",
  }}>
    <SmallCaps size={10.5} track="0.28em" color={C.dim}>{label}</SmallCaps>
    <div style={{ flex: 1, height: 1, background: C.divider }} />
    {right && <SmallCaps size={10.5} track="0.28em" color={C.dim}>{right}</SmallCaps>}
  </div>
);

const Gauge = ({ pct, color, cells = 28, height = 14 }) => {
  const safe = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  const filled = Math.round((safe / 100) * cells);
  return (
    <div style={{ display: "flex", gap: 2, height, alignItems: "stretch" }}>
      {Array.from({ length: cells }, (_, i) => {
        const on = i < filled;
        const lead = on && i === filled - 1;
        return (
          <div key={i} style={{
            flex: 1,
            background: on ? color : C.cellOff,
            borderRadius: 1.5,
            boxShadow: lead
              ? `0 0 10px 0 ${color}, inset 0 0 2px 0 ${color}`
              : (on ? "inset 0 0 0 0.5px rgba(0,0,0,0.25)" : "none"),
          }} />
        );
      })}
    </div>
  );
};

// "AT THIS RATE → 78%" marker rendered below the gauge.
const ProjectionMark = ({ projPct, color }) => {
  if (projPct == null) return null;
  const clamped = Math.max(0, Math.min(100, projPct));
  return (
    <div style={{ position: "relative", height: 18, marginTop: 6 }}>
      <div style={{
        position: "absolute", left: `${clamped}%`,
        transform: "translateX(-50%)",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
      }}>
        <div style={{
          width: 1, height: 5, background: color, opacity: 0.6,
        }} />
        <span style={{
          fontFamily: MONO, fontSize: 10, letterSpacing: "0.12em",
          color, fontWeight: 600,
          textShadow: `0 0 6px ${color}66`,
        }}>
          → {Math.round(projPct)}%
        </span>
      </div>
      {/* baseline ticks */}
      <div style={{
        position: "absolute", inset: 0, display: "flex",
        justifyContent: "space-between", pointerEvents: "none",
      }}>
        {[0, 25, 50, 75, 100].map((t) => (
          <span key={t} style={{
            fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.1em",
            color: C.dim, transform: t === 100 ? "translateX(2px)" : (t === 0 ? "translateX(-2px)" : ""),
          }}>{t}</span>
        ))}
      </div>
    </div>
  );
};

const Metric = ({ pct, color, caption, primary, secondary, projPct }) => {
  const safe = pct == null ? null : Math.max(0, Math.min(100, pct));
  const display = safe == null ? "—" : String(Math.round(safe));
  const projColor = zoneColor(projPct);
  return (
    <div style={{ padding: "2px 0 0" }}>
      <div style={{
        display: "flex", alignItems: "baseline",
        justifyContent: "space-between", marginBottom: 4,
      }}>
        <SmallCaps color={C.bright} track="0.24em" size={12}>{caption}</SmallCaps>
        <SmallCaps color={C.dim} track="0.2em" size={10.5}>{secondary}</SmallCaps>
      </div>
      <div style={{
        display: "flex", alignItems: "baseline", gap: 6,
        margin: "4px 0 14px",
      }}>
        <span style={{
          fontFamily: DISP, fontSize: 70, fontWeight: 700,
          lineHeight: 0.82, letterSpacing: "-0.045em",
          color: C.bright,
          fontVariantNumeric: "tabular-nums slashed-zero",
          fontFeatureSettings: '"tnum","ss01"',
        }}>{display}</span>
        <span style={{
          fontFamily: MONO, fontSize: 22, fontWeight: 500,
          color, letterSpacing: "0.02em",
          alignSelf: "flex-end", paddingBottom: 6,
          textShadow: `0 0 14px ${color}55`,
        }}>%</span>
        <span style={{ flex: 1 }} />
        <SmallCaps color={C.mid} size={11.5} track="0.16em">{primary}</SmallCaps>
      </div>
      <Gauge pct={safe} color={color} />
      <ProjectionMark projPct={projPct} color={projColor} />
    </div>
  );
};

const StatBlock = ({ value, unit, label, color, align = "left" }) => (
  <div style={{ textAlign: align, flex: 1 }}>
    <div style={{
      display: "flex", alignItems: "baseline",
      justifyContent: align === "right" ? "flex-end" : "flex-start",
    }}>
      <span style={{
        fontFamily: DISP, fontSize: 38, fontWeight: 700,
        letterSpacing: "-0.04em", lineHeight: 0.9,
        fontVariantNumeric: "tabular-nums slashed-zero",
        color: C.bright,
      }}>{value}</span>
      {unit && <span style={{
        fontFamily: MONO, fontSize: 14, color, fontWeight: 500,
        marginLeft: 4, textShadow: `0 0 10px ${color}55`,
      }}>{unit}</span>}
    </div>
    <div style={{ marginTop: 7 }}>
      <SmallCaps size={10.5} track="0.26em" color={C.dim}>{label}</SmallCaps>
    </div>
  </div>
);

// ── main render ───────────────────────────────────────────────────────────
export const render = ({ output, error }) => {
  let data = null, parseErr = null;
  try { data = output ? JSON.parse(output) : null; } catch (e) { parseErr = String(e); }

  const stale = !data || data._pending;
  const c = (data && data.claude) || {};
  const x = (data && data.codex) || {};
  const cBlock = c.block || {};
  const cWeek  = c.weekly || {};
  const xUse   = x.usage || {};
  const tier   = c.label || "—";
  const codex  = x.label || "—";
  const codexParts = codex.split("/").map(s => s.trim());

  const blockInfo  = deriveBlock(cBlock);
  const weeklyInfo = (() => {
    if (!cWeek || cWeek.pct == null || cWeek.remaining_min == null) return null;
    const elapsed = Math.max(1, 10080 - cWeek.remaining_min);
    return { projPct: cWeek.pct * 10080 / elapsed };
  })();

  const week  = fmtCompact(xUse.week_tokens);
  const today = fmtCompact(xUse.today_tokens);

  const footerColor = zoneColor(blockInfo && blockInfo.projPct);

  return (
    <div style={{ position: "relative" }}>
      <style>{`
        @keyframes usagePulse {
          0%, 100% { opacity: 0.55; transform: scale(1); }
          50%      { opacity: 1;    transform: scale(1.15); }
        }
        @keyframes usageScan {
          0%   { transform: translateY(-100%); }
          100% { transform: translateY(100%); }
        }
      `}</style>

      {/* scanlines + faint CRT corner highlight (decorative overlays) */}
      <div style={{
        position: "absolute", inset: -1, pointerEvents: "none",
        background: "repeating-linear-gradient(0deg, rgba(255,255,255,0.022) 0 1px, transparent 1px 3px)",
        mixBlendMode: "screen", borderRadius: 26,
      }} />
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none",
        background: "radial-gradient(120% 80% at 0% 0%, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0) 55%)",
        borderRadius: 26,
      }} />

      <div style={{ position: "relative" }}>
        {/* ── TOP STATUS STRIP ─────────────────────────────────── */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span style={{
              width: 7, height: 7, borderRadius: "50%",
              background: C.phosphor,
              boxShadow: `0 0 6px ${C.phosphor}, 0 0 14px ${C.phosphor}99`,
              animation: "usagePulse 2.8s ease-in-out infinite",
              display: "inline-block",
            }} />
            <span style={{
              fontFamily: DISP, fontSize: 17, fontWeight: 700,
              letterSpacing: "0.06em", color: C.bright,
            }}>USAGE</span>
            <Chip label={tier} dot={C.amber} />
          </div>
          <div style={{
            fontFamily: MONO, fontSize: 11, color: C.dim,
            letterSpacing: "0.16em",
          }}>
            {fmtClock(data && data.updated_at)}
          </div>
        </div>

        {(error || parseErr) && (
          <div style={{
            marginTop: 10, padding: "6px 10px",
            background: "rgba(255,84,84,0.08)",
            border: "1px solid rgba(255,84,84,0.18)",
            borderRadius: 4,
            fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.14em",
            color: C.red, textTransform: "uppercase",
          }}>
            ERR · {String(error || parseErr).slice(0, 80)}
          </div>
        )}
        {stale && !error && !parseErr && (
          <div style={{
            marginTop: 10, padding: "6px 10px",
            background: "rgba(255,255,255,0.025)",
            border: "1px solid rgba(255,255,255,0.06)",
            borderRadius: 4,
            fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.14em",
            color: C.dim, textTransform: "uppercase",
          }}>
            AWAITING TELEMETRY · FIRST SYNC ~30S
          </div>
        )}

        {/* ── CLAUDE / 5H BLOCK ────────────────────────────────── */}
        <Divider label="CLAUDE · CODE" right="5-HOUR BLOCK" />
        <Metric
          pct={cBlock.pct}
          projPct={blockInfo && blockInfo.projPct}
          color={C.amber}
          caption="CURRENT BURN"
          primary={fmtUSD(cBlock.cost_usd)}
          secondary={`RESET ${fmtMins(cBlock.remaining_min)}`}
        />

        {/* ── CLAUDE / WEEKLY ──────────────────────────────────── */}
        <Divider label="WEEKLY" right="ROLLING 7-DAY" />
        <Metric
          pct={cWeek.pct}
          projPct={weeklyInfo && weeklyInfo.projPct}
          color={C.phosphor}
          caption="ACCUMULATED"
          primary={fmtCompact(cWeek.tokens).v + fmtCompact(cWeek.tokens).u + " TOK"}
          secondary={`RESET ${fmtMins(cWeek.remaining_min)}`}
        />

        {/* ── CODEX ────────────────────────────────────────────── */}
        <Divider label="CODEX" right={(codexParts[0] || "").toUpperCase().slice(0, 20)} />
        <div style={{
          display: "flex", alignItems: "flex-end", gap: 16,
          padding: "4px 0 0",
        }}>
          <StatBlock value={week.v}  unit={week.u}  label="THIS WEEK" color={C.steel} />
          <div style={{ width: 1, alignSelf: "stretch", background: C.divider, margin: "6px 0" }} />
          <StatBlock value={today.v} unit={today.u} label="TODAY" color={C.steel} align="right" />
        </div>
        <div style={{
          marginTop: 12, fontFamily: MONO, fontSize: 10.5,
          letterSpacing: "0.18em", color: C.dim, textTransform: "uppercase",
        }}>
          MODEL · {(codexParts[1] || codexParts[0] || "—")}
        </div>

        {/* ── BOTTOM TELEMETRY BAR (replaces "Musing…") ───────── */}
        <div style={{
          marginTop: 28, paddingTop: 16,
          borderTop: `1px solid ${C.divider}`,
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{
              width: 7, height: 7, borderRadius: "50%",
              background: footerColor,
              boxShadow: `0 0 6px ${footerColor}, 0 0 14px ${footerColor}99`,
              animation: "usagePulse 1.6s ease-in-out infinite",
              display: "inline-block",
            }} />
            <SmallCaps size={11.5} track="0.22em" color={footerColor}>
              {blockInfo
                ? `→ ${Math.round(blockInfo.projPct)}% PROJECTED`
                : "PROJ —"}
            </SmallCaps>
          </div>
          <SmallCaps size={11.5} track="0.18em" color={C.mid}>
            BURN&nbsp;
            <span style={{ color: C.bright, fontWeight: 700 }}>
              {blockInfo ? `$${blockInfo.burnPerHr.toFixed(2)}` : "—"}
            </span>
            &nbsp;/HR
          </SmallCaps>
        </div>
      </div>
    </div>
  );
};
