// Core Foosball table geometry, physics simulation, and AI opponent

export const TABLE = {
  worldW: 936,
  worldH: 548,
  frameX: 18,
  frameY: 24,
  frameW: 900,
  frameH: 500,
  pitchX: 62,
  pitchY: 56,
  pitchW: 812,
  pitchH: 436,
  goalDepth: 32,
  goalHalfH: 84,
  ballRadius: 17,
  playerWidth: 24,
  playerHeight: 40,
  rodRadius: 6,
};

export const ROD_SPECS = [
  { id: 'b_gk', team: 'blue', role: 'GK', count: 1, xNorm: 0.06, spacing: 0 },
  { id: 'b_def', team: 'blue', role: 'DEF', count: 2, xNorm: 0.185, spacing: 152 },
  { id: 'r_fwd', team: 'red', role: 'FWD', count: 3, xNorm: 0.31, spacing: 114 },
  { id: 'b_mid', team: 'blue', role: 'MID', count: 5, xNorm: 0.435, spacing: 82 },
  { id: 'r_mid', team: 'red', role: 'MID', count: 5, xNorm: 0.565, spacing: 82 },
  { id: 'b_fwd', team: 'blue', role: 'FWD', count: 3, xNorm: 0.69, spacing: 114 },
  { id: 'r_def', team: 'red', role: 'DEF', count: 2, xNorm: 0.815, spacing: 152 },
  { id: 'r_gk', team: 'red', role: 'GK', count: 1, xNorm: 0.94, spacing: 0 },
];

export const DIFFICULTIES = {
  easy: {
    label: 'Easy',
    aiSpeed: 165,
    reactionDeadzone: 18,
    kickChance: 0.55,
    kickCooldown: 0.55,
    aimJitter: 28,
    predictFactor: 0.15,
  },
  medium: {
    label: 'Medium',
    aiSpeed: 235,
    reactionDeadzone: 12,
    kickChance: 0.75,
    kickCooldown: 0.42,
    aimJitter: 15,
    predictFactor: 0.35,
  },
  hard: {
    label: 'Hard',
    aiSpeed: 270,
    reactionDeadzone: 9,
    kickChance: 0.84,
    kickCooldown: 0.36,
    aimJitter: 11,
    predictFactor: 0.42,
  },
};

export function createMatchState({ targetScore = 5, difficulty = 'medium', mode = '1p' } = {}) {
  const pitchCenterY = TABLE.pitchY + TABLE.pitchH / 2;
  const rods = ROD_SPECS.map((spec, idx) => {
    const span = (spec.count - 1) * spec.spacing;
    const halfPitch = TABLE.pitchH / 2;
    const margin = 20;
    const maxOffset = Math.max(24, halfPitch - margin - span / 2);
    return {
      ...spec,
      x: TABLE.pitchX + spec.xNorm * TABLE.pitchW,
      offsetY: 0,
      vy: 0,
      maxOffset,
      kickTimer: 0, // > 0 when actively kicking
      kickCooldown: 0,
      kickAngle: 0, // -1 (back) to +1 (forward kick)
      lastDir: spec.team === 'blue' ? 1 : -1,
      aiSeed: idx * 1.73 + 0.5,
    };
  });

  return {
    targetScore,
    difficulty,
    mode, // '1p' or '2p'
    scoreBlue: 0,
    scoreRed: 0,
    rods,
    ball: {
      x: TABLE.pitchX + TABLE.pitchW / 2,
      y: pitchCenterY,
      vx: 0,
      vy: 0,
      spin: 0,
      rot: 0,
      stuckTimer: 0,
      rodStuckTimer: 0,
      waitingKickoff: true,
      kickoffCountdown: 0.65,
      kickoffTeam: 'blue',
    },
    particles: [],
    kickArcs: [],
    goalBannerTimer: 0,
    goalLastTeam: null,
    winner: null,
    elapsed: 0,
    totalKicks: 0,
  };
}

export function getPlayerPositions(rod) {
  const centerY = TABLE.pitchY + TABLE.pitchH / 2 + rod.offsetY;
  const span = (rod.count - 1) * rod.spacing;
  const startY = centerY - span / 2;
  const list = [];
  for (let i = 0; i < rod.count; i++) {
    list.push({ x: rod.x, y: startY + i * rod.spacing });
  }
  return list;
}

