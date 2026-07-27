# Nautilus Static / Nautilus 靜態網頁版

[English](#english) · [繁體中文](#繁體中文)

**Live web app / 線上使用：<https://kuanding.github.io/Nautilus/>**

Nautilus Static is a local-first spiral day planner that runs entirely in the
browser. It has no backend, account, build step, or third-party runtime
dependency.

Nautilus Static 是完全在瀏覽器中執行的 local-first 螺旋日計畫工具，不需要後端、
帳號、建置步驟或第三方 runtime。

Other editions / 其他版本：

- [Chrome side panel / Chrome 側邊欄版](../chrome-extension/README.md)
- [Logseq plugin / Logseq 外掛](../README.md)
- [Original Roam project / 原始 Roam 專案](https://github.com/tombarys/roam-depot-nautilus)

## English

### Features

- A Logseq-inspired block editor with mouse and touch drag-and-drop.
- Flexible tasks that move forward around fixed events and the current time.
- Durations, progress, urgent markers, completion timestamps, and overflow
  warnings.
- One journal per date with automatic carry-over of unfinished flexible tasks.
- Per-day work notes that stay outside the schedule.
- A rich end-of-day summary containing the spiral image, completed work,
  continuing work, and notes for pasting into email, notes, or chat.
- Browser `localStorage` persistence and JSON backup/restore.
- Markdown and plain-text import.
- Responsive desktop/mobile layouts.
- System, light, and dark themes.
- Automatic browser-language support for English, Traditional Chinese,
  Japanese, Korean, and Thai, plus a manual language override.
- Adaptive typography, controls, spacing, and spiral sizing for high-resolution
  and ultrawide displays.

### Block syntax

| Purpose | Example |
| --- | --- |
| Flexible task | `TODO Write proposal 45m` |
| Fixed event | `13:30-14:15 Team sync` |
| Progress | `TODO Write proposal 45m d50%` |
| Urgent task | `TODO Call client 15m !!!` |
| Completed task | `DONE Write proposal 45m d16:20` |

Press Enter to create the next block, Tab or Shift+Tab to change indentation,
and drag the handle to reprioritize. Clicking a task on the spiral increases its
progress by 10%.

### Storage and daily carry-over

All journals, blocks, and settings are saved automatically to `localStorage`
for the current website origin. When Nautilus is opened on a new day, it keeps
the previous journal and carries unfinished flexible tasks into the new one.
Completed tasks and fixed events stay on their original dates.

Use **Backup** to download every journal and setting as JSON. The same file can
be restored with **Import** in another browser.

Browser storage is not committed to GitHub. Clearing site data, using private
browsing, or moving the app to another domain creates a different storage
space, so download backups regularly.

### Run locally

```powershell
python -m http.server 8080 --directory html
```

Open <http://localhost:8080>.

### Deploy to GitHub Pages

This repository includes
[`deploy-pages.yml`](../.github/workflows/deploy-pages.yml), which publishes
the contents of `html/` without a build step.

1. Push the repository to GitHub on the `main` branch.
2. Open **Settings → Pages** in `kuanding/Nautilus`.
3. Under **Build and deployment**, select **GitHub Actions** as the source.
4. Run **Deploy Nautilus Static to GitHub Pages** from the Actions tab, or push
   a change under `html/`.
5. Open <https://kuanding.github.io/Nautilus/>.

### Attribution

The Nautilus planning concept, visual direction, and original ClojureScript
implementation were created by **Tom Barys** for Nautilus for Roam Research:

- Original repository:
  [tombarys/roam-depot-nautilus](https://github.com/tombarys/roam-depot-nautilus)
- Original author: [Tom Barys](https://github.com/tombarys)

The independent Logseq port and this static browser adaptation are maintained
by **Mick Huang**:

- Repository: [kuanding/Nautilus](https://github.com/kuanding/Nautilus)
- Maintainer: [Mick Huang / @kuanding](https://github.com/kuanding)

This is an independent adaptation and is not affiliated with or endorsed by
the original author. The repository is distributed under the
[MIT License](../LICENSE).

---

## 繁體中文

### 功能

- 類似 Logseq 的區塊編輯器，支援滑鼠與手機觸控拖放排序。
- 彈性任務會避開固定事件，並依照現在時間自動往後順延。
- 支援時長、進度、緊急標記、完成時間戳與當日容量警告。
- 每個日期都有獨立日誌，隔日自動延續未完成的彈性任務。
- 每日工作筆記會獨立保存，不佔用時間表。
- 收工摘要包含螺旋圖片、已完成、需繼續與工作筆記，可貼到郵件或其他工具。
- 使用瀏覽器 `localStorage` 自動儲存，並支援完整 JSON 備份與還原。
- 可匯入 Markdown 與純文字。
- 桌面與手機響應式介面。
- 跟隨系統、淺色及深色主題。
- 依瀏覽器語言自動支援英文、繁體中文、日文、韓文及泰文，也可手動覆寫。
- 高解析度與超寬螢幕會連續調整字體、控制項、間距、螺旋圖及標籤大小。

### 區塊語法

| 用途 | 範例 |
| --- | --- |
| 彈性任務 | `TODO Write proposal 45m` |
| 固定事件 | `13:30-14:15 Team sync` |
| 任務進度 | `TODO Write proposal 45m d50%` |
| 緊急任務 | `TODO Call client 15m !!!` |
| 已完成任務 | `DONE Write proposal 45m d16:20` |

在區塊中按 Enter 建立下一個區塊，使用 Tab 或 Shift+Tab 調整縮排，拖曳把手
可重新排列優先順序。點擊螺旋上的任務會增加 10% 進度。

### 瀏覽器儲存與每日延續

所有日誌、區塊與設定都會自動儲存在目前網站來源（origin）的
`localStorage`。新的一天第一次開啟 Nautilus 時，系統會保留前一天的日誌，
並把尚未完成的彈性任務帶入新的一天；已完成任務與固定事件則留在原日期。

按下「備份」可將所有日期與設定下載成 JSON；在另一個瀏覽器使用「匯入」
即可還原。

這些瀏覽器資料不會寫回 GitHub。清除網站資料、使用無痕模式或更換網域都會
產生不同的儲存空間，因此建議定期下載備份。

### 本機執行

```powershell
python -m http.server 8080 --directory html
```

接著開啟 <http://localhost:8080>。

### 部署到 GitHub Pages

本 repo 已加入
[`deploy-pages.yml`](../.github/workflows/deploy-pages.yml)，會直接發佈
`html/`，不需要建置步驟。

1. 將 repo 的 `main` branch 推送到 GitHub。
2. 前往 `kuanding/Nautilus` 的 **Settings → Pages**。
3. 在 **Build and deployment** 將來源設為 **GitHub Actions**。
4. 從 Actions 頁面執行 **Deploy Nautilus Static to GitHub Pages**，或推送
   `html/` 內的變更。
5. 開啟 <https://kuanding.github.io/Nautilus/>。

### 原作者與維護者

Nautilus 的規劃概念、視覺方向與原始 ClojureScript 實作來自
**Tom Barys** 為 Roam Research 製作的 Nautilus：

- 原始 repo：
  [tombarys/roam-depot-nautilus](https://github.com/tombarys/roam-depot-nautilus)
- 原作者：[Tom Barys](https://github.com/tombarys)

獨立的 Logseq port 與此靜態網頁版由 **Mick Huang** 維護：

- 目前 repo：[kuanding/Nautilus](https://github.com/kuanding/Nautilus)
- 維護者：[Mick Huang / @kuanding](https://github.com/kuanding)

本專案是獨立改作，未獲原作者官方維護或背書。Repo 採用
[MIT License](../LICENSE)。
