/**
 * One source of truth for table geometry. Both the Three.js visual pass and the
 * cannon-es colliders read these numbers, so rails and physics never disagree.
 *
 * Coordinates: +X right, +Z toward the player (down-table), Y up. The playfield
 * surface is Y = 0. "Gravity" is tilted (strong -Y, gentle +Z) so the ball rolls
 * downhill toward the flippers while the table itself stays level for the 45°
 * diorama camera.
 */

export const TABLE = {
  halfWidth: 5.6,
  topZ: -11,
  bottomZ: 10.9,
  surfaceY: 0,
  ballRadius: 0.42,
  railHeight: 0.62,
  railThickness: 0.16,
} as const;

export const FLIPPERS = {
  pivotX: 2.45,
  pivotZ: 8.15,
  length: 2.2,
  /** Angles in degrees; theta grows toward the drain, shrinks toward the top. */
  restAngle: 30,
  upAngle: -34,
  /** Up-stroke speed in rad/s: 64° of travel in ~22 ms, like a real coil. */
  omega: 50,
  /** Spring-back speed in rad/s after release: same 64° in ~36 ms. */
  returnOmega: 34,
  /** Collider bat: 0.3 wide, and tall enough that the ball meets its side face
   *  (ball centre sits at y = 0.42) instead of riding over the top and popping
   *  into the air. */
  width: 0.3,
  height: 0.5,
} as const;

export const LANE = {
  innerX: 4.35,
  topZ: -6.05,
  bottomZ: 10.35,
  plungerZ: 10.05,
  launchImpulse: 30,
} as const;

export const ORBIT = {
  cx: 0,
  cz: -8,
  innerR: 1.5,
  /**
   * The ring channel has to be wider than the ball's diameter (0.84) plus some
   * play: at 2.42 the passage was 0.82 wide, so a ball that slowed inside the
   * ring was pinched between the tower plinth and the rail and could never be
   * kicked free. 2.6 leaves ~0.14 of play on either side of a 0.42 ball.
   */
  outerR: 2.6,
  gapHalfAngle: 0.5,
} as const;

export const BUMPERS: ReadonlyArray<{ id: number; x: number; z: number; r: number }> = [
  { id: 0, x: -2.45, z: 1.15, r: 0.58 },
  { id: 1, x: -0.15, z: 0.65, r: 0.5 },
  { id: 2, x: -1.35, z: 2.95, r: 0.5 },
];

export const FERRY = { x: -1.28, z: 1.72, rotation: -0.22 } as const;

export const TARGETS: ReadonlyArray<{ id: number; x: number; z: number; ry: number }> = [
  { id: 0, x: -3.75, z: -4.35, ry: 0.12 },
  { id: 1, x: -1.88, z: -4.6, ry: 0.04 },
  { id: 2, x: 0, z: -4.7, ry: 0 },
  { id: 3, x: 1.88, z: -4.6, ry: -0.04 },
  { id: 4, x: 3.75, z: -4.35, ry: -0.12 },
];

export const BUS = { x: -3.72, z: -1.25, length: 3.3, width: 1.48, height: 1.62 } as const;

export const ALLEY = {
  innerX: -4.58,
  topZ: -3.95,
  bottomZ: 0.55,
  gateZ: -3.95,
} as const;

export const SLINGS = [
  { x: -3.5, z: 5.75, side: -1 },
  { x: 3.5, z: 5.75, side: 1 },
] as const;

export type WallSegment = {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height?: number;
  thickness?: number;
  /** Visual rail style */
  kind?: "rail" | "steel" | "concrete";
};

/** Static walls shared by the renderer and physics. */
export const WALLS: WallSegment[] = [
  // outer frame
  { x1: -5.6, z1: -11, x2: 5.6, z2: -11 },
  { x1: -5.6, z1: -11, x2: -5.6, z2: 5.9 },
  { x1: 5.6, z1: -11, x2: 5.6, z2: 10.4 },
  // shooter lane inner wall
  { x1: 4.35, z1: -6.05, x2: 4.35, z2: 10.35, kind: "steel" },
  // short corner deflector at the lane mouth (the exit kicker does the rest)
  { x1: 5.6, z1: -6.05, x2: 5.05, z2: -6.35, kind: "steel" },
  // side guides onto the flipper bases. Both sides need one: without the right
  // guide a ball dropping down the right wall (x between 2.72 and the shooter
  // lane at 4.35) fell into the sealed apron below z = 7.45 and never drained,
  // so the ball-search looped forever.
  { x1: -5.6, z1: 5.9, x2: -2.72, z2: 7.45 },
  { x1: 4.35, z1: 5.9, x2: 2.72, z2: 7.45 },
  // sealed lower sides (no outlanes — forgiving, phone-friendly)
  { x1: -2.72, z1: 7.45, x2: -2.72, z2: 10.9 },
  { x1: 2.72, z1: 7.45, x2: 2.72, z2: 10.9 },
  { x1: -6.2, z1: 10.9, x2: 6.2, z2: 10.9 },
  // bus alley: inner wall beside the bus, gate is a separate moving body
  { x1: -4.58, z1: -3.95, x2: -4.58, z2: 0.55, height: 0.75, kind: "concrete" },
];

export const ORBIT_WALL_SEGMENTS = 26;

export const SCENE = {
  baseHalfWidth: 8.2,
  baseTopZ: -15.4,
  baseBottomZ: 13.6,
  streetY: -0.62,
  cameraAzimuth: 0.19,
  cameraElevation: 0.88,
  glassY: 3.05,
} as const;
