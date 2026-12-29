# 系統設計：功能切分與分層

- 依功能切分：`src/features/<功能>/`。功能之間不互相 import，共用的才移到 `src/shared/`；`shared/` 不能 import `features/`。
- `src/app/` 只放路由、metadata 與組合，不寫邏輯。
- 較大的功能（`studio`、`orb-rift`）分層，方向固定往下：

| 層 | 負責 |
| --- | --- |
| `ui/`、`viewer/` | 介面與 3D 呈現 |
| `store/` | Zustand 狀態與指令 |
| `io/` | 儲存、匯入、匯出 |
| `core/` | 純 TypeScript 的資料與計算，由 ESLint 強制不依賴 React、three、zustand |

- 小功能不需要硬分四層；檔案變多、需要測試計算時再拆。
- 模型的修改都經由指令，才有復原與重做。
- 只在伺服器使用的程式（TDX 金鑰）放 `server/`，不能被 Client Component import。
