/* 시선 (GAZE)
 * Creative Computing 2 — 기말과제
 * p5.js only / no build step
 */

/* global p5, loadImage, createCanvas, createGraphics, resizeCanvas, image,
   tint, noTint, push, pop, translate, scale, rotate, fill, noFill, noStroke,
   stroke, strokeWeight, rect, ellipse, circle, text, textAlign, textSize,
   textFont, background, random, shuffle, constrain, dist, keyIsDown,
   keyCode, LEFT_ARROW, RIGHT_ARROW, UP_ARROW, DOWN_ARROW, deltaTime, width,
   height, windowWidth, windowHeight, pixelDensity, frameRate, drawingContext,
   millis, TWO_PI, CENTER, LEFT, RIGHT */

const VW = 1920;
const VH = 1080;
const WORLD_W = 7680;          // 4 screens
const ZONES = 4;

const ZONE_NAMES = ['달빛 숲', '안개 숲', '이끼 숲', '깊은 숲'];

const EYE_WARN = 0.2;          // 눈이 완전히 떠오르기까지의 예고(초)
const EYE_MAX = 10;            // 눈을 뜬 최대 시간(초)
const GAME_TIME = 180;         // 전체 제한 시간(초)
const MOVE_SPEED = 220;        // 이동 속도(px/초)
const CATCH_GRACE = 0.2;       // 발각 판정 유예(초)
const PENALTY = 10;            // 발각 시 차감 시간(초)

const FONT = 'AppleMyungjo, Batang, serif';

let art = {};
let worldBG = null;

let gameState = 'title';       // title | countdown | playing | result

let player = { x: 260, y: 940, faceLeft: false, moving: false, walk: 0 };
let eyes = [];
let fragments = [];
let fireflies = [];

let nameChars = [];
let lastName = [];
let collectedFlags = [];
let fragmentCount = 0;

let cameraX = 0;
let currentZone = 0;
let zoneMsgT = 0;
let tutorialT = 0;

let timeLeft = GAME_TIME;
let eyeState = 'closed';       // closed | opening | open
let eyeTimer = 0;
let pendingCatch = false;
let graceTimer = 0;
let caughtThisOpen = false;
let penaltyLock = 0;

let flash = 0;
let shake = 0;
let catchMsgT = 0;
let countdown = 0;
let result = null;
let catchCount = 0;
let elapsed = 0;

let muted = false;
let audioCtx = null;

/* ------------------------------------------------------------------ */
/* p5 lifecycle                                                        */
/* ------------------------------------------------------------------ */

function preload() {
  art.forest = loadImage('assets/forest.png');
  art.eyeOpen = loadImage('assets/eye_open.png');
  art.eyeClosed = loadImage('assets/eye_closed.png');
  art.fragment = loadImage('assets/name_fragment.png');
  art.panel = loadImage('assets/ui_panel.png');
  art.character = loadImage('assets/character.png');
  for (let i = 1; i <= 4; i++) {
    art['right' + i] = loadImage('assets/character_right_' + i + '.png');
    art['left' + i] = loadImage('assets/character_left_' + i + '.png');
  }
}

function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent('game');
  pixelDensity(1);
  frameRate(60);
  textFont(FONT);

  worldBG = buildWorld();
  buildEyes();
  buildFireflies();
  setupUI();
  resetScene();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

/* ------------------------------------------------------------------ */
/* world construction                                                  */
/* ------------------------------------------------------------------ */

function buildWorld() {
  const g = createGraphics(WORLD_W, VH);
  g.pixelDensity(1);

  const crops = [
    { sx: 0, sw: 1760 },
    { sx: 140, sw: 1660 },
    { sx: 60, sw: 1720 },
    { sx: 210, sw: 1620 },
  ];

  for (let i = 0; i < ZONES; i++) {
    const c = crops[i];
    g.image(art.forest, i * VW, 0, VW, VH, c.sx, 0, c.sw, VH);
  }

  decorateWorld(g);
  drawSeamFog(g);
  drawGroundVignette(g);
  return g;
}

