# 🚆 TransitVerse

**TransitVerse** 是一個探索交通數位分身與 3D 互動體驗的實驗專案。

專案目前分成兩個方向：

- **CyberTwin**：臺北市 12 個行政區的精簡 3D 地圖（OpenStreetMap），整個捷運、臺鐵、高鐵路網的列車在路線上移動。
- **3D 小遊戲**：透過晶體收集遊戲，練習 3D 場景、鍵盤操作與物件互動。

> 列車預設依班距模擬；在 `.env.local` 設定 TDX 金鑰後，臺鐵與北捷改用 TDX 即時資料推算位置。

---

## ✨ 功能

### CyberTwin

- 臺北市 12 個行政區的區界，以及約 7.8 萬棟建築，資料來自 OpenStreetMap
- 建築分成 500 公尺的區塊，**只載入鏡頭附近的區塊**：在 Web Worker 解碼與三角化，離開範圍就從 GPU 釋放；拉遠到全市時不載入建築
- 捷運（含新北捷運、輕軌、分支線）、臺鐵、高鐵共 11 條路線、14 種列車服務
- 列車依班距模擬；有 TDX 金鑰時，臺鐵與北捷改用即時資料（其他路線仍為模擬）
- 點行政區看面積、建築數和車站；點列車看方向與下一站；點車站看各方向下一班的時間
- 路線圖例可以開關各條路線
- 滑鼠操作和建模頁一致：**左鍵選取、中鍵拖曳平移、右鍵拖曳旋轉、滾輪縮放**

#### 接上 TDX 即時資料

1. 到 [TDX 運輸資料流通服務](https://tdx.transportdata.tw/) 註冊會員，取得 Client Id 與 Client Secret
2. 在專案根目錄建立 `.env.local`（已被 git 忽略）：

   ```bash
   TDX_CLIENT_ID=你的-client-id
   TDX_CLIENT_SECRET=你的-client-secret
   ```

3. 重新啟動 `npm run dev`。金鑰只在伺服器端（`/api/transit`）使用，不會送到瀏覽器

#### 重建地圖資料

```bash
node scripts/twin/build-taipei-city.mjs   # 從 Overpass API 下載（快取在 .cache/），輸出 public/data/twin/taipei/
```

### 小遊戲：晶體收集

- 使用 WASD 或方向鍵移動玩家
- 收集場景中的晶體
- 完成後可以重新開始

### Three.js 基礎場景

- 展示可旋轉的 3D 方塊
- 支援視角旋轉與縮放
- 可與 3D 物件互動

---

## 🧰 使用技術

- Next.js
- React
- TypeScript
- Three.js
- React Three Fiber
- Drei

---

## 📋 環境需求

請先安裝：

- Node.js
- npm

---

## 🚀 安裝與啟動

### 安裝套件

在專案根目錄執行：

```bash
npm install
```

### 啟動開發伺服器

```bash
npm run dev
```

### 開啟網站

在瀏覽器前往：

```text
http://localhost:3000
```

---

## 🗺️ 頁面導覽

| 路徑 | 說明 |
| --- | --- |
| `/` | 首頁：會動的 3D 城市模型 |
| `/studio` | 建模工作區（類 SketchUp，開發中） |
| `/twin` | CyberTwin：台北車站周邊 3D 模型與列車位置 |
| `/api/transit` | 列車資料（有 TDX 金鑰時為即時，否則回報使用模擬） |
| `/game` | 晶體收集小遊戲 |
| `/game/orb-rift` | 法球裂境：傾斜平台走迷宮（設計導向迷宮生成、30 關、自由設計器） |
| `/learn-3d` | Three.js / React Three Fiber 基礎場景 |

---

## 📁 專案結構

```text
src/
├── app/            # 路由外殼（每個 page 只組裝 feature 的 View）
├── shared/
│   ├── ui/         # 玻璃元件、Dock、Stage
│   ├── three/      # 共用 SceneCanvas、palette
│   ├── hooks/
│   └── styles/     # design tokens
└── features/
    ├── home/  studio/  twin/  game/  learn/
```

3D 場景一律用 `next/dynamic`（`ssr: false`）非同步載入；外殼（品牌、Dock）在換頁時常駐不重繪。
詳細架構與待辦見 [TODO.md](TODO.md)。

---

## 🧭 開發規劃

- [x] 建立專案首頁與基本導覽
- [x] 建立 Three.js / React Three Fiber 基礎場景
- [x] 建立晶體收集小遊戲原型
- [x] 移植法球裂境（傾斜迷宮，core / store / viewer / ui / io 分層）
- [x] 建立 CyberTwin 靜態示意場景
- [x] 串接公開交通資料（TDX：臺鐵、北捷）
- [x] 將交通資料座標轉換為 3D 場景位置
- [x] 地圖資料改用 OpenStreetMap（Google 地圖條款不允許擷取 3D 圖磚幾何）

---

## ⚠️ 資料與場景說明

- 地圖資料 © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors，以 ODbL 授權。約六成建築沒有高度資料，高度依建築類型估算
- 路線畫在地面上（實際多在地下），只是示意
- 沒有 TDX 金鑰時，列車位置依班距模擬，**不是即時位置**
- 有金鑰時，位置由 TDX 的車站狀態與預估到站時間推算，不是 GPS 位置；高鐵與機場捷運沒有公開的即時位置，一律模擬

---

## 📄 專案狀態

本專案目前處於學習與原型開發階段，功能和架構可能持續調整。
