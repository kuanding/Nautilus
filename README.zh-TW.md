# Nautilus for Logseq 使用說明

Nautilus 是一個給 Logseq 用的螺旋時鐘日計畫工具。

## 版本

| 版本 | 開啟或安裝 |
| --- | --- |
| Logseq 外掛 | 此 repository；請參考下方安裝說明 |
| 靜態網頁版 | [在 GitHub Pages 開啟 Nautilus](https://kuanding.github.io/Nautilus/) |
| Chrome 側邊欄版 | [載入 `chrome-extension` 資料夾](./chrome-extension/README.md) |

三個版本的介面都會告知使用者其他可用版本。最初概念來自 Tom Barys 的
[Nautilus for Roam Research](https://github.com/tombarys/roam-depot-nautilus)。

### 靜態網頁版

原始碼位於 [`html/`](./html)。網頁版不需要後端，會將每位使用者的日誌
儲存在自己的瀏覽器、隔日延續未完成任務、支援 JSON 備份／還原，並可跟隨
系統的淺色或深色主題。介面會依瀏覽器語言自動支援英文、繁體中文、日文、
韓文與泰文，也可在設定中手動選擇；字體、控制項、間距與螺旋圖亦會針對
高解析度螢幕連續縮放。每天可另存不排入時間表的工作筆記；收工摘要按鈕
會複製可分享的螺旋圖片，以及今天完成、需要繼續和工作筆記的文字清單。

這個專案是 Tom Barys 的 [Nautilus for Roam Research](https://github.com/tombarys/roam-depot-nautilus) 的非官方、獨立 Logseq port。原始的規劃概念、視覺設計，以及 ClojureScript 實作都來自 Roam 版本；這個 repository 的工作是把它改寫成 Logseq plugin，並適配 Logseq 的 block model 和 plugin API。

<img width="1229" height="904" alt="image" src="https://github.com/user-attachments/assets/7db34468-b50b-4876-b536-58bc9d3cc1eb" />


它會把今天的行程畫成一個 SVG 螺旋鐘：

- 固定時間的事件會放在實際時間上。
- 未完成的任務會自動塞進空檔。
- 在一般頁面及今天的 journal 頁面上，未完成任務會被推到現在時間之後，讓畫面一直反映「今天接下來還做得完什麼」。

顏色大致如下：

- 黃色：固定時間事件
- 藍色：待辦任務
- 灰色：已完成任務或已過期事件
- 紅色指針：現在時間

## 0.2.0 新功能

- 可將規劃截止時間設為 18:00–22:00。
- 直接看到今天排不下的任務、剩餘分鐘，並點擊名稱編輯 block。
- 更嚴格的時間解析、精準重畫與過期非同步渲染防護。
- 14 個核心自動回歸測試。

完整內容請見 [CHANGELOG](./CHANGELOG.md)。

## 安裝與載入

### 一般使用者

最簡單的方式是使用預先打包好的 release：

1. 到 GitHub Releases 下載 `logseq-nautilus-<version>.zip`。
2. 解壓縮。
3. 在 Logseq 開啟 Settings → Advanced。
4. 啟用 Developer mode。
5. 到 Plugins → Load unpacked plugin。
6. 選擇解壓縮後的 `logseq-nautilus` 資料夾。

也可以直接下載或 clone 這個 repository，然後在 Logseq 載入 repository 根目錄，或載入 `release/logseq-nautilus`。

這個 repo 已經包含建置好的 `dist/main.js`，所以只是要使用的話，不需要先執行 `npm install` 或 `npm run build`。

### 開發者

如果你要修改程式，先執行：

```bash
npm install
npm run build
```

安裝 dependencies 之後，請在 Logseq 載入：

```text
logseq-unpacked
```

不要載入 `dist`。

也不要在已經執行過 `npm install` 的情況下載入開發根目錄，因為根目錄會包含 `node_modules`。有些 Logseq 版本會掃整棵目錄，可能造成讀取很久甚至崩潰。`logseq-unpacked` 裡只放 Logseq 真正需要的檔案。

之後每次修改程式，只要重新執行：

```bash
npm run build
```

建置腳本會自動更新 `logseq-unpacked`。

## 基本用法

建議在今天的 journal 頁面最上方建立 Nautilus。

1. 在一個 block 裡輸入 `/Nautilus`
2. 它會插入：

```text
{{renderer :nautilus, 22, 30, 8}}
```

3. 把你的任務和事件縮排成這個 block 的子 block。

範例：

```text
{{renderer :nautilus, 22, 30, 8}}
  9:30-10:15 Standup
  TODO 寫 memo 120m
  12:30-13 Lunch
  TODO 回覆 Jack 10m
  DONE 整理筆記 30m d14:30
```

Nautilus 只讀取 renderer block 底下的子 block。任務不縮排的話，不會被排進螺旋圖。

## 任務與事件格式

### 固定時間事件

任何包含時間範圍的 row 都會被視為固定事件。

```text
9:30-10:15 Standup
12:30-13 Lunch
11am-2pm Workshop
```

支援：

- 24 小時制：`9:30-10:15`、`12:30-13`
- 12 小時制：`11am-2pm`
- 分隔符：`-`、`–`、`to`

事件會固定在指定時間，不會被自動移動。

### 任務

沒有時間範圍的 row 都會被視為任務。

```text
TODO Call Jack 10m
寫 memo 120m
整理 inbox
```

可以使用 Logseq marker：

```text
TODO
DOING
NOW
LATER
DONE
CANCELED
WAITING
```

`DONE`、`CANCELED`、`CANCELLED` 會被視為已完成。

## 時長

任務可以加上時長：

```text
TODO Call Jack 10m
TODO 寫報告 45min
TODO 深度工作 120m
```

支援：

- `Nm`
- `Nmin`

如果沒有寫時長，會使用設定裡的預設任務時長。

## 進度

可以用 `dNN%` 表示任務已完成多少。

```text
TODO 寫 memo 120m d50%
```

這代表原本 120 分鐘的任務已完成 50%，在螺旋圖上只會佔剩下 60 分鐘。

在今天的 journal 頁面上，也可以直接點藍色任務 slice：

- 每點一次增加 10%
- 到 100% 時會把 block 標成 `DONE`
- 同時加上完成時間，例如 `d14:30`

## 完成時間

已完成任務可以加上 `dHH:MM`：

```text
DONE 整理筆記 30m d14:30
```

Nautilus 會用灰色區段顯示它完成的位置。

## 紅色標記

可以在 plugin settings 裡設定一個「Red-color trigger word」。

例如設定：

```text
#TOP
```

然後在 row 裡加入：

```text
TODO 重要提案 60m #TOP
```

這個任務或事件就會用紅色顯示。

## 排程邏輯

Nautilus 的核心規則很簡單：

- 事件固定在指定時間。
- 任務依照子 block 順序排入空檔。
- 在一般頁面及今天的 journal 頁面上，未完成任務會順延到下一個 10 分鐘切點（例如現在是 17:01，就從 17:10 開始排），不會再出現在過去的時間。
- 彈性任務只會排到設定的規劃截止時間（預設 22:00）；排不進今天的任務會在螺旋圖下方列出名稱與剩餘分鐘數，點擊名稱可直接編輯該 block，避免畫面假裝今天還塞得下。
- 可在 Plugin settings 關閉自動順延；關閉後，任務會從設定的工作日開始時間排起。
- 任務如果放在某個事件後面，就不會被排到那個事件結束以前。

所以調整優先順序的方法就是重新排列子 block。

## 設定

Plugin settings 裡可以調整：

- Automatically postpone unfinished tasks：是否將未完成任務自動順延到下一個 10 分鐘切點（預設開啟）
- Workday start time：工作日開始時間，只支援 6、7、8 am
- Planning end time：停止排入彈性任務的時間，可選 18:00–22:00
- Default task duration：沒有寫時長時的預設任務分鐘數
- Max legend length：螺旋圖旁邊文字最多顯示幾個字元
- Red-color trigger word：紅色標記用的觸發字

Renderer macro 也可以直接覆蓋這些設定：

```text
{{renderer :nautilus, <legendLen>, <defaultDuration>, <workdayStartHours>, "<redTag>", <planningEndHours>}}
```

例如：

```text
{{renderer :nautilus, 22, 30, 8, "#TOP", 21}}
```

## 常見問題

### Logseq 載入很久或崩潰

如果你只是下載使用，請載入 repository 根目錄。

如果你已經執行過 `npm install`，請載入：

```text
logseq-unpacked
```

不要載入 `dist`。

如果之前已經載錯資料夾，請先在 Logseq plugins 裡移除或停用舊的 Nautilus plugin，再重新載入正確資料夾。

### 螺旋圖沒有出現任務

請確認任務是 renderer block 的子 block，也就是有縮排。

正確：

```text
{{renderer :nautilus, 22, 30, 8}}
  TODO 任務 30m
```

錯誤：

```text
{{renderer :nautilus, 22, 30, 8}}
TODO 任務 30m
```

### 紅色指針沒有出現

紅色指針和「把任務推到現在之後」會在一般頁面及今天的 journal 頁面生效。其他日期的 journal 頁面仍會以工作日開始時間作為排程起點。

## 開發指令

```bash
npm run build      # 打包 src -> dist/main.js，並同步 logseq-unpacked
npm run build:chrome # 將共用網頁核心與圖示同步至 chrome-extension
npm run release    # 產生給一般使用者直接載入的 release/logseq-nautilus
npm test           # 執行核心解析與排程測試
npm run watch      # 開發時持續重建
npm run typecheck  # TypeScript 型別檢查
```

執行期間的資料庫變更會依 block UUID 與 parent entity，只重畫受影響的
Nautilus 實例。被引用的來源 block 也會列為依賴；若 transaction 沒有提供
block 資訊，則會安全地退回重畫所有可見實例。非同步渲染使用 generation
guard，舊結果不能覆蓋新狀態；失效的 renderer slot 會在刷新時回收，plugin
卸載時也會清除時鐘 timer 與 context registry。

## Attribution / Credit

Nautilus 的概念、原始設計與 Roam 版實作 credit 屬於 Tom Barys 與 Nautilus for Roam Research 專案。這個 repository 是獨立的 Logseq port，並非原作者官方維護或背書的版本。

來源：

- 原始專案：[tombarys/roam-depot-nautilus](https://github.com/tombarys/roam-depot-nautilus)
- Logseq 與靜態網頁版：
  [Mick Huang / @kuanding](https://github.com/kuanding)
- 介紹文章：[Nautilus for Roam Research](https://freelancing.eu/news/nautilus-for-roam-research/)