function decorateWorld(g) {
  g.noStroke();

  // 안개 숲: 낮게 깔리는 물안개
  for (let i = 0; i < 14; i++) {
    g.fill(190, 220, 215, 12);
    g.ellipse(VW + i * 130, 745 + (i % 3) * 45, 540, 110);
  }

  // 이끼 숲: 길가의 이끼 patches
  for (let i = 0; i < 12; i++) {
    g.fill(70, 105, 55, 42);
    g.ellipse(2 * VW + i * 165, 948 + (i % 2) * 16, 170 + (i % 3) * 40, 24);
  }

  // 깊은 숲: 짙은 밤안개
  for (let i = 0; i < 12; i++) {
    g.fill(18, 22, 46, 30);
    g.ellipse(3 * VW + i * 160, 690 + (i % 3) * 55, 700, 170);
  }

  // 안개 숲: 길가의 갈대
  for (const cx of [2060, 2620, 3160, 3620]) {
    for (let k = 0; k < 9; k++) {
      g.stroke(18, 38, 24, 170);
      g.strokeWeight(3);
      g.line(cx + k * 7, 1012, cx + k * 7 - 8, 880 + (k % 3) * 22);
    }
    g.noStroke();
  }

  // 이끼 숲: 이끼 덮인 바위
  for (const rx of [4050, 4620, 5150, 5500]) {
    const w = 220 + ((rx / 10) % 70);
    g.fill(26, 36, 28, 200);
    g.ellipse(rx, 1002, w, 104);
    g.fill(48, 78, 44, 110);
    g.ellipse(rx - 26, 978, w * 0.62, 36);
    g.fill(64, 96, 58, 60);
    g.ellipse(rx - 40, 972, w * 0.32, 18);
  }

  // 깊은 숲: 마른 가지
  for (const dx of [5880, 6140, 6520, 6810, 7120, 7400]) {
    g.stroke(12, 16, 12, 220);
    g.strokeWeight(7);
    g.line(dx, 1010, dx - 60, 800);
    g.strokeWeight(4);
    g.line(dx - 30, 910, dx - 130, 850);
    g.line(dx - 42, 870, dx + 30, 800);
    g.line(dx - 50, 940, dx + 60, 900);
    g.noStroke();
  }
}

function drawSeamFog(g) {
  for (let i = 1; i < ZONES; i++) {
    const x = i * VW;

    // 넓고 옅은 안개
    const wide = g.drawingContext.createLinearGradient(x - 380, 0, x + 380, 0);
    wide.addColorStop(0, 'rgba(6,10,9,0)');
    wide.addColorStop(0.35, 'rgba(6,10,9,0.22)');
    wide.addColorStop(0.5, 'rgba(6,10,9,0.38)');
    wide.addColorStop(0.65, 'rgba(6,10,9,0.22)');
    wide.addColorStop(1, 'rgba(6,10,9,0)');
    g.drawingContext.save();
    g.drawingContext.fillStyle = wide;
    g.drawingContext.fillRect(x - 380, 0, 760, VH);
    g.drawingContext.restore();

    // 경계선을 가리는 짙은 안개
    const core = g.drawingContext.createLinearGradient(x - 120, 0, x + 120, 0);
    core.addColorStop(0, 'rgba(5,9,8,0)');
    core.addColorStop(0.35, 'rgba(5,9,8,0.82)');
    core.addColorStop(0.5, 'rgba(5,9,8,0.96)');
    core.addColorStop(0.65, 'rgba(5,9,8,0.82)');
    core.addColorStop(1, 'rgba(5,9,8,0)');
    g.drawingContext.save();
    g.drawingContext.fillStyle = core;
    g.drawingContext.fillRect(x - 120, 0, 240, VH);
    g.drawingContext.restore();
  }
}


function drawGroundVignette(g) {
  const grad = g.drawingContext.createLinearGradient(0, 960, 0, VH);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.drawingContext.save();
  g.drawingContext.fillStyle = grad;
  g.drawingContext.fillRect(0, 960, WORLD_W, VH - 960);
  g.drawingContext.restore();
}

function buildEyes() {
  const layouts = [
    [
      { x: 320, y: 455, s: 1.05 },
      { x: 770, y: 315, s: 0.56 },
      { x: 1210, y: 270, s: 0.46 },
      { x: 1600, y: 575, s: 0.95 },
      { x: 205, y: 735, s: 0.36 },
      { x: 1765, y: 770, s: 0.34 },
    ],
    [
      { x: 280, y: 330, s: 0.5 },
      { x: 640, y: 600, s: 0.9 },
      { x: 1100, y: 280, s: 0.45 },
      { x: 1480, y: 450, s: 1.0 },
      { x: 1800, y: 700, s: 0.32 },
    ],
    [
      { x: 360, y: 620, s: 0.75 },
      { x: 820, y: 350, s: 0.5 },
      { x: 1200, y: 640, s: 1.0 },
      { x: 1580, y: 300, s: 0.45 },
      { x: 1730, y: 760, s: 0.36 },
    ],
    [
      { x: 250, y: 430, s: 1.0 },
      { x: 700, y: 720, s: 0.4 },
      { x: 1050, y: 330, s: 0.55 },
      { x: 1450, y: 580, s: 0.9 },
      { x: 1780, y: 300, s: 0.4 },
    ],
  ];

  eyes = [];
  for (let z = 0; z < ZONES; z++) {
    for (const e of layouts[z]) {
      eyes.push({
        x: z * VW + e.x,
        y: e.y,
        s: e.s,
        a: e.y > 700 ? 0.85 : 1,
      });
    }
  }
}

