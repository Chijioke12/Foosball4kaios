// Cartoon toy 2D Canvas renderer matching the vibrant mahogany table, chrome rods,
// glossy blue & red plastic figurines, wood plank floor, and sliding score beads.

import { TABLE, getPlayerPositions } from './engine.js';

let floorPatternCanvas = null;

function getFloorPattern(ctx) {
  if (floorPatternCanvas) return floorPatternCanvas;
  const tile = document.createElement('canvas');
  tile.width = 240;
  tile.height = 120;
  const tctx = tile.getContext('2d');

  // Warm honey-oak wooden planks
  const plankColors = ['#bc7d44', '#ae7039', '#c4864d'];
  const plankH = 40;

  for (let row = 0; row < 3; row++) {
    const y = row * plankH;
    const offset = row % 2 === 0 ? 0 : 120;
    for (let col = -1; col < 2; col++) {
      const x = col * 240 + offset;
      tctx.fillStyle = plankColors[(row + Math.abs(col)) % plankColors.length];
      tctx.fillRect(x, y, 240, plankH);

      // Subtle wood grain arcs
      tctx.strokeStyle = 'rgba(105, 56, 20, 0.22)';
      tctx.lineWidth = 1.6;
      for (let g = 0; g < 3; g++) {
        tctx.beginPath();
        const gy = y + 9 + g * 11;
        tctx.moveTo(x + 8, gy);
        tctx.bezierCurveTo(x + 80, gy - 4, x + 160, gy + 4, x + 232, gy);
        tctx.stroke();
      }

      // Plank seams
      tctx.strokeStyle = '#6c3b17';
      tctx.lineWidth = 2.5;
      tctx.strokeRect(x, y, 240, plankH);
    }
  }

  floorPatternCanvas = ctx.createPattern(tile, 'repeat');
  return floorPatternCanvas;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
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

  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Draw full-bleed wood plank floor across the entire canvas
  const pattern = getFloorPattern(ctx);
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, cw, ch);
  } else {
    ctx.fillStyle = '#b4763f';
    ctx.fillRect(0, 0, cw, ch);
  }

  // Subtle vignette so the table pops visually
  const vig = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.25, cw / 2, ch / 2, Math.max(cw, ch) * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(30,14,4,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, cw, ch);

  // 2. Compute scale & centered transform for the compact 936x548 logical table world
  const padX = cw < 420 ? 2 : 10;
  const padY = ch < 360 ? 2 : 8;
  const scale = Math.min((cw - padX * 2) / TABLE.worldW, (ch - padY * 2) / TABLE.worldH);
  const offsetX = (cw - TABLE.worldW * scale) / 2;
  const offsetY = (ch - TABLE.worldH * scale) / 2;

  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // 3. Table drop shadow on wood floor
  ctx.save();
  ctx.fillStyle = 'rgba(28, 12, 4, 0.45)';
  roundRectPath(ctx, TABLE.frameX + 10, TABLE.frameY + 14, TABLE.frameW, TABLE.frameH, 16);
  ctx.fill();
  ctx.restore();

  // 4. Wooden outer table frame
  drawTableCabinet(ctx);

  // 5. Green pitch & white markings
  drawPitch(ctx);

  // 6. Goal pockets (left & right cutouts)
  drawGoalPockets(ctx);

  // 7. Side Abacus Score Beads (on left & right wooden rails)
  drawAbacusBeads(ctx, match);

  // 8. Kick arcs & particles underneath ball/rods
  drawKickArcs(ctx, match);

  // 9. Soccer ball (drawn underneath rods/players when passing under, or cleanly visible)
  drawBall(ctx, match.ball);

  // 10. Chrome rods, bushings, handles & cartoon toy players
  for (const rod of match.rods) {
    drawRodAndPlayers(ctx, rod);
  }

  // 11. Foreground celebration particles
  drawParticles(ctx, match.particles);

  ctx.restore();
}

