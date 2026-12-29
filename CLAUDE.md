@AGENTS.md

# TransitVerse 開發方式

架構與開發原則見 [TODO.md](TODO.md)；工程原則與工作流程採用土豆姐（Lauren Tan, @poteto）的
[brainmaxxing](https://github.com/poteto/brainmaxxing)（MIT，見 `brain/LICENSE-brainmaxxing.txt`）。

## 指令

- 開發：`npm run dev`，網址 http://localhost:3000
- 完成前必跑：`npm run check`（型別、lint、測試）；單一測試：`npx vitest run <檔案>`
- 重建臺北市地圖資料：`node scripts/twin/build-taipei-city.mjs`

## 必須遵守

- **先問再做**：push、部署每次都要使用者同意；上一次的同意不能沿用。push 到 `master` 會觸發 CI 建置與發布。
- TDX 金鑰只放 `.env.local`，只在伺服器端使用；不能放進 `NEXT_PUBLIC_*`、Git 或輸出。沒有金鑰也要能執行，改用模擬資料。
- 模擬的列車位置要標示為模擬，不能寫成即時位置。
- **兩種建置都要能過**：正式站用 `standalone`；GitHub Pages 用靜態匯出（`GITHUB_PAGES=true`），CI 會先移除 `src/app/api/transit/route.ts`，所以其他程式不能 import 它。連結與靜態檔路徑要考慮 `basePath`。
- 地圖資料只能用 OpenStreetMap 這類授權允許的來源，不能擷取 Google 地圖的 3D 圖磚。

## Brain

`brain/` 是跨 session 的持久記憶（也是 Obsidian vault），開工時 hook 會注入 `brain/index.md`。

- **先讀。** 動手前讀和任務相關的 brain 檔案；原則在 `brain/principles.md`。
- **寫入。** 犯錯、被糾正、學到值得下次知道的 codebase 知識後寫入（用 `brain` skill 的格式）。
- **結構。** 一個主題一個檔案；目錄用 `[[wikilink]]` 索引，索引不放內容。
- **維護。** 刪除過時的筆記和產物。

## 工作習慣

1. **先複述再動手**：非小改動，先用自己的話說一次目標、範圍和「做完」的樣子，有歧義就問。
2. **反過來問我**：需求不清楚時，一次問一題具體選項，把我腦中的經驗問出來，不要猜。
3. **證明它能動**：`npm run check`（型別 + lint + 測試）必須通過，交付要附可驗證的證據（見 `brain/codebase/verify-changes.md`），只說「編譯過了」不算。
4. **把教訓寫進結構**：同樣的錯再犯，優先改成 lint 規則、型別或腳本，其次才寫進 brain。
   例：core/ 不得依賴 React / three / zustand 或上層，由 `eslint.config.mjs` 強制。

## Skills

| 時機 | Skill |
| --- | --- |
| 跨 3 個以上檔案或新架構，先拆階段計畫（只寫計畫不實作） | `/plan` |
| 審查變更或計畫（依原則，給編號問題與選項） | `/review` |
| 收尾、或被糾正之後，把學到的寫進 brain | `/reflect` |
| brain 累積一段時間後，修剪與提煉原則 | `/meditate` |
| 偶爾挖過去的對話找漏掉的模式 | `/ruminate` |
| UI / 3D | `frontend-design`、`glass-ui`、`threejs-*` |
