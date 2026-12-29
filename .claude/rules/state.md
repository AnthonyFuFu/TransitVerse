---
paths:
  - "src/features/**"
  - "src/shared/**"
---

# 狀態管理

| 狀態 | 放在哪裡 |
| --- | --- |
| 單一元件的開關與輸入 | `useState` |
| 介面與 3D 都要用的狀態 | 該功能 `store/` 的 Zustand |
| 每一格都在變的位置、速度 | `useRef` 或 `core/` 的物件，不放進 store |
| 使用者的作品與紀錄 | `io/`（IndexedDB、localStorage），讀取時檢查版本與格式 |
| 伺服器資料 | 該功能的 hook，例如 `useTransit` |

- 每個功能一個 store，不建立全站的大 store。
- 元件用 selector 只取需要的欄位，不要取整個 store。
- 能算出來的值不另外存；更新用不可變的寫法，復原才會正確。
