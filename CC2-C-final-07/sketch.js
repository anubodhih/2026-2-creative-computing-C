// sketch.js — p5.js 화면
//
// 규칙은 game.js, 몸동작 입력은 pose.js가 담당한다.
// 이 파일은 매 프레임 상태를 읽어서 그리기만 한다.
//
// 픽셀 아트 원칙: 480x270 논리 캔버스에 1픽셀 단위로 그리고,
// 화면에는 정수 배율로 확대해 그린다. (imageSmoothingEnabled = false)

const PAL = {
  ink: "#f7ecd6",
  dim: "#aeb5d2",
  faint: "#6f779c",
  gold: "#f2c14e",
  goldDark: "#b98c2b",
  red: "#d9482f",
  redDark: "#9e3a2e",
  jade: "#5ab0a0",
  cream: "#fff4d6",
  navy: "#0b1024",
};

// ---------------------------------------------------------------- sprites

const SPRITE_PAL = {
  k: "#2a1f2e",
  h: "#2b2038",
  n: "#e8e2ef",
  s: "#f4c9a0",
  e: "#2a1f2e",
  S: "#e79a79",
  w: "#fff6e4",
  j: "#d9482f",
  J: "#a63224",
  y: "#f2c14e",
  p: "#3d4a78",
  c: "#f4ead8",
  o: "#3a2a2a",
  t: "#fff8e8",
  r: "#c8452f",
  b: "#8fb3d9",
  g: "#f2c14e",
};

// 주인공 — 도망치는 아이 (16 x 22)
const BOY_MAP = [
  "......khhk......",
  ".....khhhhk.....",
  "....khhhhhhk....",
  "....khsssshk....",
  "....khsesesh....",
  "....khsssssh....",
  ".....kssssk.....",
  "....kjjjjjjk....",
  "...kjjjyyjjjk...",
  "..ksjjjyyjjjsk..",
  "..ksjjjjjjjjsk..",
  "...kjjjjjjjjk...",
  "....kppppppk....",
  "....kppppppk....",
  "....kppppppk....",
  "....kppppppk....",
  "....kpp..ppk....",
  "....kpp..ppk....",
  "....kpp..ppk....",
  "....kpp..ppk....",
  "....kkk..kkk....",
  "....kkk..kkk....",
];

// 주인공 2 — 같이 도망치는 아이 (16 x 22)
const GIRL_MAP = [
  "......khhk......",
  ".....khhhhk.....",
  "....khhhhhhk....",
  "....khsssshk....",
  "....khsesesh....",
  "....khsssssh....",
  ".....kssssk.....",
  "....kjjjjjjk....",
  "...kjjjyyjjjk...",
  "..ksjjjyyjjjsk..",
  "..ksjjjjjjjjsk..",
  "...kjjjjjjjjk...",
  "...kppppppppk...",
  "..kppppppppppk..",
  "..kppppppppppk..",
  "..kppppppppppk..",
  "..kppppppppppk..",
  "..kppppppppppk..",
  "...kppppppppk...",
  "....kppppppk....",
  "....kkk..kkk....",
  "...kkkk..kkkk...",
];

const GIRL_PAL = {
  ...SPRITE_PAL,
  j: "#3f9c8d",
  J: "#2c6f66",
  p: "#4a4f8a",
  y: "#fff4d6",
};

// 할머니 — 떡국을 내미는 사람 (26 x 27)
const GRANDMA_MAP = [
  "..........nnnn............",
  ".........nnnnnn...........",
  "........nnnnnnnn..........",
  "........nnssssnn..........",
  "........nssssssn..........",
  "........nseSSesn..........",
  "........nssssssn..........",
  ".........nswwsn...........",
  "..........ssss............",
  "..........kkkk............",
  "......jjjjjjjjjjjj........",
  ".....jjjjjjjjjjjjjj.......",
  "....jjjyyyyyyyyjjjj.......",
  "...sjjjyyyyyyyyjjjs.......",
  "...sjjjyyyyyyyyjjjs.......",
  "...sjjjjjjjjjjjjjjs.......",
  "....jjjjjjjjjjjjjj........",
  ".....cccccccccccc.........",
  "....cccccccccccccc........",
  "....cccccccccccccc........",
  "....cccccccccccccc........",
  "....cccccccccccccc........",
  "....cccccccccccccc........",
  ".....cccccccccccc.........",
  "......cccccccccc..........",
  "......cccccccccc..........",
  ".....kkkkkkkkkkkk.........",
];

// 떡국 그릇 (14 x 10)
const BOWL_MAP = [
  "..............",
  "..oooooooooo..",
  ".owwwwwwwwwwo.",
  ".owststststwo.",
  ".owststststwo.",
  ".owwwwwwwwwwo.",
  "..orrrrrrrro..",
  "...oooooooo...",
  "....oooooo....",
  "..............",
];

// 커다란 뚝배기 (22 x 15)
const POT_MAP = [
  "......................",
  "....oooooooooooooo....",
  "...osssssssssssssso...",
  "..osststststststtsso..",
  "..osssssssssssssssso..",
  ".oooooooooooooooooooo.",
  ".orrrrrrrrrrrrrrrrrro.",
  ".orrggggggggggggggrro.",
  ".orrrrrrrrrrrrrrrrrro.",
  ".oooooooooooooooooooo.",
  "..oooooooooooooooooo..",
  "...oooooooooooooooo...",
  "....oooooooooooooo....",
  "......................",
  "......................",
];

