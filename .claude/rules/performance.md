---
paths:
  - "src/features/**"
  - "src/shared/three/**"
  - "src/app/**"
  - "package.json"
---

# 程式碼分割、懶載入與效能

- `three`、`@react-three/*` 只能出現在動態載入的檔案，首次載入的程式不能包含它們。
- 動態載入一律提供 `SceneLoading`，並預留版面避免跳動。
- 大量重複的物件用 `InstancedMesh`；大量計算放 Web Worker，例如 `tileWorker.ts`。
- `useFrame` 裡不建立物件、不呼叫 `setState`；直接修改 ref。
- 自己建立的 geometry、material、texture 在卸載時 `dispose()`。
- 畫面沒有變化時不要持續重繪；像素比例維持 `SceneCanvas` 的上限 2。
- 目標：一般筆電 60 fps、手機 30 fps 以上；LCP 2.5 秒內、CLS 0.1 以下。沒有量過就不要說「變快了」。
