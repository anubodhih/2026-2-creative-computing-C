/* =====================================================================
   땅 차지하기 — 2인 대전 (바닐라 JS)
   ---------------------------------------------------------------------
   · 32x22 지도 위에서 두 사람이 3분간 영토를 다툰다.
   · 같은 칸 동시 점령 → 충돌, 둘 다 잠시 정지.
   · 상대가 서 있는 칸을 밟으면 → 상대를 시작점으로 밀쳐냄.
   · 종료 후 우승자 발표 → 별도의 웅장한 선물 추첨 연출.
   ===================================================================== */

/* ------------------------------ 상수 ------------------------------ */
const COLS = 32;
const ROWS = 22;
const METERS_PER_CELL = 8;
const AREA_PER_CELL = METERS_PER_CELL * METERS_PER_CELL; // 64㎡
const DAY_MS = 180 * 1000;            // 3분
const STEP_MS = 85;                   // 이동 간격
const CLASH_WINDOW = 220;             // 동시 점령 판정 (ms)
const CLASH_FREEZE = 1500;            // 충돌 정지 (ms)
const PUSH_FREEZE = 900;              // 밀치기 당한 쪽 정지 (ms)
const PUSH_COOLDOWN = 2200;           // 밀치기 쿨다운 (ms)
const TERRITORY_ALPHA = 0.58;

const BASE = [
  { x: 5, y: 11 },
  { x: 26, y: 11 },
];

const PALETTE = [
  "#e6533c", "#2f7dd1", "#1f9d6b", "#a259d6",
  "#e8a020", "#e05a9e", "#0f9aa8", "#6b5cff",
];

const GIFTS = [
  { short: "웨이팅 1등권", name: "한정선 웨이팅 1등권", color: "#e6533c" },
  { short: "돈", name: "돈", money: true, color: "#e8a020" },
  { short: "전자기기", name: "전자기기", color: "#2f7dd1" },
  { short: "꽝", name: "꽝! 다음 기회에…", blank: true, color: "#8a8172" },
  { short: "한우 세트", name: "한우 종합 세트", color: "#1f9d6b" },
  { short: "배달앱 1년", name: "배달 어플 1년 무료 이용권", color: "#a259d6" },
  { short: "꽝", name: "꽝! 다음 기회에…", blank: true, color: "#a89e8c" },
];

/* ------------------------------ 상태 ------------------------------ */
let phase = "setup"; // setup | playing | reveal | raffle
let timeLeftMs = DAY_MS;
let lastStepAt = 0;
let lastHudAt = 0;

const players = [
  { id: 0, name: "플레이어 1", color: PALETTE[0], x: BASE[0].x, y: BASE[0].y, base: BASE[0], count: 0, frozenUntil: 0, frozenTotal: 1, pushReadyAt: 0 },
  { id: 1, name: "플레이어 2", color: PALETTE[1], x: BASE[1].x, y: BASE[1].y, base: BASE[1], count: 0, frozenUntil: 0, frozenTotal: 1, pushReadyAt: 0 },
];

let owners = new Int8Array(COLS * ROWS).fill(-1);
let lastClaimAt = new Float64Array(COLS * ROWS);
let lastClaimBy = new Int8Array(COLS * ROWS).fill(-1);

const keys = new Set();
const ripples = [];
let shakeUntil = 0;
let shakeMag = 0;

let lastWinner = players[0];
let finalSorted = [];

/* ------------------------------ DOM ------------------------------ */
const mapCanvas = document.getElementById("map");
const ctx = mapCanvas.getContext("2d");
const fx = document.getElementById("fx");
const fxctx = fx.getContext("2d");

const clockEl = document.getElementById("clock");
const clockWrap = clockEl.parentElement;
const eventBanner = document.getElementById("eventBanner");
const setupEl = document.getElementById("setup");
const revealEl = document.getElementById("reveal");
const raffleEl = document.getElementById("raffle");
const wheelCanvas = document.getElementById("wheel");
const wheelCtx = wheelCanvas.getContext("2d");
const giftRevealEl = document.getElementById("giftReveal");
const closeRaffleBtn = document.getElementById("closeRaffle");

/* ------------------------------ 뷰 ------------------------------ */
let view = { w: 0, h: 0, cell: 20, ox: 0, oy: 0, dpr: 1 };
let fxW = 0, fxH = 0;
const terrain = document.createElement("canvas");
let terrainDirty = true;

/* ------------------------------ 유틸 ------------------------------ */
const idx = (x, y) => y * COLS + x;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const fmt = (n) => n.toLocaleString("ko-KR");

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgba(hex, a) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
function lighten(hex, amt) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const f = (c) => Math.round(c + (255 - c) * amt);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

