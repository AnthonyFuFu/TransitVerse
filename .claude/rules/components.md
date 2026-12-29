---
paths:
  - "src/**/*.tsx"
---

# 元件化與版型分離

- 外殼（`Brand`、`AppDock`）只在 `app/layout.tsx`，換頁時不重新建立；頁面不要自己放導覽。
- 每個體驗用 `Stage` 放 3D 畫布、`ViewIntro` 放標題，介面浮在上面。先用 `shared/ui`、`SceneCanvas`，不要重做。
- 3D 元件（畫布內）與 HTML 元件（畫布外）分成不同檔案，經由 store 溝通。
- 元件不能在 render 期間修改狀態或 ref；專案使用 React Compiler，不要習慣性加 `useMemo`、`useCallback`。
- `useEffect` 只用來同步外部系統，能在 render 算出來的值不要用 effect。
- 樣式用 CSS Modules 與 `shared/styles/tokens.css`，不寫死顏色與字級。