function buildFireflies() {
  fireflies = [];
  for (let z = 0; z < ZONES; z++) {
    const count = z === 1 ? 26 : z === 2 ? 18 : 10;
    for (let i = 0; i < count; i++) {
      fireflies.push({
        x: z * VW + random(80, VW - 80),
        y: random(520, 900),
        phase: random(TWO_PI),
        speed: random(0.35, 0.85),
      });
    }
  }
}

/* ------------------------------------------------------------------ */
/* UI (DOM)                                                            */
/* ------------------------------------------------------------------ */

function setupUI() {
  const input = document.getElementById('nameInput');
  const startBtn = document.getElementById('startBtn');
  const err = document.getElementById('nameError');

  function validate() {
    const chars = Array.from(input.value.trim());
    const noSpace = chars.filter((c) => !/\s/.test(c));
    const ok =
      noSpace.length >= 2 &&
      noSpace.length <= 4 &&
      noSpace.length === chars.length;

    startBtn.disabled = !ok;
    if (!input.value) err.textContent = '';
    else if (!ok) err.textContent = '이름은 공백 없이 2~4글자로 입력해 주세요.';
    else err.textContent = '';
    return ok;
  }

  input.addEventListener('input', validate);
  input.addEventListener('compositionend', validate);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (validate()) startFromUI();
    }
  });

  startBtn.addEventListener('click', startFromUI);

  document.getElementById('restartBtn').addEventListener('click', () => {
    if (lastName.length) startGame(lastName.slice());
  });

  document.getElementById('changeNameBtn').addEventListener('click', () => {
    document.getElementById('endScreen').classList.add('hidden');
    document.getElementById('startScreen').classList.remove('hidden');
    gameState = 'title';
    nameChars = [];
    lastName = [];
    resetScene();
    input.focus();
  });

  validate();
  setTimeout(() => input.focus(), 300);
}

function startFromUI() {
  const chars = Array.from(
    document.getElementById('nameInput').value.trim()
  ).filter((c) => !/\s/.test(c));
  if (chars.length < 2 || chars.length > 4) return;
  startGame(chars);
}

/* ------------------------------------------------------------------ */
/* game state                                                          */
/* ------------------------------------------------------------------ */

function startGame(chars) {
  lastName = chars.slice();
  nameChars = chars.slice();
  resetScene();

  document.getElementById('startScreen').classList.add('hidden');
  document.getElementById('endScreen').classList.add('hidden');
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }

  initAudio();
  gameState = 'countdown';
  countdown = 3.0;
  tone(330, 0.25, 'sine', 0.04);
}

function resetScene() {
  timeLeft = GAME_TIME;
  eyeState = 'closed';
  eyeTimer = 0;
  pendingCatch = false;
  graceTimer = 0;
  caughtThisOpen = false;
  penaltyLock = 0;

  flash = 0;
  shake = 0;
  catchMsgT = 0;
  result = null;
  catchCount = 0;
  elapsed = 0;

  cameraX = 0;
  currentZone = 0;
  zoneMsgT = 0;
  tutorialT = 0;

  fragmentCount = 0;
  collectedFlags = new Array(nameChars.length).fill(false);

  player.x = 260;
  player.y = 940;
  player.faceLeft = false;
  player.moving = false;
  player.walk = 0;

  fragments = makeFragments(nameChars);
}

function makeFragments(chars) {
  if (!chars || chars.length === 0) return [];

  const n = chars.length;
  const zones = [
    [600, 1300],
    [2500, 3300],
    [4400, 5400],
    [6300, 7200],
  ];

  const chosen = [];
  for (let i = 0; i < n; i++) {
    chosen.push(zones[Math.floor((i * zones.length) / n)]);
  }
  if (n > 1) chosen[n - 1] = zones[zones.length - 1];
  shuffle(chosen, true);

  const slots = [];
  for (let i = 0; i < n; i++) slots.push({ ch: chars[i], slot: i });
  shuffle(slots, true);

  return slots.map((item, i) => ({
    ch: item.ch,
    slot: item.slot,
    x: random(chosen[i][0], chosen[i][1]),
    y: random(895, 950),
    collected: false,
    phase: random(TWO_PI),
    rot: random(-0.07, 0.07),
  }));
}

