// Geometry of the hero strip's temperature line: x in column units (centre of column i = i + 0.5),
// y in 0–100 (top = warmest) on its own padded min–max scale.
export interface TempPoint {
  x: number;
  y: number;
  v: number;
}

export interface TempGeometry {
  n: number;
  paths: string[];
  hi: TempPoint;
  lo: TempPoint;
  flat: boolean;
}

const PAD = 14;

function toPoints(temps: (number | null)[], min: number, span: number): (TempPoint | null)[] {
  return temps.map((v, i) =>
    v === null ? null : { x: i + 0.5, y: PAD + (1 - (v - min) / span) * (100 - 2 * PAD), v },
  );
}

/** Contiguous runs of points; a missing value breaks the line. */
function runs(pts: (TempPoint | null)[]): TempPoint[][] {
  const out: TempPoint[][] = [];
  let cur: TempPoint[] = [];
  for (const p of pts) {
    if (p) cur.push(p);
    else {
      out.push(cur);
      cur = [];
    }
  }
  out.push(cur);
  return out.filter((r) => r.length > 0);
}

const toPath = (r: TempPoint[]) =>
  r.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(1)}`).join('');

export function buildTempGeometry(temps: (number | null)[]): TempGeometry | null {
  const known = temps.filter((v): v is number => v !== null && Number.isFinite(v));
  if (known.length === 0) return null;
  const min = Math.min(...known);
  const max = Math.max(...known);
  const pts = toPoints(
    temps.map((v) => (v !== null && Number.isFinite(v) ? v : null)),
    min,
    Math.max(max - min, 2),
  );
  const flat = pts.filter((p): p is TempPoint => p !== null);
  return {
    n: temps.length,
    paths: runs(pts).map(toPath),
    hi: flat.reduce((a, p) => (p.v > a.v ? p : a)),
    lo: flat.reduce((a, p) => (p.v < a.v ? p : a)),
    flat: max - min < 0.5,
  };
}
