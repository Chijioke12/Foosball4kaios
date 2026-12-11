import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const rootDir = process.cwd();
const spritesDir = path.join(rootDir, 'public', 'sprites');
const audioDir = path.join(rootDir, 'public', 'audio');
const iconsDir = path.join(rootDir, 'public', 'icons');
const tmpDir = '/tmp/toy-foosball-assets';

fs.mkdirSync(spritesDir, { recursive: true });
fs.mkdirSync(audioDir, { recursive: true });
fs.mkdirSync(iconsDir, { recursive: true });
fs.mkdirSync(tmpDir, { recursive: true });

function runConvert(args) {
  execFileSync('convert', args, { stdio: 'inherit' });
}

function runFfmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
}

/**
 * Renders an MVG script on a 2x supersampled transparent canvas and downscales cleanly to target WxH PNG32.
 */
function renderMvgSprite(outPath, w, h, mvgCommands, scaleFactor = 2) {
  const sw = w * scaleFactor;
  const sh = h * scaleFactor;
  const fullMvg = `scale ${scaleFactor},${scaleFactor}\n${mvgCommands}`;

  if (scaleFactor > 1) {
    runConvert([
      '-size',
      `${sw}x${sh}`,
      'xc:none',
      '-draw',
      fullMvg,
      '-filter',
      'Lanczos',
      '-resize',
      `${w}x${h}!`,
      `PNG32:${outPath}`,
    ]);
  } else {
    runConvert([
      '-size',
      `${w}x${h}`,
      'xc:none',
      '-draw',
      fullMvg,
      `PNG32:${outPath}`,
    ]);
  }
}

function generateFloorTile() {
  const w = 240;
  const h = 120;
  const plankColors = ['#bc7d44', '#ae7039', '#c4864d'];
  const plankH = 40;
  const cmds = [];

  for (let row = 0; row < 3; row++) {
    const y = row * plankH;
    const offset = row % 2 === 0 ? 0 : 120;
    for (let col = -1; col < 2; col++) {
      const x = col * 240 + offset;
      const color = plankColors[(row + Math.abs(col)) % plankColors.length];
      cmds.push(`fill '${color}' stroke 'none' rectangle ${x},${y} ${x + 240},${y + plankH}`);

      // Wood grain curves
      cmds.push(`fill 'none' stroke 'rgba(105,56,20,0.22)' stroke-width 1.6`);
      for (let g = 0; g < 3; g++) {
        const gy = y + 9 + g * 11;
        cmds.push(
          `path 'M ${x + 8},${gy} C ${x + 80},${gy - 4} ${x + 160},${gy + 4} ${x + 232},${gy}'`
        );
      }

      // Plank seams
      cmds.push(
        `fill 'none' stroke '#6c3b17' stroke-width 2.5 rectangle ${x},${y} ${x + 240},${y + plankH}`
      );
    }
  }

  renderMvgSprite(path.join(spritesDir, 'floor-tile.png'), w, h, cmds.join('\n'), 2);
}