// 떡 조각 (8 x 6)
const CAKE_MAP = [
  "........",
  ".owwwwo.",
  "owttttwo",
  "owttttwo",
  ".owwwwo.",
  "........",
];

let game;
let poseInput;
let worldBuf;
let sprites = {};

let stars = [];
let snow = [];
let view = { scale: 1, ox: 0, oy: 0 };
let audioCtx = null;

let titleScreen;
let resultScreen;
let startBtn;
let restartBtn;
let resultShown = false;

const BONES = [
  ["nose", "left_shoulder"], ["nose", "right_shoulder"],
  ["left_shoulder", "right_shoulder"],
  ["left_shoulder", "left_elbow"], ["left_elbow", "left_wrist"],
  ["right_shoulder", "right_elbow"], ["right_elbow", "right_wrist"],
  ["left_shoulder", "left_hip"], ["right_shoulder", "right_hip"],
  ["left_hip", "right_hip"],
  ["left_hip", "left_knee"], ["right_hip", "right_knee"],
  ["left_knee", "left_ankle"], ["right_knee", "right_ankle"],
];

const HEART_MAP = [
  ".rr...rr.",
  "rrrr.rrrr",
  "rrrrrrrrr",
  "rrrrrrrrr",
  ".rrrrrrr.",
  "..rrrrr..",
  "...rrr...",
  "....r....",
];

// ---------------------------------------------------------------- setup

function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.style("display", "block");
  pixelDensity(Math.min(window.devicePixelRatio || 1, 2));

  textFont("sans-serif");
  layoutView();
  buildStars();
  buildSnow();

  worldBuf = createGraphics(WORLD_W, WORLD_H);
  worldBuf.pixelDensity(1);
  worldBuf.drawingContext.imageSmoothingEnabled = false;

  sprites = buildSprites();

  game = new Game();
  game.onEvent = onGameEvent;

  poseInput = new PoseInput();
  poseInput.init();

  titleScreen = document.getElementById("title-screen");
  resultScreen = document.getElementById("result-screen");
  startBtn = document.getElementById("start-btn");
  restartBtn = document.getElementById("restart-btn");

  startBtn.addEventListener("click", () => startGame());
  restartBtn.addEventListener("click", () => startGame());

  layoutView();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layoutView();
}

function layoutView() {
  // 창을 최대한 채우도록 배율을 잡는다. (논리 캔버스는 480x270 그대로)
  // 확대 시 imageSmoothingEnabled=false라 픽셀 경계는 선명하게 유지된다.
  const scale = Math.min(width / WORLD_W, height / WORLD_H);
  view = {
    scale,
    ox: Math.round((width - WORLD_W * scale) / 2),
    oy: Math.round((height - WORLD_H * scale) / 2),
  };

  const root = document.documentElement;
  if (root) {
    root.style.setProperty("--view-top", `${view.oy}px`);
    root.style.setProperty("--view-bottom", `${view.oy + WORLD_H * scale}px`);
  }
}

function buildStars() {
  randomSeed(20261208);
  stars = [];
  for (let i = 0; i < 70; i++) {
    stars.push({
      x: Math.floor(random(0, WORLD_W)),
      y: Math.floor(random(4, 190)),
      r: random() < 0.25 ? 2 : 1,
      tw: random(TWO_PI),
    });
  }
  randomSeed();
}

function buildSnow() {
  snow = [];
  for (let i = 0; i < 46; i++) {
    snow.push({
      x: random(0, WORLD_W),
      y: random(0, WORLD_H),
      s: random() < 0.3 ? 2 : 1,
      v: random(9, 26),
      drift: random(-7, 7),
      ph: random(TWO_PI),
    });
  }
}

function updateSnow(dt) {
  const t = millis() * 0.001;
  for (const f of snow) {
    f.y += f.v * (dt / 1000);
    f.x += Math.sin(t * 1.3 + f.ph) * 3 * (dt / 1000) + f.drift * (dt / 1000);
    if (f.y > WORLD_H + 2) {
      f.y = -2;
      f.x = random(0, WORLD_W);
    }
    if (f.x < -2) f.x = WORLD_W + 2;
    if (f.x > WORLD_W + 2) f.x = -2;
  }
}

function buildSprites() {
  return {
    boy: makeSprite(BOY_MAP, SPRITE_PAL),
    boyOld1: makeSprite(BOY_MAP, { ...SPRITE_PAL, h: "#b9b3c6" }),
    boyOld2: makeSprite(BOY_MAP, { ...SPRITE_PAL, h: "#e7e2ef", j: "#b8412c" }),
    girl: makeSprite(GIRL_MAP, GIRL_PAL),
    girlOld1: makeSprite(GIRL_MAP, { ...GIRL_PAL, h: "#b9b3c6" }),
    girlOld2: makeSprite(GIRL_MAP, { ...GIRL_PAL, h: "#e7e2ef", j: "#3a7d74" }),
    grandma: makeSprite(GRANDMA_MAP, SPRITE_PAL),
    bowl: makeSprite(BOWL_MAP, SPRITE_PAL),
    pot: makeSprite(POT_MAP, SPRITE_PAL),
    cake: makeSprite(CAKE_MAP, SPRITE_PAL),
  };
}

