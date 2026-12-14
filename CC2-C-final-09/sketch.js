/* =========================================================
   두 개의 미래 — p5.js + ml5.js
   한 땅, 두 마을 · 2인 대전 · 3~4분
   ========================================================= */

/* ---------- 레이아웃 ---------- */
const BOARD_X = 60;
const BOARD_Y = 108;
const CELL = 110;
const BOARD_SIZE = BOARD_N * CELL; // 550
const PANEL_X = 640;
const PANEL_W = 500;
const BOTTOM_Y = 678;
const BOTTOM_H = 122;

const BTN = {
  rotate: { x: 620, y: 700, w: 132, h: 46 },
  webcam: { x: 766, y: 700, w: 166, h: 46 }
};

// p5의 canvas 폰트는 한 개의 패밀리 이름만 안정적으로 처리한다.
// (쉼표가 들어간 목록은 p5 1.x에서 통째로 인용되어 12px로 떨어질 수 있음)
const FONT_SANS = 'Apple SD Gothic Neo';
const FONT_SERIF = 'AppleMyungjo';

const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

/* ---------- 상태 ---------- */
let board;
let state = "title"; // title | tutorial | play | result

let round = 1;
let turnSlot = 0; // 0 = 라운드 첫 번째, 1 = 두 번째
let currentPlayer = 1;
let desiredDir = 0;

let turnActive = false;
let turnStart = 0;
let resolving = false;
let resolveUntil = 0;
let resolveInfo = null;

let hoverCell = null;
let preview = null;
let result = null;
let resultStart = 0;

let hits = [];
let toasts = [];

/* ---------- ml5 / 손 인식 ---------- */
let handPose = null;
let video = null;
let hands = [];
let handReady = false;
let handMode = false;
let wantWebcam = false;
let mlStatus = "ml5 준비 중";
let camStatus = "카메라 꺼짐";
let handPinchEdge = false;
let lastHandPlace = 0;

const handCursor = {
  x: BASE_W / 2,
  y: BASE_H / 2,
  active: false,
  pinching: false,
  updatedAt: 0
};

/* =========================================================
   p5 lifecycle
   ========================================================= */
function setup() {
  const cnv = createCanvas(BASE_W, BASE_H);
  cnv.parent("app");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  frameRate(60);
  rectMode(CORNER);
  imageMode(CORNER);
  angleMode(DEGREES);
  textFont(FONT_SANS);

  board = new GameBoard();

  const note = document.getElementById("bootNote");
  if (note) note.remove();

  document.getElementById("app").addEventListener("contextmenu", (e) => e.preventDefault());

  initML();
}

function draw() {
  const now = millis();

  hits = [];
  updateHandInput(now);
  updateGame(now);
  drawBackdrop(now);

  if (state === "title") drawTitle(now);
  else if (state === "tutorial") drawTutorial(now);
  else if (state === "play") drawPlay(now);
  else if (state === "result") drawResult(now);

  drawToasts(now);
  drawHandCursor(now);
  updateCursorStyle();
}

/* =========================================================
   입력 / 상태 진행
   ========================================================= */
function updateGame(now) {
  if (state !== "play") {
    handPinchEdge = false;
    return;
  }

  if (resolving) {
    preview = null;
    hoverCell = null;

    if (now >= resolveUntil) {
      resolving = false;
      resolveInfo = null;
      advanceTurn(now);
    }
    handPinchEdge = false;
    return;
  }

  if (turnActive && now - turnStart >= TURN_MS) {
    autoPlace(now);
    handPinchEdge = false;
    return;
  }

  updateHover(now);

  if (handPinchEdge) {
    handPinchEdge = false;
    if (turnActive) {
      if (pointInRect(handCursor.x, handCursor.y, BTN.rotate)) {
        rotateDir();
      } else if (hoverCell && preview && preview.valid) {
        commitPlace(preview.cells, now);
      } else if (hoverCell && !board.hasDominoes(currentPlayer) && board.validSingle(hoverCell, currentPlayer)) {
        commitPlace([hoverCell], now);
      }
    }
  }
}

function updateHover(now) {
  let c = null;

  if (handMode && handCursor.active && now - handCursor.updatedAt < 900) {
    c = cellAt(handCursor.x, handCursor.y);
  } else {
    c = cellAt(mouseX, mouseY);
  }

  hoverCell = c;

  if (c && turnActive && !resolving) {
    const pv = board.preview(c, currentPlayer, desiredDir);
    if (pv && pv.valid && pv.auto) desiredDir = pv.dir;
    preview = pv;
  } else {
    preview = null;
  }
}

function firstPlayerForRound(r) {
  return r % 2 === 1 ? 1 : 2;
}

function startGame(now) {
  board.reset();
  round = 1;
  turnSlot = 0;
  currentPlayer = firstPlayerForRound(1);
  result = null;
  toasts = [];
  resolving = false;
  state = "play";
  startTurn(now);
}

function startTurn(now) {
  turnActive = true;
  resolving = false;
  turnStart = now;
  desiredDir = currentPlayer === 1 ? 0 : 2;
  hoverCell = null;
  preview = null;
  handPinchEdge = false;
}

function advanceTurn(now) {
  if (turnSlot === 0) {
    turnSlot = 1;
    currentPlayer = currentPlayer === 1 ? 2 : 1;
  } else {
    round++;
    if (round > ROUNDS) {
      finishGame(now);
      return;
    }
    turnSlot = 0;
    currentPlayer = firstPlayerForRound(round);
  }

  startTurn(now);
}

function autoPlace(now) {
  if (!turnActive || resolving) return;

  const best = board.bestPlacement(currentPlayer);
  addToast("15초 종료 — 마을이 스스로 결정했어요", PAL.inkSoft, now + 1700);

  if (best) commitPlace(best.cells, now);
  else advanceTurn(now);
}

function commitPlace(cells, now) {
  if (!cells || !cells.length) return;
  if (!turnActive || resolving) return;

  const res = board.placeCells(cells, currentPlayer, { round, time: now });

  for (const c of res.placed) {
    c.placedAt = now;
    c.flip = null;
  }

  res.flips.forEach((f, i) => {
    f.cell.flip = {
      from: f.from,
      to: f.to,
      start: now + 180 + i * 120
    };
  });

  resolving = true;
  turnActive = false;
  resolveInfo = {
    player: currentPlayer,
    count: res.flips.length,
    at: now
  };

  resolveUntil = now + (res.flips.length
    ? 260 + (res.flips.length - 1) * 120 + 520
    : 480);

  if (res.flips.length > 0) {
    addToast(`${res.flips.length}칸이 뒤집혔다!`, PLAYERS[currentPlayer].color, now + 1600);
  }

  hoverCell = null;
  preview = null;
  handPinchEdge = false;
}

function finishGame(now) {
  const outcome = board.outcome();
  const story = buildStory(board, outcome);

  result = {
    ...outcome,
    story,
    at: now
  };

  state = "result";
  resultStart = now;
  turnActive = false;
  resolving = false;
  resolveInfo = null;
  hoverCell = null;
  preview = null;
  toasts = [];
}

function restartGame() {
  const now = millis();
  board.reset();
  round = 1;
  turnSlot = 0;
  currentPlayer = firstPlayerForRound(1);
  result = null;
  toasts = [];
  resolving = false;
  state = "play";
  startTurn(now);
}

function goHome() {
  board.reset();
  round = 1;
  turnSlot = 0;
  currentPlayer = 1;
  desiredDir = 0;
  result = null;
  toasts = [];
  resolving = false;
  turnActive = false;
  hoverCell = null;
  preview = null;
  state = "title";
}

function rotateDir() {
  if (state !== "play" || !turnActive || resolving) return;
  desiredDir = (desiredDir + 1) % 4;
}

function tryPlace(cell) {
  if (!cell || !turnActive || resolving) return;

  const pv = board.preview(cell, currentPlayer, desiredDir);

  if (pv && pv.valid) {
    commitPlace(pv.cells, millis());
    return;
  }

  if (!board.hasDominoes(currentPlayer) && board.validSingle(cell, currentPlayer)) {
    commitPlace([cell], millis());
    addToast("놓을 곳이 없어 1칸 교두보를 세웠어요", PAL.inkSoft, millis() + 1400);
    return;
  }

  addToast("그 자리에는 놓을 수 없어요", PAL.muted, millis() + 900);
}

/* =========================================================
   마우스 / 키보드
   ========================================================= */
function mousePressed() {
  if (mouseButton === RIGHT) {
    if (state === "play" && turnActive && !resolving) rotateDir();
    return false;
  }

  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (pointInRect(mouseX, mouseY, h)) {
      handleAction(h.id);
      return false;
    }
  }

  if (state === "play" && turnActive && !resolving) {
    const c = cellAt(mouseX, mouseY);
    if (c) tryPlace(c);
  }

  return false;
}

function touchStarted() {
  if (touches && touches.length) {
    // p5가 touch를 mouse 좌표로도 반영하므로 같은 경로를 사용한다.
    return mousePressed();
  }
  return false;
}

