# AURA Mirror — AI 智慧魔鏡系統（網頁版期末專題）

一款以 **電腦螢幕 1:1 全螢幕比例（`100vw × 100vh`）** 設計的智慧魔鏡網頁應用程式，支援 **e-Family（智慧家庭）** 與 **e-Company（智慧企業）** 雙模式，並整合臉部辨識、語音辨識、TTS 語音播報、即時影像處理、AR 虛擬穿戴、AI 造型生圖、IoT 家電中控、LINE Bot 雙向互動與 MP3 / Video 影音播放。

---

## 快速啟動（免安裝任何套件）

本專案後端使用 **Node.js 內建模組**（無需 `npm install`），複製到任何有 Node.js 的電腦即可直接展示：

1. **方式一**：雙擊資料夾內的 `start.bat`（會自動啟動伺服器並開啟瀏覽器）。
2. **方式二**：在終端機執行：
   ```bash
   node server.js
   ```
3. 開啟瀏覽器前往 `http://localhost:3000`，點擊右上角 **「⛶ 全螢幕」** 或按 `F11` 即可獲得 1:1 電腦螢幕比例魔鏡體驗。

> 💡 建議使用 **Chrome 或 Edge** 瀏覽器，以獲得最完整的 Webcam、Web Speech API（中文語音辨識）與 TTS 語音朗讀支援。

---

## 已整合功能與技術總覽

| 技術模組 | 實作內容 | 對應檔案 |
| :--- | :--- | :--- |
| **電腦螢幕 1:1 魔鏡介面** | `100vw × 100vh` 寬螢幕 HUD 網格、鏡頭鏡像模式／實體雙面鏡純黑模式切換、全螢幕 API | `public/index.html`, `public/styles.css` |
| **Face Recognition 臉部辨識** | 臉部偵測框追蹤、8×8 空間特徵向量擷取與餘弦相似度比對、成員註冊與身份切換、訪客告警 | `public/js/vision-ar.js` |
| **Image Processing 影像處理** | Canvas 像素級濾鏡（美肌柔光、Sobel 邊緣素描、賽博霓虹、偽彩熱像儀、電影黑白）與即時光照／氣色分析 | `public/js/vision-ar.js` |
| **Augmented Reality (AR)** | 依臉部偵測框即時錨定 AR 穿戴（賽博墨鏡、皇冠、貓耳、戰術 HUD 面罩、虛擬腮紅美妝） | `public/js/vision-ar.js` |
| **Voice Recognition + TTS** | Web Speech API (`zh-TW`) 中文語音辨識 + `speechSynthesis` 語音回覆與語速調整 | `public/js/voice-ai.js` |
| **AI 大模型 (Gemini / GPT / Claude / Grok)** | 內建免金鑰智慧魔鏡引擎（自然語意操控家電/AR/音樂/LINE），並可於設定頁填入 API Key 串接外部大模型 | `server.js`, `public/js/voice-ai.js` |
| **AI 造型生圖室 (Stable Diffusion / DALL-E)** | 擷取魔鏡畫面進行風格轉換（賽博龐克、日系動漫、宮廷油畫、時尚封面、藝術素描），支援內建即時渲染、本機 Stable Diffusion WebUI (`127.0.0.1:7860`) 與 DALL-E 3 | `public/js/ai-studio.js`, `server.js` |
| **IoT 智慧家庭／企業中控** | 6 項智慧設備即時開關、冷氣溫度微調、即時瓦數監控、4 種情境模式（回家／出門／專注／睡眠），支援外接 ESP32 / Home Assistant Webhook | `server.js`, `public/js/app.js` |
| **LINE Bot 雙向中樞** | 內建即時留言板（SSE 同步）、模擬手機端 LINE 傳訊與遠端語意控制家電，並支援真實 LINE Messaging API Push 與 `/api/line/webhook` | `server.js`, `public/js/app.js` |
| **MP3 / Video 影音播放器** | 內建 3 首 Web Audio 氛圍音樂與即時頻譜動畫，並可一鍵載入電腦本機 `.mp3` / `.wav` / `.mp4` 播放 | `public/js/media-player.js` |

---

## 期末專題 Demo 建議流程（60 秒展示）

1. 開啟網頁按 **「⛶ 全螢幕」**，說明魔鏡採用電腦螢幕同比例滿版設計，也可一鍵切換「📷 鏡面 / 🪞 純黑鏡（給實體半透鏡使用）」。
2. 點擊左上角 **「辨識中：主人」** 示範臉部註冊與身份切換，或按 **「🚨 訪客告警」** 示範自動拍照並推播到 LINE 看板。
3. 點擊左側 **AR 墨鏡／皇冠** 與 **素描／熱像儀／賽博** 濾鏡，展示即時電腦視覺與像素級影像處理。
4. 按下方 **「🎙️ 點擊說話」**（或快速按鈕）說：「**魔鏡啊魔鏡，誰是世界上最美的人？**」、「**冷氣調到 23 度**」、「**播放音樂**」，展示語音辨識 + AI + TTS + IoT 聯動。
5. 點擊右上角 **「💬 LINE」** 示範用「模擬手機 LINE」遠端傳訊「幫我打開客廳冷氣23度」，展示雙向遙控與 SSE 即時同步。
6. 點擊右上角 **「🎨 生圖室」** 擷取鏡面影像並一鍵生成風格照，分享至 LINE Bot 收尾！