function generateTableBoard() {
  const W = 936;
  const H = 548;
  const frameX = 18;
  const frameY = 24;
  const frameW = 900;
  const frameH = 500;
  const pitchX = 62;
  const pitchY = 56;
  const pitchW = 812;
  const pitchH = 436;
  const goalDepth = 32;
  const goalHalfH = 80;
  const cx = pitchX + pitchW / 2;
  const cy = pitchY + pitchH / 2;

  const woodGradPath = path.join(tmpDir, 'wood-grad.png');
  runConvert([
    '-size',
    `${frameW}x${frameH}`,
    'gradient:#c85b22-#943a0f',
    `PNG32:${woodGradPath}`,
  ]);

  // Base shadow + wood gradient mask + bevel + lip + turf + markings + goals + score rails
  const basePath = path.join(tmpDir, 'table-base.png');
  const woodMaskPath = path.join(tmpDir, 'wood-mask.png');
  const woodCutPath = path.join(tmpDir, 'wood-cut.png');

  // 1. Table drop shadow on transparent 936x548
  renderMvgSprite(
    basePath,
    W,
    H,
    `fill 'rgba(28,12,4,0.45)' stroke 'none' roundrectangle ${frameX + 10},${frameY + 14} ${frameX + 10 + frameW},${frameY + 14 + frameH} 16,16`,
    1
  );

  // 2. Rounded cabinet mask & composite wood gradient
  renderMvgSprite(
    woodMaskPath,
    frameW,
    frameH,
    `fill '#ffffff' stroke 'none' roundrectangle 0,0 ${frameW},${frameH} 14,14`,
    1
  );
  runConvert([
    woodGradPath,
    woodMaskPath,
    '-compose',
    'CopyOpacity',
    '-composite',
    `PNG32:${woodCutPath}`,
  ]);

  // Composite cabinet onto base
  const midPath = path.join(tmpDir, 'table-mid.png');
  runConvert([
    basePath,
    woodCutPath,
    '-geometry',
    `+${frameX}+${frameY}`,
    '-compose',
    'Over',
    '-composite',
    `PNG32:${midPath}`,
  ]);

  // 3. Draw cabinet details, pitch, markings, goal pockets, and score rails at 2x resolution onto overlay, then composite
  const cmds = [];

  // Outer ink outline & top bevel highlight
  cmds.push(
    `fill 'none' stroke '#261006' stroke-width 4 roundrectangle ${frameX},${frameY} ${frameX + frameW},${frameY + frameH} 14,14`
  );
  cmds.push(
    `fill 'none' stroke 'rgba(255,200,145,0.38)' stroke-width 3 roundrectangle ${frameX + 4},${frameY + 4} ${frameX + frameW - 4},${frameY + frameH - 4} 10,10`
  );

  // Wood grain streaks
  cmds.push(`fill 'none' stroke 'rgba(72,24,4,0.25)' stroke-width 2`);
  cmds.push(`line ${frameX + 70},${frameY + 18} ${frameX + 260},${frameY + 18}`);
  cmds.push(`line ${frameX + 540},${frameY + 22} ${frameX + 780},${frameY + 22}`);
  cmds.push(`line ${frameX + 120},${frameY + frameH - 18} ${frameX + 360},${frameY + frameH - 18}`);
  cmds.push(`line ${frameX + 580},${frameY + frameH - 20} ${frameX + 820},${frameY + frameH - 20}`);

  // Corner brass plates + screw slots
  const corners = [
    [frameX + 14, frameY + 14],
    [frameX + frameW - 14, frameY + 14],
    [frameX + 14, frameY + frameH - 14],
    [frameX + frameW - 14, frameY + frameH - 14],
  ];
  for (const [bx, by] of corners) {
    cmds.push(`fill '#d4873b' stroke '#3d1906' stroke-width 2 circle ${bx},${by} ${bx + 7},${by}`);
    cmds.push(`fill 'none' stroke '#3d1906' stroke-width 2 line ${bx - 3.5},${by - 2} ${bx + 3.5},${by + 2}`);
  }

  // Dark inner bevel lip
  cmds.push(
    `fill '#4e1f08' stroke '#1f0b03' stroke-width 3 roundrectangle ${pitchX - 8},${pitchY - 8} ${pitchX + pitchW + 8},${pitchY + pitchH + 8} 8,8`
  );

  // Alternating toy lawn stripes inside pitch
  const stripeCount = 10;
  const stripeW = pitchW / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const fill = i % 2 === 0 ? '#2f9446' : '#36a34f';
    const sx1 = pitchX + i * stripeW;
    const sx2 = Math.min(pitchX + pitchW, sx1 + stripeW + 0.5);
    cmds.push(`fill '${fill}' stroke 'none' rectangle ${sx1},${pitchY} ${sx2},${pitchY + pitchH}`);
  }

  // Subtle top wall shadow on turf
  cmds.push(
    `fill 'rgba(0,0,0,0.16)' stroke 'none' rectangle ${pitchX},${pitchY} ${pitchX + pitchW},${pitchY + 12}`
  );
  cmds.push(
    `fill 'rgba(0,0,0,0.08)' stroke 'none' rectangle ${pitchX},${pitchY + 12} ${pitchX + pitchW},${pitchY + 20}`
  );

  // Embossed FOOSBALL pitch emblem
  cmds.push(
    `font 'DejaVu-Sans-Bold' font-size 58 font-weight 900 gravity Center fill 'rgba(20,72,32,0.22)' stroke 'rgba(18,62,28,0.20)' stroke-width 3 text 0,0 'FOOSBALL'`
  );

  // Crisp white soccer pitch markings
  const pad = 12;
  const fx = pitchX + pad;
  const fy = pitchY + pad;
  const fw = pitchW - pad * 2;
  const fh = pitchH - pad * 2;

  cmds.push(`fill 'none' stroke 'rgba(255,255,255,0.92)' stroke-width 3.5`);
  cmds.push(`rectangle ${fx},${fy} ${fx + fw},${fy + fh}`);
  cmds.push(`line ${cx},${fy} ${cx},${fy + fh}`);
  cmds.push(`circle ${cx},${cy} ${cx + 68},${cy}`);
  cmds.push(`fill '#ffffff' stroke 'none' circle ${cx},${cy} ${cx + 5},${cy}`);

  // Penalty & 6-yard boxes
  const penW = 104;
  const penH = 228;
  const goalBoxW = 44;
  const goalBoxH = 124;

  cmds.push(`fill 'none' stroke 'rgba(255,255,255,0.92)' stroke-width 3.5`);
  cmds.push(`rectangle ${fx},${cy - penH / 2} ${fx + penW},${cy + penH / 2}`);
  cmds.push(`rectangle ${fx},${cy - goalBoxH / 2} ${fx + goalBoxW},${cy + goalBoxH / 2}`);
  // Open penalty arc on left box
  const leftArcX = fx + penW;
  const penArcDy = Math.sqrt(46 * 46 - 18 * 18).toFixed(2);
  cmds.push(
    `path 'M ${leftArcX},${(cy - Number(penArcDy)).toFixed(2)} A 46,46 0 0,1 ${leftArcX},${(cy + Number(penArcDy)).toFixed(2)}'`
  );

  cmds.push(`rectangle ${fx + fw - penW},${cy - penH / 2} ${fx + fw},${cy + penH / 2}`);
  cmds.push(`rectangle ${fx + fw - goalBoxW},${cy - goalBoxH / 2} ${fx + fw},${cy + goalBoxH / 2}`);
  // Open penalty arc on right box
  const rightArcX = fx + fw - penW;
  cmds.push(
    `path 'M ${rightArcX},${(cy - Number(penArcDy)).toFixed(2)} A 46,46 0 0,0 ${rightArcX},${(cy + Number(penArcDy)).toFixed(2)}'`
  );

  // Corner arcs (open quarter-circle segments, radius 18)
  const cr = 18;
  const arcSegments = (ax, ay, a0, a1) => {
    const out = [`stroke-linecap round`];
    for (let i = 0; i < 12; i++) {
      const t0 = a0 + ((a1 - a0) * i) / 12;
      const t1 = a0 + ((a1 - a0) * (i + 1)) / 12;
      const x0 = (ax + Math.cos(t0) * cr).toFixed(2);
      const y0 = (ay + Math.sin(t0) * cr).toFixed(2);
      const x1 = (ax + Math.cos(t1) * cr).toFixed(2);
      const y1 = (ay + Math.sin(t1) * cr).toFixed(2);
      out.push(`line ${x0},${y0} ${x1},${y1}`);
    }
    return out.join('\n');
  };
  cmds.push(arcSegments(fx, fy, 0, Math.PI / 2));
  cmds.push(arcSegments(fx + fw, fy, Math.PI / 2, Math.PI));
  cmds.push(arcSegments(fx + fw, fy + fh, Math.PI, Math.PI * 1.5));
  cmds.push(arcSegments(fx, fy + fh, Math.PI * 1.5, Math.PI * 2));

  // Goal pockets (left blue, right red)
  const drawPocketCmds = (px, isLeft) => {
    const py1 = cy - goalHalfH;
    const py2 = cy + goalHalfH;
    cmds.push(`fill '#15181c' stroke 'none' roundrectangle ${px},${py1} ${px + goalDepth},${py2} 6,6`);
    cmds.push(`fill 'none' stroke 'rgba(255,255,255,0.14)' stroke-width 1.5`);
    for (let ny = py1 + 14; ny < py2; ny += 14) {
      cmds.push(`line ${px + 3},${ny} ${px + goalDepth - 3},${ny}`);
    }
    for (let nx = px + 10; nx < px + goalDepth; nx += 10) {
      cmds.push(`line ${nx},${py1 + 3} ${nx},${py2 - 3}`);
    }
    const accent = isLeft ? '#3b82f6' : '#ef4444';
    cmds.push(`fill 'none' stroke '${accent}' stroke-width 3 roundrectangle ${px},${py1} ${px + goalDepth},${py2} 6,6`);
    cmds.push(`fill 'none' stroke '#1c0b04' stroke-width 2 roundrectangle ${px - 1},${py1 - 1} ${px + goalDepth + 1},${py2 + 1} 6,6`);
  };
  drawPocketCmds(pitchX - goalDepth + 2, true);
  drawPocketCmds(pitchX + pitchW - 2, false);

  // Abacus score wires & brackets (left & right wooden rails)
  const railTop = frameY + 46;
  const railBottom = frameY + frameH - 46;
  for (const rx of [frameX + 16, frameX + frameW - 16]) {
    cmds.push(`fill 'none' stroke '#1e293b' stroke-width 6 stroke-linecap round line ${rx},${railTop} ${rx},${railBottom}`);
    cmds.push(`fill 'none' stroke '#e2e8f0' stroke-width 3.5 stroke-linecap round line ${rx},${railTop} ${rx},${railBottom}`);
    for (const ey of [railTop, railBottom]) {
      cmds.push(`fill '#94a3b8' stroke '#1e293b' stroke-width 1.5 circle ${rx},${ey} ${rx + 5},${ey}`);
    }
  }

  const overlayPath = path.join(tmpDir, 'table-overlay.png');
  renderMvgSprite(overlayPath, W, H, cmds.join('\n'), 2);

  runConvert([
    midPath,
    overlayPath,
    '-compose',
    'Over',
    '-composite',
    `PNG32:${path.join(spritesDir, 'table-board.png')}`,
  ]);
}