function keyPressed() {
  if (state === "result" && (key === "r" || key === "R")) {
    restartGame();
    return false;
  }

  if (key === "r" || key === "R") {
    rotateDir();
    return false;
  }

  if (key === "h" || key === "H") {
    toggleWebcam();
    return false;
  }

  if (keyCode === ENTER || key === " ") {
    if (state === "title") {
      startGame(millis());
    } else if (state === "tutorial") {
      startGame(millis());
    } else if (state === "play" && turnActive && !resolving) {
      if (hoverCell && preview && preview.valid) commitPlace(preview.cells, millis());
    } else if (state === "result") {
      restartGame();
    }
    return false;
  }

  if (state === "result" && (key === "s" || key === "S")) {
    saveResultImage();
    return false;
  }

  if (keyCode === ESCAPE) {
    if (state === "result" || state === "play") goHome();
    return false;
  }

  return true;
}

function handleAction(id) {
  if (id === "start") startGame(millis());
  else if (id === "tutorial") state = "tutorial";
  else if (id === "tutorialStart") startGame(millis());
  else if (id === "tutorialBack") state = "title";
  else if (id === "rotate") rotateDir();
  else if (id === "webcam") toggleWebcam();
  else if (id === "restart") restartGame();
  else if (id === "screenshot") saveResultImage();
  else if (id === "home") goHome();
}

function saveResultImage() {
  const stamp = `${year()}${nf(month(), 2)}${nf(day(), 2)}_${nf(hour(), 2)}${nf(minute(), 2)}`;
  saveCanvas(`두개의미래_${stamp}`, "png");
  addToast("마을 연대기를 이미지로 저장했어요", PAL.inkSoft, millis() + 1800);
}

/* =========================================================
   ml5 handPose
   ========================================================= */
function initML() {
  if (typeof ml5 === "undefined") {
    mlStatus = "ml5 없음 · 마우스 플레이";
    return;
  }

  if (typeof ml5.handPose !== "function") {
    mlStatus = "handPose 없음 · 마우스 플레이";
    return;
  }

  try {
    mlStatus = "손 인식 모델 불러오는 중";
    handPose = ml5.handPose({ maxHands: 1, flipped: false }, () => {
      handReady = true;
      mlStatus = "손 인식 준비됨";
      if (wantWebcam) enableWebcam();
    });

    setTimeout(() => {
      if (!handReady && !mlStatus.includes("없음")) {
        mlStatus = "모델 로드 지연 · 마우스로 플레이";
      }
    }, 20000);
  } catch (err) {
    console.error("ml5 handPose init error", err);
    mlStatus = "모델 오류 · 마우스 플레이";
  }
}

function toggleWebcam() {
  if (handMode) {
    disableWebcam();
    return;
  }

  wantWebcam = !wantWebcam;

  if (!wantWebcam) {
    disableWebcam();
    return;
  }

  if (!handReady) {
    addToast("손 인식 모델을 준비 중이에요. 준비되면 자동으로 켭니다.", PAL.inkSoft, millis() + 2200);
    return;
  }

  enableWebcam();
}

function enableWebcam() {
  if (handMode && video) return;
  if (!handReady) {
    wantWebcam = true;
    return;
  }

  handMode = true;
  wantWebcam = true;

  if (!video) {
    camStatus = "카메라 여는 중";
    video = createCapture(VIDEO, () => {
      if (!video || !handMode) return;
      video.size(320, 240);
      video.hide();
      try {
        if (handPose.detectStop) handPose.detectStop();
        handPose.detectStart(video, gotHands);
        camStatus = "카메라 준비됨";
        mlStatus = "손 인식 켜짐";
      } catch (err) {
        console.error("handPose detectStart error", err);
        camStatus = "카메라 연결 오류";
      }
    });
    video.size(320, 240);
    video.hide();

    setTimeout(() => {
      if (handMode && (!video || !video.elt || video.elt.readyState < 2)) {
        handMode = false;
        wantWebcam = false;
        handCursor.active = false;
        camStatus = "카메라 권한이 필요해요";
        mlStatus = handReady ? "손 인식 준비됨" : "ml5 준비 중";

        if (video) {
          if (video.elt && video.elt.srcObject) {
            try { video.elt.srcObject.getTracks().forEach((t) => t.stop()); } catch (e) { /* noop */ }
          }
          try { video.remove(); } catch (e) { /* noop */ }
          video = null;
        }

        addToast("카메라를 열 수 없어 마우스 모드로 전환했어요", PAL.inkSoft, millis() + 2400);
      }
    }, 5000);
  } else {
    try {
      handPose.detectStart(video, gotHands);
      camStatus = "카메라 준비됨";
      mlStatus = "손 인식 켜짐";
    } catch (err) {
      console.error(err);
    }
  }
}

function disableWebcam() {
  handMode = false;
  wantWebcam = false;
  handCursor.active = false;
  handCursor.pinching = false;
  hands = [];

  if (handPose && handPose.detectStop) {
    try { handPose.detectStop(); } catch (e) { /* noop */ }
  }

  if (video) {
    if (video.elt && video.elt.srcObject) {
      try { video.elt.srcObject.getTracks().forEach((t) => t.stop()); } catch (e) { /* noop */ }
    }
    try { video.remove(); } catch (e) { /* noop */ }
    video = null;
  }

  camStatus = "카메라 꺼짐";
  mlStatus = handReady ? "손 인식 준비됨" : "ml5 준비 중";
}

function gotHands(results) {
  hands = results || [];
}

function updateHandInput(now) {
  if (!handMode || !video || !video.elt || video.elt.readyState < 2 || !hands.length) {
    handCursor.active = false;
    handCursor.pinching = false;
    handPinchEdge = false;
    return;
  }

  const kp = hands[0].keypoints;
  if (!kp || kp.length < 21) {
    handCursor.active = false;
    return;
  }

  const vw = video.elt.videoWidth || 320;
  const vh = video.elt.videoHeight || 240;

  // 영상은 거울처럼 보여주므로 x를 뒤집는다.
  const nx = 1 - kp[8].x / vw;
  const ny = kp[8].y / vh;

  const tx = 24 + constrain(nx, 0, 1) * (BASE_W - 48);
  const ty = 24 + constrain(ny, 0, 1) * (BASE_H - 48);

  handCursor.x = lerp(handCursor.x, tx, 0.38);
  handCursor.y = lerp(handCursor.y, ty, 0.38);
  handCursor.active = true;
  handCursor.updatedAt = now;

  const span = dist(kp[0].x, kp[0].y, kp[9].x, kp[9].y) || 1;
  const pinchDist = dist(kp[4].x, kp[4].y, kp[8].x, kp[8].y);
  const ratio = pinchDist / span;

  const was = handCursor.pinching;

  if (!was && ratio < 0.42 && now - lastHandPlace > 380) {
    handCursor.pinching = true;
    handPinchEdge = true;
  } else if (was && ratio > 0.56) {
    handCursor.pinching = false;
  }

  if (handPinchEdge) lastHandPlace = now;
}

/* =========================================================
   그리기: 공통
   ========================================================= */
function drawBackdrop(now) {
  background(PAL.paper);

  const s1 = board.score(1);
  const s2 = board.score(2);
  const claimed = s1.tiles + s2.tiles;
  const devRatio = claimed ? s1.tiles / claimed : 0.5;

  noStroke();
  fill(194, 97, 30, 7 + devRatio * 5);
  ellipse(90, 60, 700, 700);
  fill(31, 122, 92, 7 + (1 - devRatio) * 5);
  ellipse(1130, 780, 760, 760);

  fill(80, 65, 52, 11);
  for (let x = 28; x < BASE_W; x += 42) {
    for (let y = 24; y < BASE_H; y += 42) {
      circle(x, y, 1.3);
    }
  }

  // 아주 옅은 종이 결
  noFill();
  stroke(255, 255, 255, 34);
  strokeWeight(1);
  rect(8, 8, BASE_W - 16, BASE_H - 16, 22);
}

function col(hex, a = 255) {
  const c = color(hex);
  if (a < 255) c.setAlpha(a);
  return c;
}

function card(x, y, w, h, r, opts = {}) {
  const {
    fillColor = PAL.card,
    strokeColor = null,
    strokeW = 1,
    shadow = true,
    shadowAlpha = 28
  } = opts;

  drawingContext.save();
  if (shadow) {
    drawingContext.shadowColor = `rgba(43,37,33,${shadowAlpha / 255})`;
    drawingContext.shadowBlur = 20;
    drawingContext.shadowOffsetY = 7;
  }
  noStroke();
  fill(fillColor);
  rect(x, y, w, h, r);
  drawingContext.restore();

  if (strokeColor) {
    noFill();
    stroke(strokeColor);
    strokeWeight(strokeW);
    rect(x, y, w, h, r);
  }
}

function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function cellAt(px, py) {
  const gx = Math.floor((px - BOARD_X) / CELL);
  const gy = Math.floor((py - BOARD_Y) / CELL);
  if (gx < 0 || gx >= BOARD_N || gy < 0 || gy >= BOARD_N) return null;
  return board.cell(gx, gy);
}