function makeSprite(rows, palette) {
  const w = Math.max(...rows.map((r) => r.length));
  const g = createGraphics(w, rows.length);
  g.pixelDensity(1);
  g.drawingContext.imageSmoothingEnabled = false;
  g.noStroke();
  g.clear();

  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "." || ch === " ") continue;
      g.fill(palette[ch] || "#ff00ff");
      g.rect(x, y, 1, 1);
    }
  }
  return g;
}

function spriteFor(type) {
  if (type === "pot") return sprites.pot;
  if (type === "cake") return sprites.cake;
  return sprites.bowl;
}

// ---------------------------------------------------------------- main loop

function draw() {
  const dt = Math.min(50, deltaTime || 16);

  let axis1 = 0;
  let axis2 = 0;
  if (game.state === "playing") {
    if (keyIsDown(65)) axis1 -= 1;
    if (keyIsDown(68)) axis1 += 1;
    if (keyIsDown(LEFT_ARROW)) axis2 -= 1;
    if (keyIsDown(RIGHT_ARROW)) axis2 += 1;

    if (poseInput) {
      axis1 += poseInput.leanAxis("p1", dt);
      axis2 += poseInput.leanAxis("p2", dt);
    }

    axis1 = constrain(axis1, -1, 1);
    axis2 = constrain(axis2, -1, 1);
  }

  game.update(dt, { p1: axis1, p2: axis2 });

  if (poseInput) {
    poseInput.update();
    const swings = poseInput.takeSwings();
    for (const s of swings) game.swingSpoon(s.player, s.side);
  }

  updateSnow(dt);

  renderWorld();
  renderScreen();
  syncUI();
}

// ---------------------------------------------------------------- render

function renderWorld() {
  const g = worldBuf;
  g.clear();
  g.push();
  g.drawingContext.imageSmoothingEnabled = false;

  const shake = game.shake;
  if (shake > 0.2) {
    g.translate(Math.round(random(-shake, shake)), Math.round(random(-shake, shake) * 0.5));
  }

  drawBackground(g);

  if (game.state === "title") drawTitleArt(g);
  else drawPlayScene(g);

  g.pop();
}

function renderScreen() {
  background(5, 8, 18);

  const ctx = drawingContext;
  ctx.imageSmoothingEnabled = false;
  image(worldBuf, view.ox, view.oy, WORLD_W * view.scale, WORLD_H * view.scale);
  ctx.imageSmoothingEnabled = true;

  // 게임 영역 테두리 (레터박스와 구분)
  const vw = WORLD_W * view.scale;
  const vh = WORLD_H * view.scale;
  noFill();
  stroke(rgba("#f2c14e", 18));
  strokeWeight(6);
  rect(view.ox - 3, view.oy - 3, vw + 6, vh + 6);
  stroke(rgba("#f2c14e", 55));
  strokeWeight(1);
  rect(view.ox - 0.5, view.oy - 0.5, vw + 1, vh + 1);
  noStroke();

  if (game.state === "title") return;

  if (game.state === "result") {
    noStroke();
    fill(6, 9, 20, 120);
    rect(view.ox, view.oy, WORLD_W * view.scale, WORLD_H * view.scale);
  }

  withWorldUI(() => {
    drawHud();
    drawPlayerTags();
    drawFloaters();
  });

  if (game.state === "playing") drawCameraPanel();
}

function withWorldUI(fn) {
  push();
  translate(view.ox, view.oy);
  scale(view.scale);
  fn();
  pop();
}

// ---------------------------------------------------------------- background

function drawBackground(g) {
  // 하늘 (낮은 해상도 버퍼 위에 부드러운 세로 그라데이션)
  const ctx = g.drawingContext;
  const grad = ctx.createLinearGradient(0, 0, 0, 206);
  grad.addColorStop(0, "#080d1f");
  grad.addColorStop(0.45, "#101831");
  grad.addColorStop(0.75, "#17203f");
  grad.addColorStop(1, "#1d2849");
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_W, 206);
  ctx.restore();

  // 별
  for (const st of stars) {
    const tw = 0.5 + 0.5 * Math.sin(millis() * 0.0016 + st.tw);
    g.noStroke();
    g.fill(rgba("#dfe7ff", 40 + 120 * tw));
    g.rect(st.x, st.y, st.r + 1, st.r);
  }

  // 달
  pixelCircle(g, 386, 58, 24, rgba("#f2c14e", 10));
  pixelCircle(g, 386, 58, 18, rgba("#f2c14e", 18));
  pixelCircle(g, 386, 58, 14, "#f4e0a8");
  pixelCircle(g, 390, 54, 12, "#0d1430");
  pixelCircle(g, 384, 60, 3, rgba("#d9bf85", 90));

  // 언덕
  steppedHill(g, 90, 202, 300, 54, "#141c38");
  steppedHill(g, 380, 202, 240, 40, "#17203f");

  // 한옥 담장
  drawHanok(g);

  // 눈밭
  pix(g, 0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y, "#cbd7ee");
  pix(g, 0, GROUND_Y, WORLD_W, 2, "#eef4fd");
  for (let x = 0; x < WORLD_W; x += 16) {
    const bump = (x * 7) % 3;
    pix(g, x, GROUND_Y - bump, 10, bump + 1, "#cbd7ee");
  }
  pix(g, 0, GROUND_Y + 6, WORLD_W, 2, rgba("#a7b5d3", 90));

  // 등롱
  drawLantern(g, 14, 82);
  drawLantern(g, 466, 70);

  // 눈
  for (const f of snow) {
    g.noStroke();
    g.fill(rgba("#f2f6ff", 110));
    g.rect(Math.round(f.x), Math.round(f.y), f.s, f.s);
  }
}