function generateBead(name, main, hi) {
  const cmds = [
    `fill '${main}' stroke '#18100c' stroke-width 2 roundrectangle 3,3.5 17,18.5 5,5`,
    `fill '${hi}' stroke 'none' roundrectangle 5.5,6 9.5,15 2,2`,
  ];
  renderMvgSprite(path.join(spritesDir, name), 20, 22, cmds.join('\n'), 2);
}

function generateBallSprites() {
  // Bold high-visibility cartoon soccer ball (radius 21 inside 50x50 centered at 25,25)
  const W = 50;
  const H = 50;
  const sw = W * 2;
  const sh = H * 2;
  const r = 21;
  const c = 25;

  const ballBase = path.join(tmpDir, 'ball-rad.png');
  const ballMask = path.join(tmpDir, 'ball-mask.png');
  const ballCut = path.join(tmpDir, 'ball-cut.png');
  const ballOverlay = path.join(tmpDir, 'ball-ov.png');

  runConvert([
    '-size',
    `${sw}x${sh}`,
    'radial-gradient:#ffffff-#cbd5e1',
    `PNG32:${ballBase}`,
  ]);

  runConvert([
    '-size',
    `${sw}x${sh}`,
    'xc:none',
    '-draw',
    `scale 2,2\nfill '#ffffff' stroke 'none' circle ${c},${c} ${c + r},${c}`,
    '-filter',
    'Lanczos',
    '-resize',
    `${W}x${H}!`,
    `PNG32:${ballMask}`,
  ]);

  runConvert([
    ballBase,
    '-filter',
    'Lanczos',
    '-resize',
    `${W}x${H}!`,
    ballMask,
    '-compose',
    'CopyOpacity',
    '-composite',
    `PNG32:${ballCut}`,
  ]);

  const cmds = [`fill '#1e293b' stroke 'none'`];
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    pts.push(`${(c + Math.cos(a) * r * 0.44).toFixed(2)},${(c + Math.sin(a) * r * 0.44).toFixed(2)}`);
  }
  cmds.push(`polygon ${pts.join(' ')}`);

  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const sx = c + Math.cos(a) * r * 0.84;
    const sy = c + Math.sin(a) * r * 0.84;
    cmds.push(`circle ${sx.toFixed(2)},${sy.toFixed(2)} ${(sx + r * 0.24).toFixed(2)},${sy.toFixed(2)}`);
  }

  // Crisp cartoon ink outline
  cmds.push(`fill 'none' stroke '#0f172a' stroke-width 2.8 circle ${c},${c} ${c + r},${c}`);
  // Glossy specular highlight
  cmds.push(`fill 'rgba(255,255,255,0.85)' stroke 'none' circle ${c - 6},${c - 6} ${c - 2},${c - 6}`);

  const fullMvg = `scale 2,2\n${cmds.join('\n')}`;
  runConvert([
    '-size',
    `${sw}x${sh}`,
    'xc:none',
    '-draw',
    fullMvg,
    '-filter',
    'Lanczos',
    '-resize',
    `${W}x${H}!`,
    `PNG32:${ballOverlay}`,
  ]);

  runConvert([
    ballCut,
    ballOverlay,
    '-compose',
    'Over',
    '-composite',
    `PNG32:${path.join(spritesDir, 'ball.png')}`,
  ]);
}