function drawButton(id, x, y, w, h, label, opts = {}) {
  hits.push({ id, x, y, w, h });

  const hover = pointInRect(mouseX, mouseY, { x, y, w, h });
  const primary = !!opts.primary;
  const color = opts.color || PAL.ink;
  const textColor = opts.textColor || (primary ? "#FFFDF8" : PAL.ink);
  const sub = opts.sub;

  drawingContext.save();
  drawingContext.shadowColor = "rgba(43,37,33,0.16)";
  drawingContext.shadowBlur = hover ? 16 : 8;
  drawingContext.shadowOffsetY = hover ? 5 : 3;

  noStroke();
  fill(primary ? color : (hover ? PAL.paperDeep : PAL.card));
  rect(x, y, w, h, 12);
  drawingContext.restore();

  noFill();
  stroke(primary ? color : (hover ? color : PAL.line));
  strokeWeight(primary ? 1.5 : 1.2);
  rect(x, y, w, h, 12);

  noStroke();
  fill(textColor);
  textAlign(CENTER, CENTER);
  textFont(FONT_SANS);
  textSize(sub ? 14 : 15);
  textStyle(BOLD);
  text(label, x + w / 2, y + h / 2 + (sub ? -8 : 0));

  if (sub) {
    textStyle(NORMAL);
    textSize(10);
    fill(primary ? col("#FFFDF8", 190) : PAL.muted);
    text(sub, x + w / 2, y + h / 2 + 13);
  }

  textAlign(LEFT, TOP);
}

function addToast(text, color, until) {
  toasts.push({ text, color, until, startedAt: millis() });
  if (toasts.length > 3) toasts.shift();
}

function drawToasts(now) {
  toasts = toasts.filter((t) => now < t.until);
  if (!toasts.length) return;

  textFont(FONT_SANS);
  textSize(12);
  textStyle(BOLD);

  let y = 82;
  for (const t of toasts) {
    const remain = t.until - now;
    const fade = Math.min(1, remain / 350);
    const tw = textWidth(t.text) + 34;

    noStroke();
    fill(col(t.color || PAL.ink, 235 * fade));
    rect(BASE_W / 2 - tw / 2, y, tw, 32, 16);

    fill(255, 255, 255, 255 * fade);
    textAlign(CENTER, CENTER);
    text(t.text, BASE_W / 2, y + 16);
    textAlign(LEFT, TOP);

    y += 39;
  }
}

function drawHandCursor(now) {
  if (state !== "play" || !handMode || !handCursor.active) return;

  const p = PLAYERS[currentPlayer];
  const pulse = 1 + Math.sin(now / 180) * 0.05;
  const r = (handCursor.pinching ? 16 : 26) * pulse;

  noFill();
  stroke(col(p.color, 230));
  strokeWeight(2.4);
  circle(handCursor.x, handCursor.y, r);

  noStroke();
  fill(col(p.color, handCursor.pinching ? 255 : 200));
  circle(handCursor.x, handCursor.y, handCursor.pinching ? 9 : 7);

  if (handCursor.pinching) {
    noFill();
    stroke(255, 255, 255, 210);
    strokeWeight(1.5);
    circle(handCursor.x, handCursor.y, r + 9);
  }

  fill(col(p.color, 210));
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(10);
  textStyle(BOLD);
  text(handCursor.pinching ? "핀치!" : "손", handCursor.x, handCursor.y + 39);
  textAlign(LEFT, TOP);
}

function updateCursorStyle() {
  let over = false;
  for (const h of hits) {
    if (pointInRect(mouseX, mouseY, h)) {
      over = true;
      break;
    }
  }

  if (over) cursor(HAND);
  else if (state === "play" && cellAt(mouseX, mouseY)) cursor(CROSS);
  else cursor(ARROW);
}

/* =========================================================
   그리기: 타이틀
   ========================================================= */
function drawTitle(now) {
  textFont(FONT_SANS);
  textAlign(LEFT, TOP);

  fill(PAL.muted);
  textSize(12);
  textStyle(BOLD);
  text("전통 놀이 리믹스 · 땅따먹기", 60, 88);

  textFont(FONT_SERIF);
  textStyle(BOLD);
  fill(PAL.ink);
  textSize(78);
  text("두 개의 미래", 56, 110);

  textFont(FONT_SANS);
  textStyle(NORMAL);
  fill(PLAYERS[1].color);
  textSize(21);
  text("한 땅, 두 마을", 64, 210);

  fill(PAL.inkSoft);
  textSize(15);
  text("개발자는 회색의 내일을, 보호자는 초록의 내일을 짓습니다.", 64, 252);
  text("3분 뒤, 마을은 두 사람이 함께 쓴 하나의 이야기가 됩니다.", 64, 278);

  drawTitleRoleCard(60, 330, 255, 154, PLAYERS[1], [
    "구도심·공터에서 높은 점수",
    "밀집된 구획이 강하다",
    "상대의 4점 땅을 0점으로"
  ]);
  drawTitleRoleCard(337, 330, 255, 154, PLAYERS[2], [
    "숲·습지에서 높은 점수",
    "길게 이어진 녹지가 강하다",
    "경계를 지키며 반격한다"
  ]);

  fill(PAL.muted);
  textSize(11);
  textStyle(BOLD);
  text("VS", 316, 400);

  drawButton("start", 60, 520, 260, 60, "플레이 시작", {
    primary: true,
    color: PAL.ink,
    sub: "5라운드 · 2인 · 약 3분 30초"
  });
  drawButton("tutorial", 337, 520, 255, 60, "조작법 보기", {
    sub: "규칙은 20초면 충분해요"
  });

  drawWebcamToggle(60, 610, 532, 50);

  fill(PAL.muted);
  textSize(11);
  text("웹캠은 선택입니다. 마우스만으로도 끝까지 플레이할 수 있어요.", 60, 674);
  text("p5.js × ml5.js handPose", 60, 696);

  drawMiniBoard(690, 158, 420, { ghost: true });

  fill(PAL.inkSoft);
  textAlign(CENTER, TOP);
  textSize(12);
  textStyle(BOLD);
  text("5×5 · 25칸 · 5라운드", 900, 604);
  textSize(11);
  textStyle(NORMAL);
  fill(PAL.muted);
  text("같은 땅이 누군가에겐 4점, 누군가에겐 0점", 900, 626);

  // 작은 지형 범례
  const chips = [
    ["D", "구도심", "4 / 0"],
    ["F", "숲", "1 / 3"],
    ["W", "습지", "0 / 4"]
  ];
  let cx = 720;
  for (const [k, name, val] of chips) {
    noStroke();
    fill(col(TERRAIN[k].bg, 220));
    rect(cx, 650, 120, 34, 8);
    drawTerrainIcon(k, cx + 18, 667, 18, 220);
    fill(PAL.ink);
    textAlign(LEFT, CENTER);
    textSize(10);
    textStyle(BOLD);
    text(name + " " + val, cx + 36, 667);
    cx += 130;
  }
  textAlign(LEFT, TOP);
}

function drawTitleRoleCard(x, y, w, h, p, bullets) {
  card(x, y, w, h, 16, {
    fillColor: p.soft,
    strokeColor: col(p.color, 70),
    strokeW: 1.4
  });

  noStroke();
  fill(col(p.color, 30));
  circle(x + 42, y + 45, 56);
  drawOwnerPiece(p.id, x + 42, y + 45, 28, 255);

  fill(PAL.ink);
  textAlign(LEFT, TOP);
  textSize(16);
  textStyle(BOLD);
  text(p.name, x + 78, y + 22);

  fill(p.color);
  textSize(11);
  textStyle(BOLD);
  text(p.tagline, x + 78, y + 45);

  fill(PAL.inkSoft);
  textSize(11);
  textStyle(NORMAL);
  for (let i = 0; i < bullets.length; i++) {
    circle(x + 20, y + 82 + i * 22, 3);
    text(bullets[i], x + 30, y + 75 + i * 22);
  }
}

function drawWebcamToggle(x, y, w, h) {
  hits.push({ id: "webcam", x, y, w, h });

  const hover = pointInRect(mouseX, mouseY, { x, y, w, h });
  const on = handMode || wantWebcam;

  noStroke();
  fill(hover ? PAL.paperDeep : PAL.card);
  rect(x, y, w, h, 14);

  noFill();
  stroke(on ? PLAYERS[2].color : PAL.line);
  strokeWeight(1.2);
  rect(x, y, w, h, 14);

  // 토글
  noStroke();
  fill(on ? PLAYERS[2].color : "#CFC5B7");
  rect(x + 16, y + h / 2 - 11, 38, 22, 11);
  fill("#FFFDF8");
  circle(x + 16 + (on ? 27 : 11), y + h / 2, 16);

  textAlign(LEFT, CENTER);
  textSize(12);
  textStyle(BOLD);
  fill(PAL.ink);
  text("웹캠 손 조작", x + 66, y + h / 2 - 7);

  textSize(10);
  textStyle(NORMAL);
  fill(PAL.muted);
  text("ml5 handPose · 선택", x + 66, y + h / 2 + 9);

  const status = !handReady && !mlStatus.includes("없음")
    ? "모델 준비 중"
    : handMode
      ? (hands.length ? "손 인식 중" : "손을 보여주세요")
      : "마우스 모드";

  textAlign(RIGHT, CENTER);
  textSize(10);
  textStyle(BOLD);
  fill(handMode ? PLAYERS[2].color : PAL.muted);
  text(status, x + w - 18, y + h / 2);
  textAlign(LEFT, TOP);
}

/* =========================================================
   그리기: 튜토리얼
   ========================================================= */