function drawTableCabinet(ctx) {
  const { frameX, frameY, frameW, frameH, pitchX, pitchY, pitchW, pitchH } = TABLE;

  // Main wooden border gradient
  const woodGrad = ctx.createLinearGradient(frameX, frameY, frameX, frameY + frameH);
  woodGrad.addColorStop(0, '#c85b22');
  woodGrad.addColorStop(0.5, '#b24b18');
  woodGrad.addColorStop(1, '#943a0f');

  ctx.fillStyle = woodGrad;
  roundRectPath(ctx, frameX, frameY, frameW, frameH, 14);
  ctx.fill();

  // Cartoon ink outline
  ctx.strokeStyle = '#261006';
  ctx.lineWidth = 4;
  roundRectPath(ctx, frameX, frameY, frameW, frameH, 14);
  ctx.stroke();

  // Top bevel highlight
  ctx.strokeStyle = 'rgba(255, 200, 145, 0.38)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, frameX + 4, frameY + 4, frameW - 8, frameH - 8, 10);
  ctx.stroke();

  // Subtle cartoon wood grain streaks on rails
  ctx.strokeStyle = 'rgba(72, 24, 4, 0.25)';
  ctx.lineWidth = 2;
  const streaks = [
    [frameX + 70, frameY + 18, frameX + 260, frameY + 18],
    [frameX + 540, frameY + 22, frameX + 780, frameY + 22],
    [frameX + 120, frameY + frameH - 18, frameX + 360, frameY + frameH - 18],
    [frameX + 580, frameY + frameH - 20, frameX + 820, frameY + frameH - 20],
  ];
  for (const [x1, y1, x2, y2] of streaks) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Dark inner bevel lip around the pitch
  ctx.fillStyle = '#4e1f08';
  roundRectPath(ctx, pitchX - 8, pitchY - 8, pitchW + 16, pitchH + 16, 8);
  ctx.fill();
  ctx.strokeStyle = '#1f0b03';
  ctx.lineWidth = 3;
  roundRectPath(ctx, pitchX - 8, pitchY - 8, pitchW + 16, pitchH + 16, 8);
  ctx.stroke();

  // Corner brass plates + screws
  const corners = [
    [frameX + 14, frameY + 14],
    [frameX + frameW - 14, frameY + 14],
    [frameX + 14, frameY + frameH - 14],
    [frameX + frameW - 14, frameY + frameH - 14],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = '#d4873b';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d1906';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Screw slot
    ctx.beginPath();
    ctx.moveTo(cx - 3.5, cy - 2);
    ctx.lineTo(cx + 3.5, cy + 2);
    ctx.stroke();
  }
}

