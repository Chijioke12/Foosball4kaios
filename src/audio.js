// Pre-compiled OGG Vorbis audio playback with Web Audio API decoding & HTMLAudioElement fallback
// Optimized for KaiOS Firefox 48 (uses XHR arraybuffer + callback decodeAudioData for app:// support).

const MUTE_KEY = 'toy_foosball_muted';

const AUDIO_FILES = {
  click: './audio/click.ogg',
  knock: './audio/knock.ogg',
  kick: './audio/kick.ogg',
  whistle: './audio/whistle.ogg',
  goalBlue: './audio/goal-blue.ogg',
  goalRed: './audio/goal-red.ogg',
  victory: './audio/victory.ogg',
  defeat: './audio/defeat.ogg',
};

class SoundFX {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.rawBytes = {};
    this.loadingStarted = false;
    this.htmlPools = {};
    this.muted = false;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
    this.preloadAll();
  }

  preloadAll() {
    if (this.loadingStarted) return;
    this.loadingStarted = true;

    const keys = Object.keys(AUDIO_FILES);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const url = AUDIO_FILES[key];
      this.loadArrayBuffer(key, url);
    }
  }

  loadArrayBuffer(key, url) {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => {
        if ((xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300)) && xhr.response) {
          this.rawBytes[key] = xhr.response;
          if (this.ctx) {
            this.decodeKey(key);
          }
        }
      };
      xhr.onerror = () => {};
      xhr.send();
    } catch {
      // fallback to HTMLAudioElement on play
    }
  }

  decodeKey(key) {
    if (!this.ctx || this.buffers[key] || !this.rawBytes[key]) return;
    try {
      const copy = this.rawBytes[key].slice(0);
      this.ctx.decodeAudioData(
        copy,
        (decoded) => {
          this.buffers[key] = decoded;
        },
        () => {}
      );
    } catch {
      // ignore decode error
    }
  }

  ensureContext() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        const keys = Object.keys(this.rawBytes);
        for (let i = 0; i < keys.length; i++) {
          this.decodeKey(keys[i]);
        }
      }
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    } catch {
      return null;
    }
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (!this.muted) {
      this.ensureContext();
      this.playClick();
    }
    return this.muted;
  }

  playBuffer(key, volume = 0.85, rate = 1) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const buf = ctx ? this.buffers[key] : null;

    if (ctx && buf && ctx.state === 'running') {
      try {
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = buf;
        src.playbackRate.value = rate;
        gain.gain.value = Math.max(0.05, Math.min(1, volume));
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(0);
        return;
      } catch {
        // fall through to HTMLAudio fallback
      }
    }

    // Fallback: lightweight pooled HTMLAudioElement for instant OGG playback
    this.playHtmlFallback(key, volume);
  }

  playHtmlFallback(key, volume) {
    try {
      const url = AUDIO_FILES[key];
      if (!url) return;
      if (!this.htmlPools[key]) {
        this.htmlPools[key] = [new Audio(url), new Audio(url)];
      }
      const pool = this.htmlPools[key];
      let chosen = pool[0];
      for (let i = 0; i < pool.length; i++) {
        if (pool[i].paused || pool[i].ended) {
          chosen = pool[i];
          break;
        }
      }
      chosen.volume = Math.max(0.05, Math.min(1, volume));
      chosen.currentTime = 0;
      const playPromise = chosen.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } catch {
      // ignore audio errors
    }
  }

  playClick() {
    this.playBuffer('click', 0.55, 1);
  }

  playWoodKnock(intensity = 0.7) {
    const vol = Math.min(0.9, Math.max(0.25, 0.3 + intensity * 0.55));
    const rate = 0.94 + intensity * 0.14;
    this.playBuffer('knock', vol, rate);
  }

  playPlasticKick(power = 0.8) {
    const vol = Math.min(0.95, Math.max(0.35, 0.4 + power * 0.5));
    const rate = 0.92 + power * 0.18;
    this.playBuffer('kick', vol, rate);
  }

  playWhistle() {
    this.playBuffer('whistle', 0.68, 1);
  }

  playGoal(isBlueGoal) {
    this.playBuffer(isBlueGoal ? 'goalBlue' : 'goalRed', 0.82, 1);
  }

  playVictory(won) {
    this.playBuffer(won ? 'victory' : 'defeat', 0.85, 1);
  }
}

export const soundFX = new SoundFX();