function drawTutorial(now) {
  textFont(FONT_SANS);
  textAlign(LEFT, TOP);

  fill(PAL.muted);
  textSize(12);
  textStyle(BOLD);
  text("조작법", 60, 54);

  textFont(FONT_SERIF);
  fill(PAL.ink);
  textSize(38);
  text("20초면 충분한 세 가지", 58, 72);

  drawTutorialCard(60, 132, 340, 380, 1, "2칸을 이어서", "내 땅과 맞닿은 빈 땅 두 칸을 직각으로 놓습니다. 막히면 1칸, 정말 막히면 어디든 1칸(교두보)을 놓을 수 있어요.");
  drawTutorialCard(430, 132, 340, 380, 2, "둘러싸면 뒤집힌다", "상대 칸의 마주 보는 양쪽을 내가 차지하면 그 칸은 내 것으로 뒤집힙니다. 모든 이웃을 내 땅으로 둘러싸도 뒤집힙니다. 연쇄는 최대 8칸.");
  drawTutorialCard(800, 132, 340, 380, 3, "15초 · 5라운드", "15초 안에 놓고, 5라운드 뒤 점수를 셉니다. 지형 점수 + 밀집(+1/쌍) + 경계(+1/칸). 동점이면 경계 접점이 많은 쪽이 이깁니다.");

  drawTutorialDiagram1(230, 255);
  drawTutorialDiagram2(600, 245);
  drawTutorialDiagram3(970, 245);

  drawButton("tutorialStart", 60, 542, 260, 58, "시작하기", {
    primary: true,
    color: PAL.ink,
    sub: "플레이 화면으로"
  });
  drawButton("tutorialBack", 337, 542, 220, 58, "처음으로");

  drawWebcamToggle(60, 628, 532, 50);

  fill(PAL.muted);
  textSize(11);
  text("R 또는 오른쪽 클릭: 블록 회전 · Esc: 처음으로", 620, 648);
}

function drawTutorialCard(x, y, w, h, num, title, body) {
  card(x, y, w, h, 18, {
    fillColor: PAL.card,
    strokeColor: PAL.lineSoft,
    strokeW: 1
  });

  noStroke();
  fill(PAL.ink);
  circle(x + 30, y + 30, 30);
  fill("#FFFDF8");
  textAlign(CENTER, CENTER);
  textSize(14);
  textStyle(BOLD);
  text(num, x + 30, y + 30);

  textAlign(LEFT, TOP);
  fill(PAL.ink);
  textSize(19);
  textStyle(BOLD);
  text(title, x + 56, y + 17);

  fill(PAL.inkSoft);
  textSize(13);
  textStyle(NORMAL);
  text(body, x + 28, y + 214, w - 56, 160);
  textAlign(LEFT, TOP);
}

function drawTutorialDiagram1(cx, cy) {
  const cs = 42;
  const x0 = cx - cs * 2 - 8;
  const y0 = cy - cs * 1.5 - 8;

  // 4x3 미니 보드
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 4; x++) {
      noStroke();
      fill(y === 1 && x < 1 ? col(PLAYERS[1].light, 230) : PAL.paperDeep);
      rect(x0 + x * cs + 2, y0 + y * cs + 2, cs - 4, cs - 4, 5);
    }
  }

  // P1 영역
  noFill();
  stroke(PLAYERS[1].color);
  strokeWeight(2.4);
  rect(x0 + 2, y0 + cs + 2, cs - 4, cs - 4, 5);

  // 고스트 도미노
  noStroke();
  fill(col(PLAYERS[1].color, 70));
  rect(x0 + cs + 2, y0 + cs + 2, cs - 4, cs - 4, 5);
  rect(x0 + cs * 2 + 2, y0 + cs + 2, cs - 4, cs - 4, 5);
  noFill();
  stroke(PLAYERS[1].color);
  strokeWeight(2);
  rect(x0 + cs + 2, y0 + cs + 2, cs - 4, cs - 4, 5);
  rect(x0 + cs * 2 + 2, y0 + cs + 2, cs - 4, cs - 4, 5);

  // 화살표
  stroke(PLAYERS[1].color);
  strokeWeight(1.6);
  line(x0 + cs * 0.9, y0 + cs * 1.5, x0 + cs * 1.5, y0 + cs * 1.5);
  fill(PLAYERS[1].color);
  noStroke();
  triangle(
    x0 + cs * 1.5, y0 + cs * 1.5,
    x0 + cs * 1.35, y0 + cs * 1.5 - 5,
    x0 + cs * 1.35, y0 + cs * 1.5 + 5
  );
}

function drawTutorialDiagram2(cx, cy) {
  const cs = 34;
  const x0 = cx - cs * 2.1;
  const y0 = cy - cs * 1.45;

  // 샌드위치
  const sandwich = [
    { dx: 0, owner: 1 },
    { dx: 1, owner: 2 },
    { dx: 2, owner: 1 }
  ];
  for (const s of sandwich) {
    noStroke();
    fill(s.owner === 1 ? PLAYERS[1].light : PLAYERS[2].light);
    rect(x0 + s.dx * cs, y0, cs - 6, cs - 6, 5);
    noFill();
    stroke(PLAYERS[s.owner].color);
    strokeWeight(2);
    rect(x0 + s.dx * cs, y0, cs - 6, cs - 6, 5);
    drawTerrainIcon("A", x0 + s.dx * cs + (cs - 6) / 2, y0 + (cs - 6) / 2, 18, 210);
  }

  // 가운데 뒤집힘 화살표
  fill(PLAYERS[2].color);
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(20);
  text("↻", x0 + cs + (cs - 6) / 2, y0 + (cs - 6) / 2);
  textAlign(LEFT, TOP);

  // 완전 포위
  const bx = x0 + cs * 0.2;
  const by = y0 + cs + 10;
  const cross = [
    [1, 0], [0, 1], [2, 1], [1, 2]
  ];
  for (const [gx, gy] of cross) {
    noStroke();
    fill(PLAYERS[1].light);
    rect(bx + gx * cs, by + gy * cs, cs - 6, cs - 6, 5);
    noFill();
    stroke(PLAYERS[1].color);
    strokeWeight(2);
    rect(bx + gx * cs, by + gy * cs, cs - 6, cs - 6, 5);
  }
  noStroke();
  fill(PLAYERS[2].light);
  rect(bx + cs, by + cs, cs - 6, cs - 6, 5);
  noFill();
  stroke(PLAYERS[2].color);
  strokeWeight(2);
  rect(bx + cs, by + cs, cs - 6, cs - 6, 5);
  fill(PLAYERS[2].color);
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(17);
  text("↻", bx + cs + (cs - 6) / 2, by + cs + (cs - 6) / 2);
  textAlign(LEFT, TOP);
}

function drawTutorialDiagram3(cx, cy) {
  noFill();
  stroke(PLAYERS[1].color);
  strokeWeight(4.5);
  circle(cx, cy - 14, 94);

  fill(PAL.ink);
  noStroke();
  textAlign(CENTER, CENTER);
  textFont(FONT_SANS);
  textSize(28);
  textStyle(BOLD);
  text("15", cx, cy - 18);
  textSize(10);
  textStyle(NORMAL);
  fill(PAL.muted);
  text("초 / 턴", cx, cy + 8);

  const chips = [
    ["지형", "4"],
    ["밀집", "+1"],
    ["경계", "+1"]
  ];
  let x = cx - 108;
  for (const [label, val] of chips) {
    noStroke();
    fill(PAL.paperDeep);
    rect(x, cy + 42, 68, 38, 8);
    fill(PAL.muted);
    textSize(8);
    textStyle(BOLD);
    text(label, x + 34, cy + 52);
    fill(PAL.ink);
    textSize(14);
    text(val, x + 34, cy + 67);
    x += 74;
  }
  textAlign(LEFT, TOP);
}

/* =========================================================
   그리기: 플레이 화면
   ========================================================= */
function drawPlay(now) {
  drawHeader(now);
  drawBoardArea(now);
  drawRightPanel(now);
  drawBottomBar(now);
}

function drawHeader(now) {
  textFont(FONT_SANS);
  textAlign(LEFT, TOP);

  textFont(FONT_SERIF);
  fill(PAL.ink);
  textSize(26);
  textStyle(BOLD);
  text("두 개의 미래", 60, 22);

  textFont(FONT_SANS);
  fill(PAL.muted);
  textSize(11);
  textStyle(NORMAL);
  text("한 땅, 두 마을", 60, 53);

  // 중앙 라운드
  const pillW = 232;
  const pillX = BASE_W / 2 - pillW / 2;
  noStroke();
  fill(col(PAL.card, 180));
  rect(pillX, 26, pillW, 32, 16);
  noFill();
  stroke(PAL.lineSoft);
  strokeWeight(1);
  rect(pillX, 26, pillW, 32, 16);

  fill(PAL.inkSoft);
  textAlign(CENTER, CENTER);
  textSize(11);
  textStyle(BOLD);
  text(`라운드 ${round} / ${ROUNDS} · ${PLAYERS[currentPlayer].short}의 차례`, BASE_W / 2, 42);

  // ml5 상태
  const statusColor = handMode
    ? PLAYERS[2].color
    : handReady
      ? "#8A7D70"
      : "#B5651D";

  noStroke();
  fill(col(PAL.card, 190));
  rect(920, 26, 220, 32, 16);
  fill(statusColor);
  circle(936, 42, 7);
  fill(PAL.muted);
  textAlign(LEFT, CENTER);
  textSize(10);
  textStyle(BOLD);
  text(mlStatus, 948, 42);
  textAlign(LEFT, TOP);
}