/* ------------------------------ 리사이즈 ------------------------------ */
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  mapCanvas.width = Math.round(w * dpr);
  mapCanvas.height = Math.round(h * dpr);
  mapCanvas.style.width = w + "px";
  mapCanvas.style.height = h + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  fx.width = Math.round(w * dpr);
  fx.height = Math.round(h * dpr);
  fx.style.width = w + "px";
  fx.style.height = h + "px";
  fxctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fxW = w; fxH = h;

  const cell = Math.min(w / COLS, h / ROWS);
  view = {
    w, h, cell, dpr,
    ox: (w - cell * COLS) / 2,
    oy: (h - cell * ROWS) / 2,
  };
  terrainDirty = true;
}

/* =====================================================================
   지도(지형) 렌더링 — 한 번 그려 캐시
   ===================================================================== */
function roundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function buildTerrain() {
  const { w, h, cell, ox, oy, dpr } = view;
  terrain.width = Math.round(w * dpr);
  terrain.height = Math.round(h * dpr);
  const g = terrain.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  // 바탕
  g.fillStyle = "#ece7d8";
  g.fillRect(0, 0, w, h);

  const rng = mulberry32(20261208);
  const XS = [[0, 8], [9, 24], [25, 32]];
  const YS = [[0, 7], [8, 15], [16, 22]];
  const park = { x0: 9, x1: 24, y0: 16, y1: 22 };

  // 공원 + 건물 블록
  for (const xr of XS) {
    for (const yr of YS) {
      const region = { x0: xr[0], x1: xr[1], y0: yr[0], y1: yr[1] };
      if (region.x0 === park.x0 && region.y0 === park.y0) {
        drawPark(g, region, cell, ox, oy, rng);
      } else {
        drawBuildings(g, region, cell, ox, oy, rng);
      }
    }
  }

  drawRoads(g, cell, ox, oy);

  // 아주 옅은 칸 격자
  g.strokeStyle = "rgba(110,100,80,0.07)";
  g.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    g.beginPath();
    g.moveTo(ox + x * cell + 0.5, oy);
    g.lineTo(ox + x * cell + 0.5, oy + ROWS * cell);
    g.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    g.beginPath();
    g.moveTo(ox, oy + y * cell + 0.5);
    g.lineTo(ox + COLS * cell, oy + y * cell + 0.5);
    g.stroke();
  }

  // 테두리
  g.strokeStyle = "rgba(80,70,50,0.28)";
  g.lineWidth = 2;
  g.strokeRect(ox, oy, COLS * cell, ROWS * cell);
}

