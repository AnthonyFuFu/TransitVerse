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
    ├── home/  twin/  learn/
    ├── game/             # 晶體收集（/game）+ GameSwitcher
    │   └── orb-rift/     # 法球裂境（/game/orb-rift）
    │       ├── core/     # 純 TS：迷宮生成（DCMG）、關卡、物理、陷阱、跳台（不依賴 React / three）
    │       ├── store/    # Zustand：關卡、設定、設計器、HUD
    │       ├── io/       # localStorage 最佳紀錄、通關進度
    │       ├── viewer/   # R3F 外殼 + 命令式 three.js 類別（材質、貼圖、物件池、特效）
    │       └── ui/       # HUD、小地圖、開始畫面、設定與設計器面板
    └── studio/           # 類 SketchUp 建模工具
        ├── core/         # 純資料：頂點/邊/面/群組、指令、undo（不依賴 React）
        ├── store/        # Zustand：doc + history + 選取 + 目前工具（core 與畫面之間的橋）
        ├── tools/        # 每個工具一個狀態機：Select、Line、Rect、Push/Pull、Paint、Tape、Move
        ├── csg/          # 布林運算（three-bvh-csg）與三角形轉回面，按下才載入
        ├── io/           # IndexedDB 存檔、模型檔驗證、GLB 匯出
        ├── viewer/       # R3F 依照 core 的資料畫出模型
        └── ui/           # 工具列、檢視列、選取操作列、狀態列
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
- [x] 5. Undo/redo、存到 IndexedDB、匯出 GLB（自動儲存 + 狀態顯示、損壞存檔自動忽略、新檔案可復原、GLB 通過 Khronos 驗證）
  - [ ] 之後可加：匯出/開啟 .json 模型檔（換電腦或備份用）；多個模型的檔案清單
- [x] 6. 進階：材質、量尺寸、移動、群組、布林運算
  - 油漆桶（B）：10 色調色盤；Shift 取代同色、Alt 吸色；推拉與挖洞會繼承顏色；GLB 依顏色分材質
  - 捲尺（T）：兩點距離 + ΔX/ΔY/ΔZ，標籤釘在 3D 空間
  - 移動（M）：選取或游標下的面／邊／群組；吸附會略過正在移動的幾何；可輸入距離
  - 群組（⌘G / ⌘⇧G）：雙擊進入編輯、Esc 離開；群組和外面不共用點與邊，互不牽動；存檔與 GLB 都保留群組
  - 布林運算：選兩個封閉群組 → 聯集／減去／交集（three-bvh-csg，按下才載入），結果轉回可推拉的面
  - 端點對齊推論：游標附近的端點、剛滑過的端點（最多 4 個）都是參考點；座標對齊時吸附，從參考點拉一條虛線（依方向著色）並在參考點畫圈；畫線、矩形、捲尺、移動都適用
  - 投影方式（O）：無透視（平行投影）／透視；「透視程度」15°–90°，調整時用 dolly zoom 保持模型大小不變
  - [ ] 已知限制：對齊只在地面與平行於軸向的面上運作（斜面上不做）
  - [ ] 已知限制：群組不能巢狀；解散群組後，和外面重疊的點不會自動合併
  - [ ] 已知限制：布林運算只接受封閉實體；結果的顏色只保留原本的面色（沒有材質貼圖）
  - [ ] 之後可加：捲尺拉出參考線；移動時按 ⌘ 複製；群組改名、元件（多個副本共用同一份幾何）

---

## 其他練功方向（之後再挑）

- [x] **CyberTwin 接真實資料**：OSM 精簡模型，列車用 InstancedMesh；`/api/transit` 在有 TDX 金鑰時取臺鐵 TrainLiveBoard、北捷 LiveBoard，否則依班距模擬
  - [x] 全臺北市：12 區區界、約 7.8 萬棟建築切成 500 m 二進位區塊（`scripts/twin/build-taipei-city.mjs`），依鏡頭串流載入、離開就釋放；整個路網含分支線
  - [x] 滑鼠操作與建模頁統一：左鍵選取、中鍵平移、右鍵旋轉
  - [ ] 拿到 TDX 金鑰後實測即時解析（欄位名稱是照文件寫的，還沒用真資料驗證）
  - [ ] 北捷官方列車位置 API（需申請）可取代由到站時間反推的位置
  - [ ] 路線改成地下（剖面或半透明地面）
  - [ ] 觸控板操作（沒有中鍵）：例如 Shift + 右鍵平移；「回到正北」按鈕
  - [ ] 建模頁左鍵拖曳框選
- [ ] **物理小遊戲**：`@react-three/rapier` 做駕駛或疊積木
- [ ] **Shader 練習**：自訂 GLSL 做水面、霓虹城市、粒子
- [ ] **程序化城市**：用演算法生成路網和建築，可以和 Twin 結合

> 建模工具最能累積功力：raycast、幾何運算、狀態管理、UI 全部都會碰到，所以先做它。
