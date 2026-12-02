import { tintOf, type DepartmentTint } from "./department-tint";
import {
  departmentAbove,
  departmentNodeId,
  kindOfRole,
  personNodeId,
  ROW,
  startingPosition,
  type ChartNodeKind,
  type ChartPosition,
} from "./org-chart";

/* ------------------------------------------------------------------ */
/*  Where each card sits: the Admin Tools canvas's own placement       */
/*                                                                     */
/*  The one placement rule for the chart. The Admin Tools canvas and   */
/*  the Teams tree both call it, so a card sits in the same spot in    */
/*  both. A card that was never moved starts in its row, at its turn   */
/*  in that row: people by name first, departments after.             */
/*                                                                     */
/*  Every rank above Member always has a card. A Member gets one once  */
/*  Internal Management puts them on the canvas: dropped there from    */
/*  the Members list (a saved position) or wired to anything. Until    */
/*  then they wait in the list.                                        */
/*                                                                     */
/*  Card widths are the canvas's too, so the same positions never      */
/*  overlap.                                                           */
/* ------------------------------------------------------------------ */

/** Matches `w-[200px]` on the canvas's person card. */
export const PERSON_CARD_WIDTH = 200;
/** Matches `w-[240px]` on the canvas's department card. */
export const DEPARTMENT_CARD_WIDTH = 240;

interface Person {
  id: string;
  name: string;
  role: unknown;
}

interface Department {
  id: string;
  name: string;
  tint?: unknown;
}

export type LaidOutCard<P, D> =
  | {
      id: string;
      kind: Exclude<ChartNodeKind, "DEPARTMENT">;
      position: ChartPosition;
      width: number;
      person: P;
      /** Who they report to, ready to show. Null for Owners, who report to nobody. */
      reportsTo: string | null;
      /** The colour of the department they're in, through the wires, so a team shares one shade. */
      tint: DepartmentTint | null;
    }
  | {
      id: string;
      kind: "DEPARTMENT";
      position: ChartPosition;
      width: number;
      department: D;
      /** The person wired directly above the department, or null. */
      head: P | null;
    };

interface ChartInput<P, D> {
  people: readonly P[];
  departments: readonly D[];
  positions: Readonly<Record<string, ChartPosition>>;
  parents: Readonly<Record<string, string>>;
}

/** Whether a node has been put on the canvas: dropped there, or wired either way. */
export function isOnCanvas(id: string, chart: Pick<ChartInput<unknown, unknown>, "positions" | "parents">): boolean {
  return id in chart.positions || id in chart.parents || Object.values(chart.parents).includes(id);
}

export function layOutChart<P extends Person, D extends Department>(chart: ChartInput<P, D>): LaidOutCard<P, D>[] {
  const byRow = new Map<number, number>();
  const placed = (id: string, row: number) => {
    const index = byRow.get(row) ?? 0;
    byRow.set(row, index + 1);
    return chart.positions[id] ?? startingPosition(row, index);
  };

  const byNode = new Map(chart.people.map((p) => [personNodeId(p.id) as string, p]));
  const departmentByNode = new Map(chart.departments.map((d) => [departmentNodeId(d.id) as string, d]));
  const childrenOf = new Map<string, string[]>();
  for (const [child, parent] of Object.entries(chart.parents)) {
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), child]);
  }

  /**
   * The department colour a person carries: the department they're in, or
   * for someone above departments (an Owner, a head) the nearest one under
   * them, wired straight to them first, by name when several are as near.
   */
  const shadeOf = (id: string): DepartmentTint | null => {
    const inside = departmentByNode.get(departmentNodeId(departmentAbove(id, chart.parents) ?? ""));
    if (inside) return tintOf(inside);

    const seen = new Set<string>([id]);
    let level = childrenOf.get(id) ?? [];
    while (level.length > 0) {
      const departments = level
        .map((node) => departmentByNode.get(node))
        .filter((d): d is D => d !== undefined)
        .sort((a, b) => a.name.localeCompare(b.name));
      if (departments.length > 0) return tintOf(departments[0]);
      const next: string[] = [];
      for (const node of level) {
        if (seen.has(node)) continue;
        seen.add(node);
        next.push(...(childrenOf.get(node) ?? []));
      }
      level = next;
    }
    return null;
  };

  const cards: LaidOutCard<P, D>[] = [];
  for (const person of [...chart.people].sort((a, b) => a.name.localeCompare(b.name))) {
    const kind = kindOfRole(person.role);
    if (kind === "DEPARTMENT") continue;
    const id = personNodeId(person.id);
    if (kind === "MEMBER" && !isOnCanvas(id, chart)) continue;
    cards.push({
      id,
      kind,
      position: placed(id, ROW[kind]),
      width: PERSON_CARD_WIDTH,
      person,
      reportsTo: kind === "OWNER" ? null : reportsToText(id, chart.parents, byNode, departmentByNode),
      tint: shadeOf(id),
    });
  }

  for (const department of chart.departments) {
    const id = departmentNodeId(department.id);
    cards.push({
      id,
      kind: "DEPARTMENT",
      position: placed(id, ROW.DEPARTMENT),
      width: DEPARTMENT_CARD_WIDTH,
      department,
      head: byNode.get(chart.parents[id] ?? "") ?? null,
    });
  }
  return cards;
}

/**
 * Each person's department shade, the same one the chart gives them:
 * their card's tint where they're on it, otherwise the department
 * they're filed in. People in no department are left out.
 */
