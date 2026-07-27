# Nautilus Chrome Side Panel / Chrome 側邊欄版

[English](#english) · [繁體中文](#繁體中文)

## English

Nautilus brings the local-first spiral day planner to Chrome's native side
panel. It needs no account or backend: journals and settings stay in this
extension's browser storage.

### Install from source

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the `chrome-extension` folder.
5. Pin Nautilus, then click its toolbar icon to open the side panel.

Chrome 114 or newer is required. Use the **Blocks** and **Spiral** tabs to
switch between editing and the compact schedule. Blocks support mouse, pen, and
touch drag-and-drop. Per-day work notes are saved outside the schedule. The
end-of-day button copies a spiral image and text lists of completed and
continuing work for pasting elsewhere. Backup and restore are available from
settings.

Other editions:

- [Web app](https://kuanding.github.io/Nautilus/)
- [Logseq plugin](https://github.com/kuanding/Nautilus)
- [Original Roam Research project by Tom Barys](https://github.com/tombarys/roam-depot-nautilus)

Privacy: this extension requests Chrome's `sidePanel` permission and asks for
the optional `clipboardWrite` permission only when you first copy an end-of-day
summary. It has no host permissions, clipboard-read access, analytics, remote
scripts, account access, or network storage.

## 繁體中文

Nautilus Chrome 版使用原生側邊欄呈現 local-first 螺旋日計畫。它不需要
帳號或後端；日誌與設定只保存在這個 extension 的瀏覽器儲存空間。

### 從原始碼安裝

1. 下載或 clone 此 repository。
2. 開啟 `chrome://extensions`。
3. 啟用「開發人員模式」。
4. 選擇「載入未封裝項目」，指定 `chrome-extension` 資料夾。
5. 將 Nautilus 固定在工具列，點擊圖示即可開啟側邊欄。

需要 Chrome 114 或更新版本。使用「區塊／螺旋」分頁切換編輯與精簡
排程；區塊支援滑鼠、觸控筆與觸控拖放。每日工作筆記不會佔用時間表；
收工摘要可複製螺旋圖片、已完成與需繼續的文字清單。設定中可備份及還原資料。

其他版本：

- [網頁版](https://kuanding.github.io/Nautilus/)
- [Logseq 外掛](https://github.com/kuanding/Nautilus)
- [Tom Barys 的原始 Roam Research 專案](https://github.com/tombarys/roam-depot-nautilus)

隱私：extension 固定要求 Chrome 的 `sidePanel` 權限；只有第一次複製收工摘要
時才會詢問選用的 `clipboardWrite` 權限。它沒有網站存取、剪貼簿讀取、
分析追蹤、遠端程式碼、帳號存取或雲端儲存。
