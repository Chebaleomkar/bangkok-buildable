// Each rule that shapes the envelope, as a labelled 3D primitive for the map (brief 20, feature 1).
// Plain data only, so the worker can post it: arrays and numbers, no classes, Maps or Sets.
import { difference, FillRule, type Path64 } from 'clipper2-ts';
import { ruleCosts, type EngineInput, type EngineResult, type RuleCost } from '../analyze';
import { b51Triangles } from '../envelope/distances';
import { parsePlot, type Plot, type PlotEdge } from '../plot';
import { RULES } from '../rules';
import type { LonLat, MultiPolygonCoords, RuleId, Vec2 } from '../types';

export type LonLatZ = readonly [lon: number, lat: number, z: number];

interface Common {
  ruleId: RuleId;
  /** Plain English, no rule codes or symbols. */
  label: string;
  /** True when the rule costs the envelope something. */
  binding: boolean;
}

export type RulePrimitive =
  | (Common & {
      /** On the ground: the part of the ground floor's outline that this rule sets. */
      kind: 'ground-line';
      path: LonLat[];
      /** Other rules that ask the same distance here, so the same line is theirs too. */
      alsoRuleIds: RuleId[];
      distanceM: number;
      /** The plot edge it is measured from; null when it runs round several. */
      edgeIndex: number | null;
    })
  | (Common & {
      /** The road height plane over one road side: from the far side of the road at z = 0, up to the envelope's top. */
      kind: 'plane';
      edgeIndex: number;
      corners: LonLatZ[];
    })
  | (Common & {
      /** The plot outline at the height that stops the envelope. */
      kind: 'ceiling';
      z: number;
      ring: LonLat[];
    })
  | (Common & {
      /** The plot outside the ground floor: where the open space is kept. */
      kind: 'ground-area';
      polygons: MultiPolygonCoords;
    });

/** A ground-floor outline this close to a rule's distance is set by that rule. */
const ON_LINE_M = 0.05;
const SCALE = 1e4;

const metres = (d: number) => `${Number(d.toFixed(2))} m`;

const LINE_LABEL: Partial<Record<RuleId, (d: number) => string>> = {
  'M33-4': (d) => `${metres(d)} clearance`,
  B50: (d) => `Road setback ${metres(d)}`,
  'M55-50': (d) => `${metres(d)} from neighbouring land`,
  B54: (d) => `${metres(d)} from neighbouring land`,
  B55: (d) => `${metres(d)} from the plot edge`,
};

function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/**
 * The labelled primitives for an analysis. `input` is what was analysed; `costs` is ruleCosts(input),
 * passed in when the caller has it, as it takes one envelope per rule.
 */
export function ruleGeometry(analysis: EngineResult, input: EngineInput, costs: readonly RuleCost[] = ruleCosts(input)): RulePrimitive[] {
  if (analysis.status !== 'ok' || analysis.slabs.length === 0) return [];
  const parsed = parsePlot(input.plot, input.roads ?? []);
  if (!parsed.ok) return [];
  const plot = parsed.plot;
  const enabled = new Set(analysis.appliedRules.filter((r) => r.enabled).map((r) => r.rule.id));
  const cost = new Map(costs.map((c) => [c.ruleId, c.floorAreaDeltaM2] as const));
  const binds = (id: RuleId) => (cost.get(id) ?? 0) > 1e-6;
  const ring = plot.ring.map((p) => plot.frame.toLonLat(p));

  return [
    ...groundLines(analysis, plot, binds),
    ...(enabled.has('B49') ? planes(analysis.envelopeHeightM, plot, binds('B49')) : []),
    ...ceilings(analysis, ring),
    ...openSpace(analysis, plot),
  ];
}

type Ok = Extract<EngineResult, { status: 'ok' }>;

