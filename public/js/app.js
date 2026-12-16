import { VisionAREngine } from './vision-ar.js';
import { AIStyleStudio } from './ai-studio.js';
import { MirrorMediaPlayer } from './media-player.js';
import { VoiceAIEngine } from './voice-ai.js';

const CFG_STORAGE_KEY = 'aura_mirror_config_v4';
const SCHED_STORAGE_KEY = 'aura_mirror_schedule_v1';
const CITY_STORAGE_KEY = 'aura_mirror_weather_city_v1';
const IOT_STORAGE_KEY = 'aura_mirror_iot_v1';

const DEFAULT_IOT_STATE = {
  livingLight: { id: 'livingLight', name: '客廳主燈', room: '客廳', type: 'switch', on: true, watts: 28, icon: '💡' },
  ac: { id: 'ac', name: '智慧冷氣', room: '客廳', type: 'climate', on: true, temp: 24, watts: 850, icon: '❄️' },
  fan: { id: 'fan', name: '循環扇', room: '玄關', type: 'switch', on: false, watts: 35, icon: '🌀' },
  purifier: { id: 'purifier', name: '空氣清淨機', room: '客廳', type: 'switch', on: true, watts: 42, icon: '🍃' },
  curtain: { id: 'curtain', name: '電動窗簾', room: '客廳', type: 'switch', on: true, watts: 12, icon: '🪟' },
  lock: { id: 'lock', name: '大門電子鎖', room: '玄關', type: 'lock', on: true, watts: 5, icon: '🔒' },
};

const MODE_IOT_META = {
  'e-family': {
    title: '🔌 智慧家電 IoT 中控',
    scenes: [
      { id: 'home', label: '回家' },
      { id: 'away', label: '出門' },
      { id: 'focus', label: '專注' },
      { id: 'sleep', label: '睡眠' },
    ],
    devices: {
      livingLight: { name: '客廳主燈', icon: '💡' },
      ac: { name: '智慧冷氣', icon: '❄️' },
      fan: { name: '玄關循環扇', icon: '🌀' },
      purifier: { name: '空氣清淨機', icon: '🍃' },
      curtain: { name: '電動窗簾', icon: '🪟' },
      lock: { name: '大門電子鎖', icon: '🔒' },
    },
  },
  'e-company': {
    title: '🏢 智慧辦公 IoT 中控',
    scenes: [
      { id: 'home', label: '上班' },
      { id: 'focus', label: '會議' },
      { id: 'sleep', label: '簡報' },
      { id: 'away', label: '下班' },
    ],
    devices: {
      livingLight: { name: '會議室照明', icon: '💡' },
      ac: { name: '中央空調', icon: '❄️' },
      fan: { name: '投影機電源', icon: '📽️' },
      purifier: { name: '新風清淨機', icon: '🍃' },
      curtain: { name: '自動遮陽簾', icon: '🪟' },
      lock: { name: '門禁系統', icon: '🪪' },
    },
  },
};

function loadLocalIoTState() {
  try {
    const saved = JSON.parse(localStorage.getItem(IOT_STORAGE_KEY) || 'null');
    if (saved && saved.livingLight) return saved;
  } catch (_) {}
  return JSON.parse(JSON.stringify(DEFAULT_IOT_STATE));
}

