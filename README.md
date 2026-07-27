# ꩜ Nautilus for Logseq

[繁體中文使用說明](./README.zh-TW.md)

A stress-free **spiral day planner** for Logseq.

## Editions

| Edition | Open or install |
| --- | --- |
| Logseq plugin | This repository; see [Install](#install) |
| Static web app | [Open Nautilus on GitHub Pages](https://kuanding.github.io/Nautilus/) |
| Chrome side panel | [Load the `chrome-extension` folder](./chrome-extension/README.md) |

Every edition links to the other available versions. The original concept is
Tom Barys's
[Nautilus for Roam Research](https://github.com/tombarys/roam-depot-nautilus).

### Static web app

Its source is in [`html/`](./html). It runs without a backend, saves each
user's journals to browser storage, carries unfinished tasks into the next day,
supports JSON backup/restore, and follows the system light/dark theme. It
automatically supports English, Traditional Chinese, Japanese, Korean, and Thai
from the browser language, with a manual language selector in settings. Its
typography, controls, spacing, and spiral also scale for high-resolution
displays. Per-day work notes stay outside the schedule, and the end-of-day
summary button copies a shareable spiral image plus text lists of completed and
continuing work.

<img width="1229" height="904" alt="image" src="https://github.com/user-attachments/assets/037b3a5e-0bbb-48d8-ac05-68f38470b1f4" />


This is an unofficial, independent Logseq port of Tom Barys's
[Nautilus for Roam Research](https://github.com/tombarys/roam-depot-nautilus).
The planning concept, visual design, and original ClojureScript implementation
come from the Roam project; this repository adapts that idea for Logseq's plugin
API and block model.

Nautilus draws your day as a clock-spiral. Fixed events sit at their real times;
unfinished tasks flow into the gaps and are continuously **pushed forward past
the present moment** so the spiral always shows what is still feasible today. No
AI — you control order and durations; the only automatic behaviour is the
push-forward.

Events are yellow, tasks are blue, done tasks fade to grey.

## What's new in 0.2.0

- Set a planning cutoff from 18:00 through 22:00.
- See which tasks no longer fit today, their remaining minutes, and click one
  to edit its block.
- More reliable time parsing, targeted rerendering, and stale-render
  protection.
- 14 automated core regression tests.

See the full [changelog](./CHANGELOG.md).

## Install

### For Logseq users

The easiest path is to use the prebuilt release folder:

1. Download `logseq-nautilus-<version>.zip` from GitHub Releases.
2. Unzip it.
3. In Logseq: **⋯ → Settings → Advanced → enable Developer mode**.
4. **⋯ → Plugins → Load unpacked plugin** and select the unzipped
   `logseq-nautilus` folder.

You can also clone this repository directly:

1. Download or clone this repository.
2. In Logseq: **⋯ → Settings → Advanced → enable Developer mode**.
3. **⋯ → Plugins → Load unpacked plugin** and select either the repository
   folder or `release/logseq-nautilus`.

The repository includes the built plugin at `dist/main.js`, so you do not need
to run `npm install` just to use it.

### For development

```bash
npm install
npm run build
```

After installing dependencies, load `logseq-unpacked` in Logseq instead of the
development root. The root then contains `node_modules`, and some Logseq builds
scan the whole tree very slowly. The build step keeps `logseq-unpacked` synced
with the files Logseq actually needs.

## Usage

1. On a block (ideally at the top of today's **journal** page), type `/Nautilus`
   to insert `{{renderer :nautilus, 22, 30, 8}}`.
2. **Indent your tasks and events as child blocks** of that block.
3. Notation (same as Roam Nautilus):
   - **Events** = any row containing a time range: `9:30-10:15 Standup`,
     `12:30-13 Lunch`, `11am-2pm Workshop` (12h and 24h both work; `-`, `–`, or
     `to` as separator). Events are fixed.
   - **Tasks** = every other non-empty row. Use a Logseq marker if you like:
     `TODO Call Jack 10m`.
   - **Duration**: `Nm` or `Nmin` (e.g. `10m`, `45min`); otherwise the default.
   - **Progress**: `dNN%` (e.g. `d50%`) shrinks the task's footprint, or **click
     a task slice** on today's journal to add 10% each click until DONE.
   - **Done time**: `dHH:MM` (e.g. `d14:30`) shows a grey completed segment.
     Reaching 100% via clicking flips the marker to `DONE` and stamps the time.
   - **Red highlight**: set a trigger word in settings, then add that bare word
     (no spaces/brackets) to a row.
4. Reorder child blocks to reprioritise. A task placed *after* an event in the
   list cannot be scheduled before that event ends.

The red clock-hand and push-forward appear on normal pages and **today's**
journal page. Other dated journal pages remain static. Unfinished tasks are
pushed to the next 10-minute boundary (for example, at 17:01 scheduling resumes
at 17:10). Flexible tasks stop at the configured planning end time (22:00 by
default); when the remaining work does not fit, Nautilus shows the overflow task
names and their remaining minutes below the spiral. Click an overflow task name
to edit its block.

## Settings (defaults for newly inserted spirals)

- **Automatically postpone unfinished tasks** — moves unfinished tasks to the
  next 10-minute boundary; enabled by default.
- **Workday start** — 6, 7 or 8 am.
- **Planning end** — stop placing flexible tasks at 18:00–22:00.
- **Default task duration** — minutes (5–60).
- **Max legend length** — characters (15–30).
- **Red-color trigger word** — a word/#tag that forces a row red.

Macro arguments override these per-instance, in order:
`{{renderer :nautilus, <legendLen>, <defaultDuration>, <workdayStartHours>, "<redTag>", <planningEndHours>}}`

## Development

```bash
npm install        # install build dependencies
npm run build      # bundle src -> dist/main.js and sync logseq-unpacked
npm run build:chrome # sync the web core and icons into chrome-extension
npm run release    # create release/logseq-nautilus for end users
npm test           # run core parsing and scheduling tests
npm run watch      # rebuild on change
npm run typecheck  # tsc --noEmit
```

Runtime database changes are routed to affected Nautilus instances by tracked
block UUID and parent entity. Referenced source blocks are tracked as
dependencies; transactions without block information safely fall back to
rerendering every visible instance. Async renders use generation guards so
stale results cannot replace newer state. Invalid renderer slots are retired
during refresh, and plugin unload clears the clock timer and context registry.

## Attribution

All design credit and the original planning concept belong to Tom Barys and the
Nautilus for Roam Research project. This repository is an independent Logseq
port and is not affiliated with or endorsed by the original author.

Sources:

- Original project: [tombarys/roam-depot-nautilus](https://github.com/tombarys/roam-depot-nautilus)
- Logseq and static web adaptation:
  [Mick Huang / @kuanding](https://github.com/kuanding)
- Article: [Nautilus for Roam Research](https://freelancing.eu/news/nautilus-for-roam-research/)
