/* ============================================================
   줄다리기 — 하고 싶은 일 vs 현실적인 일
   p5.js · 2인용 로컬 게임
   ============================================================ */

const TEAM = {
  left: {
    name: "하고 싶은 일",
    subtitle: "지금 원하는 것",
    keys: ["A", "S", "D", "F"],
    codes: ["KeyA", "KeyS", "KeyD", "KeyF"],
    rgb: [228, 87, 46],
  },
  right: {
    name: "현실적인 일",
    subtitle: "지금 해야 하는 것",
    keys: ["J", "K", "L", ";"],
    codes: ["KeyJ", "KeyK", "KeyL", "Semicolon"],
    rgb: [47, 111, 237],
  },
};

const CODE_TO_TEAM = {
  KeyA: "left",
  KeyS: "left",
  KeyD: "left",
  KeyF: "left",
  KeyJ: "right",
  KeyK: "right",
  KeyL: "right",
  Semicolon: "right",
};

const GAME_MS = 60000;
const WIN_AT = 1;
const PULL_BASE = 0.03;
const WRONG_PUSH = 0.015;
const MISS_PUSH = 0.008;
const COMBO_MAX = 15;
const KEY_WINDOW_BASE = 1150;
const KEY_WINDOW_MIN = 680;

let state = "title"; // title | countdown | play | over
let knot = 0; // -1 (왼쪽 승리) .. +1 (오른쪽 승리)
let comboTrack = { left: 0, right: 0 };
let pressFlash = { left: 0, right: 0 };
let slipFlash = { left: 0, right: 0 };
let missFlash = { left: 0, right: 0 };

const prompt = {
  left: {
    active: null,
    deadline: 0,
    windowMs: KEY_WINDOW_BASE,
    stunUntil: 0,
    wrongAt: -9999,
    missAt: -9999,
    changedAt: -9999,
  },
  right: {
    active: null,
    deadline: 0,
    windowMs: KEY_WINDOW_BASE,
    stunUntil: 0,
    wrongAt: -9999,
    missAt: -9999,
    changedAt: -9999,
  },
};

let particles = [];
let shake = 0;
let remainingMs = GAME_MS;
let countdownStart = 0;
let gameStart = 0;
let winner = null;
let score = { left: 0, right: 0 };
let roundNo = 1;
let matchOver = false;
let roundEndAt = 0;
let muted = false;
let u = 1;

const anim = {
  left: { pull: 0, slip: 0 },
  right: { pull: 0, slip: 0 },
};

let finalReason = "";

let audioCtx = null;

/* ---------- p5 lifecycle ---------- */

function setup() {
  createCanvas(windowWidth, windowHeight);
  textFont("sans-serif");
  textAlign(CENTER, CENTER);
  frameRate(60);

  window.addEventListener("keydown", onKeyDown);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function draw() {
  u = constrain(Math.min(width / 1200, height / 800), 0.72, 1.4);

  updateGame();
  updateParticles();
  drawBackground();
  drawDecor();

  if (state === "title") {
    drawIdleRope();
    drawTitleCard();
  } else {
    drawField();
    drawPanels();
    drawParticles();
    if (state === "countdown") drawCountdown();
    if (state === "over") drawResultCard();
  }
}

/* ---------- game flow ---------- */

function startRound() {
  resetRound();
  state = "countdown";
  countdownStart = millis();
  ensureAudio();
}

function startMatch() {
  score = { left: 0, right: 0 };
  roundNo = 1;
  matchOver = false;
  startRound();
}

function startNextRound() {
  if (matchOver) {
    startMatch();
    return;
  }
  roundNo++;
  startRound();
}

function resetRound() {
  knot = 0;
  comboTrack = { left: 0, right: 0 };
  pressFlash = { left: 0, right: 0 };
  slipFlash = { left: 0, right: 0 };
  missFlash = { left: 0, right: 0 };
  particles = [];
  shake = 0;
  remainingMs = GAME_MS;
  winner = null;
  roundEndAt = 0;
  anim.left.pull = 0;
  anim.left.slip = 0;
  anim.right.pull = 0;
  anim.right.slip = 0;

  for (const id of ["left", "right"]) {
    const p = prompt[id];
    p.active = null;
    p.deadline = 0;
    p.windowMs = KEY_WINDOW_BASE;
    p.stunUntil = 0;
    p.wrongAt = -9999;
    p.missAt = -9999;
    p.changedAt = -9999;
  }
}

function goHome() {
  state = "title";
  resetRound();
}

function finish(w, reason) {
  if (state !== "play") return;
  state = "over";
  winner = w;
  finalReason = reason;

  if (w === "left" || w === "right") score[w]++;
  matchOver = score.left >= 3 || score.right >= 3;
  roundEndAt = matchOver ? 0 : millis();

  if (matchOver) {
    spawnConfetti();
    playFanfare(w);
  } else {
    playRoundWin(w);
  }
}

function updateGame() {
  if (
    state === "over" &&
    !matchOver &&
    roundEndAt !== 0 &&
    millis() - roundEndAt >= 5000
  ) {
    startNextRound();
    return;
  }

  if (state === "countdown" && millis() - countdownStart > 3200) {
    state = "play";
    gameStart = millis();
    beginPrompts();
  }

  if (state === "play") {
    const now = millis();
    remainingMs = Math.max(0, GAME_MS - (now - gameStart));

    for (const id of ["left", "right"]) {
      const p = prompt[id];
      if (p.active && now >= p.deadline) {
        comboTrack[id] = 0;
        p.missAt = now;
        missFlash[id] = 1;
        anim[id].slip = 1;
        shake = Math.max(shake, 4);
        knot += (id === "left" ? 1 : -1) * MISS_PUSH;
        beep(170, 0.08, 0.03);
        choosePrompt(id, now);
      }
    }

    if (knot <= -WIN_AT) finish("left", "push");
    else if (knot >= WIN_AT) finish("right", "push");
    else if (remainingMs <= 0) {
      let w = knot < 0 ? "left" : "right";
      if (Math.abs(knot) < 0.0001) {
        w = comboTrack.left >= comboTrack.right ? "left" : "right";
      }
      finish(w, "time");
    }
  }

  for (const id of ["left", "right"]) {
    pressFlash[id] *= 0.86;
    slipFlash[id] *= 0.9;
    missFlash[id] *= 0.9;
    anim[id].pull *= 0.85;
    anim[id].slip *= 0.88;
  }
  shake *= 0.82;
}

function beginPrompts() {
  const now = millis();
  comboTrack = { left: 0, right: 0 };
  choosePrompt("left", now);
  choosePrompt("right", now);
}

function choosePrompt(id, now) {
  const codes = TEAM[id].codes;
  const p = prompt[id];

  let next = codes[Math.floor(Math.random() * codes.length)];
  while (next === p.active) {
    next = codes[Math.floor(Math.random() * codes.length)];
  }

  p.active = next;
  p.changedAt = now;
  p.windowMs = Math.max(KEY_WINDOW_MIN, KEY_WINDOW_BASE - comboTrack[id] * 42);
  p.deadline = now + p.windowMs;
}

function onKeyDown(e) {
  if (e.repeat) return;

  if (e.code === "KeyM") {
    muted = !muted;
    return;
  }

  if (state === "title") {
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      startMatch();
    }
    return;
  }

  if (state === "over") {
    if (e.code === "KeyR" || e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      if (matchOver) startMatch();
      else startNextRound();
    } else if (e.code === "Escape") {
      e.preventDefault();
      goHome();
    }
    return;
  }

  const team = CODE_TO_TEAM[e.code];
  if (!team) return;

  if (state === "play" || state === "countdown") e.preventDefault();
  if (state !== "play") return;

  pressKey(team, e.code);
}