function saveLocalIoTState(state) {
  try {
    localStorage.setItem(IOT_STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}

const DEFAULT_CONFIG = {
  hubMode: 'e-family',
  aiProvider: 'local',
  geminiModel: 'gemini-2.5-flash',
  aiKey: '',
  sdUrl: 'http://127.0.0.1:7860',
  iotWebhookUrl: '',
  mirrorOpacity: 0.96,
  ttsRate: 1.05,
  ttsPitch: 1.0,
  ttsVoiceName: '',
};

const DEFAULT_CITY = {
  name: '台北',
  region: '台灣',
  lat: 25.033,
  lon: 121.5654,
};

// Built-in popular cities for instant Chinese city matching
const PRESET_CITIES = [
  { name: '台北', aliases: ['臺北', '台北市', '臺北市', 'taipei'], region: '台灣', lat: 25.033, lon: 121.5654 },
  { name: '新北', aliases: ['新北市', 'new taipei'], region: '台灣', lat: 25.012, lon: 121.4657 },
  { name: '基隆', aliases: ['基隆市', 'keelung'], region: '台灣', lat: 25.1276, lon: 121.7392 },
  { name: '桃園', aliases: ['桃園市', 'taoyuan'], region: '台灣', lat: 24.9936, lon: 121.301 },
  { name: '新竹', aliases: ['新竹市', '新竹縣', 'hsinchu'], region: '台灣', lat: 24.8138, lon: 120.9675 },
  { name: '苗栗', aliases: ['苗栗縣', 'miaoli'], region: '台灣', lat: 24.5602, lon: 120.8214 },
  { name: '台中', aliases: ['臺中', '台中市', '臺中市', 'taichung'], region: '台灣', lat: 24.1477, lon: 120.6736 },
  { name: '彰化', aliases: ['彰化縣', 'changhua'], region: '台灣', lat: 24.0518, lon: 120.5161 },
  { name: '嘉義', aliases: ['嘉義市', '嘉義縣', 'chiayi'], region: '台灣', lat: 23.4801, lon: 120.4491 },
  { name: '台南', aliases: ['臺南', '台南市', '臺南市', 'tainan'], region: '台灣', lat: 22.9999, lon: 120.2269 },
  { name: '高雄', aliases: ['高雄市', 'kaohsiung'], region: '台灣', lat: 22.6273, lon: 120.3014 },
  { name: '屏東', aliases: ['屏東縣', 'pingtung'], region: '台灣', lat: 22.6762, lon: 120.4929 },
  { name: '宜蘭', aliases: ['宜蘭縣', 'yilan'], region: '台灣', lat: 24.757, lon: 121.753 },
  { name: '花蓮', aliases: ['花蓮縣', 'hualien'], region: '台灣', lat: 23.9872, lon: 121.6016 },
  { name: '台東', aliases: ['臺東', '台東縣', 'taitung'], region: '台灣', lat: 22.7583, lon: 121.1444 },
  { name: '澎湖', aliases: ['澎湖縣', 'penghu'], region: '台灣', lat: 23.5712, lon: 119.5793 },
  { name: '東京', aliases: ['tokyo'], region: '日本', lat: 35.6762, lon: 139.6503 },
  { name: '大阪', aliases: ['osaka'], region: '日本', lat: 34.6937, lon: 135.5023 },
  { name: '首爾', aliases: ['seoul'], region: '韓國', lat: 37.5665, lon: 126.978 },
  { name: '香港', aliases: ['hong kong'], region: '香港', lat: 22.3193, lon: 114.1694 },
  { name: '新加坡', aliases: ['singapore'], region: '新加坡', lat: 1.3521, lon: 103.8198 },
  { name: '紐約', aliases: ['new york'], region: '美國', lat: 40.7128, lon: -74.006 },
  { name: '倫敦', aliases: ['london'], region: '英國', lat: 51.5074, lon: -0.1278 },
];

function loadConfig() {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(localStorage.getItem(CFG_STORAGE_KEY) || '{}') };
  } catch (_) {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(cfg) {
  localStorage.setItem(CFG_STORAGE_KEY, JSON.stringify(cfg));
}

function loadSelectedCity() {
  try {
    const saved = JSON.parse(localStorage.getItem(CITY_STORAGE_KEY) || 'null');
    if (saved && typeof saved.lat === 'number' && typeof saved.lon === 'number') return saved;
  } catch (_) {}
  return { ...DEFAULT_CITY };
}

function saveSelectedCity(city) {
  localStorage.setItem(CITY_STORAGE_KEY, JSON.stringify(city));
}

function loadScheduleItems() {
  try {
    const saved = JSON.parse(localStorage.getItem(SCHED_STORAGE_KEY) || 'null');
    if (Array.isArray(saved)) return saved;
  } catch (_) {}
  return [
    { id: 's-1', time: '10:00', tag: '重要', text: '程式語言期末專題簡報準備', done: false },
    { id: 's-2', time: '14:30', tag: '個人', text: '測試 AI 智慧魔鏡與 Gemini 對話', done: false },
  ];
}

function saveScheduleItems(items) {
  localStorage.setItem(SCHED_STORAGE_KEY, JSON.stringify(items));
}

// ===== DOM References =====
const els = {
  clockTime: document.getElementById('clock-time'),
  clockSeconds: document.getElementById('clock-seconds'),
  clockDate: document.getElementById('clock-date'),
  weatherIcon: document.getElementById('weather-icon'),
  weatherTemp: document.getElementById('weather-temp'),
  weatherDesc: document.getElementById('weather-desc'),
  recognizedUser: document.getElementById('recognized-user'),
  visionMetrics: document.getElementById('vision-metrics'),
  aiProviderBadge: document.getElementById('ai-provider-badge'),
  aiReplyText: document.getElementById('ai-reply-text'),
  aiToastBar: document.getElementById('ai-toast-bar'),
  hubModePill: document.getElementById('hub-mode-pill'),
  scheduleTitle: document.getElementById('schedule-title'),
  scheduleList: document.getElementById('schedule-list'),
  scheduleCount: document.getElementById('schedule-count'),
  iotTitle: document.getElementById('iot-title'),
  iotGrid: document.getElementById('iot-grid'),
  iotWatts: document.getElementById('iot-watts'),
  mirrorCanvas: document.getElementById('mirror-canvas'),
  webcamVideo: document.getElementById('webcam-video'),
  cameraFallbackBanner: document.getElementById('camera-fallback-banner'),
  snapshotToast: document.getElementById('snapshot-toast'),
  snapshotThumb: document.getElementById('snapshot-thumb'),
  btnSnapDownload: document.getElementById('btn-snap-download'),
};

let config = loadConfig();
let selectedCity = loadSelectedCity();
let scheduleItems = loadScheduleItems();
let iotState = {};
let hasServerGeminiKey = false;
let weatherSummary = `${selectedCity.name} 23°C 多雲時晴`;
let lastSnapshotDataUrl = null;

function showAIToast(text) {
  els.aiReplyText.textContent = text;
  els.aiToastBar.classList.remove('hidden');
}

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// ===== 0. Desktop Window Manager (Open / Minimize / Maximize / Close / Focus / Drag) =====
let topZIndex = 30;
const positionedWindows = new Set();
const minimizedWindows = new Set();

function syncDockStates() {
  document.querySelectorAll('.dock-item[data-toggle-window]').forEach((btn) => {
    const winId = btn.dataset.toggleWindow;
    const winEl = document.getElementById(winId);
    const isVisible = Boolean(winEl && !winEl.classList.contains('hidden'));
    const isMin = minimizedWindows.has(winId);
    btn.classList.toggle('open', isVisible);
    btn.classList.toggle('minimized', !isVisible && isMin);
  });
}

function focusWindow(winEl) {
  if (!winEl) return;
  topZIndex += 1;
  winEl.style.zIndex = String(topZIndex);
  document.querySelectorAll('.desktop-window').forEach((w) => w.classList.toggle('focused', w === winEl));
}

const DOCK_SAFE_GAP = 100; // Always keep every window cleanly above the floating bottom Dock

function clampWindowIntoViewport(winEl) {
  if (!winEl || winEl.classList.contains('hidden') || winEl.classList.contains('maximized')) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxBottom = vh - DOCK_SAFE_GAP;
  const rect = winEl.getBoundingClientRect();

  let left = rect.left;
  let top = rect.top;

  if (left + rect.width > vw - 8) left = vw - rect.width - 8;
  if (left < 8) left = 8;

  // If dynamic content growth (weather/news/chat) pushed bottom under the Dock, lift top upward!
  if (top + rect.height > maxBottom) {
    top = maxBottom - rect.height;
  }
  if (top < 12) top = 12;

  winEl.style.left = `${Math.round(left)}px`;
  winEl.style.top = `${Math.round(top)}px`;
}

function positionWindowInitially(winEl) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = winEl.getBoundingClientRect();
  const w = rect.width || 340;
  const h = rect.height || 260;
  const pos = winEl.dataset.pos || 'center';
  const maxBottom = vh - DOCK_SAFE_GAP;
  const topSafe = 96;

  let left = (vw - w) / 2;
  let top = Math.max(topSafe, (maxBottom - h) / 2);

  if (pos === 'left') {
    left = 18;
    top = topSafe;
  } else if (pos === 'right') {
    left = vw - w - 18;
    top = topSafe;
  } else if (pos === 'top-right') {
    left = vw - w - 18;
    top = topSafe;
  } else if (pos === 'bottom-left') {
    left = 18;
    top = maxBottom - h;
  } else if (pos === 'bottom-right') {
    left = vw - w - 18;
    top = maxBottom - h;
  } else if (pos === 'bottom-center') {
    left = (vw - w) / 2;
    top = maxBottom - h;
  }

  left = Math.max(10, Math.min(vw - w - 10, left));
  top = Math.max(12, Math.min(maxBottom - h, top));

  winEl.style.left = `${Math.round(left)}px`;
  winEl.style.top = `${Math.round(top)}px`;
}

function clampAllWindowsIntoViewport() {
  document.querySelectorAll('.desktop-window:not(.hidden):not(.maximized)').forEach(clampWindowIntoViewport);
}

// Auto-reclamp any window whose content grows dynamically (Weather forecast, News list, AI Chat messages)
const windowResizeObserver = typeof ResizeObserver !== 'undefined'
  ? new ResizeObserver((entries) => {
      for (const entry of entries) {
        clampWindowIntoViewport(entry.target);
      }
    })
  : null;

document.querySelectorAll('.desktop-window').forEach((winEl) => {
  windowResizeObserver?.observe(winEl);
});

function ensureFruitGameLoaded() {
  const frame = document.getElementById('fruit-game-frame');
  if (!frame) return;
  const curSrc = frame.getAttribute('src') || '';
  if (!curSrc || curSrc === 'about:blank') {
    const camFlag = vision.hasCamera ? '1' : '0';
    frame.setAttribute('src', `fruit-game.html?cam=${camFlag}`);
  }
}

function unloadFruitGame() {
  const frame = document.getElementById('fruit-game-frame');
  if (!frame) return;
  frame.setAttribute('src', 'about:blank');
}

function notifyGameResize() {
  const frame = document.getElementById('fruit-game-frame');
  if (!frame) return;
  setTimeout(() => {
    try {
      frame.contentWindow?.dispatchEvent(new Event('resize'));
    } catch (_) {}
  }, 60);
}

function avoidOverlapWithVoice(winEl) {
  const voiceEl = document.getElementById('win-voice');
  if (!voiceEl || voiceEl.classList.contains('hidden') || winEl === voiceEl) return;
  const r1 = winEl.getBoundingClientRect();
  const r2 = voiceEl.getBoundingClientRect();
  const overlaps = !(r1.right < r2.left + 12 || r1.left > r2.right - 12 || r1.bottom < r2.top + 12 || r1.top > r2.bottom - 12);
  if (overlaps) {
    // Shift cleanly to upper-right above AI Voice so Close/Mute buttons are never covered
    const vw = window.innerWidth;
    const targetLeft = Math.max(12, vw - r1.width - 18);
    winEl.style.left = `${Math.round(targetLeft)}px`;
    winEl.style.top = '104px';
  }
}

function openWindow(winId, options = {}) {
  const winEl = document.getElementById(winId);
  if (!winEl) return;
  const wasHidden = winEl.classList.contains('hidden');
  minimizedWindows.delete(winId);
  winEl.classList.remove('hidden');

  if (!positionedWindows.has(winId)) {
    positionWindowInitially(winEl);
    positionedWindows.add(winId);
  } else if (wasHidden && !winEl.classList.contains('maximized')) {
    clampAllWindowsIntoViewport();
  }

  if (options.avoidVoice) {
    avoidOverlapWithVoice(winEl);
  }

  focusWindow(winEl);
  syncDockStates();

  if (winId === 'win-game') {
    ensureFruitGameLoaded();
    notifyGameResize();
  }
  if (winId === 'win-studio') studio.captureFromMirror(els.mirrorCanvas);
  if (winId === 'win-face') renderFaceProfiles();
  if (winId === 'win-settings') applyConfigToUI();
  if (winId === 'win-weather') fetchDetailedWeather(selectedCity);
  if (winId === 'win-news') loadNewsCategory(currentNewsCategory);
}

function minimizeWindow(winId) {
  const winEl = document.getElementById(winId);
  if (!winEl) return;
  minimizedWindows.add(winId);
  winEl.classList.add('hidden');
  winEl.classList.remove('focused');
  syncDockStates();
}

function toggleMaximizeWindow(winId) {
  const winEl = document.getElementById(winId);
  if (!winEl) return;
  const isMax = winEl.classList.toggle('maximized');
  const maxBtn = winEl.querySelector(`[data-max-window="${winId}"]`);
  if (maxBtn) {
    maxBtn.innerHTML = isMax
      ? '<svg class="svg-icon"><use href="#ico-restore"/></svg>'
      : '<svg class="svg-icon"><use href="#ico-max"/></svg>';
    maxBtn.title = isMax ? '還原視窗大小' : '放大滿版';
  }
  focusWindow(winEl);
  if (!isMax) clampAllWindowsIntoViewport();
  if (winId === 'win-game') notifyGameResize();
}

function closeWindow(winId) {
  const winEl = document.getElementById(winId);
  if (!winEl) return;
  minimizedWindows.delete(winId);
  winEl.classList.add('hidden');
  winEl.classList.remove('focused', 'maximized');
  const maxBtn = winEl.querySelector(`[data-max-window="${winId}"]`);
  if (maxBtn) {
    maxBtn.innerHTML = '<svg class="svg-icon"><use href="#ico-max"/></svg>';
    maxBtn.title = '放大／還原';
  }
  if (winId === 'win-game') unloadFruitGame();
  syncDockStates();
}

function toggleWindow(winId) {
  const winEl = document.getElementById(winId);
  if (!winEl) return;
  if (winEl.classList.contains('hidden')) {
    openWindow(winId);
  } else if (!winEl.classList.contains('focused')) {
    focusWindow(winEl);
  } else {
    minimizeWindow(winId);
  }
}

function minimizeAllWindows() {
  document.querySelectorAll('.desktop-window:not(.hidden)').forEach((w) => {
    minimizedWindows.add(w.id);
    w.classList.add('hidden');
    w.classList.remove('focused');
  });
  syncDockStates();
}

function initWindowDragging() {
  document.querySelectorAll('.desktop-window').forEach((winEl) => {
    winEl.addEventListener('pointerdown', () => focusWindow(winEl));

    const header = winEl.querySelector('.window-header');
    if (!header) return;

    // Double-click title bar toggles Maximize / Restore just like a real desktop OS
    header.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, label, input, select')) return;
      toggleMaximizeWindow(winEl.id);
    });

    header.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, label, input, select')) return;
      if (winEl.classList.contains('maximized')) return;
      e.preventDefault();
      focusWindow(winEl);

      const rect = winEl.getBoundingClientRect();
      const offsetX = e.clientX - rect.left;
      const offsetY = e.clientY - rect.top;

      // Prevent iframes from swallowing mousemove while dragging
      const iframes = document.querySelectorAll('iframe');
      iframes.forEach((f) => { f.style.pointerEvents = 'none'; });

      const onMove = (ev) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const nextLeft = Math.max(6, Math.min(vw - rect.width - 6, ev.clientX - offsetX));
        const nextTop = Math.max(10, Math.min(vh - DOCK_SAFE_GAP - 44, ev.clientY - offsetY));
        winEl.style.left = `${Math.round(nextLeft)}px`;
        winEl.style.top = `${Math.round(nextTop)}px`;
      };

      const onUp = () => {
        iframes.forEach((f) => { f.style.pointerEvents = ''; });
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });

  window.addEventListener('resize', clampAllWindowsIntoViewport);
}
initWindowDragging();

document.querySelectorAll('[data-toggle-window]').forEach((btn) => {
  btn.addEventListener('click', () => toggleWindow(btn.dataset.toggleWindow));
});
document.querySelectorAll('[data-open-window]').forEach((btn) => {
  btn.addEventListener('click', () => openWindow(btn.dataset.openWindow));
});
document.querySelectorAll('[data-min-window]').forEach((btn) => {
  btn.addEventListener('click', () => minimizeWindow(btn.dataset.minWindow));
});
document.querySelectorAll('[data-max-window]').forEach((btn) => {
  btn.addEventListener('click', () => toggleMaximizeWindow(btn.dataset.maxWindow));
});
document.querySelectorAll('[data-close-window]').forEach((btn) => {
  btn.addEventListener('click', () => closeWindow(btn.dataset.closeWindow));
});
document.getElementById('btn-show-desktop').addEventListener('click', () => {
  minimizeAllWindows();
  els.aiToastBar.classList.add('hidden');
});
document.getElementById('btn-hide-ai-toast').addEventListener('click', () => {
  els.aiToastBar.classList.add('hidden');
});

