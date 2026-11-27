/**
 * main.ts — Logseq plugin entry point.
 *
 * Registers a `:nautilus` renderer macro and a `/Nautilus` slash command. The
 * spiral reads the *child blocks* of the macro's block as the day's tasks and
 * events, mirroring how the Roam version reads children of the render block.
 */
import "@logseq/libs";
import type { BlockEntity, BlockUUID, BlockUUIDTuple } from "@logseq/libs/dist/LSPlugin";
import { affectedContextKeys } from "./change";
import { DEFAULT_GEOM } from "./geometry";
import {
  beginRender,
  isLatestRender,
  retireContext,
} from "./lifecycle";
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
  /** Registry key: the renderer slot id. One block can render in several slots
   * at once (main panel + sidebar), each needing its own context. */
  key: string;
  slot: string;
  uuid: string;
  /** True once this slot has been given UI at least once. */
  rendered: boolean;
  args: string[];
  showDone: boolean;
  trackedUuids: Set<string>;
  trackedEntityIds: Set<number>;
  renderGeneration: number;
}
const ctxBySlot = new Map<string, RenderCtx>();

// ---------- settings (plugin-wide defaults; macro args may override) ----------

const defaults = {
  legendLenLimit: 22,
  defaultDuration: 15,
  workdayStartHours: 8,
  workdayEndHours: 22,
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
  const [, a1, a2, a3, a4, a5] = args;
  const s = (logseq.settings ?? {}) as Record<string, unknown>;
  const baseLen = boundedInt(s.legendLenLimit, defaults.legendLenLimit, 15, 30);
  const baseDur = boundedInt(s.defaultDuration, defaults.defaultDuration, 5, 60);
  const baseWs = boundedInt(s.workdayStartHours, defaults.workdayStartHours, 6, 8);
  const baseWe = boundedInt(s.workdayEndHours, defaults.workdayEndHours, 18, 22);
  const baseTag = (s.customColor1Tag as string) ?? defaults.customColor1Tag;
  const autoPostpone = readBoolean(s.autoPostpone, defaults.autoPostpone);

  const tagRaw = a4 != null ? a4.trim().replace(/^["']|["']$/g, "") : baseTag;

  return {
    legendLenLimit: boundedInt(a1, baseLen, 15, 30),
    defaultDuration: boundedInt(a2, baseDur, 5, 60),
    workdayStart: boundedInt(a3, baseWs, 6, 8) * 60,
    workdayEnd: boundedInt(a5, baseWe, 18, 22) * 60,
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

interface ChildRowsResult {
  rows: RowInput[];
  dependencyUuids: Set<string>;
  entityIds: Set<number>;
}

async function childRows(
  children: Array<BlockEntity | BlockUUIDTuple> | undefined,
): Promise<ChildRowsResult> {
  const dependencyUuids = new Set<string>();
  const entityIds = new Set<number>();
  if (!children) return { rows: [], dependencyUuids, entityIds };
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
    entityIds.add(block.id);
    for (const match of content.matchAll(REF_RE)) dependencyUuids.add(match[1]);
    rows.push({ s: await resolveRefs(content), uid: block.uuid });
  }
  return { rows, dependencyUuids, entityIds };
}

function todayJournalDay(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function editionsFooter(): string {
  return (
    `<nav aria-label="Other Nautilus editions" ` +
    `style="display:flex;flex-wrap:wrap;gap:5px 9px;align-items:center;` +
    `margin:6px 8px 2px;color:var(--ls-secondary-text-color,#7b8581);` +
    `font:11px Inter,sans-serif">` +
    `<span>Also available:</span>` +
    `<a href="https://kuanding.github.io/Nautilus/" target="_blank" ` +
    `rel="noopener noreferrer" style="color:var(--ls-link-text-color,#0d6f69)">` +
    `Web app</a>` +
    `<span aria-hidden="true">·</span>` +
    `<a href="https://github.com/kuanding/Nautilus/tree/main/chrome-extension" ` +
    `target="_blank" rel="noopener noreferrer" ` +
    `style="color:var(--ls-link-text-color,#0d6f69)">Chrome side panel</a>` +
    `</nav>`
  );
}

// ---------- main render ----------

interface BuiltUI {
  html: string;
  trackedUuids: Set<string>;
  trackedEntityIds: Set<number>;
}

async function buildUI(
  uuid: string,
  slot: string,
  args: string[],
  showDone: boolean,
): Promise<BuiltUI> {
  const settings = argsToSettings(args);
  const block = await logseq.Editor.getBlock(uuid, { includeChildren: true });
  if (!block) {
    return {
      html: `<div style="color:gray">Nautilus: block not found.</div>`,
      trackedUuids: new Set([uuid]),
      trackedEntityIds: new Set(),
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

  const childData = await childRows(
    block.children as Array<BlockEntity | BlockUUIDTuple> | undefined,
  );
  const rows = childData.rows;
  const trackedUuids = new Set([
    uuid,
    ...rows.map((row) => row.uid),
    ...childData.dependencyUuids,
  ]);
  const trackedEntityIds = new Set([block.id, ...childData.entityIds]);
  const [events, doneTodos, overflowTodos] = populateEvents(rows, planFromTime, settings);

  if (rows.length === 0) {
    return {
      html:
        `<div style="color:gray;font:13px Inter,sans-serif;padding:6px">` +
        `Nautilus: add tasks &amp; events as <b>child blocks</b> of this block.</div>` +
        editionsFooter(),
      trackedUuids,
      trackedEntityIds,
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
    `<button data-on-click="nautToggleDone" data-slot="${escapeHtml(slot)}" ` +
    `style="background:gray;opacity:.5;color:#fefefe;margin:8px;padding:2px 10px;` +
    `border:none;border-radius:8px;cursor:pointer">visible: ${showDone ? "all" : "undone"}</button>`;

  const overflowMinutes = overflowTodos.reduce((sum, event) => sum + event.duration, 0);
  const overflowPreview = overflowTodos
    .slice(0, 3)
    .map(
      (event) =>
        `<button data-on-click="nautEditBlock" data-uuid="${event.uid}" ` +
        `title="Edit this task" style="padding:0;border:0;background:transparent;` +
        `color:inherit;font:inherit;text-decoration:underline;cursor:pointer">` +
        `${escapeHtml(event.description)} <span style="opacity:.7">(${event.duration}m)</span>` +
        `</button>`,
    )
    .join(" · ");
  const moreOverflow = Math.max(0, overflowTodos.length - 3);
  const cutoff = minutesToTime(settings.workdayEnd);
  const overflow =
    overflowTodos.length > 0
      ? `<div role="status" ` +
        `style="margin:0 8px 8px;padding:6px 9px;border-radius:6px;` +
        `background:rgba(234,15,15,.08);color:#b94a48;font:12px Inter,sans-serif">` +
        `<strong>${overflowTodos.length} task${overflowTodos.length === 1 ? "" : "s"} ` +
        `(${overflowMinutes} min) do not fit before ${cutoff}.</strong> ` +
        `Reorder or shorten them.` +
        `<div style="margin-top:3px;opacity:.9">${overflowPreview}` +
        `${moreOverflow ? ` · +${moreOverflow} more` : ""}</div></div>`
      : "";

  return {
    html:
      `<div class="nautilus-container">${svg}<div>${btn}</div>${overflow}` +
      `${editionsFooter()}</div>`,
    trackedUuids,
    trackedEntityIds,
  };
}

function isCurrentContext(ctx: RenderCtx, generation: number): boolean {
  return ctxBySlot.get(ctx.key) === ctx && isLatestRender(ctx, generation);
}

let slotValidationUnavailable = false;

async function slotIsValid(slot: string): Promise<boolean> {
  if (slotValidationUnavailable) return true;
  try {
    return await logseq.UI.checkSlotValid(slot);
  } catch (error) {
    // Older Logseq hosts may not expose the API despite the SDK typing. Keep
    // rendering in that case; block lookup and future slot events remain safe.
    slotValidationUnavailable = true;
    console.warn("Nautilus could not validate renderer slot.", error);
    return true;
  }
}

async function renderCtx(ctx: RenderCtx): Promise<void> {
  const generation = beginRender(ctx);
  // A slot that is not in the DOM *yet* must not block the first render:
  // Logseq stores provideUI content by slot id and shows it when the slot
  // mounts (the main panel can fire the slot hook before the element is
  // attached). Validity is only used to retire slots that have already been
  // rendered and have since been removed.
  if (ctx.rendered && !(await slotIsValid(ctx.slot))) {
    if (isCurrentContext(ctx, generation)) retireContext(ctxBySlot, ctx);
    return;
  }
  if (!isCurrentContext(ctx, generation)) return;

  const built = await buildUI(ctx.uuid, ctx.slot, ctx.args, ctx.showDone);
  if (!isCurrentContext(ctx, generation)) return;

  ctx.trackedUuids = built.trackedUuids;
  ctx.trackedEntityIds = built.trackedEntityIds;
  ctx.rendered = true;
  logseq.provideUI({
    // The key must be unique per slot; a per-block key makes the main-panel
    // and sidebar instances overwrite each other.
    key: `nautilus-${ctx.slot}`,
    slot: ctx.slot,
    reset: true,
    template: built.html,
  });
}

function contextsForBlock(uuid: string): RenderCtx[] {
  return [...ctxBySlot.values()].filter((ctx) => ctx.trackedUuids.has(uuid));
}

async function renderContextsForBlock(uuid: string): Promise<void> {
  const contexts = contextsForBlock(uuid);
  await Promise.all(contexts.map((ctx) => renderCtx(ctx).catch(console.error)));
}

function renderAllContexts(): void {
  for (const ctx of ctxBySlot.values()) renderCtx(ctx).catch(console.error);
}

function createContextRenderQueue(delayMs: number): (contextKeys: Iterable<string> | null) => void {
  const pending = new Set<string>();
  let renderEverything = false;
  let timer: number | undefined;
  return (contextKeys) => {
    if (contextKeys == null) renderEverything = true;
    else for (const key of contextKeys) pending.add(key);
    if (timer != null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = undefined;
      if (renderEverything) {
        renderEverything = false;
        pending.clear();
        renderAllContexts();
        return;
      }
      const contexts = [...pending]
        .map((key) => ctxBySlot.get(key))
        .filter((ctx): ctx is RenderCtx => ctx != null);
      pending.clear();
      for (const ctx of contexts) renderCtx(ctx).catch(console.error);
    }, delayMs);
  };
}

// ---------- click-to-progress (ported from update-block-progress) ----------

const LOGSEQ_OPEN_MARKERS = /^(\s*)(TODO|DOING|NOW|LATER)\b/;
const LOGSEQ_CLOSED_MARKERS = /^(\s*)(DONE|CANCELED|CANCELLED)\b/;
const PROGRESS_FORMAT = /(^|\s)d(\d{1,3})%(?=$|\s|[),.;])/;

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
    async nautEditBlock(e: { dataset: { uuid: string } }) {
      const uuid = e.dataset?.uuid;
      if (uuid) await logseq.Editor.editBlock(uuid);
    },
    async nautProgress(e: { dataset: { uuid: string } }) {
      const uuid = e.dataset?.uuid;
      if (!uuid) return;
      await updateBlockProgress(uuid, 10);
      await renderContextsForBlock(uuid);
    },
    async nautToggleDone(e: { dataset: { slot: string } }) {
      const slot = e.dataset?.slot;
      if (!slot) return;
      const ctx = ctxBySlot.get(slot);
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
    const prev = ctxBySlot.get(slot);
    const ctx: RenderCtx = {
      key: slot,
      slot,
      rendered: false,
      uuid,
      args,
      showDone: prev?.showDone ?? true,
      trackedUuids: prev?.trackedUuids ?? new Set([uuid]),
      trackedEntityIds: prev?.trackedEntityIds ?? new Set(),
      renderGeneration: prev?.renderGeneration ?? 0,
    };
    ctxBySlot.set(slot, ctx);
    await renderCtx(ctx);
  });

  logseq.Editor.registerSlashCommand("Nautilus", async () => {
    const ls = (logseq.settings ?? {}) as Record<string, unknown>;
    const len = boundedInt(ls.legendLenLimit, defaults.legendLenLimit, 15, 30);
    const dur = boundedInt(ls.defaultDuration, defaults.defaultDuration, 5, 60);
    const ws = boundedInt(ls.workdayStartHours, defaults.workdayStartHours, 6, 8);
    const we = boundedInt(ls.workdayEndHours, defaults.workdayEndHours, 18, 22);
    const tag = (ls.customColor1Tag as string) ?? defaults.customColor1Tag;
    await logseq.Editor.insertAtEditingCursor(
      `{{renderer ${MACRO}, ${len}, ${dur}, ${ws}, "${tag}", ${we}}}`,
    );
  });

  // advance the clock hand / push tasks forward on today's journal
  const clockTimer = window.setInterval(() => {
    renderAllContexts();
  }, 30000);

  const queueContextRenders = createContextRenderQueue(150);
  logseq.DB.onChanged(({ blocks }) => {
    if (!Array.isArray(blocks) || blocks.length === 0) {
      queueContextRenders(null);
      return;
    }
    queueContextRenders(affectedContextKeys(ctxBySlot.values(), blocks));
  });
  logseq.onSettingsChanged(() => renderAllContexts());
  logseq.beforeunload(async () => {
    window.clearInterval(clockTimer);
    ctxBySlot.clear();
  });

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
    key: "workdayEndHours",
    type: "enum",
    enumChoices: ["18", "19", "20", "21", "22"],
    enumPicker: "select",
    default: "22",
    title: "Planning end time",
    description: "Stop scheduling flexible tasks at this hour (18:00–22:00).",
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
