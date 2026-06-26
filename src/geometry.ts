/**
 * geometry.ts — spiral math, slice arcs and legend collision placement.
 * Faithful port of the geometry/legend code in the Roam `component.cljs`.
 */

export const PI = Math.PI;

export interface Center {
  cx: number;
  cy: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  radians?: number;
  text?: string;
  realRectRadians?: number;
}

// ----- spiral blueprint -----

// (concat (repeat 5 0) [135 140 145 150] (range 145 65 -5))
function buildBlueprint(): number[] {
  const arr = [0, 0, 0, 0, 0, 135, 140, 145, 150];
  for (let r = 145; r > 65; r -= 5) arr.push(r);
  return arr;
}
export const SNAIL_BLUEPRINT_OUTER_RADIUSES = buildBlueprint();

export interface Geom {
  scaler: number;
  innerRadius: number;
  startingDistance: number;
  triesThreshold: number;
  fontSize: number;
  rectWidthCoef: number;
  rectHeightCoef: number;
  bentLineGap: number;
  reserve: number;
}

export const DEFAULT_GEOM: Geom = {
  scaler: 1,
  innerRadius: 50,
  startingDistance: 30,
  triesThreshold: 25,
  fontSize: 14,
  rectWidthCoef: 1.55,
  rectHeightCoef: 1.15,
  bentLineGap: 3,
  reserve: 15,
};

export function outerRadiusAt(t: number, g: Geom): number {
  const idx = ((t % SNAIL_BLUEPRINT_OUTER_RADIUSES.length) + SNAIL_BLUEPRINT_OUTER_RADIUSES.length) %
    SNAIL_BLUEPRINT_OUTER_RADIUSES.length;
  return SNAIL_BLUEPRINT_OUTER_RADIUSES[idx] * g.scaler;
}

// ----- trig helpers -----

const cos = Math.cos;
const sin = Math.sin;
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
export function angleToRad(angle: number): number {
  return ((180 - angle) * PI) / 180;
}
export function posSweepAngle(startR: number, endR: number): number {
  return 2 * PI - (endR > startR ? endR - startR : endR - startR + 2 * PI);
}
export function posSweepAngleMid(startR: number, endR: number): number {
  return endR + posSweepAngle(startR, endR) / 2;
}
export function minToAngle(minutes: number): number {
  return (((minutes - 540) / 2) % 360 + 360) % 360;
}
export function between(x: number, a: number, b: number): boolean {
  return x >= a && x <= b;
}
export function atVertex(radians: number): boolean {
  return between(radians, 1.01, 2.05) || between(radians, -2.05, -1.01);
}

// ----- legend collision -----

export function collide(a: Rect, b: Rect): boolean {
  const ar = a.x + a.w;
  const ab = a.y + a.h;
  const br = b.x + b.w;
  const bb = b.y + b.h;
  return !(ar < b.x || a.x > br || ab < b.y || a.y > bb);
}
export function collides(rect: Rect, rects: Rect[]): boolean {
  return rects.some((r) => collide(rect, r));
}

/** Iteratively nudges a legend rectangle (by radius then angle) until it no
 *  longer overlaps already-placed legends, or `triesThreshold` is exceeded. */
export function iterateRectPlace(
  newRectIn: Rect,
  rects: Rect[],
  startRadians: number,
  startRadius: number,
  center: Center,
  g: Geom,
): Rect {
  const maxLegendRadius = startRadius * 1.7;
  const maxRadiansSpan = PI / 17;

  let radians = startRadians;
  let radius = startRadius;
  let angleOffset = 0;
  let radiusOffset = 0;
  let counter = 0;
  let radiusInc = 3;
  let trying: "radius" | "angle" = atVertex(radians) ? "radius" : "angle";

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const minRadians = radians - maxRadiansSpan / 2;
    const maxRadians = radians + maxRadiansSpan / 2;
    const x = center.cx + cos(radians) * radius;
    const y = center.cy + sin(radians) * radius;
    const onLeft = radians > PI / 2 || radians < -PI / 2;
    const atV = atVertex(radians);
    const horizontalShift = atV ? newRectIn.w / 2 : onLeft ? newRectIn.w : 0;
    const verticalShift = newRectIn.h / 2;
    const newRect: Rect = {
      ...newRectIn,
      x: x - horizontalShift,
      y: y - verticalShift,
      radians,
    };
    const colliding = collides(newRect, rects);

    if (counter > g.triesThreshold || !colliding) return newRect;

    if (trying === "radius") {
      if (radius < maxLegendRadius) {
        radius = startRadius + radiusOffset;
        radiusOffset = radiusOffset + radiusInc;
        counter += 1;
        // trying stays "radius"
      } else {
        radius = startRadius;
        radiusInc = 0;
        counter = 0;
        trying = "angle";
      }
    } else {
      if (radians > minRadians && radians < maxRadians) {
        radians = startRadians + angleOffset;
        angleOffset = angleOffset === 0 || angleOffset > 0
          ? -(0.03 + angleOffset)
          : 0.03 + -angleOffset;
        counter += 1;
        // trying stays "angle"
      } else {
        radians = startRadians;
        radius = startRadius;
        counter = 0;
        radiusInc = 3;
        trying = "radius";
      }
    }
  }
}

export function realRectRadians(rect: Rect, center: Center): number {
  const rcx = rect.x + rect.w / 2;
  const rcy = rect.y + rect.h / 2;
  return Math.atan2(rcy - center.cy, rcx - center.cx);
}

export function getLegendRect(
  rects: Rect[] | null,
  text: string,
  sliceRadians: number,
  outerRadius: number,
  center: Center,
  legendLenLimit: number,
  g: Geom,
): Rect {
  const w = (g.fontSize / g.rectWidthCoef) * Math.min(text.length, legendLenLimit);
  const h = g.fontSize * g.rectHeightCoef;
  let rect: Rect;
  if (rects) {
    rect = iterateRectPlace(
      { w, h, x: 0, y: 0 },
      rects,
      -sliceRadians,
      outerRadius + g.startingDistance,
      center,
      g,
    );
    rect.text = text;
  } else {
    rect = { x: 0, y: 0, w: 0, h: 0 };
  }
  rect.realRectRadians = realRectRadians(rect, center);
  return rect;
}

// ----- arc path -----

export function calcCoordinates(angle: number, radius: number, center: Center): [number, number] {
  const radians = angleToRad(angle);
  return [center.cx + cos(radians) * radius, center.cy - sin(radians) * radius];
}

export function createArcPath(
  startAngle: number,
  endAngle: number,
  innerRadius: number,
  outerRadius: number,
  center: Center,
): string {
  const startR = angleToRad(startAngle);
  const endR = angleToRad(endAngle);
  const so = calcCoordinates(startAngle, outerRadius, center);
  const eo = calcCoordinates(endAngle, outerRadius, center);
  const si = calcCoordinates(startAngle, innerRadius, center);
  const ei = calcCoordinates(endAngle, innerRadius, center);
  const largeArc = posSweepAngle(startR, endR) >= PI ? 1 : 0;
  return (
    `M${so[0]},${so[1]} ` +
    `A${outerRadius},${outerRadius} 0 ${largeArc} 1 ${eo[0]},${eo[1]} ` +
    `L${ei[0]},${ei[1]} ` +
    `A${innerRadius},${innerRadius} 0 ${largeArc} 0 ${si[0]},${si[1]}` +
    `Z`
  );
}