// ===== 1. Clock & Mobile-Style Weather App =====
function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  els.clockTime.textContent = `${hh}:${mm}`;
  els.clockSeconds.textContent = `:${ss}`;
  els.clockDate.textContent = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${days[now.getDay()]}`;
}
updateClock();
setInterval(updateClock, 1000);

function describeWeatherCode(code) {
  if (code === 0) return { icon: '☀️', desc: '晴朗無雲' };
  if (code === 1) return { icon: '🌤️', desc: '大致晴朗' };
  if (code === 2) return { icon: '⛅', desc: '多雲時晴' };
  if (code === 3) return { icon: '☁️', desc: '陰天多雲' };
  if (code === 45 || code === 48) return { icon: '🌫️', desc: '起霧能見度低' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', desc: '細雨毛毛' };
  if (code >= 61 && code <= 67) return { icon: '🌧️', desc: '降雨記得帶傘' };
  if (code >= 71 && code <= 77) return { icon: '❄️', desc: '降雪偏冷' };
  if (code >= 80 && code <= 82) return { icon: '🌦️', desc: '短暫陣雨' };
  if (code >= 95) return { icon: '⛈️', desc: '雷陣雨注意' };
  return { icon: '⛅', desc: '多雲時晴' };
}

function highlightActiveCityChip() {
  document.querySelectorAll('#weather-quick-cities .city-chip').forEach((btn) => {
    btn.classList.toggle('active', selectedCity.name.includes(btn.dataset.city));
  });
}

async function fetchDetailedWeather(city) {
  selectedCity = city;
  saveSelectedCity(city);
  highlightActiveCityChip();

  document.getElementById('w-city-name').textContent = city.name;
  document.getElementById('w-city-region').textContent = `${city.region || '全球'} ・ 更新氣象資料中...`;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max&timezone=auto&forecast_days=5`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('氣象 API 暫時無法連線');
    const data = await resp.json();

    const cur = data.current || {};
    const daily = data.daily || {};
    const hourly = data.hourly || {};

    const temp = Math.round(cur.temperature_2m ?? 23);
    const feels = Math.round(cur.apparent_temperature ?? temp);
    const hum = Math.round(cur.relative_humidity_2m ?? 65);
    const wind = Math.round(cur.wind_speed_10m ?? 8);
    const info = describeWeatherCode(cur.weather_code ?? 2);

    const hi0 = Math.round(daily.temperature_2m_max?.[0] ?? temp + 3);
    const lo0 = Math.round(daily.temperature_2m_min?.[0] ?? temp - 3);
    const rainProb = daily.precipitation_probability_max?.[0] ?? 20;
    const uvMax = daily.uv_index_max?.[0] != null ? daily.uv_index_max[0].toFixed(1) : '--';
    const sunrise = (daily.sunrise?.[0] || '').split('T')[1] || '--:--';
    const sunset = (daily.sunset?.[0] || '').split('T')[1] || '--:--';

    // Sync top-left ambient mirror weather bar
    els.weatherIcon.textContent = info.icon;
    els.weatherTemp.textContent = `${temp}°C`;
    els.weatherDesc.textContent = `${city.name}・${info.desc}`;

    // Update mobile weather app Hero & 6-card detail stats
    document.getElementById('w-city-name').textContent = city.name;
    document.getElementById('w-city-region').textContent = `${city.region || '即時定位'} ・ 剛剛更新`;
    document.getElementById('w-hero-icon').textContent = info.icon;
    document.getElementById('w-hero-temp').textContent = `${temp}°`;
    document.getElementById('w-hero-desc').textContent = info.desc;
    document.getElementById('w-hero-hl').textContent = `最高 ${hi0}° ・ 最低 ${lo0}°`;
    document.getElementById('w-hero-feels').textContent = `體感溫度 ${feels}°`;

    document.getElementById('w-humidity').textContent = `${hum}%`;
    document.getElementById('w-rain-prob').textContent = `${rainProb}%`;
    document.getElementById('w-wind').textContent = `${wind} km/h`;
    document.getElementById('w-uv').textContent = `${uvMax}`;
    document.getElementById('w-sunrise').textContent = sunrise;
    document.getElementById('w-sunset').textContent = sunset;

    weatherSummary = `${city.name} ${temp}°C（體感 ${feels}°C），${info.desc}，濕度 ${hum}%，降雨機率 ${rainProb}%，最高 ${hi0}°C／最低 ${lo0}°C`;

    // Render Next 12 Hours Strip
    const hourlyStrip = document.getElementById('w-hourly-strip');
    hourlyStrip.innerHTML = '';
    const times = hourly.time || [];
    const nowIsoPrefix = (cur.time || '').slice(0, 13);
    let startIdx = times.findIndex((t) => t.startsWith(nowIsoPrefix));
    if (startIdx < 0) startIdx = 0;

    for (let i = startIdx; i < Math.min(times.length, startIdx + 12); i++) {
      const hh = (times[i] || '').split('T')[1]?.slice(0, 5) || '--';
      const hTemp = Math.round(hourly.temperature_2m?.[i] ?? temp);
      const hRain = hourly.precipitation_probability?.[i] ?? 0;
      const hInfo = describeWeatherCode(hourly.weather_code?.[i] ?? 2);
      const card = document.createElement('div');
      card.className = 'w-hour-card';
      card.innerHTML = `
        <span class="muted">${i === startIdx ? '現在' : hh}</span>
        <span style="font-size:1.15rem">${hInfo.icon}</span>
        <strong>${hTemp}°</strong>
        <span class="w-hour-rain">💧${hRain}%</span>
      `;
      hourlyStrip.appendChild(card);
    }

    // Render 5-Day Forecast List
    const dailyList = document.getElementById('w-daily-list');
    dailyList.innerHTML = '';
    const weekNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
    const dTimes = daily.time || [];
    const globalMin = Math.min(...(daily.temperature_2m_min || [10]));
    const globalMax = Math.max(...(daily.temperature_2m_max || [35]));
    const span = Math.max(1, globalMax - globalMin);

    for (let i = 0; i < dTimes.length; i++) {
      const dt = new Date(`${dTimes[i]}T12:00:00`);
      const label = i === 0 ? '今天' : weekNames[dt.getDay()];
      const dInfo = describeWeatherCode(daily.weather_code?.[i] ?? 2);
      const dLo = Math.round(daily.temperature_2m_min?.[i] ?? lo0);
      const dHi = Math.round(daily.temperature_2m_max?.[i] ?? hi0);
      const dRain = daily.precipitation_probability_max?.[i] ?? 0;
      const fillPct = Math.max(18, Math.round(((dHi - dLo) / span) * 100));

      const row = document.createElement('div');
      row.className = 'w-daily-row';
      row.innerHTML = `
        <strong>${label}</strong>
        <span>${dInfo.icon}</span>
        <span class="w-hour-rain">💧${dRain}%</span>
        <div class="w-temp-bar-track"><div class="w-temp-bar-fill" style="width:${fillPct}%"></div></div>
        <span style="text-align:right;font-variant-numeric:tabular-nums">${dLo}° / <strong>${dHi}°</strong></span>
      `;
      dailyList.appendChild(row);
    }
  } catch (err) {
    document.getElementById('w-city-region').textContent = `${city.region || ''} ・ 離線模式（暫無法取得最新氣象）`;
  }
}