function drawPark(g, region, cell, ox, oy, rng) {
  const px = ox + region.x0 * cell;
  const py = oy + region.y0 * cell;
  const pw = (region.x1 - region.x0) * cell;
  const ph = (region.y1 - region.y0) * cell;

  g.fillStyle = "#cfe3ba";
  roundRect(g, px, py, pw, ph, 10);
  g.fill();

  // 산책로
  g.strokeStyle = "#e7dcc2";
  g.lineWidth = Math.max(6, cell * 0.55);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(px + pw * 0.12, py + ph * 0.82);
  g.quadraticCurveTo(px + pw * 0.45, py + ph * 0.35, px + pw * 0.9, py + ph * 0.6);
  g.stroke();

  // 연못
  const pondX = px + pw * 0.68;
  const pondY = py + ph * 0.34;
  g.fillStyle = "#a7d0dd";
  g.beginPath();
  g.ellipse(pondX, pondY, pw * 0.16, ph * 0.2, -0.2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(110,150,165,0.55)";
  g.lineWidth = 2;
  g.stroke();

  // 나무
  const trees = 9;
  for (let i = 0; i < trees; i++) {
    const tx = px + cell * 0.6 + rng() * (pw - cell * 1.2);
    const ty = py + cell * 0.6 + rng() * (ph - cell * 1.2);
    if (Math.hypot(tx - pondX, ty - pondY) < pw * 0.17) continue;
    drawTree(g, tx, ty, cell * (0.34 + rng() * 0.16));
  }
}

function drawTree(g, x, y, r) {
  g.fillStyle = "rgba(80,70,55,0.16)";
  g.beginPath();
  g.ellipse(x + 2, y + r * 0.7, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#a98a5f";
  g.fillRect(x - Math.max(1.5, r * 0.12), y, Math.max(3, r * 0.24), r * 0.7);
  g.fillStyle = "#8fbf77";
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#79a962";
  g.beginPath();
  g.arc(x + r * 0.28, y + r * 0.22, r * 0.7, 0, Math.PI * 2);
  g.fill();
}

function drawBuildings(g, region, cell, ox, oy, rng) {
  const px = ox + region.x0 * cell;
  const py = oy + region.y0 * cell;
  const pw = (region.x1 - region.x0) * cell;
  const ph = (region.y1 - region.y0) * cell;

  g.fillStyle = "#e6e0d0";
  roundRect(g, px + 1, py + 1, pw - 2, ph - 2, 7);
  g.fill();

  const inset = cell * 0.62;
  const bx = px + inset, by = py + inset;
  const bw = pw - inset * 2, bh = ph - inset * 2;
  if (bw < cell * 0.8 || bh < cell * 0.8) return;

  const n = 1 + Math.floor(rng() * 3);
  const palette = ["#e8dfcf", "#ded3c0", "#efe8da", "#d9cdb8", "#e4d8c4"];
  for (let k = 0; k < n; k++) {
    const w = bw * (0.38 + rng() * 0.36);
    const h = bh * (0.38 + rng() * 0.4);
    const x = bx + rng() * Math.max(0, bw - w);
    const y = by + rng() * Math.max(0, bh - h);
    drawBuilding(g, x, y, w, h, palette[Math.floor(rng() * palette.length)], cell);
  }
}

function drawBuilding(g, x, y, w, h, color, cell) {
  g.fillStyle = "rgba(80,70,55,0.15)";
  roundRect(g, x + 3, y + 4, w, h, 5);
  g.fill();

  g.fillStyle = color;
  roundRect(g, x, y, w, h, 5);
  g.fill();

  g.strokeStyle = "rgba(255,255,255,0.4)";
  g.lineWidth = 1.4;
  roundRect(g, x + 0.7, y + 0.7, w - 1.4, h - 1.4, 5);
  g.stroke();

  if (w > cell * 1.1 && h > cell * 1.1) {
    g.fillStyle = "rgba(120,110,90,0.26)";
    const cols = Math.max(2, Math.floor(w / (cell * 0.62)));
    const rows = Math.max(2, Math.floor(h / (cell * 0.62)));
    const gapX = w / (cols + 1);
    const gapY = h / (rows + 1);
    const s = Math.max(2, cell * 0.12);
    for (let cx = 1; cx <= cols; cx++) {
      for (let cy = 1; cy <= rows; cy++) {
        g.fillRect(x + cx * gapX - s / 2, y + cy * gapY - s / 2, s, s);
      }
    }
  }
}

function drawRoads(g, cell, ox, oy) {
  const roadCols = [8, 24];
  const roadRows = [7, 15];

  g.fillStyle = "#c6bfae";
  for (const c of roadCols) g.fillRect(ox + c * cell, oy, cell, ROWS * cell);
  for (const r of roadRows) g.fillRect(ox, oy + r * cell, COLS * cell, cell);

  g.strokeStyle = "#ada594";
  g.lineWidth = 1.4;
  for (const c of roadCols) {
    g.beginPath(); g.moveTo(ox + c * cell + 0.5, oy); g.lineTo(ox + c * cell + 0.5, oy + ROWS * cell); g.stroke();
    g.beginPath(); g.moveTo(ox + (c + 1) * cell - 0.5, oy); g.lineTo(ox + (c + 1) * cell - 0.5, oy + ROWS * cell); g.stroke();
  }
  for (const r of roadRows) {
    g.beginPath(); g.moveTo(ox, oy + r * cell + 0.5); g.lineTo(ox + COLS * cell, oy + r * cell + 0.5); g.stroke();
    g.beginPath(); g.moveTo(ox, oy + (r + 1) * cell - 0.5); g.lineTo(ox + COLS * cell, oy + (r + 1) * cell - 0.5); g.stroke();
  }

  // 차선 점선
  g.strokeStyle = "#f2ecdb";
  g.lineWidth = 2;
  g.setLineDash([cell * 0.7, cell * 0.7]);
  for (const c of roadCols) {
    g.beginPath();
    g.moveTo(ox + c * cell + cell / 2, oy);
    g.lineTo(ox + c * cell + cell / 2, oy + ROWS * cell);
    g.stroke();
  }
  for (const r of roadRows) {
    g.beginPath();
    g.moveTo(ox, oy + r * cell + cell / 2);
    g.lineTo(ox + COLS * cell, oy + r * cell + cell / 2);
    g.stroke();
  }
  g.setLineDash([]);
}

/* =====================================================================
   게임 로직
   ===================================================================== */
function resetGame() {
  owners.fill(-1);
  lastClaimBy.fill(-1);
  timeLeftMs = DAY_MS;
  lastStepAt = performance.now();
  ripples.length = 0;
  shakeUntil = 0;
  players.forEach((p, i) => {
    p.x = BASE[i].x; p.y = BASE[i].y;
    p.count = 0;
    p.frozenUntil = 0;
    p.frozenTotal = 1;
    p.pushReadyAt = 0;
  });
  // 시작점 선점
  players.forEach((p) => forceClaim(p.base.x, p.base.y, p.id));
  updateHUD(performance.now());
}

function startGame() {
  readSetupInputs();
  keys.clear();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  setupEl.classList.add("hidden");
  revealEl.classList.add("hidden");
  raffleEl.classList.add("hidden");
  resetGame();
  phase = "playing";
  updateHUD(performance.now());
}

function goSetup() {
  phase = "setup";
  keys.clear();
  setupEl.classList.remove("hidden");
  revealEl.classList.add("hidden");
  raffleEl.classList.add("hidden");
  resetGame();
}

function canMove(p, t) {
  return phase === "playing" && t >= p.frozenUntil;
}

function readDir(pid) {
  if (pid === 0) {
    if (keys.has("KeyW")) return { x: 0, y: -1 };
    if (keys.has("KeyS")) return { x: 0, y: 1 };
    if (keys.has("KeyA")) return { x: -1, y: 0 };
    if (keys.has("KeyD")) return { x: 1, y: 0 };
  } else {
    if (keys.has("ArrowUp")) return { x: 0, y: -1 };
    if (keys.has("ArrowDown")) return { x: 0, y: 1 };
    if (keys.has("ArrowLeft")) return { x: -1, y: 0 };
    if (keys.has("ArrowRight")) return { x: 1, y: 0 };
  }
  return null;
}

function stepPlayers(t) {
  const p0 = players[0], p1 = players[1];
  const d0 = canMove(p0, t) ? readDir(0) : null;
  const d1 = canMove(p1, t) ? readDir(1) : null;

  const t0 = d0 ? stepTarget(p0, d0) : null;
  const t1 = d1 ? stepTarget(p1, d1) : null;

  // 같은 칸으로 동시에 → 충돌
  if (t0 && t1 && t0.x === t1.x && t0.y === t1.y) {
    triggerClash(t0.x, t0.y, t, "동시 점령! 굳은 땅");
    return;
  }

  movePlayer(0, t0, t);
  movePlayer(1, t1, t);
}

function stepTarget(p, d) {
  const nx = clamp(p.x + d.x, 0, COLS - 1);
  const ny = clamp(p.y + d.y, 0, ROWS - 1);
  if (owners[idx(nx, ny)] === -2) return null; // 굳은 돌은 통과 불가
  return { x: nx, y: ny };
}

function movePlayer(pid, target, t) {
  if (!target) return;
  const p = players[pid];
  const opp = players[1 - pid];
  if (t < p.frozenUntil) return;

  // 상대가 서 있는 칸으로 → 밀치기
  if (target.x === opp.x && target.y === opp.y) {
    if (t >= p.pushReadyAt) {
      const ox = opp.x, oy = opp.y;
      forceClaim(target.x, target.y, pid);
      p.x = target.x; p.y = target.y;

      opp.x = opp.base.x; opp.y = opp.base.y;
      opp.frozenUntil = t + PUSH_FREEZE;
      opp.frozenTotal = PUSH_FREEZE;
      forceClaim(opp.base.x, opp.base.y, opp.id);

      p.pushReadyAt = t + PUSH_COOLDOWN;
      addRipple(ox, oy, p.color);
      addRipple(opp.base.x, opp.base.y, opp.color);
      shake(260, 9);
      showEvent(`밀치기! ${opp.name} → 시작점`, p.color);
      return;
    }
    return; // 쿨다운 중이면 이동 불가
  }

  p.x = target.x;
  p.y = target.y;
  claim(p.x, p.y, pid, t);
}

function forceClaim(x, y, pid) {
  if (!inBounds(x, y)) return;
  const i = idx(x, y);
  if (owners[i] === -2) return; // 굳은 돌
  const prev = owners[i];
  if (prev === pid) return;
  if (prev >= 0) players[prev].count--;
  owners[i] = pid;
  players[pid].count++;
  lastClaimAt[i] = performance.now();
  lastClaimBy[i] = pid;
}

function claim(x, y, pid, t) {
  if (!inBounds(x, y)) return false;
  const i = idx(x, y);

  if (owners[i] === -2) return false; // 굳은 돌은 영구히 차지 불가

  // 상대가 방금(같은 순간) 점령한 칸 → 충돌
  if (lastClaimBy[i] !== -1 && lastClaimBy[i] !== pid && t - lastClaimAt[i] <= CLASH_WINDOW) {
    triggerClash(x, y, t, "동시 점령! 굳은 땅");
    return false;
  }

  const prev = owners[i];
  if (prev === pid) {
    lastClaimAt[i] = t;
    lastClaimBy[i] = pid;
    return true;
  }
  if (prev >= 0) players[prev].count--;
  owners[i] = pid;
  players[pid].count++;
  lastClaimAt[i] = t;
  lastClaimBy[i] = pid;
  return true;
}

function makeStone(x, y) {
  if (!inBounds(x, y)) return;
  const i = idx(x, y);
  const prev = owners[i];
  if (prev === -2) return;
  if (prev >= 0) players[prev].count--;
  owners[i] = -2; // 붉은 굳은 돌: 영구히 아무도 차지 불가
  lastClaimBy[i] = -1;
}

function triggerClash(x, y, t, msg) {
  makeStone(x, y);
  players.forEach((p) => {
    p.frozenUntil = t + CLASH_FREEZE;
    p.frozenTotal = CLASH_FREEZE;
  });
  addRipple(x, y, "#ff6b4a");
  shake(320, 13);
  showEvent(msg || "충돌! 굳은 땅", "#ff6b4a");
  const c0 = document.getElementById("card0");
  const c1 = document.getElementById("card1");
  [c0, c1].forEach((c) => {
    c.classList.remove("frozen");
    void c.offsetWidth;
    c.classList.add("frozen");
  });
}

/* ------------------------------ 효과 ------------------------------ */
function addRipple(x, y, color) {
  ripples.push({ x, y, t0: performance.now(), color });
}
function shake(dur, mag) {
  shakeUntil = Math.max(shakeUntil, performance.now() + dur);
  shakeMag = Math.max(shakeMag, mag);
}
let eventTimer = null;
function showEvent(text, color) {
  eventBanner.textContent = text;
  eventBanner.style.color = color || "#fff";
  eventBanner.classList.add("show");
  clearTimeout(eventTimer);
  eventTimer = setTimeout(() => eventBanner.classList.remove("show"), 1200);
}

/* ------------------------------ 종료/발표 ------------------------------ */
function endGame() {
  if (phase !== "playing") return;
  phase = "reveal";
  timeLeftMs = 0;
  updateHUD(performance.now());

  finalSorted = [...players].sort((a, b) => b.count - a.count || a.id - b.id);
  const max = finalSorted[0].count;
  const tied = players.filter((p) => p.count === max);
  lastWinner = tied[Math.floor(Math.random() * tied.length)];

  document.getElementById("winnerName").textContent = lastWinner.name;
  const tieNote = tied.length > 1 ? " · 동점 추첨" : "";
  document.getElementById("winnerArea").textContent =
    `${lastWinner.count}칸 · ${fmt(lastWinner.count * AREA_PER_CELL)}㎡${tieNote}`;

  const bars = document.getElementById("finalBars");
  bars.innerHTML = "";
  finalSorted.forEach((p) => {
    const pct = max > 0 ? Math.round((p.count / max) * 100) : 0;
    const wrap = document.createElement("div");
    wrap.className = "fbar";
    wrap.innerHTML =
      `<div class="flabel"><b>${p.name}</b><span>${p.count}칸 · ${fmt(p.count * AREA_PER_CELL)}㎡</span></div>` +
      `<div class="ftrack"><div class="ffill" style="background:${p.color}"></div></div>`;
    bars.appendChild(wrap);
    const fill = wrap.querySelector(".ffill");
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = pct + "%"; }));
  });

  revealEl.classList.remove("hidden");
  confettiBurst(140, window.innerWidth / 2, window.innerHeight * 0.28, 1.2);

  if (navigator.vibrate) navigator.vibrate([40, 60, 120]);
}

