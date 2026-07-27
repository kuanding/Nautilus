/**
 * parse.ts — text parsers + day-filling scheduler.
 *
 * Ported from the Roam Nautilus `component.cljs` (parse-* fns + fill-day +
 * add-start-after), adapted to Logseq task markers (TODO/DOING/NOW/LATER/DONE/
 * CANCELED/WAITING) instead of Roam's `{{[[TODO]]}}` syntax.
 *
 * The model is unchanged from the original: every child block of the Nautilus
 * block is one row. A row that contains a time-range is a fixed *meeting*; every
 * other non-empty row is a *task* that flows through the day. The user controls
 * order and duration — the only automatic behaviour is pushing undone tasks
 * forward past the present moment ("plan-from-time").
 */

export const WORKDAY_END = 1320; // default: 22:00 in minutes-from-midnight
export const CUSTOM_COLOR_1 = "rgba(255,0,0,0.5)";

export interface Settings {
  legendLenLimit: number;
  defaultDuration: number;
  workdayStart: number; // minutes from midnight
  workdayEnd: number; // minutes from midnight
  customColor1Tag: string;
  autoPostpone: boolean;
}

export interface NautEvent {
  description: string;
  progress: number;
  duration: number;
  uid: string;
  start: number | null;
  end: number | null;
  done: boolean;
  bgColor: string | null;
  doneAt: number | null;
  todo?: boolean;
  meeting?: boolean;
  freetime?: boolean;
  startAfter?: number;
}

export interface RowInput {
  s: string; // raw block content
  uid: string; // block uuid
}

const LOGSEQ_MARKERS = /\b(TODO|DOING|NOW|LATER|DONE|CANCELED|CANCELLED|WAITING)\b/g;
const PROGRESS_FORMAT = /(^|\s)d(\d{1,3})%(?=$|\s|[),.;])/;

// ---------- individual field parsers (each strips its match) ----------

/** 12h/24h time token -> [minutes, am|pm matched?]. h12 carries am/pm from the
 *  range partner so "9-1pm" reads the start as pm too. */
export function from1224ToMin(timeStr: string, h12: string | null): [number, string | false] {
  const pm = /pm|PM/.test(timeStr);
  const am = /am|AM/.test(timeStr);
  const cleaned = timeStr.replace(/am|AM|pm|PM/g, "").trim();
  let hours: number, mins: number;
  if (cleaned.includes(":")) {
    const [h, m] = cleaned.split(":");
    hours = parseInt(h, 10);
    mins = parseInt(m, 10);
  } else {
    hours = parseInt(cleaned, 10);
    mins = 0;
  }
  let newHours: number;
  if (!am && (pm || (h12 && h12.toLowerCase() === "pm"))) {
    newHours = hours === 12 ? 12 : hours + 12;
  } else if (am) {
    newHours = hours === 12 ? 0 : hours;
  } else {
    newHours = hours;
  }
  const h = ((newHours % 24) + 24) % 24;
  const m = ((mins % 60) + 60) % 60;
  return [m + 60 * h, pm ? "pm" : am ? "am" : false];
}

interface ClockToken {
  hour: number;
  minute: number;
  meridiem: "am" | "pm" | null;
}

const TIME_TOKEN_SOURCE = String.raw`\d{1,2}(?::\d{1,2})?(?:\s*(?:am|pm))?`;
const RANGE_FORMAT = new RegExp(
  String.raw`(^|[\s(])(${TIME_TOKEN_SOURCE})\s*(?:-|–|až|to)\s*(${TIME_TOKEN_SOURCE})(?=$|[\s),.;])`,
  "i",
);

function parseClockToken(raw: string): ClockToken | null {
  const match = raw.trim().match(/^(\d{1,2})(?::(\d{1,2}))?\s*(am|pm)?$/i);
  if (!match) return null;
  const hour = parseInt(match[1], 10);
  const minute = match[2] == null ? 0 : parseInt(match[2], 10);
  const meridiem = match[3] ? (match[3].toLowerCase() as "am" | "pm") : null;
  if (minute > 59) return null;
  if (meridiem ? hour < 1 || hour > 12 : hour > 23) return null;
  return { hour, minute, meridiem };
}

function clockCandidates(token: ClockToken, inferMeridiem: boolean): number[] {
  if (token.meridiem === "am") {
    return [(token.hour === 12 ? 0 : token.hour) * 60 + token.minute];
  }
  if (token.meridiem === "pm") {
    return [(token.hour === 12 ? 12 : token.hour + 12) * 60 + token.minute];
  }
  if (inferMeridiem && token.hour >= 1 && token.hour <= 12) {
    const amHour = token.hour === 12 ? 0 : token.hour;
    const pmHour = token.hour === 12 ? 12 : token.hour + 12;
    return [...new Set([amHour * 60 + token.minute, pmHour * 60 + token.minute])];
  }
  return [token.hour * 60 + token.minute];
}