function drawHanok(g) {
  const top = 196;

  pix(g, 0, top, WORLD_W, GROUND_Y - top, "#221a2c");
  pix(g, 0, top, WORLD_W, 3, "#34263c");
  pix(g, 0, GROUND_Y - 4, WORLD_W, 4, "#2a1f34");

  // 기와
  for (let x = 0; x < WORLD_W; x += 9) {
    pix(g, x, top - 5, 6, 5, "#2c2338");
    pix(g, x + 1, top - 5, 4, 1, "#3b3049");
  }

  // 창호
  const windows = [
    [42, 208, 102, 28],
    [198, 208, 84, 28],
    [342, 208, 96, 28],
  ];
  for (const [wx, wy, ww, wh] of windows) {
    pix(g, wx, wy, ww, wh, "#3a3048");
    pix(g, wx + 2, wy + 2, ww - 4, wh - 4, "#453a52");
    g.noStroke();
    g.fill(rgba("#f2c14e", 14));
    g.rect(wx + 3, wy + 3, ww - 6, wh - 6);
    for (let x = wx + 10; x < wx + ww - 2; x += 12) pix(g, x, wy + 2, 1, wh - 4, "#645469");
    for (let y = wy + 9; y < wy + wh - 2; y += 10) pix(g, wx + 2, y, ww - 4, 1, "#645469");
  }

  // 색동 장식
  const stripes = ["#d9482f", "#3f7fbf", "#f2c14e", "#5ab0a0"];
  for (let i = 0; i < 4; i++) pix(g, 196 + i * 4, 200, 4, 6, stripes[i]);
  for (let i = 0; i < 4; i++) pix(g, 286 + i * 4, 200, 4, 6, stripes[3 - i]);

  // 복주머니
  pix(g, 158, 220, 6, 7, "#d9482f");
  pix(g, 160, 218, 2, 2, "#f2c14e");
  pix(g, 318, 224, 6, 7, "#c8452f");
  pix(g, 320, 222, 2, 2, "#f2c14e");
}

function steppedHill(g, cx, baseY, w, h, c) {
  for (let i = 0; i < h; i += 3) {
    const ww = Math.round((w * (1 - i / h)) / 4) * 4;
    pix(g, cx - ww / 2, baseY - i - 3, ww, 3, c);
  }
}

function drawCloud(g, cx, cy, s) {
  g.noStroke();
  const c = rgba("#9fb4e6", 16);
  pixelEllipse(g, cx, cy, 62 * s, 12 * s, c);
  pixelEllipse(g, cx - 26 * s, cy + 2 * s, 34 * s, 8 * s, c);
  pixelEllipse(g, cx + 30 * s, cy + 2 * s, 30 * s, 7 * s, c);
}

function drawLantern(g, x, y) {
  pix(g, x, 0, 1, y - 9, "#4a3b4e");
  pixelCircle(g, x, y, 13, rgba("#e05a45", 16));
  pixelCircle(g, x, y, 9, rgba("#e05a45", 26));
  pixelCircle(g, x, y, 6, "#b6432f");
  pix(g, x - 4, y - 2, 8, 2, "#e8845f");
  pix(g, x - 5, y + 4, 10, 1, "#f2c14e");
  pix(g, x - 1, y + 6, 2, 4, "#f2c14e");
  pix(g, x - 2, y + 10, 4, 1, "#d9a13c");
}

// ---------------------------------------------------------------- title art