async function searchCityAndSelect(query) {
  const clean = query.trim();
  if (!clean) return;
  const resultsBox = document.getElementById('weather-search-results');
  resultsBox.classList.add('hidden');
  resultsBox.innerHTML = '';

  // 1. Check built-in preset Chinese/popular city list first for instant hit
  const lower = clean.toLowerCase();
  const presetMatch = PRESET_CITIES.find(
    (c) => c.name === clean || c.aliases.some((a) => a.toLowerCase() === lower)
  );
  if (presetMatch) {
    await fetchDetailedWeather({ name: presetMatch.name, region: presetMatch.region, lat: presetMatch.lat, lon: presetMatch.lon });
    document.getElementById('weather-city-input').value = '';
    showAIToast(`🌤️ 已切換天氣城市至「${presetMatch.name}」`);
    return;
  }

  // 2. Query Open-Meteo global Geocoding API for any city worldwide
  resultsBox.classList.remove('hidden');
  resultsBox.innerHTML = '<div class="muted" style="padding:4px 6px;">🔍 搜尋全球城市中...</div>';
  try {
    const resp = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=5&language=zh&format=json`);
    const data = await resp.json();
    const list = data.results || [];
    if (list.length === 0) {
      resultsBox.innerHTML = `<div class="muted" style="padding:4px 6px;">找不到「${escapeHtml(clean)}」，可試試輸入英文城市名（如 Kyoto、Paris、Los Angeles）。</div>`;
      return;
    }

    if (list.length === 1) {
      const c = list[0];
      resultsBox.classList.add('hidden');
      await fetchDetailedWeather({
        name: c.name,
        region: [c.admin1, c.country].filter(Boolean).join(' ・ '),
        lat: c.latitude,
        lon: c.longitude,
      });
      document.getElementById('weather-city-input').value = '';
      showAIToast(`🌤️ 已切換天氣城市至「${c.name}」`);
      return;
    }

    resultsBox.innerHTML = '';
    for (const c of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weather-result-item';
      const regionStr = [c.admin1, c.country].filter(Boolean).join(' ・ ');
      btn.innerHTML = `<strong>${escapeHtml(c.name)}</strong><span class="muted">${escapeHtml(regionStr)}</span>`;
      btn.addEventListener('click', async () => {
        resultsBox.classList.add('hidden');
        document.getElementById('weather-city-input').value = '';
        await fetchDetailedWeather({ name: c.name, region: regionStr, lat: c.latitude, lon: c.longitude });
        showAIToast(`🌤️ 已切換天氣城市至「${c.name}」`);
      });
      resultsBox.appendChild(btn);
    }
  } catch (_) {
    resultsBox.innerHTML = '<div class="muted" style="padding:4px 6px;">⚠️ 城市搜尋連線失敗，請檢查網路狀態。</div>';
  }
}

document.getElementById('weather-search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  searchCityAndSelect(document.getElementById('weather-city-input').value);
});

document.getElementById('weather-quick-cities').addEventListener('click', (e) => {
  const btn = e.target.closest('.city-chip');
  if (!btn) return;
  searchCityAndSelect(btn.dataset.city);
});

document.getElementById('btn-weather-refresh').addEventListener('click', () => {
  fetchDetailedWeather(selectedCity);
});

fetchDetailedWeather(selectedCity);

// ===== 2. Manual Editable Schedule (Quick Time Chips + Voice Add + 5s Undo) =====
let lastScheduleBackup = null;
let undoTimerId = null;

function showScheduleUndo(msg, backupSnapshot) {
  lastScheduleBackup = backupSnapshot;
  const bar = document.getElementById('sched-undo-bar');
  const msgEl = document.getElementById('sched-undo-msg');
  if (!bar || !msgEl) return;
  msgEl.textContent = msg;
  bar.classList.remove('hidden');
  if (undoTimerId) clearTimeout(undoTimerId);
  undoTimerId = setTimeout(() => {
    bar.classList.add('hidden');
    lastScheduleBackup = null;
  }, 6000);
}

function getScheduleSummaryForAI() {
  if (!scheduleItems.length) return '今天目前尚未新增任何行程';
  return scheduleItems
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((s) => `${s.time} [${s.tag}] ${s.text}${s.done ? '(已完成)' : ''}`)
    .join('；');
}

function renderSchedule() {
  scheduleItems.sort((a, b) => a.time.localeCompare(b.time));
  els.scheduleList.innerHTML = '';

  if (scheduleItems.length === 0) {
    els.scheduleList.innerHTML = '<li class="muted" style="padding:12px 6px;text-align:center;">尚未新增行程，可點選快速時間或按「🎙️ 語音記」！</li>';
  } else {
    for (const item of scheduleItems) {
      const li = document.createElement('li');
      li.className = `schedule-item ${item.done ? 'done' : ''}`;
      li.innerHTML = `
        <div class="schedule-item-left">
          <input type="checkbox" class="schedule-check" data-toggle-sched="${item.id}" aria-label="標記行程完成" ${item.done ? 'checked' : ''} />
          <span class="schedule-time">${escapeHtml(item.time)}</span>
          <span class="schedule-tag">${escapeHtml(item.tag || '個人')}</span>
          <span class="schedule-text" title="${escapeHtml(item.text)}">${escapeHtml(item.text)}</span>
        </div>
        <button class="sched-del-btn" data-del-sched="${item.id}" aria-label="刪除行程：${escapeHtml(item.text)}" title="刪除此行程">
          <svg class="svg-icon"><use href="#ico-trash"/></svg>
        </button>
      `;
      els.scheduleList.appendChild(li);
    }
  }

  const pending = scheduleItems.filter((s) => !s.done).length;
  els.scheduleCount.textContent = `共 ${scheduleItems.length} 項（尚餘 ${pending} 項未完成）`;
}

document.getElementById('sched-time-chips').addEventListener('click', (e) => {
  const chip = e.target.closest('.time-chip');
  if (!chip) return;
  document.getElementById('sched-time-input').value = chip.dataset.time;
  document.querySelectorAll('#sched-time-chips .time-chip').forEach((c) => c.classList.toggle('active', c === chip));
});

document.getElementById('btn-sched-voice-add').addEventListener('click', () => {
  openWindow('win-voice');
  showAIToast('🎙️ 請直接說：「幫我記一下晚上七點吃飯」或「新增下午三點開會」');
  voiceAI.toggleListening();
});

document.getElementById('btn-sched-undo').addEventListener('click', () => {
  if (!lastScheduleBackup) return;
  scheduleItems = lastScheduleBackup;
  lastScheduleBackup = null;
  saveScheduleItems(scheduleItems);
  renderSchedule();
  document.getElementById('sched-undo-bar').classList.add('hidden');
  showAIToast('↩️ 已復原剛剛刪除的行程！');
});

document.getElementById('schedule-add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const timeEl = document.getElementById('sched-time-input');
  const tagEl = document.getElementById('sched-tag-input');
  const textEl = document.getElementById('sched-text-input');
  const text = textEl.value.trim();
  if (!text) return;

  scheduleItems.push({
    id: `s-${Date.now()}`,
    time: timeEl.value || '09:00',
    tag: tagEl.value || '個人',
    text,
    done: false,
  });
  saveScheduleItems(scheduleItems);
  textEl.value = '';
  renderSchedule();
  showAIToast(`📅 已新增行程：${timeEl.value} ${text}`);
});

els.scheduleList.addEventListener('change', (e) => {
  const cb = e.target.closest('input[data-toggle-sched]');
  if (!cb) return;
  const item = scheduleItems.find((s) => s.id === cb.dataset.toggleSched);
  if (item) {
    item.done = cb.checked;
    saveScheduleItems(scheduleItems);
    renderSchedule();
  }
});

els.scheduleList.addEventListener('click', (e) => {
  const del = e.target.closest('button[data-del-sched]');
  if (!del) return;
  const target = scheduleItems.find((s) => s.id === del.dataset.delSched);
  const backup = JSON.parse(JSON.stringify(scheduleItems));
  scheduleItems = scheduleItems.filter((s) => s.id !== del.dataset.delSched);
  saveScheduleItems(scheduleItems);
  renderSchedule();
  if (target) showScheduleUndo(`已刪除「${target.time} ${target.text}」`, backup);
});

document.getElementById('btn-clear-done-sched').addEventListener('click', () => {
  const doneCount = scheduleItems.filter((s) => s.done).length;
  if (doneCount === 0) return;
  const backup = JSON.parse(JSON.stringify(scheduleItems));
  scheduleItems = scheduleItems.filter((s) => !s.done);
  saveScheduleItems(scheduleItems);
  renderSchedule();
  showScheduleUndo(`已清除 ${doneCount} 筆已完成行程`, backup);
});

renderSchedule();

// ===== 3. Vision, Face Recognition & AR Engine =====
const vision = new VisionAREngine({
  videoEl: els.webcamVideo,
  canvasEl: els.mirrorCanvas,
  onMetrics: ({ brightness, complexion, tracker }) => {
    const t = tracker ? ` ・ ${tracker}` : '';
    els.visionMetrics.textContent = `光照 ${brightness}% ・ ${complexion}${t}`;
  },
  onProfileRecognized: (profile, confidence, isManual, status = 'active') => {
    const dot = document.getElementById('face-status-dot');
    if (dot) dot.classList.remove('dot-warn', 'dot-err');

    if (status === 'no-camera') {
      els.recognizedUser.textContent = '模擬鏡面（未接鏡頭）';
      dot?.classList.add('dot-warn');
      renderFaceProfiles();
      return;
    }
    if (status === 'loading') {
      els.recognizedUser.textContent = '臉部辨識載入中...';
      dot?.classList.add('dot-warn');
      return;
    }
    if (status === 'error') {
      els.recognizedUser.textContent = '臉部辨識離線（點此管理）';
      dot?.classList.add('dot-err');
      return;
    }
    if (status === 'unregistered' || !profile) {
      els.recognizedUser.textContent = '尚未建檔（點擊註冊臉部）';
      dot?.classList.add('dot-warn');
      renderFaceProfiles();
      return;
    }

    const isStranger = profile.id === 'stranger';
    const pctText = confidence ? ` ${confidence}%` : '';
    const manualTag = isManual ? '・手動' : '';
    els.recognizedUser.textContent = isStranger
      ? '⚠️ 未知訪客 (未註冊)'
      : `已辨識：${profile.name} (${profile.role})${pctText}${manualTag}`;

    if (isStranger) dot?.classList.add('dot-err');
    document.getElementById('btn-resume-auto-face')?.classList.toggle('hidden', !vision.manualProfileLock);
    renderFaceProfiles();
  },
  onRecogStatus: ({ text }) => {
    const statusEl = document.getElementById('face-model-status');
    if (statusEl && text) statusEl.textContent = text;
    if (!document.getElementById('win-face').classList.contains('hidden')) {
      renderFaceProfiles();
    }
  },
  onCameraStatus: (ok) => {
    els.cameraFallbackBanner.classList.toggle('hidden', ok);
  },
});
vision.init();

// ===== 4. AI Style Studio =====
const studio = new AIStyleStudio({
  sourceCanvas: document.getElementById('studio-source-canvas'),
  resultCanvas: document.getElementById('studio-result-canvas'),
  resultImg: document.getElementById('studio-result-img'),
  loadingEl: document.getElementById('studio-loading'),
  commentaryEl: document.getElementById('studio-commentary'),
});

// ===== 5. Media Player =====
const mediaPlayer = new MirrorMediaPlayer({
  visualizerCanvas: document.getElementById('audio-visualizer'),
  videoEl: document.getElementById('media-video-player'),
  titleEl: document.getElementById('media-track-title'),
  subEl: document.getElementById('media-track-sub'),
  playBtn: document.getElementById('btn-media-play'),
  volumeEl: document.getElementById('media-volume'),
});

function syncMediaDockIndicator() {
  const mediaDock = document.querySelector('.dock-item[data-toggle-window="win-media"]');
  if (mediaDock) mediaDock.classList.toggle('playing-bg', mediaPlayer.isPlaying);
}

// Unlock Web Audio cleanly on the very first user click or keydown so voice-triggered music always plays audibly
document.addEventListener('pointerdown', () => mediaPlayer.unlockAudio(), { passive: true });
document.addEventListener('keydown', () => mediaPlayer.unlockAudio(), { passive: true });

// Active voice countdown timer handle
let activeTimerId = null;

function startVoiceCountdown(seconds, label) {
  if (activeTimerId) clearInterval(activeTimerId);
  let left = seconds;
  activeTimerId = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      clearInterval(activeTimerId);
      activeTimerId = null;
      const doneMsg = `⏰ 倒數計時（${label}）時間到囉！`;
      showAIToast(doneMsg);
      voiceAI.speak(`倒數計時 ${label}，時間到了！`);
    } else if (left <= 3) {
      showAIToast(`⏱️ 倒數計時剩餘 ${left} 秒...`);
    }
  }, 1000);
}

// ===== 6. Voice Recognition + TTS + Gemini AI Engine =====
const micBtn = document.getElementById('btn-voice-mic');
const micLabel = document.getElementById('mic-label');

function appendChatMessage(role, text) {
  const history = document.getElementById('ai-chat-history');
  if (!history || !text) return;
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.textContent = text;
  history.appendChild(div);
  while (history.children.length > 24) history.removeChild(history.firstChild);
  history.scrollTop = history.scrollHeight;
}

const voiceAI = new VoiceAIEngine({
  onListeningChange: (listening, err) => {
    micBtn.classList.toggle('listening', listening);
    micLabel.textContent = listening ? '聆聽中...' : '點擊說話';
    if (err && err !== 'no-speech' && err !== 'aborted') {
      showAIToast(`麥克風狀態：${err}（您也可以直接輸入文字指令）`);
    }
  },
  onTranscript: (text) => {
    document.getElementById('ai-chat-input').value = text;
    submitAICommand(text);
  },
  onReply: (reply, actions, warning) => {
    const full = warning ? `${reply}（${warning}）` : reply;
    showAIToast(full);
    appendChatMessage('ai', full);
    executeMirrorActions(actions);
  },
});
voiceAI.ttsRate = config.ttsRate;
voiceAI.ttsPitch = config.ttsPitch ?? 1.0;
voiceAI.ttsVoiceName = config.ttsVoiceName || '';

function populateTTSVoicesDropdown(voices = voiceAI.getAvailableVoices()) {
  const sel = document.getElementById('cfg-tts-voice');
  if (!sel) return;
  const current = config.ttsVoiceName || '';
  sel.innerHTML = '<option value="">⭐ 自動選擇最自然中文聲</option>';
  const zhVoices = voices.filter((v) => (v.lang || '').toLowerCase().includes('zh'));
  const displayList = zhVoices.length > 0 ? zhVoices : voices.slice(0, 20);
  for (const v of displayList) {
    const opt = document.createElement('option');
    opt.value = v.name;
    opt.textContent = `${v.name} (${v.lang})`;
    if (v.name === current) opt.selected = true;
    sel.appendChild(opt);
  }
}

voiceAI.onVoicesReady = (voices) => populateTTSVoicesDropdown(voices);
populateTTSVoicesDropdown();

async function submitAICommand(prompt) {
  const clean = (prompt || '').trim();
  if (!clean) return;
  appendChatMessage('user', clean);
  showAIToast(`✨ 思考中：「${clean}」...`);
  await voiceAI.askAI({
    prompt: clean,
    provider: config.aiProvider,
    apiKey: config.aiKey,
    model: config.geminiModel,
    context: {
      userName: vision.activeProfile?.name || '主人',
      weather: weatherSummary,
      scheduleSummary: getScheduleSummaryForAI(),
      hubMode: config.hubMode,
    },
  });
}

async function executeMirrorActions(actions = []) {
  for (const act of actions) {
    if (act.type === 'iot_scene') {
      await updateIoT({ scene: act.scene });
    } else if (act.type === 'iot_toggle') {
      await updateIoT({ deviceId: act.deviceId, on: act.on });
    } else if (act.type === 'iot_climate') {
      await updateIoT({ deviceId: act.deviceId, on: act.on, temp: act.temp });
    } else if (act.type === 'ar_mode') {
      setARModeUI(act.mode);
    } else if (act.type === 'filter_mode') {
      setFilterModeUI(act.mode);
    } else if (act.type === 'media') {
      mediaPlayer.unlockAudio();
      if (act.command === 'play') mediaPlayer.playByMood(act.mood);
      if (act.command === 'pause') mediaPlayer.pause();
      if (act.command === 'next') mediaPlayer.next();
      if (act.command === 'prev') mediaPlayer.prev();
      if (act.showWindow) openWindow('win-media', { avoidVoice: true });
      syncMediaDockIndicator();
    } else if (act.type === 'media_volume') {
      const pct = mediaPlayer.adjustVolume(act.delta || 0);
      showAIToast(`🔊 音樂音量已調整至 ${pct}%`);
    } else if (act.type === 'add_schedule') {
      scheduleItems.push({
        id: `s-${Date.now()}`,
        time: act.time || '09:00',
        tag: act.tag || '個人',
        text: act.text,
        done: false,
      });
      saveScheduleItems(scheduleItems);
      renderSchedule();
      openWindow('win-schedule');
    } else if (act.type === 'weather_city' && act.city) {
      openWindow('win-weather');
      await searchCityAndSelect(act.city);
    } else if (act.type === 'start_timer') {
      startVoiceCountdown(act.seconds || 10, act.label || `${act.seconds || 10}秒`);
    } else if (act.type === 'open_news') {
      currentNewsCategory = act.category || 'domestic';
      updateNewsTabUI();
      openWindow('win-news');
    } else if (act.type === 'open_window' && act.windowId) {
      openWindow(act.windowId);
      if (act.maximize) {
        const winEl = document.getElementById(act.windowId);
        if (winEl && !winEl.classList.contains('maximized')) {
          toggleMaximizeWindow(act.windowId);
        }
      }
    } else if (act.type === 'take_snapshot') {
      takeMirrorSnapshot();
    } else if (act.type === 'show_desktop') {
      minimizeAllWindows();
    } else if (act.type === 'fullscreen') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  }
}

// ===== 7. IoT State Sync (Backend REST/SSE + Automatic Static HTTPS Client Mode) =====
let backendAvailable = false;

function applyIoTUpdateLocally(payload) {
  if (!iotState || !iotState.livingLight) iotState = loadLocalIoTState();
  if (payload.scene) {
    if (payload.scene === 'away') {
      iotState.livingLight.on = false;
      iotState.ac.on = false;
      iotState.fan.on = false;
      iotState.curtain.on = false;
      iotState.lock.on = true;
    } else if (payload.scene === 'home') {
      iotState.livingLight.on = true;
      iotState.ac.on = true;
      iotState.ac.temp = 24;
      iotState.purifier.on = true;
      iotState.curtain.on = true;
    } else if (payload.scene === 'sleep') {
      iotState.livingLight.on = false;
      iotState.curtain.on = false;
      iotState.ac.on = true;
      iotState.ac.temp = 26;
      iotState.lock.on = true;
    } else if (payload.scene === 'focus') {
      iotState.livingLight.on = true;
      iotState.ac.on = true;
      iotState.ac.temp = 23;
      iotState.purifier.on = true;
      iotState.fan.on = true;
    }
  } else if (payload.deviceId && iotState[payload.deviceId]) {
    const dev = iotState[payload.deviceId];
    if (typeof payload.on === 'boolean') dev.on = payload.on;
    if (typeof payload.temp === 'number') dev.temp = Math.max(16, Math.min(30, payload.temp));
  }
  saveLocalIoTState(iotState);
  renderIoT();
}

async function loadServerState() {
  iotState = loadLocalIoTState();
  renderIoT();
  try {
    const resp = await fetch('/api/state');
    if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
      const data = await resp.json();
      backendAvailable = true;
      iotState = data.iot || iotState;
      hasServerGeminiKey = Boolean(data.hasServerGeminiKey);
      renderIoT();
      applyConfigToUI();
      connectSSE();
    }
  } catch (_) {
    // Pure static HTTPS hosting mode (Netlify / Vercel / GitHub Pages)
    backendAvailable = false;
  }
}

function connectSSE() {
  if (!backendAvailable) return;
  try {
    const es = new EventSource('/api/events');
    es.addEventListener('iot_updated', (ev) => {
      iotState = JSON.parse(ev.data);
      renderIoT();
    });
  } catch (_) {}
}

async function updateIoT(payload) {
  if (backendAvailable) {
    try {
      const resp = await fetch('/api/iot/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, iotWebhookUrl: config.iotWebhookUrl }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.ok) {
          iotState = data.iot;
          saveLocalIoTState(iotState);
          renderIoT();
          return;
        }
      }
    } catch (_) {}
  }
  applyIoTUpdateLocally(payload);
}

function renderIoTScenes() {
  const meta = MODE_IOT_META[config.hubMode] || MODE_IOT_META['e-family'];
  const container = document.getElementById('iot-scenes');
  if (!container) return;
  container.innerHTML = '<span class="muted">一鍵情境：</span>';
  for (const sc of meta.scenes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'scene-btn';
    btn.dataset.scene = sc.id;
    btn.textContent = sc.label;
    btn.addEventListener('click', () => {
      updateIoT({ scene: sc.id });
      showAIToast(`已一鍵啟動「${sc.label}模式」。`);
    });
    container.appendChild(btn);
  }
}

function renderIoT() {
  els.iotGrid.innerHTML = '';
  const meta = MODE_IOT_META[config.hubMode] || MODE_IOT_META['e-family'];
  let totalWatts = 0;

  for (const dev of Object.values(iotState)) {
    if (dev.on) totalWatts += dev.watts || 0;
    const display = meta.devices[dev.id] || { name: dev.name, icon: dev.icon };
    const card = document.createElement('div');
    card.className = `iot-card ${dev.on ? 'on' : ''}`;
    const statusText = dev.type === 'lock'
      ? (dev.on ? '已上鎖' : '已解鎖')
      : dev.type === 'climate'
        ? (dev.on ? `${dev.temp}°C` : '已關閉')
        : (dev.on ? '開啟中' : '已關閉');

    card.innerHTML = `
      <div class="iot-card-top">
        <span aria-hidden="true">${display.icon}</span>
        <button type="button" class="iot-switch ${dev.on ? 'on' : ''}" data-toggle-iot="${dev.id}" role="switch" aria-checked="${dev.on}" aria-label="切換${display.name}開關"></button>
      </div>
      <div class="iot-name">${escapeHtml(display.name)}</div>
      <div class="iot-sub">
        <span>${statusText}</span>
        ${dev.type === 'climate'
          ? `<span class="temp-mini"><button type="button" data-delta="-1" aria-label="調低溫度">-</button><button type="button" data-delta="1" aria-label="調高溫度">+</button></span>`
          : `<span>${dev.on ? `${dev.watts}W` : '0W'}</span>`}
      </div>
    `;

    // Dedicated switch prevents accidental power-off when tapping AC -/+ buttons
    card.querySelector('[data-toggle-iot]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      updateIoT({ deviceId: dev.id, on: !dev.on });
    });

    card.querySelectorAll('button[data-delta]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const delta = parseInt(btn.dataset.delta, 10);
        updateIoT({ deviceId: dev.id, on: true, temp: (dev.temp || 24) + delta });
      });
    });

    els.iotGrid.appendChild(card);
  }
  els.iotWatts.textContent = `${totalWatts}W`;
}

// ===== 8. Config, Gemini Status & Hub Mode =====
function applyConfigToUI() {
  const isCompany = config.hubMode === 'e-company';
  const meta = MODE_IOT_META[config.hubMode] || MODE_IOT_META['e-family'];
  document.body.classList.toggle('mode-ecompany', isCompany);
  document.body.classList.toggle('mode-efamily', !isCompany);
  els.hubModePill.textContent = isCompany ? 'e-Company' : 'e-Family';
  els.iotTitle.textContent = meta.title;

  const hubBtn = document.getElementById('btn-toggle-hub');
  if (hubBtn) {
    hubBtn.textContent = isCompany ? '🏢' : '🏠';
    hubBtn.title = isCompany ? '目前：智慧企業模式（點擊切換家庭模式）' : '目前：智慧家庭模式（點擊切換企業模式）';
    hubBtn.setAttribute('aria-label', hubBtn.title);
  }

  renderIoTScenes();
  if (iotState && Object.keys(iotState).length > 0) renderIoT();

  const hasKey = Boolean((config.aiKey && config.aiKey.trim()) || (config.aiProvider === 'gemini' && hasServerGeminiKey));
  const providerLabels = {
    local: '智慧魔鏡 AI',
    gemini: hasKey ? `✨ ${config.geminiModel}` : '智慧魔鏡 AI',
    openai: hasKey ? 'ChatGPT' : '智慧魔鏡 AI',
    claude: hasKey ? 'Claude' : '智慧魔鏡 AI',
    grok: hasKey ? 'Grok' : '智慧魔鏡 AI',
  };
  els.aiProviderBadge.textContent = providerLabels[config.aiProvider] || '智慧魔鏡 AI';

  const voiceStatusBtn = document.getElementById('btn-voice-gemini-status');
  if (voiceStatusBtn) {
    voiceStatusBtn.textContent = config.aiProvider === 'local'
      ? '✨ 內建 AI'
      : hasKey
        ? '✅ 雲端 AI'
        : '⚙️ AI 設定';
  }
  const keyInput = document.getElementById('cfg-ai-key');
  if (keyInput && hasServerGeminiKey && !config.aiKey) {
    keyInput.placeholder = '✅ 後端 .env 已設定您的 Gemini Key（留空直接使用，或輸入新 Key 覆蓋）';
  }

  els.mirrorCanvas.style.opacity = String(config.mirrorOpacity);
  voiceAI.ttsRate = config.ttsRate;
  voiceAI.ttsPitch = config.ttsPitch ?? 1.0;
  voiceAI.ttsVoiceName = config.ttsVoiceName || '';

  document.getElementById('cfg-ai-provider').value = config.aiProvider;
  document.getElementById('cfg-gemini-model').value = config.geminiModel || 'gemini-2.5-flash';
  document.getElementById('cfg-ai-key').value = config.aiKey;
  document.getElementById('cfg-sd-url').value = config.sdUrl;
  document.getElementById('cfg-iot-webhook').value = config.iotWebhookUrl;
  document.getElementById('cfg-mirror-opacity').value = config.mirrorOpacity;
  document.getElementById('cfg-tts-rate').value = config.ttsRate;
  document.getElementById('cfg-tts-pitch').value = config.ttsPitch ?? 1.0;
  const rateLbl = document.getElementById('tts-rate-val');
  const pitchLbl = document.getElementById('tts-pitch-val');
  if (rateLbl) rateLbl.textContent = `${Number(config.ttsRate).toFixed(2)}x`;
  if (pitchLbl) pitchLbl.textContent = Number(config.ttsPitch ?? 1.0).toFixed(2);
  populateTTSVoicesDropdown();
}

// Test Gemini Connection button in Settings
document.getElementById('btn-test-gemini').addEventListener('click', async () => {
  const btn = document.getElementById('btn-test-gemini');
  const fb = document.getElementById('gemini-test-feedback');
  const key = document.getElementById('cfg-ai-key').value.trim();
  const model = document.getElementById('cfg-gemini-model').value;

  if (!key && !hasServerGeminiKey) {
    fb.textContent = '⚠️ 請先貼上您的 Gemini API Key 再測試連線。';
    fb.classList.add('error');
    fb.classList.remove('hidden');
    return;
  }

  btn.disabled = true;
  btn.textContent = '⏳ 測試中...';
  fb.classList.remove('error', 'hidden');
  fb.textContent = `⏳ 正在連線至 Google Gemini (${model})...`;

  try {
    const resp = await fetch('/api/ai/test-gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: key, model }),
    });
    const data = await resp.json();
    if (data.ok) {
      const actualModel = data.model || model;
      fb.classList.remove('error');
      fb.textContent = `✅ Gemini (${actualModel}) 連線成功！回覆：「${data.reply}」`;
      // Auto-save working Gemini key & discovered model right away
      config.aiProvider = 'gemini';
      config.geminiModel = actualModel;
      config.aiKey = key;
      saveConfig(config);
      applyConfigToUI();
    } else {
      fb.classList.add('error');
      fb.textContent = `❌ 連線失敗：${data.error}`;
    }
  } catch (err) {
    fb.classList.add('error');
    fb.textContent = `❌ 測試請求錯誤：${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '🧪 測試連線';
  }
});