export function parseTimeRange(s: string): { range: [number, number] | null; cleanedStr: string } {
  const m = s.match(RANGE_FORMAT);
  if (!m) return { range: null, cleanedStr: s };
  const fromToken = parseClockToken(m[2]);
  const toToken = parseClockToken(m[3]);
  if (!fromToken || !toToken) return { range: null, cleanedStr: s };

  const inferMeridiem = fromToken.meridiem != null || toToken.meridiem != null;
  const candidates: Array<[number, number]> = [];
  for (const from of clockCandidates(fromToken, inferMeridiem)) {
    for (const to of clockCandidates(toToken, inferMeridiem)) {
      if (to > from) candidates.push([from, to]);
    }
  }
  candidates.sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]));
  const range = candidates[0];
  if (!range) return { range: null, cleanedStr: s };

  const cleaned = s.replace(m[0], m[1]).replace(/\s{2,}/g, " ");
  return {
    range,
    cleanedStr: cleaned,
  };
}

export function parseDuration(s: string, settings: Settings): { duration: number; cleanedStr: string } {
  const m = s.match(/(^|\s)([1-9]\d{0,2})\s*(min|m)(?=$|\s|[),.;])/i);
  if (m) {
    return {
      duration: parseInt(m[2], 10),
      cleanedStr: s.replace(m[0], m[1]),
    };
  }
  return { duration: settings.defaultDuration, cleanedStr: s };
}

export function parseProgress(s: string): { progress: number; cleanedStr: string } {
  const m = s.match(PROGRESS_FORMAT);
  if (m) {
    const prog = parseInt(m[2], 10);
    return { progress: prog > 100 ? 100 : prog, cleanedStr: s.replace(PROGRESS_FORMAT, " ") };
  }
  return { progress: 0, cleanedStr: s };
}

export function parseDoneTime(s: string): { doneAt: number | null; cleanedStr: string } {
  const m = s.match(/(^|\s)d(\d{1,2})(?::(\d{1,2}))?(?=$|\s|[),.;])/);
  if (m) {
    const h = parseInt(m[2], 10);
    const minute = m[3] == null ? 0 : parseInt(m[3], 10);
    if (h > 23 || minute > 59) return { doneAt: null, cleanedStr: s };
    return {
      doneAt: minute + 60 * h,
      cleanedStr: s.replace(m[0], m[1]),
    };
  }
  return { doneAt: null, cleanedStr: s };
}

/** Logseq marks done state with a leading DONE/CANCELED marker (not Roam's
 *  `{{[[DONE]]}}`). */
export function parseDone(s: string): { done: boolean; cleanedStr: string } {
  const done = /^\s*(DONE|CANCELED|CANCELLED)\b/.test(s);
  return { done, cleanedStr: s };
}

