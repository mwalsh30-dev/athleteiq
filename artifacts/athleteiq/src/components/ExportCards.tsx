/**
 * Off-screen export card components for real PNG generation via html-to-image.
 * Uses inline styles (not CSS variables) so colors render correctly during capture.
 */

const P   = "#bfff00";                    // primary lime
const P05 = "rgba(191,255,0,0.05)";
const P08 = "rgba(191,255,0,0.08)";
const P15 = "rgba(191,255,0,0.15)";
const P20 = "rgba(191,255,0,0.20)";
const P30 = "rgba(191,255,0,0.30)";
const P45 = "rgba(191,255,0,0.45)";
const BG  = "#080808";
const BG2 = "#0d1a00";
const W   = "#ffffff";
const W70 = "rgba(255,255,255,0.70)";
const W40 = "rgba(255,255,255,0.40)";
const M   = "#888888";
const DIM = "#555555";
const BRD = "#222222";

const MONO = '"Courier New", Courier, monospace';
const SANS = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export interface ExportCardProps {
  name: string;
  position?: string | null;
  gradClass?: string | null;
  school?: string | null;
  score?: number | null;
  isVerified: boolean;
  photoUrl?: string | null;
  metrics: Array<{ label: string; value: string; verified: boolean }>;
  reportDate?: string | null;
}

// ── Shared pieces ─────────────────────────────────────────────────────────────

function IQLogo({ size = 28 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: Math.round(size * 0.29), background: P, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <span style={{ fontSize: Math.round(size * 0.4), fontWeight: 900, color: "#000", fontFamily: SANS, lineHeight: 1 }}>IQ</span>
    </div>
  );
}

