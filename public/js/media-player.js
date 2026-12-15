// MP3 / Video Media Player + Built-in Web Audio Ambient Synthesizer & Visualizer

const BUILTIN_TRACKS = [
  {
    id: 'synth-lofi',
    title: 'Chill Mirror Lo-Fi (內建)',
    sub: 'Web Audio 溫暖和弦氛圍',
    kind: 'synth',
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ],
    tempoMs: 2600,
  },
  {
    id: 'synth-morning',
    title: 'Morning Glass Breeze (內建)',
    sub: '晨間清亮鋼琴音景',
    kind: 'synth',
    chords: [
      [293.66, 369.99, 440.0, 554.37], // Dmaj7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 277.18, 329.63, 392.0],  // A7
    ],
    tempoMs: 2200,
  },
  {
    id: 'synth-cyber',
    title: 'Neon Reflection Pad (內建)',
    sub: '未來感低頻電子氛圍',
    kind: 'synth',
    chords: [
      [164.81, 246.94, 329.63, 392.0],
      [146.83, 220.0, 293.66, 349.23],
      [130.81, 196.0, 261.63, 329.63],
      [146.83, 220.0, 293.66, 369.99],
    ],
    tempoMs: 3000,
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
    this.volume = parseFloat(volumeEl.value || '0.6');

    this.audioEl = new Audio();
    this.audioEl.volume = this.volume;
    this.videoEl.volume = this.volume;
    this.audioEl.addEventListener('ended', () => this.next());
    this.videoEl.addEventListener('ended', () => this.next());

    this.audioCtx = null;
    this.masterGain = null;
    this.synthTimer = null;
    this.chordStep = 0;
    this.vizTick = 0;

    this.updateTrackUI();
    this.animateVisualizer();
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
    this.volume = Math.max(0, Math.min(1, parseFloat(val)));
    this.audioEl.volume = this.volume;
    this.videoEl.volume = this.volume;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.14, this.audioCtx.currentTime, 0.05);
    }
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

    // Built-in Web Audio ambient synth
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.volume * 0.14;
      this.masterGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }

    this.chordStep = 0;
    const playChord = () => {
      if (!this.isPlaying) return;
      const freqs = track.chords[this.chordStep % track.chords.length];
      this.chordStep++;
      const now = this.audioCtx.currentTime;
      freqs.forEach((freq, idx) => {
        const osc = this.audioCtx.createOscillator();
        const env = this.audioCtx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        env.gain.setValueAtTime(0.001, now);
        env.gain.exponentialRampToValueAtTime(0.26, now + 0.35);
        env.gain.exponentialRampToValueAtTime(0.001, now + track.tempoMs / 1000);
        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + track.tempoMs / 1000 + 0.08);
      });
    };

    playChord();
    this.synthTimer = setInterval(playChord, track.tempoMs);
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
    this.playBtn.textContent = this.isPlaying ? '⏸' : '▶';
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