export function tintsByPerson<P extends Person & { departmentId?: string | null }, D extends Department>(
  chart: ChartInput<P, D>
): Map<string, DepartmentTint> {
  const tints = new Map<string, DepartmentTint>();
  for (const card of layOutChart(chart)) {
    if (card.kind !== "DEPARTMENT" && card.tint) tints.set(card.person.id, card.tint);
  }
  const departments = new Map(chart.departments.map((d) => [d.id, d]));
  for (const person of chart.people) {
    const filed = person.departmentId ? departments.get(person.departmentId) : undefined;
    if (!tints.has(person.id) && filed) tints.set(person.id, tintOf(filed));
  }
  return tints;
}

/**
 * Who `id` reports to, in words. Under a department they report to its
 * head, the person wired directly above it.
 */
function reportsToText(
  id: string,
  parents: Readonly<Record<string, string>>,
  people: ReadonlyMap<string, { name: string }>,
  departments: ReadonlyMap<string, { name: string }>
): string {
  const boss = parents[id];
  const person = boss ? people.get(boss) : undefined;
  if (person) return `Reports to ${person.name}`;
  const department = boss ? departments.get(boss) : undefined;
  if (department) {
    const head = people.get(parents[boss!] ?? "");
    return head ? `Reports to ${head.name} · ${department.name}` : `In ${department.name} · no head yet`;
  }
  return "Not connected yet";
}

/** Wires between cards on the canvas. */
export function cardWires(
  parents: Readonly<Record<string, string>>,
  cardIds: ReadonlySet<string>
): { from: string; to: string }[] {
  return Object.entries(parents)
    .filter(([child, parent]) => cardIds.has(child) && cardIds.has(parent))
    .map(([to, from]) => ({ from, to }));
}

/* ------------------------------------------------------------------ */
/*  A tidy tree, for a chart nobody has arranged                       */
/* ------------------------------------------------------------------ */

const TREE_GAP_X = 28;
const TREE_GAP_Y = 56;

/**
 * Positions for a chart drawn as a tree: every card centred over the
 * cards wired beneath it, siblings side by side, rows stacked by depth
 * so no wire crosses another.
 *
 * Only for a chart with no saved positions. The row-by-rank start the
 * canvas uses is a fine place to begin dragging from, but read as a
 * finished chart it puts managers below their own departments and
 * crosses every wire. Once Internal Management has arranged the canvas,
 * their arrangement is the chart and this is never used.
 *
 * Rows are as tall as their tallest card, so heights are passed in —
 * the Teams mirror measures its cards and lays out again once it knows.
 */
export function treePositions(
  cards: readonly { id: string; width: number; kind: string; name: string }[],
  parents: Readonly<Record<string, string>>,
  heightOf: (id: string) => number
): Record<string, ChartPosition> {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const order = (a: string, b: string) => {
    const ca = byId.get(a)!;
    const cb = byId.get(b)!;
    /* People before departments under the same boss, then by name. */
    const da = ca.kind === "DEPARTMENT" ? 1 : 0;
    const db = cb.kind === "DEPARTMENT" ? 1 : 0;
    return da - db || ca.name.localeCompare(cb.name);
  };

  const children = new Map<string, string[]>();
  for (const card of cards) {
    const parent = parents[card.id];
    if (parent && byId.has(parent) && parent !== card.id) {
      children.set(parent, [...(children.get(parent) ?? []), card.id]);
    }
  }
  for (const list of children.values()) list.sort(order);
  const roots = cards
    .filter((c) => !(parents[c.id] && byId.has(parents[c.id])))
    .map((c) => c.id)
    .sort(order);

  /* Depth and subtree width, guarded against a cycle in the wiring. */
  const depth = new Map<string, number>();
  const span = new Map<string, number>();
  const measure = (id: string, d: number, seen: Set<string>): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    depth.set(id, d);
    const kids = (children.get(id) ?? []).filter((k) => !seen.has(k));
    children.set(id, kids);
    const kidsWidth = kids.reduce(
      (sum, k, i) => sum + measure(k, d + 1, seen) + (i > 0 ? TREE_GAP_X : 0),
      0
    );
    const width = Math.max(byId.get(id)!.width, kidsWidth);
    span.set(id, width);
    return width;
  };
  const seen = new Set<string>();
  for (const root of roots) measure(root, 0, seen);
  /* Anything only reachable through a cycle becomes a root of its own. */
  for (const card of cards) if (!seen.has(card.id)) { roots.push(card.id); measure(card.id, 0, seen); }

  const rowTop: number[] = [];
  const maxDepth = Math.max(0, ...depth.values());
  for (let d = 0, top = 0; d <= maxDepth; d++) {
    rowTop[d] = top;
    const tallest = Math.max(
      0,
      ...cards.filter((c) => depth.get(c.id) === d).map((c) => heightOf(c.id))
    );
    top += tallest + TREE_GAP_Y;
  }

  const positions: Record<string, ChartPosition> = {};
  const place = (id: string, left: number) => {
    const card = byId.get(id)!;
    const width = span.get(id)!;
    positions[id] = { x: left + (width - card.width) / 2, y: rowTop[depth.get(id)!] };
    const kids = children.get(id) ?? [];
    const kidsWidth = kids.reduce((sum, k, i) => sum + span.get(k)! + (i > 0 ? TREE_GAP_X : 0), 0);
    let x = left + (width - kidsWidth) / 2;
    for (const kid of kids) {
      place(kid, x);
      x += span.get(kid)! + TREE_GAP_X;
    }
  };
  let left = 0;
  for (const root of roots) {
    place(root, left);
    left += span.get(root)! + TREE_GAP_X * 2;
  }
  return positions;
}
