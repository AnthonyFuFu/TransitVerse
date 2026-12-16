# 🚆 TransitVerse

**TransitVerse** 是一個探索交通數位分身與 3D 互動體驗的實驗專案。

專案目前分成兩個方向：

- **CyberTwin**：以 3D 場景呈現示意捷運路線、車站與列車。
- **3D 小遊戲**：透過晶體收集遊戲，練習 3D 場景、鍵盤操作與物件互動。

> 目前 CyberTwin 使用靜態示意資料，尚未連接真實交通資訊。

---

## ✨ 功能

### CyberTwin

- 以 3D 場景呈現示意城市、捷運路線、車站和列車
- 可拖曳旋轉場景，也可使用滾輪縮放
- 點選車站查看站點資訊
- 標示目前為靜態示意場景，非即時交通資料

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
| `/twin` | CyberTwin 捷運示意場景 |
| `/game` | 晶體收集小遊戲 |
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
- [x] 建立 CyberTwin 靜態示意場景
- [ ] 串接公開交通資料
- [ ] 將交通資料座標轉換為 3D 場景位置
- [ ] 評估地圖與地理空間資料的整合方式

---

## ⚠️ 資料與場景說明

目前 CyberTwin 中的路線、車站、列車和位置皆為**靜態示意資料**，不代表真實交通系統，也不提供即時交通資訊。

未來若串接公開交通資料，會依資料來源、更新頻率、授權條款與資料精度調整實作方式。

---

## 📄 專案狀態

本專案目前處於學習與原型開發階段，功能和架構可能持續調整。
