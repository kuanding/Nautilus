/**
 * main.ts — Logseq plugin entry point.
 *
 * Registers a `:nautilus` renderer macro and a `/Nautilus` slash command. The
 * spiral reads the *child blocks* of the macro's block as the day's tasks and
 * events, mirroring how the Roam version reads children of the render block.
 */
import "@logseq/libs";
import type { BlockEntity, BlockUUID, BlockUUIDTuple } from "@logseq/libs/dist/LSPlugin";
import { DEFAULT_GEOM } from "./geometry";
import {
  NautEvent,
  RowInput,
  Settings,
  minutesToTime,
  populateEvents,
} from "./parse";
import { renderSVG } from "./render";
import { nextScheduleBoundary } from "./time";

const MACRO = ":nautilus";

interface RenderCtx {
  slot: string;
  uuid: string;
  args: string[];
  showDone: boolean;
  trackedUuids: Set<string>;
}
const ctxByUuid = new Map<string, RenderCtx>();

// ---------- settings (plugin-wide defaults; macro args may override) ----------

const defaults = {
  legendLenLimit: 22,
  defaultDuration: 15,
  workdayStartHours: 8,
  customColor1Tag: "",
  autoPostpone: true,
};

function between(x: number, a: number, b: number): boolean {
  return x >= a && x <= b;
}