function endGame(winner, reason) {
  if (gameState === 'result') return;
  gameState = 'result';
  result = { winner, reason };
  pendingCatch = false;

  elapsed = Math.max(0, Math.min(GAME_TIME, GAME_TIME - timeLeft));

  const titleEl = document.getElementById('endTitle');
  const textEl = document.getElementById('endText');
  const nameEl = document.getElementById('endName');
  const statsEl = document.getElementById('endStats');

  if (winner === 'player') {
    titleEl.textContent = '이름을 되찾았다';
    textEl.textContent =
      '숲의 시선을 피해, 잃어버린 이름을 다시 새겼습니다.';
    nameEl.textContent = nameChars.join(' ');
    tone(523, 0.3, 'sine', 0.05);
    tone(659, 0.3, 'sine', 0.05, 0.18);
    tone(784, 0.55, 'sine', 0.05, 0.36);
  } else {
    titleEl.textContent = '시선에 붙잡히다';
    textEl.textContent =
      reason === 'caught'
        ? '남은 시간을 모두 잃었습니다. 숲의 눈이 당신을 삼켰습니다.'
        : '3분이 지나도록 이름을 완성하지 못했습니다. 숲의 눈이 당신을 삼켰습니다.';
    nameEl.textContent = nameChars
      .map((ch, i) => (collectedFlags[i] ? ch : '○'))
      .join(' ');
    tone(392, 0.35, 'sine', 0.05);
    tone(294, 0.5, 'sine', 0.05, 0.2);
    tone(196, 0.7, 'sine', 0.05, 0.42);
  }

  statsEl.textContent =
    '걸린 시간 ' + formatTime(elapsed) + ' · 발각 ' + catchCount + '회';

  document.getElementById('endScreen').classList.remove('hidden');
}

/* ------------------------------------------------------------------ */
/* update                                                              */
/* ------------------------------------------------------------------ */

function update(dt) {
  flash = Math.max(0, flash - dt * 2.4);
  shake = Math.max(0, shake - dt * 55);
  catchMsgT = Math.max(0, catchMsgT - dt);
  penaltyLock = Math.max(0, penaltyLock - dt);
  zoneMsgT = Math.max(0, zoneMsgT - dt);

  if (gameState === 'countdown') {
    countdown -= dt;
    if (countdown <= 0) {
      countdown = 0;
      gameState = 'playing';
      tutorialT = 8;
      tone(440, 0.3, 'sine', 0.045);
      tone(660, 0.35, 'sine', 0.045, 0.12);
    }
    return;
  }

  if (gameState !== 'playing') return;

  timeLeft -= dt;
  if (timeLeft <= 0) {
    timeLeft = 0;
    endGame('observer', 'time');
    return;
  }

  stepEyes(dt);
  if (gameState !== 'playing') return;

  stepPlayer(dt);
  if (gameState !== 'playing') return;

  stepCollect(dt);
  if (gameState !== 'playing') return;

  updateCamera(dt);
  tutorialT = Math.max(0, tutorialT - dt);
}

function stepEyes(dt) {
  if (eyeState === 'opening') {
    eyeTimer += dt;
    if (eyeTimer >= EYE_WARN) {
      eyeState = 'open';
      eyeTimer = 0;
      caughtThisOpen = false;
      pendingCatch = isMoveKeyDown();
      graceTimer = 0;
      if (pendingCatch) tone(180, 0.18, 'triangle', 0.03);
    }
  } else if (eyeState === 'open') {
    eyeTimer += dt;
    if (eyeTimer >= EYE_MAX) closeEyes();
  }
}