function goRaffle() {
  phase = "raffle";
  revealEl.classList.add("hidden");
  raffleEl.classList.remove("hidden");
  document.getElementById("raffleKicker").textContent = `${lastWinner.name}님의`;
  startSpin();
}

/* =====================================================================
   추첨 휠
   ===================================================================== */
const wheel = {
  spinning: false, rot: 0, from: 0, to: 0, start: 0, dur: 4400,
  giftIndex: 0, giftText: "", done: false,
};

function pickGiftIndex() {
  // 휠 칸 수와 동일한 균등 확률 (꽝 포함)
  return Math.floor(Math.random() * GIFTS.length);
}

function startSpin() {
  wheel.giftIndex = pickGiftIndex();
  const g = GIFTS[wheel.giftIndex];
  if (g.money) {
    const amount = (Math.floor(Math.random() * 100) + 1) * 10000;
    wheel.giftText = `돈 ${fmt(amount)}원`;
  } else {
    wheel.giftText = g.name;
  }
  wheel.isBlank = !!g.blank;

  const seg = (Math.PI * 2) / GIFTS.length;
  const jitter = (Math.random() - 0.5) * seg * 0.5;
  const target = Math.PI * 2 * 5 - (wheel.giftIndex * seg + seg / 2) + jitter;

  wheel.from = 0;
  wheel.to = target;
  wheel.rot = 0;
  wheel.start = performance.now();
  wheel.spinning = true;
  wheel.done = false;

  giftRevealEl.classList.remove("show");
  giftRevealEl.textContent = "";
  closeRaffleBtn.classList.add("hidden");
}

