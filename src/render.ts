/**
 * render.ts — turns scheduled events into an SVG string (the spiral clock).
 * Ported from the reagent components in `component.cljs`: slice,
 * snail-blueprint, central-label, events->slices, events->new-dimensions.
 *
 * Clickable slices carry `data-on-click` / `data-uuid` so Logseq's
 * provideModel can wire the "click to advance progress" behaviour.
 */
import {
  Center,
  Geom,
  Rect,
  angleToRad,
  atVertex,
  between,
  calcCoordinates,
  createArcPath,
  getLegendRect,
  minToAngle,
  outerRadiusAt,
  posSweepAngleMid,
  PI,
  SNAIL_BLUEPRINT_OUTER_RADIUSES,
} from "./geometry";
import { NautEvent, Settings, WORKDAY_END } from "./parse";

const FONT_FAMILY = "Inter, sans-serif";
const SNAIL_TEMPLATE_COLOR = "#888888";
const CLOCK_HAND_COLOR = "#EA0F0F5B";
const MEETING_PALETTE = [
  "rgba(252,194,0,0.8)",
  "rgba(252,194,0,0.6)",
  "rgba(252,194,0,0.4)",
  "rgba(252,194,0,0.3)",
];
const TODO_PALETTE = [
  "rgba(4,100,132,0.3)",
  "rgba(8,153,200,0.3)",
  "rgba(47,186,232,0.3)",
  "rgba(58,202,249,0.3)",
];
const LEN_CENTRAL_LEGEND = 16;

