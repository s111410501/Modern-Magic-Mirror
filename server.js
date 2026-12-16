const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Load local .env if present (keeps user's Gemini API key out of frontend code)
function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (k && !process.env[k]) process.env[k] = v;
  }
}
loadLocalEnv();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

// In-memory state for IoT devices
const appState = {
  mode: 'e-family', // 'e-family' | 'e-company'
  iot: {
    livingLight: { id: 'livingLight', name: '客廳主燈', room: '客廳', type: 'switch', on: true, watts: 28, icon: '💡' },
    ac: { id: 'ac', name: '智慧冷氣', room: '客廳', type: 'climate', on: true, temp: 24, watts: 850, icon: '❄️' },
    fan: { id: 'fan', name: '循環扇', room: '玄關', type: 'switch', on: false, watts: 35, icon: '🌀' },
    purifier: { id: 'purifier', name: '空氣清淨機', room: '客廳', type: 'switch', on: true, watts: 42, icon: '🍃' },
    curtain: { id: 'curtain', name: '電動窗簾', room: '客廳', type: 'switch', on: true, watts: 12, icon: '🪟' },
    lock: { id: 'lock', name: '大門電子鎖', room: '玄關', type: 'lock', on: true, watts: 5, icon: '🔒' },
  },
};

const sseClients = new Set();

function broadcastEvent(eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 12 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(data));
}

function formatNow() {
  return new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
}