function drawWheel(rot) {
  const size = wheelCanvas.width;
  const g = wheelCtx;
  g.clearRect(0, 0, size, size);

  const cx = size / 2, cy = size / 2;
  const R = size / 2 - 16;
  const seg = (Math.PI * 2) / GIFTS.length;
  const base = -Math.PI / 2;

  // 바깥 링
  g.beginPath();
  g.arc(cx, cy, R + 8, 0, Math.PI * 2);
  g.fillStyle = "#2b241a";
  g.fill();

  g.save();
  g.translate(cx, cy);
  g.rotate(rot);
  for (let i = 0; i < GIFTS.length; i++) {
    const a0 = base + i * seg;
    const a1 = a0 + seg;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, R, a0, a1);
    g.closePath();
    g.fillStyle = GIFTS[i].color;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "rgba(255,253,247,0.9)";
    g.stroke();

    g.save();
    g.rotate(a0 + seg / 2);
    g.textAlign = "right";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.font = `800 ${Math.round(size * 0.042)}px -apple-system, "Apple SD Gothic Neo", sans-serif`;
    g.shadowColor = "rgba(0,0,0,0.35)";
    g.shadowBlur = 4;
    g.fillText(GIFTS[i].short, R - 24, 0);
    g.restore();
  }
  g.restore();

  // 허브
  g.beginPath();
  g.arc(cx, cy, 30, 0, Math.PI * 2);
  g.fillStyle = "#fffdf7";
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = "#e0d6bd";
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, 12, 0, Math.PI * 2);
  g.fillStyle = "#f0c14b";
  g.fill();
}