function readInt(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseInt(value, 10) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

function boundedInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = readInt(value, fallback);
  return between(n, min, max) ? n : fallback;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

function argsToSettings(args: string[]): Settings {
  // args[0] is the macro name; the rest mirror Roam's positional params.
  const [, a1, a2, a3, a4] = args;
  const s = (logseq.settings ?? {}) as Record<string, unknown>;
  const baseLen = boundedInt(s.legendLenLimit, defaults.legendLenLimit, 15, 30);
  const baseDur = boundedInt(s.defaultDuration, defaults.defaultDuration, 5, 60);
  const baseWs = boundedInt(s.workdayStartHours, defaults.workdayStartHours, 6, 8);
  const baseTag = (s.customColor1Tag as string) ?? defaults.customColor1Tag;
  const autoPostpone = readBoolean(s.autoPostpone, defaults.autoPostpone);

  const tagRaw = a4 != null ? a4.trim().replace(/^["']|["']$/g, "") : baseTag;

  return {
    legendLenLimit: boundedInt(a1, baseLen, 15, 30),
    defaultDuration: boundedInt(a2, baseDur, 5, 60),
    workdayStart: boundedInt(a3, baseWs, 6, 8) * 60,
    customColor1Tag: tagRaw,
    autoPostpone,
  };
}

// ---------- reading Logseq blocks ----------

const REF_RE = /\(\(([0-9a-fA-F-]{36})\)\)/g;

/** Replace ((uuid)) refs with the referenced block's content (one level). */
async function resolveRefs(content: string): Promise<string> {
  const matches = [...content.matchAll(REF_RE)];
  if (!matches.length) return content;
  let out = content;
  for (const m of matches) {
    try {
      const ref = await logseq.Editor.getBlock(m[1]);
      if (ref?.content) out = out.replace(m[0], stripMeta(ref.content));
    } catch {
      /* leave ref as-is */
    }
  }
  return out;
}

/** Drop Logseq's logbook/property drawers that getBlock includes in content. */
function stripMeta(content: string): string {
  return content
    .replace(/:LOGBOOK:[\s\S]*?:END:/g, "")
    .replace(/^\s*[\w-]+::.*$/gm, "")
    .trim();
}

function childUuid(child: BlockEntity | BlockUUIDTuple): BlockUUID | null {
  if (Array.isArray(child)) return child[0] === "uuid" ? child[1] : null;
  return child.uuid ?? null;
}

function childOrder(child: BlockEntity | BlockUUIDTuple, fallback: number): number {
  if (Array.isArray(child)) return fallback;
  const order = (child as { order?: unknown }).order;
  return typeof order === "number" ? order : fallback;
}

async function childRows(children: Array<BlockEntity | BlockUUIDTuple> | undefined): Promise<RowInput[]> {
  if (!children) return [];
  const rows: RowInput[] = [];
  const orderedChildren = children
    .map((child, index) => ({ child, index }))
    .sort((a, b) => childOrder(a.child, a.index) - childOrder(b.child, b.index));

  for (const { child: c } of orderedChildren) {
    const uuid = childUuid(c);
    if (!uuid) continue;
    // children can be ["uuid", uuid] tuples, {uuid} placeholders, or full entities.
    const block = !Array.isArray(c) && c.content != null ? c : await logseq.Editor.getBlock(uuid);
    if (!block) continue;
    const content = stripMeta(block.content ?? "");
    if (content === "") continue;
    rows.push({ s: await resolveRefs(content), uid: block.uuid });
  }
  return rows;
}

function todayJournalDay(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

// ---------- main render ----------

interface BuiltUI {
  html: string;
  rowUuids: Set<string>;
}

async function buildUI(uuid: string, args: string[], showDone: boolean): Promise<BuiltUI> {
  const settings = argsToSettings(args);
  const block = await logseq.Editor.getBlock(uuid, { includeChildren: true });
  if (!block) {
    return {
      html: `<div style="color:gray">Nautilus: block not found.</div>`,
      rowUuids: new Set(),
    };
  }

  const page = block.page ? await logseq.Editor.getPage((block.page as { id: number }).id) : null;
  // Normal pages (for example a persistent "ForToday" dashboard) are live
  // planners too. Only journal pages for another date remain static.
  const livePage = !page?.journalDay || page.journalDay === todayJournalDay();
  const pageTitle = page?.originalName ?? "";

  const now = nowMinutes();
  // Keep unfinished work aligned to practical ten-minute planning slots.
  // The clock hand still uses the exact current minute.
  const planFromTime =
    livePage && settings.autoPostpone ? nextScheduleBoundary(now) : settings.workdayStart;

  const rows = await childRows(block.children as Array<BlockEntity | BlockUUIDTuple> | undefined);
  const rowUuids = new Set(rows.map((r) => r.uid));
  const [events, doneTodos] = populateEvents(rows, planFromTime, settings);

  if (rows.length === 0) {
    return {
      html:
        `<div style="color:gray;font:13px Inter,sans-serif;padding:6px">` +
        `Nautilus: add tasks &amp; events as <b>child blocks</b> of this block.</div>`,
      rowUuids,
    };
  }

  const svg = renderSVG({
    events: events as NautEvent[],
    doneTodos,
    livePage,
    showDone,
    pageTitle,
    now,
    settings,
    geom: DEFAULT_GEOM,
  });

  const btn =
    `<button data-on-click="nautToggleDone" data-uuid="${uuid}" ` +
    `style="background:gray;opacity:.5;color:#fefefe;margin:8px;padding:2px 10px;` +
    `border:none;border-radius:8px;cursor:pointer">visible: ${showDone ? "all" : "undone"}</button>`;

  return { html: `<div class="nautilus-container">${svg}<div>${btn}</div></div>`, rowUuids };
}

async function renderCtx(ctx: RenderCtx): Promise<void> {
  const built = await buildUI(ctx.uuid, ctx.args, ctx.showDone);
  ctx.trackedUuids = new Set([ctx.uuid, ...built.rowUuids]);
  logseq.provideUI({
    key: `nautilus-${ctx.uuid}`,
    slot: ctx.slot,
    reset: true,
    template: built.html,
  });
}

function contextsForBlock(uuid: string): RenderCtx[] {
  return [...ctxByUuid.values()].filter((ctx) => ctx.trackedUuids.has(uuid));
}

async function renderContextsForBlock(uuid: string): Promise<void> {
  const contexts = contextsForBlock(uuid);
  await Promise.all(contexts.map((ctx) => renderCtx(ctx).catch(console.error)));
}

function renderAllContexts(): void {
  for (const ctx of ctxByUuid.values()) renderCtx(ctx).catch(console.error);
}

function debounce(fn: () => void, delayMs: number): () => void {
  let timer: number | undefined;
  return () => {
    if (timer != null) window.clearTimeout(timer);
    timer = window.setTimeout(fn, delayMs);
  };
}

// ---------- click-to-progress (ported from update-block-progress) ----------

const LOGSEQ_OPEN_MARKERS = /^(\s*)(TODO|DOING|NOW|LATER)\b/;
const LOGSEQ_CLOSED_MARKERS = /^(\s*)(DONE|CANCELED|CANCELLED)\b/;
const PROGRESS_FORMAT = /(^|\s)d(\d{1,3})%/;

function markDone(content: string): string {
  if (LOGSEQ_OPEN_MARKERS.test(content)) return content.replace(LOGSEQ_OPEN_MARKERS, "$1DONE");
  if (LOGSEQ_CLOSED_MARKERS.test(content)) return content;
  return `DONE ${content}`;
}

async function updateBlockProgress(uuid: string, increment: number): Promise<void> {
  const block = await logseq.Editor.getBlock(uuid);
  if (!block) return;
  const s = stripMeta(block.content ?? "");
  const m = s.match(PROGRESS_FORMAT);
  let updated: string;
  if (m) {
    const incremented = parseInt(m[2], 10) + increment;
    if (incremented >= 100) {
      // mark done: strip progress, flip marker to DONE, stamp completion time
      updated = markDone(s.replace(PROGRESS_FORMAT, " ")) + " d" + minutesToTime(nowMinutes());
    } else {
      updated = s.replace(PROGRESS_FORMAT, (_all, prefix: string) => `${prefix || ""}d${incremented}%`);
    }
  } else {
    // no progress marker yet: start at `increment`%, reopen if DONE, drop done-time
    updated = `${s} d${increment}%`
      .replace(/^(\s*)(DONE|CANCELED|CANCELLED)\b/, "$1TODO")
      .replace(/\b(d\d{1,2}(:\d{1,2})?)\b(?!%)/g, "");
  }
  await logseq.Editor.updateBlock(uuid, updated.replace(/\s{2,}/g, " ").trim());
}

// ---------- lifecycle ----------

function main() {
  logseq.provideModel({
    async nautProgress(e: { dataset: { uuid: string } }) {
      const uuid = e.dataset?.uuid;
      if (!uuid) return;
      await updateBlockProgress(uuid, 10);
      await renderContextsForBlock(uuid);
    },
    async nautToggleDone(e: { dataset: { uuid: string } }) {
      const uuid = e.dataset?.uuid;
      if (!uuid) return;
      const ctx = ctxByUuid.get(uuid);
      if (ctx) {
        ctx.showDone = !ctx.showDone;
        await renderCtx(ctx);
      }
    },
  });

  logseq.App.onMacroRendererSlotted(async ({ slot, payload }) => {
    const args = payload.arguments;
    if (!args || (args[0] ?? "").trim().toLowerCase() !== MACRO) return;
    const uuid = payload.uuid;
    const prev = ctxByUuid.get(uuid);
    const ctx: RenderCtx = {
      slot,
      uuid,
      args,
      showDone: prev?.showDone ?? true,
      trackedUuids: prev?.trackedUuids ?? new Set([uuid]),
    };
    ctxByUuid.set(uuid, ctx);
    await renderCtx(ctx);
  });

  logseq.Editor.registerSlashCommand("Nautilus", async () => {
    const ls = (logseq.settings ?? {}) as Record<string, unknown>;
    const len = boundedInt(ls.legendLenLimit, defaults.legendLenLimit, 15, 30);
    const dur = boundedInt(ls.defaultDuration, defaults.defaultDuration, 5, 60);
    const ws = boundedInt(ls.workdayStartHours, defaults.workdayStartHours, 6, 8);
    const tag = (ls.customColor1Tag as string) ?? defaults.customColor1Tag;
    const tagArg = tag ? `, "${tag}"` : "";
    await logseq.Editor.insertAtEditingCursor(
      `{{renderer ${MACRO}, ${len}, ${dur}, ${ws}${tagArg}}}`,
    );
  });

  // advance the clock hand / push tasks forward on today's journal
  setInterval(() => {
    renderAllContexts();
  }, 30000);

  const debouncedRenderAll = debounce(renderAllContexts, 150);
  logseq.DB.onChanged(() => debouncedRenderAll());
  logseq.onSettingsChanged(() => renderAllContexts());

  console.log("Nautilus for Logseq loaded.");
}

const settingsSchema = [
  {
    key: "autoPostpone",
    type: "boolean",
    default: true,
    title: "Automatically postpone unfinished tasks",
    description: "Move unfinished tasks to the next 10-minute boundary on live planning pages.",
  },
  {
    key: "workdayStartHours",
    type: "enum",
    enumChoices: ["6", "7", "8"],
    enumPicker: "select",
    default: "8",
    title: "Workday start time",
    description: "Hour the spiral begins (6, 7 or 8 am). Used for newly inserted spirals.",
  },
  {
    key: "defaultDuration",
    type: "number",
    default: 15,
    title: "Default task duration (minutes)",
    description: "Allocated to a task when no `Nm`/`Nmin` is given. 5–60.",
  },
  {
    key: "legendLenLimit",
    type: "number",
    default: 22,
    title: "Max legend length",
    description: "Legend titles longer than this are truncated. 15–30.",
  },
  {
    key: "customColor1Tag",
    type: "string",
    default: "",
    title: "Red-color trigger word",
    description: "A word/#tag (no spaces) that forces a task/event red. Beta.",
  },
] as const;

// @ts-expect-error settings schema typing is loose in @logseq/libs
logseq.useSettingsSchema(settingsSchema).ready(main).catch(console.error);
