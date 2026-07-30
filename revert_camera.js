// ---- Skellzs board geometry (classic chalk layout, oversized) ----
// Screen mapping: -z is "up" (top of the board), +z is "down".

export const BOARD_HALF = 36.0; // enormous 48 x 48 square — boxes sit far apart
export const BOX = 4.8; // the 12 numbered boxes
export const CAP_R = 0.6; // milk top radius
export const OUT_LIMIT = BOARD_HALF + 0.4; // outside the chalk square
export const CENTER_HALF = 9.2; // outer square of the skull

// ---- shooting lines -------------------------------------------------------
// Both are set a long way back. START comes straight in from the west, the
// KILLA line sits much further out on a diagonal so killas attack from a
// completely different angle.
export const START_ANGLE = Math.PI; // due west
export const START_DIST = BOARD_HALF + 20; // 44
export const KILLA_ANGLE = Math.PI * 1.25; // north-west diagonal
export const KILLA_DIST = BOARD_HALF + 46; // 70
export const LANE_LEN = 7.2;

export const START_LINE = {
  x: Math.cos(START_ANGLE) * START_DIST,
  z: Math.sin(START_ANGLE) * START_DIST,
  angle: START_ANGLE,
  len: LANE_LEN,
};
export const KILLA_LINE = {
  x: Math.cos(KILLA_ANGLE) * KILLA_DIST,
  z: Math.sin(KILLA_ANGLE) * KILLA_DIST,
  angle: KILLA_ANGLE,
  len: LANE_LEN,
};

// ---- the lot --------------------------------------------------------------
// A big open asphalt apron ringed by a raised kerb. Missing the board is fine
// — your top just keeps rolling across the lot until the edge stops it.
export const ASPHALT = { xMin: -150.0, xMax: 90.0, zMin: -144.0, zMax: 90.0 };
export const ASPHALT_W = ASPHALT.xMax - ASPHALT.xMin;
export const ASPHALT_H = ASPHALT.zMax - ASPHALT.zMin;
export const ASPHALT_CX = (ASPHALT.xMin + ASPHALT.xMax) / 2;
export const ASPHALT_CZ = (ASPHALT.zMin + ASPHALT.zMax) / 2;

/** The raised kerb that rings the lot. */
export const EDGE_H = 1.6; // how tall the rail stands
export const EDGE_T = 3.0; // how thick the kerb is

/** Inner face of the kerb — tops rebound off this. */
export const RAIL = {
  xMin: ASPHALT.xMin + CAP_R,
  xMax: ASPHALT.xMax - CAP_R,
  zMin: ASPHALT.zMin + CAP_R,
  zMax: ASPHALT.zMax - CAP_R,
};

/** Is this point hard up against the kerb? */
export function atEdge(x: number, z: number): boolean {
  return x <= RAIL.xMin + 0.05 || x >= RAIL.xMax - 0.05 || z <= RAIL.zMin + 0.05 || z >= RAIL.zMax - 0.05;
}

/** Distance from a point to the nearest kerb face. */
export function edgeDistance(x: number, z: number): number {
  return Math.min(x - RAIL.xMin, RAIL.xMax - x, z - RAIL.zMin, RAIL.zMax - z);
}

export const VIEW_SPAN = ASPHALT_W + 14; // wide camera fit

export type Box = { n: number; x: number; z: number };

const E = BOARD_HALF - BOX / 2; // corner / edge lane centre
const P = BOX / 2; // paired boxes share a chalk line (12·10, 5·7, 8·6, 9·11)

export const BOXES: Box[] = [
  { n: 1, x: E, z: -E }, // top-right corner
  { n: 2, x: -E, z: E }, // bottom-left corner
  { n: 3, x: -E, z: -E }, // top-left corner
  { n: 4, x: E, z: E }, // bottom-right corner
  { n: 5, x: -E, z: -P }, // left pair, upper
  { n: 6, x: E, z: P }, // right pair, lower
  { n: 7, x: -E, z: P }, // left pair, lower
  { n: 8, x: E, z: -P }, // right pair, upper
  { n: 9, x: -P, z: E }, // bottom pair, left
  { n: 10, x: P, z: -E }, // top pair, right
  { n: 11, x: P, z: E }, // bottom pair, right
  { n: 12, x: -P, z: -E }, // top pair, left
  { n: 13, x: 0, z: 0 }, // the skull box
];