function drawBoardArea(now) {
  // 보드 카드
  card(BOARD_X - 12, BOARD_Y - 12, BOARD_SIZE + 24, BOARD_SIZE + 24, 20, {
    fillColor: PAL.card,
    shadowAlpha: 24
  });

  textFont(FONT_SANS);
  fill(PAL.muted);
  textSize(10);
  textStyle(BOLD);
  text("마을의 마지막 25칸", BOARD_X - 2, BOARD_Y - 30);

  for (const c of board.allCells()) drawMainTile(c, now);
  drawFrontierLines(BOARD_X, BOARD_Y, CELL, 3.2);

  drawPredictedFlips(now);
  drawGhostPreview(now);

  if (hoverCell && !preview) {
    drawCellOutline(hoverCell, col(PAL.ink, 60), 1.4);
  }

  if (resolving && resolveInfo) {
    const msg = resolveInfo.count > 0
      ? `${resolveInfo.count}칸이 뒤집히는 중`
      : "새로운 구역을 세우는 중";

    const w = 220;
    const x = BOARD_X + BOARD_SIZE / 2 - w / 2;
    const y = BOARD_Y + BOARD_SIZE - 46;

    noStroke();
    fill(col(PAL.ink, 218));
    rect(x, y, w, 34, 17);
    fill("#FFFDF8");
    textAlign(CENTER, CENTER);
    textSize(12);
    textStyle(BOLD);
    text(msg, x + w / 2, y + 17);
    textAlign(LEFT, TOP);
  }
}

function drawMainTile(c, now) {
  const x = BOARD_X + c.x * CELL;
  const y = BOARD_Y + c.y * CELL;
  const pad = 3.5;
  const s = CELL - pad * 2;
  const bx = x + pad;
  const by = y + pad;
  const t = TERRAIN[c.terrain];

  noStroke();
  fill(t.bg);
  rect(bx, by, s, s, 8);

  if (c.owner) {
    noStroke();
    fill(col(PLAYERS[c.owner].color, 40));
    rect(bx, by, s, s, 8);

    noFill();
    stroke(col(PLAYERS[c.owner].color, 235));
    strokeWeight(2.8);
    rect(bx + 1.5, by + 1.5, s - 3, s - 3, 7);
  }

  noFill();
  stroke(255, 255, 255, 95);
  strokeWeight(1);
  rect(bx + 1, by + 1, s - 2, s - 2, 7);

  // 지형 아이콘
  drawTerrainIcon(c.terrain, bx + s / 2, by + s / 2 - 4, s * 0.42, c.owner ? 155 : 225);

  // 가치 칩
  drawValueChip(bx + 7, by + 7, 24, 19, t.dev, "dev", c.owner === 1);
  drawValueChip(bx + s - 31, by + 7, 24, 19, t.eco, "eco", c.owner === 2);

  // 소유 표시
  if (c.owner) {
    drawOwnerPiece(c.owner, bx + s - 21, by + s - 21, 18, 250);
  }

  // 최근 배치 펄스
  const dt = now - (c.placedAt || 0);
  if (dt >= 0 && dt < 420) {
    const a = 1 - dt / 420;
    noStroke();
    fill(255, 255, 255, 170 * a);
    rect(bx, by, s, s, 8);

    noFill();
    stroke(col(PLAYERS[c.owner] ? PLAYERS[c.owner].color : PAL.ink, 220 * a));
    strokeWeight(2.5);
    rect(bx + 2, by + 2, s - 4, s - 4, 7);
  }

  // 뒤집기 애니메이션
  if (c.flip) {
    const p = constrain((now - c.flip.start) / 480, 0, 1);

    if (p >= 1) {
      c.flip = null;
    } else {
      const ease = p * p * (3 - 2 * p);
      const h = s * (1 - ease);

      noStroke();
      fill(col(PLAYERS[c.flip.from].color, 200 * (1 - p)));
      rect(bx, by + s - h, s, h, 8);

      stroke(255, 255, 255, 230 * (1 - p));
      strokeWeight(2.5);
      line(bx + 3, by + s - h, bx + s - 3, by + s - h);

      // 작은 파티클
      noStroke();
      fill(col(PLAYERS[c.flip.to].color, 220 * (1 - p)));
      for (let i = 0; i < 4; i++) {
        const px = bx + s / 2 + Math.sin(now / 140 + i * 2.1) * (10 + i * 9);
        const py = by + s - h - 8 - ((now / 8 + i * 13) % 34);
        circle(px, py, 3 + (i % 2));
      }
    }
  }
}

function drawValueChip(x, y, w, h, value, kind, isOwner) {
  const base = kind === "dev" ? PLAYERS[1].color : PLAYERS[2].color;
  const alpha = isOwner ? 235 : 120;

  noStroke();
  fill(col(base, alpha));
  rect(x, y, w, h, 6);

  fill(isOwner ? "#FFFDF8" : col(PAL.ink, 170));
  textAlign(CENTER, CENTER);
  textFont(FONT_SANS);
  textSize(11);
  textStyle(BOLD);
  text(value, x + w / 2, y + h / 2 + 1);
  textAlign(LEFT, TOP);
}

function drawPredictedFlips(now) {
  if (!preview || !preview.valid || !preview.flips || !preview.flips.length) return;

  for (const f of preview.flips) {
    const x = BOARD_X + f.cell.x * CELL;
    const y = BOARD_Y + f.cell.y * CELL;
    const s = CELL - 7;
    const pulse = 0.65 + Math.sin(now / 150) * 0.25;

    noFill();
    stroke(255, 255, 255, 210 * pulse);
    strokeWeight(3.5);
    rect(x + 3.5, y + 3.5, s, s, 8);

    noStroke();
    fill(col(PLAYERS[currentPlayer].color, 235));
    textAlign(CENTER, CENTER);
    textSize(15);
    textStyle(BOLD);
    text("↻", x + CELL / 2, y + CELL / 2 - 22);
    textAlign(LEFT, TOP);
  }
}

function drawGhostPreview(now) {
  if (!preview || resolving) return;
  const p = PLAYERS[currentPlayer];
  const valid = preview.valid;

  for (const c of preview.cells) {
    const x = BOARD_X + c.x * CELL + 3.5;
    const y = BOARD_Y + c.y * CELL + 3.5;
    const s = CELL - 7;

    noStroke();
    fill(valid ? col(p.color, 42) : col(PAL.danger, 32));
    rect(x, y, s, s, 8);

    noFill();
    stroke(valid ? col(p.color, 230) : col(PAL.danger, 220));
    strokeWeight(3);
    drawingContext.setLineDash([8, 6]);
    rect(x, y, s, s, 8);
    drawingContext.setLineDash([]);

    if (valid) {
      drawOwnerPiece(currentPlayer, x + s - 22, y + s - 22, 17, 160);
    } else {
      noStroke();
      fill(col(PAL.danger, 220));
      textAlign(CENTER, CENTER);
      textSize(16);
      text("×", x + s / 2, y + s / 2);
      textAlign(LEFT, TOP);
    }
  }

  // 도미노 연결선
  if (preview.cells.length === 2) {
    const a = preview.cells[0];
    const b = preview.cells[1];
    stroke(valid ? col(p.color, 190) : col(PAL.danger, 150));
    strokeWeight(2);
    line(
      BOARD_X + a.x * CELL + CELL / 2,
      BOARD_Y + a.y * CELL + CELL / 2,
      BOARD_X + b.x * CELL + CELL / 2,
      BOARD_Y + b.y * CELL + CELL / 2
    );
  }
}

function drawCellOutline(c, colorValue, weight) {
  const x = BOARD_X + c.x * CELL + 3;
  const y = BOARD_Y + c.y * CELL + 3;
  noFill();
  stroke(colorValue);
  strokeWeight(weight);
  rect(x, y, CELL - 6, CELL - 6, 8);
}

function drawFrontierLines(x0, y0, cs, weight = 3) {
  for (const c of board.allCells()) {
    const R = board.cell(c.x + 1, c.y);
    const D = board.cell(c.x, c.y + 1);

    if (R && c.owner > 0 && R.owner > 0 && c.owner !== R.owner) {
      const x = x0 + (c.x + 1) * cs;
      const y = y0 + c.y * cs;
      drawBorderGlow(x, y + cs * 0.12, x, y + cs * 0.88, c.owner, R.owner, weight);
    }

    if (D && c.owner > 0 && D.owner > 0 && c.owner !== D.owner) {
      const x = x0 + c.x * cs;
      const y = y0 + (c.y + 1) * cs;
      drawBorderGlow(x + cs * 0.12, y, x + cs * 0.88, y, c.owner, D.owner, weight);
    }
  }
}

function drawBorderGlow(x1, y1, x2, y2, o1, o2, weight) {
  const blend = lerpColor(color(PLAYERS[o1].color), color(PLAYERS[o2].color), 0.5);
  blend.setAlpha(235);

  stroke(255, 255, 255, 90);
  strokeWeight(weight * 2.6);
  line(x1, y1, x2, y2);

  stroke(blend);
  strokeWeight(weight * 0.9);
  line(x1, y1, x2, y2);
}

/* =========================================================
   그리기: 오른쪽 패널
   ========================================================= */