// --- tiny SVG string helpers ---
const esc = (s: string): string =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function el(tag: string, attrs: Record<string, string | number | undefined | null>, inner = ""): string {
  const a = Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}="${esc(String(v))}"`)
    .join(" ");
  return inner === "" ? `<${tag} ${a}/>` : `<${tag} ${a}>${inner}</${tag}>`;
}

function updateOpacityStr(color: string, opacity: string): string {
  // expects rgba(r,g,b,a) — replace last component
  const s = color.slice(0, color.length - 5);
  return `${s},${opacity})`;
}

// --- bent connector line ---
function bentLine(sx: number, sy: number, tx: number, ty: number, color: string): string {
  const nty = ty + 3;
  const midX = (sx + tx) / 2;
  const midY = (sy + nty) / 2 + 10;
  return el("path", {
    d: `M ${sx},${sy} Q ${midX},${midY} ${tx},${nty}`,
    stroke: color,
    "stroke-width": "1px",
    fill: "transparent",
    "stroke-dasharray": "2,1",
  });
}

interface SliceOpts {
  bgColor?: string | null;
  borderColor?: string | null;
  legendRect?: Rect | null;
  text?: string | null;
  timestamp?: string | null;
  strokeDasharray?: string | null;
  fontWeight?: string;
  done?: boolean;
  uid?: string;
  nonZeroProgress?: boolean;
  clickToProgress?: boolean;
}

function slice(
  startAngle: number,
  endAngle: number,
  innerRadius: number,
  outerRadius: number,
  center: Center,
  settings: Settings,
  o: SliceOpts,
): string {
  const startR = angleToRad(startAngle);
  const midR = posSweepAngleMid(startR, angleToRad(endAngle));
  const cx = center.cx;
  const cy = center.cy;
  const bentLineGap = 3;

  const legendLineStartX = cos(midR) * (bentLineGap + outerRadius) + cx;
  const legendLineStartY = cy - sin(midR) * (outerRadius + bentLineGap);

  const lr = o.legendRect;
  const legendX = lr ? lr.x : 0;
  const legendY = lr ? lr.y : 0;
  const legendW = lr ? lr.w : 0;
  const legendH = lr ? lr.h : 0;
  const legendRadians = lr ? -(lr.realRectRadians ?? 0) : 0;
  const atV = atVertex(legendRadians);

  let legendEndX: number, legendEndY: number;
  if (atV) {
    legendEndX = legendX + legendW / 2;
    legendEndY = legendY + (legendRadians < 0 ? 0 : legendH);
  } else if (legendRadians < PI && legendRadians > PI / 2) {
    legendEndX = legendX + legendW + bentLineGap;
    legendEndY = legendY + legendH * sin(legendRadians);
  } else if (legendRadians < PI / 2 && legendRadians > 0) {
    legendEndX = legendX;
    legendEndY = legendY + legendH / 2 + (legendH * sin(legendRadians)) / 2;
  } else if (legendRadians < 0 && legendRadians > -PI / 2) {
    legendEndX = legendX;
    legendEndY = legendY + legendH * (cos(legendRadians) / 2);
  } else {
    legendEndX = legendX + legendW + bentLineGap;
    legendEndY = legendY + ((sin(legendRadians) + 1) / 2) * legendH;
  }

  const timeTextX = cx + cos(startR) * (outerRadius - 10);
  const timeTextY = cy - sin(startR) * (outerRadius - 10);

  const borderColor = o.borderColor ?? "none";
  const strokeDasharray = o.strokeDasharray ?? "2,2";
  const bgColor = o.bgColor ?? "rgba(255,255,255,0)";
  const legendColor = !o.done ? bgColor : updateOpacityStr(bgColor, "0.2");
  const fontWeight = o.fontWeight ?? "normal";
  const onLeft = legendRadians <= -PI / 2 || legendRadians >= PI / 2;
  const path = createArcPath(startAngle, endAngle, innerRadius, outerRadius, center);

  const parts: string[] = [];

  if (o.nonZeroProgress) {
    parts.push(el("path", { d: path, fill: "url(#naut-dot-pattern)" }));
  }

  const clickAttrs = o.clickToProgress
    ? { style: "cursor:pointer", "data-on-click": "nautProgress", "data-uuid": o.uid }
    : {};
  parts.push(
    el("path", {
      d: path,
      "stroke-dasharray": strokeDasharray,
      fill: bgColor,
      stroke: borderColor,
      ...clickAttrs,
    }),
  );

  if (o.text && !o.done) {
    const labelColor = !o.done ? updateOpacityStr(bgColor, "1") : updateOpacityStr(bgColor, "0.2");
    parts.push(bentLine(legendLineStartX, legendLineStartY, legendEndX, legendEndY, legendColor));
    const textContent = esc(o.text.slice(0, settings.legendLenLimit));
    const textAttrs: Record<string, string | number | undefined> = {
      x: legendEndX + (onLeft ? -bentLineGap : bentLineGap),
      y: legendY + legendH,
      "text-anchor": atV ? "middle" : onLeft ? "end" : "start",
      "alignment-baseline": "baseline",
      "font-weight": fontWeight,
      fill: labelColor,
    };
    if (o.clickToProgress) {
      textAttrs.style = "cursor:pointer";
      textAttrs["data-on-click"] = "nautProgress";
      textAttrs["data-uuid"] = o.uid;
    }
    parts.push(el("text", textAttrs, textContent));
  }

  if (o.timestamp) {
    const rot = startAngle >= 270 || startAngle <= 90 ? startAngle : startAngle - 180;
    parts.push(
      el(
        "text",
        {
          x: timeTextX,
          y: timeTextY,
          "font-size": 11,
          "font-family": FONT_FAMILY,
          fill: borderColor,
          transform: `rotate(${rot} ${timeTextX},${timeTextY})`,
          "text-anchor": "middle",
          "alignment-baseline": startAngle >= 270 || startAngle <= 90 ? "after-edge" : "before-edge",
        },
        esc(o.timestamp),
      ),
    );
  }

  return `<g>${parts.join("")}</g>`;
}

const cos = Math.cos;
const sin = Math.sin;

// --- the clock-face blueprint (gray hour arcs + numerals) ---
function snailBlueprint(innerRadius: number, center: Center, settings: Settings, g: Geom): string {
  const ws = settings.workdayStart;
  const triples: [number, number, number][] = [];
  if (between(ws, 420, 479)) triples.push([300, 330, 7]);
  else if (between(ws, 360, 419)) {
    triples.push([270, 300, 6]);
    triples.push([300, 330, 7]);
  }
  // (map vector (range 0 390 30) (range 30 390 30) (range 9 21))
  for (let i = 0; i < 13; i++) triples.push([i * 30, i * 30 + 30, 9 + i]);
  triples.push([0, 30, 21]);
  triples.push([330, 360, 8]);

  return (
    "<g>" +
    triples
      .map(([start, end, ts]) =>
        slice(start, end, innerRadius, outerRadiusAt(ts, g), center, settings, {
          borderColor: SNAIL_TEMPLATE_COLOR,
          timestamp: String(ts),
        }),
      )
      .join("") +
    "</g>"
  );
}

function splitAndTrim(title: string, n: number): string[] {
  return title.split(/,(.*)/s).slice(0, 2).filter((x) => x !== undefined && x !== "").map((s) =>
    s.slice(0, Math.min(n, s.length)),
  );
}

function centralLabel(rows: string[], center: Center, g: Geom): string {
  const common = {
    x: center.cx,
    fill: "gray",
    "alignment-baseline": "middle",
    "text-anchor": "middle",
    "font-weight": "bold",
    "font-size": (g.fontSize * 4) / 5,
  };
  const first = rows[0] ?? "";
  const second = rows[1] ?? "";
  return (
    "<g>" +
    el("text", { ...common, y: center.cy - g.fontSize / 2 }, esc(first)) +
    el("text", { ...common, y: center.cy + g.fontSize / 2 }, esc(second)) +
    "</g>"
  );
}

interface SliceParams {
  startAngle: number;
  endAngle: number;
  bgColor: string | null;
  done: boolean;
  outerRadius: number;
  clickToProgress: boolean;
}

function calcSliceParams(ev: NautEvent, index: number, dailyPage: boolean, now: number, g: Geom): SliceParams {
  const outerRadius = outerRadiusAt(
    ((Math.trunc(ev.start! / 60) % SNAIL_BLUEPRINT_OUTER_RADIUSES.length) +
      SNAIL_BLUEPRINT_OUTER_RADIUSES.length) %
      SNAIL_BLUEPRINT_OUTER_RADIUSES.length,
    g,
  );
  const todo = !!ev.todo;
  const meeting = !!ev.meeting;
  const done = !!ev.done;
  const expired = meeting && now >= ev.end!;
  const todoBg = ev.bgColor ?? TODO_PALETTE[((index % 4) + 4) % 4];
  const meetingBg = ev.bgColor ?? MEETING_PALETTE[((index % 4) + 4) % 4];
  let bgColor: string | null = null;
  if (meeting) bgColor = dailyPage && expired ? "rgba(128,128,128,0.1)" : meetingBg;
  else if (todo) bgColor = ev.doneAt != null ? "rgba(128,128,128,0.1)" : todoBg;
  return {
    startAngle: minToAngle(ev.start!),
    endAngle: minToAngle(ev.end!),
    bgColor,
    done,
    outerRadius,
    clickToProgress: dailyPage && todo,
  };
}

function eventSlice(
  ev: NautEvent,
  index: number,
  legendRect: Rect | null,
  innerRadius: number,
  dailyPage: boolean,
  center: Center,
  settings: Settings,
  now: number,
  g: Geom,
): string {
  const p = calcSliceParams(ev, index, dailyPage, now, g);
  return slice(p.startAngle, p.endAngle, innerRadius, p.outerRadius, center, settings, {
    bgColor: p.bgColor,
    text: ev.description,
    done: p.done,
    uid: ev.uid,
    fontWeight: "bold",
    legendRect,
    nonZeroProgress: ev.progress > 0,
    clickToProgress: p.clickToProgress,
  });
}

function nonFree(events: NautEvent[]): NautEvent[] {
  return events.filter((e) => e.freetime !== true);
}

/** Accumulate collision-free legend rects + their slice strings. */
function eventsToSlices(
  events: NautEvent[],
  dailyPage: boolean,
  center: Center,
  settings: Settings,
  now: number,
  g: Geom,
): string {
  const rects: Rect[] = [];
  const out: string[] = [];
  const evs = nonFree(events);
  evs.forEach((ev, i) => {
    const midR = posSweepAngleMid(angleToRad(minToAngle(ev.start!)), angleToRad(minToAngle(ev.end!)));
    const radius =
      SNAIL_BLUEPRINT_OUTER_RADIUSES[
        ((Math.trunc(ev.start! / 60) % SNAIL_BLUEPRINT_OUTER_RADIUSES.length) +
          SNAIL_BLUEPRINT_OUTER_RADIUSES.length) %
          SNAIL_BLUEPRINT_OUTER_RADIUSES.length
      ];
    const rect = getLegendRect(rects, ev.description, midR, radius, center, settings.legendLenLimit, g);
    rects.push(rect);
    out.push(eventSlice(ev, i, rect, g.innerRadius, dailyPage, center, settings, now, g));
  });
  return "<g>" + out.join("") + "</g>";
}

/** Computes a shifted center + canvas size so every legend fits. */
function eventsToDimensions(
  events: NautEvent[],
  center: Center,
  settings: Settings,
  g: Geom,
): { center: Center; width: number; height: number } {
  const rects: Rect[] = [];
  let leftMin = center.cx - outerRadiusAt(9, g);
  let rightMax = center.cx + outerRadiusAt(14, g);
  let topMin = center.cy - outerRadiusAt(11, g);
  let bottomMax = center.cy + outerRadiusAt(17, g);
  for (const ev of nonFree(events)) {
    const midR = posSweepAngleMid(angleToRad(minToAngle(ev.start!)), angleToRad(minToAngle(ev.end!)));
    const radius =
      SNAIL_BLUEPRINT_OUTER_RADIUSES[
        ((Math.trunc(ev.start! / 60) % SNAIL_BLUEPRINT_OUTER_RADIUSES.length) +
          SNAIL_BLUEPRINT_OUTER_RADIUSES.length) %
          SNAIL_BLUEPRINT_OUTER_RADIUSES.length
      ];
    const rect = getLegendRect(rects, ev.description, midR, radius, center, settings.legendLenLimit, g);
    rects.push(rect);
    leftMin = Math.min(leftMin, rect.x);
    rightMax = Math.max(rightMax, rect.x + rect.w);
    topMin = Math.min(topMin, rect.y);
    bottomMax = Math.max(bottomMax, rect.y + rect.h);
  }
  const reserve = g.reserve;
  return {
    center: { cx: reserve + (center.cx - leftMin), cy: reserve + (center.cy - topMin) },
    width: reserve + (rightMax - leftMin),
    height:
      3 * reserve + (bottomMax - topMin) + (settings.workdayStart < 420 ? reserve : 0),
  };
}

export interface RenderInput {
  events: NautEvent[];
  doneTodos: NautEvent[];
  dailyPage: boolean;
  showDone: boolean;
  pageTitle: string;
  now: number;
  settings: Settings;
  geom: Geom;
}

/** Build the full SVG markup for one Nautilus instance. */
export function renderSVG(input: RenderInput): string {
  const { events, doneTodos, dailyPage, showDone, pageTitle, now, settings, geom: g } = input;
  const startWidth = 600;
  const startHeight = 0.7 * 600;
  const dims = eventsToDimensions(events, { cx: startWidth / 2, cy: startHeight / 2 }, settings, g);
  const center = dims.center;

  const defs =
    '<defs><pattern id="naut-dot-pattern" width="4" height="4" patternUnits="userSpaceOnUse">' +
    '<circle r="0.5" cx="1" cy="1" fill="gray"/><circle r="0.5" cx="5" cy="5" fill="gray"/>' +
    "</pattern></defs>";

  const blueprint = snailBlueprint(g.innerRadius, center, settings, g);

  const doneOverlay =
    showDone && doneTodos.length
      ? doneTodos
          .map((ev) => eventSlice(ev, 1, null, g.innerRadius, false, center, settings, now, g))
          .join("")
      : "";

  const slices = eventsToSlices(events, dailyPage, center, settings, now, g);

  const clockHand = dailyPage
    ? slice(minToAngle(now) - 1, minToAngle(now) + 1, 0, center.cy, center, settings, {
        bgColor: CLOCK_HAND_COLOR,
      })
    : "";

  const label = centralLabel(splitAndTrim(pageTitle, LEN_CENTRAL_LEGEND), center, g);

  return (
    `<svg width="${Math.round(dims.width)}" height="${Math.round(dims.height)}" ` +
    `xmlns="http://www.w3.org/2000/svg" font-family="${FONT_FAMILY}" font-size="${g.fontSize}" ` +
    `style="max-width:100%;overflow:visible">` +
    defs +
    "<g>" +
    blueprint +
    doneOverlay +
    slices +
    clockHand +
    label +
    "</g></svg>"
  );
}
