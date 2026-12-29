---
paths:
  - "src/app/**"
  - "public/**"
---

# SEO 與 Meta 管理

- 每個路由的 `page.tsx` 都匯出自己的 `metadata`：標題「頁面名稱 · TransitVerse」與說明，不重複。
- 共用的 `metadataBase`、`openGraph`、`twitter` 寫在 `app/layout.tsx`，頁面只覆寫不同的部分。
- `metadata` 只能從 Server Component 匯出，不要為了互動把 `page.tsx` 改成 Client Component。
- 圖片與 canonical 要考慮 `basePath`，並以正式網址為準；GitHub Pages 版本不能成為另一個被收錄的版本。
- 用 `app/sitemap.ts`、`app/robots.ts` 產生對應檔案，兩種建置都要能輸出。

## 尚未達到

- 只有法球裂境有自己的標題與說明，其他頁面都共用網站的預設值。
- 沒有 Open Graph、canonical、sitemap 與 robots。