function onSpinDone() {
  wheel.done = true;
  giftRevealEl.textContent = wheel.giftText;
  giftRevealEl.classList.toggle("blank", !!wheel.isBlank);
  giftRevealEl.classList.add("show");
  closeRaffleBtn.classList.remove("hidden");
  if (wheel.isBlank) confettiBurst(40, window.innerWidth / 2, window.innerHeight * 0.32, 0.8);
  else confettiBurst(180, window.innerWidth / 2, window.innerHeight * 0.32, 1.4);
  if (navigator.vibrate) navigator.vibrate([30, 40, 60, 40, 160]);
}

/* =====================================================================
   색종이 효과
   ===================================================================== */
const confetti = [];
function confettiBurst(n, cx, cy, power = 1) {
  const colors = ["#f0c14b", "#fff6d8", "#e6533c", "#2f7dd1", "#1f9d6b", "#a259d6", "#ff9f6b"];
  for (let i = 0; i < n; i++) {
    confetti.push({
      x: cx + (Math.random() - 0.5) * 80,
      y: cy + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 16 * power,
      vy: (-Math.random() * 15 - 3) * power,
      g: 0.34,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.45,
      w: 6 + Math.random() * 9,
      h: 5 + Math.random() * 7,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1,
      decay: 0.0035 + Math.random() * 0.004,
    });
  }
}

function updateConfetti(dt) {
  fxctx.clearRect(0, 0, fxW, fxH);
  if (!confetti.length) return;
  const k = Math.min(dt, 50) / 16.67;
  for (let i = confetti.length - 1; i >= 0; i--) {
    const p = confetti[i];
    p.vy += p.g * k;
    p.x += p.vx * k;
    p.y += p.vy * k;
    p.rot += p.vr * k;
    p.life -= p.decay * k;
    if (p.life <= 0 || p.y > fxH + 60) { confetti.splice(i, 1); continue; }
    fxctx.save();
    fxctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    fxctx.translate(p.x, p.y);
    fxctx.rotate(p.rot);
    fxctx.fillStyle = p.color;
    fxctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    fxctx.restore();
  }
}

/* =====================================================================
   HUD
   ===================================================================== */