function MetricRow({ label, value, verified, fontSize = 13 }: { label: string; value: string; verified: boolean; fontSize?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 9, marginBottom: 9, borderBottom: `1px solid ${BRD}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {verified
          ? <span style={{ fontSize: fontSize - 2, color: P, fontWeight: 700 }}>✓</span>
          : <span style={{ display: "inline-block", width: fontSize - 2 }} />
        }
        <span style={{ fontSize, color: verified ? W : M, fontFamily: SANS }}>{label}</span>
      </div>
      <span style={{ fontSize: fontSize + 1, fontWeight: 700, color: verified ? P : W, fontFamily: MONO, letterSpacing: "0.02em" }}>{value}</span>
    </div>
  );
}

function ExportFooter({ isVerified, small = false }: { isVerified: boolean; small?: boolean }) {
  const fs = small ? 9 : 11;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: `1px solid ${BRD}`, paddingTop: small ? 12 : 18 }}>
      <div>
        <div style={{ fontSize: fs + 1, fontWeight: 700, color: P, letterSpacing: "0.04em", fontFamily: SANS }}>Verified by AthleteIQ</div>
        <div style={{ fontSize: fs, color: DIM, marginTop: 2, letterSpacing: "0.1em", fontFamily: SANS }}>athleteiq.app</div>
      </div>
      {isVerified && (
        <span style={{ fontSize: fs, fontWeight: 700, color: P, fontFamily: SANS }}>✓ Verified Athlete</span>
      )}
    </div>
  );
}

// ── Square 540 × 540 → exported at pixelRatio 2 = 1080 × 1080 ────────────────

export function SquareExportCard({ id, name, position, gradClass, school, score, isVerified, photoUrl, metrics, reportDate }: ExportCardProps & { id?: string }) {
  const subline = [position, gradClass ? `Class of ${gradClass}` : null].filter(Boolean).join(" · ");

  return (
    <div
      id={id}
      style={{
        width: 540, height: 540,
        background: `linear-gradient(145deg, ${BG2} 0%, ${BG} 55%, ${BG2} 100%)`,
        display: "flex", flexDirection: "column",
        fontFamily: SANS, overflow: "hidden", boxSizing: "border-box",
      }}
    >
      {/* Top accent line */}
      <div style={{ height: 3, background: `linear-gradient(90deg, transparent, ${P}, transparent)`, flexShrink: 0 }} />

      <div style={{ flex: 1, padding: "28px 36px", display: "flex", flexDirection: "column", gap: 0, minHeight: 0 }}>

        {/* Branding row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <IQLogo size={26} />
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.22em", color: DIM, textTransform: "uppercase", fontFamily: SANS }}>AthleteIQ</span>
          </div>
          {reportDate && <span style={{ fontSize: 9, color: "#444", letterSpacing: "0.08em", fontFamily: SANS }}>{reportDate}</span>}
        </div>

        {/* Identity */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
          {photoUrl && (
            <div style={{ width: 58, height: 58, borderRadius: "50%", overflow: "hidden", flexShrink: 0, border: `2px solid ${P20}`, background: "#1a1a1a" }}>
              <img src={photoUrl} crossOrigin="anonymous" alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 7, flexWrap: "wrap" }}>
              <span style={{ fontSize: 26, fontWeight: 800, color: W, lineHeight: 1.05 }}>{name}</span>
              {isVerified && <span style={{ fontSize: 15, color: P, fontWeight: 700 }}>✓</span>}
            </div>
            {subline && <div style={{ fontSize: 12, color: M, marginTop: 3 }}>{subline}</div>}
            {school && <div style={{ fontSize: 11, color: "#666", marginTop: 2 }}>{school}</div>}
          </div>
          {score != null && (
            <div style={{ flexShrink: 0, textAlign: "center", padding: "8px 13px", borderRadius: 10, background: P08, border: `1px solid ${P20}` }}>
              <div style={{ fontSize: 34, fontWeight: 900, color: P, lineHeight: 1, fontFamily: SANS }}>{score}</div>
              <div style={{ fontSize: 7, letterSpacing: "0.14em", color: P45, textTransform: "uppercase", marginTop: 3, fontFamily: SANS }}>AthleteIQ</div>
            </div>
          )}
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: BRD, marginBottom: 14 }} />

        {/* Metrics */}
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
          <div style={{ fontSize: 8, letterSpacing: "0.18em", color: DIM, textTransform: "uppercase", marginBottom: 11, fontFamily: SANS }}>Best Performances</div>
          {metrics.slice(0, 7).map((m) => <MetricRow key={m.label} {...m} fontSize={13} />)}
        </div>

        <ExportFooter isVerified={isVerified} small />
      </div>
    </div>
  );
}

// ── Story 540 × 960 → exported at pixelRatio 2 = 1080 × 1920 ─────────────────

export function StoryExportCard({ id, name, position, gradClass, school, score, isVerified, photoUrl, metrics, reportDate }: ExportCardProps & { id?: string }) {
  const subline = [position, gradClass ? `Class of ${gradClass}` : null].filter(Boolean).join(" · ");

  return (
    <div
      id={id}
      style={{
        width: 540, height: 960,
        background: `linear-gradient(160deg, ${BG2} 0%, ${BG} 50%, ${BG2} 100%)`,
        display: "flex", flexDirection: "column",
        fontFamily: SANS, overflow: "hidden", boxSizing: "border-box",
      }}
    >
      <div style={{ height: 3, background: `linear-gradient(90deg, transparent, ${P}, transparent)`, flexShrink: 0 }} />

      <div style={{ flex: 1, padding: "40px 52px", display: "flex", flexDirection: "column" }}>

        {/* Branding */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 44 }}>
          <IQLogo size={32} />
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.22em", color: DIM, textTransform: "uppercase", fontFamily: SANS }}>AthleteIQ</span>
          {reportDate && <span style={{ fontSize: 9, color: "#444", marginLeft: "auto", letterSpacing: "0.08em", fontFamily: SANS }}>{reportDate}</span>}
        </div>

        {/* Photo */}
        {photoUrl && (
          <div style={{ width: 80, height: 80, borderRadius: "50%", overflow: "hidden", border: `3px solid ${P30}`, background: "#1a1a1a", marginBottom: 18, flexShrink: 0 }}>
            <img src={photoUrl} crossOrigin="anonymous" alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        )}

        {/* Name — hero element */}
        <div style={{ marginBottom: 6 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 42, fontWeight: 900, color: W, lineHeight: 1.05, letterSpacing: "-0.5px" }}>{name}</span>
            {isVerified && <span style={{ fontSize: 24, color: P, fontWeight: 700, marginTop: 4 }}>✓</span>}
          </div>
        </div>
        {subline && <div style={{ fontSize: 15, color: M, marginBottom: 4, letterSpacing: "0.02em" }}>{subline}</div>}
        {school && <div style={{ fontSize: 14, color: W40, marginBottom: 28 }}>{school}</div>}

        {/* Score — secondary */}
        {score != null && (
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 9, letterSpacing: "0.2em", color: P45, textTransform: "uppercase", marginBottom: 4, fontFamily: SANS }}>AthleteIQ Rating</div>
            <span style={{ fontSize: 72, fontWeight: 900, color: P, lineHeight: 1 }}>{score}</span>
          </div>
        )}

        {/* Divider */}
        <div style={{ height: 1, background: BRD, marginBottom: 24 }} />

        {/* Metrics */}
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
          <div style={{ fontSize: 9, letterSpacing: "0.18em", color: DIM, textTransform: "uppercase", marginBottom: 16, fontFamily: SANS }}>Best Performances</div>
          {metrics.slice(0, 8).map((m) => <MetricRow key={m.label} {...m} fontSize={15} />)}
        </div>

        <ExportFooter isVerified={isVerified} small={false} />
      </div>
    </div>
  );
}
