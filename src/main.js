// Toy Foosball — Pure Vanilla JS for KaiOS (D-Pad, Softkeys, Auto-Kick) & Web

import { soundFX } from './audio.js';
import { createMatchState, stepMatch } from './engine.js';
import { renderGame } from './renderer.js';

const STATS_KEY = 'toy_foosball_stats';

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
  arrowUp: `
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 5L20 17H4L12 5Z" fill="#ffffff" stroke="#18100c" stroke-width="2" stroke-linejoin="round"/>
    </svg>
  `,
  arrowDown: `
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 19L20 7H4L12 19Z" fill="#ffffff" stroke="#18100c" stroke-width="2" stroke-linejoin="round"/>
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
      showArrows: true,
    };
    this.stats = loadStats();
    this.match = createMatchState(this.settings);
    this.lastFrame = 0;
    this.navIndex = 0;

    // Input tracking (Up/Down only; kicking is automatic!)
    this.keys = new Set();
    this.touchBlueDir = 0;
    this.touchRedDir = 0;
    this.pointerDragActive = false;
    this.lastPointerY = 0;
    this.pointerDragVel = 0;

    this.buildDOM();
    this.bindEvents();
    this.setState('TITLE_MENU');
    requestAnimationFrame((t) => this.loop(t));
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

        <!-- Up & Down Controls (Auto-kick enabled, no kick button) -->
        <div class="rod-pad left" id="bluePad">
          <button type="button" class="arrow-btn" id="btnBlueUp" aria-label="Move Blue Rods Up">${ICONS.arrowUp}</button>
          <button type="button" class="arrow-btn" id="btnBlueDown" aria-label="Move Blue Rods Down">${ICONS.arrowDown}</button>
        </div>

        <div class="rod-pad right hidden" id="redPad">
          <button type="button" class="arrow-btn red-pad-btn" id="btnRedUp" aria-label="Move Red Rods Up">${ICONS.arrowUp}</button>
          <button type="button" class="arrow-btn red-pad-btn" id="btnRedDown" aria-label="Move Red Rods Down">${ICONS.arrowDown}</button>
        </div>

        <div class="goal-banner" id="goalBanner" aria-live="assertive">GOAL!</div>

        <!-- KaiOS Title Menu (Vertical D-Pad List) -->
        <section class="kaios-overlay" id="titleOverlay" role="dialog" aria-modal="true" aria-labelledby="titleHeading">
          <div class="kaios-panel">
            <div class="panel-header">
              <h1 class="panel-title" id="titleHeading">Toy Foosball</h1>
              <span class="panel-sub" id="recordLine">Auto-Kick</span>
            </div>
            <div class="kaios-list" id="titleList">
              <button type="button" class="list-item primary-row" data-action="start">
                <span class="list-item-label">Start Match</span>
                <span class="list-item-value">Play &#9654;</span>
              </button>
              <button type="button" class="list-item" data-action="mode">
                <span class="list-item-label">Players</span>
                <span class="list-item-value" id="valMode">&lsaquo; 1P vs CPU &rsaquo;</span>
              </button>
              <button type="button" class="list-item" id="rowDifficulty" data-action="difficulty">
                <span class="list-item-label">CPU Skill</span>
                <span class="list-item-value" id="valDifficulty">&lsaquo; Medium &rsaquo;</span>
              </button>
              <button type="button" class="list-item" data-action="target">
                <span class="list-item-label">First To</span>
                <span class="list-item-value" id="valTarget">&lsaquo; 5 Goals &rsaquo;</span>
              </button>
              <button type="button" class="list-item" data-action="sound">
                <span class="list-item-label">Sound</span>
                <span class="list-item-value" id="valSoundTitle">&lsaquo; On &rsaquo;</span>
              </button>
              <button type="button" class="list-item" data-action="arrows">
                <span class="list-item-label">Touch Arrows</span>
                <span class="list-item-value" id="valArrowsTitle">&lsaquo; On &rsaquo;</span>
              </button>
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
              <button type="button" class="list-item primary-row" data-opt="resume">
                <span class="list-item-label">Resume Match</span>
              </button>
              <button type="button" class="list-item" data-opt="restart">
                <span class="list-item-label">Restart Match</span>
              </button>
              <button type="button" class="list-item" data-opt="arrows">
                <span class="list-item-label">Touch Arrows</span>
                <span class="list-item-value" id="valArrowsOptions">On</span>
              </button>
              <button type="button" class="list-item" data-opt="sound">
                <span class="list-item-label">Sound</span>
                <span class="list-item-value" id="valSoundOptions">On</span>
              </button>
              <button type="button" class="list-item" data-opt="menu">
                <span class="list-item-label">Main Menu</span>
              </button>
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
              <button type="button" class="list-item primary-row" data-over="again">
                <span class="list-item-label">Play Again</span>
              </button>
              <button type="button" class="list-item" data-over="menu">
                <span class="list-item-label">Main Menu</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <!-- 3. Persistent KaiOS 3-Key Softkey Bar (LSK | CSK | RSK) -->
      <footer class="kaios-softkeys" role="toolbar" aria-label="Softkeys">
        <button type="button" class="softkey-btn lsk" id="btnLsk"></button>
        <button type="button" class="softkey-btn csk" id="btnCsk"></button>
        <button type="button" class="softkey-btn rsk" id="btnRsk"></button>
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
      btnBlueUp: this.root.querySelector('#btnBlueUp'),
      btnBlueDown: this.root.querySelector('#btnBlueDown'),
      btnRedUp: this.root.querySelector('#btnRedUp'),
      btnRedDown: this.root.querySelector('#btnRedDown'),
      bluePad: this.root.querySelector('#bluePad'),
      redPad: this.root.querySelector('#redPad'),
      goalBanner: this.root.querySelector('#goalBanner'),
      titleOverlay: this.root.querySelector('#titleOverlay'),
      optionsOverlay: this.root.querySelector('#optionsOverlay'),
      gameOverOverlay: this.root.querySelector('#gameOverOverlay'),
      rowDifficulty: this.root.querySelector('#rowDifficulty'),
      recordLine: this.root.querySelector('#recordLine'),
      valMode: this.root.querySelector('#valMode'),
      valDifficulty: this.root.querySelector('#valDifficulty'),
      valTarget: this.root.querySelector('#valTarget'),
      valSoundTitle: this.root.querySelector('#valSoundTitle'),
      valSoundOptions: this.root.querySelector('#valSoundOptions'),
      valArrowsTitle: this.root.querySelector('#valArrowsTitle'),
      valArrowsOptions: this.root.querySelector('#valArrowsOptions'),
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
    this.root.querySelectorAll('#titleList .list-item').forEach((item) => {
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
        } else if (action === 'sound') {
          soundFX.toggleMute();
          this.syncUI();
        } else if (action === 'arrows') {
          soundFX.playClick();
          this.settings.showArrows = !this.settings.showArrows;
          this.syncUI();
        }
      });
    });

    // Options Sheet Actions
    this.root.querySelectorAll('#optionsList .list-item').forEach((item) => {
      item.addEventListener('click', () => {
        const opt = item.dataset.opt;
        if (opt === 'resume') {
          soundFX.playClick();
          this.setState('PLAYING');
        } else if (opt === 'restart') {
          this.startNewMatch();
        } else if (opt === 'arrows') {
          soundFX.playClick();
          this.settings.showArrows = !this.settings.showArrows;
          this.syncUI();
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
    this.root.querySelectorAll('#gameOverList .list-item').forEach((item) => {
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

    // Softkey Bar Clicks (mirroring KaiOS hardware LSK / CSK / RSK)
    this.el.btnLsk.addEventListener('click', () => this.handleSoftLeft());
    this.el.btnCsk.addEventListener('click', () => this.handleSoftCenter());
    this.el.btnRsk.addEventListener('click', () => this.handleSoftRight());

    // Holdable Up / Down Buttons
    const bindHoldBtn = (el, onChange) => {
      const start = (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        onChange(true);
      };
      const end = (e) => {
        if (e) e.preventDefault();
        el.classList.remove('pressed');
        onChange(false);
      };
      el.addEventListener('pointerdown', start);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('pointerleave', end);
    };

    bindHoldBtn(this.el.btnBlueUp, (down) => {
      this.touchBlueDir = down ? -1 : this.touchBlueDir === -1 ? 0 : this.touchBlueDir;
    });
    bindHoldBtn(this.el.btnBlueDown, (down) => {
      this.touchBlueDir = down ? 1 : this.touchBlueDir === 1 ? 0 : this.touchBlueDir;
    });
    bindHoldBtn(this.el.btnRedUp, (down) => {
      this.touchRedDir = down ? -1 : this.touchRedDir === -1 ? 0 : this.touchRedDir;
    });
    bindHoldBtn(this.el.btnRedDown, (down) => {
      this.touchRedDir = down ? 1 : this.touchRedDir === 1 ? 0 : this.touchRedDir;
    });

    // Direct canvas vertical drag for touch/mouse convenience
    this.el.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'PLAYING') return;
      this.pointerDragActive = true;
      this.lastPointerY = e.clientY;
      this.pointerDragVel = 0;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.pointerDragActive || this.state !== 'PLAYING') return;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerY = e.clientY;
      this.pointerDragVel = Math.max(-1.4, Math.min(1.4, dy * 0.16));
    });
    window.addEventListener('pointerup', () => {
      this.pointerDragActive = false;
      this.pointerDragVel = 0;
    });
    window.addEventListener('pointercancel', () => {
      this.pointerDragActive = false;
      this.pointerDragVel = 0;
    });

    // KaiOS Hardware Keypad & D-Pad Events
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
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
    if (this.state === 'PLAYING') {
      soundFX.toggleMute();
      this.syncUI();
    } else if (this.state === 'TITLE_MENU') {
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

    // KaiOS Softkeys (also F1/F2 for desktop keyboard testing)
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

    if (key === 'ArrowUp' || key === 'ArrowDown' || key === ' ') {
      e.preventDefault();
    }

    this.keys.add(key);

    // Center Softkey (Enter / 5) or P/Escape opens Options/Pause during gameplay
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

    if (key === 'ArrowDown' || key === '8') {
      e.preventDefault();
      soundFX.playClick();
      this.navIndex = (this.navIndex + 1) % items.length;
      this.applyMenuFocus(items);
    } else if (key === 'ArrowUp' || key === '2') {
      e.preventDefault();
      soundFX.playClick();
      this.navIndex = (this.navIndex - 1 + items.length) % items.length;
      this.applyMenuFocus(items);
    } else if (key === 'ArrowRight' || key === '6' || key === 'ArrowLeft' || key === '4') {
      e.preventDefault();
      const focused = items[this.navIndex];
      if (!focused) return;
      const dir = key === 'ArrowRight' || key === '6' ? 1 : -1;
      const action = focused.dataset.action;
      if (action === 'mode') this.cycleSetting('mode', dir);
      else if (action === 'difficulty') this.cycleSetting('difficulty', dir);
      else if (action === 'target') this.cycleSetting('target', dir);
      else if (action === 'sound') {
        soundFX.toggleMute();
        this.syncUI();
      } else if (action === 'arrows') {
        soundFX.playClick();
        this.settings.showArrows = !this.settings.showArrows;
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
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  setState(nextState) {
    this.state = nextState;
    this.keys.clear();
    this.touchBlueDir = 0;
    this.touchRedDir = 0;
    this.navIndex = 0;
    this.syncUI();

    const items = this.getActiveListItems();
    if (items.length > 0) {
      this.applyMenuFocus(items);
    }
  }

  startNewMatch() {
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
        setTimeout(() => {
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
    setTimeout(() => {
      banner.classList.remove('visible');
    }, 1350);
  }

  syncUI() {
    const muted = soundFX.isMuted();
    const diffLabel =
      this.settings.difficulty.charAt(0).toUpperCase() + this.settings.difficulty.slice(1);

    // Top Header Scoreboard
    this.el.soundStatusIcon.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    this.el.modeBadge.textContent = this.settings.mode === '1p' ? '1P' : '2P';
    this.el.diffBadge.textContent = this.settings.mode === '1p' ? diffLabel.slice(0, 3) : 'Local';
    this.el.scoreBlue.textContent = String(this.match.scoreBlue);
    this.el.scoreRed.textContent = String(this.match.scoreRed);
    this.el.targetNote.textContent = `to ${this.settings.targetScore}`;

    // Up/Down pads visibility (only when enabled & not in Title Menu)
    const showPad = this.settings.showArrows && this.state !== 'TITLE_MENU';
    this.el.bluePad.classList.toggle('hidden', !showPad);
    this.el.redPad.classList.toggle('hidden', !showPad || this.settings.mode !== '2p');

    // Title Menu List Values
    this.el.valMode.innerHTML =
      this.settings.mode === '1p' ? '&lsaquo; 1P vs CPU &rsaquo;' : '&lsaquo; 2P Local &rsaquo;';
    this.el.valDifficulty.innerHTML = `&lsaquo; ${diffLabel} &rsaquo;`;
    this.el.rowDifficulty.classList.toggle('hidden-row', this.settings.mode !== '1p');
    this.el.valTarget.innerHTML = `&lsaquo; ${this.settings.targetScore} Goals &rsaquo;`;
    this.el.valSoundTitle.innerHTML = muted ? '&lsaquo; Off &rsaquo;' : '&lsaquo; On &rsaquo;';
    this.el.valSoundOptions.textContent = muted ? 'Off' : 'On';
    this.el.valArrowsTitle.innerHTML = this.settings.showArrows ? '&lsaquo; On &rsaquo;' : '&lsaquo; Off &rsaquo;';
    this.el.valArrowsOptions.textContent = this.settings.showArrows ? 'On' : 'Off';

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

    // Authentic KaiOS 3-Slot Softkey Bar Labels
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
    let blueMove = this.touchBlueDir;
    let redMove = this.touchRedDir;

    if (this.settings.mode === '1p') {
      if (this.keys.has('ArrowUp') || this.keys.has('w') || this.keys.has('W') || this.keys.has('2')) {
        blueMove -= 1;
      }
      if (this.keys.has('ArrowDown') || this.keys.has('s') || this.keys.has('S') || this.keys.has('8')) {
        blueMove += 1;
      }
    } else {
      if (this.keys.has('w') || this.keys.has('W') || this.keys.has('2')) blueMove -= 1;
      if (this.keys.has('s') || this.keys.has('S') || this.keys.has('8')) blueMove += 1;
      if (this.keys.has('ArrowUp')) redMove -= 1;
      if (this.keys.has('ArrowDown')) redMove += 1;
    }

    if (Math.abs(this.pointerDragVel) > 0.01) {
      blueMove += this.pointerDragVel;
      this.pointerDragVel *= 0.65;
    }

    blueMove = Math.max(-1, Math.min(1, blueMove));
    redMove = Math.max(-1, Math.min(1, redMove));

    this.el.btnBlueUp.classList.toggle('pressed', blueMove < -0.15);
    this.el.btnBlueDown.classList.toggle('pressed', blueMove > 0.15);
    if (this.settings.mode === '2p') {
      this.el.btnRedUp.classList.toggle('pressed', redMove < -0.15);
      this.el.btnRedDown.classList.toggle('pressed', redMove > 0.15);
    }

    return { blueMove, redMove };
  }

  loop(timestamp) {
    if (!this.lastFrame) this.lastFrame = timestamp;
    const dt = (timestamp - this.lastFrame) / 1000;
    this.lastFrame = timestamp;

    if (this.state === 'PLAYING') {
      const inputs = this.sampleInputs();
      stepMatch(this.match, dt, inputs, (ev) => this.handleEngineEvent(ev));
    }

    renderGame(this.el.canvas, this.match);
    requestAnimationFrame((t) => this.loop(t));
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new FoosballKaiApp(appRoot);
}