function drawRightPanel(now) {
  drawPlayerCard(1, 104, now);
  drawTimerCard(now);
  drawPlayerCard(2, 388, now);
  drawLegend();
}

function drawPlayerCard(playerId, y, now) {
  const p = PLAYERS[playerId];
  const sc = board.score(playerId);
  const active = state === "play" && turnActive && currentPlayer === playerId && !resolving;
  const h = 166;

  card(PANEL_X, y, PANEL_W, h, 18, {
    fillColor: active ? p.soft : PAL.card,
    strokeColor: active ? col(p.color, 190) : PAL.lineSoft,
    strokeW: active ? 2 : 1,
    shadowAlpha: active ? 36 : 18
  });

  // 액티브 표시
  if (active) {
    noStroke();
    fill(p.color);
    rect(PANEL_X + 1, y + 20, 5, h - 40, 3);
  }

  noStroke();
  fill(col(p.color, active ? 42 : 26));
  circle(PANEL_X + 46, y + 54, 62);
  drawOwnerPiece(playerId, PANEL_X + 46, y + 54, 34, 255);

  fill(PAL.ink);
  textAlign(LEFT, TOP);
  textSize(19);
  textStyle(BOLD);
  text(p.name, PANEL_X + 86, y + 26);

  fill(p.color);
  textSize(11);
  textStyle(BOLD);
  text(p.tagline, PANEL_X + 86, y + 51);

  // 점수
  textAlign(RIGHT, TOP);
  fill(p.color);
  textSize(42);
  textStyle(BOLD);
  text(sc.total, PANEL_X + PANEL_W - 28, y + 18);

  fill(PAL.muted);
  textSize(10);
  textStyle(BOLD);
  text("점", PANEL_X + PANEL_W - 28, y + 66);

  // 세부 점수
  textAlign(LEFT, TOP);
  fill(PAL.inkSoft);
  textSize(11);
  textStyle(NORMAL);
  text(`지형 ${sc.base}  ·  밀집 ${sc.density}  ·  경계 ${sc.frontier}`, PANEL_X + 86, y + 92);

  fill(PAL.muted);
  textSize(11);
  text(`영역 ${sc.tiles}칸`, PANEL_X + 86, y + 114);

  // 역할 설명
  fill(PAL.muted);
  textSize(9);
  textStyle(BOLD);
  text(
    playerId === 1 ? "구도심 · 공터" : "숲 · 습지",
    PANEL_X + 86,
    y + 136
  );
  textSize(9);
  textStyle(NORMAL);
  text(
    playerId === 1 ? "개발 4점 땅을 노린다" : "환경 4점 땅을 노린다",
    PANEL_X + 158,
    y + 136
  );
}

function drawTimerCard(now) {
  const p = PLAYERS[currentPlayer];
  const y = 286;
  const h = 90;

  card(PANEL_X, y, PANEL_W, h, 16, {
    fillColor: PAL.card,
    strokeColor: PAL.lineSoft,
    shadowAlpha: 16
  });

  textAlign(LEFT, TOP);
  fill(PAL.muted);
  textSize(10);
  textStyle(BOLD);
  text(`라운드 ${round} / ${ROUNDS}`, PANEL_X + 22, y + 16);
  text("차례", PANEL_X + 22, y + 36);
  fill(p.color);
  textSize(15);
  textStyle(BOLD);
  text(p.short, PANEL_X + 22, y + 50);

  if (resolving) {
    fill(p.color);
    textAlign(RIGHT, TOP);
    textSize(24);
    textStyle(BOLD);
    text("정산 중", PANEL_X + PANEL_W - 24, y + 18);
    fill(PAL.muted);
    textSize(10);
    textStyle(NORMAL);
    text("땅이 뒤집히고 있어요", PANEL_X + PANEL_W - 24, y + 50);
    textAlign(LEFT, TOP);
  } else {
    const remain = Math.max(0, TURN_MS - (now - turnStart));
    const seconds = Math.ceil(remain / 1000);
    const urgent = seconds <= 5;

    fill(urgent ? PAL.danger : p.color);
    textAlign(RIGHT, TOP);
    textSize(44);
    textStyle(BOLD);
    text(seconds, PANEL_X + PANEL_W - 54, y + 10);

    fill(PAL.muted);
    textSize(11);
    textStyle(BOLD);
    text("초", PANEL_X + PANEL_W - 38, y + 33);
    textAlign(LEFT, TOP);

    // 진행 바
    const barX = PANEL_X + 22;
    const barY = y + h - 17;
    const barW = PANEL_W - 44;
    noStroke();
    fill(PAL.lineSoft);
    rect(barX, barY, barW, 6, 3);
    fill(urgent ? PAL.danger : p.color);
    rect(barX, barY, barW * (remain / TURN_MS), 6, 3);
  }
}

function drawLegend() {
  const y = 576;
  const h = 90;

  card(PANEL_X, y, PANEL_W, h, 16, {
    fillColor: PAL.card,
    strokeColor: PAL.lineSoft,
    shadowAlpha: 14
  });

  fill(PAL.muted);
  textAlign(LEFT, TOP);
  textSize(9);
  textStyle(BOLD);
  text("땅의 두 가지 가치", PANEL_X + 16, y + 12);
  textAlign(RIGHT, TOP);
  fill(PLAYERS[1].color);
  text("개발", PANEL_X + PANEL_W - 78, y + 12);
  fill(PLAYERS[2].color);
  text("환경", PANEL_X + PANEL_W - 16, y + 12);
  textAlign(LEFT, TOP);

  const chipW = 92;
  const gap = 5;
  let x = PANEL_X + 10;

  for (const key of ["D", "V", "A", "F", "W"]) {
    const t = TERRAIN[key];
    noStroke();
    fill(col(t.bg, 235));
    rect(x, y + 34, chipW, 46, 7);

    drawTerrainIcon(key, x + 18, y + 57, 20, 225);

    fill(PAL.ink);
    textAlign(LEFT, CENTER);
    textSize(9);
    textStyle(BOLD);
    text(t.name, x + 32, y + 46);

    fill(PLAYERS[1].color);
    textSize(11);
    text(t.dev, x + 34, y + 66);
    fill(PAL.muted);
    textSize(9);
    text("·", x + 44, y + 66);
    fill(PLAYERS[2].color);
    textSize(11);
    text(t.eco, x + 50, y + 66);

    x += chipW + gap;
  }
  textAlign(LEFT, TOP);
}

/* =========================================================
   그리기: 하단 바
   ========================================================= */
function drawBottomBar(now) {
  const x = 60;
  const y = BOTTOM_Y;

  card(x, y, 1080, BOTTOM_H, 18, {
    fillColor: PAL.card,
    strokeColor: PAL.lineSoft,
    shadowAlpha: 18
  });

  const p = PLAYERS[currentPlayer];

  noStroke();
  fill(p.color);
  circle(x + 26, y + 25, 9);

  fill(PAL.ink);
  textAlign(LEFT, TOP);
  textSize(15);
  textStyle(BOLD);
  text(
    resolving ? "땅이 뒤집히는 중" : `지금은 ${p.short}의 차례`,
    x + 40,
    y + 15
  );

  fill(PAL.muted);
  textSize(11);
  textStyle(NORMAL);
  const guide = handMode && handCursor.active
    ? "손을 움직여 칸을 고르고, 엄지와 검지를 모아 핀치!"
    : "빈 칸을 클릭하면 2칸 블록이 놓입니다. R 또는 오른쪽 클릭으로 회전.";
  text(guide, x + 18, y + 44);

  text("상대 칸을 양쪽에서 끼거나 완전히 둘러싸면 뒤집힙니다.", x + 18, y + 66);

  fill(PAL.muted);
  textSize(10);
  textStyle(NORMAL);
  text("0점 땅으로 상대의 4점을 지우는 견제도 강력합니다.", x + 18, y + 87);

  // 미니 도미노
  const dx = 482;
  const dy = y + 35;
  const mc = 34;
  const gap = 4;
  const horizontal = desiredDir === 0 || desiredDir === 2;

  fill(PAL.muted);
  textSize(9);
  textStyle(BOLD);
  text("2칸 블록", dx, y + 14);

  const mini = [
    { x: dx, y: dy },
    { x: horizontal ? dx + mc + gap : dx, y: horizontal ? dy : dy + mc + gap }
  ];

  for (const m of mini) {
    noStroke();
    fill(col(p.color, 50));
    rect(m.x, m.y, mc, mc, 7);

    drawOwnerPiece(currentPlayer, m.x + mc / 2, m.y + mc - 8, mc * 0.42, 150);

    noFill();
    stroke(col(p.color, 220));
    strokeWeight(2);
    rect(m.x, m.y, mc, mc, 7);
  }

  fill(p.color);
  textAlign(LEFT, CENTER);
  textSize(13);
  textStyle(BOLD);
  text(DIRS[desiredDir].glyph, dx + mc * 2 + gap + 14, dy + mc / 2);
  textAlign(LEFT, TOP);

  // 버튼
  drawButton("rotate", BTN.rotate.x, BTN.rotate.y, BTN.rotate.w, BTN.rotate.h, "회전  R", {
    sub: DIRS[desiredDir].name
  });
  drawWebcamButton();

  drawCameraPreview(948, 690, 172, 98);
}