/** The ground floor's outline, split into runs by the rule and distance that set each part. */
function groundLines(analysis: Ok, plot: Plot, binds: (id: RuleId) => boolean): RulePrimitive[] {
  const ground = analysis.slabs[0]!;
  const edges = new Map(plot.edges.map((e) => [e.index, e] as const));
  const triangles = analysis.appliedRules.some((r) => r.rule.id === 'B51' && r.enabled) ? b51Triangles(plot) : [];
  type Owner = { ruleIds: RuleId[]; distanceM: number; edgeIndex: number };

  const ownerOf = (p: Vec2, q: Vec2): Owner | null => {
    const mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    for (const t of triangles) if (distanceToSegment(mid, t[1]!, t[2]!) < ON_LINE_M) return { ruleIds: ['B51'], distanceM: 0, edgeIndex: -1 };
    let best: { demand: (typeof ground.setbacks)[number]; off: number } | null = null;
    for (const demand of ground.setbacks) {
      const edge = edges.get(demand.edgeIndex);
      if (!edge || demand.distanceM <= 0) continue;
      const off = Math.abs(distanceToSegment(mid, edge.a, edge.b) - demand.distanceM);
      if (off < ON_LINE_M && (!best || off < best.off)) best = { demand, off };
    }
    // The road plane is drawn as a plane, not as a line.
    const ruleIds = best?.demand.ruleIds.filter((id) => LINE_LABEL[id]) ?? [];
    return best && ruleIds.length > 0 ? { ruleIds, distanceM: best.demand.distanceM, edgeIndex: best.demand.edgeIndex } : null;
  };

  const out: RulePrimitive[] = [];
  for (const polygon of ground.polygons) {
    for (const closed of polygon) {
      const pts = closed.slice(0, -1).map((p) => plot.frame.toLocal(p));
      const owners = pts.map((p, i) => ownerOf(p, pts[(i + 1) % pts.length]!));
      const key = (i: number) => { const o = owners[i]; return o ? `${o.ruleIds.join(',')}@${o.distanceM.toFixed(3)}` : ''; };
      // Start where the owner changes, so a run is never split at the ring's first corner.
      const start = pts.findIndex((_, i) => key(i) !== key((i - 1 + pts.length) % pts.length));
      const from = start < 0 ? 0 : start;
      let run: { owner: Owner; path: Vec2[]; edgeIndices: number[] } | null = null;
      const flush = () => {
        if (!run) return;
        const { owner, path, edgeIndices } = run;
        const [ruleId, ...alsoRuleIds] = owner.ruleIds as [RuleId, ...RuleId[]];
        const one = edgeIndices.every((e) => e === edgeIndices[0]) && edgeIndices[0]! >= 0 ? edgeIndices[0]! : null;
        out.push({
          kind: 'ground-line',
          ruleId,
          alsoRuleIds,
          label: ruleId === 'B51' ? 'Corner cut at the road junction' : LINE_LABEL[ruleId]!(owner.distanceM),
          binding: owner.ruleIds.some(binds),
          path: path.map((p) => plot.frame.toLonLat(p)),
          distanceM: owner.distanceM,
          edgeIndex: one,
        });
        run = null;
      };
      for (let k = 0; k < pts.length; k++) {
        const i = (from + k) % pts.length;
        const owner = owners[i];
        if (run && key(i) !== key((i - 1 + pts.length) % pts.length)) flush();
        if (!owner) continue;
        if (!run) run = { owner, path: [pts[i]!], edgeIndices: [] };
        run.path.push(pts[(i + 1) % pts.length]!);
        run.edgeIndices.push(owner.edgeIndex);
      }
      flush();
    }
  }
  return out;
}