function updateHUD(t) {
  const total = Math.max(0, Math.ceil(timeLeftMs / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  const text = `${mm}:${ss}`;
  if (clockEl.textContent !== text) clockEl.textContent = text;
  clockWrap.classList.toggle("urgent", phase === "playing" && total <= 10);

  const c0 = players[0].count, c1 = players[1].count;
  const sum = c0 + c1 || 1;

  for (let i = 0; i < 2; i++) {
    const p = players[i];
    document.getElementById("dot" + i).style.background = p.color;
    document.getElementById("pname" + i).textContent = p.name;
    document.getElementById("pc" + i).textContent = p.count;
    document.getElementById("pa" + i).textContent = fmt(p.count * AREA_PER_CELL) + "㎡";
    const bar = document.getElementById("bar" + i);
    bar.style.background = p.color;
    bar.style.width = Math.round((p.count / sum) * 100) + "%";
    const card = document.getElementById("card" + i);
    card.classList.toggle("lead", p.count > players[1 - i].count);
  }

  const legendP1 = document.querySelector(".legend .lg.p1");
  const legendP2 = document.querySelector(".legend .lg.p2");
  if (legendP1) legendP1.style.color = players[0].color;
  if (legendP2) legendP2.style.color = players[1].color;
}

/* =====================================================================
   메인 루프
   ===================================================================== */
let prevT = 0;
function loop(t) {
  const dt = t - prevT;
  prevT = t;

  if (phase === "playing") {
    timeLeftMs -= Math.min(dt, 100);
    if (timeLeftMs <= 0) {
      timeLeftMs = 0;
      updateHUD(t);
      endGame();
    } else {
      if (t - lastStepAt >= STEP_MS) {
        lastStepAt = t;
        stepPlayers(t);
      }
      if (t - lastHudAt > 120) {
        lastHudAt = t;
        updateHUD(t);
      }
    }
  }

  // 추첨 휠 진행
  if (phase === "raffle") {
    if (wheel.spinning) {
      const p = clamp((performance.now() - wheel.start) / wheel.dur, 0, 1);
      const e = 1 - Math.pow(1 - p, 3);
      wheel.rot = wheel.from + (wheel.to - wheel.from) * e;
      if (p >= 1) {
        wheel.spinning = false;
        wheel.rot = wheel.to;
        onSpinDone();
      }
    }
    drawWheel(wheel.rot);
  }

  draw(t);
  updateConfetti(dt);
  requestAnimationFrame(loop);
}

/* =====================================================================
   그리기
   ===================================================================== */
function draw(t) {
  const { w, h, cell, ox, oy } = view;
  if (!w) return;
  if (terrainDirty) { buildTerrain(); terrainDirty = false; }

  let sx = 0, sy = 0;
  if (t < shakeUntil) {
    const k = (shakeUntil - t) / 320;
    sx = (Math.random() - 0.5) * shakeMag * k;
    sy = (Math.random() - 0.5) * shakeMag * k;
  }

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.drawImage(terrain, 0, 0, w, h);
  drawTerritory();
  drawBases();
  drawRipples(t);
  for (let i = 0; i < 2; i++) drawToken(players[i], t);
  ctx.restore();
}

function drawTerritory() {
  const { cell, ox, oy } = view;
  // 채우기
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const own = owners[idx(x, y)];
      if (own === -2) { drawStoneTile(x, y); continue; }
      if (own < 0) continue;
      ctx.fillStyle = hexToRgba(players[own].color, TERRITORY_ALPHA);
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.4, cell + 0.4);
    }
  }
  // 경계선 (돌 포함)
  ctx.lineWidth = 2.2;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const own = owners[idx(x, y)];
      if (own < 0 && own !== -2) continue;
      const px = ox + x * cell, py = oy + y * cell;
      ctx.strokeStyle = own === -2 ? "rgba(110,26,18,0.95)" : hexToRgba(players[own].color, 0.95);
      if (y === 0 || owners[idx(x, y - 1)] !== own) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + cell, py); ctx.stroke(); }
      if (y === ROWS - 1 || owners[idx(x, y + 1)] !== own) { ctx.beginPath(); ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); ctx.stroke(); }
      if (x === 0 || owners[idx(x - 1, y)] !== own) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py + cell); ctx.stroke(); }
      if (x === COLS - 1 || owners[idx(x + 1, y)] !== own) { ctx.beginPath(); ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); ctx.stroke(); }
    }
  }
}

function drawStoneTile(x, y) {
  const { cell, ox, oy } = view;
  const px = ox + x * cell;
  const py = oy + y * cell;

  // 붉은 돌 바탕
  ctx.fillStyle = "#b23a2e";
  ctx.fillRect(px, py, cell, cell);
  ctx.fillStyle = "#c94a3a";
  ctx.fillRect(px + cell * 0.1, py + cell * 0.1, cell * 0.8, cell * 0.8);

  // 균열
  ctx.strokeStyle = "rgba(90,18,12,0.9)";
  ctx.lineWidth = Math.max(1, cell * 0.06);
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.22, py + cell * 0.16);
  ctx.lineTo(px + cell * 0.46, py + cell * 0.54);
  ctx.lineTo(px + cell * 0.32, py + cell * 0.86);
  ctx.moveTo(px + cell * 0.62, py + cell * 0.18);
  ctx.lineTo(px + cell * 0.8, py + cell * 0.5);
  ctx.lineTo(px + cell * 0.58, py + cell * 0.82);
  ctx.stroke();

  // 하이라이트
  ctx.strokeStyle = "rgba(255,170,150,0.45)";
  ctx.lineWidth = Math.max(1, cell * 0.04);
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.16, py + cell * 0.3);
  ctx.lineTo(px + cell * 0.3, py + cell * 0.14);
  ctx.stroke();
}

