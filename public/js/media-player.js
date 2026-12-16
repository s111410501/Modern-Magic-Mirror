// MP3 / Video Media Player + Audible Melodic Web Audio Synthesizer & Visualizer

const BUILTIN_TRACKS = [
  {
    id: 'synth-lofi',
    mood: 'relax',
    title: 'Chill Mirror Lo-Fi (內建)',
    sub: '溫暖放鬆 Lo-Fi 旋律 ・ Web Audio',
    kind: 'synth',
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0],  // G6
    ],
    melody: [523.25, 659.25, 587.33, 493.88, 440.0, 523.25, 392.0, 440.0],
    stepMs: 520,
  },
  {
    id: 'synth-morning',
    mood: 'happy',
    title: 'Morning Glass Breeze (內建)',
    sub: '輕快晨間鋼琴旋律 ・ Web Audio',
    kind: 'synth',
    chords: [
      [293.66, 369.99, 440.0, 554.37], // Dmaj7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 277.18, 329.63, 440.0],  // A
    ],
    melody: [587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 440.0],
    stepMs: 420,
  },
  {
    id: 'synth-cyber',
    mood: 'focus',
    title: 'Neon Reflection Synth (內建)',
    sub: '賽博電子專注節奏 ・ Web Audio',
    kind: 'synth',
    chords: [
      [164.81, 246.94, 329.63, 392.0],
      [146.83, 220.0, 293.66, 349.23],
      [130.81, 196.0, 261.63, 329.63],
      [146.83, 220.0, 293.66, 369.99],
    ],
    melody: [329.63, 392.0, 493.88, 659.25, 587.33, 493.88, 392.0, 440.0],
    stepMs: 380,
  },
];

export class MirrorMediaPlayer {
  constructor({ visualizerCanvas, videoEl, titleEl, subEl, playBtn, volumeEl }) {
    this.canvas = visualizerCanvas;
    this.ctx = visualizerCanvas.getContext('2d');
    this.videoEl = videoEl;
    this.titleEl = titleEl;
    this.subEl = subEl;
    this.playBtn = playBtn;
    this.volumeEl = volumeEl;

    this.playlist = [...BUILTIN_TRACKS];
    this.index = 0;
    this.isPlaying = false;
    this.volume = parseFloat(volumeEl.value || '0.7');

    this.audioEl = new Audio();
    this.audioEl.volume = this.volume;
    this.videoEl.volume = this.volume;
    this.audioEl.addEventListener('ended', () => this.next());
    this.videoEl.addEventListener('ended', () => this.next());

    this.audioCtx = null;
    this.masterGain = null;
    this.synthTimer = null;
    this.stepIdx = 0;
    this.vizTick = 0;

    this.updateTrackUI();
    this.animateVisualizer();
  }