function drawTitleArt(g) {
  const t = millis() * 0.001;

  // 카드 위쪽에 남는 공간에 맞춰 일러스트 크기를 조절한다.
  let topWorld = 180;
  const cardEl = document.querySelector("#title-screen .card");
  if (cardEl) {
    const r = cardEl.getBoundingClientRect();
    if (r.height > 0) topWorld = (r.top - view.oy) / view.scale;
  }
  const avail = Math.max(56, Math.min(190, topWorld - 4));
  const TS = Math.max(1.6, Math.min(3, (avail - 6) / 27));
  const base = avail;

  // 달빛
  pixelCircle(g, 230, 62, 92, rgba("#f2c14e", 5));
  pixelCircle(g, 230, 62, 58, rgba("#f2c14e", 4));

  // 할머니 (왼쪽 위, 떡국을 내미는 쪽)
  const gy = base - 27 * TS + Math.round(Math.sin(t * 1.8) * 1);
  drawCloud(g, 112, base - 4, 1.15);
  g.image(sprites.grandma, 70, gy, 26 * TS, 27 * TS);

  // 할머니의 뚝배기와 김
  g.image(sprites.pot, 14, base - 30, 22 * 2, 15 * 2);
  steam(g, 36, base - 34, 2.2, 5);
  steam(g, 104, base - 58, 1.4, 4);

  // 할머니가 내미는 떡국
  const bx = 158 + Math.round(Math.sin(t * 1.4) * 2);
  const by = base - 30 - 14 + Math.round(Math.sin(t * 1.9) * 3);
  g.image(sprites.bowl, bx, by, 14 * TS, 10 * TS);
  steam(g, bx + 7 * TS, by - 6, 1.4, 4);

  // 주인공들 (오른쪽, 도망치는 쪽)
  const boyY = base - 22 * TS + Math.round(Math.sin(t * 2.2) * 1);
  const boyX = 296;
  g.push();
  g.translate(boyX + 16 * TS, 0);
  g.scale(-1, 1);
  g.image(sprites.boy, 0, boyY, 16 * TS, 22 * TS);
  g.pop();

  const girlY = boyY + 4 + Math.round(Math.sin(t * 2.0 + 1.4) * 1);
  const girlX = 352;
  g.push();
  g.translate(girlX + 16 * TS, 0);
  g.scale(-1, 1);
  g.image(sprites.girl, 0, girlY, 16 * TS, 22 * TS);
  // 리본
  pix(g, 6, girlY + 2, 3, 2, "#d9482f");
  pix(g, 7, girlY + 4, 1, 2, "#f2c14e");
  g.pop();

  // 식은땀
  pix(g, boyX + 4, boyY + 16, 2, 3, "#8fb3d9");
  pix(g, girlX + 46, girlY + 26, 2, 2, "#8fb3d9");

  // 들고 있는 숟가락 (뒤쪽 손)
  pix(g, boyX - 9, boyY + 40, 18, 2, "#f2c14e");
  pix(g, boyX - 15, boyY + 36, 7, 5, "#fff4d6");
  pix(g, girlX - 8, girlY + 44, 15, 2, "#f2c14e");
  pix(g, girlX - 13, girlY + 40, 6, 4, "#fff4d6");

  // 달
  pixelCircle(g, 444, 34, 20, rgba("#f2c14e", 9));
  pixelCircle(g, 444, 34, 13, "#f4e0a8");
  pixelCircle(g, 448, 30, 11, "#0d1430");
}

function steam(g, x, y, s, count) {
  const t = millis() * 0.001;
  for (let i = 0; i < count; i++) {
    const p = (t * 0.35 + i / count) % 1;
    const yy = y - p * 26 * s;
    const xx = x + Math.sin(p * 6 + i) * 4 * s;
    g.noStroke();
    g.fill(rgba("#fff6e4", 90 * (1 - p)));
    g.rect(Math.round(xx), Math.round(yy), Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(2 * s)));
  }
}

// ---------------------------------------------------------------- play scene