// ===== 9. AR & Image Processing Controls =====
function setARModeUI(mode) {
  vision.setARMode(mode);
  document.querySelectorAll('#ar-controls .chip-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.ar === mode);
  });
}

function setFilterModeUI(mode) {
  vision.setFilterMode(mode);
  document.querySelectorAll('#filter-controls .chip-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === mode);
  });
}

document.getElementById('ar-controls').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip-btn');
  if (!btn) return;
  setARModeUI(btn.dataset.ar);
});

document.getElementById('filter-controls').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip-btn');
  if (!btn) return;
  setFilterModeUI(btn.dataset.filter);
});

// ===== 10. Snapshot =====
function takeMirrorSnapshot() {
  lastSnapshotDataUrl = vision.captureSnapshotDataUrl();
  els.snapshotThumb.src = lastSnapshotDataUrl;
  els.btnSnapDownload.href = lastSnapshotDataUrl;
  els.snapshotToast.classList.remove('hidden');
}

document.getElementById('btn-snapshot').addEventListener('click', takeMirrorSnapshot);
document.getElementById('btn-close-toast').addEventListener('click', () => {
  els.snapshotToast.classList.add('hidden');
});
document.getElementById('btn-snap-to-studio').addEventListener('click', () => {
  els.snapshotToast.classList.add('hidden');
  openWindow('win-studio');
});

