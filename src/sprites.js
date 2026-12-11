// Preloads pre-rendered PNG sprites for zero-lag Canvas 2D blitting on KaiOS.

const SPRITE_FILES = {
  floorTile: './sprites/floor-tile.png',
  tableBoard: './sprites/table-board.png',
  beadBlue: './sprites/bead-blue.png',
  beadRed: './sprites/bead-red.png',
  ball: './sprites/ball.png',
  bushing: './sprites/bushing.png',
  rodBlue: './sprites/rod-blue.png',
  rodRed: './sprites/rod-red.png',
  playerBlue: './sprites/player-blue.png',
  playerRed: './sprites/player-red.png',
  kicklegBlue: './sprites/kickleg-blue.png',
  kicklegRed: './sprites/kickleg-red.png',
};

export const sprites = {};

Object.keys(SPRITE_FILES).forEach((key) => {
  const img = new Image();
  img._ready = false;
  img.onload = () => {
    img._ready = img.naturalWidth > 0 && img.naturalHeight > 0;
  };
  img.onerror = () => {
    img._ready = false;
  };
  img.src = SPRITE_FILES[key];
  sprites[key] = img;
});

export function isSpriteReady(img) {
  return Boolean(img && img._ready && img.complete && img.naturalWidth > 0);
}