export function parseCustomColor1(s: string, settings: Settings): { customColor: string | null; cleanedStr: string } {
  const tag = settings.customColor1Tag;
  if (!tag) return { customColor: null, cleanedStr: s };
  const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|\\s)${esc}(?=$|\\s)`);
  return { customColor: re.test(s) ? CUSTOM_COLOR_1 : null, cleanedStr: s };
}

/** Strip markdown link to its label first — links can contain other markers. */
export function parseURLs(s: string): string {
  return s.replace(/\[([^\]]*?)\]\((.*?)\)/g, "$1");
}

export function parseRest(s: string): string {
  return s
    .replace(LOGSEQ_MARKERS, "")
    .replace(/\[#[A-C]\]/g, "") // logseq priority
    .replace(/\{\{\[\[TODO\]\]\}\}/g, "")
    .replace(/\{\{\[\[DONE\]\]\}\}/g, "")
    .replace(/#\[\[(.*?)\]\]/g, "$1")
    .replace(/\[\[(.*?)\]\]/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\^\^(.*?)\^\^/g, "$1")
    .replace(/\{\{(\[\[)?embed(\]\])?:/g, "")
    .replace(/\}\}/g, "")
    .replace(/---/g, "")
    .replace(/\s\s/g, " ")
    .trim();
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = ((minutes % 60) + 60) % 60;
  return `${h < 10 ? "0" + h : h}:${m < 10 ? "0" + m : m}`;
}

export function parseRowParams(row: RowInput, settings: Settings): NautEvent {
  let cleaned = parseURLs(row.s);
  const cc = parseCustomColor1(cleaned, settings);
  cleaned = cc.cleanedStr;
  const tr = parseTimeRange(cleaned);
  cleaned = tr.cleanedStr;
  const du = parseDuration(cleaned, settings);
  cleaned = du.cleanedStr;
  const pr = parseProgress(cleaned);
  cleaned = pr.cleanedStr;
  const dt = parseDoneTime(cleaned);
  cleaned = dt.cleanedStr;
  const dn = parseDone(cleaned);
  cleaned = dn.cleanedStr;
  const description = parseRest(cleaned);

  const range = tr.range;
  const meeting = !!range;
  const remainingDuration = Math.trunc(((100 - pr.progress) / 100) * du.duration);

  const ev: NautEvent = {
    description,
    progress: pr.progress,
    duration: remainingDuration,
    uid: row.uid,
    start: dt.doneAt != null ? Math.abs(dt.doneAt - remainingDuration) : range ? range[0] : null,
    end: dt.doneAt != null ? dt.doneAt : range ? range[1] : null,
    done: dn.done,
    bgColor: cc.customColor,
    doneAt: dn.done ? dt.doneAt : null,
  };
  if (meeting) ev.meeting = true;
  else ev.todo = true;
  return ev;
}

// ---------- scheduling ----------

/** Tasks placed after a meeting in the list may not start before it ends. */
export function addStartAfter(events: NautEvent[]): NautEvent[] {
  let startAfter = 0;
  const result: NautEvent[] = [];
  for (const ev of events) {
    const newStart = ev.meeting ? ev.end! : startAfter;
    if (ev.todo) result.push({ ...ev, startAfter: newStart });
    else result.push(ev);
    startAfter = newStart;
  }
  return result;
}

/**
 * fill-day: walks workday-start -> end, interleaving fixed meetings with the
 * ordered task queue and emitting {freetime} gaps. Undone tasks are only placed
 * at/after `planFromTime` (the present moment on today's journal), which is what
 * pushes unfinished work into the remaining day.
 */
export function fillDay(
  events: NautEvent[],
  workdayStart: number,
  planFromTime: number,
  workdayEnd = WORKDAY_END,
): NautEvent[] {
  const sorted = [...events].sort((a, b) => (a.meeting ? a.start! : 0) - (b.meeting ? b.start! : 0));
  let todos = sorted.filter((e) => e.todo === true && !e.done);
  let meetings = sorted.filter((e) => e.meeting === true);
  let time = workdayStart;
  const planningEnd = Math.max(workdayStart, workdayEnd);
  const effectivePlanFrom = Math.min(
    planningEnd,
    Math.max(workdayStart, planFromTime),
  );
  const result: NautEvent[] = [];

  // guard against pathological infinite loops
  for (let guard = 0; guard < 100000; guard++) {
    if (todos.length === 0 && meetings.length === 0) {
      if (time < planningEnd) {
        result.push({ freetime: true, start: time, end: planningEnd } as NautEvent);
      }
      return result;
    }
    if (time >= planningEnd) {
      // Fixed events remain visible outside the planning window, but flexible
      // work is deliberately not pushed past the end of the day.
      return result.concat(meetings);
    }
    if (time < effectivePlanFrom) {
      time = Math.max(time, workdayStart);
      const nextMeeting = meetings[0];
      if (nextMeeting) {
        if (nextMeeting.start! > time) {
          const end = Math.min(effectivePlanFrom, nextMeeting.start!);
          result.push({ freetime: true, start: time, end } as NautEvent);
          time = end;
        } else {
          result.push(nextMeeting);
          time = nextMeeting.end!;
          meetings = meetings.slice(1);
        }
      } else {
        result.push({ freetime: true, start: time, end: effectivePlanFrom } as NautEvent);
        time = effectivePlanFrom;
        meetings = [];
      }
    } else {
      time = Math.max(time, workdayStart);
      const nextTodo = todos[0];
      const nextMeeting = meetings[0];
      if (nextMeeting) {
        if (nextMeeting.start! > time) {
          const availableUntil = Math.min(nextMeeting.start!, planningEnd);
          if (
            nextTodo &&
            time + nextTodo.duration <= availableUntil &&
            (nextTodo.startAfter ?? 0) <= time
          ) {
            result.push({ ...nextTodo, start: time, end: time + nextTodo.duration });
            time = time + nextTodo.duration;
            todos = todos.slice(1);
          } else {
            result.push({ freetime: true, start: time, end: availableUntil } as NautEvent);
            time = availableUntil;
          }
        } else {
          result.push(nextMeeting);
          time = nextMeeting.end!;
          meetings = meetings.slice(1);
        }
      } else if (nextTodo) {
        const end = time + nextTodo.duration;
        if (end <= planningEnd) {
          result.push({ ...nextTodo, start: time, end });
          time = end;
          todos = todos.slice(1);
        } else {
          if (time < planningEnd) {
            result.push({ freetime: true, start: time, end: planningEnd } as NautEvent);
          }
          return result;
        }
      } else {
        return result;
      }
    }
  }
  return result;
}

/** Returns scheduled events, completed overlays, and unfinished tasks that do
 * not fit in the planning window. */
export function populateEvents(
  rows: RowInput[],
  planFromTime: number,
  settings: Settings,
): [NautEvent[], NautEvent[], NautEvent[]] {
  const parsed = rows
    .map((r) => parseRowParams(r, settings))
    .filter((e) => e.description !== "");
  const withAfter = addStartAfter(parsed);
  const filled = fillDay(
    withAfter,
    settings.workdayStart,
    planFromTime,
    settings.workdayEnd,
  );
  const doneTodos = withAfter.filter((e) => e.doneAt != null);
  const scheduledTodoUids = new Set(
    filled.filter((e) => e.todo && e.start != null && e.end != null).map((e) => e.uid),
  );
  const overflowTodos = withAfter.filter(
    (e) => e.todo && !e.done && !scheduledTodoUids.has(e.uid),
  );
  return [filled, doneTodos, overflowTodos];
}