function generateBushing() {
  const cmds = [
    `fill '#c26d2d' stroke '#2d1205' stroke-width 2.2 circle 12,12 20.5,12`,
    `fill '#f59e0b' stroke 'none' circle 10,10 12.4,10`,
  ];
  renderMvgSprite(path.join(spritesDir, 'bushing.png'), 24, 24, cmds.join('\n'), 2);
}

function generateRodSprite(team) {
  const W = 26;
  const H = 576;
  const cx = 13;
  const rodTopY = 20;
  const rodBotY = 556;
  const isBlue = team === 'blue';

  const handleLen = 30;
  const handleY = isBlue ? rodBotY - 16 : rodTopY - handleLen + 16;
  const capY = isBlue ? rodTopY - 4 : rodBotY - 4;

  const cmds = [
    // Chrome metallic rod shaft layers (centered at cx=13, total width 9px: 8.5..17.5)
    `fill '#64748b' stroke 'none' rectangle ${cx - 4.5},${rodTopY} ${cx + 4.5},${rodBotY}`,
    `fill '#94a3b8' stroke 'none' rectangle ${cx - 3.2},${rodTopY} ${cx + 3.6},${rodBotY}`,
    `fill '#f8fafc' stroke 'none' rectangle ${cx - 2.2},${rodTopY} ${cx + 0.6},${rodBotY}`,
    // Outer ink border around shaft
    `fill 'none' stroke '#18181b' stroke-width 2 rectangle ${cx - 4.5},${rodTopY} ${cx + 4.5},${rodBotY}`,
    // Rubber grip handle
    `fill '#27272a' stroke '#09090b' stroke-width 2.4 roundrectangle ${cx - 8.5},${handleY} ${cx + 8.5},${handleY + handleLen} 5,5`,
    `fill 'none' stroke '#52525b' stroke-width 2`,
  ];
  for (let ry = handleY + 7; ry < handleY + handleLen - 5; ry += 6) {
    cmds.push(`line ${cx - 5.5},${ry} ${cx + 5.5},${ry}`);
  }
  cmds.push(
    `fill '#cbd5e1' stroke '#18181b' stroke-width 2 roundrectangle ${cx - 6.5},${capY} ${cx + 6.5},${capY + 8} 3,3`
  );

  renderMvgSprite(path.join(spritesDir, `rod-${team}.png`), W, H, cmds.join('\n'), 2);
}