function drawPlayScene(g) {
  drawGrandma(g);

  // 위험 예고
  for (const w of game.warnings) {
    const p = 1 - w.t / w.total; // 0 → 1
    const blink = 0.35 + 0.65 * Math.abs(Math.sin(millis() * 0.012));
    const spr = spriteFor(w.type);
    g.tint(255, 60 + 140 * blink);
    g.image(spr, Math.round(w.x - spr.width / 2), 42);
    g.noTint();

    // 아래로 향하는 화살표
    const a = Math.round(120 + 100 * blink);
    g.noStroke();
    g.fill(rgba("#f2c14e", a));
    const ay = 58 + Math.round(p * 4);
    g.rect(w.x - 3, ay, 6, 1);
    g.rect(w.x - 2, ay + 1, 4, 1);
    g.rect(w.x - 1, ay + 2, 2, 1);
  }

  // 낙하물
  for (const o of game.objects) {
    const spr = spriteFor(o.type);
    g.image(spr, Math.round(o.x - o.w / 2), Math.round(o.y - o.h / 2));
  }

  drawPlayer(g, "p1");
  drawPlayer(g, "p2");

  // 파티클
  for (const p of game.particles) {
    const a = Math.round(255 * Math.min(1, Math.max(0, p.life)));
    g.noStroke();
    g.fill(rgba(p.color, a));
    g.rect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
}

function drawGrandma(g) {
  const bob = Math.round(Math.sin(millis() * 0.0018));
  const x = 70;
  const y = 34 + bob;

  pixelCircle(g, x + 13, y + 14, 24, rgba("#f2c14e", 6));
  drawCloud(g, x + 12, y + 30, 0.55);

  g.image(sprites.grandma, x, y);

  // 국자
  pix(g, x + 25, y + 16, 12, 1, "#c99a2e");
  pix(g, x + 25, y + 17, 12, 1, "#f2c14e");
  pixelCircle(g, x + 38, y + 18, 3, "#4a3a4e");
  pixelCircle(g, x + 38, y + 18, 2, "#fff4d6");
  steam(g, x + 38, y + 12, 0.8, 3);
}

function drawPlayer(g, id) {
  const p = game.players[id];
  const y = Math.round(p.y);

  const isP1 = id === "p1";
  let spr = isP1 ? sprites.boy : sprites.girl;
  if (p.ageGain === 1) spr = isP1 ? sprites.boyOld1 : sprites.girlOld1;
  else if (p.ageGain >= 2) spr = isP1 ? sprites.boyOld2 : sprites.girlOld2;

  const bob = p.walking && Math.sin(millis() * 0.02 + (isP1 ? 0 : 1.6)) > 0 ? -1 : 0;
  const py = y + bob;

  // 그림자
  g.noStroke();
  g.fill(rgba("#5c6b8c", 80));
  pixelEllipse(g, p.x, GROUND_Y + 1, 8, 2, rgba("#5c6b8c", 80));

  const stunned = p.stun > 0;
  const blink = p.invuln > 0 && Math.floor(millis() / 90) % 2 === 0;
  if (stunned) g.tint(155, 165, 195, 220);
  else if (blink) g.tint(255, 110);

  const x = Math.round(p.x - 8);
  const ox = p.facing < 0 ? 0 : x;

  g.push();
  if (p.facing < 0) {
    g.translate(x + 16, 0);
    g.scale(-1, 1);
  }
  g.image(spr, ox, py);

  // P2는 머리에 작은 리본
  if (!isP1) {
    pix(g, ox + 12, py + 3, 2, 2, "#d9482f");
    pix(g, ox + 13, py + 5, 1, 2, "#f2c14e");
  }
  g.pop();
  g.noTint();

  if (stunned) {
    // 기절 표시: 머리 위로 도는 별
    const t = millis() * 0.006;
    for (let i = 0; i < 3; i++) {
      const a = t + i * 2.1;
      pix(g, p.x + Math.cos(a) * 9, py - 6 + Math.sin(a) * 2.4, 2, 2, "#ffe6a8");
    }
  } else {
    // 숟가락 (들고 있는 손)
    const f = p.facing;
    const handX = p.x + f * 7;
    const handY = py + 13;
    pix(g, handX + (f > 0 ? 0 : -2), handY, 2, 4, "#f2c14e");
    pix(g, handX - 1, handY + 3, 4, 3, "#fff4d6");

    if (p.swing.active > 0) drawSwingArc(g, p, py, isP1);
  }
}

function drawSwingArc(g, p, py, isP1) {
  const total = CONFIG.swingActiveMs;
  const t = 1 - p.swing.active / total; // 0 → 1
  const f = p.facing;
  const cx = p.x;
  const cy = py + 11;
  const radius = 17;
  const startA = -1.25;
  const endA = 0.5;
  const a = startA + (endA - startA) * Math.min(1, t * 1.9);
  const accent = isP1 ? "#ffe6a8" : "#bff3e8";

  // 잔상
  for (let i = 0; i < 8; i++) {
    const aa = a - i * 0.12;
    if (aa < startA) continue;
    const pxp = cx + Math.cos(aa) * radius * f;
    const pyp = cy + Math.sin(aa) * radius * 0.95;
    const alpha = Math.round((1 - i / 8) * 210 * (1 - t * 0.35));
    g.noStroke();
    g.fill(rgba(accent, alpha));
    g.rect(Math.round(pxp), Math.round(pyp), 2, 2);
  }

  // 숟가락 끝
  const sx = cx + Math.cos(a) * (radius + 5) * f;
  const sy = cy + Math.sin(a) * (radius + 5);
  g.noStroke();
  g.fill("#fff4d6");
  g.rect(Math.round(sx), Math.round(sy), 3, 2);
  g.fill("#f2c14e");
  g.rect(Math.round(sx - (f > 0 ? 3 : 0)), Math.round(sy + 2), 3, 3);
}

// ---------------------------------------------------------------- HUD

function drawHud() {
  // 남은 시간 게이지 (상단)
  noStroke();
  fill(rgba("#05070f", 150));
  rect(0, 0, WORLD_W, 3);
  const ratio = game.timeRatio;
  const barColor = ratio > 0.5 ? "#7cec9f" : ratio > 0.25 ? "#f2c14e" : "#ff7077";
  fill(rgba(barColor, 230));
  rect(0, 0, WORLD_W * ratio, 3);

  // 하트 + 쳐낸 개수 (플레이어별)
  for (let i = 0; i < CONFIG.playerHearts; i++) {
    drawHeart(14 + i * 22, 9, i < game.players.p1.hearts, 2);
    drawHeart(448 - i * 22, 9, i < game.players.p2.hearts, 2);
  }

  const p1 = game.players.p1;
  const p2 = game.players.p2;
  const p1Extra =
    p1.stun > 0
      ? ` · 기절 ${Math.ceil(p1.stun / 1000)}s`
      : ` · +${p1.ageGain}살${p1.combo > 1 ? ` · x${p1.combo}` : ""}`;
  const p2Extra =
    p2.stun > 0
      ? ` · 기절 ${Math.ceil(p2.stun / 1000)}s`
      : ` · +${p2.ageGain}살${p2.combo > 1 ? ` · x${p2.combo}` : ""}`;
  hudText(`P1 ${p1.deflected}그릇${p1Extra}`, 14, 27, 5.4, "#f2c14e", LEFT, true);
  hudText(`P2 ${p2.deflected}그릇${p2Extra}`, 466, 27, 5.4, "#7ad7c6", RIGHT, true);

  // 타이머
  const left = Math.ceil(game.timeLeftMs / 1000);
  const mm = Math.floor(left / 60);
  const ss = left % 60;
  hudText(`남은 시간 ${mm}:${String(ss).padStart(2, "0")}`, 240, 6, 7.2, PAL.ink, CENTER, true);

  const bw = 152;
  const bx = 240 - bw / 2;
  noStroke();
  fill(rgba("#ffffff", 26));
  rect(bx, 21, bw, 3, 1.5);
  fill(rgba(barColor, 235));
  rect(bx, 21, bw * ratio, 3, 1.5);

  hudText(`${game.stage + 1}막 · ${game.stageName}`, 240, 27, 4.8, PAL.faint, CENTER);

  // 카메라를 쓸 수 없을 때 짧게 안내
  if (poseInput && (poseInput.cameraFailed || poseInput.modelFailed) && game.elapsed < 12000) {
    const msg = poseInput.modelFailed ? "몸동작 인식 불가 · 키보드로 플레이" : "웹캠 없음 · 키보드로 플레이";
    hudText(msg, 240, 35.5, 4.4, PAL.faint, CENTER);
  }
}

function drawHeart(x, y, filled, cell) {
  for (let r = 0; r < HEART_MAP.length; r++) {
    for (let c = 0; c < HEART_MAP[r].length; c++) {
      if (HEART_MAP[r][c] !== "r") continue;
      noStroke();
      fill(filled ? "#e0584a" : "#333a5a");
      rect(x + c * cell, y + r * cell, cell, cell);
    }
  }
  if (filled) {
    noStroke();
    fill(rgba("#ffd0c4", 200));
    rect(x + cell, y + cell, cell, cell);
  } else {
    noStroke();
    fill(rgba("#000000", 60));
    rect(x + cell, y + cell, cell, cell);
  }
}

function hudText(str, x, y, size, color, align = LEFT, bold = false) {
  textAlign(align, TOP);
  textSize(size);
  textStyle(bold ? BOLD : NORMAL);
  noStroke();
  fill(rgba("#05070f", 210));
  text(str, x + 0.5, y + 0.6);
  fill(color);
  text(str, x, y);
  textStyle(NORMAL);
}

function drawFloaters() {
  for (const f of game.floaters) {
    const a = Math.min(1, Math.max(0, f.life * 1.6));
    textAlign(CENTER, CENTER);
    textSize(f.size);
    textStyle(BOLD);
    noStroke();
    fill(rgba("#05070f", 190 * a));
    text(f.text, f.x + 0.5, f.y + 0.6);
    fill(rgba(f.color, 255 * a));
    text(f.text, f.x, f.y);
    textStyle(NORMAL);
  }
}

function drawPlayerTags() {
  const tags = [
    { id: "p1", label: "P1", color: "#f2c14e" },
    { id: "p2", label: "P2", color: "#7ad7c6" },
  ];

  for (const tag of tags) {
    const p = game.players[tag.id];
    const stunned = p.stun > 0;
    const label = stunned ? `${tag.label} 기절 ${Math.ceil(p.stun / 1000)}초` : tag.label;
    const color = stunned ? "#ff9c8c" : tag.color;

    textAlign(CENTER, BOTTOM);
    textSize(4.6);
    textStyle(BOLD);
    noStroke();
    fill(rgba("#05070f", 180));
    text(label, p.x + 0.4, p.y - 2.6);
    fill(rgba(color, 225));
    text(label, p.x, p.y - 3);
  }
  textStyle(NORMAL);
}

// ---------------------------------------------------------------- camera

function drawCameraPanel() {
  if (!poseInput || !poseInput.cameraReady || !poseInput.video) return;
  const newest = Math.min(poseInput.trackAge("p1"), poseInput.trackAge("p2"));
  const visible = newest < 2600 || game.elapsed < 9000;
  if (!visible) return;

  const r = { x: 390, y: 38, w: 78, h: 58 };
  const video = poseInput.video;
  const vw = poseInput.videoWidth();
  const vh = poseInput.videoHeight();

  withWorldUI(() => {
    noStroke();
    fill(rgba("#05070f", 205));
    rect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 2);
    noFill();
    stroke(rgba("#f2c14e", 110));
    strokeWeight(0.6);
    rect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 2);

    push();
    translate(r.x + r.w, r.y);
    scale(-1, 1);
    image(video, 0, 0, r.w, r.h);
    pop();

    noStroke();
    fill(rgba("#05070f", 30));
    rect(r.x, r.y, r.w, r.h);

    // 스켈레톤 (P1 금색 · P2 청록)
    const px = (p) => r.x + r.w - (p.x / vw) * r.w;
    const py = (p) => r.y + (p.y / vh) * r.h;

    for (const entry of poseInput.preview) {
      const kp = toKeypointMap(entry.pose);
      const accent = entry.player === "p1" ? "#f2c14e" : "#7ad7c6";

      stroke(rgba(accent, 195));
      strokeWeight(1.1);
      for (const [a, b] of BONES) {
        const ka = kp[a];
        const kb = kp[b];
        if (conf(ka) < 0.2 || conf(kb) < 0.2) continue;
        line(px(ka), py(ka), px(kb), py(kb));
      }

      noStroke();
      for (const k of Object.values(kp)) {
        if (conf(k) < 0.2) continue;
        fill(rgba("#f2f6ff", 220));
        circle(px(k), py(k), 1.8);
      }

      // 든 손 강조
      const tr = poseInput.tracks[entry.player];
      for (const side of ["left", "right"]) {
        const wr = kp[`${side}_wrist`];
        if (conf(wr) < 0.25) continue;
        if (tr && tr.arm[side]) {
          fill(rgba(accent, 245));
          circle(px(wr), py(wr), 5);
        }
      }
    }

    hudText("웹캠", r.x + 3, r.y + 2, 4.4, PAL.gold, LEFT, true);
    if (poseInput.visibleCount() < 2 && newest > 1200) {
      hudText("두 사람을 비춰 주세요", r.x + r.w - 3, r.y + r.h - 7, 4, PAL.dim, RIGHT);
    }
  });
}

