// Vision, MediaPipe 478-Point Face Tracking, 128-D Deep Face Recognition, Image Processing & AR Engine

const STORAGE_FACES_KEY = 'aura_mirror_faces_v3';
const MP_CDN_VERSION = '0.10.14';
const MP_ESM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_CDN_VERSION}/vision_bundle.mjs`;
const MP_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_CDN_VERSION}/wasm`;
const MP_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const FACEAPI_MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/';
const FACE_MATCH_THRESHOLD = 0.54; // ResNet 128-D Euclidean distance cutoff (same person ~0.25-0.46, different ~0.58-0.90)

const STRANGER_PROFILE = {
  id: 'stranger',
  name: '未知訪客',
  role: '未註冊',
  avatarEmoji: '🕵️',
  thumbnail: null,
  descriptors: [],
};

const DEFAULT_PROFILES = [
  {
    id: 'default-owner',
    name: '主人',
    role: '管理員',
    avatarEmoji: '👤',
    thumbnail: null,
    descriptors: [],
  },
];

export class VisionAREngine {
  constructor({ videoEl, canvasEl, onMetrics, onProfileRecognized, onCameraStatus, onRecogStatus }) {
    this.video = videoEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d', { willReadFrequently: true });
    this.onMetrics = onMetrics || (() => {});
    this.onProfileRecognized = onProfileRecognized || (() => {});
    this.onCameraStatus = onCameraStatus || (() => {});
    this.onRecogStatus = onRecogStatus || (() => {});

    this.hasCamera = false;
    this.arMode = 'none';
    this.filterMode = 'normal';
    this.showFaceBox = true;

    this.profiles = this.loadProfiles();
    this.activeProfile = this.profiles[0];
    this.manualProfileLock = false;

    // MediaPipe 478-point FaceLandmarker state
    this.faceLandmarker = null;
    this.mpFileset = null;
    this.mpDelegate = 'GPU';
    this.mpErrorCount = 0;
    this.trackerState = 'loading'; // 'loading' | 'mediapipe' | 'faceapi' | 'fallback'
    this.lastVideoTime = -1;
    this.lastDetectTimestamp = 0;
    this.lastFaceSeenAt = 0;
    this.lastCoverRect = { dx: 0, dy: 0, dw: 1280, dh: 720 };

    // 128-D Deep Face Recognition state (@vladmandic/face-api)
    this.recogState = 'loading'; // 'loading' | 'ready' | 'error'
    this.recogBusy = false;
    this.lastRecogTime = 0;
    this.lastMatchScores = {};
    this.activeMatchConfidence = null;

    // Raw & smoothed face geometry in CANVAS pixel coordinates
    this.faceDetected = false;
    this.rawLandmarks = null;
    this.pose = null;

    // Dedicated offscreen canvases
    this.procCanvas = document.createElement('canvas');
    this.procCanvas.width = 480;
    this.procCanvas.height = 270;
    this.procCtx = this.procCanvas.getContext('2d', { willReadFrequently: true });

    // Clean un-mirrored offscreen frame for 128-D face recognition (immune to display:none or AR overlays)
    this.cleanRecogCanvas = document.createElement('canvas');
    this.cleanRecogCanvas.width = 480;
    this.cleanRecogCanvas.height = 270;
    this.cleanRecogCtx = this.cleanRecogCanvas.getContext('2d', { willReadFrequently: true });

    this.sampleCanvas = document.createElement('canvas');
    this.sampleCanvas.width = 8;
    this.sampleCanvas.height = 8;
    this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });

    this.lastMetricTime = 0;
    this.animTick = 0;

    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
  }

  // Call after construction so callbacks can safely reference the engine instance
  init() {
    this.startCamera();
    this.initModelsSequentially();
  }

  async initModelsSequentially() {
    // Load MediaPipe first, then stagger face-api so their WebGL contexts do not race
    await this.initMediaPipe();
    setTimeout(() => {
      this.initFaceRecognitionModel();
    }, 300);
  }

  async createLandmarker(fileset, delegate) {
    const visionPkg = await import(MP_ESM_URL);
    return visionPkg.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MP_MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: 0.4,
      minFacePresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
    });
  }

  async initMediaPipe() {
    try {
      this.trackerState = 'loading';
      const visionPkg = await import(MP_ESM_URL);
      const { FilesetResolver } = visionPkg;
      this.mpFileset = await FilesetResolver.forVisionTasks(MP_WASM_URL);

      try {
        this.faceLandmarker = await this.createLandmarker(this.mpFileset, 'GPU');
        this.mpDelegate = 'GPU';
      } catch (_) {
        this.faceLandmarker = await this.createLandmarker(this.mpFileset, 'CPU');
        this.mpDelegate = 'CPU';
      }
      this.mpErrorCount = 0;
      this.trackerState = 'mediapipe';
      console.log(`[AURA Vision] MediaPipe 478-point FaceLandmarker ready (${this.mpDelegate}).`);
    } catch (err) {
      console.warn('[AURA Vision] MediaPipe load failed, will use face-api/fallback tracker:', err);
      this.trackerState = 'fallback';
    }
  }

  async fallbackMediaPipeToCPU() {
    if (!this.mpFileset || this.mpDelegate === 'CPU') {
      this.faceLandmarker = null;
      this.trackerState = this.recogState === 'ready' ? 'faceapi' : 'fallback';
      return;
    }
    try {
      console.warn('[AURA Vision] Switching MediaPipe FaceLandmarker to CPU delegate for WebGL stability...');
      this.faceLandmarker = await this.createLandmarker(this.mpFileset, 'CPU');
      this.mpDelegate = 'CPU';
      this.mpErrorCount = 0;
      this.trackerState = 'mediapipe';
    } catch (err) {
      console.warn('[AURA Vision] MediaPipe CPU fallback failed:', err);
      this.faceLandmarker = null;
      this.trackerState = this.recogState === 'ready' ? 'faceapi' : 'fallback';
    }
  }

  async initFaceRecognitionModel() {
    try {
      this.recogState = 'loading';
      this.onRecogStatus({ state: 'loading', text: '⏳ 載入 128維神經網路臉部辨識模型中...' });
      this.emitIdentityStatus();

      const start = Date.now();
      while (!window.faceapi && Date.now() - start < 12000) {
        await new Promise((r) => setTimeout(r, 150));
      }
      if (!window.faceapi) throw new Error('face-api.js 載入逾時');

      const fa = window.faceapi;

      // P0 Fix: Explicitly initialize TFJS backend (webgl -> cpu fallback) before loading models
      // Prevents "The highest priority backend 'wasm' has not yet been initialized"
      if (fa.tf) {
        try {
          if (fa.tf.findBackend && fa.tf.findBackend('webgl')) {
            await fa.tf.setBackend('webgl');
          } else {
            await fa.tf.setBackend('cpu');
          }
          await fa.tf.ready();
        } catch (_) {
          try {
            await fa.tf.setBackend('cpu');
            await fa.tf.ready();
          } catch (__) {}
        }
      }

      await Promise.all([
        fa.nets.tinyFaceDetector.loadFromUri(FACEAPI_MODEL_URL),
        fa.nets.faceLandmark68TinyNet.loadFromUri(FACEAPI_MODEL_URL),
        fa.nets.faceRecognitionNet.loadFromUri(FACEAPI_MODEL_URL),
      ]);

      this.recogState = 'ready';
      if (this.trackerState === 'fallback') this.trackerState = 'faceapi';
      console.log('[AURA Vision] 128-D FaceRecognitionNet ready (backend:', fa.tf?.getBackend?.() || 'default', ')');
      this.onRecogStatus({
        state: 'ready',
        text: '✅ 128維神經網路臉部辨識就緒（即時自動比對中）',
        scores: this.lastMatchScores,
      });
      this.emitIdentityStatus();
    } catch (err) {
      console.warn('[AURA Vision] FaceRecognitionNet failed:', err);
      this.recogState = 'error';
      this.onRecogStatus({
        state: 'error',
        text: `⚠️ 臉部辨識模型初始化失敗（${err.message}）`,
      });
      this.emitIdentityStatus();
    }
  }

  hasEnrolledDescriptors() {
    return this.profiles.some((p) => Array.isArray(p.descriptors) && p.descriptors.length > 0);
  }

  emitIdentityStatus() {
    if (this.manualProfileLock && this.activeProfile) {
      this.onProfileRecognized(this.activeProfile, null, true, 'manual');
      return;
    }
    if (!this.hasCamera) {
      this.onProfileRecognized(null, null, false, 'no-camera');
      return;
    }
    if (this.recogState === 'loading') {
      this.onProfileRecognized(null, null, false, 'loading');
      return;
    }
    if (this.recogState === 'error') {
      this.onProfileRecognized(null, null, false, 'error');
      return;
    }
    if (!this.hasEnrolledDescriptors()) {
      this.onProfileRecognized(null, null, false, 'unregistered');
      return;
    }
    this.onProfileRecognized(this.activeProfile, this.activeMatchConfidence, false, 'active');
  }

  resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
  }

  loadProfiles() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_FACES_KEY) || 'null');
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch (_) {}
    return [...DEFAULT_PROFILES];
  }

  saveProfiles() {
    try {
      localStorage.setItem(STORAGE_FACES_KEY, JSON.stringify(this.profiles));
    } catch (_) {}
  }

  async startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });
      this.video.srcObject = stream;
      await this.video.play();
      this.hasCamera = true;
      this.onCameraStatus(true);
      this.emitIdentityStatus();
    } catch (err) {
      this.hasCamera = false;
      this.onCameraStatus(false, err.message);
      this.emitIdentityStatus();
    }
    if (!this.running) {
      this.running = true;
      this.loop();
    }
  }

  setARMode(mode) {
    this.arMode = mode;
  }

  setFilterMode(mode) {
    this.filterMode = mode;
  }

  selectProfileById(id) {
    const found = this.profiles.find((p) => p.id === id);
    if (found) {
      this.activeProfile = found;
      this.manualProfileLock = true;
      this.activeMatchConfidence = null;
      this.onProfileRecognized(found, null, true, 'manual');
    }
  }

  resumeAutoRecognition() {
    this.manualProfileLock = false;
    this.lastRecogTime = 0;
    this.emitIdentityStatus();
    this.runFaceRecognitionPass();
  }

  deleteProfileById(id) {
    this.profiles = this.profiles.filter((p) => p.id !== id);
    if (this.profiles.length === 0) {
      this.profiles = [...DEFAULT_PROFILES];
    }
    if (this.activeProfile.id === id) {
      this.activeProfile = this.profiles[0];
      this.manualProfileLock = false;
    }
    this.saveProfiles();
    this.emitIdentityStatus();
  }

  getActiveFaceRect() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (this.pose) {
      return {
        x: Math.max(0, Math.floor(this.pose.box.x)),
        y: Math.max(0, Math.floor(this.pose.box.y)),
        w: Math.max(30, Math.floor(this.pose.box.w)),
        h: Math.max(30, Math.floor(this.pose.box.h)),
      };
    }
    return {
      x: Math.floor(w * 0.36),
      y: Math.floor(h * 0.22),
      w: Math.floor(w * 0.28),
      h: Math.floor(h * 0.44),
    };
  }

  drawCleanVideoToRecogCanvas() {
    const vw = this.video.videoWidth || 640;
    const vh = this.video.videoHeight || 360;
    const targetW = 480;
    const targetH = Math.max(180, Math.round((vh / vw) * targetW));
    if (this.cleanRecogCanvas.width !== targetW || this.cleanRecogCanvas.height !== targetH) {
      this.cleanRecogCanvas.width = targetW;
      this.cleanRecogCanvas.height = targetH;
    }
    this.cleanRecogCtx.drawImage(this.video, 0, 0, targetW, targetH);
    return this.cleanRecogCanvas;
  }

  cropThumbnailFromSource(sourceEl, box, mirrorHorizontal = false) {
    const thumb = document.createElement('canvas');
    thumb.width = 96;
    thumb.height = 96;
    const tctx = thumb.getContext('2d');
    const pad = Math.max(box.width, box.height) * 0.18;
    const sx = Math.max(0, box.x - pad);
    const sy = Math.max(0, box.y - pad);
    const sw = Math.max(24, box.width + pad * 2);
    const sh = Math.max(24, box.height + pad * 2);

    tctx.save();
    if (mirrorHorizontal) {
      tctx.translate(96, 0);
      tctx.scale(-1, 1);
    }
    tctx.drawImage(sourceEl, sx, sy, sw, sh, 0, 0, 96, 96);
    tctx.restore();
    return thumb.toDataURL('image/jpeg', 0.85);
  }

  upsertEnrolledProfile({ name, role, descriptorArray, thumbnail }) {
    const cleanName = name.trim() || `成員 ${this.profiles.length + 1}`;
    const existing = this.profiles.find((p) => p.name === cleanName);

    if (existing) {
      if (!Array.isArray(existing.descriptors)) existing.descriptors = [];
      existing.descriptors.push(descriptorArray);
      if (existing.descriptors.length > 5) existing.descriptors.shift();
      existing.role = role || existing.role;
      existing.thumbnail = thumbnail || existing.thumbnail;
      this.activeProfile = existing;
      this.manualProfileLock = false;
      this.saveProfiles();
      this.onProfileRecognized(existing, 99, false);
      return { profile: existing, updated: true, sampleCount: existing.descriptors.length };
    }

    if (this.profiles.length === 1 && this.profiles[0].id === 'default-owner' && (!this.profiles[0].descriptors || this.profiles[0].descriptors.length === 0)) {
      this.profiles = [];
    }

    const profile = {
      id: `user-${Date.now()}`,
      name: cleanName,
      role: role || '家庭成員',
      avatarEmoji: '😊',
      thumbnail,
      descriptors: [descriptorArray],
    };
    this.profiles.unshift(profile);
    this.activeProfile = profile;
    this.manualProfileLock = false;
    this.saveProfiles();
    this.onProfileRecognized(profile, 99, false);
    return { profile, updated: false, sampleCount: 1 };
  }

  async enrollFromCamera(name, role = '家庭成員') {
    if (this.recogState !== 'ready' || !window.faceapi) {
      throw new Error('128維臉部辨識模型尚在載入中，請稍候幾秒再試一次。');
    }
    if (!this.hasCamera || this.video.readyState < 2) {
      throw new Error('目前尚未偵測到攝影機畫面，請改用「上傳照片註冊成員」。');
    }

    const frame = this.drawCleanVideoToRecogCanvas();
    const fa = window.faceapi;
    const det = await fa
      .detectSingleFace(frame, new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 }))
      .withFaceLandmarks(true)
      .withFaceDescriptor();

    if (!det || !det.descriptor) {
      throw new Error('鏡頭中未偵測到清晰正面人臉，請正對鏡頭並確保光線充足後再按註冊！');
    }

    const descriptorArray = Array.from(det.descriptor);
    const thumbnail = this.cropThumbnailFromSource(frame, det.detection.box, true);
    return this.upsertEnrolledProfile({ name, role, descriptorArray, thumbnail });
  }

  async enrollFromImageFile(file, name, role = '家庭成員') {
    if (this.recogState !== 'ready' || !window.faceapi) {
      throw new Error('128維臉部辨識模型尚在載入中，請稍候幾秒再試一次。');
    }

    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('無法讀取此圖片檔案'));
        el.src = imgUrl;
      });

      const fa = window.faceapi;
      const det = await fa
        .detectSingleFace(img, new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.25 }))
        .withFaceLandmarks(true)
        .withFaceDescriptor();

      if (!det || !det.descriptor) {
        throw new Error('在這張照片中找不到清晰人臉，請換一張正面、無遮擋的臉部照片。');
      }

      const descriptorArray = Array.from(det.descriptor);
      const thumbnail = this.cropThumbnailFromSource(img, det.detection.box, false);
      const fallbackName = name.trim() || file.name.replace(/\.[^.]+$/, '');
      return this.upsertEnrolledProfile({ name: fallbackName, role, descriptorArray, thumbnail });
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  euclideanDistance(a, b) {
    if (!a || !b || a.length !== b.length) return 99;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }
    return Math.sqrt(sum);
  }

  // Backup pose builder from face-api 68 landmarks if MediaPipe isn't active
  computePoseFromFaceApi(det, frameW, frameH) {
    const { dx, dy, dw, dh } = this.lastCoverRect;
    const mapPt = (pt) => ({
      x: dx + (1 - pt.x / frameW) * dw,
      y: dy + (pt.y / frameH) * dh,
    });
    const avg = (pts) => {
      const m = pts.map(mapPt);
      return {
        x: m.reduce((s, p) => s + p.x, 0) / m.length,
        y: m.reduce((s, p) => s + p.y, 0) / m.length,
      };
    };

    const lm = det.landmarks;
    const box = det.detection.box;
    const tl = mapPt({ x: box.x + box.width, y: box.y });
    const br = mapPt({ x: box.x, y: box.y + box.height });
    const fw = Math.abs(br.x - tl.x);
    const fh = Math.abs(br.y - tl.y);

    const e1 = avg(lm.getLeftEye());
    const e2 = avg(lm.getRightEye());
    const leftEye = e1.x < e2.x ? e1 : e2;
    const rightEye = e1.x < e2.x ? e2 : e1;
    const eyeCenter = { x: (leftEye.x + rightEye.x) / 2, y: (leftEye.y + rightEye.y) / 2 };
    const eyeDist = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y);
    const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
    const nose = lm.getNose().map(mapPt);
    const noseBridge = nose[0] || eyeCenter;
    const noseTip = nose[3] || { x: eyeCenter.x, y: eyeCenter.y + fh * 0.18 };

    return {
      box: { x: Math.min(tl.x, br.x), y: Math.min(tl.y, br.y), w: fw, h: fh },
      leftEye,
      rightEye,
      eyeCenter,
      eyeDist,
      roll,
      foreheadTop: { x: eyeCenter.x, y: Math.min(tl.y, br.y) },
      chinBottom: { x: eyeCenter.x, y: Math.max(tl.y, br.y) },
      noseBridge,
      noseTip,
      leftCheek: { x: leftEye.x - eyeDist * 0.12, y: noseTip.y },
      rightCheek: { x: rightEye.x + eyeDist * 0.12, y: noseTip.y },
      faceWidth: fw,
      faceHeight: fh,
    };
  }

  async runFaceRecognitionPass() {
    if (this.recogBusy || this.recogState !== 'ready' || !window.faceapi) return;
    if (!this.hasCamera || this.video.readyState < 2) return;

    const enrolled = this.profiles.filter((p) => Array.isArray(p.descriptors) && p.descriptors.length > 0);
    const needBackupTracking = !this.faceLandmarker || (performance.now() - this.lastFaceSeenAt > 1200);
    if (enrolled.length === 0 && !needBackupTracking) return;

    this.recogBusy = true;
    try {
      const frame = this.drawCleanVideoToRecogCanvas();
      const fa = window.faceapi;
      const det = await fa
        .detectSingleFace(frame, new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.32 }))
        .withFaceLandmarks(true)
        .withFaceDescriptor();

      if (!det || !det.descriptor) {
        this.lastMatchScores = {};
        return;
      }

      // If MediaPipe hasn't seen a face recently, face-api seamlessly supplies the tracking pose!
      if (needBackupTracking) {
        const backupPose = this.computePoseFromFaceApi(det, frame.width, frame.height);
        this.updateSmoothedPose(backupPose);
        this.faceDetected = true;
        this.lastFaceSeenAt = performance.now();
      }

      if (enrolled.length === 0 || this.manualProfileLock) return;

      const liveDesc = det.descriptor;
      const scores = {};
      let bestProfile = null;
      let bestDist = Infinity;

      for (const p of enrolled) {
        let minDist = Infinity;
        for (const sample of p.descriptors) {
          const d = this.euclideanDistance(liveDesc, sample);
          if (d < minDist) minDist = d;
        }
        const pct = Math.max(0, Math.min(99, Math.round((1 - minDist) * 100)));
        scores[p.id] = { dist: Number(minDist.toFixed(3)), pct };
        if (minDist < bestDist) {
          bestDist = minDist;
          bestProfile = p;
        }
      }

      this.lastMatchScores = scores;

      if (bestProfile && bestDist <= FACE_MATCH_THRESHOLD) {
        const pct = scores[bestProfile.id].pct;
        this.activeMatchConfidence = pct;
        this.activeProfile = bestProfile;
        this.onProfileRecognized(bestProfile, pct, false, 'active');
      } else {
        this.activeMatchConfidence = null;
        this.activeProfile = STRANGER_PROFILE;
        this.onProfileRecognized(STRANGER_PROFILE, null, false, 'active');
      }

      this.onRecogStatus({
        state: 'ready',
        text: `✅ 128維神經網路臉部辨識就緒（目前比對：${this.activeProfile.name}${this.activeMatchConfidence ? ` ${this.activeMatchConfidence}%` : ''}）`,
        scores: this.lastMatchScores,
      });
    } catch (err) {
      console.warn('[AURA Vision] Recognition pass error:', err);
    } finally {
      this.recogBusy = false;
    }
  }

  captureSnapshotDataUrl() {
    return this.canvas.toDataURL('image/png');
  }

  loop() {
    this.animTick += 0.025;
    this.renderFrame();
    requestAnimationFrame(() => this.loop());
  }

  projectPoint(lm, dx, dy, dw, dh) {
    return {
      x: dx + (1 - lm.x) * dw,
      y: dy + lm.y * dh,
    };
  }

  smoothPoint(prev, next, alpha) {
    if (!prev) return { ...next };
    return {
      x: prev.x + (next.x - prev.x) * alpha,
      y: prev.y + (next.y - prev.y) * alpha,
    };
  }

  smoothAngle(prev, next, alpha) {
    if (typeof prev !== 'number') return next;
    let diff = next - prev;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return prev + diff * alpha;
  }

  computePoseFromLandmarks(landmarks, dx, dy, dw, dh) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < landmarks.length; i++) {
      const pt = this.projectPoint(landmarks[i], dx, dy, dw, dh);
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    const avgPts = (indices) => {
      let sx = 0, sy = 0;
      for (const idx of indices) {
        const pt = this.projectPoint(landmarks[idx], dx, dy, dw, dh);
        sx += pt.x;
        sy += pt.y;
      }
      return { x: sx / indices.length, y: sy / indices.length };
    };

    const eye1 = avgPts([33, 133, 159, 145]);
    const eye2 = avgPts([362, 263, 386, 374]);
    const leftEye = eye1.x < eye2.x ? eye1 : eye2;
    const rightEye = eye1.x < eye2.x ? eye2 : eye1;

    const eyeCenter = {
      x: (leftEye.x + rightEye.x) / 2,
      y: (leftEye.y + rightEye.y) / 2,
    };
    const eyeDist = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y);
    const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);

    const foreheadTop = this.projectPoint(landmarks[10], dx, dy, dw, dh);
    const chinBottom = this.projectPoint(landmarks[152], dx, dy, dw, dh);
    const noseBridge = this.projectPoint(landmarks[168], dx, dy, dw, dh);
    const noseTip = this.projectPoint(landmarks[1], dx, dy, dw, dh);

    const c1 = this.projectPoint(landmarks[205], dx, dy, dw, dh);
    const c2 = this.projectPoint(landmarks[425], dx, dy, dw, dh);
    const leftCheek = c1.x < c2.x ? c1 : c2;
    const rightCheek = c1.x < c2.x ? c2 : c1;

    const padX = (maxX - minX) * 0.08;
    const padY = (maxY - minY) * 0.08;

    return {
      box: {
        x: minX - padX,
        y: minY - padY,
        w: (maxX - minX) + padX * 2,
        h: (maxY - minY) + padY * 2,
      },
      leftEye,
      rightEye,
      eyeCenter,
      eyeDist,
      roll,
      foreheadTop,
      chinBottom,
      noseBridge,
      noseTip,
      leftCheek,
      rightCheek,
      faceWidth: maxX - minX,
      faceHeight: maxY - minY,
    };
  }

  updateSmoothedPose(nextPose) {
    if (!this.pose) {
      this.pose = nextPose;
      return;
    }
    const a = 0.48;
    this.pose = {
      box: {
        x: this.pose.box.x + (nextPose.box.x - this.pose.box.x) * a,
        y: this.pose.box.y + (nextPose.box.y - this.pose.box.y) * a,
        w: this.pose.box.w + (nextPose.box.w - this.pose.box.w) * a,
        h: this.pose.box.h + (nextPose.box.h - this.pose.box.h) * a,
      },
      leftEye: this.smoothPoint(this.pose.leftEye, nextPose.leftEye, a),
      rightEye: this.smoothPoint(this.pose.rightEye, nextPose.rightEye, a),
      eyeCenter: this.smoothPoint(this.pose.eyeCenter, nextPose.eyeCenter, a),
      eyeDist: this.pose.eyeDist + (nextPose.eyeDist - this.pose.eyeDist) * a,
      roll: this.smoothAngle(this.pose.roll, nextPose.roll, a),
      foreheadTop: this.smoothPoint(this.pose.foreheadTop, nextPose.foreheadTop, a),
      chinBottom: this.smoothPoint(this.pose.chinBottom, nextPose.chinBottom, a),
      noseBridge: this.smoothPoint(this.pose.noseBridge, nextPose.noseBridge, a),
      noseTip: this.smoothPoint(this.pose.noseTip, nextPose.noseTip, a),
      leftCheek: this.smoothPoint(this.pose.leftCheek, nextPose.leftCheek, a),
      rightCheek: this.smoothPoint(this.pose.rightCheek, nextPose.rightCheek, a),
      faceWidth: this.pose.faceWidth + (nextPose.faceWidth - this.pose.faceWidth) * a,
      faceHeight: this.pose.faceHeight + (nextPose.faceHeight - this.pose.faceHeight) * a,
    };
  }

  renderFrame() {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.hasCamera && this.video.readyState >= 2) {
      const vw = this.video.videoWidth || 1280;
      const vh = this.video.videoHeight || 720;
      const scale = Math.max(w / vw, h / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const dx = (w - dw) / 2;
      const dy = (h - dh) / 2;
      this.lastCoverRect = { dx, dy, dw, dh };

      if (this.filterMode === 'normal') {
        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(this.video, dx, dy, dw, dh);
        ctx.restore();
      } else {
        const pw = this.procCanvas.width;
        const ph = this.procCanvas.height;
        this.procCtx.save();
        this.procCtx.translate(pw, 0);
        this.procCtx.scale(-1, 1);
        const pScale = Math.max(pw / vw, ph / vh);
        const pdw = vw * pScale;
        const pdh = vh * pScale;
        this.procCtx.drawImage(this.video, (pw - pdw) / 2, (ph - pdh) / 2, pdw, pdh);
        this.procCtx.restore();

        this.applyPixelFilter(this.procCtx, pw, ph, this.filterMode);
        ctx.drawImage(this.procCanvas, 0, 0, w, h);
      }

      this.detectFaceOnVideoFrame(dx, dy, dw, dh);
      this.runPeriodicVisionMetrics();
    } else {
      const simPose = this.drawSimulatedMirrorReflection(ctx, w, h);
      if (this.filterMode !== 'normal') {
        const pw = this.procCanvas.width;
        const ph = this.procCanvas.height;
        this.procCtx.drawImage(canvas, 0, 0, pw, ph);
        this.applyPixelFilter(this.procCtx, pw, ph, this.filterMode);
        ctx.drawImage(this.procCanvas, 0, 0, w, h);
      }
      this.faceDetected = true;
      this.rawLandmarks = null;
      this.updateSmoothedPose(simPose);

      const now = performance.now();
      if (now - this.lastMetricTime > 1200) {
        this.lastMetricTime = now;
        this.onMetrics({ brightness: 68, complexion: '光線均勻', tracker: '模擬鏡面' });
      }
    }

    if (this.faceDetected && this.pose) {
      if (this.showFaceBox) {
        this.drawFaceRecognitionHUD(ctx, this.pose);
      }
      if (this.arMode !== 'none') {
        this.drawAROverlay(ctx, this.pose, this.arMode);
      }
    }
  }

  detectFaceOnVideoFrame(dx, dy, dw, dh) {
    const now = performance.now();

    if (this.faceLandmarker && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      const ts = now > this.lastDetectTimestamp ? now : this.lastDetectTimestamp + 1;
      this.lastDetectTimestamp = ts;

      try {
        const result = this.faceLandmarker.detectForVideo(this.video, ts);
        this.mpErrorCount = 0;
        if (result.faceLandmarks && result.faceLandmarks.length > 0) {
          this.rawLandmarks = result.faceLandmarks[0];
          const pose = this.computePoseFromLandmarks(this.rawLandmarks, dx, dy, dw, dh);
          this.updateSmoothedPose(pose);
          this.faceDetected = true;
          this.lastFaceSeenAt = now;
          return;
        }
      } catch (err) {
        this.mpErrorCount += 1;
        console.warn('[AURA Vision] detectForVideo error:', err);
        if (this.mpErrorCount >= 3) {
          this.fallbackMediaPipeToCPU();
        }
      }
    }

    // Hide box smoothly only if no face has been detected for > 700ms
    if ((this.trackerState === 'mediapipe' || this.trackerState === 'faceapi') && now - this.lastFaceSeenAt > 700) {
      this.faceDetected = false;
      this.rawLandmarks = null;
      this.pose = null;
    }

    if (this.trackerState === 'fallback' && now - this.lastDetectTimestamp > 200) {
      this.lastDetectTimestamp = now;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.44;
      const fw = Math.min(w, h) * 0.34;
      const fh = fw * 1.28;
      this.faceDetected = true;
      this.updateSmoothedPose(this.buildSyntheticPose(cx, cy, fw, fh, 0));
    }
  }

  buildSyntheticPose(cx, cy, fw, fh, roll = 0) {
    const eyeY = cy - fh * 0.08;
    const eyeHalf = fw * 0.22;
    return {
      box: { x: cx - fw * 0.55, y: cy - fh * 0.55, w: fw * 1.1, h: fh * 1.1 },
      leftEye: { x: cx - eyeHalf, y: eyeY },
      rightEye: { x: cx + eyeHalf, y: eyeY },
      eyeCenter: { x: cx, y: eyeY },
      eyeDist: eyeHalf * 2,
      roll,
      foreheadTop: { x: cx, y: cy - fh * 0.48 },
      chinBottom: { x: cx, y: cy + fh * 0.48 },
      noseBridge: { x: cx, y: eyeY + fh * 0.04 },
      noseTip: { x: cx, y: cy + fh * 0.08 },
      leftCheek: { x: cx - fw * 0.28, y: cy + fh * 0.12 },
      rightCheek: { x: cx + fw * 0.28, y: cy + fh * 0.12 },
      faceWidth: fw,
      faceHeight: fh,
    };
  }

  drawSimulatedMirrorReflection(ctx, w, h) {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.44, 30, w * 0.5, h * 0.48, Math.max(w, h) * 0.55);
    grad.addColorStop(0, '#132542');
    grad.addColorStop(0.55, '#071120');
    grad.addColorStop(1, '#020408');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 226, 255, 0.07)';
    ctx.lineWidth = 2;
    const cx = w * 0.5;
    const cy = h * 0.42;
    const radius = Math.min(w, h) * 0.28;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius + i * 38 + Math.sin(this.animTick + i) * 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    const headX = w * (0.5 + Math.sin(this.animTick * 0.7) * 0.008);
    const headY = h * (0.41 + Math.cos(this.animTick * 0.9) * 0.006);
    const headRx = Math.min(w, h) * 0.115;
    const headRy = headRx * 1.28;

    const shGrad = ctx.createLinearGradient(headX, headY + headRy, headX, h * 0.88);
    shGrad.addColorStop(0, 'rgba(56, 226, 255, 0.24)');
    shGrad.addColorStop(1, 'rgba(56, 226, 255, 0.02)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(headX, h * 0.78, headRx * 2.3, headRy * 1.4, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    const faceGrad = ctx.createRadialGradient(headX - headRx * 0.2, headY - headRy * 0.2, 8, headX, headY, headRy * 1.15);
    faceGrad.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
    faceGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.18)');
    faceGrad.addColorStop(1, 'rgba(14, 116, 144, 0.06)');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(headX, headY, headRx, headRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 226, 255, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
    ctx.beginPath();
    ctx.arc(headX - headRx * 0.34, headY - headRy * 0.08, headRx * 0.075, 0, Math.PI * 2);
    ctx.arc(headX + headRx * 0.34, headY - headRy * 0.08, headRx * 0.075, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(headX, headY + headRy * 0.24, headRx * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();

    return this.buildSyntheticPose(headX, headY, headRx * 2, headRy * 2, 0);
  }

  applyPixelFilter(pctx, pw, ph, mode) {
    const imgData = pctx.getImageData(0, 0, pw, ph);
    const d = imgData.data;

    if (mode === 'beauty') {
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.min(255, d[i] * 1.1 + 14);
        d[i + 1] = Math.min(255, d[i + 1] * 1.07 + 10);
        d[i + 2] = Math.min(255, d[i + 2] * 1.05 + 12);
      }
      pctx.putImageData(imgData, 0, 0);
      pctx.save();
      pctx.globalAlpha = 0.22;
      pctx.filter = 'blur(4px) brightness(1.12)';
      pctx.drawImage(pctx.canvas, 0, 0);
      pctx.restore();
      return;
    }

    if (mode === 'mirror-bw') {
      for (let i = 0; i < d.length; i += 4) {
        const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.32 + 128));
        d[i] = d[i + 1] = d[i + 2] = contrasted;
      }
      pctx.putImageData(imgData, 0, 0);
      return;
    }

    if (mode === 'thermal') {
      for (let i = 0; i < d.length; i += 4) {
        const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
        let r = 0, g = 0, b = 0;
        if (l < 0.25) {
          r = 20; g = 10; b = Math.floor(80 + l * 650);
        } else if (l < 0.5) {
          const t = (l - 0.25) / 0.25;
          r = Math.floor(20 + t * 210); g = 15; b = Math.floor(240 - t * 140);
        } else if (l < 0.78) {
          const t = (l - 0.5) / 0.28;
          r = 250; g = Math.floor(20 + t * 210); b = Math.floor(80 - t * 80);
        } else {
          const t = (l - 0.78) / 0.22;
          r = 255; g = 240 + Math.floor(t * 15); b = Math.floor(t * 255);
        }
        d[i] = r; d[i + 1] = g; d[i + 2] = b;
      }
      pctx.putImageData(imgData, 0, 0);
      return;
    }

    if (mode === 'sketch' || mode === 'cyberpunk') {
      const gray = new Float32Array(pw * ph);
      for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      }
      for (let y = 1; y < ph - 1; y++) {
        for (let x = 1; x < pw - 1; x++) {
          const idx = y * pw + x;
          const gx =
            -gray[idx - pw - 1] + gray[idx - pw + 1] +
            -2 * gray[idx - 1] + 2 * gray[idx + 1] +
            -gray[idx + pw - 1] + gray[idx + pw + 1];
          const gy =
            -gray[idx - pw - 1] - 2 * gray[idx - pw] - gray[idx - pw + 1] +
            gray[idx + pw - 1] + 2 * gray[idx + pw] + gray[idx + pw + 1];
          const edge = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 1.15);
          const off = idx * 4;
          if (mode === 'sketch') {
            const inv = 255 - edge;
            d[off] = inv; d[off + 1] = inv; d[off + 2] = Math.min(255, inv + 6);
          } else {
            const baseR = d[off], baseG = d[off + 1], baseB = d[off + 2];
            d[off] = Math.min(255, baseR * 0.72 + (edge > 58 ? 240 : 30));
            d[off + 1] = Math.min(255, baseG * 0.65 + (edge > 58 ? 210 : 12));
            d[off + 2] = Math.min(255, baseB * 1.25 + (edge > 58 ? 255 : 48));
          }
        }
      }
      pctx.putImageData(imgData, 0, 0);
    }
  }

  runPeriodicVisionMetrics() {
    const now = performance.now();

    if (now - this.lastRecogTime > 750) {
      this.lastRecogTime = now;
      this.runFaceRecognitionPass();
    }

    if (now - this.lastMetricTime < 1000) return;
    this.lastMetricTime = now;

    const rect = this.getActiveFaceRect();
    this.sampleCtx.drawImage(this.canvas, rect.x, rect.y, rect.w, rect.h, 0, 0, 8, 8);
    const px = this.sampleCtx.getImageData(0, 0, 8, 8).data;
    let lumSum = 0, warmth = 0;
    for (let i = 0; i < px.length; i += 4) {
      lumSum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      warmth += px[i] - px[i + 2];
    }
    const avgLum = Math.round((lumSum / 64 / 255) * 100);
    const avgWarmth = warmth / 64;
    let complexion = '清爽自然';
    if (avgLum < 25) complexion = '光線偏暗';
    else if (avgWarmth > 16) complexion = '氣色紅潤';
    else if (avgLum > 78) complexion = '明亮透徹';

    let trackerLabel = '載入追蹤中';
    if (this.trackerState === 'mediapipe') trackerLabel = this.faceDetected ? `478點鎖定(${this.mpDelegate})` : '搜尋人臉中';
    else if (this.trackerState === 'faceapi') trackerLabel = this.faceDetected ? '68點鎖定' : '搜尋人臉中';
    else if (this.trackerState === 'fallback') trackerLabel = '離線追蹤';

    this.onMetrics({ brightness: avgLum, complexion, tracker: trackerLabel });
  }

  drawFaceRecognitionHUD(ctx, pose) {
    const { x, y, w: bw, h: bh } = pose.box;
    const corner = Math.max(14, bw * 0.12);
    const isStranger = this.activeProfile.id === STRANGER_PROFILE.id;
    const isUnregistered = !this.hasEnrolledDescriptors() && !this.manualProfileLock;
    const accent = isStranger ? 'rgba(251, 113, 133, 0.85)' : isUnregistered ? 'rgba(251, 191, 36, 0.78)' : 'rgba(56, 226, 255, 0.72)';

    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;

    const corners = [
      [x, y, 1, 1],
      [x + bw, y, -1, 1],
      [x, y + bh, 1, -1],
      [x + bw, y + bh, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * corner, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * corner);
      ctx.stroke();
    }

    const scoreSuffix = this.activeMatchConfidence ? ` • ${this.activeMatchConfidence}%` : '';
    const label = !this.hasCamera
      ? 'SIMULATED MIRROR'
      : isUnregistered
        ? 'FACE TRACKING • 尚未註冊成員'
        : `FACE ID: ${this.activeProfile.name} (${this.activeProfile.role})${scoreSuffix}`;
    ctx.font = '600 13px "Segoe UI", "Microsoft JhengHei", sans-serif';
    const textW = ctx.measureText(label).width + 16;
    const tagY = Math.max(8, y - 28);
    ctx.fillStyle = 'rgba(4, 14, 28, 0.78)';
    ctx.fillRect(x, tagY, textW, 22);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, tagY, textW, 22);
    ctx.fillStyle = isStranger ? '#fda4af' : '#7dd3fc';
    ctx.fillText(label, x + 8, tagY + 15);
    ctx.restore();
  }

  drawAROverlay(ctx, pose, mode) {
    const { eyeCenter, eyeDist, roll, foreheadTop, noseTip, noseBridge, leftCheek, rightCheek, faceWidth, faceHeight } = pose;
    ctx.save();

    if (mode === 'sunglasses') {
      ctx.translate(eyeCenter.x, eyeCenter.y);
      ctx.rotate(roll);

      const lensW = eyeDist * 0.92;
      const lensH = eyeDist * 0.56;
      const bridgeGap = eyeDist * 0.22;
      const leftX = -bridgeGap / 2 - lensW;
      const rightX = bridgeGap / 2;

      const grad = ctx.createLinearGradient(leftX, -lensH / 2, rightX + lensW, lensH / 2);
      grad.addColorStop(0, 'rgba(14, 165, 233, 0.86)');
      grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.93)');
      grad.addColorStop(1, 'rgba(168, 85, 247, 0.86)');

      ctx.fillStyle = grad;
      ctx.strokeStyle = '#38e2ff';
      ctx.lineWidth = Math.max(2.5, eyeDist * 0.04);

      this.roundRect(ctx, leftX, -lensH / 2, lensW, lensH, lensH * 0.24);
      ctx.fill();
      ctx.stroke();

      this.roundRect(ctx, rightX, -lensH / 2, lensW, lensH, lensH * 0.24);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(leftX + lensW, -lensH * 0.14);
      ctx.lineTo(rightX, -lensH * 0.14);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = Math.max(1.5, eyeDist * 0.025);
      ctx.beginPath();
      ctx.moveTo(leftX + lensW * 0.16, lensH * 0.24);
      ctx.lineTo(leftX + lensW * 0.48, -lensH * 0.28);
      ctx.moveTo(rightX + lensW * 0.16, lensH * 0.24);
      ctx.lineTo(rightX + lensW * 0.48, -lensH * 0.28);
      ctx.stroke();
    }

    if (mode === 'crown') {
      ctx.translate(foreheadTop.x, foreheadTop.y);
      ctx.rotate(roll);

      const cw = faceWidth * 0.84;
      const ch = faceHeight * 0.34;
      const left = -cw / 2;
      const baseY = -faceHeight * 0.04;
      const topY = baseY - ch;

      const gold = ctx.createLinearGradient(0, topY, 0, baseY);
      gold.addColorStop(0, '#fef08a');
      gold.addColorStop(0.55, '#f59e0b');
      gold.addColorStop(1, '#b45309');

      ctx.fillStyle = gold;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(left, baseY);
      ctx.lineTo(left + cw * 0.08, topY + ch * 0.22);
      ctx.lineTo(left + cw * 0.3, topY + ch * 0.58);
      ctx.lineTo(0, topY);
      ctx.lineTo(left + cw * 0.7, topY + ch * 0.58);
      ctx.lineTo(left + cw * 0.92, topY + ch * 0.22);
      ctx.lineTo(left + cw, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const jewels = [
        [0, baseY - ch * 0.34, '#38e2ff'],
        [-cw * 0.24, baseY - ch * 0.28, '#fb7185'],
        [cw * 0.24, baseY - ch * 0.28, '#fb7185'],
      ];
      for (const [jx, jy, color] of jewels) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(jx, jy, Math.max(4.5, cw * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (mode === 'cat') {
      ctx.save();
      ctx.translate(foreheadTop.x, foreheadTop.y);
      ctx.rotate(roll);

      const earW = faceWidth * 0.34;
      const earH = faceHeight * 0.32;
      const drawEar = (sign) => {
        const bx = sign * faceWidth * 0.34;
        const by = faceHeight * 0.04;
        ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(bx - sign * earW * 0.52, by);
        ctx.lineTo(bx + sign * earW * 0.16, by - earH);
        ctx.lineTo(bx + sign * earW * 0.54, by + earH * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(244, 114, 182, 0.65)';
        ctx.beginPath();
        ctx.moveTo(bx - sign * earW * 0.26, by);
        ctx.lineTo(bx + sign * earW * 0.12, by - earH * 0.64);
        ctx.lineTo(bx + sign * earW * 0.32, by + earH * 0.06);
        ctx.closePath();
        ctx.fill();
      };
      drawEar(-1);
      drawEar(1);
      ctx.restore();

      ctx.save();
      ctx.translate(noseTip.x, noseTip.y);
      ctx.rotate(roll);
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, 0, eyeDist * 0.14, eyeDist * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 2;
      for (const sign of [-1, 1]) {
        for (const dy of [-0.14, 0, 0.14]) {
          ctx.beginPath();
          ctx.moveTo(sign * eyeDist * 0.32, dy * eyeDist * 0.6);
          ctx.lineTo(sign * eyeDist * 1.05, dy * eyeDist * 1.45);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (mode === 'hud') {
      const r = Math.max(faceWidth, faceHeight) * 0.62;
      ctx.strokeStyle = 'rgba(56, 226, 255, 0.82)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(noseBridge.x, noseBridge.y, r, this.animTick, this.animTick + Math.PI * 1.35);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(167, 139, 250, 0.72)';
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(noseBridge.x, noseBridge.y, r * 0.84, -this.animTick * 1.4, -this.animTick * 1.4 + Math.PI * 1.6);
      ctx.stroke();
      ctx.setLineDash([]);

      const keyPts = [pose.leftEye, pose.rightEye, noseTip, foreheadTop, pose.chinBottom, leftCheek, rightCheek];
      ctx.fillStyle = '#38e2ff';
      for (const pt of keyPts) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = '600 12px monospace';
      ctx.fillStyle = '#38e2ff';
      const deg = Math.round((roll * 180) / Math.PI);
      ctx.fillText(`TRACK: ${this.trackerState === 'mediapipe' ? '478-LM' : '68-LM'}`, noseBridge.x + r * 0.72, noseBridge.y - 20);
      ctx.fillText(`ROLL: ${deg}°`, noseBridge.x + r * 0.72, noseBridge.y);
      ctx.fillText(`HR: ${72 + Math.round(Math.sin(this.animTick) * 3)} BPM`, noseBridge.x + r * 0.72, noseBridge.y + 20);
    }

    if (mode === 'blush') {
      const cheekR = eyeDist * 0.44;
      for (const pt of [leftCheek, rightCheek]) {
        const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, cheekR);
        g.addColorStop(0, 'rgba(251, 113, 133, 0.52)');
        g.addColorStop(1, 'rgba(251, 113, 133, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cheekR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