export function launchKickoff(match, onEvent) {
  const b = match.ball;
  if (!b.waitingKickoff) return false;
  b.waitingKickoff = false;
  b.x = TABLE.pitchX + TABLE.pitchW / 2;
  b.y = TABLE.pitchY + TABLE.pitchH / 2;
  const dirX = b.kickoffTeam === 'blue' ? -1 : 1;
  const angle = (Math.random() - 0.5) * 0.9;
  const speed = 340;
  b.vx = Math.cos(angle) * speed * dirX;
  b.vy = Math.sin(angle) * speed;
  b.stuckTimer = 0;
  b.rodStuckTimer = 0;
  if (onEvent) onEvent({ type: 'whistle' });
  return true;
}

export function triggerTeamKick(match, team, direction = 1, onEvent) {
  let triggered = false;
  for (const rod of match.rods) {
    if (rod.team !== team) continue;
    if (rod.kickCooldown <= 0) {
      rod.kickTimer = 0.22;
      rod.kickCooldown = 0.18;
      rod.kickAngle = direction * 0.55;
      rod.manualBoost = true;
      rod.lastDir = direction;
      triggered = true;
    }
  }
  if (triggered) {
    match.totalKicks += 1;
    if (onEvent) onEvent({ type: 'kick_swing', team });
  }
  return triggered;
}

function spawnParticles(match, x, y, color, count = 12, speed = 220) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const s = speed * (0.45 + Math.random() * 0.75);
    match.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      size: 4 + Math.random() * 5,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
    });
  }
}