function drawBases() {
  const { cell, ox, oy } = view;
  for (const p of players) {
    const cx = ox + p.base.x * cell + cell / 2;
    const cy = oy + p.base.y * cell + cell / 2;
    const r = Math.max(6, cell * 0.42);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "#5a5040";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.9, cy + r * 0.7);
    ctx.lineTo(cx - r * 0.9, cy - r * 1.1);
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.9, cy - r * 1.1);
    ctx.lineTo(cx - r * 0.9, cy - r * 0.2);
    ctx.lineTo(cx + r * 0.7, cy - r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawRipples(t) {
  const { cell, ox, oy } = view;
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    const age = t - rp.t0;
    if (age > 800) { ripples.splice(i, 1); continue; }
    const cx = ox + rp.x * cell + cell / 2;
    const cy = oy + rp.y * cell + cell / 2;
    const rr = cell * 0.3 + (age / 800) * cell * 2.4;
    ctx.globalAlpha = 1 - age / 800;
    ctx.strokeStyle = rp.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawToken(p, t) {
  const { cell, ox, oy } = view;
  const cx = ox + p.x * cell + cell / 2;
  const cy = oy + p.y * cell + cell / 2;
  const r = Math.max(9, Math.min(cell * 0.52, 23));
  const frozen = t < p.frozenUntil;

  // 그림자
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.95, r * 1.3, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  // 은은한 펄스 링
  const pulse = 1 + 0.12 * Math.sin(t * 0.006 + p.id * Math.PI);
  ctx.strokeStyle = hexToRgba(p.color, frozen ? 0.15 : 0.4);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.5 * pulse, 0, Math.PI * 2);
  ctx.stroke();

  // 본체
  const grd = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.2, cx, cy, r);
  grd.addColorStop(0, lighten(p.color, 0.45));
  grd.addColorStop(1, p.color);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grd;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = frozen ? "#b9b1a0" : "#fffdf7";
  ctx.stroke();

  // 번호
  ctx.fillStyle = "#fff";
  ctx.font = `900 ${Math.round(r * 1.0)}px -apple-system, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(p.id + 1), cx, cy + 1);

  // 정지 카운트다운
  if (frozen) {
    const frac = clamp((p.frozenUntil - t) / p.frozenTotal, 0, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.strokeStyle = "#ff5a4a";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.fillStyle = "#ff5a4a";
    ctx.font = `900 ${Math.round(r * 0.9)}px -apple-system, system-ui, sans-serif`;
    ctx.fillText("✕", cx, cy + 1);
  }
}

/* =====================================================================
   색 선택 / 설정
   ===================================================================== */
function buildSwatches() {
  for (let pid = 0; pid < 2; pid++) {
    const el = document.getElementById(pid === 0 ? "sw0" : "sw1");
    el.innerHTML = "";
    PALETTE.forEach((color) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.style.background = color;
      b.dataset.color = color;
      b.addEventListener("click", () => chooseColor(pid, color));
      el.appendChild(b);
    });
  }
  refreshSwatches();
}

function chooseColor(pid, color) {
  if (players[1 - pid].color === color) {
    showEvent("이미 상대가 고른 색이에요", "#ff6b4a");
    return;
  }
  players[pid].color = color;
  refreshSwatches();
  updateHUD(performance.now());
}

function refreshSwatches() {
  for (let pid = 0; pid < 2; pid++) {
    const el = document.getElementById(pid === 0 ? "sw0" : "sw1");
    const other = players[1 - pid].color;
    [...el.children].forEach((b) => {
      const c = b.dataset.color;
      b.classList.toggle("selected", c === players[pid].color);
      b.classList.toggle("taken", c === other);
    });
  }
}

function readSetupInputs() {
  const n0 = document.getElementById("name0").value.trim();
  const n1 = document.getElementById("name1").value.trim();
  players[0].name = n0 || "플레이어 1";
  players[1].name = n1 || "플레이어 2";
  document.getElementById("pname0").textContent = players[0].name;
  document.getElementById("pname1").textContent = players[1].name;
}

/* =====================================================================
   이벤트
   ===================================================================== */
const MOVE_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
]);

function bindEvents() {
  window.addEventListener("resize", resize);

  document.getElementById("startBtn").addEventListener("click", startGame);
  document.getElementById("menuBtn").addEventListener("click", goSetup);
  document.getElementById("toRaffle").addEventListener("click", goRaffle);
  closeRaffleBtn.addEventListener("click", goSetup);

  document.getElementById("name0").addEventListener("input", (e) => {
    players[0].name = e.target.value.trim() || "플레이어 1";
    document.getElementById("pname0").textContent = players[0].name;
  });
  document.getElementById("name1").addEventListener("input", (e) => {
    players[1].name = e.target.value.trim() || "플레이어 2";
    document.getElementById("pname1").textContent = players[1].name;
  });

  window.addEventListener("keydown", (e) => {
    // 입력창에 타이핑 중이면 무시
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    // 물리 키 코드 기준 (한글 입력기/키보드 배열과 무관)
    const code = e.code;
    if (MOVE_CODES.has(code)) {
      if (phase === "playing") e.preventDefault();
      keys.add(code);
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());

  // 탭 이동 시 타이머 급감 방지용 prevT 보정은 loop의 dt clamp로 처리
}

/* =====================================================================
   시작
   ===================================================================== */
function init() {
  buildSwatches();
  bindEvents();
  resize();
  resetGame();
  phase = "setup";
  updateHUD(performance.now());
  requestAnimationFrame(loop);
}

init();

/* 테스트/디버그용 */
window.landGame = {
  players,
  claim,
  forceClaim,
  stepPlayers,
  endGame,
  goRaffle,
  startSpin,
  drawWheel,
  draw,
  startGame,
  resetGame,
  get owners() { return owners; },
  get phase() { return phase; },
  get timeLeftMs() { return timeLeftMs; },
  get wheel() { return wheel; },
  setPhase(p) { phase = p; },
};