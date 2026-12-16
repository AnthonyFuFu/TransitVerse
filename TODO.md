# TransitVerse 待辦事項

> 以 three.js / React Three Fiber 為核心的 3D 練功專案。
> 主線：做一個類似 SketchUp 的瀏覽器建模工具（Studio）。

---

## 開發原則

### SPA（非同步、不整頁重載）
- 換頁一律用 `<Link>` / `router.push`，只替換變動的區塊，外殼（導覽、Dock）常駐不重繪。
- 3D 模組一律非同步載入：`next/dynamic`（`ssr: false`）+ `<Suspense>` + 載入中畫面，首屏不被 three.js 卡住。
- 資料非同步取得（之後的 TDX API、IndexedDB 存檔），UI 先出現、資料到了再局部更新，不阻塞畫面。
- Studio 內部完全由狀態驅動：切工具、開面板、選取都不換路由、不重載。
- 只有「值得分享網址」的頂層體驗才有自己的路由（`/studio`、`/twin`、`/game`、`/learn-3d`）。

### UI
- 依 `.claude/skills/frontend-design` 決定視覺方向，依 `.claude/skills/glass-ui` 做玻璃材質。
- 玻璃只用在浮在 3D 畫布上的介面（工具列、面板、Dock），同時最多 3–5 個。

---

## 整體架構

```
src/
├── app/                  # 只放路由外殼，越薄越好
├── shared/
│   ├── ui/               # 玻璃元件：GlassPanel、GlassToolbar、GlassButton、GlassDock
│   ├── three/            # 共用 Canvas、燈光、環境、相機控制
│   └── styles/           # design tokens
└── features/
    ├── home/  twin/  game/  learn/
    └── studio/           # 類 SketchUp 建模工具
        ├── core/         # 純資料：頂點/邊/面/群組、指令、undo（不依賴 React）
        ├── store/        # Zustand：doc + history + 選取 + 目前工具（core 與畫面之間的橋）
        ├── tools/        # 每個工具一個狀態機：Line、Rect、Push/Pull、Move、Select
        ├── viewer/       # R3F 依照 core 的資料畫出模型
        └── ui/           # 工具列、屬性面板、圖層
```

### 建模工具設計
參考 [Pascal Editor](https://www.mintlify.com/pascalorg/editor/concepts/architecture)（R3F + Zustand，core / viewer / editor 三層）與 three.js 官方編輯器的 command pattern。

- **資料和畫面分開**：模型是純資料，R3F 只負責把資料畫出來 → 存檔、undo、匯出都單純。
- **所有修改都走指令**：`AddFaceCommand`、`PushPullCommand`… → undo/redo 自然就有。幾何操作用指令比快照合適。
- **工具 = 狀態機**：滑鼠事件 → raycast → 吸附/推斷（端點、中點、軸向）→ 預覽 → 確認。
- **套件**：`zustand`、`three-mesh-bvh`（加速 raycast）、`three-bvh-csg`（布林運算，後期）。drei 現成可用：`Grid`、`GizmoHelper`、`Edges`。

---

## 設計方向：「黃昏的城市模型」

首頁不用卡片，改成會動的 3D 低多邊形城市，列車在裡面繞行，玻璃介面浮在場景上。

| 名稱 | 色碼 | 用途 |
|---|---|---|
| 夜靛 | `#1B2340` | 場景天空 / 底色（不用死黑） |
| 霧藍 | `#4A5B82` | 建築、地面 |
| 紙白 | `#EEF1F6` | 文字 |
| 號誌琥珀 | `#FFB547` | 唯一強調色：目前工具、主要按鈕 |
| 線框青 | `#8AD4FF` | 建模時的選取與吸附提示 |

- 字體：中文 Noto Sans TC、英文 Instrument Sans（`next/font`）
- 版面：所有頁面共用一個外殼，畫布滿版，介面浮在上面，底部是玻璃 Dock
- 原則：大膽只放在 3D 場景本身，玻璃介面安靜克制；動畫只回應使用者操作
- 避免：全大寫小標、`01 / 02` 編號（內容不是順序時）、卡片格狀排版

---

## 開發順序

- [x] 0. 安裝 skill：frontend-design、threejs-*（r3f / interaction / geometry / performance）、glass-ui
- [x] 1. UI 基礎：design tokens、玻璃元件、資料夾改成按功能切分、共用外殼 + Dock、新首頁（3D 城市模型）
- [x] 2. Studio 骨架：無限網格、相機控制、工具列、選取（含刪除、undo/redo、視角切換）
- [x] 3. 畫線和矩形，加上端點 / 中點 / 軸向吸附（含數值輸入、在面上畫矩形會挖洞）
  - [ ] 已知限制：新線與既有線交叉時不會自動切分；只有「點回起點」才會封閉成面
  - [ ] 已知限制：矩形碰到宿主面的邊界時不會切分該面（會和它重疊）
- [x] 4. 推拉（Push/Pull），把面長成實體（盒子頂面直接拉高/壓低、地面的面長成封閉實體、面上的矩形推成凹槽或凸台）
  - [ ] 已知限制：鄰面「部分垂直」的面會走長出模式，新牆可能和既有面重疊
  - [ ] 已知限制：壓過頭（例如盒子頂面壓到比底面還低）不會被擋下，幾何會翻轉
  - [ ] 之後可加：雙擊面重複上次距離（SketchUp 的習慣操作）
- [ ] 5. Undo/redo、存到 IndexedDB、匯出 GLB
- [ ] 6. 進階：群組、量尺寸、材質、布林運算

---

## 其他練功方向（之後再挑）

- [ ] **CyberTwin 接真實資料**：台灣 TDX 公共運輸 API，練座標轉換和 instancing（一次畫上千輛車）
- [ ] **物理小遊戲**：`@react-three/rapier` 做駕駛或疊積木
- [ ] **Shader 練習**：自訂 GLSL 做水面、霓虹城市、粒子
- [ ] **程序化城市**：用演算法生成路網和建築，可以和 Twin 結合

> 建模工具最能累積功力：raycast、幾何運算、狀態管理、UI 全部都會碰到，所以先做它。