export function stepMatch(match, dt, inputs, onEvent) {
  const clampedDt = Math.min(dt, 0.033);
  match.elapsed += clampedDt;

  // Update particles & kick arcs
  for (let i = match.particles.length - 1; i >= 0; i--) {
    const p = match.particles[i];
    p.x += p.vx * clampedDt;
    p.y += p.vy * clampedDt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= clampedDt;
    if (p.life <= 0) match.particles.splice(i, 1);
  }
  for (let i = match.kickArcs.length - 1; i >= 0; i--) {
    match.kickArcs[i].life -= clampedDt;
    if (match.kickArcs[i].life <= 0) match.kickArcs.splice(i, 1);
  }

  // Handle goal celebration pause
  if (match.goalBannerTimer > 0) {
    match.goalBannerTimer -= clampedDt;
    if (match.goalBannerTimer <= 0 && !match.winner) {
      resetAfterGoal(match, onEvent);
    }
    return;
  }

  if (match.winner) return;

  // 1. Update Blue & Red rods
  const playerMoveSpeed = 415;
  const aiCfg = DIFFICULTIES[match.difficulty] || DIFFICULTIES.medium;
  const ball = match.ball;

  // Auto-kickoff countdown (or immediate launch when player moves)
  if (ball.waitingKickoff) {
    ball.kickoffCountdown = Math.max(0, (ball.kickoffCountdown || 0) - clampedDt);
    if (ball.kickoffCountdown <= 0 || inputs.blueMove !== 0 || inputs.redMove !== 0) {
      launchKickoff(match, onEvent);
    }
  }

  for (const rod of match.rods) {
    if (rod.kickCooldown > 0) rod.kickCooldown = Math.max(0, rod.kickCooldown - clampedDt);
    if (rod.kickTimer > 0) {
      rod.kickTimer = Math.max(0, rod.kickTimer - clampedDt);
      const progress = 1 - rod.kickTimer / 0.22;
      // Snappy forward swing then recoil
      rod.kickAngle = Math.sin(Math.min(1, progress + 0.15) * Math.PI) * rod.lastDir;
      if (rod.kickTimer <= 0) {
        rod.manualBoost = false;
      }
    } else {
      rod.kickAngle *= 0.8;
      rod.manualBoost = false;
    }

    const forwardDir = rod.team === 'blue' ? 1 : -1;
    let moveAxis = 0;

    if (rod.team === 'blue') {
      moveAxis = inputs.blueMove || 0;
      const rodSpeed = playerMoveSpeed * (0.76 + 0.24 * (rod.maxOffset / 130));
      rod.vy = moveAxis * rodSpeed;
    } else if (match.mode === '2p') {
      moveAxis = inputs.redMove || 0;
      const rodSpeed = playerMoveSpeed * (0.76 + 0.24 * (rod.maxOffset / 130));
      rod.vy = moveAxis * rodSpeed;
    } else {
      // AI controls Red rods
      const aiAction = computeAiRodAction(match, rod, aiCfg);
      rod.vy = aiAction.vy;
      if (aiAction.shouldKick && rod.kickCooldown <= 0) {
        rod.kickTimer = 0.22;
        rod.kickCooldown = aiCfg.kickCooldown || 0.4;
        rod.kickAngle = -0.5;
        rod.lastDir = -1;
      }
    }

    rod.offsetY += rod.vy * clampedDt;
    if (rod.offsetY < -rod.maxOffset) {
      rod.offsetY = -rod.maxOffset;
      rod.vy = 0;
    } else if (rod.offsetY > rod.maxOffset) {
      rod.offsetY = rod.maxOffset;
      rod.vy = 0;
    }

    // Predictive automatic kicking for human-controlled rods when ball approaches strike zone
    if (!ball.waitingKickoff && (rod.team === 'blue' || match.mode === '2p')) {
      if (rod.kickCooldown <= 0) {
        const players = getPlayerPositions(rod);
        const relX = (ball.x - rod.x) * forwardDir;
        const approachingFront = ball.vx * forwardDir < 40 && relX > 0 && relX <= 42;
        const inFrontZone = relX >= -6 && relX <= 30;
        const isFriendlyPassThrough = relX < 2 && ball.vx * forwardDir > 120;
        if (!isFriendlyPassThrough && (approachingFront || inFrontZone)) {
          for (const p of players) {
            if (Math.abs(ball.y - p.y) < 30) {
              rod.kickTimer = 0.22;
              rod.kickCooldown = 0.18;
              rod.kickAngle = forwardDir * 0.55;
              rod.lastDir = forwardDir;
              match.totalKicks += 1;
              break;
            }
          }
        }
      }
    }
  }

  // If still waiting for kickoff, keep ball centered
  if (ball.waitingKickoff) return;

  // 2. Sub-stepped ball physics for zero tunneling through players
  const subSteps = 3;
  const subDt = clampedDt / subSteps;

  for (let step = 0; step < subSteps; step++) {
    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;

    // Gentle felt rolling friction
    const friction = Math.pow(0.992, subDt * 60);
    ball.vx *= friction;
    ball.vy *= friction;

    // Spin curve slightly
    ball.rot += Math.hypot(ball.vx, ball.vy) * subDt * 0.045;

    // Corner slopes gently guide slow balls away from dead corners
    const cornerZone = 42;
    const pitchLeft = TABLE.pitchX;
    const pitchRight = TABLE.pitchX + TABLE.pitchW;
    const minX = pitchLeft + TABLE.ballRadius;
    const maxX = pitchRight - TABLE.ballRadius;
    const minY = TABLE.pitchY + TABLE.ballRadius;
    const maxY = TABLE.pitchY + TABLE.pitchH - TABLE.ballRadius;
    const goalTop = TABLE.pitchY + TABLE.pitchH / 2 - TABLE.goalHalfH + TABLE.ballRadius * 0.35;
    const goalBottom = TABLE.pitchY + TABLE.pitchH / 2 + TABLE.goalHalfH - TABLE.ballRadius * 0.35;

    if (ball.x < pitchLeft + cornerZone || ball.x > pitchRight - cornerZone) {
      if (ball.y < TABLE.pitchY + cornerZone) {
        ball.vy += 120 * subDt;
        ball.vx += (ball.x < pitchLeft + TABLE.pitchW / 2 ? 90 : -90) * subDt;
      } else if (ball.y > TABLE.pitchY + TABLE.pitchH - cornerZone) {
        ball.vy -= 120 * subDt;
        ball.vx += (ball.x < pitchLeft + TABLE.pitchW / 2 ? 90 : -90) * subDt;
      }
    }

    // Top and bottom rail bounces
    if (ball.y < minY) {
      ball.y = minY;
      const impact = Math.abs(ball.vy);
      ball.vy = Math.abs(ball.vy) * 0.86;
      if (impact > 45 && onEvent) onEvent({ type: 'wall', intensity: Math.min(1, impact / 450) });
    } else if (ball.y > maxY) {
      ball.y = maxY;
      const impact = Math.abs(ball.vy);
      ball.vy = -Math.abs(ball.vy) * 0.86;
      if (impact > 45 && onEvent) onEvent({ type: 'wall', intensity: Math.min(1, impact / 450) });
    }

    // Left / Right rail bounces & goal pocket physics
    const inGoalMouthY = ball.y > goalTop && ball.y < goalBottom;

    if (ball.x < minX) {
      if (ball.x < pitchLeft) {
        // Already inside left goal pocket: keep inside pocket Y bounds and score!
        if (ball.y < goalTop) {
          ball.y = goalTop;
          ball.vy = Math.abs(ball.vy) * 0.7;
        } else if (ball.y > goalBottom) {
          ball.y = goalBottom;
          ball.vy = -Math.abs(ball.vy) * 0.7;
        }
        if (ball.x < pitchLeft - TABLE.ballRadius * 0.45) {
          handleGoal(match, 'red', onEvent);
          return;
        }
      } else if (!inGoalMouthY) {
        ball.x = minX;
        const impact = Math.abs(ball.vx);
        ball.vx = Math.abs(ball.vx) * 0.84;
        if (impact > 45 && onEvent) onEvent({ type: 'wall', intensity: Math.min(1, impact / 450) });
      }
    } else if (ball.x > maxX) {
      if (ball.x > pitchRight) {
        // Already inside right goal pocket: keep inside pocket Y bounds and score!
        if (ball.y < goalTop) {
          ball.y = goalTop;
          ball.vy = Math.abs(ball.vy) * 0.7;
        } else if (ball.y > goalBottom) {
          ball.y = goalBottom;
          ball.vy = -Math.abs(ball.vy) * 0.7;
        }
        if (ball.x > pitchRight + TABLE.ballRadius * 0.45) {
          handleGoal(match, 'blue', onEvent);
          return;
        }
      } else if (!inGoalMouthY) {
        ball.x = maxX;
        const impact = Math.abs(ball.vx);
        ball.vx = -Math.abs(ball.vx) * 0.84;
        if (impact > 45 && onEvent) onEvent({ type: 'wall', intensity: Math.min(1, impact / 450) });
      }
    }

    // 3. Player collisions
    for (const rod of match.rods) {
      const kickReachX = rod.kickTimer > 0 ? Math.abs(rod.kickAngle) * 11 : 0;
      const players = getPlayerPositions(rod);
      const forwardDir = rod.team === 'blue' ? 1 : -1;

      for (const p of players) {
        // Allow friendly shots traveling forward from behind a teammate's rod to pass cleanly underneath
        // (simulates tilting the forward rod up when clearing/passing from defense/midfield)
        const relFromPlayer = (ball.x - p.x) * forwardDir;
        if (relFromPlayer < 2 && ball.vx * forwardDir > 35) {
          continue;
        }

        const hitX = p.x + (rod.kickTimer > 0 ? rod.kickAngle * 8 : 0);
        const halfW = TABLE.playerWidth * 0.46 + kickReachX * 0.28;
        const halfH = TABLE.playerHeight * 0.35;

        // Rounded-shoulder box vs circle collision
        const closestX = Math.max(hitX - halfW, Math.min(ball.x, hitX + halfW));
        const closestY = Math.max(p.y - halfH, Math.min(ball.y, p.y + halfH));
        const dx = ball.x - closestX;
        const dy = ball.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < TABLE.ballRadius * TABLE.ballRadius) {
          const dist = Math.sqrt(distSq) || 0.001;
          let nx = dx / dist;
          let ny = dy / dist;

          // If center is inside box, push out horizontally toward team's attack direction
          if (dx === 0 && dy === 0) {
            nx = Math.abs(ball.x - hitX) > 1 ? Math.sign(ball.x - hitX) : forwardDir;
            ny = 0;
          } else if (Math.abs(nx) < 0.45) {
            // Sloped toy figurine shoulders: prevent pure vertical pinching between players on the same rod
            const sideDir = Math.abs(ball.x - hitX) > 1.5 ? Math.sign(ball.x - hitX) : forwardDir;
            nx = sideDir * 0.65;
            ny = (ny === 0 ? (ball.y >= p.y ? 1 : -1) : Math.sign(ny)) * 0.76;
            const nLen = Math.hypot(nx, ny) || 1;
            nx /= nLen;
            ny /= nLen;
          }

          const overlap = TABLE.ballRadius - dist;
          ball.x += nx * (overlap + 1.0);
          ball.y += ny * (overlap + 1.0);

          const isHumanRod = rod.team === 'blue' || match.mode === '2p';
          let isKicking = rod.kickTimer > 0.02;

          // Guarantee human-controlled rods always kick decisively on front/side impact instead of passive bouncing
          if (!isKicking && isHumanRod && relFromPlayer >= -6 && rod.kickCooldown <= 0.04) {
            rod.kickTimer = 0.22;
            rod.kickCooldown = 0.18;
            rod.kickAngle = forwardDir * 0.65;
            rod.lastDir = forwardDir;
            match.totalKicks += 1;
            isKicking = true;
          }

          if (isKicking) {
            // Crisp toy kick shot with dynamic vertical angle from rod movement & figurine edge contact
            const relY = (ball.y - p.y) / halfH;
            const baseShot = rod.manualBoost ? 720 : 660;
            const shotSpeed = baseShot + Math.random() * 55;
            const seamAngle =
              relY * 360 +
              rod.vy * 0.72 +
              (Math.abs(relY) < 0.15
                ? ball.y > TABLE.pitchY + TABLE.pitchH / 2
                  ? -85
                  : 85
                : 0);
            ball.vx = forwardDir * shotSpeed;
            ball.vy = seamAngle;
            rod.manualBoost = false;
            match.kickArcs.push({
              x: hitX + forwardDir * 12,
              y: p.y,
              dir: forwardDir,
              color: rod.team === 'blue' ? '#93c5fd' : '#fca5a5',
              life: 0.2,
              maxLife: 0.2,
            });
            spawnParticles(match, ball.x, ball.y, '#fef08a', 8, 190);
            if (onEvent) onEvent({ type: 'hit', power: 1 });
          } else {
            // Standard elastic collision + rod lateral velocity transfer
            const relVx = ball.vx;
            const relVy = ball.vy - rod.vy * 0.65;
            const vn = relVx * nx + relVy * ny;
            if (vn < 0) {
              const restitution = 0.88;
              ball.vx -= (1 + restitution) * vn * nx;
              ball.vy -= (1 + restitution) * vn * ny;
              ball.vy += rod.vy * 0.28;
            }

            // Ensure ball always clears the rod corridor horizontally rather than dangling vertically
            if (Math.abs(ball.vx) < 110) {
              const escapeDir = Math.abs(nx) > 0.1 ? Math.sign(nx) : forwardDir;
              ball.vx = escapeDir * Math.max(135, Math.abs(ball.vx) + 115);
            }

            const speed = Math.hypot(ball.vx, ball.vy);
            if (speed < 190) {
              ball.vx += forwardDir * 120;
            }
            if (onEvent) onEvent({ type: 'hit', power: Math.min(1, speed / 550) });
          }
        }
      }
    }

    // Clamp max ball velocity so physics stays crisp
    const maxSpeed = 760;
    const currentSpeed = Math.hypot(ball.vx, ball.vy);
    if (currentSpeed > maxSpeed) {
      ball.vx = (ball.vx / currentSpeed) * maxSpeed;
      ball.vy = (ball.vy / currentSpeed) * maxSpeed;
    }
  }

  // 4. Smart Anti-Stuck & Midfield Pinch-Escape Safeguard
  let nearestRod = null;
  let nearestRodDist = Infinity;
  for (const rod of match.rods) {
    const d = Math.abs(ball.x - rod.x);
    if (d < nearestRodDist) {
      nearestRodDist = d;
      nearestRod = rod;
    }
  }

  const pitchCenterX = TABLE.pitchX + TABLE.pitchW / 2;
  const inCenterCorridor = Math.abs(ball.x - pitchCenterX) < 62;

  if (
    (nearestRod && nearestRodDist < 22 && Math.abs(ball.vx) < 55) ||
    (inCenterCorridor && Math.abs(ball.vx) < 45)
  ) {
    ball.rodStuckTimer = (ball.rodStuckTimer || 0) + clampedDt;
    if (ball.rodStuckTimer > 0.5) {
      ball.rodStuckTimer = 0;

      // Find the widest open vertical seam on the nearest rod so the ball slices cleanly into open lane
      let bestSeamY = ball.y;
      if (nearestRod) {
        const players = getPlayerPositions(nearestRod);
        const candidates = [
          TABLE.pitchY + TABLE.ballRadius + 10,
          TABLE.pitchY + TABLE.pitchH - TABLE.ballRadius - 10,
        ];
        for (let i = 0; i < players.length - 1; i++) {
          candidates.push((players[i].y + players[i + 1].y) / 2);
        }
        let bestScore = -Infinity;
        for (const cy of candidates) {
          let minClearance = Infinity;
          for (const p of players) {
            minClearance = Math.min(minClearance, Math.abs(cy - p.y));
          }
          const score = minClearance - Math.abs(cy - ball.y) * 0.25;
          if (score > bestScore) {
            bestScore = score;
            bestSeamY = cy;
          }
        }
      }

      const escapeDirX = nearestRod
        ? nearestRod.team === 'blue'
          ? 1
          : -1
        : ball.x <= pitchCenterX
          ? 1
          : -1;
      const dySeam = bestSeamY - ball.y;
      const pushY =
        Math.abs(dySeam) > 4
          ? Math.sign(dySeam) * Math.min(240, Math.abs(dySeam) * 4.5)
          : Math.random() < 0.5
            ? -180
            : 180;

      ball.vx = escapeDirX * 290;
      ball.vy = pushY;
      spawnParticles(match, ball.x, ball.y, '#ffffff', 6, 110);
    }
  } else {
    ball.rodStuckTimer = 0;
  }

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 28) {
    ball.stuckTimer += clampedDt;
    if (ball.stuckTimer > 1.2) {
      ball.stuckTimer = 0;
      const toCenterX = pitchCenterX - ball.x;
      const toCenterY = TABLE.pitchY + TABLE.pitchH / 2 - ball.y;
      const len = Math.hypot(toCenterX, toCenterY) || 1;
      ball.vx = (toCenterX / len) * 280 + (Math.random() - 0.5) * 110;
      ball.vy = (toCenterY / len) * 280 + (Math.random() - 0.5) * 110;
      spawnParticles(match, ball.x, ball.y, '#ffffff', 6, 110);
    }
  } else {
    ball.stuckTimer = 0;
  }
}

