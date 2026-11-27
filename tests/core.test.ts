import assert from "node:assert/strict";
import { affectedContextKeys, TrackedContext } from "../src/change";
import {
  beginRender,
  isLatestRender,
  RenderLifecycle,
  retireContext,
} from "../src/lifecycle";
import {
  NautEvent,
  RowInput,
  Settings,
  WORKDAY_END,
  fillDay,
  parseDuration,
  parseTimeRange,
  populateEvents,
} from "../src/parse";
import { nextScheduleBoundary } from "../src/time";

const settings: Settings = {
  legendLenLimit: 22,
  defaultDuration: 15,
  workdayStart: 8 * 60,
  workdayEnd: 22 * 60,
  customColor1Tag: "!!!",
  autoPostpone: true,
};

function todo(uid: string, duration: number, startAfter = 0): NautEvent {
  return {
    description: uid,
    progress: 0,
    duration,
    uid,
    start: null,
    end: null,
    done: false,
    bgColor: null,
    doneAt: null,
    todo: true,
    startAfter,
  };
}

function context(
  uuid: string,
  trackedUuids: string[],
  trackedEntityIds: number[],
): TrackedContext {
  return {
    key: uuid,
    uuid,
    trackedUuids: new Set(trackedUuids),
    trackedEntityIds: new Set(trackedEntityIds),
  };
}

