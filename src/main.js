// Toy Foosball — Pure Vanilla JS for KaiOS (Firefox 48, D-Pad CCW/Standard, Softkeys, Auto-Kick)

import './style.css';
import { soundFX } from './audio.js';
import { createMatchState, stepMatch, triggerTeamKick } from './engine.js';
import { renderGame } from './renderer.js';

const STATS_KEY = 'toy_foosball_stats';
const DPAD_KEY = 'toy_foosball_dpad';

function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        wins: Number(parsed.wins) || 0,
        matches: Number(parsed.matches) || 0,
        streak: Number(parsed.streak) || 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { wins: 0, matches: 0, streak: 0 };
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

function loadDpadMode() {
  try {
    const saved = localStorage.getItem(DPAD_KEY);
    if (saved === 'standard' || saved === 'ccw') return saved;
  } catch {
    // ignore storage errors
  }
  // Default to 'ccw' because most KaiOS phones are portrait hardware rotated 90° CCW in landscape
  return 'ccw';
}

function saveDpadMode(mode) {
  try {
    localStorage.setItem(DPAD_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

const ICONS = {
  pawnBlue: `
    <svg class="pawn-icon" viewBox="0 0 32 36" aria-hidden="true">
      <circle cx="16" cy="9" r="6.5" fill="#2563eb" stroke="#18100c" stroke-width="2.5"/>
      <circle cx="14" cy="7.5" r="2" fill="#93c5fd"/>
      <path d="M9 32 L11 17 Q16 15 21 17 L23 32 Z" fill="#2563eb" stroke="#18100c" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="7" y="29" width="18" height="5" rx="2.5" fill="#1d4ed8" stroke="#18100c" stroke-width="2.2"/>
    </svg>
  `,
  pawnRed: `
    <svg class="pawn-icon" viewBox="0 0 32 36" aria-hidden="true">
      <circle cx="16" cy="9" r="6.5" fill="#dc2626" stroke="#18100c" stroke-width="2.5"/>
      <circle cx="14" cy="7.5" r="2" fill="#fca5a5"/>
      <path d="M9 32 L11 17 Q16 15 21 17 L23 32 Z" fill="#dc2626" stroke="#18100c" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="7" y="29" width="18" height="5" rx="2.5" fill="#b91c1c" stroke="#18100c" stroke-width="2.2"/>
    </svg>
  `,
  soundOn: `
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 9.5H8L13.5 5V19L8 14.5H4V9.5Z" fill="#fde68a" stroke="#18100c" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M16.5 8.5C17.8 9.8 17.8 14.2 16.5 15.5" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M19 6.5C21.2 9.2 21.2 14.8 19 17.5" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `,
  soundOff: `
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 9.5H8L13.5 5V19L8 14.5H4V9.5Z" fill="#cbd5e1" stroke="#18100c" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M16 9L21 15M21 9L16 15" stroke="#fca5a5" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
  `,
};

const MODES = ['1p', '2p'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const TARGETS = [3, 5, 7];

class FoosballKaiApp {
  constructor(root) {
    this.root = root;
    this.state = 'TITLE_MENU'; // TITLE_MENU | PLAYING | OPTIONS | GAME_OVER
    this.settings = {
      mode: '1p',
      difficulty: 'medium',
      targetScore: 5,
      dpadMode: loadDpadMode(), // 'ccw' (90° counter-clockwise for portrait KaiOS) | 'standard' (native landscape)
    };
    this.stats = loadStats();
    this.match = createMatchState(this.settings);
    this.lastFrame = 0;
    this.navIndex = 0;

    // Input tracking (D-Pad / Keypad + canvas drag; kicking is automatic!)
    this.keys = new Set();
    this.pointerDragActive = false;
    this.lastPointerY = 0;
    this.pointerDragVel = 0;
    this.goalBannerTimerId = null;
    this.gameOverTimerId = null;

    this.buildDOM();
    this.bindEvents();
    this.setState('TITLE_MENU');
    requestAnimationFrame((t) => this.loop(t));
  }

  /**
   * Maps physical D-Pad and keypad directional keys to logical screen directions:
   * - 'ccw': Portrait KaiOS phone held rotated 90° counter-clockwise in landscape
   *   Right -> UP, Left -> DOWN, Up -> LEFT, Down -> RIGHT (Keypad: 6 -> UP, 4 -> DOWN, 2 -> LEFT, 8 -> RIGHT)
   * - 'standard': Native landscape KaiOS device or desktop keyboard
   *   Up -> UP, Down -> DOWN, Left -> LEFT, Right -> RIGHT (Keypad: 2 -> UP, 8 -> DOWN, 4 -> LEFT, 6 -> RIGHT)
   */
  mapLogicalDir(key) {
    const isCCW = this.settings.dpadMode === 'ccw';
    if (isCCW) {
      if (key === 'ArrowRight' || key === '6') return 'UP';
      if (key === 'ArrowLeft' || key === '4') return 'DOWN';
      if (key === 'ArrowUp' || key === '2') return 'LEFT';
      if (key === 'ArrowDown' || key === '8') return 'RIGHT';
    } else {
      if (key === 'ArrowUp' || key === '2') return 'UP';
      if (key === 'ArrowDown' || key === '8') return 'DOWN';
      if (key === 'ArrowLeft' || key === '4') return 'LEFT';
      if (key === 'ArrowRight' || key === '6') return 'RIGHT';
    }
    return null;
  }

  buildDOM() {
    this.root.innerHTML = `
      <!-- 1. KaiOS Compact Top Score Header -->
      <header class="kaios-header">
        <div class="header-meta">
          <span class="sound-indicator" id="soundStatusIcon" aria-hidden="true"></span>
          <span id="modeBadge">1P</span>
        </div>

        <div class="scoreboard-strip" aria-live="polite">
          <div class="team-score">
            ${ICONS.pawnBlue}
            <span class="score-val" id="scoreBlue">0</span>
          </div>
          <div class="vs-mid">
            <span class="vs-badge">VS</span>
            <span class="goal-cap" id="targetNote">to 5</span>
          </div>
          <div class="team-score">
            <span class="score-val" id="scoreRed">0</span>
            ${ICONS.pawnRed}
          </div>
        </div>

        <div class="header-meta right">
          <span id="diffBadge">Med</span>
        </div>
      </header>

      <!-- 2. Main Table Viewport -->
      <main class="arena-stage">
        <canvas class="game-canvas" id="gameCanvas" aria-label="Toy Foosball Table"></canvas>

        <div class="goal-banner" id="goalBanner" aria-live="assertive">GOAL!</div>

        <!-- KaiOS Title Menu (Vertical D-Pad List) -->
        <section class="kaios-overlay" id="titleOverlay" role="dialog" aria-modal="true" aria-labelledby="titleHeading">
          <div class="kaios-panel">
            <div class="panel-header">
              <h1 class="panel-title" id="titleHeading">Toy Foosball</h1>
              <span class="panel-sub" id="recordLine">Auto-Kick</span>
            </div>
            <div class="kaios-list" id="titleList">
              <div role="button" tabindex="0" class="list-item primary-row" data-action="start">
                <span class="list-item-label">Start Match</span>
                <span class="list-item-value">Play &#9654;</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-action="mode">
                <span class="list-item-label">Players</span>
                <span class="list-item-value" id="valMode">&lsaquo; 1P vs CPU &rsaquo;</span>
              </div>
              <div role="button" tabindex="0" class="list-item" id="rowDifficulty" data-action="difficulty">
                <span class="list-item-label">CPU Skill</span>
                <span class="list-item-value" id="valDifficulty">&lsaquo; Medium &rsaquo;</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-action="target">
                <span class="list-item-label">First To</span>
                <span class="list-item-value" id="valTarget">&lsaquo; 5 Goals &rsaquo;</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-action="dpad">
                <span class="list-item-label">D-Pad</span>
                <span class="list-item-value" id="valDpadTitle">&lsaquo; Rotated CCW &rsaquo;</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-action="sound">
                <span class="list-item-label">Sound</span>
                <span class="list-item-value" id="valSoundTitle">&lsaquo; On &rsaquo;</span>
              </div>
            </div>
          </div>
        </section>

        <!-- KaiOS Bottom-Docked Options / Pause Sheet -->
        <section class="kaios-overlay dock-bottom hidden" id="optionsOverlay" role="dialog" aria-modal="true" aria-labelledby="optionsHeading">
          <div class="kaios-panel">
            <div class="panel-header">
              <h2 class="panel-title" id="optionsHeading">Options</h2>
              <span class="panel-sub">Paused</span>
            </div>
            <div class="kaios-list" id="optionsList">
              <div role="button" tabindex="0" class="list-item primary-row" data-opt="resume">
                <span class="list-item-label">Resume Match</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-opt="restart">
                <span class="list-item-label">Restart Match</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-opt="dpad">
                <span class="list-item-label">D-Pad Mode</span>
                <span class="list-item-value" id="valDpadOptions">Rotated CCW</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-opt="sound">
                <span class="list-item-label">Sound</span>
                <span class="list-item-value" id="valSoundOptions">On</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-opt="menu">
                <span class="list-item-label">Main Menu</span>
              </div>
            </div>
          </div>
        </section>

        <!-- KaiOS Match Over Screen -->
        <section class="kaios-overlay hidden" id="gameOverOverlay" role="dialog" aria-modal="true" aria-labelledby="winnerHeading">
          <div class="kaios-panel">
            <div class="panel-header">
              <h2 class="panel-title" id="winnerHeading">Blue Wins!</h2>
              <span class="panel-sub" id="winnerSub">Champion</span>
            </div>
            <div class="result-summary">
              <div class="result-score-line">
                <span class="score-blue-txt" id="finalBlue">5</span>
                <span>-</span>
                <span class="score-red-txt" id="finalRed">2</span>
              </div>
              <div class="result-meta-txt" id="matchSummaryLine"></div>
            </div>
            <div class="kaios-list" id="gameOverList">
              <div role="button" tabindex="0" class="list-item primary-row" data-over="again">
                <span class="list-item-label">Play Again</span>
              </div>
              <div role="button" tabindex="0" class="list-item" data-over="menu">
                <span class="list-item-label">Main Menu</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <!-- 3. Persistent KaiOS 3-Key Softkey Bar (LSK | CSK | RSK) -->
      <footer class="kaios-softkeys" role="toolbar" aria-label="Softkeys">
        <div role="button" tabindex="-1" class="softkey-btn lsk" id="btnLsk"></div>
        <div role="button" tabindex="-1" class="softkey-btn csk" id="btnCsk"></div>
        <div role="button" tabindex="-1" class="softkey-btn rsk" id="btnRsk"></div>
      </footer>
    `;

    this.el = {
      canvas: this.root.querySelector('#gameCanvas'),
      soundStatusIcon: this.root.querySelector('#soundStatusIcon'),
      modeBadge: this.root.querySelector('#modeBadge'),
      diffBadge: this.root.querySelector('#diffBadge'),
      scoreBlue: this.root.querySelector('#scoreBlue'),
      scoreRed: this.root.querySelector('#scoreRed'),
      targetNote: this.root.querySelector('#targetNote'),
      goalBanner: this.root.querySelector('#goalBanner'),
      titleOverlay: this.root.querySelector('#titleOverlay'),
      optionsOverlay: this.root.querySelector('#optionsOverlay'),
      gameOverOverlay: this.root.querySelector('#gameOverOverlay'),
      rowDifficulty: this.root.querySelector('#rowDifficulty'),
      recordLine: this.root.querySelector('#recordLine'),
      valMode: this.root.querySelector('#valMode'),
      valDifficulty: this.root.querySelector('#valDifficulty'),
      valTarget: this.root.querySelector('#valTarget'),
      valDpadTitle: this.root.querySelector('#valDpadTitle'),
      valDpadOptions: this.root.querySelector('#valDpadOptions'),
      valSoundTitle: this.root.querySelector('#valSoundTitle'),
      valSoundOptions: this.root.querySelector('#valSoundOptions'),
      winnerHeading: this.root.querySelector('#winnerHeading'),
      winnerSub: this.root.querySelector('#winnerSub'),
      finalBlue: this.root.querySelector('#finalBlue'),
      finalRed: this.root.querySelector('#finalRed'),
      matchSummaryLine: this.root.querySelector('#matchSummaryLine'),
      btnLsk: this.root.querySelector('#btnLsk'),
      btnCsk: this.root.querySelector('#btnCsk'),
      btnRsk: this.root.querySelector('#btnRsk'),
    };
  }

  bindEvents() {
    // Title Menu List Actions
    Array.from(this.root.querySelectorAll('#titleList .list-item')).forEach((item) => {
      item.addEventListener('click', () => {
        const action = item.dataset.action;
        if (action === 'start') {
          this.startNewMatch();
        } else if (action === 'mode') {
          this.cycleSetting('mode', 1);
        } else if (action === 'difficulty') {
          this.cycleSetting('difficulty', 1);
        } else if (action === 'target') {
          this.cycleSetting('target', 1);
        } else if (action === 'dpad') {
          this.toggleDpadMode();
        } else if (action === 'sound') {
          soundFX.toggleMute();
          this.syncUI();
        }
      });
    });

    // Options Sheet Actions
    Array.from(this.root.querySelectorAll('#optionsList .list-item')).forEach((item) => {
      item.addEventListener('click', () => {
        const opt = item.dataset.opt;
        if (opt === 'resume') {
          soundFX.playClick();
          this.setState('PLAYING');
        } else if (opt === 'restart') {
          this.startNewMatch();
        } else if (opt === 'dpad') {
          this.toggleDpadMode();
        } else if (opt === 'sound') {
          soundFX.toggleMute();
          this.syncUI();
        } else if (opt === 'menu') {
          soundFX.playClick();
          this.setState('TITLE_MENU');
        }
      });
    });

    // Game Over List Actions
    Array.from(this.root.querySelectorAll('#gameOverList .list-item')).forEach((item) => {
      item.addEventListener('click', () => {
        const over = item.dataset.over;
        if (over === 'again') {
          this.startNewMatch();
        } else if (over === 'menu') {
          soundFX.playClick();
          this.setState('TITLE_MENU');
        }
      });
    });

    // Softkey Bar Clicks
    this.el.btnLsk.addEventListener('click', () => this.handleSoftLeft());
    this.el.btnCsk.addEventListener('click', () => this.handleSoftCenter());
    this.el.btnRsk.addEventListener('click', () => this.handleSoftRight());

    // Direct canvas vertical drag (supports both Mouse & Touch on Firefox 48 / modern)
    const startDrag = (y) => {
      if (this.state !== 'PLAYING') return;
      this.pointerDragActive = true;
      this.lastPointerY = y;
      this.pointerDragVel = 0;
    };
    const moveDrag = (y) => {
      if (!this.pointerDragActive || this.state !== 'PLAYING') return;
      const dy = y - this.lastPointerY;
      this.lastPointerY = y;
      this.pointerDragVel = Math.max(-1.4, Math.min(1.4, dy * 0.16));
    };
    const endDrag = () => {
      this.pointerDragActive = false;
      this.pointerDragVel = 0;
    };

    this.el.canvas.addEventListener('mousedown', (e) => startDrag(e.clientY));
    window.addEventListener('mousemove', (e) => moveDrag(e.clientY));
    window.addEventListener('mouseup', endDrag);

    this.el.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches && e.touches[0]) startDrag(e.touches[0].clientY);
      },
      false
    );
    window.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches && e.touches[0]) moveDrag(e.touches[0].clientY);
      },
      false
    );
    window.addEventListener('touchend', endDrag);
    window.addEventListener('touchcancel', endDrag);

    // KaiOS Hardware Keypad & D-Pad Events
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));

    // Ensure Web Audio context is unlocked on first user interaction gesture (Firefox 48 safe)
    const unlockAudio = () => {
      soundFX.ensureContext();
      window.removeEventListener('mousedown', unlockAudio, false);
      window.removeEventListener('touchstart', unlockAudio, false);
      window.removeEventListener('keydown', unlockAudio, false);
    };
    window.addEventListener('mousedown', unlockAudio, false);
    window.addEventListener('touchstart', unlockAudio, false);
    window.addEventListener('keydown', unlockAudio, false);
  }

  toggleDpadMode() {
    soundFX.playClick();
    this.settings.dpadMode = this.settings.dpadMode === 'ccw' ? 'standard' : 'ccw';
    saveDpadMode(this.settings.dpadMode);
    this.syncUI();
  }

  cycleSetting(key, dir) {
    soundFX.playClick();
    if (key === 'mode') {
      const idx = MODES.indexOf(this.settings.mode);
      this.settings.mode = MODES[(idx + dir + MODES.length) % MODES.length];
    } else if (key === 'difficulty') {
      const idx = DIFFICULTIES.indexOf(this.settings.difficulty);
      this.settings.difficulty = DIFFICULTIES[(idx + dir + DIFFICULTIES.length) % DIFFICULTIES.length];
    } else if (key === 'target') {
      const idx = TARGETS.indexOf(this.settings.targetScore);
      this.settings.targetScore = TARGETS[(idx + dir + TARGETS.length) % TARGETS.length];
    }
    this.syncUI();
  }

  handleSoftLeft() {
    if (this.state === 'PLAYING' || this.state === 'TITLE_MENU') {
      soundFX.toggleMute();
      this.syncUI();
    }
  }

  handleSoftCenter() {
    if (this.state === 'PLAYING') {
      soundFX.playClick();
      this.setState('OPTIONS');
    } else {
      const items = this.getActiveListItems();
      const target = items[this.navIndex] || items[0];
      if (target) target.click();
    }
  }

  handleSoftRight() {
    if (this.state === 'PLAYING') {
      soundFX.playClick();
      this.setState('OPTIONS');
    } else if (this.state === 'OPTIONS') {
      soundFX.playClick();
      this.setState('PLAYING');
    } else if (this.state === 'GAME_OVER') {
      soundFX.playClick();
      this.setState('TITLE_MENU');
    }
  }

  onKeyDown(e) {
    const key = e.key;

    if (key === 'SoftLeft' || key === 'F1') {
      e.preventDefault();
      this.handleSoftLeft();
      return;
    }
    if (key === 'SoftRight' || key === 'F2') {
      e.preventDefault();
      this.handleSoftRight();
      return;
    }

    if (key === 'm' || key === 'M') {
      soundFX.toggleMute();
      this.syncUI();
      return;
    }

    if (this.state !== 'PLAYING') {
      this.handleMenuKey(e);
      return;
    }

    if (
      key === 'ArrowUp' ||
      key === 'ArrowDown' ||
      key === 'ArrowLeft' ||
      key === 'ArrowRight' ||
      key === ' '
    ) {
      e.preventDefault();
    }

    this.keys.add(key);

    // Optional manual forward kick if player presses forward direction (RIGHT) or Space
    const dir = this.mapLogicalDir(key);
    if ((dir === 'RIGHT' && this.settings.mode === '1p') || key === ' ') {
      triggerTeamKick(this.match, 'blue', 1, (ev) => this.handleEngineEvent(ev));
    }

    if (key === 'Enter' || key === '5' || key === 'p' || key === 'P' || key === 'Escape' || key === 'Backspace') {
      e.preventDefault();
      soundFX.playClick();
      this.setState('OPTIONS');
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.key);
  }

  handleMenuKey(e) {
    const key = e.key;
    const items = this.getActiveListItems();
    if (items.length === 0) return;

    const dir = this.mapLogicalDir(key);

    if (dir === 'DOWN') {
      e.preventDefault();
      soundFX.playClick();
      this.navIndex = (this.navIndex + 1) % items.length;
      this.applyMenuFocus(items);
    } else if (dir === 'UP') {
      e.preventDefault();
      soundFX.playClick();
      this.navIndex = (this.navIndex - 1 + items.length) % items.length;
      this.applyMenuFocus(items);
    } else if (dir === 'RIGHT' || dir === 'LEFT') {
      e.preventDefault();
      const focused = items[this.navIndex];
      if (!focused) return;
      const step = dir === 'RIGHT' ? 1 : -1;
      const action = focused.dataset.action;
      if (action === 'mode') this.cycleSetting('mode', step);
      else if (action === 'difficulty') this.cycleSetting('difficulty', step);
      else if (action === 'target') this.cycleSetting('target', step);
      else if (action === 'dpad') this.toggleDpadMode();
      else if (action === 'sound') {
        soundFX.toggleMute();
        this.syncUI();
      }
    } else if (key === 'Enter' || key === ' ' || key === '5') {
      e.preventDefault();
      this.handleSoftCenter();
    } else if (key === 'Escape' || key === 'Backspace') {
      e.preventDefault();
      this.handleSoftRight();
    }
  }

  getActiveListItems() {
    let container = null;
    if (this.state === 'TITLE_MENU') container = this.el.titleOverlay;
    else if (this.state === 'OPTIONS') container = this.el.optionsOverlay;
    else if (this.state === 'GAME_OVER') container = this.el.gameOverOverlay;
    if (!container) return [];
    return Array.from(container.querySelectorAll('.list-item')).filter(
      (el) => !el.classList.contains('hidden-row') && el.offsetParent !== null
    );
  }

  applyMenuFocus(items) {
    items.forEach((el, i) => {
      const isFocused = i === this.navIndex;
      el.classList.toggle('focused', isFocused);
      if (isFocused) {
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
        const list = el.parentElement;
        if (list && list.scrollHeight > list.clientHeight) {
          const elTop = el.offsetTop;
          const elBottom = elTop + el.offsetHeight;
          if (elTop < list.scrollTop) {
            list.scrollTop = elTop;
          } else if (elBottom > list.scrollTop + list.clientHeight) {
            list.scrollTop = elBottom - list.clientHeight;
          }
        }
      }
    });
  }

  clearTransientTimers() {
    if (this.goalBannerTimerId) {
      clearTimeout(this.goalBannerTimerId);
      this.goalBannerTimerId = null;
    }
    if (this.gameOverTimerId) {
      clearTimeout(this.gameOverTimerId);
      this.gameOverTimerId = null;
    }
    if (this.el && this.el.goalBanner) {
      this.el.goalBanner.classList.remove('visible');
    }
  }

  setState(nextState) {
    if (nextState !== 'PLAYING') {
      this.clearTransientTimers();
    }
    this.state = nextState;
    this.keys.clear();
    this.navIndex = 0;
    this.syncUI();

    const items = this.getActiveListItems();
    if (items.length > 0) {
      this.applyMenuFocus(items);
    }
  }

  startNewMatch() {
    this.clearTransientTimers();
    soundFX.ensureContext();
    soundFX.playWhistle();
    this.match = createMatchState(this.settings);
    this.setState('PLAYING');
  }

  handleEngineEvent(ev) {
    if (ev.type === 'wall') {
      soundFX.playWoodKnock(ev.intensity);
    } else if (ev.type === 'hit') {
      soundFX.playPlasticKick(ev.power);
    } else if (ev.type === 'whistle') {
      soundFX.playWhistle();
    } else if (ev.type === 'goal') {
      this.showGoalBanner(ev.team);
      soundFX.playGoal(ev.team === 'blue');
      this.syncUI();

      if (ev.winner) {
        if (this.settings.mode === '1p') {
          this.stats.matches += 1;
          if (ev.winner === 'blue') {
            this.stats.wins += 1;
            this.stats.streak += 1;
          } else {
            this.stats.streak = 0;
          }
          saveStats(this.stats);
        }
        if (this.gameOverTimerId) clearTimeout(this.gameOverTimerId);
        this.gameOverTimerId = setTimeout(() => {
          this.gameOverTimerId = null;
          if (this.state === 'PLAYING' && this.match.winner) {
            soundFX.playVictory(ev.winner === 'blue');
            this.setState('GAME_OVER');
          }
        }, 1450);
      }
    }
  }

  showGoalBanner(team) {
    const banner = this.el.goalBanner;
    banner.textContent = team === 'blue' ? 'BLUE GOAL!' : 'RED GOAL!';
    banner.className = `goal-banner ${team} visible`;
    if (this.goalBannerTimerId) clearTimeout(this.goalBannerTimerId);
    this.goalBannerTimerId = setTimeout(() => {
      this.goalBannerTimerId = null;
      banner.classList.remove('visible');
    }, 1350);
  }

  syncUI() {
    const muted = soundFX.isMuted();
    const diffLabel =
      this.settings.difficulty.charAt(0).toUpperCase() + this.settings.difficulty.slice(1);
    const dpadShort = this.settings.dpadMode === 'ccw' ? 'Rotated CCW' : 'Standard';

    // Top Header Scoreboard
    this.el.soundStatusIcon.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    this.el.modeBadge.textContent = this.settings.mode === '1p' ? '1P' : '2P';
    this.el.diffBadge.textContent = this.settings.mode === '1p' ? diffLabel.slice(0, 3) : 'Local';
    this.el.scoreBlue.textContent = String(this.match.scoreBlue);
    this.el.scoreRed.textContent = String(this.match.scoreRed);
    this.el.targetNote.textContent = `to ${this.settings.targetScore}`;

    // Title Menu & Options List Values
    this.el.valMode.innerHTML =
      this.settings.mode === '1p' ? '&lsaquo; 1P vs CPU &rsaquo;' : '&lsaquo; 2P Local &rsaquo;';
    this.el.valDifficulty.innerHTML = `&lsaquo; ${diffLabel} &rsaquo;`;
    this.el.rowDifficulty.classList.toggle('hidden-row', this.settings.mode !== '1p');
    this.el.valTarget.innerHTML = `&lsaquo; ${this.settings.targetScore} Goals &rsaquo;`;
    this.el.valDpadTitle.innerHTML = `&lsaquo; ${dpadShort} &rsaquo;`;
    this.el.valDpadOptions.textContent = dpadShort;
    this.el.valSoundTitle.innerHTML = muted ? '&lsaquo; Off &rsaquo;' : '&lsaquo; On &rsaquo;';
    this.el.valSoundOptions.textContent = muted ? 'Off' : 'On';

    this.el.recordLine.textContent =
      this.stats.matches > 0 ? `Wins: ${this.stats.wins}/${this.stats.matches}` : 'Auto-Kick';

    // Overlays
    this.el.titleOverlay.classList.toggle('hidden', this.state !== 'TITLE_MENU');
    this.el.optionsOverlay.classList.toggle('hidden', this.state !== 'OPTIONS');
    this.el.gameOverOverlay.classList.toggle('hidden', this.state !== 'GAME_OVER');

    if (this.state === 'GAME_OVER' && this.match.winner) {
      const blueWon = this.match.winner === 'blue';
      this.el.winnerHeading.textContent = blueWon
        ? 'Blue Wins!'
        : this.settings.mode === '1p'
        ? 'CPU Wins!'
        : 'Red Wins!';
      this.el.winnerSub.textContent = blueWon ? 'Table Champion' : 'Rematch ready';
      this.el.finalBlue.textContent = String(this.match.scoreBlue);
      this.el.finalRed.textContent = String(this.match.scoreRed);
      const secs = Math.max(1, Math.round(this.match.elapsed));
      this.el.matchSummaryLine.textContent = `${secs}s · ${this.match.totalKicks} Auto-Kicks`;
    }

    // Clamp navIndex if difficulty row became hidden
    const items = this.getActiveListItems();
    if (items.length > 0 && this.navIndex >= items.length) {
      this.navIndex = 0;
    }

    // KaiOS 3-Slot Softkey Bar Labels
    if (this.state === 'PLAYING') {
      this.el.btnLsk.textContent = muted ? 'Sound On' : 'Mute';
      this.el.btnCsk.textContent = 'PAUSE';
      this.el.btnRsk.textContent = 'Options';
    } else if (this.state === 'OPTIONS') {
      this.el.btnLsk.textContent = '';
      this.el.btnCsk.textContent = 'SELECT';
      this.el.btnRsk.textContent = 'Back';
    } else if (this.state === 'GAME_OVER') {
      this.el.btnLsk.textContent = '';
      this.el.btnCsk.textContent = 'SELECT';
      this.el.btnRsk.textContent = 'Menu';
    } else {
      this.el.btnLsk.textContent = muted ? 'Sound On' : 'Mute';
      this.el.btnCsk.textContent = 'SELECT';
      this.el.btnRsk.textContent = '';
    }
  }

  sampleInputs() {
    let blueMove = 0;
    let redMove = 0;

    // Check D-Pad & Keypad via current D-Pad rotation mapping ('ccw' vs 'standard')
    let dpadUp = false;
    let dpadDown = false;
    this.keys.forEach((key) => {
      const dir = this.mapLogicalDir(key);
      if (dir === 'UP') dpadUp = true;
      if (dir === 'DOWN') dpadDown = true;
    });

    if (this.settings.mode === '1p') {
      if (dpadUp || this.keys.has('w') || this.keys.has('W')) blueMove -= 1;
      if (dpadDown || this.keys.has('s') || this.keys.has('S')) blueMove += 1;
    } else {
      // 2P mode: W/S or keypad 1/7 for Blue, D-Pad for Red
      if (this.keys.has('w') || this.keys.has('W') || this.keys.has('1')) blueMove -= 1;
      if (this.keys.has('s') || this.keys.has('S') || this.keys.has('7')) blueMove += 1;
      if (dpadUp) redMove -= 1;
      if (dpadDown) redMove += 1;
    }

    if (Math.abs(this.pointerDragVel) > 0.01) {
      blueMove += this.pointerDragVel;
      this.pointerDragVel *= 0.65;
    }

    blueMove = Math.max(-1, Math.min(1, blueMove));
    redMove = Math.max(-1, Math.min(1, redMove));

    return { blueMove, redMove };
  }

  loop(timestamp) {
    if (!this.lastFrame) this.lastFrame = timestamp;
    const dt = (timestamp - this.lastFrame) / 1000;
    this.lastFrame = timestamp;

    try {
      if (this.state === 'PLAYING') {
        const inputs = this.sampleInputs();
        stepMatch(this.match, dt, inputs, (ev) => this.handleEngineEvent(ev));
      }

      renderGame(this.el.canvas, this.match);
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error(err);
      }
    }
    requestAnimationFrame((t) => this.loop(t));
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new FoosballKaiApp(appRoot);
}