function stepPlayer(dt) {
  const canMove = eyeState !== 'open';

  let dx = 0;
  let dy = 0;
  if (canMove && penaltyLock <= 0) {
    if (keyIsDown(LEFT_ARROW)) dx -= 1;
    if (keyIsDown(RIGHT_ARROW)) dx += 1;
    if (keyIsDown(UP_ARROW)) dy -= 1;
    if (keyIsDown(DOWN_ARROW)) dy += 1;
  }

  const moving = dx !== 0 || dy !== 0;
  player.moving = moving;

  if (moving) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;

    player.x = constrain(player.x + dx * MOVE_SPEED * dt, 110, WORLD_W - 110);
    player.y = constrain(player.y + dy * MOVE_SPEED * 0.5 * dt, 895, 965);

    if (dx < -0.01) player.faceLeft = true;
    if (dx > 0.01) player.faceLeft = false;
    player.walk += dt;
  } else {
    player.walk = 0;
  }

  // 눈이 완전히 떠지는 순간 이미 움직이고 있었다면 0.2초 안에 멈춰야 한다.
  if (eyeState === 'open' && !caughtThisOpen && pendingCatch) {
    if (!isMoveKeyDown()) {
      pendingCatch = false;
    } else {
      graceTimer += dt;
      if (graceTimer >= CATCH_GRACE) getCaught();
    }
  }
}

function stepCollect(dt) {
  if (eyeState === 'open') return;

  for (const f of fragments) {
    if (f.collected) continue;
    f.phase += dt;

    const d = dist(player.x, player.y - 40, f.x, f.y - 34);
    if (d < 70) {
      f.collected = true;
      collectedFlags[f.slot] = true;
      fragmentCount += 1;

      tone(660, 0.16, 'sine', 0.055);
      tone(990, 0.22, 'sine', 0.045, 0.08);

      if (fragmentCount >= nameChars.length) {
        endGame('player', 'name');
        return;
      }
    }
  }
}

function updateCamera(dt) {
  const target = constrain(player.x - VW * 0.34, 0, WORLD_W - VW);
  cameraX += (target - cameraX) * Math.min(1, dt * 5);

  const z = constrain(Math.floor(player.x / VW), 0, ZONES - 1);
  if (z !== currentZone) {
    currentZone = z;
    zoneMsgT = 2.8;
  }
}

function getCaught() {
  caughtThisOpen = true;
  pendingCatch = false;
  graceTimer = 0;
  penaltyLock = 1.0;

  timeLeft = Math.max(0, timeLeft - PENALTY);
  catchCount += 1;
  flash = 1;
  shake = 16;
  catchMsgT = 1.5;

  tone(90, 0.4, 'sawtooth', 0.06);
  tone(70, 0.5, 'sawtooth', 0.05, 0.08);

  if (timeLeft <= 0) endGame('observer', 'caught');
}

function isMoveKeyDown() {
  return (
    keyIsDown(LEFT_ARROW) ||
    keyIsDown(RIGHT_ARROW) ||
    keyIsDown(UP_ARROW) ||
    keyIsDown(DOWN_ARROW)
  );
}

function closeEyes() {
  if (eyeState !== 'open') return;
  eyeState = 'closed';
  eyeTimer = 0;
  pendingCatch = false;
  graceTimer = 0;
  tone(140, 0.22, 'sine', 0.03);
}

function onA() {
  if (gameState !== 'playing') return;

  if (eyeState === 'closed') {
    eyeState = 'opening';
    eyeTimer = 0;
    tone(220, 0.25, 'sine', 0.035);
  } else if (eyeState === 'open') {
    closeEyes();
  }
}

/* ------------------------------------------------------------------ */
/* draw                                                                */
/* ------------------------------------------------------------------ */

function draw() {
  const dt = Math.min(deltaTime / 1000, 0.05);
  update(dt);

  background(7, 10, 9);

  const s = Math.min(width / VW, height / VH);
  const ox = (width - VW * s) / 2;
  const oy = (height - VH * s) / 2;

  push();
  translate(ox, oy);
  scale(s);

  drawWorldBackground();
  drawMist();

  const sx = shake > 0 ? random(-shake, shake) : 0;
  const sy = shake > 0 ? random(-shake, shake) : 0;

  push();
  translate(-cameraX + sx, sy);
  drawFireflies();
  drawEyes();
  drawFragments();
  drawPlayer();
  drawSeamForeground();
  pop();

  drawGazeOverlay(sx, sy);
  pop();

  if (flash > 0) {
    noStroke();
    fill(140, 12, 6, 130 * flash);
    rect(0, 0, width, height);
  }

  if (gameState === 'playing' || gameState === 'countdown') {
    drawHUD(s);
    drawBottomHints(s);
  }
  drawZoneLabel(s);
  drawCompass(s);
  drawTutorial(s);
  drawMessages(s);
  if (gameState === 'countdown') drawCountdown();
}

