// Voice Recognition (Web Speech API), TTS (SpeechSynthesis) & Natural-Language Smart Mirror AI Engine

function formatNow() {
  return new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
}

function formatDateWithOffset(dayOffset = 0) {
  const dt = new Date();
  dt.setDate(dt.getDate() + dayOffset);
  const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${dt.getFullYear()}年${dt.getMonth() + 1}月${dt.getDate()}日 ${days[dt.getDay()]}`;
}

function chineseNumToInt(str) {
  if (!str) return NaN;
  if (/^\d+$/.test(str)) return parseInt(str, 10);
  const map = { 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  if (str === '十') return 10;
  if (str.startsWith('十')) return 10 + (map[str[1]] || 0);
  if (str.endsWith('十')) return (map[str[0]] || 1) * 10;
  if (str.includes('十')) {
    const [a, b] = str.split('十');
    return (map[a] || 1) * 10 + (map[b] || 0);
  }
  return map[str] ?? NaN;
}

function extractTimeFromChinese(text) {
  // Match HH:MM
  const colon = text.match(/(\d{1,2})\s*[:：]\s*(\d{2})/);
  if (colon) {
    let h = Math.min(23, Math.max(0, parseInt(colon[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(colon[2], 10)));
    if (/(下午|晚上|傍晚|今晚)/.test(text) && h >= 1 && h <= 11) h += 12;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  // Match e.g. 下午三點半 / 晚上7點 / 早上8點15分
  const zh = text.match(/(早上|上午|中午|下午|傍晚|晚上|今晚)?\s*([0-9一二兩三四五六七八九十]{1,3})\s*[點時](半|([0-9一二兩三四五六七八九十]{1,3})\s*分?)?/);
  if (zh) {
    const period = zh[1] || '';
    let h = chineseNumToInt(zh[2]);
    if (Number.isNaN(h)) return null;
    if (/(下午|傍晚|晚上|今晚)/.test(period) && h >= 1 && h <= 11) h += 12;
    if (period === '中午' && h >= 1 && h <= 5) h += 12;
    let m = 0;
    if (zh[3] === '半') m = 30;
    else if (zh[4]) {
      const parsedMin = chineseNumToInt(zh[4]);
      if (!Number.isNaN(parsedMin)) m = Math.min(59, parsedMin);
    }
    h = Math.min(23, Math.max(0, h));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return null;
}

function tryMathEval(text) {
  const normalized = text
    .replace(/乘以|乘上|乘/g, '*')
    .replace(/除以|除/g, '/')
    .replace(/加上|加/g, '+')
    .replace(/減去|減掉|減/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
  const m = normalized.match(/(-?\d+(?:\.\d+)?)\s*([+\-*/])\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const a = parseFloat(m[1]);
  const op = m[2];
  const b = parseFloat(m[3]);
  if (op === '/' && b === 0) return '除數不能是 0 喔！';
  let ans = 0;
  if (op === '+') ans = a + b;
  else if (op === '-') ans = a - b;
  else if (op === '*') ans = a * b;
  else if (op === '/') ans = Math.round((a / b) * 10000) / 10000;
  return `${a} ${op} ${b} 等於 ${ans}。`;
}

// Smart Multi-Intent Natural-Language Mirror AI Brain
export function runClientSmartAssistant(prompt, context = {}) {
  const text = (prompt || '').trim();
  const lower = text.toLowerCase();
  const user = context.userName || '主人';
  const actions = [];
  const replies = [];

  // 1. Snow White Classic Easter Egg
  if (/(最美|最帥|魔鏡啊魔鏡|fairest)/i.test(text)) {
    return {
      reply: `魔鏡的回答永遠誠實：此時此刻站在鏡子前的 ${user}，就是今天全場最有魅力、最耀眼的人！`,
      actions: [],
    };
  }

  // 2. Voice Countdown Timer (e.g. "倒數10秒", "計時2分鐘")
  const timerMatch = text.match(/(?:倒數|計時|提醒我)\s*([0-9一二兩三四五六七八九十]{1,3})\s*(秒鐘?|分鐘?)/);
  if (timerMatch) {
    const num = chineseNumToInt(timerMatch[1]);
    const isMin = timerMatch[2].startsWith('分');
    if (!Number.isNaN(num) && num > 0) {
      const secs = Math.min(3600, isMin ? num * 60 : num);
      const label = `${num}${isMin ? '分鐘' : '秒'}`;
      actions.push({ type: 'start_timer', seconds: secs, label });
      replies.push(`好的，已開始倒數計時 ${label}，時間到會語音提醒您`);
    }
  }

  // 3. Voice Add Schedule (e.g. "幫我記一下晚上七點吃飯", "新增下午三點開會")
  if (/(新增|加入|記一下|幫我記|排行程|記錄|加上).*?(行程|待辦|提醒)?/.test(text) && !/(成員|臉部|人臉)/.test(text)) {
    const parsedTime = extractTimeFromChinese(text);
    if (parsedTime || /(新增行程|記一下|幫我記)/.test(text)) {
      const time = parsedTime || formatNow();
      let eventText = text
        .replace(/(幫我|請幫我|請|魔鏡|新增行程|新增|加入行程|加入|記一下|幫我記|排行程|記錄|提醒我|待辦)/g, '')
        .replace(/(今天|明天|早上|上午|中午|下午|傍晚|晚上|今晚)?\s*([0-9一二兩三四五六七八九十]{1,3})\s*[:：]\s*\d{2}/g, '')
        .replace(/(今天|明天|早上|上午|中午|下午|傍晚|晚上|今晚)?\s*([0-9一二兩三四五六七八九十]{1,3})\s*[點時](半|([0-9一二兩三四五六七八九十]{1,3})\s*分?)?/g, '')
        .replace(/^(要|去|的|：|:|,|，|\s)+/, '')
        .trim();
      if (eventText) {
        const tag = /(會議|開會|討論|報告|專題)/.test(eventText) ? '會議' : /(家庭|爸|媽|吃飯|晚餐)/.test(eventText) ? '家庭' : /(重要|考試|截止)/.test(eventText) ? '重要' : '個人';
        actions.push({ type: 'add_schedule', time, text: eventText, tag });
        replies.push(`已幫您把「${time} ${eventText}」加入手動行程表`);
      }
    }
  }

  // 4. Natural Music / Media Control ("我想聽音樂", "來點放鬆的歌", "換一首", "大聲一點", "關掉音樂")
  const wantsStopMusic = /(暫停|停止音樂|關掉音樂|關閉音樂|關音樂|不要音樂|別播|別放|停掉音樂|安靜|靜音|stop music|pause)/i.test(text);
  const wantsNextTrack = /(下一首|換一首|換歌|切歌|跳過這首|next track)/i.test(text);
  const wantsPrevTrack = /(上一首|前一首|回去上一首|prev track)/i.test(text);
  const wantsVolDown = /(小聲|太吵|太大聲|音量.*小|調低音量|音量調小|quieter)/i.test(text);
  const wantsVolUp = !wantsVolDown && /(大聲|音量.*大|調高音量|音量調大|聽不到|louder)/i.test(text);
  const wantsPlayMusic =
    !wantsStopMusic &&
    !wantsNextTrack &&
    !wantsPrevTrack &&
    (/(想聽|聽音樂|聽歌|播音樂|放音樂|播歌|放歌|來點音樂|開音樂|音樂打開|背景音樂|放一首|播一首|聽一首|繼續播|bgm|play music|listen to music)/i.test(text) ||
      (/(音樂|歌曲)/.test(text) && !wantsVolUp && !wantsVolDown));

  if (wantsStopMusic) {
    actions.push({ type: 'media', command: 'pause' });
    replies.push('已為您暫停音樂播放');
  } else if (wantsNextTrack) {
    actions.push({ type: 'media', command: 'next', showWindow: true });
    replies.push('沒問題，已為您切換到下一首曲目');
  } else if (wantsPrevTrack) {
    actions.push({ type: 'media', command: 'prev', showWindow: true });
    replies.push('已切回上一首曲目');
  } else if (wantsPlayMusic) {
    let mood = null;
    if (/(放鬆|輕柔|舒壓|睡前|lofi|chill)/i.test(text)) mood = 'relax';
    else if (/(輕快|開心|早安|精神|活力|鋼琴)/i.test(text)) mood = 'happy';
    else if (/(專注|讀書|工作|電子|賽博|節奏)/i.test(text)) mood = 'focus';
    actions.push({ type: 'media', command: 'play', mood, showWindow: true });
    const moodLabel = mood === 'happy' ? '輕快晨間鋼琴' : mood === 'focus' ? '專注電子節奏' : '溫暖放鬆 Lo-Fi';
    replies.push(`好的 ${user}，馬上為您播放${moodLabel}音樂，並打開影音播放器`);
  }

  if (wantsVolUp) {
    actions.push({ type: 'media_volume', delta: 0.2 });
    replies.push('已將音樂音量調大');
  } else if (wantsVolDown) {
    actions.push({ type: 'media_volume', delta: -0.2 });
    replies.push('已將音樂音量調小');
  }

  // 5. Natural IoT Smart Home Control (Scenes + Comfort Feelings + Devices)
  if (/(出門|要走了|上班了|上學了|away mode)/i.test(text)) {
    actions.push({ type: 'iot_scene', scene: 'away' });
    replies.push('已啟動「出門模式」：關閉主燈、冷氣、電扇與窗簾，並確認大門已上鎖');
  } else if (/(回家|回來了|到家了|home mode)/i.test(text)) {
    actions.push({ type: 'iot_scene', scene: 'home' });
    replies.push('歡迎回家！已啟動「回家模式」：開啟客廳主燈、冷氣（24°C）與清淨機');
  } else if (/(睡覺|想睡|晚安|就寢|sleep mode)/i.test(text)) {
    actions.push({ type: 'iot_scene', scene: 'sleep' });
    replies.push('晚安！已啟動「睡眠模式」：關閉燈光與窗簾，冷氣調整為舒眠 26°C');
  } else if (/(專注模式|我要工作|我要讀書|寫程式模式|focus mode)/i.test(text)) {
    actions.push({ type: 'iot_scene', scene: 'focus' });
    replies.push('已啟動「專注模式」：開啟照明、冷氣（23°C）、循環扇與空氣清淨機');
  } else {
    const turnOff = /(關掉|關閉|關上|把.*關|不要開|turn off|close)/i.test(text);

    if (/(好熱|太熱|很熱|悶熱)/.test(text)) {
      actions.push({ type: 'iot_climate', deviceId: 'ac', on: true, temp: 23 });
      actions.push({ type: 'iot_toggle', deviceId: 'fan', on: true });
      replies.push('幫您把冷氣開到 23°C 並啟動循環扇降溫');
    } else if (/(好冷|太冷|很冷)/.test(text)) {
      actions.push({ type: 'iot_climate', deviceId: 'ac', on: true, temp: 27 });
      actions.push({ type: 'iot_toggle', deviceId: 'fan', on: false });
      replies.push('幫您關閉循環扇並將冷氣調暖到 27°C');
    } else if (/(冷氣|空調|\bac\b)/i.test(text)) {
      const tempMatch = text.match(/(\d{2})/);
      if (tempMatch) {
        const temp = Math.max(16, Math.min(30, parseInt(tempMatch[1], 10)));
        actions.push({ type: 'iot_climate', deviceId: 'ac', on: true, temp });
        replies.push(`已將智慧冷氣設定為 ${temp}°C`);
      } else {
        const on = !turnOff;
        actions.push({ type: 'iot_toggle', deviceId: 'ac', on });
        replies.push(`已為您${on ? '開啟' : '關閉'}智慧冷氣`);
      }
    }

    if (/(好暗|太暗|看不清|亮一點)/.test(text)) {
      actions.push({ type: 'iot_toggle', deviceId: 'livingLight', on: true });
      replies.push('幫您開啟客廳主燈照明');
    } else if (/(電燈|主燈|客廳燈|開燈|關燈|\blight\b)/i.test(text)) {
      const on = !turnOff && !text.includes('關燈');
      actions.push({ type: 'iot_toggle', deviceId: 'livingLight', on });
      replies.push(`已為您${on ? '開啟' : '關閉'}客廳主燈`);
    }

    if (/(電扇|風扇|循環扇|\bfan\b)/i.test(text)) {
      const on = !turnOff;
      actions.push({ type: 'iot_toggle', deviceId: 'fan', on });
      replies.push(`已為您${on ? '開啟' : '關閉'}循環扇`);
    }
    if (/(清淨|空氣不好|灰塵|過敏|purifier)/i.test(text)) {
      const on = !turnOff;
      actions.push({ type: 'iot_toggle', deviceId: 'purifier', on });
      replies.push(`已為您${on ? '開啟' : '關閉'}空氣清淨機`);
    }
    if (/(窗簾|陽光|curtain)/i.test(text)) {
      const on = !turnOff;
      actions.push({ type: 'iot_toggle', deviceId: 'curtain', on });
      replies.push(`已為您${on ? '拉開' : '關上'}電動窗簾`);
    }
    if (/(門鎖|上鎖|鎖門|解鎖|\block\b)/i.test(text)) {
      const on = !text.includes('解鎖') && !text.includes('開門');
      actions.push({ type: 'iot_toggle', deviceId: 'lock', on });
      replies.push(`大門電子鎖已${on ? '安全上鎖' : '暫時解鎖'}`);
    }
  }

  // 6. Fruit Ninja Game
  if (/(切水果|切西瓜|玩遊戲|想玩|打電動|開遊戲|game)/i.test(text)) {
    const maximize = /(全螢幕|放大|滿版)/.test(text);
    actions.push({ type: 'open_window', windowId: 'win-game', maximize });
    replies.push('已開啟「🍉 AI 體感切水果」遊戲！揮手即可切水果、握拳可格擋飛鏢');
  }

  // 7. Domestic & International News
  if (/(新聞|時事|頭條|發生什麼事|news)/i.test(text)) {
    const cat = /(國際|世界|國外|world)/i.test(text) ? 'world' : /(科技|ai新聞|tech)/i.test(text) ? 'tech' : 'domestic';
    actions.push({ type: 'open_news', category: cat });
    const label = cat === 'world' ? '國際新聞' : cat === 'tech' ? '科技新知' : '國內新聞';
    replies.push(`已為您開啟「${label}」，點擊任意標題即可直接跳轉網站閱讀`);
  }

  // 8. Weather & City Lookup & Outfit Advice
  const knownCities = ['台北', '臺北', '新北', '基隆', '桃園', '新竹', '苗栗', '台中', '臺中', '彰化', '嘉義', '台南', '臺南', '高雄', '屏東', '宜蘭', '花蓮', '台東', '臺東', '澎湖', '東京', '大阪', '首爾', '香港', '新加坡', '紐約', '倫敦'];
  const mentionedCity = knownCities.find((c) => text.includes(c));
  const asksWeather = /(天氣|幾度|下雨|氣溫|氣象|冷嗎|熱嗎|weather)/i.test(text);
  const asksOutfit = /(穿什麼|穿搭|穿哪件|怎麼穿|outfit)/i.test(text);

  if (mentionedCity && (asksWeather || asksOutfit)) {
    actions.push({ type: 'weather_city', city: mentionedCity });
    replies.push(`已將天氣 App 切換至「${mentionedCity}」並為您更新最新氣象預報`);
  } else if (asksOutfit) {
    const weather = context.weather || '台北 23°C 多雲時晴';
    const tempMatch = weather.match(/(-?\d+)°C/);
    const t = tempMatch ? parseInt(tempMatch[1], 10) : 23;
    let outfit = '透氣棉質上衣搭配輕薄外套，早晚溫差剛剛好';
    if (t >= 28) outfit = '透氣短袖或涼感上衣搭配防曬配件，記得多補充水分';
    else if (t <= 17) outfit = '保暖長袖內搭加上防風外套或針織衫，出門注意保暖';
    const rainNote = weather.includes('雨') ? '；另外有降雨機率，建議隨身帶把摺疊傘' : '';
    replies.push(`目前天氣：${weather}。建議穿${outfit}${rainNote}`);
  } else if (asksWeather) {
    actions.push({ type: 'open_window', windowId: 'win-weather' });
    replies.push(`目前天氣：${context.weather || '多雲時晴 23°C'}，已打開詳細天氣預報`);
  }

  // 9. Query Schedule
  if (actions.every((a) => a.type !== 'add_schedule') && /(行程|待辦|有什麼事|行事曆|排程|schedule)/i.test(text)) {
    actions.push({ type: 'open_window', windowId: 'win-schedule' });
    replies.push(`您今天的行程：${context.scheduleSummary || '目前尚未新增任何行程'}`);
  }

  // 10. AR Accessories, Image Filters, Studio, Snapshot, Face ID
  if (/(墨鏡|太陽眼鏡|sunglasses)/i.test(text)) {
    actions.push({ type: 'ar_mode', mode: 'sunglasses' });
    replies.push('已戴上 AR 賽博墨鏡');
  }
  if (/(皇冠|王冠|crown)/i.test(text)) {
    actions.push({ type: 'ar_mode', mode: 'crown' });
    replies.push('已戴上 AR 魔鏡皇冠');
  }
  if (/(貓耳|變貓|貓咪|cat)/i.test(text)) {
    actions.push({ type: 'ar_mode', mode: 'cat' });
    replies.push('已開啟 AR 貓耳濾鏡');
  }
  if (/(鋼鐵人|面罩|hud)/i.test(text)) {
    actions.push({ type: 'ar_mode', mode: 'hud' });
    replies.push('已啟動戰術 HUD 面罩');
  }
  if (/(腮紅|美妝|化妝|blush)/i.test(text)) {
    actions.push({ type: 'ar_mode', mode: 'blush' });
    replies.push('已開啟 AR 虛擬腮紅美妝');
  }
  if (/(關閉ar|關掉ar|取消特效|清除特效|清除濾鏡|恢復原圖|不要濾鏡|關掉濾鏡)/i.test(text)) {
    actions.push({ type: 'ar_mode', mode: 'none' });
    actions.push({ type: 'filter_mode', mode: 'normal' });
    replies.push('已關閉所有 AR 特效與濾鏡，恢復原始鏡面');
  }
  if (/(美肌|柔光|變美|修圖)/i.test(text)) {
    actions.push({ type: 'filter_mode', mode: 'beauty' });
    replies.push('已開啟美肌柔光濾鏡');
  }
  if (/(素描|手繪|邊緣)/i.test(text)) {
    actions.push({ type: 'filter_mode', mode: 'sketch' });
    replies.push('已切換至 Sobel 素描濾鏡');
  }
  if (/(賽博|霓虹|cyberpunk)/i.test(text)) {
    actions.push({ type: 'filter_mode', mode: 'cyberpunk' });
    replies.push('已開啟賽博龐克霓虹濾鏡');
  }
  if (/(熱像|紅外線|thermal)/i.test(text)) {
    actions.push({ type: 'filter_mode', mode: 'thermal' });
    replies.push('已切換至熱像儀濾鏡');
  }
  if (/(生圖|變裝|風格照|畫一張|stable diffusion)/i.test(text)) {
    actions.push({ type: 'open_window', windowId: 'win-studio' });
    replies.push('已開啟 AI 魔鏡造型生圖室');
  }
  if (/(拍照|自拍|拍一張|截圖|照相|photo)/i.test(text)) {
    actions.push({ type: 'take_snapshot' });
    replies.push('喀嚓！已為您拍下目前魔鏡畫面');
  }
  if (/(臉部辨識|人臉|註冊臉|切換身份)/i.test(text)) {
    actions.push({ type: 'open_window', windowId: 'win-face' });
    replies.push('已開啟 128 維臉部辨識管理視窗');
  }

  // 11. Desktop Window Controls
  if (/(關閉全部|全部關掉|顯示桌布|收起全部|清理桌面|回到桌布)/i.test(text)) {
    actions.push({ type: 'show_desktop' });
    replies.push('已收合所有視窗，還給您乾淨的全螢幕鏡頭桌布');
  } else if (/(全螢幕|放大螢幕|fullscreen)/i.test(text) && !/(切水果|遊戲)/.test(text)) {
    actions.push({ type: 'fullscreen' });
    replies.push('已為您切換全螢幕模式');
  }

  // If one or more concrete mirror actions were executed, combine their confirmations cleanly!
  if (replies.length > 0) {
    return {
      reply: replies.join('；') + '！',
      actions,
    };
  }

  // 12. Utility Queries: Math, Time, Date, Jokes, Conversation
  const mathAns = tryMathEval(text);
  if (mathAns) {
    return { reply: `計算結果：${mathAns}`, actions: [] };
  }

  if (/(幾點|現在時間|時間幾點|what time)/i.test(text)) {
    return { reply: `現在時間是 ${formatNow()}。`, actions: [] };
  }
  if (/(幾號|幾月|星期幾|禮拜幾|日期)/i.test(text)) {
    let offset = 0;
    let label = '今天';
    const relMatch = text.match(/([0-9一二兩三四五六七八九十]{1,3})\s*天(後|后|前)/);
    if (relMatch) {
      const n = chineseNumToInt(relMatch[1]);
      if (!Number.isNaN(n)) {
        const isBefore = relMatch[2] === '前';
        offset = isBefore ? -n : n;
        label = `${n}天${isBefore ? '前' : '後'}`;
      }
    } else if (text.includes('大後天') || text.includes('大后天')) {
      offset = 3;
      label = '大後天';
    } else if (text.includes('後天') || text.includes('后天')) {
      offset = 2;
      label = '後天';
    } else if (text.includes('明天') || text.includes('明日')) {
      offset = 1;
      label = '明天';
    } else if (text.includes('前天')) {
      offset = -2;
      label = '前天';
    } else if (text.includes('昨天') || text.includes('昨日')) {
      offset = -1;
      label = '昨天';
    }
    return { reply: `${label}是 ${formatDateWithOffset(offset)}。`, actions: [] };
  }
  if (/(無聊|沒事做|不知道幹嘛)/.test(text)) {
    actions.push({ type: 'open_window', windowId: 'win-game' });
    return { reply: `無聊的話我幫您打開「🍉 AI 體感切水果」動動手，或也可以對我說「我想聽音樂」放鬆一下！`, actions };
  }
  if (/(笑話|好笑|講笑話)/.test(text)) {
    const jokes = [
      '為什麼魔鏡永遠不會說謊？因為它只會「照實」呈現！',
      '程式設計師照魔鏡時最怕看到什麼？不是黑眼圈，是忘記寫分號的 Bug！',
      '有一天冷氣跟電風扇比賽誰比較受歡迎，結果魔鏡說：你們都很好，因為大家每天都要叫我幫你們開機！',
    ];
    return { reply: jokes[Math.floor(Math.random() * jokes.length)], actions: [] };
  }
  if (/(你好|早安|午安|哈囉|嗨|hello|hi)/i.test(text)) {
    return {
      reply: `${user} 您好！現在是 ${formatNow()}，天氣 ${context.weather || '晴朗舒適'}。想聽音樂、開冷氣、看新聞、查天氣或切西瓜都可以直接跟我說！`,
      actions: [],
    };
  }
  if (/(謝謝|感謝|thank)/i.test(text)) {
    return { reply: `不客氣 ${user}！隨時為您服務！`, actions: [] };
  }
  if (/(累|壓力|鼓勵|加油|難過|煩)/.test(text)) {
    return { reply: `${user} 辛苦了！深呼吸一下，您已經做得很棒了，要不要聽首放鬆音樂休息一下？直接說「我想聽音樂」就可以喔！`, actions: [] };
  }

  return {
    reply: `${user}，我聽到了「${text}」。您可以直接自然地對我說：「我想聽音樂」、「好熱開冷氣」、「幫我記一下晚上七點吃飯」、「台中會下雨嗎」、「我想切西瓜」、「看國際新聞」或「倒數 10 秒」！`,
    actions: [],
  };
}

export class VoiceAIEngine {
  constructor({ onListeningChange, onTranscript, onReply }) {
    this.onListeningChange = onListeningChange || (() => {});
    this.onTranscript = onTranscript || (() => {});
    this.onReply = onReply || (() => {});

    this.ttsEnabled = true;
    this.ttsRate = 1.05;
    this.ttsPitch = 1.0;
    this.ttsVoiceName = '';
    this.isListening = false;
    this.onVoicesReady = null;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        if (typeof this.onVoicesReady === 'function') {
          this.onVoicesReady(this.getAvailableVoices());
        }
      };
    }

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

  getAvailableVoices() {
    if (!('speechSynthesis' in window)) return [];
    const all = window.speechSynthesis.getVoices() || [];
    // Sort: zh-TW Natural/Online first -> other zh-TW -> other zh -> others
    const score = (v) => {
      const lang = (v.lang || '').toLowerCase();
      const name = (v.name || '').toLowerCase();
      let s = 0;
      if (lang.includes('zh-tw') || lang.includes('zh_tw')) s += 100;
      else if (lang.includes('zh-hk')) s += 70;
      else if (lang.includes('zh')) s += 50;
      if (name.includes('natural') || name.includes('online') || name.includes('google')) s += 20;
      return s;
    };
    return [...all].sort((a, b) => score(b) - score(a));
  }

  speak(text) {
    if (!this.ttsEnabled || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-TW';
      utter.rate = this.ttsRate;
      utter.pitch = this.ttsPitch;
      const voices = this.getAvailableVoices();
      let picked = null;
      if (this.ttsVoiceName) {
        picked = voices.find((v) => v.name === this.ttsVoiceName) || null;
      }
      if (!picked) {
        picked = voices.find((v) => (v.lang || '').toLowerCase().includes('zh-tw'))
          || voices.find((v) => (v.lang || '').toLowerCase().includes('zh'))
          || null;
      }
      if (picked) {
        utter.voice = picked;
        if (picked.lang) utter.lang = picked.lang;
      }
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  async askAI({ prompt, provider, apiKey, model, context }) {
    // When using built-in local AI, execute instantaneously client-side with zero network delay (also keeps AudioContext gesture fresh!)
    if (provider === 'local' || !apiKey) {
      const localData = runClientSmartAssistant(prompt, context);
      this.onReply(localData.reply, localData.actions);
      this.speak(localData.reply);
      return { ok: true, provider: 'client-local', ...localData };
    }

    // External LLM via backend /api/ai/chat (always merges local mirror actions too)
    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, provider, apiKey, model, context }),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
        const data = await resp.json();
        const localFallback = runClientSmartAssistant(prompt, context);
        const actions = Array.isArray(data.actions) && data.actions.length > 0 ? data.actions : localFallback.actions;
        const reply = data.reply || localFallback.reply;
        this.onReply(reply, actions, data.warning);
        this.speak(reply);
        return data;
      }
    } catch (_) {}

    const localData = runClientSmartAssistant(prompt, context);
    this.onReply(localData.reply, localData.actions);
    this.speak(localData.reply);
    return { ok: true, provider: 'client-local', ...localData };
  }
}
