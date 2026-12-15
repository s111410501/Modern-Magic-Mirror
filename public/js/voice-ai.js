// Voice Recognition (Web Speech API), TTS (SpeechSynthesis) & AI Chat Engine
// Works both with Node.js backend (/api/ai/chat) AND 100% standalone on static HTTPS hosts (Netlify / Vercel / GitHub Pages)

function formatNow() {
  return new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
}

// Client-side Smart Mirror AI Brain (used automatically on static HTTPS hosting or offline)
export function runClientSmartAssistant(prompt, context = {}) {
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

  // Filters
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

  // Windows & Weather / Outfit
  if (text.includes('生圖') || text.includes('變裝') || text.includes('風格照') || lower.includes('stable diffusion')) {
    actions.push({ type: 'open_window', windowId: 'win-studio' });
    return { reply: '已為您開啟 AI 魔鏡造型生圖室！', actions };
  }
  if (text.includes('拍照') || text.includes('截圖') || lower.includes('photo')) {
    actions.push({ type: 'take_snapshot' });
    return { reply: '喀嚓！已拍下目前魔鏡畫面。', actions };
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
  if (text.includes('新聞') || lower.includes('news')) {
    const cat = text.includes('國際') || lower.includes('world') ? 'world' : text.includes('科技') ? 'tech' : 'domestic';
    actions.push({ type: 'open_news', category: cat });
    const label = cat === 'world' ? '國際新聞' : cat === 'tech' ? '科技新知' : '國內新聞';
    return { reply: `已為您打開「${label}」看板，點擊任意標題即可直接跳轉到新聞網站閱讀！`, actions };
  }
  if (text.includes('天氣')) {
    actions.push({ type: 'open_window', windowId: 'win-weather' });
    const weather = context.weather || '台北 23°C 多雲時晴';
    return { reply: `目前天氣：${weather}，已為您打開詳細天氣預報視窗！`, actions };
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

  if (text.includes('你好') || text.includes('早安') || text.includes('午安') || text.includes('哈囉') || lower.includes('hello') || lower.includes('hi')) {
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

export class VoiceAIEngine {
  constructor({ onListeningChange, onTranscript, onReply }) {
    this.onListeningChange = onListeningChange || (() => {});
    this.onTranscript = onTranscript || (() => {});
    this.onReply = onReply || (() => {});

    this.ttsEnabled = true;
    this.ttsRate = 1.05;
    this.isListening = false;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = Boolean(SpeechRecognition);
    this.recognition = null;

    if (this.supported) {
      this.recognition = new SpeechRecognition();
      this.recognition.lang = 'zh-TW';
      this.recognition.interimResults = false;
      this.recognition.continuous = false;

      this.recognition.onstart = () => {
        this.isListening = true;
        this.onListeningChange(true);
      };
      this.recognition.onend = () => {
        this.isListening = false;
        this.onListeningChange(false);
      };
      this.recognition.onerror = (e) => {
        this.isListening = false;
        this.onListeningChange(false, e.error);
      };
      this.recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          this.onTranscript(transcript.trim());
        }
      };
    }
  }

  toggleListening() {
    if (!this.supported) {
      this.onReply('此瀏覽器不支援語音辨識，建議使用 Chrome / Edge，或直接於下方輸入框打字操作！', []);
      return;
    }
    if (this.isListening) {
      this.recognition.stop();
    } else {
      try {
        this.recognition.start();
      } catch (_) {}
    }
  }

  speak(text) {
    if (!this.ttsEnabled || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-TW';
      utter.rate = this.ttsRate;
      const voices = window.speechSynthesis.getVoices();
      const zhVoice = voices.find((v) => v.lang.includes('zh-TW')) || voices.find((v) => v.lang.includes('zh'));
      if (zhVoice) utter.voice = zhVoice;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  async askAI({ prompt, provider, apiKey, model, context }) {
    // Try backend /api/ai/chat first (when Node server is running); fall back seamlessly to client-side engine on static HTTPS hosts
    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, provider, apiKey, model, context }),
      });
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = await resp.json();
          const reply = data.reply || '抱歉，我暫時無法回應。';
          const actions = Array.isArray(data.actions) ? data.actions : [];
          this.onReply(reply, actions, data.warning);
          this.speak(reply);
          return data;
        }
      }
    } catch (_) {
      // Static hosting mode — handled cleanly below
    }

    const localData = runClientSmartAssistant(prompt, context);
    this.onReply(localData.reply, localData.actions);
    this.speak(localData.reply);
    return { ok: true, provider: 'client-local', ...localData };
  }
}