function drawWorldBackground() {
  if (worldBG) {
    image(worldBG, 0, 0, VW, VH, cameraX, 0, VW, VH);
  } else if (art.forest) {
    image(art.forest, 0, 0, VW, VH);
  } else {
    background(10, 14, 12);
  }
}

function drawMist() {
  const t = millis() / 1000;
  noStroke();
  for (let i = 0; i < 3; i++) {
    const x = ((t * 9 + i * 430 - cameraX * 0.3) % (VW + 900)) - 450;
    fill(188, 208, 202, 9);
    ellipse(x, 640 + i * 92, 1050, 150);
  }
}

function drawFireflies() {
  const t = millis() / 1000;
  noStroke();
  for (const f of fireflies) {
    if (f.x < cameraX - 40 || f.x > cameraX + VW + 40) continue;
    const bob = Math.sin(t * f.speed + f.phase) * 6;
    const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + f.phase));
    fill(255, 205, 120, 18 * a);
    circle(f.x, f.y + bob, 18);
    fill(255, 225, 150, 170 * a);
    circle(f.x, f.y + bob, 3);
  }
}

function eyeOpenAmount() {
  if (eyeState === 'open') return 1;
  if (eyeState === 'opening') return constrain(eyeTimer / EYE_WARN, 0, 1);
  return 0;
}

function drawEyes() {
  const amt = eyeOpenAmount();

  for (const e of eyes) {
    if (e.x < cameraX - 380 || e.x > cameraX + VW + 380) continue;

    const flip = player.x < e.x;
    push();
    translate(e.x, e.y);
    scale(flip ? -e.s : e.s, e.s);

    if (amt > 0 && art.eyeOpen) {
      drawingContext.save();
      drawingContext.shadowBlur = 46;
      drawingContext.shadowColor =
        'rgba(165, 28, 16, ' + 0.75 * amt * e.a + ')';
      tint(255, 255 * amt * e.a);
      image(art.eyeOpen, -190, -90, 380, 180);
      noTint();
      drawingContext.restore();
    }

    if (amt < 1 && art.eyeClosed) {
      tint(255, 255 * (1 - amt) * e.a);
      image(art.eyeClosed, -190, -90, 380, 180);
      noTint();
    }

    pop();
  }
}

function drawFragments() {
  for (const f of fragments) {
    if (f.collected) continue;
    if (f.x < cameraX - 160 || f.x > cameraX + VW + 160) continue;

    const fy = f.y - 34 + Math.sin(f.phase * 1.7) * 4;
    push();
    translate(f.x, fy);
    rotate(f.rot + Math.sin(f.phase * 1.3) * 0.02);

    if (art.fragment) {
      drawingContext.save();
      drawingContext.shadowBlur = 22;
      drawingContext.shadowColor = 'rgba(255, 205, 130, 0.85)';
      image(art.fragment, -52, -34, 104, 68);
      drawingContext.restore();
    } else {
      noStroke();
      fill(235, 220, 180);
      rect(-52, -34, 104, 68);
    }

    noStroke();
    textAlign(CENTER, CENTER);
    textSize(32);
    fill(52, 32, 16);
    text(f.ch, 0, 1);
    pop();
  }
}

function drawPlayer() {
  noStroke();
  fill(0, 0, 0, 90);
  ellipse(player.x, player.y - 4, 110, 22);

  let frame = 1;
  if (player.moving) frame = (Math.floor(player.walk * 9) % 4) + 1;

  const side = player.faceLeft ? 'left' : 'right';
  const im = art[side + frame] || art[side + '1'] || art.character;
  if (im) image(im, player.x - 80, player.y - 200, 160, 200);
}

function drawSeamForeground() {
  for (let i = 1; i < ZONES; i++) {
    const x = i * VW;
    if (x < cameraX - 360 || x > cameraX + VW + 360) continue;

    noStroke();
    fill(7, 12, 10, 235);
    ellipse(x, 1046, 360, 150);

    fill(10, 16, 13, 246);
    beginShape();
    vertex(x - 58, VH + 10);
    vertex(x - 26, 270);
    vertex(x + 20, 245);
    vertex(x + 62, VH + 10);
    endShape(CLOSE);

    stroke(10, 16, 13, 246);
    strokeWeight(24);
    line(x - 2, 520, x - 190, 400);
    line(x - 8, 620, x + 180, 520);
    strokeWeight(11);
    line(x - 180, 400, x - 250, 320);
    line(x + 172, 518, x + 260, 610);
    line(x - 4, 760, x - 150, 690);

    noStroke();
    fill(12, 22, 16, 235);
    ellipse(x - 200, 390, 120, 62);
    ellipse(x + 182, 520, 130, 66);
    ellipse(x - 152, 686, 96, 50);

    stroke(28, 40, 32, 100);
    strokeWeight(3);
    line(x - 12, 930, x - 6, 560);
    line(x + 8, 880, x + 2, 500);
    noStroke();
  }
}