function generatePlayerSprites(team) {
  const isBlue = team === 'blue';
  const W = 40;
  const H = 56;
  const cx = 20;
  const cy = 28;
  const facing = isBlue ? 1 : -1;
  const main = isBlue ? '#2563eb' : '#dc2626';
  const dark = isBlue ? '#1e3a8a' : '#991b1b';
  const hi = isBlue ? '#93c5fd' : '#fca5a5';

  // 1. Kick leg extension sprite (28x16)
  const legW = 28;
  const legH = 16;
  const legCmds = [
    `fill '${dark}' stroke '#0f172a' stroke-width 2.4 roundrectangle 2,2 26,14 4,4`,
    `fill '${main}' stroke 'none' roundrectangle 5,4 23,12 3,3`,
  ];
  renderMvgSprite(
    path.join(spritesDir, `kickleg-${team}.png`),
    legW,
    legH,
    legCmds.join('\n'),
    2
  );

  // 2. Toy figurine threaded directly on rod (centered at cx=20, cy=28)
  const cmds = [
    // Attack-side chest/foot projection
    `fill '${dark}' stroke '#0f172a' stroke-width 2.4 roundrectangle ${cx + (facing > 0 ? -2 : -15)},${cy - 8} ${cx + (facing > 0 ? 15 : 2)},${cy + 8} 5,5`,
    // Main torso body (centered at cx=20, width 24 -> 8..32, height 39 -> 8.5..47.5)
    `fill '${main}' stroke '#0f172a' stroke-width 2.5 roundrectangle ${cx - 12},${cy - 19.5} ${cx + 12},${cy + 19.5} 9,9`,
    // Subtle molded torso inner highlight
    `fill '${hi}' stroke 'none' roundrectangle ${cx - 9},${cy - 16.5} ${cx - 3},${cy + 16.5} 4,4`,
    `fill '${main}' stroke 'none' roundrectangle ${cx - 7},${cy - 16.5} ${cx + 9},${cy + 16.5} 4,4`,
    // Rod sleeve collars where rod threads into top & bottom of figurine (centered at cx=20, width 15 -> 12.5..27.5)
    `fill '${dark}' stroke '#0f172a' stroke-width 2.1 roundrectangle ${cx - 7.5},5 ${cx + 7.5},12 3,3`,
    `fill '${dark}' stroke '#0f172a' stroke-width 2.1 roundrectangle ${cx - 7.5},44 ${cx + 7.5},51 3,3`,
    // Central circular head / mounting socket (centered at cx=20, cy=28, radius 10.5 -> 9.5..30.5)
    `fill '${main}' stroke '#0f172a' stroke-width 2.5 circle ${cx},${cy} ${cx + 10.5},${cy}`,
    `fill '${dark}' stroke 'none' circle ${cx},${cy} ${cx + 8},${cy}`,
    `fill '${main}' stroke 'none' circle ${cx},${cy} ${cx + 6.5},${cy}`,
    // Specular gloss shine on head
    `fill 'rgba(255,255,255,0.85)' stroke 'none' circle ${cx - 2.5},${cy - 3} ${cx + 0.5},${cy - 3}`,
  ];

  renderMvgSprite(
    path.join(spritesDir, `player-${team}.png`),
    W,
    H,
    cmds.join('\n'),
    2
  );
}