  // Call on any user click/keydown to unlock browser Web Audio autoplay policy early
  unlockAudio() {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.audioCtx = new AudioCtx();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.volume * 0.36;
      this.masterGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  addLocalFiles(fileList) {
    let firstAddedIndex = -1;
    for (const file of fileList) {
      const url = URL.createObjectURL(file);
      const isVideo = file.type.startsWith('video/');
      const item = {
        id: `local-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        title: file.name,
        sub: isVideo ? '本機影片 (Video Player)' : '本機音訊 (MP3 / Audio)',
        kind: isVideo ? 'video' : 'audio',
        url,
      };
      if (firstAddedIndex === -1) firstAddedIndex = this.playlist.length;
      this.playlist.push(item);
    }
    if (firstAddedIndex !== -1) {
      this.index = firstAddedIndex;
      this.play();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0.05, Math.min(1, parseFloat(val)));
    if (this.volumeEl) this.volumeEl.value = String(this.volume);
    this.audioEl.volume = this.volume;
    this.videoEl.volume = this.volume;
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.36, this.audioCtx.currentTime, 0.05);
    }
  }

  adjustVolume(delta) {
    this.setVolume(this.volume + delta);
    return Math.round(this.volume * 100);
  }

  playByMood(mood) {
    if (mood) {
      const idx = this.playlist.findIndex((t) => t.mood === mood);
      if (idx !== -1) this.index = idx;
    }
    this.play();
    return this.playlist[this.index];
  }

  stopAllSources() {
    this.audioEl.pause();
    this.videoEl.pause();
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  play() {
    this.stopAllSources();
    const track = this.playlist[this.index];
    this.isPlaying = true;
    this.updateTrackUI();

    if (track.kind === 'video') {
      this.canvas.classList.add('hidden');
      this.videoEl.classList.remove('hidden');
      if (this.videoEl.src !== track.url) this.videoEl.src = track.url;
      this.videoEl.play().catch(() => {});
      return;
    }

    this.videoEl.classList.add('hidden');
    this.canvas.classList.remove('hidden');

    if (track.kind === 'audio') {
      if (this.audioEl.src !== track.url) this.audioEl.src = track.url;
      this.audioEl.play().catch(() => {});
      return;
    }

    // Built-in Web Audio melodic synthesizer
    this.unlockAudio();
    if (!this.audioCtx) return;

    this.stepIdx = 0;
    const playStep = () => {
      if (!this.isPlaying || !this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      const now = this.audioCtx.currentTime;
      const stepSec = (track.stepMs || 460) / 1000;

      // Play warm chord pad every 4 steps
      if (this.stepIdx % 4 === 0) {
        const chordIdx = Math.floor(this.stepIdx / 4) % track.chords.length;
        const freqs = track.chords[chordIdx];
        freqs.forEach((freq, idx) => {
          const osc = this.audioCtx.createOscillator();
          const env = this.audioCtx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now);
          env.gain.setValueAtTime(0.001, now);
          env.gain.exponentialRampToValueAtTime(0.22, now + 0.12);
          env.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 4.1);
          osc.connect(env);
          env.connect(this.masterGain);
          osc.start(now);
          osc.stop(now + stepSec * 4.2);
        });
      }

      // Play crisp bell-like melody note on each beat
      const noteFreq = track.melody[this.stepIdx % track.melody.length];
      if (noteFreq) {
        const osc = this.audioCtx.createOscillator();
        const env = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(noteFreq, now);
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(0.32, now + 0.03);
        env.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 0.92);
        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + stepSec);
      }

      this.stepIdx += 1;
    };

    playStep();
    this.synthTimer = setInterval(playStep, track.stepMs || 460);
  }

  pause() {
    this.isPlaying = false;
    this.stopAllSources();
    this.updateTrackUI();
  }

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  next() {
    this.index = (this.index + 1) % this.playlist.length;
    if (this.isPlaying) this.play();
    else this.updateTrackUI();
  }

  prev() {
    this.index = (this.index - 1 + this.playlist.length) % this.playlist.length;
    if (this.isPlaying) this.play();
    else this.updateTrackUI();
  }

  updateTrackUI() {
    const track = this.playlist[this.index];
    this.titleEl.textContent = track.title;
    this.subEl.textContent = track.sub;
    this.playBtn.innerHTML = this.isPlaying
      ? '<svg class="svg-icon"><use href="#ico-pause"/></svg>'
      : '<svg class="svg-icon"><use href="#ico-play"/></svg>';
    this.playBtn.setAttribute('aria-label', this.isPlaying ? '暫停播放' : '開始播放');
  }

  animateVisualizer() {
    this.vizTick += 0.08;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const bars = 16;
    const gap = 3;
    const barW = (w - gap * (bars + 1)) / bars;

    for (let i = 0; i < bars; i++) {
      const wave = this.isPlaying
        ? (Math.sin(this.vizTick + i * 0.55) * 0.45 + Math.cos(this.vizTick * 0.7 - i * 0.35) * 0.35 + 0.85) * 0.48
        : 0.12 + Math.sin(this.vizTick * 0.3 + i) * 0.03;
      const barH = Math.max(4, Math.min(h - 6, wave * h));
      const x = gap + i * (barW + gap);
      const y = h - barH - 3;

      const grad = ctx.createLinearGradient(x, y, x, h);
      grad.addColorStop(0, '#38e2ff');
      grad.addColorStop(1, '#a78bfa');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, barW, barH);
    }

    requestAnimationFrame(() => this.animateVisualizer());
  }
}