// Parse local smart mirror device / UI control intents (runs alongside Gemini so voice commands always trigger actions)
function parseMirrorIntentsAndFallback(prompt, context = {}) {
  const text = (prompt || '').trim();
  const lower = text.toLowerCase();
  const user = context.userName || '主人';
  const actions = [];

  if (text.includes('最美') || text.includes('最帥') || text.includes('魔鏡啊魔鏡') || lower.includes('fairest')) {
    return {
      reply: `魔鏡的回答永遠誠實：此時此刻站在鏡子前的 ${user}，就是今天全場最有魅力、最耀眼的人！`,
      actions,
    };
  }

  // IoT Scenes
  if (text.includes('出門') || lower.includes('away mode')) {
    actions.push({ type: 'iot_scene', scene: 'away' });
    return { reply: `好的 ${user}，已啟動「出門模式」：關閉客廳主燈、冷氣與循環扇，並確認大門電子鎖已上鎖。`, actions };
  }
  if (text.includes('回家') || lower.includes('home mode')) {
    actions.push({ type: 'iot_scene', scene: 'home' });
    return { reply: `歡迎回家 ${user}！已啟動「回家模式」：開啟客廳主燈、冷氣（24°C）與空氣清淨機。`, actions };
  }
  if (text.includes('睡眠') || text.includes('晚安') || lower.includes('sleep mode')) {
    actions.push({ type: 'iot_scene', scene: 'sleep' });
    return { reply: `晚安 ${user}，已啟動「睡眠模式」：關閉燈光與窗簾，冷氣調整為 26°C。`, actions };
  }

  // Individual IoT Controls
  const turnOff = text.includes('關') || lower.includes('turn off') || lower.includes('close');
  if (text.includes('燈') || lower.includes('light')) {
    const on = !turnOff;
    actions.push({ type: 'iot_toggle', deviceId: 'livingLight', on });
    return { reply: `已為您${on ? '開啟' : '關閉'}客廳主燈。`, actions };
  }
  if (text.includes('冷氣') || text.includes('空調') || lower.includes('ac')) {
    const tempMatch = text.match(/(\d{2})/);
    if (tempMatch) {
      const temp = Math.max(16, Math.min(30, parseInt(tempMatch[1], 10)));
      actions.push({ type: 'iot_climate', deviceId: 'ac', on: true, temp });
      return { reply: `好的，已將智慧冷氣設定為 ${temp} 度。`, actions };
    }
    const on = !turnOff;
    actions.push({ type: 'iot_toggle', deviceId: 'ac', on });
    return { reply: `已為您${on ? '開啟' : '關閉'}智慧冷氣。`, actions };
  }
  if (text.includes('電扇') || text.includes('風扇') || text.includes('循環扇') || lower.includes('fan')) {
    const on = !turnOff;
    actions.push({ type: 'iot_toggle', deviceId: 'fan', on });
    return { reply: `已為您${on ? '開啟' : '關閉'}玄關循環扇。`, actions };
  }
  if (text.includes('清淨') || lower.includes('purifier')) {
    const on = !turnOff;
    actions.push({ type: 'iot_toggle', deviceId: 'purifier', on });
    return { reply: `已為您${on ? '開啟' : '關閉'}空氣清淨機。`, actions };
  }
  if (text.includes('窗簾') || lower.includes('curtain')) {
    const on = !turnOff;
    actions.push({ type: 'iot_toggle', deviceId: 'curtain', on });
    return { reply: `已為您${on ? '拉開' : '關上'}電動窗簾。`, actions };
  }
  if (text.includes('門鎖') || text.includes('上鎖') || lower.includes('lock')) {
    const on = !text.includes('解鎖');
    actions.push({ type: 'iot_toggle', deviceId: 'lock', on });
    return { reply: `大門電子鎖已${on ? '安全上鎖' : '暫時解鎖'}。`, actions };
  }

  // AR Accessories
  if (text.includes('墨鏡') || lower.includes('sunglasses')) {
    actions.push({ type: 'ar_mode', mode: 'sunglasses' });
    return { reply: '已開啟 AR 賽博墨鏡，看起來超有型！', actions };
  }
  if (text.includes('皇冠') || lower.includes('crown')) {
    actions.push({ type: 'ar_mode', mode: 'crown' });
    return { reply: '已戴上 AR 魔鏡皇冠，氣場滿分！', actions };
  }
  if (text.includes('貓耳') || lower.includes('cat')) {
    actions.push({ type: 'ar_mode', mode: 'cat' });
    return { reply: '已切換成 AR 貓耳濾鏡！', actions };
  }
  if (text.includes('鋼鐵人') || text.includes('面罩') || lower.includes('hud')) {
    actions.push({ type: 'ar_mode', mode: 'hud' });
    return { reply: '戰術 HUD 偵測面罩已啟動。', actions };
  }
  if (text.includes('關閉ar') || text.includes('取消特效') || text.includes('清除濾鏡')) {
    actions.push({ type: 'ar_mode', mode: 'none' });
    actions.push({ type: 'filter_mode', mode: 'normal' });
    return { reply: '已關閉所有 AR 特效與影像濾鏡。', actions };
  }

  // Image Processing Filters
  if (text.includes('美肌') || text.includes('柔光')) {
    actions.push({ type: 'filter_mode', mode: 'beauty' });
    return { reply: '已開啟美肌柔光濾鏡。', actions };
  }
  if (text.includes('素描') || text.includes('邊緣')) {
    actions.push({ type: 'filter_mode', mode: 'sketch' });
    return { reply: '已切換至 Sobel 邊緣偵測素描濾鏡。', actions };
  }
  if (text.includes('賽博') || text.includes('霓虹')) {
    actions.push({ type: 'filter_mode', mode: 'cyberpunk' });
    return { reply: '已啟動賽博龐克霓虹濾鏡！', actions };
  }
  if (text.includes('熱像') || text.includes('紅外線')) {
    actions.push({ type: 'filter_mode', mode: 'thermal' });
    return { reply: '已切換至偽彩色熱像儀視覺模式。', actions };
  }

  // Open App Windows
  if (text.includes('生圖') || text.includes('變裝') || text.includes('風格照') || lower.includes('stable diffusion')) {
    actions.push({ type: 'open_window', windowId: 'win-studio' });
    return { reply: '已為您開啟 AI 魔鏡造型生圖室！', actions };
  }
  if (text.includes('拍照') || text.includes('截圖') || lower.includes('photo')) {
    actions.push({ type: 'take_snapshot' });
    return { reply: '喀嚓！已拍下目前魔鏡畫面。', actions };
  }
  if (text.includes('切水果') || text.includes('切西瓜') || text.includes('遊戲') || lower.includes('game')) {
    actions.push({ type: 'open_window', windowId: 'win-game' });
    return { reply: '已為您開啟「AI 體感切水果」遊戲視窗！按右上角 □ 可以放大滿版遊玩喔！', actions };
  }
  if (text.includes('新聞') || lower.includes('news')) {
    const cat = text.includes('國際') || lower.includes('world') ? 'world' : text.includes('科技') ? 'tech' : 'domestic';
    actions.push({ type: 'open_news', category: cat });
    const label = cat === 'world' ? '國際新聞' : cat === 'tech' ? '科技新知' : '國內新聞';
    return { reply: `已為您打開「${label}」看板，點擊任意標題即可直接跳轉到新聞網站閱讀！`, actions };
  }
  if (text.includes('天氣')) {
    actions.push({ type: 'open_window', windowId: 'win-weather' });
    const weather = context.weather || '多雲時晴 23°C';
    return { reply: `目前天氣：${weather}，已為您打開詳細天氣預報視窗！`, actions };
  }
  if (text.includes('穿什麼') || text.includes('穿搭')) {
    const weather = context.weather || '台北 23°C 多雲時晴';
    const tempMatch = weather.match(/(-?\d+)°C/);
    const t = tempMatch ? parseInt(tempMatch[1], 10) : 23;
    let outfit = '透氣棉質上衣搭配輕薄外套，早晚溫差剛剛好';
    if (t >= 28) outfit = '透氣短袖、亞麻或涼感上衣搭配防曬配件，記得多補充水分';
    else if (t <= 17) outfit = '保暖長袖內搭加上防風外套或針織衫，出門注意保暖';
    const rainNote = weather.includes('雨') ? '；另外有降雨機率，建議隨身帶把摺疊傘' : '';
    return { reply: `目前天氣：${weather}。建議穿${outfit}${rainNote}！`, actions };
  }

  // Media Player
  if (text.includes('播放音樂') || text.includes('放音樂') || text.includes('聽歌') || lower.includes('play music')) {
    actions.push({ type: 'media', command: 'play' });
    return { reply: '好的，為您播放魔鏡氛圍音樂。', actions };
  }
  if (text.includes('暫停') || text.includes('停止音樂') || lower.includes('pause')) {
    actions.push({ type: 'media', command: 'pause' });
    return { reply: '已暫停媒體播放。', actions };
  }
  if (text.includes('下一首') || lower.includes('next track')) {
    actions.push({ type: 'media', command: 'next' });
    return { reply: '已切換至下一首曲目。', actions };
  }

  // Time & Schedule
  if (text.includes('幾點') || text.includes('時間')) {
    return { reply: `現在時間是 ${formatNow()}。`, actions };
  }
  if (text.includes('行程') || text.includes('待辦') || text.includes('會議')) {
    actions.push({ type: 'open_window', windowId: 'win-schedule' });
    const sched = context.scheduleSummary || '目前尚未新增任何行程';
    return { reply: `${user}，已打開行程視窗。您今天的行程：${sched}。`, actions };
  }

  if (text.includes('你好') || text.includes('早安') || text.includes('午安') || text.includes('晚安') || text.includes('哈囉') || lower.includes('hello') || lower.includes('hi')) {
    return { reply: `${user} 您好！現在時間 ${formatNow()}，目前天氣 ${context.weather || '晴朗舒適'}。今天想開家電、試戴 AR 還是聽點音樂呢？`, actions };
  }
  if (text.includes('笑話') || text.includes('開心')) {
    const jokes = [
      '為什麼魔鏡永遠不會說謊？因為它只會「照實」呈現！',
      '程式設計師照魔鏡時最怕看到什麼？不是黑眼圈，是忘記寫分號的 Bug！',
      '有一天冷氣跟電風扇比賽誰比較受歡迎，結果魔鏡說：你們都很好，因為大家每天都要叫我幫你們開機！',
    ];
    return { reply: jokes[Math.floor(Math.random() * jokes.length)], actions };
  }
  if (text.includes('謝謝') || text.includes('感謝')) {
    return { reply: `不客氣 ${user}！隨時為您服務，祝您今天一切順利！`, actions };
  }
  if (text.includes('鼓勵') || text.includes('加油') || text.includes('累')) {
    return { reply: `${user} 辛苦了！深呼吸一下，你做得已經非常棒了，今天的挑戰一定沒問題，魔鏡挺你！`, actions };
  }

  return {
    reply: `${user} 您好，我收到「${text}」了！您可以試著對我說：「根據天氣推薦穿搭」、「提醒今天的行程」、「打開冷氣 23 度」、「戴上墨鏡」、「播放音樂」或「魔鏡啊魔鏡誰最美」。`,
    actions,
  };
}