function drawPitch(ctx) {
  const { pitchX, pitchY, pitchW, pitchH } = TABLE;

  ctx.save();
  roundRectPath(ctx, pitchX, pitchY, pitchW, pitchH, 4);
  ctx.clip();

  // Alternating toy lawn stripes
  const stripeCount = 10;
  const stripeW = pitchW / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9446' : '#36a34f';
    ctx.fillRect(pitchX + i * stripeW, pitchY, stripeW + 1, pitchH);
  }

  // Inner shadow from wooden walls
  const innerShadow = ctx.createLinearGradient(pitchX, pitchY, pitchX, pitchY + 20);
  innerShadow.addColorStop(0, 'rgba(0,0,0,0.28)');
  innerShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = innerShadow;
  ctx.fillRect(pitchX, pitchY, pitchW, 20);

  // Subtle embossed "FOOSBALL" toy pitch emblem in center
  ctx.save();
  ctx.font = '900 62px "Fredoka", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20, 72, 32, 0.24)';
  ctx.strokeStyle = 'rgba(18, 62, 28, 0.22)';
  ctx.lineWidth = 4;
  const cx = pitchX + pitchW / 2;
  const cy = pitchY + pitchH / 2;
  ctx.strokeText('FOOSBALL', cx, cy);
  ctx.fillText('FOOSBALL', cx, cy);
  ctx.restore();

  // Crisp white soccer pitch markings (high contrast for QVGA screens)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 3.5;

  const pad = 12;
  const fx = pitchX + pad;
  const fy = pitchY + pad;
  const fw = pitchW - pad * 2;
  const fh = pitchH - pad * 2;

  // Outer pitch rectangle
  ctx.strokeRect(fx, fy, fw, fh);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(cx, fy);
  ctx.lineTo(cx, fy + fh);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & 6-yard goal boxes
  const penW = 104;
  const penH = 228;
  const goalBoxW = 44;
  const goalBoxH = 124;

  // Left penalty & goal box
  ctx.strokeRect(fx, cy - penH / 2, penW, penH);
  ctx.strokeRect(fx, cy - goalBoxH / 2, goalBoxW, goalBoxH);
  ctx.beginPath();
  ctx.arc(fx + penW - 18, cy, 46, -0.78, 0.78);
  ctx.stroke();

  // Right penalty & goal box
  ctx.strokeRect(fx + fw - penW, cy - penH / 2, penW, penH);
  ctx.strokeRect(fx + fw - goalBoxW, cy - goalBoxH / 2, goalBoxW, goalBoxH);
  ctx.beginPath();
  ctx.arc(fx + fw - penW + 18, cy, 46, Math.PI - 0.78, Math.PI + 0.78);
  ctx.stroke();

  // Corner arcs
  const cr = 18;
  ctx.beginPath(); ctx.arc(fx, fy, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(fx + fw, fy, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(fx + fw, fy + fh, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(fx, fy + fh, cr, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

  ctx.restore();
}

function drawGoalPockets(ctx) {
  const { pitchX, pitchY, pitchW, pitchH, goalDepth, goalHalfH } = TABLE;
  const cy = pitchY + pitchH / 2;

  const drawPocket = (x, isLeft) => {
    ctx.save();
    ctx.fillStyle = '#15181c';
    roundRectPath(ctx, x, cy - goalHalfH, goalDepth, goalHalfH * 2, 6);
    ctx.fill();

    // Subtle net grid inside goal pocket
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    for (let ny = cy - goalHalfH + 14; ny < cy + goalHalfH; ny += 14) {
      ctx.beginPath();
      ctx.moveTo(x + 3, ny);
      ctx.lineTo(x + goalDepth - 3, ny);
      ctx.stroke();
    }
    for (let nx = x + 10; nx < x + goalDepth; nx += 10) {
      ctx.beginPath();
      ctx.moveTo(nx, cy - goalHalfH + 3);
      ctx.lineTo(nx, cy + goalHalfH - 3);
      ctx.stroke();
    }

    // Team accent post outline
    ctx.strokeStyle = isLeft ? '#3b82f6' : '#ef4444';
    ctx.lineWidth = 3;
    roundRectPath(ctx, x, cy - goalHalfH, goalDepth, goalHalfH * 2, 6);
    ctx.stroke();

    ctx.strokeStyle = '#1c0b04';
    ctx.lineWidth = 2;
    roundRectPath(ctx, x - 1, cy - goalHalfH - 1, goalDepth + 2, goalHalfH * 2 + 2, 6);
    ctx.stroke();
    ctx.restore();
  };

  drawPocket(pitchX - goalDepth + 2, true);
  drawPocket(pitchX + pitchW - 2, false);
}

function drawAbacusBeads(ctx, match) {
  const { frameX, frameY, frameW, frameH } = TABLE;
  const totalBeads = Math.min(7, Math.max(3, match.targetScore));

  const drawRail = (rx, scoredCount, fillMain, fillHi) => {
    const railTop = frameY + 46;
    const railBottom = frameY + frameH - 46;

    // Metal score wire
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(rx, railTop);
    ctx.lineTo(rx, railBottom);
    ctx.stroke();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // End brackets
    for (const ey of [railTop, railBottom]) {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(rx, ey, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Draw beads: unscored stacked at top, scored stacked at bottom
    const beadH = 15;
    const beadW = 14;
    const scoredClamped = Math.min(totalBeads, scoredCount);

    for (let i = 0; i < totalBeads; i++) {
      const isScored = i < scoredClamped;
      const by = isScored
        ? railBottom - 16 - (scoredClamped - 1 - i) * (beadH + 2)
        : railTop + 16 + (i - scoredClamped) * (beadH + 2);

      ctx.fillStyle = fillMain;
      roundRectPath(ctx, rx - beadW / 2, by - beadH / 2, beadW, beadH, 5);
      ctx.fill();
      ctx.strokeStyle = '#18100c';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glossy highlight
      ctx.fillStyle = fillHi;
      roundRectPath(ctx, rx - beadW / 2 + 2.5, by - beadH / 2 + 2.5, 4, beadH - 6, 2);
      ctx.fill();
    }
  };

  // Left rail = Blue score beads; Right rail = Red score beads
  drawRail(frameX + 16, match.scoreBlue, '#2563eb', '#93c5fd');
  drawRail(frameX + frameW - 16, match.scoreRed, '#dc2626', '#fca5a5');
}

function drawKickArcs(ctx, match) {
  for (const arc of match.kickArcs) {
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
  const r = TABLE.ballRadius;

  ctx.save();
  // Soft shadow on turf (scale/arc instead of ctx.ellipse for KaiOS Gecko 48 compatibility)
  ctx.save();
  ctx.fillStyle = 'rgba(10, 35, 14, 0.4)';
  ctx.translate(ball.x + 3, ball.y + 4);
  ctx.scale(r * 0.96, r * 0.84);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.rot);

  // White toy ball body
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, 2, 0, 0, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.75, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Cartoon soccer pentagon spots
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const px = Math.cos(a) * (r * 0.42);
    const py = Math.sin(a) * (r * 0.42);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const sx = Math.cos(a) * (r * 0.88);
    const sy = Math.sin(a) * (r * 0.88);
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp cartoon outline
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawRodAndPlayers(ctx, rod) {
  const { frameY, frameH } = TABLE;
  const x = rod.x;
  const isBlue = rod.team === 'blue';

  // Rods extend subtly past top & bottom frame without shrinking the pitch
  const rodTopY = frameY - 18 + rod.offsetY * 0.22;
  const rodBotY = frameY + frameH + 18 + rod.offsetY * 0.22;

  // 1. Chrome metal rod shaft
  const rodGrad = ctx.createLinearGradient(x - 5, 0, x + 5, 0);
  rodGrad.addColorStop(0, '#64748b');
  rodGrad.addColorStop(0.35, '#f8fafc');
  rodGrad.addColorStop(0.7, '#94a3b8');
  rodGrad.addColorStop(1, '#475569');

  ctx.fillStyle = rodGrad;
  ctx.fillRect(x - 4.5, rodTopY, 9, rodBotY - rodTopY);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 4.5, rodTopY, 9, rodBotY - rodTopY);

  // 2. Copper/brass bushings where rod enters top & bottom wooden rail
  for (const by of [frameY + 14, frameY + frameH - 14]) {
    ctx.fillStyle = '#c26d2d';
    ctx.beginPath();
    ctx.arc(x, by, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2d1205';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x - 2, by - 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Compact rubber grip handle (Blue handles at bottom, Red handles at top)
  const handleLen = 30;
  const handleY = isBlue ? rodBotY - 16 : rodTopY - handleLen + 16;

  ctx.fillStyle = '#27272a';
  roundRectPath(ctx, x - 8.5, handleY, 17, handleLen, 5);
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, x - 8.5, handleY, 17, handleLen, 5);
  ctx.stroke();

  // Grip ribs
  ctx.strokeStyle = '#52525b';
  ctx.lineWidth = 2;
  for (let ry = handleY + 7; ry < handleY + handleLen - 5; ry += 6) {
    ctx.beginPath();
    ctx.moveTo(x - 5.5, ry);
    ctx.lineTo(x + 5.5, ry);
    ctx.stroke();
  }

  // Chrome bumper cap at opposite end
  const capY = isBlue ? rodTopY - 4 : rodBotY - 4;
  ctx.fillStyle = '#cbd5e1';
  roundRectPath(ctx, x - 6.5, capY, 13, 8, 3);
  ctx.fill();
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 4. Cartoon Toy Players on this rod (chunkier silhouette for small KaiOS screens)
  const players = getPlayerPositions(rod);
  const kickShift = rod.kickAngle * 12;
  const mainColor = isBlue ? '#2563eb' : '#dc2626';
  const darkColor = isBlue ? '#1e3a8a' : '#7f1d1d';
  const hiColor = isBlue ? '#93c5fd' : '#fca5a5';
  const facing = isBlue ? 1 : -1;

  for (const p of players) {
    ctx.save();

    // Drop shadow on green turf (scale/arc instead of ctx.ellipse for KaiOS Gecko 48 compatibility)
    ctx.save();
    ctx.fillStyle = 'rgba(12, 38, 16, 0.38)';
    ctx.translate(p.x + kickShift * 0.4 + 4, p.y + 5);
    ctx.scale(14, 18);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Kicking leg extension underneath torso when kicking
    if (Math.abs(rod.kickAngle) > 0.08) {
      ctx.fillStyle = darkColor;
      roundRectPath(
        ctx,
        p.x + (rod.kickAngle > 0 ? 0 : kickShift - 8),
        p.y - 8,
        Math.abs(kickShift) + 12,
        16,
        6
      );
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Toy figurine shoulders / torso
    const tx = p.x + kickShift * 0.45;
    const ty = p.y;

    const torsoGrad = ctx.createLinearGradient(tx - 12, ty - 18, tx + 12, ty + 18);
    torsoGrad.addColorStop(0, hiColor);
    torsoGrad.addColorStop(0.25, mainColor);
    torsoGrad.addColorStop(1, darkColor);

    ctx.fillStyle = torsoGrad;
    roundRectPath(ctx, tx - 11.5, ty - 18, 23, 36, 9);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
    roundRectPath(ctx, tx - 11.5, ty - 18, 23, 36, 9);
    ctx.stroke();

    // Molded jersey stripe facing attack direction
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, tx + facing * 5 - 2, ty - 8, 4, 16, 2);
    ctx.fill();

    // Toy figurine head
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(tx, ty, 9.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Glossy plastic dot highlight on head
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(tx - 2.8, ty - 2.8, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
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