/** One B49 plane per road side, as wide as the side, rising at the bylaw slope from the far side of the road. */
function planes(topM: number, plot: Plot, binding: boolean): RulePrimitive[] {
  const slope = RULES.B49.params.heightPerDistance!;
  return plot.edges
    .filter((e): e is PlotEdge & { rowWidthM: number } => e.kind === 'road' && e.rowWidthM !== null)
    .map((e) => {
      const u: Vec2 = [(e.b[0] - e.a[0]) / e.lengthM, (e.b[1] - e.a[1]) / e.lengthM];
      // Counter-clockwise ring: the inside is on the left.
      const inward: Vec2 = [-u[1], u[0]];
      const at = (p: Vec2, offset: number, z: number): LonLatZ => {
        const [lon, lat] = plot.frame.toLonLat([p[0] + inward[0] * offset, p[1] + inward[1] * offset]);
        return [lon, lat, z];
      };
      const top = topM / slope - e.rowWidthM;
      return {
        kind: 'plane',
        ruleId: 'B49',
        label: 'Height limit from the road',
        binding,
        edgeIndex: e.index,
        corners: [at(e.a, -e.rowWidthM, 0), at(e.b, -e.rowWidthM, 0), at(e.b, top, topM), at(e.a, top, topM)],
      };
    });
}

/** The height that stopped the envelope, and the storey where the floor area limit is reached. */
function ceilings(analysis: Ok, ring: LonLat[]): RulePrimitive[] {
  const out: RulePrimitive[] = [];
  const under23 = RULES['M33-1'].params.highRiseFromM!;
  if (analysis.regime?.kind === 'low-rise-only') {
    out.push({ kind: 'ceiling', ruleId: 'M33-2', label: `Height limit from road access: under ${under23} m`, binding: true, z: under23, ring });
  } else if (analysis.stoppedBy === 'high-rise-threshold') {
    out.push({ kind: 'ceiling', ruleId: 'M33-1', label: `Height limit: under ${under23} m`, binding: true, z: under23, ring });
  } else if (analysis.stoppedBy === 'height-band') {
    const band = (['M55-50', 'B54', 'B55'] as const).find((id) => analysis.slabs[0]!.setbacks.some((s) => s.ruleIds.includes(id)));
    if (band) out.push({ kind: 'ceiling', ruleId: band, label: 'Height where the distance from the plot edge grows', binding: true, z: analysis.envelopeHeightM, ring });
  }
  const { storeyReachingCap, gfaBindingRuleIds, maxGfaM2, envelopeAreaM2 } = analysis.budgets;
  const capRule = gfaBindingRuleIds[0];
  if (storeyReachingCap !== null && capRule) {
    const z = analysis.slabs[storeyReachingCap - 1]!.topZ;
    out.push({ kind: 'ceiling', ruleId: capRule, label: 'Floor area limit', binding: maxGfaM2 < envelopeAreaM2, z, ring });
  }
  return out;
}

/** The plot outside the ground floor, labelled with the open space the rules ask for. */
function openSpace(analysis: Ok, plot: Plot): RulePrimitive[] {
  const { bindingRuleIds, requiredM2, providedAtFullCoverageM2 } = analysis.budgets.openSpace;
  const ruleId = bindingRuleIds[0];
  if (!ruleId || requiredM2 <= 0) return [];
  const toPath = (pts: readonly Vec2[]): Path64 => pts.map(([x, y]) => ({ x: Math.round(x * SCALE), y: Math.round(y * SCALE) }));
  const ground = analysis.slabs[0]!.polygons.flatMap((polygon) => polygon.map((r) => toPath(r.slice(0, -1).map((p) => plot.frame.toLocal(p)))));
  const free = difference([toPath(plot.ring)], ground, FillRule.EvenOdd);
  const closed = (path: Path64): LonLat[] => {
    const pts = path.map((p) => plot.frame.toLonLat([p.x / SCALE, p.y / SCALE]));
    return [...pts, pts[0]!];
  };
  return [{
    kind: 'ground-area',
    ruleId,
    label: `Open space: at least ${Math.round(requiredM2).toLocaleString('en-US')} m² kept free`,
    binding: requiredM2 > providedAtFullCoverageM2,
    polygons: free.map((p) => [closed(p)]),
  }];
}