async function invokeSingleGeminiModel({ apiKey, model, prompt, systemPrompt }) {
  const cleanKey = String(apiKey || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
  const cleanModel = String(model || 'gemini-2.5-flash').replace(/^models\//, '');
  const isVertexExpress = cleanKey.startsWith('AQ.');

  const url = isVertexExpress
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;

  const payload = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 1024,
    },
  };
  if (systemPrompt) {
    payload.systemInstruction = { parts: [{ text: systemPrompt }] };
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const rawText = await resp.text();
  let data = {};
  try {
    data = JSON.parse(rawText);
  } catch (_) {
    throw new Error(`Gemini 回傳非 JSON 格式 (HTTP ${resp.status})`);
  }

  if (!resp.ok) {
    const msg = data.error?.message || `HTTP ${resp.status}`;
    const err = new Error(msg);
    err.httpStatus = resp.status;
    throw err;
  }

  const parts = data.candidates?.[0]?.content?.parts || [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();

  if (!text) {
    const finishReason = data.candidates?.[0]?.finishReason || 'UNKNOWN';
    throw new Error(`Gemini 未回傳文字內容 (${finishReason})`);
  }
  return { text, usedModel: cleanModel, mode: isVertexExpress ? 'vertex-express' : 'ai-studio' };
}

async function discoverAvailableGeminiModels(apiKey) {
  try {
    const cleanKey = String(apiKey || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return (data.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => name.includes('gemini') && !name.includes('embedding') && !name.includes('imagen'));
  } catch (_) {
    return [];
  }
}

// Call Gemini (or optional OpenAI / Claude / Grok)
async function callExternalLLM({ provider, apiKey, model, prompt, systemPrompt }) {
  const cleanKey = String(apiKey || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
  if (!cleanKey) {
    throw new Error('尚未填入 API Key');
  }

  if (provider === 'gemini') {
    const preferred = [
      model || 'gemini-2.5-flash',
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
      'gemini-2.0-flash-lite',
      'gemini-flash-latest',
    ];
    const candidates = [...new Set(preferred.filter(Boolean))];
    let lastError = null;

    for (const m of candidates) {
      try {
        return await invokeSingleGeminiModel({ apiKey: cleanKey, model: m, prompt, systemPrompt });
      } catch (err) {
        lastError = err;
        console.warn(`[Gemini] model=${m} failed (HTTP ${err.httpStatus || '?'}): ${err.message}`);
        // Invalid API key won't be fixed by trying other models -> stop immediately
        if (err.httpStatus === 400 && /API key not valid|API_KEY_INVALID/i.test(err.message)) {
          throw new Error('API Key 無效，請確認是否從 Google AI Studio (aistudio.google.com/apikey) 完整複製 AIzaSy... 金鑰');
        }
        if (err.httpStatus === 403 && /permission|blocked|leaked|disabled/i.test(err.message)) {
          throw new Error(`金鑰權限被拒（${err.message}），請到 Google AI Studio 確認該金鑰是否有效`);
        }
      }
    }

    // Dynamic fallback: query what models this specific key actually has access to
    const discovered = await discoverAvailableGeminiModels(cleanKey);
    const untried = discovered.filter((m) => !candidates.includes(m)).slice(0, 3);
    for (const m of untried) {
      try {
        return await invokeSingleGeminiModel({ apiKey: cleanKey, model: m, prompt, systemPrompt });
      } catch (err) {
        lastError = err;
        console.warn(`[Gemini] discovered model=${m} failed: ${err.message}`);
      }
    }

    throw new Error(lastError?.message || '所有 Gemini 模型皆連線失敗');
  }

  if (provider === 'openai' || provider === 'grok') {
    const endpoint =
      provider === 'grok'
        ? 'https://api.x.ai/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
    const m = model || (provider === 'grok' ? 'grok-2-latest' : 'gpt-4o-mini');
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: m,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
        max_tokens: 320,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error?.message || `${provider} API 呼叫失敗`);
    return data.choices?.[0]?.message?.content || '（無回應內容）';
  }

  if (provider === 'claude') {
    const m = model || 'claude-3-5-haiku-latest';
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: m,
        max_tokens: 320,
        system: systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error?.message || 'Claude API 呼叫失敗');
    return data.content?.[0]?.text || '（無回應內容）';
  }

  throw new Error(`不支援的模型供應商: ${provider}`);
}

// Fetch live RSS news server-side (avoids CORS on localhost)
const NEWS_FEEDS = {
  domestic: 'https://news.google.com/rss?hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
  world: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
  tech: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
};

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .trim();
}

function parseRssItems(xmlText, limit = 12) {
  const items = [];
  const itemMatches = xmlText.match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const block of itemMatches.slice(0, limit)) {
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
    const rawDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
    const rawSource = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '';
    const rawDesc = (block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '';

    let title = decodeXmlEntities(rawTitle);
    let source = decodeXmlEntities(rawSource);
    if (!source && title.includes(' - ')) {
      const idx = title.lastIndexOf(' - ');
      source = title.slice(idx + 3).trim();
      title = title.slice(0, idx).trim();
    } else if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`.length)).trim();
    }

    const summary = decodeXmlEntities(rawDesc).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const link = decodeXmlEntities(rawLink);
    if (title && link) {
      items.push({ title, link, source: source || '即時新聞', pubDate: decodeXmlEntities(rawDate), summary });
    }
  }
  return items;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const pathname = urlObj.pathname;

  if (req.method === 'OPTIONS') {
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'GET' && pathname === '/api/news') {
    const category = urlObj.searchParams.get('category') || 'domestic';
    const feedUrl = NEWS_FEEDS[category] || NEWS_FEEDS.domestic;
    try {
      const resp = await fetch(feedUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 AURA-Magic-Mirror/1.0' },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const xml = await resp.text();
      const items = parseRssItems(xml, 12);
      return sendJson(res, 200, { ok: true, category, items });
    } catch (err) {
      return sendJson(res, 200, { ok: false, category, error: err.message, items: [] });
    }
  }

  if (req.method === 'GET' && pathname === '/api/state') {
    return sendJson(res, 200, {
      ...appState,
      hasServerGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      defaultGeminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    });
  }

  if (req.method === 'POST' && pathname === '/api/iot/update') {
    try {
      const body = await readJsonBody(req);
      if (body.scene) {
        if (body.scene === 'away') {
          appState.iot.livingLight.on = false;
          appState.iot.ac.on = false;
          appState.iot.fan.on = false;
          appState.iot.curtain.on = false;
          appState.iot.lock.on = true;
        } else if (body.scene === 'home') {
          appState.iot.livingLight.on = true;
          appState.iot.ac.on = true;
          appState.iot.ac.temp = 24;
          appState.iot.purifier.on = true;
          appState.iot.curtain.on = true;
        } else if (body.scene === 'sleep') {
          appState.iot.livingLight.on = false;
          appState.iot.curtain.on = false;
          appState.iot.ac.on = true;
          appState.iot.ac.temp = 26;
          appState.iot.lock.on = true;
        } else if (body.scene === 'focus') {
          appState.iot.livingLight.on = true;
          appState.iot.ac.on = true;
          appState.iot.ac.temp = 23;
          appState.iot.purifier.on = true;
          appState.iot.fan.on = true;
        }
      } else if (body.deviceId && appState.iot[body.deviceId]) {
        const dev = appState.iot[body.deviceId];
        if (typeof body.on === 'boolean') dev.on = body.on;
        if (typeof body.temp === 'number') dev.temp = Math.max(16, Math.min(30, body.temp));
      }

      let webhookStatus = 'local';
      if (body.iotWebhookUrl) {
        try {
          await fetch(body.iotWebhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceId: body.deviceId, scene: body.scene, iot: appState.iot }),
          });
          webhookStatus = 'forwarded';
        } catch (e) {
          webhookStatus = `webhook_error: ${e.message}`;
        }
      }

      broadcastEvent('iot_updated', appState.iot);
      return sendJson(res, 200, { ok: true, iot: appState.iot, webhookStatus });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // Test Gemini API Key directly from Settings window (falls back to server .env key if input left empty)
  if (req.method === 'POST' && pathname === '/api/ai/test-gemini') {
    try {
      const body = await readJsonBody(req);
      const effectiveKey = (body.apiKey || '').trim() || process.env.GEMINI_API_KEY || '';
      const model = body.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      if (!effectiveKey) return sendJson(res, 400, { ok: false, error: '請先貼上您的 Gemini API Key' });
      const result = await callExternalLLM({
        provider: 'gemini',
        apiKey: effectiveKey,
        model,
        prompt: '請用一句簡短友善的繁體中文跟我打招呼，證明智慧魔鏡已成功連接 Gemini。',
        systemPrompt: '你是 AURA 智慧魔鏡 AI 助理，回答控制在 35 字以內。',
      });
      const reply = typeof result === 'string' ? result : result.text;
      const usedModel = typeof result === 'string' ? model : result.usedModel;
      return sendJson(res, 200, { ok: true, model: usedModel, reply });
    } catch (err) {
      console.error('[Gemini Test Failed]', err.message);
      return sendJson(res, 200, { ok: false, error: err.message });
    }
  }

  // AI Chat endpoint (Gemini primary + automatic server .env key + mirror action execution)
  if (req.method === 'POST' && pathname === '/api/ai/chat') {
    try {
      const body = await readJsonBody(req);
      const { prompt, provider = 'local', apiKey = '', model = '', context = {} } = body;
      const effectiveKey = (apiKey || '').trim() || (provider === 'gemini' ? (process.env.GEMINI_API_KEY || '') : '');
      const effectiveModel = model || process.env.GEMINI_MODEL || 'gemini-2.5-flash';

      const localResult = parseMirrorIntentsAndFallback(prompt, context);

      if (provider !== 'local' && effectiveKey) {
        try {
          const iotSummary = Object.values(appState.iot)
            .map((d) => `${d.name}:${d.on ? (d.type === 'climate' ? `${d.temp}°C` : '開') : '關'}`)
            .join('、');
          const actionHint = localResult.actions.length > 0
            ? `（系統已同步執行對應的魔鏡控制動作，請在回覆中自然確認已完成。）`
            : '';
          const systemPrompt = [
            `你是安裝在智慧魔鏡上的「AURA AI 助理」，正在與「${context.userName || '使用者'}」對話。`,
            `請用自然、親切、簡潔的繁體中文回答（建議 40～90 字，適合語音朗讀，避免多餘 Markdown 符號）。`,
            `目前時間：${formatNow()}。`,
            `目前選擇的城市與天氣：${context.weather || '台北 23°C 多雲時晴'}。`,
            `使用者今天的行程清單：${context.scheduleSummary || '尚未新增行程'}。`,
            `目前家電狀態：${iotSummary}。`,
            actionHint,
          ].join('\n');

          const result = await callExternalLLM({ provider, apiKey: effectiveKey, model: effectiveModel, prompt, systemPrompt });
          const aiReply = typeof result === 'string' ? result : result.text;
          const usedModel = typeof result === 'string' ? model : result.usedModel;
          return sendJson(res, 200, {
            ok: true,
            provider,
            model: usedModel,
            reply: aiReply,
            actions: localResult.actions,
          });
        } catch (err) {
          console.error('[AI Chat Failed]', err.message);
          return sendJson(res, 200, {
            ok: true,
            provider: 'local-fallback',
            warning: `Gemini 連線失敗（${err.message}），暫時改由內建引擎回覆`,
            reply: localResult.reply,
            actions: localResult.actions,
          });
        }
      }

      return sendJson(res, 200, {
        ok: true,
        provider: 'local',
        reply: localResult.reply,
        actions: localResult.actions,
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // AI Image Generation Proxy (Optional Local Stable Diffusion WebUI / OpenAI DALL-E)
  if (req.method === 'POST' && pathname === '/api/ai/generate-image') {
    try {
      const body = await readJsonBody(req);
      const { engine = 'local-canvas', prompt = '', initImage = '', sdUrl = 'http://127.0.0.1:7860', apiKey = '' } = body;

      if (engine === 'sd-local') {
        const endpoint = initImage ? `${sdUrl.replace(/\/$/, '')}/sdapi/v1/img2img` : `${sdUrl.replace(/\/$/, '')}/sdapi/v1/txt2img`;
        const payload = initImage
          ? { init_images: [initImage], prompt, denoising_strength: 0.55, steps: 20, width: 512, height: 512 }
          : { prompt, steps: 20, width: 512, height: 512 };
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!resp.ok) throw new Error(`Stable Diffusion WebUI 回應 HTTP ${resp.status}`);
        const data = await resp.json();
        return sendJson(res, 200, { ok: true, imageDataUrl: `data:image/png;base64,${data.images[0]}` });
      }

      if (engine === 'openai-dalle' && apiKey) {
        const resp = await fetch('https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'dall-e-3',
            prompt,
            size: '1024x1024',
            response_format: 'b64_json',
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error?.message || 'DALL-E 呼叫失敗');
        return sendJson(res, 200, { ok: true, imageDataUrl: `data:image/png;base64,${data.data[0].b64_json}` });
      }

      return sendJson(res, 200, { ok: true, fallbackToLocalCanvas: true });
    } catch (err) {
      return sendJson(res, 200, { ok: false, fallbackToLocalCanvas: true, error: err.message });
    }
  }

  // Static file serving from public/
  let filePath = pathname === '/' ? '/index.html' : pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, filePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`\n✨ AURA Magic Mirror 智慧魔鏡已啟動！`);
  console.log(`🌐 請在瀏覽器開啟：http://localhost:${PORT}`);
  console.log(`📺 建議按 F11 或點擊右下角「⛶ 全螢幕」體驗 1:1 電腦螢幕比例魔鏡！\n`);
});
