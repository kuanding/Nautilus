# Changelog

All notable changes to Nautilus for Logseq are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Standalone, dependency-free browser edition under `html/`, including the
  block editor, desktop/touch drag-and-drop, live spiral schedule, daily
  journals, unfinished-task carry-over, JSON backup/restore, responsive layout,
  and system/light/dark themes.
- GitHub Pages deployment workflow for
  `https://kuanding.github.io/Nautilus/`.
- Bilingual English/Traditional Chinese web documentation and explicit credit
  links for original creator Tom Barys and maintainer Mick Huang.
- Automatic browser-language localization for English, Traditional Chinese,
  Japanese, Korean, and Thai, with a persistent manual override.
- Chrome 114+ Manifest V3 side-panel edition under `chrome-extension/`, with
  compact Blocks/Spiral tabs, a clickable schedule list, browser-local
  persistence, responsive styling, only the fixed `sidePanel` permission, and
  an optional `clipboardWrite` permission requested when exporting a summary.
- Cross-edition navigation in the Logseq renderer, static web app, Chrome side
  panel, and bilingual documentation.
- Reproducible Chrome extension assembly and PNG icon generation through
  `npm run build:chrome`.
- Per-day work notes in the static and Chrome editions, saved locally with the
  journal and included in JSON backup/restore.
- End-of-day rich clipboard summaries with the spiral image, completed tasks,
  continuing tasks, and work notes, plus text-copy and PNG-download fallbacks.

### Fixed

- Logseq renderer no longer stays blank in the main panel when the same block is
  also (or only) visible in the sidebar: each renderer slot now has its own
  context and `provideUI` key, and a slot that is not yet attached to the DOM no
  longer cancels the first render.

### Changed

- The static web interface now scales typography, controls, spacing, and the
  spiral visualization at 1600px and 2600px breakpoints for high-resolution and
  ultrawide displays.
- The static and Chrome editions now use a localized date-and-weekday heading
  instead of a journal title, and place the current-task summary above the
  spiral without a redundant schedule heading.
- Every browser-edition block now has a direct, touch-friendly delete button;
  deleting the final block leaves one empty editable row.
- Existing Today journals reconcile unfinished tasks from the previous journal
  once, so open work remains visible until completed or explicitly removed
  without being duplicated.
- Desktop scaling now responds continuously across large and ultrawide
  viewports, including larger spiral labels, task text, summaries, controls,
  and notes while retaining the compact Chrome side-panel layout.
- The spiral center now shows only the time or historical date without a
  redundant “Current time” label.
- Completing a browser-edition task now moves it immediately into a distinct
  Completed section below the Add block control; reopening it returns the task
  to the active list.

## [0.2.0] - 2026-07-27

### Added

- Configurable planning end time from 18:00 through 22:00.
- Capacity warnings for flexible tasks that do not fit before the planning
  cutoff, including task names, remaining minutes, and click-to-edit links.
- Automatic postponing to the next ten-minute boundary on live planning pages,
  with a setting to disable it.
- Core parsing, scheduling, change-routing, and renderer-lifecycle test suite.

### Changed

- Flexible tasks now stop at the planning cutoff instead of extending beyond
  the visible workday.
- Database changes rerender only affected Nautilus instances and are batched
  over a short debounce window.
- Referenced source blocks are tracked as renderer dependencies.
- Time ranges, duration tokens, progress markers, and completion timestamps
  use stricter validation.
- Tasks may exactly fill the available gap before a fixed event.

### Fixed

- Prevented stale asynchronous renders from overwriting newer planner state.
- Retired contexts whose Logseq renderer slots are no longer valid.
- Prevented an older context from deleting a newer replacement with the same
  block UUID.
- Cleared the clock timer and context registry when the plugin unloads.

## [0.1.0] - 2026-06-27

### Added

- Initial Logseq port with spiral visualization, fixed events, flexible tasks,
  manual ordering, durations, progress, completion overlays, custom red
  highlighting, block references, and click-to-progress interaction.

[0.2.0]: https://github.com/kuanding/Nautilus/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/kuanding/Nautilus/tree/v0.1.0