function drawWebcamButton() {
  const b = BTN.webcam;
  hits.push({ id: "webcam", x: b.x, y: b.y, w: b.w, h: b.h });

  const hover = pointInRect(mouseX, mouseY, b);
  const on = handMode;

  noStroke();
  fill(on ? PLAYERS[2].soft : (hover ? PAL.paperDeep : PAL.card));
  rect(b.x, b.y, b.w, b.h, 12);

  noFill();
  stroke(on ? PLAYERS[2].color : PAL.line);
  strokeWeight(1.2);
  rect(b.x, b.y, b.w, b.h, 12);

  noStroke();
  fill(on ? PLAYERS[2].color : PAL.muted);
  circle(b.x + 18, b.y + 18, 7);

  fill(PAL.ink);
  textAlign(LEFT, TOP);
  textSize(11);
  textStyle(BOLD);
  text(on ? "웹캠 끄기" : "웹캠 손 조작", b.x + 30, b.y + 10);

  fill(PAL.muted);
  textSize(9);
  textStyle(NORMAL);
  text(handReady ? "ml5 handPose" : "모델 준비 중", b.x + 30, b.y + 27);
  textAlign(LEFT, TOP);
}

function drawCameraPreview(x, y, w, h) {
  card(x, y, w, h, 12, {
    fillColor: "#211D19",
    strokeColor: PAL.lineSoft,
    shadowAlpha: 10
  });

  const ready = video && video.elt && video.elt.readyState >= 2;

  if (!ready) {
    noFill();
    stroke(col("#FFFDF8", 110));
    strokeWeight(1.5);
    rect(x + w / 2 - 17, y + h / 2 - 22, 34, 26, 5);
    circle(x + w / 2, y + h / 2 - 9, 10);
    fill(col("#FFFDF8", 110));
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(9);
    textStyle(BOLD);
    text(
      handMode ? camStatus : (camStatus.includes("권한") ? camStatus : "마우스 모드"),
      x + w / 2,
      y + h / 2 + 12
    );
    textAlign(LEFT, TOP);
    return;
  }

  const ctx = drawingContext;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, w - 4, h - 4, 10);
  ctx.clip();

  push();
  translate(x + w, y);
  scale(-1, 1);
  image(video, 0, 0, w, h);
  pop();

  // 손 골격
  if (hands.length) {
    const kp = hands[0].keypoints;
    if (kp && kp.length >= 21) {
      const vw = video.elt.videoWidth || 320;
      const vh = video.elt.videoHeight || 240;
      const mapX = (kx) => x + w - (kx / vw) * w;
      const mapY = (ky) => y + (ky / vh) * h;

      stroke(255, 255, 255, 190);
      strokeWeight(1.2);
      for (const [a, b] of HAND_BONES) {
        line(mapX(kp[a].x), mapY(kp[a].y), mapX(kp[b].x), mapY(kp[b].y));
      }

      noStroke();
      fill(255, 255, 255, 220);
      for (const k of kp) circle(mapX(k.x), mapY(k.y), 2.6);

      const p = PLAYERS[currentPlayer];
      noFill();
      stroke(p.color);
      strokeWeight(2);
      circle(mapX(kp[8].x), mapY(kp[8].y), 10);
    }
  }

  ctx.restore();

  // REC 점
  noStroke();
  fill(handMode ? "#E05252" : PAL.muted);
  circle(x + 12, y + 12, 6);
  fill(col("#FFFDF8", 200));
  textAlign(LEFT, TOP);
  textSize(8);
  textStyle(BOLD);
  text("LIVE", x + 19, y + 7);

  if (!hands.length) {
    noStroke();
    fill(col("#211D19", 190));
    rect(x + 12, y + h - 28, w - 24, 18, 9);
    fill("#FFFDF8");
    textAlign(CENTER, CENTER);
    textSize(9);
    textStyle(BOLD);
    text("손을 카메라에 보여주세요", x + w / 2, y + h - 19);
    textAlign(LEFT, TOP);
  }
}

/* =========================================================
   그리기: 미니 보드 (타이틀/결과)
   ========================================================= */
function drawMiniBoard(x, y, size, opts = {}) {
  const cs = size / BOARD_N;
  const ghost = opts.ghost;

  card(x - 8, y - 8, size + 16, size + 16, 16, {
    fillColor: PAL.card,
    shadowAlpha: 20
  });

  for (const c of board.allCells()) {
    const bx = x + c.x * cs;
    const by = y + c.y * cs;

    noStroke();
    fill(TERRAIN[c.terrain].bg);
    rect(bx + 1.5, by + 1.5, cs - 3, cs - 3, 5);

    if (c.owner) {
      noStroke();
      fill(col(PLAYERS[c.owner].color, 55));
      rect(bx + 1.5, by + 1.5, cs - 3, cs - 3, 5);

      noFill();
      stroke(col(PLAYERS[c.owner].color, 220));
      strokeWeight(2);
      rect(bx + 2.5, by + 2.5, cs - 5, cs - 5, 4);
    }

    drawTerrainIcon(c.terrain, bx + cs / 2, by + cs / 2 + 1, cs * 0.42, c.owner ? 170 : 230);

    if (c.owner) {
      drawOwnerPiece(c.owner, bx + cs - 13, by + cs - 13, 12, 245);
    }
  }

  drawFrontierLines(x, y, cs, 2);

  if (ghost) {
    const pv = board.preview(board.cell(0, 1), 1, 0);
    if (pv) {
      for (const c of pv.cells) {
        const bx = x + c.x * cs + 2;
        const by = y + c.y * cs + 2;
        noStroke();
        fill(col(PLAYERS[1].color, pv.valid ? 70 : 30));
        rect(bx, by, cs - 4, cs - 4, 5);
        noFill();
        stroke(col(PLAYERS[1].color, pv.valid ? 220 : 120));
        strokeWeight(2);
        rect(bx, by, cs - 4, cs - 4, 5);
      }
    }
  }

  noFill();
  stroke(col(PAL.line, 180));
  strokeWeight(1);
  rect(x - 2, y - 2, size + 4, size + 4, 10);
}

/* =========================================================
   그리기: 결과 화면
   ========================================================= */
function drawResult(now) {
  textFont(FONT_SANS);
  textAlign(LEFT, TOP);

  const winner = result.winner;
  const bannerColor = winner ? PLAYERS[winner].color : PAL.inkSoft;
  const reveal = easeOutCubic(Math.min(1, (now - resultStart) / 1100));

  // 우승 배너
  noStroke();
  fill(bannerColor);
  rect(60, 92, 1080, 78, 18);

  fill(col("#FFFDF8", 190));
  textSize(10);
  textStyle(BOLD);
  text(`${ROUNDS}라운드 종료 · 마을의 마지막 모습`, 84, 108);

  textFont(FONT_SERIF);
  fill("#FFFDF8");
  textSize(31);
  textStyle(BOLD);
  const title = winner
    ? `${PLAYERS[winner].name}의 승리`
    : "공동 승리";
  text(title, 80, 124);

  textFont(FONT_SANS);
  fill(col("#FFFDF8", 210));
  textSize(11);
  textStyle(NORMAL);
  const sub = winner
    ? (result.tie === "frontier"
      ? "점수는 같았지만, 경계 접점이 더 많은 쪽이 마을을 이끌었습니다."
      : "같은 땅 위에 더 많은 미래를 새겼습니다.")
    : "두 미래가 같은 점수로 마을을 나눴습니다.";
  textAlign(RIGHT, CENTER);
  text(sub, 1116, 132);
  textAlign(LEFT, TOP);

  // 미니 보드
  drawMiniBoard(60, 196, 400, { ghost: false });

  // 등급
  drawGradeBadge(60, 618, 400, 112);

  // 점수 카드
  drawResultScores(480, 196, 660, 182, reveal);

  // 스토리
  drawStoryCard(480, 394, 660, 296, now);

  // 버튼
  drawButton("restart", 480, 706, 206, 54, "다시 쓰기  R", {
    primary: true,
    color: PAL.ink
  });
  drawButton("screenshot", 700, 706, 184, 54, "스크린샷");
  drawButton("home", 898, 706, 164, 54, "처음으로");
}

function drawGradeBadge(x, y, w, h) {
  const g = GRADES[result.co.grade] || GRADES.C;

  card(x, y, w, h, 16, {
    fillColor: PAL.card,
    strokeColor: col(g.color, 130),
    strokeW: 1.4,
    shadowAlpha: 18
  });

  noStroke();
  fill(col(g.color, 22));
  rect(x + 1, y + 1, w - 2, h - 2, 16);

  textAlign(LEFT, TOP);
  fill(PAL.muted);
  textSize(9);
  textStyle(BOLD);
  text("공존 등급", x + 20, y + 16);

  textFont(FONT_SERIF);
  fill(g.color);
  textSize(54);
  textStyle(BOLD);
  text(g.label, x + 20, y + 32);

  textFont(FONT_SANS);
  fill(PAL.ink);
  textSize(12);
  textStyle(BOLD);
  text("이 마을은 어떤 마을인가", x + 96, y + 27);

  fill(PAL.inkSoft);
  textSize(11);
  textStyle(NORMAL);
  text(g.desc, x + 96, y + 47, w - 118, 50);

  fill(PAL.muted);
  textSize(9);
  textStyle(BOLD);
  text(
    `균형 ${result.co.balance}/2 · 교류 ${result.co.contactPts}/2 · 서로의 땅 ${result.co.cross}/2`,
    x + 20,
    y + h - 22
  );
  textAlign(LEFT, TOP);
}