// ===== 11. Face Profiles Window =====
function showEnrollFeedback(msg, isError = false) {
  const el = document.getElementById('enroll-feedback');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('error', isError);
  el.classList.remove('hidden');
}

let pendingDeleteProfileId = null;
let pendingDeleteResetTimer = null;

function renderFaceProfiles() {
  const list = document.getElementById('face-profiles-list');
  if (!list) return;
  list.innerHTML = '';

  document.getElementById('btn-resume-auto-face')?.classList.toggle('hidden', !vision.manualProfileLock);

  for (const p of vision.profiles) {
    const isActive = vision.activeProfile?.id === p.id && (vision.manualProfileLock || vision.hasEnrolledDescriptors());
    const sampleCount = Array.isArray(p.descriptors) ? p.descriptors.length : 0;
    const liveScore = vision.lastMatchScores?.[p.id];
    const scoreText = liveScore
      ? `即時相似度：${liveScore.pct}%（距離 ${liveScore.dist}）`
      : sampleCount > 0
        ? `已建 ${sampleCount} 組 128維特徵`
        : '尚未建檔（請拍照或上傳照片）';

    const isConfirming = pendingDeleteProfileId === p.id;
    const canDelete = !(isActive && p.role === '管理員' && vision.profiles.length === 1);

    const card = document.createElement('div');
    card.className = `profile-card ${isActive ? 'active' : ''}`;
    const avatarHtml = p.thumbnail
      ? `<img class="profile-avatar" src="${p.thumbnail}" alt="${escapeHtml(p.name)}" />`
      : `<div class="profile-avatar">${p.avatarEmoji || '👤'}</div>`;
    card.innerHTML = `
      <div class="profile-card-top">
        ${avatarHtml}
        <div style="min-width:0">
          <div style="font-size:0.84rem;font-weight:700">${escapeHtml(p.name)}</div>
          <div style="font-size:0.7rem;color:#93a8c3">${escapeHtml(p.role)}</div>
          <div class="match-score-bar">${escapeHtml(scoreText)}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px">
        <button class="mini-btn" data-select="${p.id}" style="flex:1">${isActive ? '✓ 使用中' : '手動切換'}</button>
        ${canDelete
          ? `<button class="mini-btn ${isConfirming ? 'confirm-danger' : ''}" data-delete="${p.id}" aria-label="刪除成員 ${escapeHtml(p.name)}">${isConfirming ? '確認刪除？' : '刪除'}</button>`
          : `<button class="mini-btn" disabled title="預設唯一管理員無法刪除">保護中</button>`}
      </div>
    `;
    list.appendChild(card);
  }
}

document.getElementById('face-profiles-list').addEventListener('click', (e) => {
  const sel = e.target.closest('button[data-select]');
  if (sel) {
    pendingDeleteProfileId = null;
    vision.selectProfileById(sel.dataset.select);
    showAIToast(`已手動切換為「${vision.activeProfile.name}」（如需恢復即時 AI 比對，請按「恢復自動辨識」）。`);
    voiceAI.speak(`歡迎回來，${vision.activeProfile.name}`);
    renderFaceProfiles();
    return;
  }
  const del = e.target.closest('button[data-delete]');
  if (del) {
    const id = del.dataset.delete;
    // Two-step confirmation prevents accidental one-tap deletion (especially active admin)
    if (pendingDeleteProfileId !== id) {
      pendingDeleteProfileId = id;
      renderFaceProfiles();
      if (pendingDeleteResetTimer) clearTimeout(pendingDeleteResetTimer);
      pendingDeleteResetTimer = setTimeout(() => {
        pendingDeleteProfileId = null;
        renderFaceProfiles();
      }, 3500);
      return;
    }
    pendingDeleteProfileId = null;
    vision.deleteProfileById(id);
    renderFaceProfiles();
    showEnrollFeedback('已安全刪除該成員檔案。');
  }
});

