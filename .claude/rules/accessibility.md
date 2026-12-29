---
paths:
  - "src/**/*.tsx"
  - "src/**/*.css"
---

# 無障礙設計

- 用正確的 HTML：換頁用連結，動作用 `<button type="button">`，不要在 `div` 上綁點擊。
- 每頁只有一個 `h1`，標題層級不跳級；主要內容放在唯一的 `<main>`。
- 每個輸入欄位都有 `<label>` 或 `aria-label`，不能只靠 placeholder。只有圖示的按鈕要有 `aria-label`，裝飾圖示加 `aria-hidden="true"`。
- 有意義的圖片寫 `alt`，裝飾圖片用 `alt=""`。
- 只用鍵盤要能完成所有操作：Tab 順序合理、看得到焦點、Esc 能關閉選單與對話框，關閉後焦點回到原本的按鈕。
- 開關與選取狀態用 `aria-expanded`、`aria-pressed`、`aria-current` 表示；狀態更新用 `role="status"`，錯誤用 `role="alert"`。
- 文字與背景對比至少 4.5:1（大字 3:1）；不能只用顏色表達意思。
- 尊重 `prefers-reduced-motion`；會自動播放的內容要能暫停。
- 畫布的內容螢幕閱讀器讀不到：用 `Stage` 的 `label` 說明，重要資訊（列車、分數、選取的物件）要有 HTML 文字。
- 重要動作不能只靠拖曳，要有按鈕或鍵盤的替代；快捷鍵不能在輸入文字時觸發。
- 減少動態時，停止自動旋轉與鏡頭飛行（`usePrefersReducedMotion`）。