function drawGazeOverlay(sx, sy) {
  const amt = eyeOpenAmount();
  if (amt <= 0) return;

  const ctx = drawingContext;
  const cx = player.x - cameraX + sx;
  const cy = player.y - 110 + sy;
  const g = ctx.createRadialGradient(cx, cy, 150, cx, cy, 680);
  g.addColorStop(0, 'rgba(20,0,0,0)');
  g.addColorStop(0.55, 'rgba(30,4,2,' + 0.16 * amt + ')');
  g.addColorStop(1, 'rgba(18,0,0,' + 0.64 * amt + ')');

  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
  ctx.restore();

  noFill();
  stroke(130, 22, 14, 70 * amt);
  strokeWeight(8);
  rect(4, 4, VW - 8, VH - 8);
  noStroke();
}

/* ------------------------------------------------------------------ */
/* screen-space UI                                                     */
/* ------------------------------------------------------------------ */

function hudScale() {
  return constrain(width / 1920, 0.45, 1.1);
}

function drawHUD(s) {
  const hs = hudScale();
  push();
  translate(width / 2 - 960 * hs, 0);
  scale(hs);

  if (art.panel) {
    image(art.panel, 650, 18, 620, 177);
  } else {
    noStroke();
    fill(232, 216, 182, 235);
    rect(650, 18, 620, 177, 6);
  }

  // ---- 남은 시간 ----
  noStroke();
  textAlign(LEFT, CENTER);
  textSize(15);
  fill(92, 66, 38);
  text('남은 시간', 700, 80);

  const danger = timeLeft <= 30;
  textSize(40);
  fill(danger ? 150 : 45, danger ? 40 : 28, danger ? 28 : 16);
  text(formatTime(timeLeft), 700, 120);

  // ---- 이름 ----
  const n = nameChars.length || 2;
  const spacing = 46;
  const startX = 960 - ((n - 1) * spacing) / 2;

  textAlign(CENTER, CENTER);
  textSize(14);
  fill(92, 66, 38);
  text('이름', 960, 76);

  for (let i = 0; i < n; i++) {
    const cx = startX + i * spacing;
    if (collectedFlags[i]) {
      textSize(38);
      fill(48, 28, 14);
      text(nameChars[i], cx, 114);
    } else {
      noFill();
      stroke(103, 76, 46, 120);
      strokeWeight(1.5);
      rect(cx - 17, 92, 34, 42, 4);
      noStroke();
    }
  }

  // ---- 시선 상태 ----
  let label = '감김';
  let sub = 'A · 뜨기';
  let col = [55, 38, 22];

  if (eyeState === 'opening') {
    label = '뜨는 중';
    sub = '곧 응시';
    col = [146, 82, 24];
  } else if (eyeState === 'open') {
    label = '응시 중';
    sub = Math.ceil(EYE_MAX - eyeTimer) + '초';
    col = [152, 40, 28];
  }

  textAlign(RIGHT, CENTER);
  textSize(15);
  fill(92, 66, 38);
  text('시선', 1215, 76);

  textSize(26);
  fill(col[0], col[1], col[2]);
  text(label, 1215, 112);

  textSize(14);
  fill(92, 66, 38);
  text(sub, 1215, 142);

  pop();
}

function drawBottomHints(s) {
  const hs = hudScale();
  const h = 40 * hs;
  noStroke();
  fill(0, 0, 0, 120);
  rect(0, height - h, width, h);

  const fs = Math.max(11, 17 * hs);
  fill(235, 225, 200, 170);
  textSize(fs);
  textAlign(LEFT, CENTER);
  text('P1   A   눈 뜨기 / 감기', 24 * hs, height - h / 2);

  textAlign(RIGHT, CENTER);
  text('P2   ← →   이동', width - 24 * hs, height - h / 2);

  textAlign(CENTER, CENTER);
  fill(235, 225, 200, 120);
  text(muted ? 'M   소리 켜기' : 'M   소리 끄기', width / 2, height - h / 2);
}