document.getElementById('btn-resume-auto-face').addEventListener('click', () => {
  vision.resumeAutoRecognition();
  showEnrollFeedback('🔄 已恢復 128維神經網路即時自動辨識！');
  renderFaceProfiles();
});

document.getElementById('btn-enroll-face').addEventListener('click', async () => {
  const btn = document.getElementById('btn-enroll-face');
  const nameInput = document.getElementById('enroll-name');
  const roleSelect = document.getElementById('enroll-role');
  btn.disabled = true;
  btn.textContent = '⏳ 擷取特徵中...';
  try {
    const { profile, updated, sampleCount } = await vision.enrollFromCamera(nameInput.value, roleSelect.value);
    nameInput.value = '';
    renderFaceProfiles();
    const msg = updated
      ? `✅ 已為「${profile.name}」新增第 ${sampleCount} 組 128維臉部樣本！`
      : `✅ 已建立「${profile.name}」的 128維神經網路臉部特徵！`;
    showEnrollFeedback(msg, false);
    showAIToast(msg);
    voiceAI.speak(`已成功註冊 ${profile.name} 的臉部資料。`);
  } catch (err) {
    showEnrollFeedback(`⚠️ ${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '📸 擷取目前鏡頭臉部註冊';
  }
});

document.getElementById('enroll-photo-input').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const nameInput = document.getElementById('enroll-name');
  const roleSelect = document.getElementById('enroll-role');
  showEnrollFeedback('⏳ 正在分析照片並提取 128維人臉特徵向量...', false);
  try {
    const { profile, updated, sampleCount } = await vision.enrollFromImageFile(file, nameInput.value, roleSelect.value);
    nameInput.value = '';
    renderFaceProfiles();
    const msg = updated
      ? `✅ 已從照片為「${profile.name}」新增第 ${sampleCount} 組臉部特徵！`
      : `✅ 已從照片成功註冊「${profile.name}」的 128維臉部特徵！`;
    showEnrollFeedback(msg, false);
    showAIToast(msg);
    voiceAI.speak(`已透過照片成功註冊 ${profile.name} 的臉部資料。`);
  } catch (err) {
    showEnrollFeedback(`⚠️ ${err.message}`, true);
  }
});

// ===== 12. AI Studio Window =====
let selectedStudioStyle = 'cyberpunk';

document.getElementById('btn-studio-capture').addEventListener('click', () => {
  studio.captureFromMirror(els.mirrorCanvas);
});

document.getElementById('studio-presets').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip-btn');
  if (!btn) return;
  selectedStudioStyle = btn.dataset.style;
  document.getElementById('studio-prompt').value = btn.dataset.prompt;
  document.querySelectorAll('#studio-presets .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
});

document.getElementById('btn-studio-generate').addEventListener('click', async () => {
  const engine = document.getElementById('studio-engine').value;
  const prompt = document.getElementById('studio-prompt').value;
  const dlBtn = document.getElementById('btn-studio-download');
  const result = await studio.generate({
    engine,
    style: selectedStudioStyle,
    prompt,
    sdUrl: config.sdUrl,
    apiKey: config.aiKey,
  });
  if (result && dlBtn) {
    dlBtn.disabled = false;
    dlBtn.textContent = '💾 下載成品圖';
  }
});

document.getElementById('btn-studio-download').addEventListener('click', () => {
  if (!studio.lastResultDataUrl) return;
  const a = document.createElement('a');
  a.href = studio.lastResultDataUrl;
  a.download = `aura-mirror-${selectedStudioStyle}.png`;
  a.click();
});

// ===== 13. System Dock Controls, Voice, Media & Settings =====
document.getElementById('btn-toggle-hub').addEventListener('click', () => {
  config.hubMode = config.hubMode === 'e-family' ? 'e-company' : 'e-family';
  saveConfig(config);
  applyConfigToUI();
  showAIToast(config.hubMode === 'e-company'
    ? '已切換至「e-Company 智慧企業模式」'
    : '已切換至「e-Family 智慧家庭模式」');
});

document.getElementById('btn-camera-toggle').addEventListener('click', (e) => {
  const isPureBlack = document.body.classList.toggle('pure-mirror-mode');
  e.currentTarget.classList.toggle('active', !isPureBlack);
  e.currentTarget.textContent = isPureBlack ? '🪞' : '📷';
});

document.getElementById('btn-toggle-facebox').addEventListener('click', (e) => {
  vision.showFaceBox = !vision.showFaceBox;
  e.currentTarget.classList.toggle('active', vision.showFaceBox);
});

document.getElementById('btn-retry-camera').addEventListener('click', () => vision.startCamera());

document.getElementById('btn-fullscreen').addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

micBtn.addEventListener('click', () => voiceAI.toggleListening());

document.getElementById('ai-chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('ai-chat-input');
  const val = input.value.trim();
  if (!val) return;
  input.value = '';
  submitAICommand(val);
});

document.querySelectorAll('#win-voice .prompt-pill').forEach((btn) => {
  btn.addEventListener('click', () => submitAICommand(btn.dataset.prompt));
});

document.getElementById('btn-tts-toggle').addEventListener('click', (e) => {
  voiceAI.ttsEnabled = !voiceAI.ttsEnabled;
  e.currentTarget.classList.toggle('active', voiceAI.ttsEnabled);
  e.currentTarget.setAttribute('aria-pressed', String(voiceAI.ttsEnabled));
  e.currentTarget.innerHTML = voiceAI.ttsEnabled
    ? '<svg class="svg-icon"><use href="#ico-vol-on"/></svg>'
    : '<svg class="svg-icon"><use href="#ico-vol-off"/></svg>';
});

document.getElementById('btn-media-play').addEventListener('click', () => {
  mediaPlayer.togglePlay();
  syncMediaDockIndicator();
});
document.getElementById('btn-media-next').addEventListener('click', () => {
  mediaPlayer.next();
  syncMediaDockIndicator();
});
document.getElementById('btn-media-prev').addEventListener('click', () => {
  mediaPlayer.prev();
  syncMediaDockIndicator();
});
document.getElementById('media-volume').addEventListener('input', (e) => mediaPlayer.setVolume(e.target.value));
document.getElementById('media-file-input').addEventListener('change', (e) => {
  if (e.target.files?.length) {
    mediaPlayer.addLocalFiles(e.target.files);
    syncMediaDockIndicator();
  }
});

document.getElementById('cfg-tts-rate').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  voiceAI.ttsRate = v;
  const lbl = document.getElementById('tts-rate-val');
  if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
});

document.getElementById('cfg-tts-pitch').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  voiceAI.ttsPitch = v;
  const lbl = document.getElementById('tts-pitch-val');
  if (lbl) lbl.textContent = v.toFixed(2);
});

document.getElementById('cfg-tts-voice').addEventListener('change', (e) => {
  voiceAI.ttsVoiceName = e.target.value;
});

document.getElementById('tts-presets').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tts-preset]');
  if (!btn) return;
  const preset = btn.dataset.ttsPreset;
  const voices = voiceAI.getAvailableVoices().filter((v) => (v.lang || '').toLowerCase().includes('zh'));
  const findVoice = (regex) => voices.find((v) => regex.test(v.name))?.name || '';

  let rate = 1.05;
  let pitch = 1.0;
  let voiceName = document.getElementById('cfg-tts-voice').value;

  if (preset === 'gentle') {
    rate = 0.98;
    pitch = 1.08;
    voiceName = findVoice(/HsiaoChen|Yating|Hanhan|女|Google 國語/i) || voiceName;
  } else if (preset === 'male') {
    rate = 0.96;
    pitch = 0.78;
    voiceName = findVoice(/YunJhe|Zhiwei|Yunjian|Yunxi|男/i) || voiceName;
  } else if (preset === 'lively') {
    rate = 1.15;
    pitch = 1.25;
    voiceName = findVoice(/HsiaoYu|HsiaoChen|Yating/i) || voiceName;
  } else if (preset === 'robot') {
    rate = 1.08;
    pitch = 0.65;
  }

  document.getElementById('cfg-tts-rate').value = rate;
  document.getElementById('cfg-tts-pitch').value = pitch;
  document.getElementById('cfg-tts-voice').value = voiceName;
  document.getElementById('tts-rate-val').textContent = `${rate.toFixed(2)}x`;
  document.getElementById('tts-pitch-val').textContent = pitch.toFixed(2);

  voiceAI.ttsRate = rate;
  voiceAI.ttsPitch = pitch;
  voiceAI.ttsVoiceName = voiceName;
  voiceAI.ttsEnabled = true;
  voiceAI.speak('魔鏡啊魔鏡，這個聲音您喜歡嗎？');
});

document.getElementById('btn-test-tts').addEventListener('click', () => {
  voiceAI.ttsVoiceName = document.getElementById('cfg-tts-voice').value;
  voiceAI.ttsRate = parseFloat(document.getElementById('cfg-tts-rate').value);
  voiceAI.ttsPitch = parseFloat(document.getElementById('cfg-tts-pitch').value);
  voiceAI.ttsEnabled = true;
  voiceAI.speak('哈囉！我是你的智慧魔鏡，現在這是我的新聲音喔！');
});

document.getElementById('btn-save-settings').addEventListener('click', () => {
  config.aiProvider = document.getElementById('cfg-ai-provider').value;
  config.geminiModel = document.getElementById('cfg-gemini-model').value;
  config.aiKey = document.getElementById('cfg-ai-key').value.trim();
  config.sdUrl = document.getElementById('cfg-sd-url').value.trim() || 'http://127.0.0.1:7860';
  config.iotWebhookUrl = document.getElementById('cfg-iot-webhook').value.trim();
  config.mirrorOpacity = parseFloat(document.getElementById('cfg-mirror-opacity').value);
  config.ttsRate = parseFloat(document.getElementById('cfg-tts-rate').value);
  config.ttsPitch = parseFloat(document.getElementById('cfg-tts-pitch').value);
  config.ttsVoiceName = document.getElementById('cfg-tts-voice').value;
  saveConfig(config);
  applyConfigToUI();
  closeWindow('win-settings');
  showAIToast('✅ 魔鏡語音與系統設定已儲存！');
});

// Initialize clean desktop wallpaper
applyConfigToUI();
renderFaceProfiles();
loadServerState();
syncDockStates();

// ===== 14. Domestic & International Live News Module =====
const CLIENT_NEWS_FEEDS = {
  domestic: 'https://news.google.com/rss?hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
  world: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
  tech: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
};

const FALLBACK_NEWS_PORTALS = {
  domestic: [
    { title: '前往 中央社 CNA 查看台灣最新即時國內新聞', source: '中央社 CNA', link: 'https://www.cna.com.tw/list/aall.aspx', pubDate: '即時更新' },
    { title: '前往 公視新聞網 PTS 查看今日焦點與深度報導', source: '公視新聞', link: 'https://news.pts.org.tw/dailynews', pubDate: '即時更新' },
    { title: '前往 聯合新聞網 UDN 查看台灣即時要聞', source: '聯合新聞網', link: 'https://udn.com/news/breaknews/1', pubDate: '即時更新' },
    { title: '前往 自由時報電子報 查看最新國內頭條', source: '自由時報', link: 'https://news.ltn.com.tw/list/breakingnews', pubDate: '即時更新' },
    { title: '前往 ETtoday 新聞雲 查看焦點快訊', source: 'ETtoday', link: 'https://www.ettoday.net/news/news-list.htm', pubDate: '即時更新' },
  ],
  world: [
    { title: '前往 BBC News 中文 查看全球最新國際頭條', source: 'BBC 中文', link: 'https://www.bbc.com/zhongwen/trad/world', pubDate: '即時更新' },
    { title: '前往 中央社 CNA 國際專區 查看世界大事', source: '中央社國際', link: 'https://www.cna.com.tw/list/aopl.aspx', pubDate: '即時更新' },
    { title: '前往 CNN World 查看全球即時英文頭條', source: 'CNN World', link: 'https://edition.cnn.com/world', pubDate: '即時更新' },
    { title: '前往 Reuters World 查看國際財經與政治快訊', source: 'Reuters', link: 'https://www.reuters.com/world/', pubDate: '即時更新' },
    { title: '前往 NHK World 查看亞洲與日本國際新聞', source: 'NHK World', link: 'https://www3.nhk.or.jp/nhkworld/zt/news/', pubDate: '即時更新' },
  ],
  tech: [
    { title: '前往 科技新報 TechNews 查看 AI 與科技產業動態', source: '科技新報', link: 'https://technews.tw/', pubDate: '即時更新' },
    { title: '前往 iThome 查看軟體開發與資安最新快訊', source: 'iThome', link: 'https://www.ithome.com.tw/news', pubDate: '即時更新' },
    { title: '前往 TechCrunch 查看全球新創與 AI 科技新聞', source: 'TechCrunch', link: 'https://techcrunch.com/', pubDate: '即時更新' },
    { title: '前往 The Verge 查看最新消費科技與硬體評測', source: 'The Verge', link: 'https://www.theverge.com/', pubDate: '即時更新' },
  ],
};

let currentNewsCategory = 'domestic';
const newsCache = {};

function updateNewsTabUI() {
  document.querySelectorAll('#news-tabs .news-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.newsCat === currentNewsCategory);
  });
}

function formatNewsTime(pubDateStr) {
  if (!pubDateStr || pubDateStr === '即時更新') return '即時更新';
  const dt = new Date(pubDateStr);
  if (Number.isNaN(dt.getTime())) return pubDateStr;
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (diffMin >= 0 && diffMin < 60) return `${Math.max(1, diffMin)} 分鐘前`;
  if (diffMin >= 60 && diffMin < 1440) return `${Math.floor(diffMin / 60)} 小時前`;
  return dt.toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

let selectedNewsItem = null;

function openInMirrorNewsReader(item, cardEl) {
  selectedNewsItem = item;
  document.querySelectorAll('#news-list .news-card').forEach((c) => c.classList.toggle('selected', c === cardEl));
  const card = document.getElementById('news-reader-card');
  if (!card) return;
  document.getElementById('nr-source').textContent = item.source || '即時新聞';
  document.getElementById('nr-time').textContent = formatNewsTime(item.pubDate);
  document.getElementById('nr-title').textContent = item.title;
  const cleanSummary = (item.summary && item.summary !== item.title)
    ? item.summary.slice(0, 180)
    : `來自 ${item.source || '即時新聞'} 的焦點報導。您可以直接點擊下方「語音朗讀」用聽的，或點擊「前往原網站」瀏覽完整報導。`;
  document.getElementById('nr-summary').textContent = cleanSummary;
  document.getElementById('btn-news-open-ext').href = item.link;
  card.classList.remove('hidden');
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

document.getElementById('btn-close-news-reader').addEventListener('click', () => {
  document.getElementById('news-reader-card').classList.add('hidden');
  document.querySelectorAll('#news-list .news-card').forEach((c) => c.classList.remove('selected'));
});

document.getElementById('btn-news-speak').addEventListener('click', () => {
  if (!selectedNewsItem) return;
  const text = `${selectedNewsItem.source || '即時新聞'}報導：${selectedNewsItem.title}`;
  voiceAI.speak(text);
  showAIToast(`🔊 正在為您朗讀新聞：${selectedNewsItem.title}`);
});

function renderNewsItems(items, statusNote) {
  const listEl = document.getElementById('news-list');
  const hintEl = document.getElementById('news-status-hint');
  if (!listEl) return;
  if (hintEl && statusNote) hintEl.textContent = statusNote;
  document.getElementById('news-reader-card')?.classList.add('hidden');

  listEl.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'news-card';
    btn.innerHTML = `
      <div class="news-card-title">${escapeHtml(item.title)}</div>
      <div class="news-card-meta">
        <span class="news-source-tag">${escapeHtml(item.source || '即時新聞')}</span>
        <span>${escapeHtml(formatNewsTime(item.pubDate))}</span>
        <span class="news-jump-hint">展開摘要 / 朗讀</span>
      </div>
    `;
    btn.addEventListener('click', () => openInMirrorNewsReader(item, btn));
    listEl.appendChild(btn);
  }
}

function parseBrowserXmlRss(xmlText, limit = 12) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const nodes = Array.from(doc.querySelectorAll('item')).slice(0, limit);
  const items = [];
  for (const node of nodes) {
    let title = (node.querySelector('title')?.textContent || '').trim();
    const link = (node.querySelector('link')?.textContent || '').trim();
    const pubDate = (node.querySelector('pubDate')?.textContent || '').trim();
    let source = (node.querySelector('source')?.textContent || '').trim();
    const rawDesc = (node.querySelector('description')?.textContent || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!source && title.includes(' - ')) {
      const idx = title.lastIndexOf(' - ');
      source = title.slice(idx + 3).trim();
      title = title.slice(0, idx).trim();
    } else if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`.length)).trim();
    }
    if (title && link) items.push({ title, link, source: source || '即時新聞', pubDate, summary: rawDesc });
  }
  return items;
}