function mousePressed() {
  if (state === "title") {
    startMatch();
  } else if (state === "over") {
    if (matchOver) startMatch();
    else startNextRound();
  }
  return false;
}

function pressKey(team, code) {
  const now = millis();
  const p = prompt[team];

  if (!p.active || now < p.stunUntil) return;

  pressFlash[team] = 1;

  if (code === p.active) {
    comboTrack[team] = Math.min(comboTrack[team] + 1, COMBO_MAX);
    anim[team].pull = 1;

    const comboMul = 1 + comboTrack[team] * 0.055;
    knot += (team === "left" ? -1 : 1) * PULL_BASE * comboMul;

    shake = Math.max(shake, 2.2);
    spawnBurst(team, 4, false);
    beep((team === "left" ? 330 : 440) + comboTrack[team] * 14, 0.035, 0.018);
    choosePrompt(team, now);
  } else {
    // 표시된 키가 아닌 키를 누르면 로프가 상대편으로 넘어간다.
    comboTrack[team] = 0;
    p.wrongAt = now;
    p.stunUntil = now + 260;
    p.deadline = now + p.windowMs;
    slipFlash[team] = 1;
    anim[team].slip = 1;
    shake = Math.max(shake, 7);
    knot += (team === "left" ? 1 : -1) * WRONG_PUSH;
    spawnBurst(team, 8, true);
    beep(115, 0.07, 0.035);
  }
}

/* ---------- layout helpers ---------- */

function getLayout() {
  const cx = width / 2;
  const halfSpan = width * 0.34;
  return {
    cx,
    ropeY: height * 0.52,
    halfSpan,
    knotX: cx + knot * halfSpan,
    handLeftX: cx - halfSpan,
    handRightX: cx + halfSpan,
  };
}

function tc(id, alpha = 255) {
  const [r, g, b] = TEAM[id].rgb;
  return color(r, g, b, alpha);
}