function isAiRodActive(rod, ball) {
  const xFrac = (ball.x - TABLE.pitchX) / TABLE.pitchW;
  const movingRight = ball.vx > 35;

  if (rod.role === 'GK') {
    return xFrac > 0.58 || (movingRight && xFrac > 0.45);
  }
  if (rod.role === 'DEF') {
    return xFrac > 0.46 || (movingRight && xFrac > 0.36);
  }
  if (rod.role === 'MID') {
    return xFrac > 0.24 && xFrac < 0.72;
  }
  // FWD
  return xFrac < 0.52;
}

function computeAiRodAction(match, rod, cfg) {
  const ball = match.ball;
  const pitchCenterY = TABLE.pitchY + TABLE.pitchH / 2;
  const active = isAiRodActive(rod, ball);

  // Smooth drifting aim imperfection so AI plays naturally instead of robotic pixel-locking
  const aimWave = Math.sin(match.elapsed * 2.3 + rod.aiSeed) * cfg.aimJitter;
  let targetBallY = ball.y + aimWave;

  if ((ball.vx > 20 && ball.x < rod.x) || (rod.role === 'GK' && ball.vx > 0)) {
    const timeToRod = Math.min(0.45, Math.abs(rod.x - ball.x) / Math.max(120, Math.abs(ball.vx)));
    const rolePredict = rod.role === 'GK' ? cfg.predictFactor * 0.55 : cfg.predictFactor;
    targetBallY = ball.y + ball.vy * timeToRod * rolePredict + aimWave;
  }

  // If ball is sitting directly on this rod's X line, angle slightly above/below to clear it rather than pinching it
  const onRodLine = Math.abs(ball.x - rod.x) < 16;
  if (onRodLine) {
    targetBallY += ball.y > pitchCenterY ? -16 : 16;
  }

  // Clamp predicted Y to pitch
  targetBallY = Math.max(TABLE.pitchY + 24, Math.min(TABLE.pitchY + TABLE.pitchH - 24, targetBallY));

  // Find the player on this rod closest to targetBallY
  const players = getPlayerPositions(rod);
  let bestPlayer = players[0];
  let bestDist = Infinity;
  for (const p of players) {
    const d = Math.abs(p.y - targetBallY);
    if (d < bestDist) {
      bestDist = d;
      bestPlayer = p;
    }
  }

  let desiredDelta = targetBallY - bestPlayer.y;
  let speedScale = rod.role === 'GK' ? 0.85 : 1;

  if (!active) {
    // Non-active rods relax toward a gentle patrol offset instead of forming a hive-mind wall
    const patrolY = pitchCenterY + Math.sin(match.elapsed * 1.4 + rod.aiSeed) * Math.min(28, rod.maxOffset * 0.6);
    desiredDelta = patrolY - (TABLE.pitchY + TABLE.pitchH / 2 + rod.offsetY);
    speedScale = 0.28;
  }

  let vy = 0;
  if (Math.abs(desiredDelta) > cfg.reactionDeadzone) {
    const sign = Math.sign(desiredDelta);
    const speedFactor = Math.min(1, Math.abs(desiredDelta) / 36);
    vy = sign * cfg.aiSpeed * speedScale * (0.55 + 0.45 * speedFactor);
  }

  // Should AI kick? Only when ball is in front of a player on this rod (not behind it!)
  let shouldKick = false;
  const dx = ball.x - rod.x;
  const actualPlayerDist = Math.abs(bestPlayer.y - ball.y);
  if (dx < 8 && dx > -30 && actualPlayerDist < 22) {
    if (onRodLine || Math.random() < cfg.kickChance) {
      shouldKick = true;
    }
  }

  return { vy, shouldKick };
}

