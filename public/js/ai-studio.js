// AI Style Transfer & Stable Diffusion / DALL-E Studio Module

const STYLE_COMMENTARY = {
  cyberpunk: '⚡ 賽博龐克風格完成！霓虹青紫邊緣光強化了輪廓張力，搭配暗色機能外套或金屬飾品會超吸睛。',
  anime: '🌸 日系動漫賽璐璐風格完成！清爽的色階與柔光很有動畫主角氣場，很適合當頭像或分享到 LINE。',
  oil: '🖼️ 宮廷文藝復興油畫風格完成！溫暖的金色調與油彩筆觸，完美呼應白雪公主魔鏡的經典美學！',
  magazine: '📰 時尚雜誌封面風格完成！高對比棚拍光影加上編輯排版，直接呈現精品大片質感。',
  sketch: '✏️ 藝術炭筆素描風格完成！突顯五官線條與結構光影，呈現手繪畫廊級的文青氣質。',
};

export class AIStyleStudio {
  constructor({ sourceCanvas, resultCanvas, resultImg, loadingEl, commentaryEl }) {
    this.sourceCanvas = sourceCanvas;
    this.sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    this.resultCanvas = resultCanvas;
    this.resultCtx = resultCanvas.getContext('2d', { willReadFrequently: true });
    this.resultImg = resultImg;
    this.loadingEl = loadingEl;
    this.commentaryEl = commentaryEl;
    this.currentStyle = 'cyberpunk';
    this.lastResultDataUrl = null;
  }

  captureFromMirror(mirrorCanvas) {
    const sw = this.sourceCanvas.width;
    const sh = this.sourceCanvas.height;
    const mw = mirrorCanvas.width;
    const mh = mirrorCanvas.height;
    const scale = Math.max(sw / mw, sh / mh);
    const dw = mw * scale;
    const dh = mh * scale;
    this.sourceCtx.clearRect(0, 0, sw, sh);
    this.sourceCtx.drawImage(mirrorCanvas, (sw - dw) / 2, (sh - dh) / 2, dw, dh);
  }

  async generate({ engine, style, prompt, sdUrl, apiKey }) {
    this.currentStyle = style;
    this.loadingEl.classList.remove('hidden');
    this.resultImg.classList.add('hidden');
    this.resultCanvas.classList.remove('hidden');

    try {
      if (engine === 'sd-local' || engine === 'openai-dalle') {
        const initImage = this.sourceCanvas.toDataURL('image/png').split(',')[1];
        const resp = await fetch('/api/ai/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ engine, prompt, initImage, sdUrl, apiKey }),
        });
        const data = await resp.json();
        if (data.ok && data.imageDataUrl) {
          this.resultCanvas.classList.add('hidden');
          this.resultImg.src = data.imageDataUrl;
          this.resultImg.classList.remove('hidden');
          this.lastResultDataUrl = data.imageDataUrl;
          this.commentaryEl.textContent = `✨ 已透過 ${engine === 'sd-local' ? 'Stable Diffusion WebUI' : 'DALL-E 3'} 完成生成！`;
          return this.lastResultDataUrl;
        }
        // Graceful fallback to local canvas style engine
        this.renderLocalArtStyle(style);
        this.commentaryEl.textContent = `（外部生圖未連線：${data.error || '使用內建引擎'}）${STYLE_COMMENTARY[style] || ''}`;
        return this.lastResultDataUrl;
      }

      // Brief simulated diffusion pass for smooth UX
      await new Promise((r) => setTimeout(r, 420));
      this.renderLocalArtStyle(style);
      this.commentaryEl.textContent = STYLE_COMMENTARY[style] || '✨ AI 風格照渲染完成！';
      return this.lastResultDataUrl;
    } finally {
      this.loadingEl.classList.add('hidden');
    }
  }

  renderLocalArtStyle(style) {
    const w = this.resultCanvas.width;
    const h = this.resultCanvas.height;
    const ctx = this.resultCtx;
    ctx.drawImage(this.sourceCanvas, 0, 0, w, h);

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;

    if (style === 'cyberpunk') {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        d[i] = Math.min(255, lum > 135 ? r * 1.28 + 45 : r * 0.55 + 38);
        d[i + 1] = Math.min(255, lum > 110 ? g * 0.95 + 55 : g * 0.45 + 15);
        d[i + 2] = Math.min(255, b * 1.38 + 65);
      }
      ctx.putImageData(img, 0, 0);
      // Neon scan bars & frame
      ctx.strokeStyle = '#38e2ff';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = 'rgba(236, 72, 153, 0.85)';
      ctx.font = '700 15px monospace';
      ctx.fillText('NEON // CYBER MIRROR 2077', 20, h - 22);
    } else if (style === 'anime') {
      // Cel-shading posterization + vibrant saturation
      const levels = 5;
      for (let i = 0; i < d.length; i += 4) {
        const r = Math.min(255, d[i] * 1.15);
        const g = Math.min(255, d[i + 1] * 1.12);
        const b = Math.min(255, d[i + 2] * 1.18);
        d[i] = Math.round((r / 255) * levels) * (255 / levels);
        d[i + 1] = Math.round((g / 255) * levels) * (255 / levels);
        d[i + 2] = Math.round((b / 255) * levels) * (255 / levels);
      }
      ctx.putImageData(img, 0, 0);
      // Soft anime bloom
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgba(244, 114, 182, 0.16)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.font = '700 14px "Segoe UI", sans-serif';
      ctx.fillText('✨ ANIME STUDIO EDITION', 18, h - 18);
    } else if (style === 'oil') {
      // Warm Renaissance oil painting palette + museum golden frame
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        d[i] = Math.min(255, r * 1.18 + 22);
        d[i + 1] = Math.min(255, g * 1.02 + 10);
        d[i + 2] = Math.max(0, b * 0.72);
      }
      ctx.putImageData(img, 0, 0);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.strokeRect(15, 15, w - 30, h - 30);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'italic 700 15px Georgia, serif';
      ctx.fillText('Royal Magic Mirror Portrait', 24, h - 24);
    } else if (style === 'magazine') {
      // High-fashion crisp contrast + Vogue-like editorial typography
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.max(0, Math.min(255, (d[i] - 128) * 1.24 + 132));
        d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] - 128) * 1.2 + 130));
        d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] - 128) * 1.18 + 134));
      }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '700 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('A U R A', w / 2, 50);
      ctx.textAlign = 'left';
      ctx.font = '700 13px "Segoe UI", sans-serif';
      ctx.fillText('AI FASHION SPECIAL // 2026', 18, h - 34);
      ctx.fillStyle = '#38e2ff';
      ctx.fillText('STYLE SCORE: 98 / 100', 18, h - 16);
    } else {
      // Fine charcoal sketch
      const gray = new Float32Array(w * h);
      for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      }
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          const edge = Math.abs(gray[idx + 1] - gray[idx - 1]) + Math.abs(gray[idx + w] - gray[idx - w]);
          const val = Math.max(25, Math.min(248, 245 - edge * 2.1));
          const off = idx * 4;
          d[off] = val;
          d[off + 1] = val - 2;
          d[off + 2] = val - 8;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    this.lastResultDataUrl = this.resultCanvas.toDataURL('image/png');
  }
}