const tests: Array<[string, () => void]> = [
  ["rounds live planning to the next ten-minute boundary", () => {
    assert.equal(nextScheduleBoundary(17 * 60 + 1), 17 * 60 + 10);
    assert.equal(nextScheduleBoundary(17 * 60 + 10), 17 * 60 + 10);
  }],
  ["parses supported 12-hour and 24-hour ranges", () => {
    assert.deepEqual(parseTimeRange("9-10am Breakfast").range, [540, 600]);
    assert.deepEqual(parseTimeRange("11am-2 Workshop").range, [660, 840]);
    assert.deepEqual(parseTimeRange("12:30-13 Lunch").range, [750, 780]);
  }],
  ["rejects invalid and backwards ranges without stripping text", () => {
    const invalid = "25:10-26:30 impossible";
    assert.deepEqual(parseTimeRange(invalid), { range: null, cleanedStr: invalid });
    assert.equal(parseTimeRange("18-17 backwards").range, null);
  }],
  ["parses duration tokens without consuming ordinary words", () => {
    assert.deepEqual(parseDuration("Write 45min", settings), {
      duration: 45,
      cleanedStr: "Write ",
    });
    assert.deepEqual(parseDuration("Review 12minutes", settings), {
      duration: 15,
      cleanedStr: "Review 12minutes",
    });
  }],
  ["allows a task to exactly fill the gap before a fixed event", () => {
    const meeting: NautEvent = {
      ...todo("meeting", 0),
      todo: undefined,
      meeting: true,
      start: 540,
      end: 600,
    };
    const scheduled = fillDay([todo("exact", 60), meeting], 480, 480);
    const exact = scheduled.find((event) => event.uid === "exact");
    assert.deepEqual([exact?.start, exact?.end], [480, 540]);
  }],
  ["does not push flexible tasks beyond the 22:00 planning boundary", () => {
    const scheduled = fillDay([todo("too-long", 61)], 21 * 60, 21 * 60);
    assert.equal(scheduled.some((event) => event.uid === "too-long"), false);
    assert.equal(scheduled.at(-1)?.end, WORKDAY_END);
  }],
  ["reports unfinished work that cannot fit today", () => {
    const rows: RowInput[] = [
      { uid: "fits", s: "TODO Fits 30m" },
      { uid: "overflow", s: "TODO Overflow 45m" },
    ];
    const [scheduled, _done, overflow] = populateEvents(rows, 21 * 60, settings);
    assert.equal(scheduled.some((event) => event.uid === "fits"), true);
    assert.deepEqual(overflow.map((event) => event.uid), ["overflow"]);
  }],
  ["honours a configured earlier planning cutoff", () => {
    const earlySettings = { ...settings, workdayEnd: 20 * 60 };
    const rows: RowInput[] = [
      { uid: "fits-early", s: "TODO Fits 30m" },
      { uid: "misses-early", s: "TODO Misses 15m" },
    ];
    const [scheduled, _done, overflow] = populateEvents(
      rows,
      19 * 60 + 30,
      earlySettings,
    );
    const fitted = scheduled.find((event) => event.uid === "fits-early");
    assert.equal(fitted?.end, 20 * 60);
    assert.deepEqual(overflow.map((event) => event.uid), ["misses-early"]);
  }],
  ["rerenders only the context tracking a changed task", () => {
    const contexts = [
      context("planner-a", ["planner-a", "task-a"], [100, 101]),
      context("planner-b", ["planner-b", "task-b"], [200, 201]),
    ];
    assert.deepEqual(
      [...affectedContextKeys(contexts, [{ uuid: "task-a", id: 101 }])],
      ["planner-a"],
    );
  }],
  ["detects newly inserted children through their parent entity", () => {
    const contexts = [
      context("planner-a", ["planner-a"], [100]),
      context("planner-b", ["planner-b"], [200]),
    ];
    assert.deepEqual(
      [...affectedContextKeys(contexts, [{ uuid: "new-task", id: 102, parent: { id: 100 } }])],
      ["planner-a"],
    );
  }],
  ["tracks referenced source blocks without reacting to unrelated edits", () => {
    const contexts = [
      context("planner-a", ["planner-a", "referenced-source"], [100, 101]),
    ];
    assert.deepEqual(
      [...affectedContextKeys(contexts, [{ uuid: "referenced-source", id: 999 }])],
      ["planner-a"],
    );
    assert.deepEqual(
      [...affectedContextKeys(contexts, [{ uuid: "unrelated", id: 500 }])],
      [],
    );
  }],
  ["routes changes to every rendered instance of the same block", () => {
    const main = { ...context("planner", ["planner", "task"], [1, 2]), key: "slot-main" };
    const side = { ...context("planner", ["planner", "task"], [1, 2]), key: "slot-side" };
    assert.deepEqual(
      [...affectedContextKeys([main, side], [{ uuid: "task", id: 2 }])].sort(),
      ["slot-main", "slot-side"],
    );
  }],
  ["prevents an older async render from publishing after a newer render starts", () => {
    const lifecycle: RenderLifecycle = { key: "slot-1", uuid: "planner", renderGeneration: 0 };
    const older = beginRender(lifecycle);
    const newer = beginRender(lifecycle);
    assert.equal(isLatestRender(lifecycle, older), false);
    assert.equal(isLatestRender(lifecycle, newer), true);
  }],
  ["retiring an old context cannot delete its newer replacement", () => {
    const oldContext: RenderLifecycle = { key: "slot-1", uuid: "planner", renderGeneration: 1 };
    const replacement: RenderLifecycle = { key: "slot-1", uuid: "planner", renderGeneration: 2 };
    const contexts = new Map([["slot-1", replacement]]);
    assert.equal(retireContext(contexts, oldContext), false);
    assert.equal(contexts.get("slot-1"), replacement);
    assert.equal(isLatestRender(oldContext, 1), false);
  }],
  ["retiring the active context invalidates work and removes it", () => {
    const active: RenderLifecycle = { key: "slot-1", uuid: "planner", renderGeneration: 3 };
    const contexts = new Map([["slot-1", active]]);
    assert.equal(retireContext(contexts, active), true);
    assert.equal(contexts.has("slot-1"), false);
    assert.equal(isLatestRender(active, 3), false);
  }],
];

let failed = 0;
for (const [name, run] of tests) {
  try {
    run();
    console.log(`✓ ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`✗ ${name}`);
    console.error(error);
  }
}

if (failed > 0) {
  throw new Error(`${failed} core test${failed === 1 ? "" : "s"} failed`);
}
console.log(`\n${tests.length} core tests passed.`);
