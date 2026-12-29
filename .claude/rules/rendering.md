---
paths:
  - "src/app/**"
  - "src/features/**/*View.tsx"
  - "src/features/**/server/**"
  - "next.config.ts"
---

# SPA 與 SSR、SSG、CSR

| 內容 | 方式 |
| --- | --- |
| 頁面外框、標題、說明文字 | Server Component，建置時產生（SSG） |
| 3D 場景、編輯器、遊戲 | CSR：`next/dynamic` 加 `ssr: false` |
| 取決於時間或金鑰的資料 | Route Handler，在請求時執行（`await connection()`） |

- 靜態匯出版沒有伺服器：新的伺服器功能都要有前端可用的替代，例如模擬資料。不能依賴 Server Actions 或 middleware。
- `"use client"` 放在最靠近互動的元件，不要放在 `page.tsx`；說明文字留在伺服器端，沒有 JavaScript 也看得到。
- 站內換頁用 `<Link>` 或 `router.push`，不整頁重載。
- 值得分享的體驗才有自己的路由；切換工具與面板用狀態，不換網址。
- 第一次產生的畫面要與伺服器的 HTML 相同；時間、亂數、`localStorage` 在掛載後才使用。