function formatTime(ms) {
  const total = Math.ceil(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/* ---------- drawing ---------- */

function drawBackground() {
  const ctx = drawingContext;
  const g = ctx.createLinearGradient(0, 0, width, 0);
  g.addColorStop(0, "#fff7ef");
  g.addColorStop(0.48, "#fffaf3");
  g.addColorStop(0.52, "#f2f6ff");
  g.addColorStop(1, "#eef4ff");
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function getTitleLayout() {
  const cw = Math.min(700, width * 0.64);
  const ch = Math.min(560, height * 0.86);
  const left = width / 2 - cw / 2;
  const top = height / 2 - ch / 2;
  return {
    cw,
    ch,
    left,
    top,
    cx: width / 2,
    start: { x: width / 2 - 150, y: top + ch * 0.605, w: 300, h: 52 },
  };
}

function drawTitleCard() {
  const L = getTitleLayout();
  const { cw, ch, cx, top } = L;

  noStroke();
  fill(60, 40, 20, 16);
  rect(cx - cw / 2 + 3, top + 9, cw, ch, 28);
  fill(255, 255, 255, 255);
  rect(cx - cw / 2, top, cw, ch, 28);
  noFill();
  stroke(40, 30, 20, 12);
  strokeWeight(1);
  rect(cx - cw / 2, top, cw, ch, 28);

  noStroke();
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(11 * u);
  fill(140, 128, 116);
  text("랜덤 키 줄다리기 · 2인용 · 5판 3선승", cx, top + ch * 0.07);

  fill(43, 38, 34);
  textSize(Math.min(34 * u, cw * 0.058));
  text("하고 싶은 일 vs 현실적인 일", cx, top + ch * 0.16);

  textStyle(NORMAL);
  textSize(12.5 * u);
  fill(95, 86, 77);
  text("각자 화면에 표시되는 키를 정확히 누르세요.", cx, top + ch * 0.285);

  // 경고
  const warnY = top + ch * 0.335;
  noStroke();
  fill(228, 87, 46, 20);
  rect(cx - Math.min(cw * 0.38, 270), warnY - 16 * u, Math.min(cw * 0.76, 540), 32 * u, 9);
  textStyle(BOLD);
  textSize(11.5 * u);
  fill(202, 72, 43);
  text("틀리거나 놓치면 로프가 상대 편으로 넘어갑니다!", cx, warnY);

  // 키 안내
  const keyY = top + ch * 0.462;
  const leftX = cx - cw * 0.23;
  const rightX = cx + cw * 0.23;

  textStyle(BOLD);
  textSize(13 * u);
  fill(228, 87, 46);
  text("하고 싶은 일", leftX, keyY);
  fill(47, 111, 237);
  text("현실적인 일", rightX, keyY);

  textStyle(NORMAL);
  textSize(10 * u);
  fill(140, 128, 116);
  text("키보드 절반씩", cx, keyY + 4);

  const keySize = Math.min(36 * u, cw * 0.052);
  const keyGap = keySize * 1.08;
  for (let i = 0; i < 4; i++) {
    drawTitleKey(
      leftX + (i - 1.5) * keyGap,
      keyY + 38,
      TEAM.left.keys[i],
      228,
      87,
      46,
      keySize
    );
    drawTitleKey(
      rightX + (i - 1.5) * keyGap,
      keyY + 38,
      TEAM.right.keys[i],
      47,
      111,
      237,
      keySize
    );
  }

  // 시작 안내
  const s = L.start;
  fill(43, 38, 34);
  rect(s.x, s.y, s.w, s.h, 15);
  textStyle(BOLD);
  textSize(13 * u);
  fill(255);
  text("Space 또는 클릭으로 시작", cx, s.y + s.h / 2 + 1);

  // 안내
  textStyle(NORMAL);
  textSize(10.5 * u);
  fill(145, 134, 122);
  text("키보드만으로 즐기는 2인용 게임", cx, top + ch * 0.8);
  fill(165, 155, 145);
  textSize(9 * u);
  text("M 키로 소리 끄기 · 라운드 60초 · 먼저 3승", cx, top + ch * 0.86);
}

function drawTitleKey(x, y, label, r, g, b, size) {
  noStroke();
  fill(255);
  rect(x - size / 2, y - size / 2, size, size, 9);
  noFill();
  stroke(r, g, b, 120);
  strokeWeight(1.4);
  rect(x - size / 2, y - size / 2, size, size, 9);
  noStroke();
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(size * 0.42);
  fill(r, g, b);
  text(label, x, y + 1);
}

function drawResultCard() {
  const cw = Math.min(560, width * 0.88);
  const ch = Math.min(320, height * 0.55);
  const cx = width / 2;
  const top = height / 2 - ch / 2;

  noStroke();
  fill(255, 250, 244, 120);
  rect(0, 0, width, height);

  fill(60, 40, 20, 18);
  rect(cx - cw / 2 + 3, top + 8, cw, ch, 26);
  fill(255, 255, 255, 252);
  rect(cx - cw / 2, top, cw, ch, 26);
  noFill();
  stroke(40, 30, 20, 12);
  strokeWeight(1);
  rect(cx - cw / 2, top, cw, ch, 26);

  let eyebrow = finalReason === "push" ? "로프를 밀어냈습니다" : "시간 종료";
  let title = "무승부 라운드";
  let desc = "이번 라운드는 승부가 나지 않았습니다.";
  let accent = [110, 100, 90];

  if (winner === "left") {
    title = matchOver ? "하고 싶은 일의 최종 승리" : "하고 싶은 일, 라운드 승리";
    desc = matchOver
      ? "하고 싶은 일이 현실을 끝까지 끌어당겼습니다. 오늘은 마음이 이겼습니다."
      : "다음 라운드에서 현실이 뒤집을 수 있습니다.";
    accent = [228, 87, 46];
  } else if (winner === "right") {
    title = matchOver ? "현실적인 일의 최종 승리" : "현실적인 일, 라운드 승리";
    desc = matchOver
      ? "현실이 마음을 단단히 붙잡았습니다. 해야 할 일을 해냈습니다."
      : "다음 라운드에서 마음이 뒤집을 수 있습니다.";
    accent = [47, 111, 237];
  }

  if (matchOver) eyebrow = "3승 달성 · 최종 결과";

  noStroke();
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(11 * u);
  fill(accent[0], accent[1], accent[2], 210);
  text(eyebrow, cx, top + ch * 0.13);

  fill(43, 38, 34);
  textSize(Math.min(28 * u, cw * 0.058));
  text(title, cx, top + ch * 0.3);

  textStyle(NORMAL);
  textSize(12 * u);
  fill(100, 90, 80);
  text(desc, cx, top + ch * 0.45);

  // 스코어
  textStyle(BOLD);
  textSize(26 * u);
  fill(tc("left"));
  text(score.left, cx - 34 * u, top + ch * 0.64);
  fill(120, 110, 100, 190);
  text(":", cx, top + ch * 0.635);
  fill(tc("right"));
  text(score.right, cx + 34 * u, top + ch * 0.64);

  textStyle(NORMAL);
  textSize(11.5 * u);
  fill(130, 120, 110);
  text(`R${roundNo}/5 · 5판 3선승제`, cx, top + ch * 0.75);

  if (matchOver) {
    textSize(10.5 * u);
    fill(140, 128, 116);
    text("R 또는 클릭으로 새 경기 · ESC 처음 화면", cx, top + ch * 0.9);
  } else {
    const autoLeft = roundEndAt
      ? Math.max(0, Math.ceil((5000 - (millis() - roundEndAt)) / 1000))
      : 5;
    textStyle(BOLD);
    textSize(12 * u);
    fill(accent[0], accent[1], accent[2], 235);
    text(`${autoLeft}초 후 다음 라운드 자동 시작`, cx, top + ch * 0.84);

    textStyle(NORMAL);
    textSize(10 * u);
    fill(140, 128, 116);
    text("Space/클릭으로 바로 시작 · ESC 처음 화면", cx, top + ch * 0.92);
  }
}

function drawDecor() {
  drawOfficeScene();
  drawNatureScene();
  drawCenterFade();

  // 가운데 구분선
  drawingContext.save();
  drawingContext.setLineDash([2, 12]);
  stroke(90, 80, 70, 22);
  strokeWeight(1);
  line(width / 2, height * 0.13, width / 2, height * 0.9);
  drawingContext.restore();
}

/* ---------- background: office / nature ---------- */

function drawOfficeScene() {
  const wallW = width * 0.5;
  noStroke();

  // 벽과 바닥
  fill(236, 240, 244, 145);
  rect(0, 0, wallW, height * 0.58);
  fill(246, 243, 238, 110);
  rect(0, height * 0.57, wallW, height * 0.43);

  // 창문
  const wx = width * 0.025;
  const wy = height * 0.07;
  const ww = width * 0.19;
  const wh = height * 0.27;

  fill(252, 253, 255, 225);
  rect(wx - 7, wy - 7, ww + 14, wh + 14, 5);
  fill(205, 228, 241, 205);
  rect(wx, wy, ww, wh, 2);

  // 창밖 빌딩
  fill(178, 201, 217, 90);
  rect(wx + ww * 0.08, wy + wh * 0.52, ww * 0.15, wh * 0.48);
  rect(wx + ww * 0.3, wy + wh * 0.6, ww * 0.12, wh * 0.4);
  rect(wx + ww * 0.62, wy + wh * 0.44, ww * 0.18, wh * 0.56);

  fill(255, 244, 200, 55);
  circle(wx + ww * 0.75, wy + wh * 0.25, ww * 0.5);

  // 블라인드
  stroke(166, 194, 211, 95);
  strokeWeight(1.2);
  for (let y = wy + 9; y < wy + wh; y += 11) line(wx, y, wx + ww, y);
  noStroke();

  // 창틀
  stroke(255, 255, 255, 225);
  strokeWeight(4);
  line(wx + ww * 0.5, wy, wx + ww * 0.5, wy + wh);
  line(wx, wy + wh * 0.55, wx + ww, wy + wh * 0.55);
  noStroke();

  // 벽 액자
  drawWallFrame(width * 0.245, height * 0.1, width * 0.075, height * 0.1, true);
  drawWallFrame(width * 0.345, height * 0.145, width * 0.06, height * 0.075, false);

  // 책상
  fill(228, 214, 199, 150);
  rect(0, height * 0.44, width * 0.47, height * 0.028, 3);
  fill(215, 200, 184, 105);
  rect(0, height * 0.468, width * 0.47, height * 0.13);

  // 모니터
  drawMonitor(width * 0.263, height * 0.302, width * 0.105, height * 0.115);

  // 스탠드
  stroke(150, 160, 170, 130);
  strokeWeight(2);
  line(width * 0.352, height * 0.405, width * 0.362, height * 0.335);
  line(width * 0.362, height * 0.335, width * 0.378, height * 0.352);
  noStroke();
  fill(240, 190, 120, 95);
  triangle(
    width * 0.37,
    height * 0.348,
    width * 0.392,
    height * 0.36,
    width * 0.378,
    height * 0.33
  );
  fill(255, 230, 170, 35);
  ellipse(width * 0.39, height * 0.385, width * 0.05, height * 0.06);

  // 화분
  drawPlant(width * 0.222, height * 0.405, 0.95);

  // 선반과 책
  fill(220, 206, 190, 120);
  rect(0, height * 0.335, width * 0.078, height * 0.012);
  fill(120, 150, 185, 110);
  rect(width * 0.012, height * 0.268, width * 0.014, height * 0.067);
  fill(182, 150, 118, 105);
  rect(width * 0.028, height * 0.281, width * 0.012, height * 0.054);
  fill(139, 168, 148, 105);
  rect(width * 0.042, height * 0.274, width * 0.013, height * 0.061);
  drawPlant(width * 0.063, height * 0.328, 0.65);

  // 바닥에 흩어진 종이
  drawPaper(width * 0.035, height * 0.515, width * 0.055, -0.25);
  drawPaper(width * 0.1, height * 0.575, width * 0.045, 0.12);
  drawPaper(width * 0.022, height * 0.61, width * 0.04, 0.3);
}

function drawWallFrame(x, y, w, h, barChart) {
  noStroke();
  fill(255, 255, 255, 190);
  rect(x - 4, y - 4, w + 8, h + 8, 2);
  fill(236, 242, 246, 160);
  rect(x, y, w, h);

  if (barChart) {
    fill(120, 158, 196, 110);
    rect(x + w * 0.16, y + h * 0.5, w * 0.14, h * 0.32);
    rect(x + w * 0.4, y + h * 0.32, w * 0.14, h * 0.5);
    rect(x + w * 0.64, y + h * 0.44, w * 0.14, h * 0.38);
  } else {
    stroke(120, 158, 196, 100);
    strokeWeight(1.5);
    line(x + w * 0.15, y + h * 0.68, x + w * 0.4, y + h * 0.4);
    line(x + w * 0.4, y + h * 0.4, x + w * 0.62, y + h * 0.55);
    line(x + w * 0.62, y + h * 0.55, x + w * 0.85, y + h * 0.28);
    noStroke();
  }
}

function drawMonitor(x, y, w, h) {
  noStroke();
  fill(246, 248, 251, 205);
  rect(x - 4, y - 4, w + 8, h + 8, 3);
  fill(255, 255, 255, 215);
  rect(x, y, w, h, 2);

  fill(118, 158, 198, 115);
  rect(x + w * 0.13, y + h * 0.56, w * 0.11, h * 0.28);
  fill(118, 188, 158, 115);
  rect(x + w * 0.32, y + h * 0.4, w * 0.11, h * 0.44);
  fill(226, 168, 118, 105);
  rect(x + w * 0.51, y + h * 0.48, w * 0.11, h * 0.36);

  noFill();
  stroke(130, 165, 195, 95);
  strokeWeight(1.2);
  beginShape();
  vertex(x + w * 0.12, y + h * 0.3);
  vertex(x + w * 0.3, y + h * 0.22);
  vertex(x + w * 0.5, y + h * 0.34);
  vertex(x + w * 0.72, y + h * 0.18);
  endShape();
  noStroke();

  fill(206, 214, 222, 160);
  circle(x + w * 0.72, y + h * 0.72, w * 0.12);
  fill(226, 232, 238, 200);

  fill(155, 165, 176, 155);
  rect(x + w * 0.43, y + h + 4, w * 0.14, h * 0.12);
  rect(x + w * 0.32, y + h + 4 + h * 0.12, w * 0.36, h * 0.035, 2);
}

function drawPlant(x, y, scale) {
  const s = height * 0.055 * scale;
  noStroke();
  fill(196, 150, 112, 150);
  quad(x - s * 0.22, y, x + s * 0.22, y, x + s * 0.16, y + s * 0.42, x - s * 0.16, y + s * 0.42);
  fill(150, 188, 128, 145);
  ellipse(x - s * 0.18, y - s * 0.2, s * 0.32, s * 0.18);
  ellipse(x + s * 0.16, y - s * 0.26, s * 0.3, s * 0.17);
  ellipse(x, y - s * 0.4, s * 0.26, s * 0.2);
  ellipse(x - s * 0.34, y - s * 0.42, s * 0.24, s * 0.15);
  ellipse(x + s * 0.32, y - s * 0.44, s * 0.24, s * 0.14);
}

function drawPaper(x, y, w, angle) {
  push();
  translate(x, y);
  rotate(angle);
  noStroke();
  fill(255, 255, 255, 175);
  rect(0, 0, w, w * 1.25, 2);
  stroke(190, 190, 185, 80);
  strokeWeight(1);
  for (let i = 1; i < 4; i++) line(w * 0.18, w * 0.36 * i, w * 0.82, w * 0.36 * i);
  pop();
}

function drawNatureScene() {
  const start = width * 0.52;
  noStroke();

  // 하늘
  fill(212, 236, 248, 105);
  rect(start, 0, width - start, height * 0.52);

  // 해
  fill(255, 240, 190, 60);
  circle(width * 0.76, height * 0.12, width * 0.17);
  fill(255, 246, 214, 115);
  circle(width * 0.76, height * 0.12, width * 0.075);

  // 구름
  drawCloud(width * 0.62, height * 0.1, width * 0.1);
  drawCloud(width * 0.885, height * 0.07, width * 0.08);
  drawCloud(width * 0.7, height * 0.2, width * 0.07);

  // 먼 산
  fill(203, 218, 228, 125);
  beginShape();
  vertex(width * 0.52, height * 0.4);
  vertex(width * 0.58, height * 0.28);
  vertex(width * 0.62, height * 0.34);
  vertex(width * 0.67, height * 0.22);
  vertex(width * 0.73, height * 0.34);
  vertex(width * 0.78, height * 0.27);
  vertex(width * 0.85, height * 0.4);
  endShape(CLOSE);

  fill(185, 205, 214, 105);
  beginShape();
  vertex(width * 0.62, height * 0.4);
  vertex(width * 0.72, height * 0.29);
  vertex(width * 0.8, height * 0.38);
  vertex(width * 0.9, height * 0.3);
  vertex(width, height * 0.4);
  vertex(width, height * 0.45);
  vertex(width * 0.62, height * 0.45);
  endShape(CLOSE);

  // 초록 언덕
  fill(207, 224, 192, 145);
  ellipse(width * 0.62, height * 0.445, width * 0.24, height * 0.1);
  ellipse(width * 0.84, height * 0.445, width * 0.3, height * 0.12);

  // 호수
  fill(188, 226, 238, 150);
  ellipse(width * 0.72, height * 0.47, width * 0.28, height * 0.045);
  stroke(255, 255, 255, 90);
  strokeWeight(1.2);
  line(width * 0.63, height * 0.468, width * 0.78, height * 0.468);
  noStroke();

  // 들판
  fill(229, 239, 212, 105);
  rect(start, height * 0.47, width - start, height * 0.32);

  // 나무
  drawTree(width * 0.955, height * 0.46, height * 0.17);
  drawTree(width * 0.8, height * 0.42, height * 0.1);
  drawTree(width * 0.695, height * 0.4, height * 0.07);

  // 새
  noFill();
  stroke(115, 138, 150, 95);
  strokeWeight(1.3);
  arc(width * 0.58, height * 0.18, 12, 8, PI + 0.4, TWO_PI - 0.2);
  arc(width * 0.6, height * 0.18, 12, 8, PI + 0.2, TWO_PI - 0.4);
  noStroke();
}

function drawCloud(x, y, w) {
  noStroke();
  fill(255, 255, 255, 165);
  ellipse(x, y, w, w * 0.32);
  ellipse(x - w * 0.3, y + w * 0.05, w * 0.6, w * 0.26);
  ellipse(x + w * 0.3, y + w * 0.04, w * 0.62, w * 0.28);
}

function drawTree(x, groundY, h) {
  noStroke();
  fill(150, 124, 96, 120);
  rect(x - h * 0.035, groundY - h * 0.55, h * 0.07, h * 0.55, 2);
  fill(170, 202, 140, 140);
  circle(x, groundY - h * 0.62, h * 0.55);
  fill(188, 216, 158, 140);
  circle(x - h * 0.18, groundY - h * 0.5, h * 0.42);
  circle(x + h * 0.18, groundY - h * 0.52, h * 0.44);
  fill(201, 226, 172, 120);
  circle(x + h * 0.06, groundY - h * 0.74, h * 0.34);
}

function drawCenterFade() {
  const ctx = drawingContext;
  const g = ctx.createLinearGradient(0, 0, width, 0);
  g.addColorStop(0.28, "rgba(255,250,243,0)");
  g.addColorStop(0.37, "rgba(255,250,243,0.72)");
  g.addColorStop(0.5, "rgba(255,250,243,0.97)");
  g.addColorStop(0.63, "rgba(255,250,243,0.72)");
  g.addColorStop(0.72, "rgba(255,250,243,0)");
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawIdleRope() {
  const L = getLayout();
  const now = millis();

  drawPuller("left", now);
  drawPuller("right", now);
  drawRope(L, false);
  drawKnot(L, null);
  drawHands("left");
  drawHands("right");
}

function drawRope(L, withMarks) {
  const rx1 = L.handLeftX;
  const rx2 = L.handRightX;

  strokeCap(ROUND);
  stroke(154, 106, 60);
  strokeWeight(12);
  line(rx1, L.ropeY, rx2, L.ropeY);
  stroke(199, 154, 104);
  strokeWeight(6);
  line(rx1, L.ropeY, rx2, L.ropeY);

  stroke(138, 91, 46);
  strokeWeight(1.6);
  for (let x = rx1 + 6; x < rx2 - 6; x += 18) {
    line(x, L.ropeY - 3.5, x + 8, L.ropeY + 3.5);
  }
}

function drawKnot(L, lead) {
  push();
  translate(L.knotX, L.ropeY);

  noStroke();
  fill(60, 40, 20, 14);
  ellipse(1, 5, 52, 56);

  if (lead) {
    noFill();
    stroke(tc(lead, 70));
    strokeWeight(6);
    circle(0, 0, 66);
  }

  fill(246, 231, 205);
  stroke(143, 95, 49);
  strokeWeight(3);
  circle(0, 0, 48);

  noFill();
  stroke(143, 95, 49);
  strokeWeight(1.4);
  for (let i = -14; i <= 14; i += 7) {
    line(-15, i - 5, 15, i + 5);
  }

  stroke(lead ? tc(lead, 220) : color(143, 95, 49));
  strokeWeight(4);
  circle(0, 0, 34);
  pop();
}

/* ---------- characters ---------- */

function pullerFrame(id) {
  const L = getLayout();
  const ch = Math.min(height * 0.4, width * 0.25);
  const baseX = id === "left" ? width * 0.115 : width * 0.885;
  const groundY = height * 0.72;
  const dir = id === "left" ? 1 : -1;
  const handX = id === "left" ? L.handLeftX : L.handRightX;
  return {
    L,
    ch,
    baseX,
    groundY,
    dir,
    hx: ((handX - baseX) * dir) / ch,
    hy: (L.ropeY - groundY) / ch,
  };
}

function drawPuller(id, now) {
  const F = pullerFrame(id);
  const { ch, baseX, groundY, dir, hx, hy } = F;

  const a = anim[id];
  const adv = id === "left" ? -knot : knot;
  const drag = Math.max(0, -adv);
  const idle = Math.sin(now * 0.0025 + (id === "left" ? 0 : 1.7)) * 0.015;

  let lean =
    -0.18 -
    0.1 * Math.max(0, adv) +
    0.2 * drag -
    0.34 * a.pull +
    0.16 * a.slip +
    idle;

  let jump = 0;
  if (state === "over") {
    if (winner === id) jump = Math.abs(Math.sin(now * 0.006)) * 0.012;
    else if (winner !== "draw") lean += 0.18;
  }

  const wobble = a.slip > 0.15 ? Math.sin(now * 0.06) * 0.012 * a.slip : 0;
  const hipY = -0.44 + 0.015 * a.pull + 0.02 * a.slip;

  push();
  translate(baseX + wobble * ch, groundY - jump * ch);
  scale(dir * ch, ch);

  drawProps(id);
  drawLegs(id, hipY);

  const cosL = Math.cos(lean);
  const sinL = Math.sin(lean);
  const shoulder = {
    x: 0.02 * cosL + 0.3 * sinL,
    y: hipY + 0.02 * sinL - 0.3 * cosL,
  };

  // 뒤쪽 팔
  drawArm(id, { x: shoulder.x - 0.012, y: shoulder.y + 0.012 }, { x: hx, y: hy }, true);

  push();
  translate(0, hipY);
  rotate(lean);
  drawTorso(id);
  drawHead(id);
  pop();

  // 앞쪽 팔
  drawArm(id, shoulder, { x: hx, y: hy }, false);

  pop();
}

function drawProps(id) {
  if (id === "left") {
    // 서류 더미
    push();
    translate(-0.3, -0.035);
    rotate(-0.04);
    for (let i = 0; i < 5; i++) {
      fill(255);
      stroke(198, 193, 184);
      strokeWeight(0.006);
      rect(-0.09, -0.02 * i - 0.03, 0.2, 0.026, 0.006);
    }
    pop();

    // 노트북
    push();
    translate(-0.17, -0.02);
    noStroke();
    fill(193, 198, 208);
    quad(-0.155, 0, 0.075, 0, 0.015, -0.145, -0.215, -0.145);
    fill(222, 226, 234);
    quad(-0.17, 0, 0.09, 0, 0.12, 0.028, -0.2, 0.028);
    fill(238, 240, 245);
    circle(0.03, -0.07, 0.02);
    pop();
  } else {
    // 여행 가방
    push();
    translate(-0.25, -0.24);
    noStroke();
    fill(198, 152, 94);
    rect(0, 0, 0.2, 0.23, 0.02);
    fill(172, 127, 74);
    rect(0.015, 0.025, 0.17, 0.18, 0.012);
    fill(198, 152, 94);
    rect(0.068, -0.028, 0.064, 0.03, 0.01);
    fill(255);
    rect(0.03, 0.055, 0.05, 0.04, 0.005);
    fill(236, 214, 178);
    rect(0.11, 0.12, 0.045, 0.035, 0.005);
    pop();
  }
}

function drawLegs(id, hipY) {
  const trouser = id === "left" ? [58, 64, 84] : [125, 138, 90];
  const skin = [246, 201, 168];
  const sock = [250, 248, 242];
  const shoeColor = id === "left" ? [42, 42, 46] : [201, 178, 140];

  // 바닥 그림자
  noStroke();
  fill(90, 80, 70, 18);
  ellipse(0.02, -0.008, 0.52, 0.04);

  strokeCap(ROUND);

  // 뒤쪽 다리
  stroke(...trouser);
  strokeWeight(0.09);
  line(-0.02, hipY, -0.1, -0.23);
  if (id === "left") {
    line(-0.1, -0.23, -0.17, -0.05);
  } else {
    stroke(...skin);
    strokeWeight(0.07);
    line(-0.1, -0.23, -0.15, -0.1);
    stroke(...sock);
    strokeWeight(0.06);
    line(-0.15, -0.1, -0.17, -0.04);
  }
  drawShoe(-0.18, -0.03, shoeColor, 0.175);

  // 앞쪽 다리
  stroke(...trouser);
  strokeWeight(0.095);
  line(0.01, hipY, 0.11, -0.22);
  if (id === "left") {
    line(0.11, -0.22, 0.18, -0.05);
  } else {
    stroke(...skin);
    strokeWeight(0.075);
    line(0.11, -0.22, 0.16, -0.1);
    stroke(...sock);
    strokeWeight(0.062);
    line(0.16, -0.1, 0.18, -0.04);
  }
  drawShoe(0.2, -0.03, shoeColor, 0.185);

  // 반바지/벨트
  noStroke();
  if (id === "left") {
    fill(45, 50, 68);
    rect(-0.1, hipY - 0.03, 0.21, 0.06, 0.02);
  } else {
    fill(...trouser);
    rect(-0.11, hipY - 0.03, 0.23, 0.09, 0.025);
  }
}

function drawShoe(x, y, rgb, w) {
  noStroke();
  fill(...rgb);
  ellipse(x, y, w, 0.072);
  fill(238, 238, 238, 150);
  rect(x - w / 2, y + 0.018, w, 0.018, 0.008);
}

function drawTorso(id) {
  if (id === "left") {
    // 흰 셔츠
    noStroke();
    fill(255);
    rect(-0.12, -0.33, 0.25, 0.35, 0.07);
    fill(232, 234, 240);
    rect(-0.12, -0.33, 0.055, 0.35, 0.06);
    fill(245, 246, 250);
    rect(0.02, -0.33, 0.11, 0.09, 0.03);

    // 넥타이
    fill(47, 95, 174);
    triangle(0.015, -0.29, 0.06, -0.26, 0.03, -0.23);
    triangle(0.03, -0.23, 0.06, -0.235, 0.055, -0.08);
    fill(64, 118, 198);
    triangle(0.03, -0.23, 0.05, -0.1, 0.037, -0.085);

    // 칼라
    fill(250, 250, 253);
    triangle(0.005, -0.33, 0.05, -0.33, 0.025, -0.27);
    fill(235, 237, 243);
    triangle(0.055, -0.33, 0.1, -0.33, 0.07, -0.27);

    // 벨트
    fill(48, 52, 68);
    rect(-0.12, -0.01, 0.25, 0.035, 0.01);
  } else {
    // 배낭
    noStroke();
    fill(91, 106, 122);
    rect(-0.2, -0.34, 0.15, 0.31, 0.06);
    fill(123, 167, 201);
    rect(-0.225, -0.39, 0.18, 0.075, 0.035);

    // 노란 재킷
    fill(240, 180, 41);
    rect(-0.13, -0.33, 0.27, 0.34, 0.08);
    fill(224, 164, 30);
    rect(-0.13, -0.33, 0.06, 0.34, 0.06);

    // 흰 티셔츠
    fill(255);
    rect(0.0, -0.31, 0.1, 0.3, 0.025);

    // 라펠
    fill(250, 199, 71);
    triangle(0.0, -0.33, 0.055, -0.33, 0.025, -0.19);
    fill(232, 173, 49);
    triangle(0.06, -0.33, 0.105, -0.33, 0.07, -0.2);

    // 카메라 스트랩 + 카메라
    stroke(70, 70, 74);
    strokeWeight(0.012);
    line(0.015, -0.31, 0.055, -0.17);
    line(0.1, -0.31, 0.06, -0.17);
    noStroke();
    fill(49, 49, 54);
    rect(0.025, -0.18, 0.095, 0.065, 0.012);
    fill(88, 88, 94);
    circle(0.058, -0.148, 0.034);
    fill(135, 160, 185);
    circle(0.058, -0.148, 0.018);

    // 벨트/반바지
    fill(110, 122, 78);
    rect(-0.12, -0.02, 0.25, 0.045, 0.012);
  }
}

function drawHead(id) {
  const skin = [246, 201, 168];

  // 목
  noStroke();
  fill(...skin);
  rect(-0.005, -0.37, 0.05, 0.06, 0.02);

  // 얼굴
  fill(...skin);
  circle(0.02, -0.44, 0.175);

  if (id === "left") {
    // 머리카락
    fill(47, 42, 38);
    arc(0.005, -0.455, 0.19, 0.19, PI + 0.15, TWO_PI - 0.05);
    fill(47, 42, 38);
    ellipse(-0.045, -0.43, 0.06, 0.12);
    triangle(-0.02, -0.53, 0.08, -0.525, 0.035, -0.475);
    rect(-0.07, -0.47, 0.03, 0.1, 0.01);

    // 눈썹
    stroke(48, 42, 38);
    strokeWeight(0.012);
    line(0.045, -0.475, 0.075, -0.47);
    line(0.083, -0.47, 0.11, -0.478);

    // 눈
    noStroke();
    fill(40, 36, 33);
    circle(0.062, -0.455, 0.014);
    circle(0.098, -0.455, 0.014);

    // 입
    stroke(150, 90, 75);
    strokeWeight(0.008);
    line(0.065, -0.405, 0.1, -0.41);

    // 땀방울
    noStroke();
    fill(124, 176, 224);
    ellipse(0.125, -0.49, 0.018, 0.028);
    ellipse(0.145, -0.46, 0.012, 0.02);
  } else {
    // 밀짚모자 챙
    noStroke();
    fill(230, 207, 156);
    ellipse(0.02, -0.505, 0.25, 0.065);
    // 모자 윗부분
    fill(238, 217, 170);
    arc(0.02, -0.505, 0.2, 0.15, PI, TWO_PI);
    // 모자 띠
    fill(201, 176, 120);
    rect(-0.075, -0.522, 0.19, 0.018, 0.005);

    // 챙 위 선글라스
    fill(38, 38, 42);
    rect(0.03, -0.535, 0.05, 0.022, 0.008);
    rect(0.088, -0.535, 0.05, 0.022, 0.008);
    line(0.08, -0.528, 0.088, -0.528);

    // 행복한 눈
    noFill();
    stroke(70, 55, 45);
    strokeWeight(0.01);
    arc(0.06, -0.45, 0.035, 0.024, PI + 0.2, TWO_PI - 0.2);
    arc(0.1, -0.45, 0.035, 0.024, PI + 0.2, TWO_PI - 0.2);

    // 웃는 입
    noStroke();
    fill(176, 92, 84);
    arc(0.085, -0.408, 0.045, 0.034, 0.05, PI - 0.05);
    fill(255, 240, 235);
    arc(0.085, -0.414, 0.03, 0.014, 0.1, PI - 0.1);
  }
}

function drawArm(id, shoulder, hand, back) {
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const bend = back ? 0.05 : 0.062;
  const elbow = {
    x: (shoulder.x + hand.x) / 2 + nx * bend,
    y: (shoulder.y + hand.y) / 2 + ny * bend,
  };

  const sleeve = id === "left" ? [252, 252, 255] : [240, 180, 41];
  const sleeveEdge = id === "left" ? [232, 234, 240] : [224, 164, 30];
  const skin = [246, 201, 168];

  strokeCap(ROUND);

  stroke(...sleeveEdge);
  strokeWeight(back ? 0.085 : 0.095);
  line(shoulder.x, shoulder.y, elbow.x, elbow.y);
  stroke(...sleeve);
  strokeWeight(back ? 0.07 : 0.078);
  line(shoulder.x, shoulder.y, elbow.x, elbow.y);

  stroke(...skin);
  strokeWeight(back ? 0.06 : 0.068);
  line(elbow.x, elbow.y, hand.x, hand.y);
}

function drawHands(id) {
  const F = pullerFrame(id);
  const { ch, baseX, groundY, dir, hx, hy } = F;

  push();
  translate(baseX, groundY);
  scale(dir * ch, ch);

  noStroke();
  fill(246, 201, 168);
  circle(hx, hy, 0.098);
  fill(232, 180, 148);
  circle(hx - 0.012, hy + 0.014, 0.055);
  stroke(218, 164, 132);
  strokeWeight(0.008);
  line(hx - 0.028, hy - 0.02, hx + 0.012, hy + 0.01);

  pop();
}


function drawField() {
  const L = getLayout();
  const now = millis();

  drawSideLabel("left", width * 0.055, height * 0.25);
  drawSideLabel("right", width * 0.945, height * 0.25);

  push();
  if (shake > 0.5) {
    translate(random(-shake, shake), random(-shake, shake));
  }

  drawPuller("left", now);
  drawPuller("right", now);

  drawRope(L, true);

  const lead = knot < -0.02 ? "left" : knot > 0.02 ? "right" : null;
  drawKnot(L, lead);

  drawHands("left");
  drawHands("right");

  pop();

  drawTimer();
  drawScoreboard();
  drawHeader();
}

function drawScoreboard() {
  const w = 196 * u;
  const h = 28 * u;
  const x = width / 2 - w / 2;
  const y = 18 + 50 * u + 7;

  noStroke();
  fill(255, 255, 255, 190);
  rect(x, y, w, h, h / 2);
  noFill();
  stroke(0, 0, 0, 10);
  strokeWeight(1);
  rect(x, y, w, h, h / 2);

  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(13 * u);
  fill(tc("left"));
  text(score.left, width / 2 - 21 * u, y + h / 2 + 0.5);
  fill(120, 110, 100, 190);
  text(":", width / 2, y + h / 2 + 0.5);
  fill(tc("right"));
  text(score.right, width / 2 + 21 * u, y + h / 2 + 0.5);

  textStyle(BOLD);
  textSize(10.5 * u);
  fill(110, 100, 90, 200);
  text(`R${roundNo}/5`, x + w * 0.2, y + h / 2 + 0.5);
  textStyle(NORMAL);
  textSize(9 * u);
  fill(120, 110, 100, 175);
  text("3선승", x + w * 0.8, y + h / 2 + 0.5);
}

function drawSideLabel(id, x, y) {
  const t = TEAM[id];
  noStroke();
  textStyle(BOLD);
  textSize(25 * u);
  textAlign(id === "left" ? LEFT : RIGHT, CENTER);

  stroke(255, 251, 246, 235);
  strokeWeight(5);
  text(t.name, x, y);

  noStroke();
  fill(tc(id, 235));
  text(t.name, x, y);

  textStyle(NORMAL);
  textSize(11 * u);
  stroke(255, 251, 246, 225);
  strokeWeight(4);
  text(t.subtitle, x, y + 26 * u);

  noStroke();
  fill(120, 110, 100, 190);
  text(t.subtitle, x, y + 26 * u);
}

function drawHeader() {
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(13 * u);

  stroke(255, 251, 246, 230);
  strokeWeight(4);
  text("줄다리기", 26, 30);
  noStroke();
  fill(60, 50, 40, 220);
  text("줄다리기", 26, 30);

  textStyle(NORMAL);
  textSize(10 * u);
  stroke(255, 251, 246, 220);
  strokeWeight(4);
  text("나만의 해석 · 마음 vs 현실", 26, 47);
  noStroke();
  fill(120, 110, 100, 195);
  text("나만의 해석 · 마음 vs 현실", 26, 47);

  textAlign(RIGHT, CENTER);
  textSize(10 * u);
  stroke(255, 251, 246, 220);
  strokeWeight(4);
  text(muted ? "M · 소리 꺼짐" : "M · 소리 켜짐", width - 24, 34);
  noStroke();
  fill(120, 110, 100, 175);
  text(muted ? "M · 소리 꺼짐" : "M · 소리 켜짐", width - 24, 34);
}

function drawTimer() {
  const pw = 148 * u;
  const ph = 50 * u;
  const x = width / 2 - pw / 2;
  const y = 18;

  noStroke();
  fill(255, 255, 255, 200);
  rect(x, y, pw, ph, 16);
  noFill();
  stroke(0, 0, 0, 12);
  strokeWeight(1);
  rect(x, y, pw, ph, 16);

  noStroke();
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(9 * u);
  fill(120, 110, 100, 190);
  text("남은 시간", width / 2, y + 14 * u);

  const danger = state === "play" && remainingMs <= 10000;
  fill(danger ? color(214, 60, 45) : color(43, 38, 34));
  textSize(21 * u);
  text(formatTime(remainingMs), width / 2, y + 33 * u);
}

function drawPanels() {
  drawPanel("left");
  drawPanel("right");

  noStroke();
  textAlign(CENTER, CENTER);
  textSize(10 * u);
  fill(120, 110, 100, 155);
  text(
    "표시된 키를 정확히 누르세요 · 틀리거나 놓치면 상대에게 유리 · M 소리",
    width / 2,
    height - 16
  );
}

function keyLabel(id, code) {
  const i = TEAM[id].codes.indexOf(code);
  return i >= 0 ? TEAM[id].keys[i] : "?";
}

function drawPanel(id) {
  const t = TEAM[id];
  const pw = Math.min(width * 0.32, 380);
  const ph = Math.min(146, height * 0.2);
  const margin = Math.max(20, width * 0.045);
  const px = id === "left" ? margin : width - pw - margin;
  const py = height - ph - 34;

  const pulse = pressFlash[id];
  const slip = slipFlash[id];
  const miss = missFlash[id];
  const now = millis();
  const p = prompt[id];

  noStroke();
  fill(0, 0, 0, 9);
  rect(px + 2, py + 4, pw, ph, 20);

  fill(255, 255, 255, 235);
  rect(px, py, pw, ph, 20);

  noFill();
  stroke(tc(id, 55 + pulse * 130));
  strokeWeight(1.5 + pulse * 2);
  rect(px, py, pw, ph, 20);

  noStroke();
  fill(tc(id, 210));
  rect(px, py, pw, 5, 20, 20, 0, 0);

  // 이름
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(16 * u);
  fill(tc(id, 255));
  text(t.name, px + 18, py + 24 * u);

  // 지금 눌러야 할 키
  if (state === "play" && p.active) {
    textStyle(BOLD);
    textSize(11 * u);
    fill(tc(id, 240));
    text(`지금 → ${keyLabel(id, p.active)}`, px + 18, py + 41 * u);
  } else {
    textStyle(NORMAL);
    textSize(10 * u);
    fill(120, 110, 100, 180);
    text(t.subtitle, px + 18, py + 41 * u);
  }

  // 호흡
  textAlign(RIGHT, CENTER);
  textStyle(BOLD);
  textSize(11 * u);
  fill(tc(id, 210));
  text(`호흡 ×${comboTrack[id]}`, px + pw - 18, py + 24 * u);

  // 키 4개
  const gap = 8;
  const ks = Math.min(44, (pw - 34 - gap * 3) / 4);
  const total = ks * 4 + gap * 3;
  const kx = px + pw / 2 - total / 2;
  const ky = py + ph * 0.57 - ks / 2;

  for (let i = 0; i < 4; i++) {
    const code = t.codes[i];
    const isTarget = state === "play" && p.active === code;
    const bob = isTarget ? Math.sin(frameCount * 0.2) * 1.6 : 0;

    const bxx = kx + i * (ks + gap);
    const byy = ky + bob;

    if (isTarget) {
      noStroke();
      fill(tc(id, 30));
      rect(bxx - 5, byy - 5, ks + 10, ks + 10, 14);
      fill(tc(id, 255));
      rect(bxx, byy, ks, ks, 12);
    } else {
      noStroke();
      fill(255);
      rect(bxx, byy, ks, ks, 12);
      noFill();
      stroke(tc(id, 42));
      strokeWeight(1.5);
      rect(bxx, byy, ks, ks, 12);
    }

    noStroke();
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(ks * 0.42);
    if (isTarget) fill(255);
    else fill(tc(id, 150));
    text(t.keys[i], bxx + ks / 2, byy + ks / 2 + 1);

    if (isTarget) {
      noStroke();
      fill(tc(id, 230));
      triangle(
        bxx + ks / 2 - 5,
        byy - 13,
        bxx + ks / 2 + 5,
        byy - 13,
        bxx + ks / 2,
        byy - 6
      );
    }
  }

  // 제한 시간 게이지
  const barW = pw - 36;
  const barY = py + ph - 15;
  let frac = 1;
  if (state === "play" && p.windowMs > 0) {
    frac = constrain((p.deadline - now) / p.windowMs, 0, 1);
  }
  noStroke();
  fill(0, 0, 0, 7);
  rect(px + 18, barY, barW, 5, 2);
  fill(frac < 0.3 ? color(205, 60, 45) : tc(id, 175));
  rect(px + 18, barY, barW * frac, 5, 2);

  // 피드백
  if (slip > 0.04 || miss > 0.04) {
    const msg = slip > 0.04 ? "틀림! 상대에게 유리" : "놓침! 상대에게 유리";
    textStyle(BOLD);
    textSize(11 * u);
    const chipW = msg.length * 11 * u * 1.02 + 24;
    const chipH = 22 * u;
    const chipX = px + pw / 2 - chipW / 2;
    const chipY = py - chipH - 8;

    noStroke();
    fill(255, 246, 242, 240);
    rect(chipX, chipY, chipW, chipH, chipH / 2);
    noFill();
    stroke(205, 55, 40, 90);
    strokeWeight(1);
    rect(chipX, chipY, chipW, chipH, chipH / 2);

    noStroke();
    textAlign(CENTER, CENTER);
    fill(205, 55, 40, 245 * Math.max(slip, miss));
    text(msg, px + pw / 2, chipY + chipH / 2 + 1);
  }
}

function drawCountdown() {
  fill(255, 250, 244, 105);
  noStroke();
  rect(0, 0, width, height);

  const e = millis() - countdownStart;
  const n = 3 - Math.floor(e / 1000);
  const label = n > 0 ? String(n) : "시작!";
  const frac = (e % 1000) / 1000;
  const pulse = 1 + 0.22 * (1 - frac);

  push();
  translate(width / 2, height * 0.42);
  scale(pulse);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(96 * u);
  fill(43, 38, 34);
  text(label, 0, 0);
  pop();

  noStroke();
  textAlign(CENTER, CENTER);
  textStyle(NORMAL);
  textSize(13 * u);
  fill(110, 100, 90, 210);
  text(
    "표시된 키를 정확히! 틀리거나 놓치면 상대가 유리합니다",
    width / 2,
    height * 0.66
  );
}

function drawParticles() {
  for (const p of particles) {
    noStroke();
    fill(p.rgb[0], p.rgb[1], p.rgb[2], 255 * p.life);
    circle(p.x, p.y, p.r * 2);
  }
}

/* ---------- particles ---------- */

function spawnBurst(team, count, slip) {
  const L = getLayout();
  const dir = team === "left" ? -1 : 1;
  const rgb = slip ? [150, 140, 130] : TEAM[team].rgb;

  for (let i = 0; i < count; i++) {
    particles.push({
      x: L.knotX + random(-10, 10),
      y: L.ropeY + random(-10, 10),
      vx: dir * random(1.5, 5) + random(-1, 1),
      vy: random(-3, 1),
      life: 1,
      decay: random(0.02, 0.045),
      r: random(2, 5),
      rgb,
    });
  }
}

function spawnConfetti() {
  const pool = [TEAM.left.rgb, TEAM.right.rgb, [237, 183, 74]];
  for (let i = 0; i < 140; i++) {
    const rgb = pool[Math.floor(random(pool.length))];
    particles.push({
      x: random(width),
      y: random(-height * 0.4, -10),
      vx: random(-0.8, 0.8),
      vy: random(1.2, 3.4),
      life: 1,
      decay: random(0.006, 0.014),
      r: random(3, 7),
      rgb,
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08;
    p.life -= p.decay;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

/* ---------- sound ---------- */

function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === "suspended") audioCtx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  } catch (err) {
    audioCtx = null;
  }
}

function beep(freq, duration, volume) {
  if (muted) return;
  ensureAudio();
  if (!audioCtx) return;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "triangle";
  osc.frequency.value = freq;

  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration + 0.02);
}

function playFanfare(w) {
  if (muted) return;
  const notes = w === "draw" ? [392, 330, 392] : [523, 659, 784];
  notes.forEach((f, i) => {
    setTimeout(() => beep(f, 0.18, 0.05), i * 140);
  });
}

function playRoundWin(w) {
  if (muted) return;
  const notes = w === "draw" ? [392] : [523, 659];
  notes.forEach((f, i) => {
    setTimeout(() => beep(f, 0.12, 0.04), i * 110);
  });
}