function generateLauncherIcons() {
  // Generate 4x supersampled (448x448) rounded-square cartoon foosball medallion, then scale cleanly to 112x112 & 56x56
  const S = 112;
  const SS = S * 4;
  const frameGrad = path.join(tmpDir, 'icon-wood.png');
  const frameMask = path.join(tmpDir, 'icon-mask.png');
  const frameCut = path.join(tmpDir, 'icon-wood-cut.png');
  const iconOverlay = path.join(tmpDir, 'icon-ov.png');
  const master112 = path.join(iconsDir, 'icon-112.png');
  const master56 = path.join(iconsDir, 'icon-56.png');

  runConvert(['-size', `${SS}x${SS}`, 'gradient:#d96b27-#8b360d', `PNG32:${frameGrad}`]);

  // Render mask & overlay at full 448x448 (scale 4,4) WITHOUT premature downscaling so they match frameGrad dimensions!
  runConvert([
    '-size',
    `${SS}x${SS}`,
    'xc:none',
    '-draw',
    `scale 4,4\nfill '#ffffff' stroke 'none' roundrectangle 2,2 110,110 24,24`,
    `PNG32:${frameMask}`,
  ]);

  runConvert([frameGrad, frameMask, '-compose', 'CopyOpacity', '-composite', `PNG32:${frameCut}`]);

  const cmds = [
    // Outer cartoon ink border & warm inner bevel
    `fill 'none' stroke '#261006' stroke-width 4 roundrectangle 2,2 110,110 24,24`,
    `fill 'none' stroke 'rgba(255,212,163,0.45)' stroke-width 2.5 roundrectangle 6,6 106,106 20,20`,
    // Inner dark pit lip
    `fill '#3f1907' stroke '#1f0b03' stroke-width 2.5 roundrectangle 12,12 100,100 16,16`,
    // Lush green pitch field inside
    `fill '#2f9446' stroke 'none' roundrectangle 14,14 98,98 14,14`,
    // Subtle center turf stripe
    `fill '#38a852' stroke 'none' rectangle 38,14 74,98`,
    // Re-mask inner field rounded corners cleanly via stroke
    `fill 'none' stroke '#1f0b03' stroke-width 2.5 roundrectangle 13,13 99,99 15,15`,
    // Crisp white pitch center line & circle
    `fill 'none' stroke 'rgba(255,255,255,0.92)' stroke-width 3 line 56,15 56,97`,
    `fill 'none' stroke 'rgba(255,255,255,0.92)' stroke-width 3 circle 56,56 75,56`,
    // Chrome foosball rods behind left Blue & right Red players
    `fill '#cbd5e1' stroke '#18100c' stroke-width 1.8 rectangle 30,6 37,106`,
    `fill '#cbd5e1' stroke '#18100c' stroke-width 1.8 rectangle 75,6 82,106`,
    // Drop shadows
    `fill 'rgba(10,35,14,0.42)' stroke 'none' ellipse 35,47 10,13 0,360`,
    `fill 'rgba(10,35,14,0.42)' stroke 'none' ellipse 79,68 10,13 0,360`,
    `fill 'rgba(10,35,14,0.42)' stroke 'none' ellipse 57,58 9,8 0,360`,
    // Blue cartoon figurine (left)
    `fill '#2563eb' stroke '#0f172a' stroke-width 2.4 roundrectangle 25,30 42,60 7,7`,
    `fill '#ffffff' stroke 'none' roundrectangle 36,37 39,53 1.5,1.5`,
    `fill '#2563eb' stroke '#0f172a' stroke-width 2.2 circle 33.5,45 41,45`,
    `fill 'rgba(255,255,255,0.78)' stroke 'none' circle 31,42.5 33.4,42.5`,
    // Red cartoon figurine (right)
    `fill '#dc2626' stroke '#0f172a' stroke-width 2.4 roundrectangle 70,51 87,81 7,7`,
    `fill '#ffffff' stroke 'none' roundrectangle 73,58 76,74 1.5,1.5`,
    `fill '#dc2626' stroke '#0f172a' stroke-width 2.2 circle 78.5,66 86,66`,
    `fill 'rgba(255,255,255,0.78)' stroke 'none' circle 76,63.5 78.4,63.5`,
    // Center cartoon soccer ball
    `fill '#ffffff' stroke '#0f172a' stroke-width 2.2 circle 56,56 65,56`,
    `fill '#1e293b' stroke 'none' circle 56,56 59.5,56`,
    `fill '#1e293b' stroke 'none' circle 56,48.5 58.2,48.5`,
    `fill '#1e293b' stroke 'none' circle 63,54 65,54`,
    `fill '#1e293b' stroke 'none' circle 49,54 51,54`,
    `fill '#1e293b' stroke 'none' circle 60.5,62 62.5,62`,
    `fill '#1e293b' stroke 'none' circle 51.5,62 53.5,62`,
  ];

  runConvert([
    '-size',
    `${SS}x${SS}`,
    'xc:none',
    '-draw',
    `scale 4,4\n${cmds.join('\n')}`,
    `PNG32:${iconOverlay}`,
  ]);

  runConvert([
    frameCut,
    iconOverlay,
    '-compose',
    'Over',
    '-composite',
    '-filter',
    'Lanczos',
    '-resize',
    `${S}x${S}!`,
    `PNG32:${master112}`,
  ]);

  runConvert([
    frameCut,
    iconOverlay,
    '-compose',
    'Over',
    '-composite',
    '-filter',
    'Lanczos',
    '-resize',
    '56x56!',
    `PNG32:${master56}`,
  ]);
}

