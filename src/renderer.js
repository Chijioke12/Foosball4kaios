// High-speed PNG sprite-blitting 2D Canvas renderer optimized for KaiOS (Gecko 48)

import { TABLE, getPlayerPositions } from './engine.js';
import { sprites, isSpriteReady } from './sprites.js';

let bgCacheCanvas = null;
let bgCacheW = 0;
let bgCacheH = 0;
let bgCacheHasTile = false;

function getBackgroundCanvas(cw, ch) {
  const tileReady = isSpriteReady(sprites.floorTile);
  if (
    bgCacheCanvas &&
    bgCacheW === cw &&
    bgCacheH === ch &&
    bgCacheHasTile === tileReady
  ) {
    return bgCacheCanvas;
  }

  const c = bgCacheCanvas || document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const bctx = c.getContext('2d');
  if (!bctx) return null;

  if (tileReady) {
    const pattern = bctx.createPattern(sprites.floorTile, 'repeat');
    if (pattern) {
      bctx.fillStyle = pattern;
      bctx.fillRect(0, 0, cw, ch);
    } else {
      bctx.fillStyle = '#b4763f';
      bctx.fillRect(0, 0, cw, ch);
    }
  } else {
    bctx.fillStyle = '#b4763f';
    bctx.fillRect(0, 0, cw, ch);
  }

  // Pre-bake radial vignette into cached background so per-frame draw needs zero gradients
  const vig = bctx.createRadialGradient(
    cw / 2,
    ch / 2,
    Math.min(cw, ch) * 0.25,
    cw / 2,
    ch / 2,
    Math.max(cw, ch) * 0.78
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(30,14,4,0.34)');
  bctx.fillStyle = vig;
  bctx.fillRect(0, 0, cw, ch);

  bgCacheCanvas = c;
  bgCacheW = cw;
  bgCacheH = ch;
  bgCacheHasTile = tileReady;
  return bgCacheCanvas;
}

export function renderGame(canvas, match) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let cw = canvas.clientWidth;
  let ch = canvas.clientHeight;
  if ((cw === 0 || ch === 0) && canvas.parentElement) {
    const rect = canvas.parentElement.getBoundingClientRect();
    cw = Math.floor(rect.width);
    ch = Math.floor(rect.height);
  }
  if (cw <= 0 || ch <= 0) return;

  const targetW = Math.round(cw * dpr);
  const targetH = Math.round(ch * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Blit pre-cached wood plank floor + vignette
  const bg = getBackgroundCanvas(cw, ch);
  if (bg) {
    ctx.drawImage(bg, 0, 0, cw, ch);
  } else {
    ctx.fillStyle = '#b4763f';
    ctx.fillRect(0, 0, cw, ch);
  }

  // 2. Transform into compact 936x548 logical table space
  const padX = cw < 420 ? 2 : 10;
  const padY = ch < 360 ? 2 : 8;
  const scale = Math.min((cw - padX * 2) / TABLE.worldW, (ch - padY * 2) / TABLE.worldH);
  const offsetX = (cw - TABLE.worldW * scale) / 2;
  const offsetY = (ch - TABLE.worldH * scale) / 2;

  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // 3. Blit full pre-rendered cabinet, pitch, markings, goal pockets, and score rails
  if (isSpriteReady(sprites.tableBoard)) {
    ctx.drawImage(sprites.tableBoard, 0, 0, TABLE.worldW, TABLE.worldH);
  } else {
    ctx.fillStyle = '#a44413';
    ctx.fillRect(TABLE.frameX, TABLE.frameY, TABLE.frameW, TABLE.frameH);
    ctx.fillStyle = '#2f9446';
    ctx.fillRect(TABLE.pitchX, TABLE.pitchY, TABLE.pitchW, TABLE.pitchH);
  }

  // 4. Abacus score beads (blitted sprites)
  drawAbacusBeads(ctx, match);

  // 5. Kick arcs under ball/rods
  drawKickArcs(ctx, match);

  // 6. Soccer ball shadow + rotating ball PNG sprite
  drawBall(ctx, match.ball);

  // 7. Rods, bushings, and cartoon toy players (blitted sprites)
  for (let i = 0; i < match.rods.length; i++) {
    drawRodAndPlayers(ctx, match.rods[i]);
  }

  // 8. Celebration particles
  drawParticles(ctx, match.particles);

  ctx.restore();
}

function drawAbacusBeads(ctx, match) {
  const { frameX, frameY, frameW, frameH } = TABLE;
  const totalBeads = Math.min(7, Math.max(3, match.targetScore));
  const railTop = frameY + 46;
  const railBottom = frameY + frameH - 46;
  const beadH = 15;

  const drawRail = (rx, scoredCount, spriteImg, fallbackColor) => {
    const ready = isSpriteReady(spriteImg);
    const scoredClamped = Math.min(totalBeads, scoredCount);

    for (let i = 0; i < totalBeads; i++) {
      const isScored = i < scoredClamped;
      const by = isScored
        ? railBottom - 16 - (scoredClamped - 1 - i) * (beadH + 2)
        : railTop + 16 + (i - scoredClamped) * (beadH + 2);

      if (ready) {
        ctx.drawImage(spriteImg, rx - 10, by - 11, 20, 22);
      } else {
        ctx.fillStyle = fallbackColor;
        ctx.fillRect(rx - 7, by - 7.5, 14, 15);
      }
    }
  };

  drawRail(frameX + 16, match.scoreBlue, sprites.beadBlue, '#2563eb');
  drawRail(frameX + frameW - 16, match.scoreRed, sprites.beadRed, '#dc2626');
}

function drawKickArcs(ctx, match) {
  for (let i = 0; i < match.kickArcs.length; i++) {
    const arc = match.kickArcs[i];
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (arc.dir > 0) {
      ctx.arc(arc.x - 10, arc.y, 24, -0.75, 0.75);
    } else {
      ctx.arc(arc.x + 10, arc.y, 24, Math.PI - 0.75, Math.PI + 0.75);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawBall(ctx, ball) {
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.rot);

  const drawSize = TABLE.ballRadius * 2.4;
  if (isSpriteReady(sprites.ball)) {
    ctx.drawImage(sprites.ball, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, TABLE.ballRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawRodAndPlayers(ctx, rod) {
  const { frameY, frameH } = TABLE;
  const x = rod.x;
  const isBlue = rod.team === 'blue';
  const shiftY = rod.offsetY * 0.22;

  // 1. Pre-rendered chrome rod shaft + handle + bumper cap
  const rodImg = isBlue ? sprites.rodBlue : sprites.rodRed;
  if (isSpriteReady(rodImg)) {
    ctx.drawImage(rodImg, x - 13, frameY - 38 + shiftY, 26, 576);
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x - 4, frameY - 18 + shiftY, 8, frameH + 36);
  }

  // 2. Fixed copper/brass bushings on top & bottom wooden rail
  if (isSpriteReady(sprites.bushing)) {
    ctx.drawImage(sprites.bushing, x - 12, frameY + 14 - 12, 24, 24);
    ctx.drawImage(sprites.bushing, x - 12, frameY + frameH - 14 - 12, 24, 24);
  }

  // 3. Cartoon toy players (kicking leg + chunky figurine PNG mounted on rod)
  const players = getPlayerPositions(rod);
  const showKick = Math.abs(rod.kickAngle) > 0.08;
  const legImg = isBlue ? sprites.kicklegBlue : sprites.kicklegRed;
  const legReady = showKick && isSpriteReady(legImg);
  const playerImg = isBlue ? sprites.playerBlue : sprites.playerRed;
  const playerReady = isSpriteReady(playerImg);
  const fallbackColor = isBlue ? '#2563eb' : '#dc2626';

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const tx = p.x; // Keep figurine anchored directly on the rod axis!
    const ty = p.y;

    if (legReady) {
      // Leg kicks forward in team attack direction
      const forwardDir = isBlue ? 1 : -1;
      const legX = forwardDir > 0 ? p.x + 8 : p.x - 28 - 8;
      ctx.drawImage(legImg, legX, ty - 8, 28, 16);
    }

    if (playerReady) {
      ctx.drawImage(playerImg, tx - 18, ty - 26, 36, 52);
    } else {
      ctx.fillStyle = fallbackColor;
      ctx.fillRect(tx - 12, ty - 19, 24, 38);
    }
  }
}

function drawParticles(ctx, particles) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
