export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function mean(xs: readonly number[], fallback = 0): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : fallback;
}

/** Linear interpolation over numeric-keyed keyframes ({"1985": 0.7, ...}); flat beyond the ends. */
export function keyframes(frames: Record<string, number>, x: number): number {
  const pts = Object.entries(frames).map(([k, v]) => [Number(k), v] as const).sort((a, b) => a[0] - b[0]);
  if (!pts.length) return 1;
  if (x <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    if (x <= x1) {
      const [x0, y0] = pts[i - 1]!;
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return pts.at(-1)![1];
}

/** Fill {placeholders} in a template. Unknown keys are left as-is. */
export function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\b([Aa]) (?=\{genre\})/g, (m, a: string) => (/^[aeiou]/i.test(vars.genre ?? '') ? `${a}n ` : m)).replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}