async function fetchLiveNewsForCategory(category) {
  // 1. Try local Node backend (/api/news) first
  try {
    const resp = await fetch(`/api/news?category=${encodeURIComponent(category)}`);
    if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
      const data = await resp.json();
      if (data.ok && Array.isArray(data.items) && data.items.length > 0) {
        return data.items;
      }
    }
  } catch (_) {}

  const feedUrl = CLIENT_NEWS_FEEDS[category] || CLIENT_NEWS_FEEDS.domestic;

  // 2. Static HTTPS mode (Vercel / GitHub Pages): use CORS-enabled RSS2JSON
  try {
    const resp = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`);
    if (resp.ok) {
      const data = await resp.json();
      if (data.status === 'ok' && Array.isArray(data.items) && data.items.length > 0) {
        return data.items.slice(0, 12).map((it) => {
          let title = (it.title || '').trim();
          let source = (it.author || '').trim();
          if (!source && title.includes(' - ')) {
            const idx = title.lastIndexOf(' - ');
            source = title.slice(idx + 3).trim();
            title = title.slice(0, idx).trim();
          }
          return { title, link: it.link, source: source || '即時新聞', pubDate: it.pubDate };
        });
      }
    }
  } catch (_) {}

  // 3. Secondary CORS proxy fallback (AllOrigins)
  try {
    const resp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(feedUrl)}`);
    if (resp.ok) {
      const xml = await resp.text();
      const parsed = parseBrowserXmlRss(xml, 12);
      if (parsed.length > 0) return parsed;
    }
  } catch (_) {}

  return null;
}

async function loadNewsCategory(category = 'domestic', forceRefresh = false) {
  currentNewsCategory = category;
  updateNewsTabUI();

  const listEl = document.getElementById('news-list');
  const cached = newsCache[category];
  if (!forceRefresh && cached && Date.now() - cached.time < 5 * 60 * 1000) {
    renderNewsItems(cached.items, '點擊任意新聞標題，即可在新分頁跳轉至原新聞網站閱讀 ↗');
    return;
  }

  if (listEl) {
    listEl.innerHTML = '<div class="muted" style="padding:18px 6px;text-align:center;">📰 正在載入最新即時新聞...</div>';
  }

  const liveItems = await fetchLiveNewsForCategory(category);
  if (liveItems && liveItems.length > 0) {
    newsCache[category] = { items: liveItems, time: Date.now() };
    renderNewsItems(liveItems, `已載入 ${liveItems.length} 則最新即時新聞 ・ 點擊標題直接跳轉原網站 ↗`);
  } else {
    const fallback = FALLBACK_NEWS_PORTALS[category] || FALLBACK_NEWS_PORTALS.domestic;
    renderNewsItems(fallback, '目前顯示各大媒體快速入口 ・ 點擊即可直接前往該新聞網站 ↗');
  }
}

document.getElementById('news-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.news-tab');
  if (!btn) return;
  loadNewsCategory(btn.dataset.newsCat);
});

document.getElementById('btn-news-refresh').addEventListener('click', () => {
  loadNewsCategory(currentNewsCategory, true);
});