/** The four skull panels around 13, worth 2 / 4 / 6 / 8 penalty boxes. */
export const PANELS = [
  { v: 2, side: "top" as const },
  { v: 4, side: "right" as const },
  { v: 6, side: "bottom" as const },
  { v: 8, side: "left" as const },
];

export function boxByNumber(n: number): Box | undefined {
  return BOXES.find((b) => b.n === n);
}

export function insideBox(n: number, x: number, z: number): boolean {
  const b = boxByNumber(n);
  if (!b) return false;
  // Strict street rules: the cap must be fully inside the box.
  // It cannot touch the inner edge of the chalk line.
  // The box line is drawn with a width of ~0.11 units, so the inner edge is at BOX/2 - 0.06.
  // We subtract the cap radius so the outer edge of the cap doesn't cross that inner line.
  const h = (BOX / 2) - 0.06 - CAP_R; 
  return Math.abs(x - b.x) < h && Math.abs(z - b.z) < h;
}

export function inCenterSquare(x: number, z: number): boolean {
  return Math.abs(x) < CENTER_HALF && Math.abs(z) < CENTER_HALF;
}

/** Penalty area: inside the skull but not cleanly in box 13. */
export function inSkullZone(x: number, z: number): boolean {
  return inCenterSquare(x, z) && !insideBox(13, x, z);
}

/** Which numbered middle panel a point sits in: 2 top, 4 right, 6 bottom, 8 left. 0 = none. */
export function panelValueAt(x: number, z: number): number {
  if (!inSkullZone(x, z)) return 0;
  if (-z >= Math.abs(x)) return 2;
  if (x >= Math.abs(z)) return 4;
  if (z >= Math.abs(x)) return 6;
  return 8;
}

/** Centre point of a panel, for drawing its number. */
export function panelCenter(v: number): [number, number] {
  const r = (BOX / 2 + CENTER_HALF) / 2;
  if (v === 2) return [0, -r];
  if (v === 4) return [r, 0];
  if (v === 6) return [0, r];
  return [-r, 0];
}

/**
 * THE ROUTE
 * START → middle (13) → 1…13 → 13 back down to 1 → middle (13) → KILLA.
 */
export const ROUTE: number[] = [
  13,
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
  12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1,
  13,
];

export const ROUTE_LEN = ROUTE.length; // reaching this index = KILLA
export const ARMED_STEP = 2; // after making box 1 you may hit other tops

export function legOf(step: number): "in" | "up" | "back" | "kill" {
  if (step <= 0) return "in";
  if (step <= 13) return "up";
  if (step <= 25) return "back";
  return "kill";
}

function lanePosition(line: { x: number; z: number; angle: number; len: number }, slot: number) {
  const s = slot % 6;
  const px = -Math.sin(line.angle);
  const pz = Math.cos(line.angle);
  const bx = Math.cos(line.angle);
  const bz = Math.sin(line.angle);
  const t = -line.len / 2 + 0.6 + (s * (line.len - 1.2)) / 5;
  const back = s % 2 === 0 ? 0.55 : -0.55;
  return { x: line.x + px * t + bx * back, z: line.z + pz * t + bz * back };
}

export function startPositionFor(slot: number) {
  return lanePosition(START_LINE, slot);
}

export function killaPositionFor(slot: number) {
  return lanePosition(KILLA_LINE, slot);
}

// ---- NYC Story Levels -----------------------------------------------------
export const LEVELS = [
  { id: 0, name: "Queens Yard", friction: 2.2, c1: "#6ff2ff", c2: "#ff5c8a", bg: "#8e9bb5" }, // standard
  { id: 1, name: "Brooklyn Roof", friction: 2.8, c1: "#4ade80", c2: "#a855f7", bg: "#5c5c5c" }, // high friction (tar)
  { id: 2, name: "Bronx Streets", friction: 1.6, c1: "#facc15", c2: "#ef4444", bg: "#3a3a40" }, // slick
  { id: 3, name: "Staten Ferry", friction: 2.2, c1: "#fb923c", c2: "#3b82f6", bg: "#7e888a" }, // standard
  { id: 4, name: "Manhattan Neon", friction: 1.2, c1: "#ffffff", c2: "#d946ef", bg: "#1f2937" }, // very slick (ice)
];