function drawCompass(s) {
  if (gameState !== 'playing') return;

  let nearest = null;
  let best = Infinity;
  for (const f of fragments) {
    if (f.collected) continue;
    const d = Math.abs(f.x - player.x);
    if (d < best) {
      best = d;
      nearest = f;
    }
  }
  if (!nearest) return;

  const screenX = nearest.x - cameraX;
  if (screenX >= 90 && screenX <= VW - 90) return;

  const hs = hudScale();
  const left = screenX < VW / 2;
  const fs = Math.max(11, 15 * hs);
  const distM = Math.max(1, Math.round(best / 100));
  const label = left
    ? '◀  ' + nearest.ch + ' 조각 · ' + distM + 'm'
    : nearest.ch + ' 조각 · ' + distM + 'm  ▶';

  textSize(fs);
  textAlign(left ? LEFT : RIGHT, CENTER);
  fill(240, 226, 196, 210);
  text(label, left ? 24 * hs : width - 24 * hs, height * 0.5);
}

function drawTutorial(s) {
  if (gameState !== 'playing' || tutorialT <= 0) return;

  const hs = hudScale();
  const a = Math.min(1, tutorialT * 1.3);
  const bw = Math.min(width - 32, 700 * hs);
  const bh = 60 * hs;
  const bx = (width - bw) / 2;
  const by = height - 40 * hs - bh - 16 * hs;

  noStroke();
  fill(8, 10, 9, 165 * a);
  rect(bx, by, bw, bh, 6);

  textAlign(CENTER, CENTER);
  fill(238, 228, 202, 225 * a);
  textSize(Math.max(11, 14 * hs));
  text('P1  A : 눈 뜨기 / 감기      P2  ← → : 이동', width / 2, by + bh * 0.32);

  fill(222, 165, 140, 215 * a);
  textSize(Math.max(10, 12 * hs));
  text(
    '눈이 뜨면 즉시 멈추세요 · 움직이면 남은 시간 -10초',
    width / 2,
    by + bh * 0.72
  );
}

function drawZoneLabel(s) {
  if (zoneMsgT <= 0) return;
  const hs = hudScale();
  const a = Math.min(1, zoneMsgT * 1.4, (2.8 - zoneMsgT) * 5);
  if (a <= 0) return;

  fill(232, 222, 198, 195 * a);
  textAlign(CENTER, CENTER);
  textSize(Math.max(13, 25 * hs));
  text(
    '— ' + ZONE_NAMES[currentZone] + ' —',
    width / 2,
    18 * hs + 177 * hs + 30 * hs
  );
}

function drawMessages(s) {
  if (catchMsgT > 0) {
    const a = Math.min(1, catchMsgT * 2);
    textAlign(CENTER, CENTER);
    textSize(Math.max(22, Math.min(width, height) * 0.05));
    fill(196, 52, 36, 255 * a);
    text('들켰다!   -10초', width / 2, height * 0.34);
  }
}

function drawCountdown() {
  noStroke();
  fill(0, 0, 0, 135);
  rect(0, 0, width, height);

  const num = Math.max(1, Math.ceil(countdown));
  textAlign(CENTER, CENTER);
  fill(238, 226, 198);
  textSize(Math.min(width, height) * 0.16);
  text(num, width / 2, height / 2 - 20);

  textSize(Math.max(16, Math.min(width, height) * 0.026));
  fill(210, 195, 170);
  text('숲의 눈이 감겨 있습니다', width / 2, height / 2 + Math.min(width, height) * 0.13);
}

function formatTime(t) {
  const s = Math.max(0, Math.ceil(t));
  const m = Math.floor(s / 60);
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

/* ------------------------------------------------------------------ */
/* input                                                               */
/* ------------------------------------------------------------------ */

function keyPressed() {
  if ((key === 'm' || key === 'M') && gameState === 'playing') {
    muted = !muted;
    return false;
  }
  if (
    keyCode === LEFT_ARROW ||
    keyCode === RIGHT_ARROW ||
    keyCode === UP_ARROW ||
    keyCode === DOWN_ARROW
  ) {
    return false;
  }
  return true;
}

function keyReleased() {
  if ((key === 'a' || key === 'A') && gameState === 'playing') {
    onA();
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* audio (optional, synthesized)                                       */
/* ------------------------------------------------------------------ */

function initAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try {
        audioCtx = new AC();
      } catch (e) {
        audioCtx = null;
      }
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}

function tone(freq, dur, type, vol, delay) {
  if (!audioCtx || muted) return;

  const t = audioCtx.currentTime + (delay || 0);
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol || 0.05, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}