function handleGoal(match, scoringTeam, onEvent) {
  if (scoringTeam === 'blue') {
    match.scoreBlue += 1;
  } else {
    match.scoreRed += 1;
  }

  match.goalLastTeam = scoringTeam;
  match.goalBannerTimer = 1.65;

  const gx = scoringTeam === 'blue' ? TABLE.pitchX + TABLE.pitchW : TABLE.pitchX;
  const gy = TABLE.pitchY + TABLE.pitchH / 2;
  const burstColor = scoringTeam === 'blue' ? '#60a5fa' : '#f87171';
  spawnParticles(match, gx, gy, burstColor, 26, 320);
  spawnParticles(match, gx, gy, '#fde047', 16, 260);

  if (match.scoreBlue >= match.targetScore) {
    match.winner = 'blue';
  } else if (match.scoreRed >= match.targetScore) {
    match.winner = 'red';
  }

  if (onEvent) {
    onEvent({
      type: 'goal',
      team: scoringTeam,
      winner: match.winner,
    });
  }
}

function resetAfterGoal(match, onEvent) {
  const b = match.ball;
  b.x = TABLE.pitchX + TABLE.pitchW / 2;
  b.y = TABLE.pitchY + TABLE.pitchH / 2;
  b.vx = 0;
  b.vy = 0;
  b.stuckTimer = 0;
  b.rodStuckTimer = 0;
  b.waitingKickoff = true;
  b.kickoffCountdown = 0.65;
  // Conceding team gets kickoff
  b.kickoffTeam = match.goalLastTeam === 'blue' ? 'red' : 'blue';
}