function drawResultScores(x, y, w, h, reveal) {
  card(x, y, w, h, 16, {
    fillColor: PAL.card,
    strokeColor: PAL.lineSoft,
    shadowAlpha: 18
  });

  fill(PAL.muted);
  textAlign(LEFT, TOP);
  textSize(9);
  textStyle(BOLD);
  text("최종 점수", x + 20, y + 14);
  textAlign(LEFT, TOP);

  const cols = [
    { p: PLAYERS[1], sc: result.s1, x: x + 20, w: 305 },
    { p: PLAYERS[2], sc: result.s2, x: x + 338, w: 305 }
  ];

  for (const column of cols) {
    const p = column.p;
    const sc = column.sc;
    const isWinner = result.winner === p.id;

    noStroke();
    fill(col(p.color, 15));
    rect(column.x, y + 34, column.w, h - 50, 12);

    fill(p.color);
    textSize(11);
    textStyle(BOLD);
    text(p.name, column.x + 16, y + 46);

    if (isWinner) {
      noStroke();
      fill(p.color);
      rect(column.x + column.w - 52, y + 42, 38, 18, 9);
      fill("#FFFDF8");
      textAlign(CENTER, CENTER);
      textSize(8);
      textStyle(BOLD);
      text("승리", column.x + column.w - 33, y + 51);
      textAlign(LEFT, TOP);
    }

    const shown = Math.floor(sc.total * reveal);
    fill(p.color);
    textSize(36);
    textStyle(BOLD);
    const shownW = textWidth(String(shown));
    text(shown, column.x + 16, y + 65);

    fill(PAL.muted);
    textSize(9);
    textStyle(BOLD);
    text("점", column.x + 16 + shownW + 8, y + 90);

    fill(PAL.inkSoft);
    textSize(10);
    textStyle(NORMAL);
    text(
      `지형 ${Math.floor(sc.base * reveal)} · 밀집 ${Math.floor(sc.density * reveal)} · 경계 ${Math.floor(sc.frontier * reveal)}`,
      column.x + 16,
      y + 111
    );

    fill(PAL.muted);
    textSize(9);
    text(`${sc.tiles}칸 · 경계 접점 ${sc.frontier}`, column.x + 16, y + 132);
  }

  if (result.tie === "draw") {
    fill(PAL.muted);
    textAlign(CENTER, TOP);
    textSize(9);
    textStyle(BOLD);
    text("점수와 경계 접점이 모두 같아 공동 승리", x + w / 2, y + h - 18);
    textAlign(LEFT, TOP);
  }
}

function drawStoryCard(x, y, w, h, now) {
  card(x, y, w, h, 16, {
    fillColor: PAL.card,
    strokeColor: PAL.lineSoft,
    shadowAlpha: 18
  });

  fill(PAL.muted);
  textAlign(LEFT, TOP);
  textSize(9);
  textStyle(BOLD);
  text("마을 연대기", x + 20, y + 14);

  textAlign(RIGHT, TOP);
  text("한 땅, 두 마을", x + w - 20, y + 14);
  textAlign(LEFT, TOP);

  const appear = Math.min(1, Math.max(0, (now - resultStart - 450) / 900));
  const alpha = 255 * appear;

  textFont(FONT_SERIF);
  fill(col(PAL.ink, alpha));
  textSize(14);
  textStyle(NORMAL);
  textAlign(LEFT, TOP);

  let yy = y + 44;
  for (const line of result.story) {
    const wrapped = wrapText(line, w - 44);
    for (const part of wrapped) {
      text(part, x + 22, yy);
      yy += 23;
    }
    yy += 6;
  }

  textFont(FONT_SANS);
  fill(col(PAL.muted, alpha));
  textSize(9);
  textStyle(BOLD);
  text("결과는 스크린샷으로 저장할 수 있습니다.", x + 22, y + h - 20);
  textAlign(LEFT, TOP);
}

/* =========================================================
   텍스트/도형 유틸
   ========================================================= */
function wrapText(str, maxW) {
  const words = str.split(" ");
  const out = [];
  let cur = "";

  for (const word of words) {
    const test = cur ? cur + " " + word : word;
    if (textWidth(test) > maxW && cur) {
      out.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }

  if (cur) out.push(cur);
  return out;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function drawTerrainIcon(key, cx, cy, s, alpha = 255) {
  const t = TERRAIN[key];
  const ink = col(t.ink, alpha);

  push();
  translate(cx, cy);
  strokeCap(ROUND);
  strokeJoin(ROUND);

  if (key === "D") {
    noStroke();
    fill(ink);
    rect(-s * 0.42, -s * 0.06, s * 0.28, s * 0.46, 2);
    rect(-s * 0.10, -s * 0.26, s * 0.36, s * 0.66, 2);
    rect(s * 0.28, s * 0.10, s * 0.14, s * 0.30, 2);

    fill(col("#FFFDF8", alpha * 0.82));
    rect(-s * 0.35, s * 0.04, s * 0.07, s * 0.07, 1);
    rect(-s * 0.03, -s * 0.16, s * 0.08, s * 0.08, 1);
    rect(s * 0.10, -s * 0.16, s * 0.08, s * 0.08, 1);
    rect(-s * 0.03, s * 0.02, s * 0.08, s * 0.08, 1);
    rect(s * 0.10, s * 0.02, s * 0.08, s * 0.08, 1);
  } else if (key === "V") {
    noFill();
    stroke(ink);
    strokeWeight(2);
    drawingContext.setLineDash([4, 4]);
    rect(-s * 0.38, -s * 0.18, s * 0.76, s * 0.46, 3);
    drawingContext.setLineDash([]);

    noStroke();
    fill(ink);
    rect(-s * 0.04, -s * 0.34, s * 0.06, s * 0.22, 1);
    rect(-s * 0.18, -s * 0.40, s * 0.32, s * 0.12, 2);
  } else if (key === "A") {
    noFill();
    stroke(ink);
    strokeWeight(2);
    for (let i = -1; i <= 1; i++) {
      const yy = i * s * 0.17 + s * 0.04;
      line(-s * 0.40, yy, s * 0.40, yy);
    }

    noStroke();
    fill(col(t.ink, alpha * 0.8));
    for (let i = 0; i < 5; i++) {
      const px = -s * 0.32 + i * s * 0.16;
      triangle(px, s * 0.17, px - 3, s * 0.27, px + 3, s * 0.27);
    }
  } else if (key === "F") {
    noStroke();
    fill(ink);
    rect(-s * 0.30, s * 0.10, s * 0.07, s * 0.30, 1);
    rect(s * 0.12, s * 0.12, s * 0.07, s * 0.28, 1);

    fill(col(t.ink, alpha * 0.88));
    ellipse(-s * 0.25, -s * 0.08, s * 0.42, s * 0.40);
    ellipse(s * 0.12, 0, s * 0.38, s * 0.36);
    ellipse(-s * 0.02, -s * 0.20, s * 0.30, s * 0.28);
  } else if (key === "W") {
    noFill();
    stroke(ink);
    strokeWeight(2.4);
    for (let i = -1; i <= 1; i++) {
      const yy = i * s * 0.20 + s * 0.02;
      bezier(
        -s * 0.40, yy,
        -s * 0.20, yy - s * 0.12,
        s * 0.20, yy + s * 0.12,
        s * 0.40, yy
      );
    }

    noStroke();
    fill(ink);
    rect(s * 0.20, -s * 0.32, s * 0.035, s * 0.52, 1);
    ellipse(s * 0.218, -s * 0.34, s * 0.10, s * 0.13);
  }

  pop();
}

function drawOwnerPiece(playerId, cx, cy, s, alpha = 255) {
  const p = PLAYERS[playerId];
  push();
  translate(cx, cy);

  if (playerId === 1) {
    noStroke();
    fill(col(p.dark, alpha));
    rect(-s * 0.38, -s * 0.10, s * 0.18, s * 0.54, 1);
    rect(-s * 0.12, -s * 0.34, s * 0.20, s * 0.78, 1);
    rect(s * 0.16, -s * 0.20, s * 0.16, s * 0.64, 1);

    fill(col("#FFFDF8", alpha * 0.72));
    rect(-s * 0.05, -s * 0.22, s * 0.06, s * 0.07, 1);
    rect(s * 0.05, -s * 0.22, s * 0.06, s * 0.07, 1);
    rect(-s * 0.05, -s * 0.08, s * 0.06, s * 0.07, 1);
    rect(s * 0.05, -s * 0.08, s * 0.06, s * 0.07, 1);
  } else {
    noStroke();
    fill(col(p.dark, alpha));
    rect(-s * 0.035, s * 0.04, s * 0.07, s * 0.32, 1);

    fill(col(p.color, alpha));
    ellipse(-s * 0.13, -s * 0.10, s * 0.34, s * 0.34);
    ellipse(s * 0.12, -s * 0.04, s * 0.30, s * 0.30);
    ellipse(-s * 0.01, -s * 0.24, s * 0.28, s * 0.28);
  }

  pop();
}

/* =========================================================
   p5가 없을 때를 대비한 안전장치
   ========================================================= */
window.addEventListener("error", (e) => {
  console.error("page error", e.message);
});