function generateOggAudio() {
  const encodeOgg = (expr, dur, filter, filename) => {
    const outPath = path.join(audioDir, filename);
    const args = ['-f', 'lavfi', '-i', `aevalsrc='${expr}':s=44100:d=${dur}`];
    if (filter) {
      args.push('-af', filter);
    }
    args.push('-c:a', 'libvorbis', '-q:a', '5', '-ar', '44100', '-ac', '1', outPath);
    runFfmpeg(args);
  };

  // 1. Crisp wooden UI click
  encodeOgg(
    '0.36*sin(2*PI*(620-340*t/0.055)*t)*exp(-48*t)+0.15*sin(2*PI*1240*t)*exp(-70*t)',
    0.06,
    'lowpass=f=3200,afade=t=out:st=0.04:d=0.02',
    'click.ogg'
  );

  // 2. Warm mahogany cabinet wall knock
  encodeOgg(
    '0.55*sin(2*PI*(240*exp(-14*t)+85)*t)*exp(-30*t)+0.22*sin(2*PI*410*t)*exp(-55*t)',
    0.09,
    'lowpass=f=1800,afade=t=out:st=0.06:d=0.03',
    'knock.ogg'
  );

  // 3. Punchy toy figurine plastic kick
  encodeOgg(
    '0.48*(sin(2*PI*(480-280*t/0.08)*t)+0.35*sin(4*PI*(480-280*t/0.08)*t))*exp(-32*t)',
    0.09,
    'lowpass=f=3600,afade=t=out:st=0.065:d=0.025',
    'kick.ogg'
  );

  // 4. Classic referee pea-whistle with realistic trill modulation
  encodeOgg(
    '0.28*(sin(2*PI*(2660+110*sin(2*PI*38*t))*t)+0.35*sin(2*PI*(2810+95*sin(2*PI*38*t))*t))*(1-exp(-45*t))',
    0.36,
    'bandpass=f=2750:w=1400,aecho=0.8:0.6:35:0.18,afade=t=in:d=0.02,afade=t=out:st=0.25:d=0.11',
    'whistle.ogg'
  );

  // 5. Blue Goal uplifting toy stadium arpeggio (C5 - E5 - G5 - C6)
  encodeOgg(
    '0.34*(if(lt(t,0.09),sin(2*PI*523.25*t)+0.25*sin(4*PI*523.25*t),0)+if(between(t,0.09,0.18),sin(2*PI*659.25*t)+0.25*sin(4*PI*659.25*t),0)+if(between(t,0.18,0.27),sin(2*PI*783.99*t)+0.25*sin(4*PI*783.99*t),0)+if(gte(t,0.27),(sin(2*PI*1046.5*t)+0.3*sin(2*PI*523.25*t))*exp(-5*(t-0.27)),0))',
    0.65,
    'lowpass=f=4500,aecho=0.8:0.7:55:0.25,afade=t=in:d=0.015,afade=t=out:st=0.45:d=0.20',
    'goal-blue.ogg'
  );

  // 6. Red Goal punchy buzzer chime (A4 - G4 - F4 - D4)
  encodeOgg(
    '0.28*(if(lt(t,0.10),sin(2*PI*440*t)+0.3*sin(6*PI*440*t),0)+if(between(t,0.10,0.20),sin(2*PI*392*t)+0.3*sin(6*PI*392*t),0)+if(between(t,0.20,0.30),sin(2*PI*349.23*t)+0.3*sin(6*PI*349.23*t),0)+if(gte(t,0.30),(sin(2*PI*293.66*t)+0.3*sin(6*PI*293.66*t))*exp(-6*(t-0.30)),0))',
    0.58,
    'lowpass=f=2400,aecho=0.8:0.7:50:0.2,afade=t=in:d=0.015,afade=t=out:st=0.40:d=0.18',
    'goal-red.ogg'
  );

  // 7. Victory champion fanfare (C5 - E5 - G5 - C6 - G5 - C6)
  encodeOgg(
    '0.32*(if(lt(t,0.11),sin(2*PI*523.25*t)+0.3*sin(4*PI*523.25*t),0)+if(between(t,0.11,0.22),sin(2*PI*659.25*t)+0.3*sin(4*PI*659.25*t),0)+if(between(t,0.22,0.33),sin(2*PI*783.99*t)+0.3*sin(4*PI*783.99*t),0)+if(between(t,0.33,0.48),sin(2*PI*1046.5*t)+0.3*sin(4*PI*1046.5*t),0)+if(between(t,0.48,0.59),sin(2*PI*783.99*t)+0.3*sin(4*PI*783.99*t),0)+if(gte(t,0.59),(sin(2*PI*1046.5*t)+0.35*sin(2*PI*523.25*t)+0.25*sin(2*PI*783.99*t))*exp(-4*(t-0.59)),0))',
    0.96,
    'lowpass=f=4800,aecho=0.8:0.75:65:0.28,afade=t=in:d=0.015,afade=t=out:st=0.72:d=0.24',
    'victory.ogg'
  );

  // 8. Defeat gentle descending cadence (G4 - F4 - E4 - C4)
  encodeOgg(
    '0.30*(if(lt(t,0.13),sin(2*PI*392*t)+0.2*sin(4*PI*392*t),0)+if(between(t,0.13,0.26),sin(2*PI*349.23*t)+0.2*sin(4*PI*349.23*t),0)+if(between(t,0.26,0.39),sin(2*PI*329.63*t)+0.2*sin(4*PI*329.63*t),0)+if(gte(t,0.39),(sin(2*PI*261.63*t)+0.25*sin(4*PI*261.63*t))*exp(-5*(t-0.39)),0))',
    0.75,
    'lowpass=f=2800,aecho=0.8:0.7:55:0.22,afade=t=in:d=0.015,afade=t=out:st=0.55:d=0.20',
    'defeat.ogg'
  );
}

console.log('Generating floor tile...');
generateFloorTile();
console.log('Generating table board...');
generateTableBoard();
console.log('Generating abacus beads...');
generateBead('bead-blue.png', '#2563eb', '#93c5fd');
generateBead('bead-red.png', '#dc2626', '#fca5a5');
console.log('Generating ball sprites...');
generateBallSprites();
console.log('Generating bushings and rods...');
generateBushing();
generateRodSprite('blue');
generateRodSprite('red');
console.log('Generating player sprites...');
generatePlayerSprites('blue');
generatePlayerSprites('red');
console.log('Generating launcher icons...');
generateLauncherIcons();
console.log('Generating OGG sound effects via ffmpeg...');
generateOggAudio();

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('All PNG sprites, launcher icons, and OGG audio generated successfully.');