// ---------------------------------------------------------------- UI

function startGame() {
  ensureAudio();
  resultShown = false;
  game.start();
  poseInput.resetForRun();
  poseInput.enableCamera();

  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

function syncUI() {
  const showTitle = game.state === "title";
  if (titleScreen) titleScreen.classList.toggle("hidden", !showTitle);

  const reveal = game.state === "result" && game.sinceResult >= CONFIG.resultRevealMs;
  if (resultScreen) resultScreen.classList.toggle("hidden", !reveal);

  if (reveal && !resultShown) {
    resultShown = true;
    fillResultScreen();
    if (restartBtn) restartBtn.focus({ preventScroll: true });
  }
  if (game.state !== "result") resultShown = false;
}

function fillResultScreen() {
  const r = game.result;
  if (!r) return;

  const card = resultScreen.querySelector(".card");
  card.dataset.accent = r.accent;

  document.getElementById("result-title").textContent = r.title;
  document.getElementById("result-lines").innerHTML = r.lines
    .map((line) => `<p>${line}</p>`)
    .join("");

  const elapsed = Math.round(r.elapsedMs / 1000);
  const mm = Math.floor(elapsed / 60);
  const ss = elapsed % 60;

  const stats = [
    { label: "P1 쳐낸 떡국", value: `${r.p1Deflected}그릇` },
    { label: "P2 쳐낸 떡국", value: `${r.p2Deflected}그릇` },
    { label: "P1 기절", value: `${r.p1Stun}회` },
    { label: "P2 기절", value: `${r.p2Stun}회` },
  ];

  document.getElementById("result-stats").innerHTML = stats
    .map(
      (s) =>
        `<div class="stat"><span class="stat-label">${s.label}</span><span class="stat-value">${s.value}</span></div>`
    )
    .join("");

  document.getElementById("result-time").textContent =
    `${mm}:${String(ss).padStart(2, "0")} 경기 종료 · 점수 ${r.score.toLocaleString("ko-KR")}`;
}

// ---------------------------------------------------------------- input

function keyPressed() {
  if (game.state === "playing") {
    if (keyCode === 32) {
      game.swingSpoon("p1");
      return false;
    }
    if (keyCode === UP_ARROW) {
      game.swingSpoon("p2");
      return false;
    }
  }

  // 스페이스/화살표로 페이지가 스크롤되지 않게
  if (keyCode === 32 || keyCode === LEFT_ARROW || keyCode === RIGHT_ARROW || keyCode === UP_ARROW) {
    return false;
  }
}

// ---------------------------------------------------------------- audio

function onGameEvent(type) {
  switch (type) {
    case "start":
      playTone(392, 0.12, 0.03);
      playTone(523, 0.12, 0.03, "sine", 0.1);
      playTone(659, 0.2, 0.03, "sine", 0.2);
      break;
    case "swing":
      playTone(430, 0.05, 0.014, "triangle");
      break;
    case "deflect":
      playTone(720, 0.07, 0.02, "triangle");
      playTone(960, 0.08, 0.016, "sine", 0.05);
      break;
    case "hit":
      playTone(190, 0.18, 0.035, "sawtooth");
      playTone(120, 0.24, 0.03, "sine", 0.08);
      break;
    case "stun":
      playTone(220, 0.3, 0.03, "triangle");
      playTone(146, 0.5, 0.03, "sine", 0.12);
      break;
    case "revive":
      playTone(523, 0.1, 0.025);
      playTone(784, 0.18, 0.025, "sine", 0.09);
      break;
    case "splat":
      playTone(150, 0.08, 0.012, "triangle");
      break;
    case "stage":
      playTone(523, 0.08, 0.02);
      playTone(784, 0.14, 0.02, "sine", 0.08);
      break;
    case "finish":
      playTone(523, 0.24, 0.03);
      playTone(659, 0.24, 0.03, "sine", 0.12);
      playTone(784, 0.42, 0.03, "sine", 0.24);
      break;
  }
}

function ensureAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (err) {
    audioCtx = null;
  }
}

function playTone(freq, dur, vol = 0.03, type = "sine", delay = 0) {
  if (!audioCtx) return;
  try {
    const t0 = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  } catch (err) {
    // 오디오 실패는 게임 진행에 영향 없음
  }
}

// ---------------------------------------------------------------- pixel helpers

const _rgbCache = new Map();

function rgbOf(hex) {
  if (_rgbCache.has(hex)) return _rgbCache.get(hex);
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  _rgbCache.set(hex, rgb);
  return rgb;
}

function rgba(hex, a) {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${a / 255})`;
}

function pix(g, x, y, w, h, c) {
  g.noStroke();
  g.fill(c);
  g.rect(Math.round(x), Math.round(y), w, h);
}

function pixelCircle(g, cx, cy, r, c) {
  g.noStroke();
  g.fill(c);
  for (let dy = -r; dy <= r; dy++) {
    const hw = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
    g.rect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 + 1, 1);
  }
}

function pixelEllipse(g, cx, cy, rx, ry, c) {
  g.noStroke();
  g.fill(c);
  for (let dy = -ry; dy <= ry; dy++) {
    const hw = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    if (hw <= 0) continue;
    g.rect(Math.round(cx - hw), Math.round(cy + dy), hw * 2 + 1, 1);
  }
}
