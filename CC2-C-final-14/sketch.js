// =============================================================
// sketch.js - 게임 상태, 화면 렌더링, 애니메이션
// =============================================================

const W = GAME_CONFIG.canvas.width;
const H = GAME_CONFIG.canvas.height;
const FONT_STACK = "Apple SD Gothic Neo";

const COL = {
  ink: "#3b3127",
  inkSoft: "#6b5a47",
  cream: "#fdf7ec",
  creamDeep: "#f3e7d3",
  gold: "#d9a441",
  green: "#5d8a45",
  greenDeep: "#3f6b3a",
  p1: "#3f7f74",
  p2: "#b5673f",
  warn: "#b34a3c"
};

const LAYOUT = {
  horizon: 300,
  groundH: 420,
  leftGarden: { x: 0, w: 650 },
  rightGarden: { x: 630, w: 650 }
};

const GESTURE_LABEL = { rock: "바위", paper: "보", scissors: "가위" };

const RPS_KEYS = {
  KeyA: { player: 0, gesture: "scissors" },
  KeyS: { player: 0, gesture: "rock" },
  KeyD: { player: 0, gesture: "paper" },
  KeyJ: { player: 1, gesture: "scissors" },
  KeyK: { player: 1, gesture: "rock" },
  KeyL: { player: 1, gesture: "paper" }
};

const SHARE_KEYS = {
  0: { keep: "KeyS", share: "KeyD" },
  1: { keep: "KeyK", share: "KeyL" }
};

let game = null;

let state = "intro"; // intro | countdown | capture | result | sharing | success | fail
let stateStart = 0;
let gameStartAt = 0;
let lastFrameMs = 0;
let introAt = -9999;

let roundInputs = [null, null];

let decisiveRounds = 0;
let currentResult = null;
let sharing = null;
let lastShareDecisive = -1;
let storyShown = [];

let toasts = [];
let shownCompleteness = 0;
let stormIntensity = 0;
let stormDir = 1;
let stormNoticeShown = false;
let capNoticeShown = false;
let mergeT = 0;

let seedParticles = [];
let sparkParticles = [];
let leafParticles = [];
let stormParticles = [];
let birds = [];
let butterflies = [];

// -------------------------------------------------------------
// 초기화
// -------------------------------------------------------------
function setup() {
  const cnv = createCanvas(W, H);
  cnv.parent("game");
  pixelDensity(1);
  textFont(FONT_STACK);
  ellipseMode(CENTER);
  rectMode(CORNER);

  const bootEl = document.getElementById("boot");
  if (bootEl) bootEl.classList.add("hidden");

  game = createGame();
  initStormParticles();

  window.addEventListener("keydown", handleKeyDown);

  state = "intro";
  stateStart = millis();
  lastFrameMs = millis();
}

function createGame() {
  return {
    p1: new Garden(0),
    p2: new Garden(1),
    shares: 0
  };
}

function initStormParticles() {
  stormParticles = [];
  for (let i = 0; i < 120; i++) {
    stormParticles.push({
      x: random(0, W),
      y: random(120, H),
      w: random(6, 34),
      h: random(1, 3),
      speed: random(50, 150),
      phase: random(TAU),
      a: random(0.25, 0.8)
    });
  }
}

function handleKeyDown(event) {
  const code = event.code;

  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (code === "Space") event.preventDefault();
  if (event.repeat) return;

  if (state === "intro") {
    if (code === "Space" || code === "Enter") {
      event.preventDefault();
      beginGame(millis());
    }
    return;
  }

  if (state === "success" || state === "fail") {
    if (code === "Space" || code === "Enter") {
      event.preventDefault();
      location.reload();
    }
    return;
  }

  if (state === "countdown" || state === "capture") {
    const key = RPS_KEYS[code];
    if (key) {
      event.preventDefault();
      if (!roundInputs[key.player]) roundInputs[key.player] = key.gesture;
    }
    return;
  }

  if (state === "sharing" && sharing && !sharing.resolved) {
    const keys = SHARE_KEYS[sharing.side];
    if (code === keys.keep) {
      event.preventDefault();
      resolveSharing("keep", millis());
    } else if (code === keys.share) {
      event.preventDefault();
      resolveSharing("share", millis());
    }
  }
}

// -------------------------------------------------------------
// 프레임
// -------------------------------------------------------------
function draw() {
  const now = millis();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
  lastFrameMs = now;

  update(now, dt);
  render(now, dt);
}

function remainingMs(now) {
  if (!gameStartAt) return GAME_CONFIG.time.totalSec * 1000;
  return Math.max(0, GAME_CONFIG.time.totalSec * 1000 - (now - gameStartAt));
}

function fmtTime(ms) {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

// -------------------------------------------------------------
// 상태 진행
// -------------------------------------------------------------
function update(now, dt) {
  if (state === "intro") {
    return;
  }

  if (state === "success" || state === "fail") {
    updateEnding(now, dt);
    return;
  }

  // 진행 중
  if (remainingMs(now) <= 0) {
    if (checkSuccess()) beginSuccess(now);
    else beginFail(now);
    return;
  }

  updateStory(now);
  updateStorm(now, dt);
  updateParticles(now, dt);
  toasts = toasts.filter((t) => now - t.start < t.dur);

  if (state === "countdown") {
    if (now - stateStart >= GAME_CONFIG.round.countdownMs) {
      state = "capture";
      stateStart = now;
    }
  } else if (state === "capture") {
    if (now - stateStart >= GAME_CONFIG.round.captureMs) resolveRound(now);
  } else if (state === "result") {
    if (now - stateStart >= GAME_CONFIG.round.resultMs) afterResult(now);
  } else if (state === "sharing") {
    updateSharing(now);
  }
}

function beginGame(now) {
  game = createGame();
  gameStartAt = now;
  decisiveRounds = 0;
  currentResult = null;
  sharing = null;
  lastShareDecisive = -1;
  roundInputs = [null, null];
  introAt = now;
  shownCompleteness = 0;
  stormIntensity = 0;
  stormNoticeShown = false;
  capNoticeShown = false;
  mergeT = 0;
  toasts = [];
  storyShown = GAME_CONFIG.story.map(() => false);
  seedParticles = [];
  sparkParticles = [];
  leafParticles = [];
  birds = [];
  butterflies = [];

  state = "countdown";
  stateStart = now;
  showToast("4분 안에 하나의 숲을 완성하세요.", now, 3600);
}

function startNextRound(now) {
  currentResult = null;
  roundInputs = [null, null];
  state = "countdown";
  stateStart = now;
}

function beats(a, b) {
  return (
    (a === "rock" && b === "scissors") ||
    (a === "scissors" && b === "paper") ||
    (a === "paper" && b === "rock")
  );
}

function resolveRound(now) {
  if (state !== "capture") return;

  const g1 = roundInputs[0];
  const g2 = roundInputs[1];

  if (!g1 || !g2) {
    const missing = [];
    if (!g1) missing.push("PLAYER 1");
    if (!g2) missing.push("PLAYER 2");
    currentResult = {
      type: "invalid",
      g1: g1 || null,
      g2: g2 || null,
      message: missing.join(", ") + " 입력이 없습니다."
    };
    state = "result";
    stateStart = now;
    return;
  }

  if (g1 === g2) {
    currentResult = { type: "draw", g1, g2 };
  } else {
    const winner = beats(g1, g2) ? 0 : 1;
    const garden = winner === 0 ? game.p1 : game.p2;
    garden.wins += 1;
    garden.seeds += GAME_CONFIG.growth.seedsPerWin;
    garden.addGrowth(GAME_CONFIG.growth.growthPerWin);
    decisiveRounds += 1;
    currentResult = { type: "win", side: winner, g1, g2 };
    sparkBurst(winner, now);
  }

  state = "result";
  stateStart = now;
}

function afterResult(now) {
  if (checkSuccess()) {
    beginSuccess(now);
    return;
  }

  if (shouldOfferSharing(now)) {
    beginSharing(now);
    return;
  }

  startNextRound(now);
}

function shouldOfferSharing(now) {
  if (!currentResult || currentResult.type !== "win") return false;
  if (decisiveRounds % GAME_CONFIG.sharing.everyDecisiveRounds !== 0) return false;
  if (lastShareDecisive === decisiveRounds) return false;

  const elapsed = (now - gameStartAt) / 1000;
  if (elapsed < GAME_CONFIG.sharing.minElapsedSec) return false;
  if (remainingMs(now) < GAME_CONFIG.sharing.durationMs + 1500) return false;

  const winner = currentResult.side === 0 ? game.p1 : game.p2;
  return winner.seeds >= GAME_CONFIG.sharing.minSeeds;
}

function beginSharing(now) {
  lastShareDecisive = decisiveRounds;
  sharing = {
    side: currentResult.side,
    resolved: false,
    choice: null,
    resolveAt: 0,
    feedback: ""
  };
  state = "sharing";
  stateStart = now;
}

function updateSharing(now) {
  if (!sharing.resolved) {
    if (now - stateStart >= GAME_CONFIG.sharing.durationMs) {
      resolveSharing("timeout", now);
    }
    return;
  }

  if (now >= sharing.resolveAt) {
    if (checkSuccess()) beginSuccess(now);
    else startNextRound(now);
  }
}

function resolveSharing(kind, now) {
  sharing.resolved = true;
  sharing.choice = kind;
  sharing.resolveAt = now + 1800;

  const winner = sharing.side === 0 ? game.p1 : game.p2;
  const loser = sharing.side === 0 ? game.p2 : game.p1;

  if (kind === "share" && winner.seeds >= GAME_CONFIG.sharing.seedsPerShare) {
    winner.seeds -= GAME_CONFIG.sharing.seedsPerShare;
    loser.addGrowth(GAME_CONFIG.sharing.growthPerSeed, true);
    game.shares += GAME_CONFIG.sharing.seedsPerShare;
    winner.vitality = Math.min(1, winner.vitality + GAME_CONFIG.sharing.vitalityRestore);
    loser.vitality = Math.min(1, loser.vitality + 0.3);
    sharing.feedback = "빛나는 씨앗이 상대의 땅으로 건너갑니다.";
    spawnSeedFlight(sharing.side);
    showToast("나눔으로 두 땅에 생기가 돌아옵니다.", now, 3200);
  } else if (kind === "share") {
    sharing.choice = "keep";
    sharing.feedback = "나눌 씨앗이 없어 보유합니다.";
  } else if (kind === "keep") {
    sharing.feedback = "씨앗을 보유합니다.";
  } else {
    sharing.feedback = "선택이 없어 씨앗을 보유합니다.";
  }
}

function checkSuccess() {
  if (!game) return false;
  const a = game.p1;
  const b = game.p2;
  const gap = Math.abs(a.growth - b.growth);
  return (
    a.growth >= GAME_CONFIG.success.minGrowthPerSide &&
    b.growth >= GAME_CONFIG.success.minGrowthPerSide &&
    game.shares >= GAME_CONFIG.sharing.requiredShares &&
    gap <= GAME_CONFIG.success.maxGap
  );
}

function beginSuccess(now) {
  state = "success";
  stateStart = now;
  mergeT = 0;
  stormIntensity = 0;
  game.p1.vitality = 1;
  game.p2.vitality = 1;

  birds = [];
  for (let i = 0; i < 6; i++) {
    birds.push({
      x: random(0, W),
      y: random(110, 250),
      speed: random(20, 48),
      phase: random(TAU),
      s: random(0.7, 1.3)
    });
  }
  butterflies = [];
  for (let i = 0; i < 9; i++) {
    butterflies.push({
      cx: random(200, 1080),
      cy: random(350, 560),
      rx: random(40, 110),
      ry: random(16, 50),
      phase: random(TAU),
      speed: random(0.3, 0.7),
      s: random(0.7, 1.2)
    });
  }
  toasts = [];
}

function beginFail(now) {
  state = "fail";
  stateStart = now;
  stormIntensity = Math.max(stormIntensity, 0.75);
  stormDir = game && game.p1.growth >= game.p2.growth ? -1 : 1;
  toasts = [];
}

function updateEnding(now, dt) {
  updateParticles(now, dt);
  if (state === "success") {
    mergeT = Math.min(1, (now - stateStart) / 3200);
    stormIntensity = Math.max(0, stormIntensity - dt * 0.5);
  } else {
    stormIntensity = Math.min(1, stormIntensity + dt * 0.1);
  }
}

// -------------------------------------------------------------
// 서사 / 모래바람 / 파티클
// -------------------------------------------------------------
function showToast(text, now, dur = 4200) {
  toasts = [{ text, start: now, dur }];
}

function updateStory(now) {
  const elapsed = (now - gameStartAt) / 1000;
  GAME_CONFIG.story.forEach((m, i) => {
    if (!storyShown[i] && elapsed >= m.atSec) {
      storyShown[i] = true;
      showToast(m.text, now, 5200);
    }
  });

  if (
    !capNoticeShown &&
    game &&
    game.shares === 0 &&
    lastShareDecisive > 0 &&
    computeCompleteness() >= 0.6
  ) {
    capNoticeShown = true;
    showToast("개인의 성장만으로는 숲이 완성되지 않습니다. 나눔이 필요합니다.", now, 5200);
  }
}

function updateStorm(now, dt) {
  if (!game) return;
  const gap = Math.abs(game.p1.growth - game.p2.growth);
  const cfg = GAME_CONFIG.sandstorm;

  let target = 0;
  if (gap >= cfg.gapThreshold) {
    target = Math.min(1, 0.35 + (gap - cfg.gapThreshold) * 0.15);
  }
  stormIntensity += (target - stormIntensity) * (1 - Math.exp(-dt * 1.2));
  stormDir = game.p1.growth >= game.p2.growth ? -1 : 1;

  if (stormIntensity > 0.08) {
    const rich = game.p1.growth >= game.p2.growth ? game.p1 : game.p2;
    const poor = rich === game.p1 ? game.p2 : game.p1;
    rich.vitality = Math.max(
      cfg.minVitality,
      rich.vitality - dt * cfg.vitalityLossPerSec * stormIntensity
    );
    poor.vitality = Math.min(1, poor.vitality + dt * 0.02);

    if (!stormNoticeShown && gap >= cfg.gapThreshold) {
      stormNoticeShown = true;
      showToast("모래바람이 불기 시작합니다. 풍요로운 땅도 온전할 수 없습니다.", now, 5200);
    }

    if (Math.random() < dt * 7) spawnLeaf(rich);
  } else {
    game.p1.vitality = Math.min(1, game.p1.vitality + dt * 0.04);
    game.p2.vitality = Math.min(1, game.p2.vitality + dt * 0.04);
  }
}

function spawnLeaf(garden) {
  if (leafParticles.length > 70) return;
  const side = garden.side;
  const g = side === 0 ? LAYOUT.leftGarden : LAYOUT.rightGarden;
  leafParticles.push({
    x: g.x + random(60, g.w - 60),
    y: random(330, 520),
    vx: random(-18, 18),
    vy: random(10, 30),
    rot: random(TAU),
    vr: random(-2, 2),
    size: random(3, 7),
    life: 0,
    max: random(3.5, 7),
    color: random(["#c9a45d", "#a67c4d", "#b58a55", "#8f6f47"])
  });
}

function sparkBurst(side, now) {
  const g = side === 0 ? LAYOUT.leftGarden : LAYOUT.rightGarden;
  for (let i = 0; i < 26; i++) {
    sparkParticles.push({
      x: g.x + random(80, g.w - 80),
      y: random(360, 600),
      vx: random(-20, 20),
      vy: random(-55, -12),
      life: 0,
      max: random(0.7, 1.5),
      size: random(1.5, 4),
      color: random(["#ffe6a1", "#ffd36e", "#f7c96b", "#fff3cf"])
    });
  }
}

function spawnSeedFlight(side) {
  const from = side === 0 ? { x: 360, y: 420 } : { x: 920, y: 420 };
  const to = side === 0 ? { x: 900, y: 430 } : { x: 380, y: 430 };

  for (let i = 0; i < 14; i++) {
    seedParticles.push({
      sx: from.x + random(-40, 40),
      sy: from.y + random(-50, 30),
      tx: to.x + random(-70, 70),
      ty: to.y + random(-40, 50),
      cx: 640 + random(-90, 90),
      cy: 230 + random(-50, 50),
      t: -i * 0.055,
      dur: random(1.0, 1.5),
      size: random(3, 6),
      color: random(["#ffe9a8", "#ffd979", "#fff4cc"])
    });
  }
}

function updateParticles(now, dt) {
  // 씨앗
  for (let i = seedParticles.length - 1; i >= 0; i--) {
    const s = seedParticles[i];
    s.t += dt / s.dur;
    if (s.t < 0) continue;
    if (s.t >= 1) {
      for (let k = 0; k < 5; k++) {
        sparkParticles.push({
          x: s.tx,
          y: s.ty,
          vx: random(-30, 30),
          vy: random(-40, 10),
          life: 0,
          max: random(0.5, 1),
          size: random(1.5, 3),
          color: "#fff0b8"
        });
      }
      seedParticles.splice(i, 1);
      continue;
    }
    const t = s.t;
    s.x = qbez(s.sx, s.cx, s.tx, t);
    s.y = qbez(s.sy, s.cy, s.ty, t);

    if (Math.random() < 0.5) {
      sparkParticles.push({
        x: s.x + random(-4, 4),
        y: s.y + random(-4, 4),
        vx: random(-8, 8),
        vy: random(-10, 4),
        life: 0,
        max: 0.45,
        size: random(1, 2.4),
        color: "#ffe9a8"
      });
    }
  }

  // 반짝임
  for (let i = sparkParticles.length - 1; i >= 0; i--) {
    const p = sparkParticles[i];
    p.life += dt;
    if (p.life >= p.max) {
      sparkParticles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 12 * dt;
  }

  // 떨어지는 잎
  for (let i = leafParticles.length - 1; i >= 0; i--) {
    const p = leafParticles[i];
    p.life += dt;
    if (p.life >= p.max) {
      leafParticles.splice(i, 1);
      continue;
    }
    p.x += (p.vx + Math.sin(p.life * 2 + p.rot) * 14) * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }

  // 모래바람
  for (const p of stormParticles) {
    p.x += p.speed * dt * (0.4 + stormIntensity) * stormDir;
    p.y += Math.sin(now * 0.001 + p.phase) * 0.35;
    if (stormDir < 0 && p.x < -80) {
      p.x = W + 80;
      p.y = random(120, H);
    } else if (stormDir > 0 && p.x > W + 80) {
      p.x = -80;
      p.y = random(120, H);
    }
  }
}

function qbez(a, b, c, t) {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}

// -------------------------------------------------------------
// 렌더링
// -------------------------------------------------------------
function render(now, dt) {
  background("#14110d");

  const target = state === "success" ? 1 : computeCompleteness();
  shownCompleteness += (target - shownCompleteness) * (1 - Math.exp(-dt * 2.2));
  if (state === "success") shownCompleteness = Math.max(shownCompleteness, mergeT);

  drawSky(now);
  drawHills(now);
  drawGardens(now);

  if (state === "success") drawMerge(now);
  drawStorm(now);
  drawParticles(now);
  if (state === "success") drawSuccessAmbient(now);

  drawVignette(100);

  if (state === "countdown" || state === "capture" || state === "result" || state === "sharing") {
    drawHUD(now);
    drawKeyboardPanel(now);
    drawToasts(now);
    drawCenterOverlay(now);
  }

  if (state === "intro") drawIntroScreen(now);
  if (state === "success" || state === "fail") drawEnding(now);

  // 시작 화면에서 게임 화면으로 부드럽게 전환
  if (
    state !== "intro" &&
    state !== "success" && state !== "fail" &&
    introAt > 0
  ) {
    const fade = 1 - Math.min(1, (now - introAt) / 450);
    if (fade > 0) {
      noStroke();
      fill(20, 17, 13, 255 * fade);
      rect(0, 0, W, H);
    }
  }
}

function computeCompleteness() {
  if (!game) return 0;
  const a = game.p1;
  const b = game.p2;
  const total = a.growth + b.growth;
  const gap = Math.abs(a.growth - b.growth);

  const growthScore = Math.min(1, total / (GAME_CONFIG.success.minGrowthPerSide * 2));
  const balanceScore = 1 - Math.min(1, gap / 10);
  const shareScore = Math.min(1, game.shares / GAME_CONFIG.sharing.requiredShares);

  let v = growthScore * (0.4 + 0.25 * balanceScore + 0.35 * shareScore);
  if (state !== "success" && !checkSuccess()) {
    v = Math.min(v, GAME_CONFIG.forest.capBeforeSuccess);
  }
  return Math.min(1, Math.max(0, v));
}

function drawSky(now) {
  const l = shownCompleteness;
  const top = mixHex("#a8a196", "#77b9e8", l);
  const hor = mixHex("#d8c7a9", "#ffe8ab", l);

  noStroke();
  for (let y = 0; y < LAYOUT.horizon; y += 8) {
    const t = y / LAYOUT.horizon;
    fill(lerpColor(top, hor, t));
    rect(0, y, W, 9);
  }

  // 해
  const sunX = 950;
  const sunY = 172;
  noStroke();
  for (let i = 5; i >= 1; i--) {
    fill(255, 238, 186, 8 + i * 3 + l * 8);
    ellipse(sunX, sunY, 80 + i * 46, 80 + i * 46);
  }
  fill(lerpColor(color("#f2e2c2"), color("#ffe9a3"), l));
  ellipse(sunX, sunY, 84, 84);

  // 구름
  drawCloud(now, 210, 92, 1.0, l, 0);
  drawCloud(now, 520, 62, 0.7, l, 2.1);
  drawCloud(now, 820, 108, 0.85, l, 4.2);

  // 옅은 새 떼(게임 중에도 분위기용)
  if (l > 0.55) {
    const a = (l - 0.55) * 180;
    stroke(90, 80, 70, a);
    strokeWeight(1.4);
    noFill();
    for (let i = 0; i < 3; i++) {
      const bx = 260 + i * 26 + Math.sin(now * 0.0002 + i) * 8;
      const by = 180 + i * 10;
      arc(bx, by, 10, 6, PI + 0.4, TAU - 0.4);
      arc(bx + 9, by, 10, 6, PI + 0.4, TAU - 0.4);
    }
    noStroke();
  }
}

function drawCloud(now, bx, by, s, l, phase) {
  const x = bx + Math.sin(now * 0.00004 + phase) * 24;
  noStroke();
  fill(255, 250, 240, 90 + 70 * l);
  ellipse(x, by, 120 * s, 34 * s);
  ellipse(x - 34 * s, by + 4 * s, 70 * s, 26 * s);
  ellipse(x + 38 * s, by + 2 * s, 86 * s, 28 * s);
}

function drawHills(now) {
  const l = shownCompleteness;
  noStroke();

  fill(mixHex("#a3947c", "#7ba567", l));
  beginShape();
  curveVertex(-40, LAYOUT.horizon + 10);
  for (let x = -40; x <= W + 40; x += 60) {
    curveVertex(x, 268 + Math.sin(x * 0.004 + 1.2) * 16);
  }
  curveVertex(W + 40, LAYOUT.horizon + 10);
  endShape(CLOSE);

  fill(mixHex("#93846c", "#5f8a52", l));
  beginShape();
  curveVertex(-40, LAYOUT.horizon + 20);
  for (let x = -40; x <= W + 40; x += 60) {
    curveVertex(x, 286 + Math.sin(x * 0.006 + 3.1) * 10);
  }
  curveVertex(W + 40, LAYOUT.horizon + 20);
  endShape(CLOSE);

  fill(255, 245, 210, 18 + 22 * l);
  rect(0, LAYOUT.horizon - 4, W, 10);
}

function drawGardens(now) {
  const gy = LAYOUT.horizon;
  const gh = LAYOUT.groundH;

  game.p1.draw(now, 0, gy, 650, gh);
  game.p2.draw(now, 630, gy, 650, gh);

  // 두 땅의 경계
  const seamA = state === "success" ? 1 - mergeT : 1;
  if (seamA > 0.01) {
    noStroke();
    fill(lerpColor(color("#c9b795"), color("#6f8a53"), shownCompleteness));
    rect(628, gy, 24, gh);

    stroke(90, 76, 58, 120 * seamA);
    strokeWeight(1.2);
    line(640, gy + 8, 640, gy + gh);
    noStroke();

    // 경계의 흙더미
    fill(80, 66, 50, 40 * seamA);
    for (let i = 0; i < 12; i++) {
      const yy = gy + 30 + i * 31;
      ellipse(640 + Math.sin(i * 2.1) * 6, yy, 12 + (i % 3) * 4, 5);
    }
  }

  // 모래바람이 지나가는 경계의 흐림
  if (stormIntensity > 0.05 && state !== "success") {
    noStroke();
    for (let i = 0; i < 5; i++) {
      fill(200, 175, 135, 16 * stormIntensity);
      ellipse(640, gy + 90 + i * 70, 150 + i * 30, 46);
    }
  }
}

function drawStorm(now) {
  if (!game || stormIntensity < 0.02 || state === "success") return;

  noStroke();
  for (const p of stormParticles) {
    fill(198, 172, 132, 90 * stormIntensity * p.a);
    ellipse(p.x, p.y, p.w, p.h);
  }

  fill(203, 178, 138, 26 * stormIntensity);
  rect(0, LAYOUT.horizon, W, H - LAYOUT.horizon);

  // 건조한 공기 레이어
  fill(214, 192, 156, 14 * stormIntensity);
  rect(0, 0, W, LAYOUT.horizon);
}

function drawParticles() {
  // 씨앗
  for (const s of seedParticles) {
    if (s.t < 0) continue;
    noStroke();
    fill(255, 233, 160, 40);
    ellipse(s.x, s.y, s.size * 5, s.size * 5);
    fill(255, 238, 178);
    ellipse(s.x, s.y, s.size * 2.2, s.size * 2.2);
    fill(255, 252, 230, 220);
    ellipse(s.x, s.y, s.size, s.size);
  }

  // 반짝임
  for (const p of sparkParticles) {
    const a = 1 - p.life / p.max;
    noStroke();
    fill(255, 225, 150, 210 * a);
    ellipse(p.x, p.y, p.size * 2.4, p.size * 2.4);
    fill(255, 252, 235, 240 * a);
    ellipse(p.x, p.y, p.size, p.size);
  }

  // 잎
  for (const p of leafParticles) {
    const a = p.life / p.max;
    push();
    translate(p.x, p.y);
    rotate(p.rot);
    noStroke();
    fill(p.color + "cc");
    ellipse(0, 0, p.size, p.size * 1.8);
    pop();
  }
}

function drawMerge(now) {
  if (mergeT <= 0) return;
  const cx = 640;
  const cy = 430;

  noStroke();
  for (let i = 7; i >= 1; i--) {
    fill(255, 236, 170, 10 * mergeT);
    ellipse(cx, cy - 40, 160 + i * 90 * mergeT, 120 + i * 70 * mergeT);
  }

  // 중앙에서 자라나는 큰 나무
  const g = easeOutCubic(Math.min(1, mergeT * 1.2));
  const s = 1.6 * g;
  if (s > 0.02) {
    const sway = Math.sin(now * 0.001) * 5;
    const baseY = 640;
    const h = 210 * s;

    noStroke();
    fill(92, 70, 46);
    beginShape();
    vertex(cx - 20 * s, baseY);
    vertex(cx - 8 * s, baseY - h * 0.62);
    vertex(cx + 8 * s, baseY - h * 0.62);
    vertex(cx + 20 * s, baseY);
    endShape(CLOSE);

    stroke(92, 70, 46);
    strokeWeight(5 * s);
    noFill();
    line(cx, baseY - h * 0.48, cx - 58 * s + sway, baseY - h * 0.7);
    line(cx, baseY - h * 0.55, cx + 60 * s + sway, baseY - h * 0.76);

    noStroke();
    const topY = baseY - h * 0.88;
    for (let i = 0; i < 8; i++) {
      const a = i * 1.9 + 0.7;
      const r = 34 + (i % 3) * 14;
      const ox = Math.cos(a) * (34 + (i % 4) * 16) * s;
      const oy = Math.sin(a * 1.3) * (20 + (i % 3) * 12) * s;
      fill(lerpColor(color("#5c8a45"), color("#9ac06a"), (i % 4) / 3));
      ellipse(cx + ox + sway * 1.5, topY + oy, r * 2.2 * s, r * 1.7 * s);
    }
    fill(255, 240, 170, 60);
    ellipse(cx + 30 * s + sway, topY - 16 * s, 90 * s, 60 * s);

    // 꽃과 빛가루
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const rr = (60 + (i % 5) * 22) * s;
      const fx = cx + Math.cos(a) * rr;
      const fy = baseY - 40 - Math.abs(Math.sin(a)) * 130 * s;
      if (i % 3 === 0) {
        fill(255, 224, 160, 190);
        ellipse(fx, fy, 5, 5);
      } else {
        fill(246, 178, 192, 200);
        ellipse(fx, fy, 6, 6);
      }
    }
  }
}

function drawSuccessAmbient(now) {
  const t = now - stateStart;

  // 새
  for (const b of birds) {
    const x = ((b.x + t * 0.035 * b.speed) % (W + 220)) - 110;
    const y = b.y + Math.sin(t * 0.0012 + b.phase) * 16;
    const flap = Math.sin(t * 0.012 + b.phase) * 0.6;
    stroke(70, 62, 52, 190);
    strokeWeight(2 * b.s);
    noFill();
    arc(x, y, 18 * b.s, 9 * b.s + flap * 4, PI + 0.3, TAU - 0.3);
    arc(x + 16 * b.s, y, 18 * b.s, 9 * b.s + flap * 4, PI + 0.3, TAU - 0.3);
  }

  // 나비
  noStroke();
  for (const b of butterflies) {
    const a = t * 0.00045 * b.speed * 10 + b.phase;
    const x = b.cx + Math.cos(a) * b.rx;
    const y = b.cy + Math.sin(a * 1.3) * b.ry;
    const flap = Math.abs(Math.sin(t * 0.012 + b.phase));
    push();
    translate(x, y);
    rotate(Math.sin(a) * 0.5);
    fill(250, 200, 120, 200);
    ellipse(-4 * b.s, 0, 10 * b.s * flap + 3, 14 * b.s);
    ellipse(4 * b.s, 0, 10 * b.s * flap + 3, 14 * b.s);
    fill(120, 80, 50);
    ellipse(0, 0, 2.5, 9 * b.s);
    pop();
  }

  // 떠다니는 빛
  for (let i = 0; i < 26; i++) {
    const px = (i * 173 + t * 0.02) % W;
    const py = 160 + ((i * 97) % 420) + Math.sin(t * 0.001 + i) * 14;
    noStroke();
    fill(255, 240, 180, 70 + Math.sin(t * 0.003 + i) * 40);
    ellipse(px, py, 3 + (i % 3), 3 + (i % 3));
  }
}

function drawVignette(alpha) {
  if (!drawingContext || !drawingContext.createRadialGradient) return;
  const ctx = drawingContext;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, "rgba(30,24,18,0)");
  g.addColorStop(1, "rgba(30,24,18," + alpha / 255 + ")");
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// -------------------------------------------------------------
// HUD
// -------------------------------------------------------------
function drawHUD(now) {
  const p1 = game ? game.p1 : null;
  const p2 = game ? game.p2 : null;

  noStroke();
  fill(30, 24, 18, 36);
  rect(22, 18, 1236, 92, 18);
  fill(255, 250, 242, 238);
  rect(20, 12, 1240, 92, 18);
  noFill();
  stroke(190, 168, 138, 90);
  rect(20, 12, 1240, 92, 18);
  noStroke();

  // 플레이어 1
  textAlign(LEFT, TOP);
  textStyle(BOLD);
  textSize(12);
  fill(COL.p1);
  text("PLAYER 1", 52, 25);
  textStyle(NORMAL);
  textSize(18);
  fill(COL.ink);
  text("승리 " + (p1 ? p1.wins : 0), 52, 50);
  text("씨앗 " + (p1 ? p1.seeds : 0), 142, 50);
  text("성장 " + (p1 ? p1.growth : 0), 232, 50);

  // 플레이어 2
  textAlign(RIGHT, TOP);
  textStyle(BOLD);
  textSize(12);
  fill(COL.p2);
  text("PLAYER 2", 1228, 25);
  textStyle(NORMAL);
  textSize(18);
  fill(COL.ink);
  text("승리 " + (p2 ? p2.wins : 0), 1228, 50);
  text("씨앗 " + (p2 ? p2.seeds : 0), 1138, 50);
  text("성장 " + (p2 ? p2.growth : 0), 1048, 50);

  // 타이머
  const rem = remainingMs(now);
  textAlign(CENTER, TOP);
  textStyle(NORMAL);
  textSize(11);
  fill(COL.inkSoft);
  text("남은 시간", 640, 22);
  textStyle(BOLD);
  textSize(30);
  fill(rem <= GAME_CONFIG.time.warnSec * 1000 && state !== "success" ? COL.warn : COL.ink);
  text(fmtTime(rem), 640, 40);

  drawForestGauge();
}

function drawForestGauge() {
  const pct = Math.floor(shownCompleteness * 100);
  const gx = 448;
  const gy = 112;
  const gw = 384;

  noStroke();
  fill(255, 250, 242, 226);
  rect(gx - 16, gy - 6, gw + 32, 42, 13);
  stroke(190, 168, 138, 80);
  noFill();
  rect(gx - 16, gy - 6, gw + 32, 42, 13);
  noStroke();

  textAlign(LEFT, TOP);
  textStyle(NORMAL);
  textSize(11);
  fill(COL.inkSoft);
  text("숲의 완성도", gx, gy);

  textAlign(RIGHT, TOP);
  fill(COL.greenDeep);
  textStyle(BOLD);
  text(pct + "%", gx + gw, gy - 1);

  const barY = gy + 18;
  fill(222, 210, 188);
  rect(gx, barY, gw, 10, 5);
  fill(lerpColor(color("#c9a24b"), color("#4f8a4c"), shownCompleteness));
  rect(gx, barY, gw * shownCompleteness, 10, 5);

  // 85% 상한 표시
  if (state !== "success") {
    const capX = gx + gw * GAME_CONFIG.forest.capBeforeSuccess;
    stroke(120, 95, 65, 80);
    strokeWeight(1);
    line(capX, barY - 2, capX, barY + 12);
    noStroke();
  }
}

// -------------------------------------------------------------
// 키보드 패널
// -------------------------------------------------------------
// -------------------------------------------------------------
// 키보드 패널
// -------------------------------------------------------------
function drawKeyboardPanel(now) {
  drawPlayerKeyPanel(0, 40, 566, 440, 140, now);
  drawPlayerKeyPanel(1, 800, 566, 440, 140, now);
}

function drawPlayerKeyPanel(index, x, y, w, h, now) {
  const p = index === 0 ? game.p1 : game.p2;
  const color = index === 0 ? COL.p1 : COL.p2;
  const isSharingWinner = state === "sharing" && sharing && sharing.side === index;
  const dim = state === "sharing" && sharing && sharing.side !== index;

  noStroke();
  fill(26, 22, 18, dim ? 105 : 168);
  rect(x, y, w, h, 16);
  noFill();
  stroke(255, 245, 225, dim ? 25 : 48);
  rect(x, y, w, h, 16);
  noStroke();

  textAlign(LEFT, TOP);
  textStyle(BOLD);
  textSize(12);
  fill(color);
  text("PLAYER " + (index + 1), x + 18, y + 14);

  let status = "";
  let statusColor = "rgba(255,246,226,0.7)";

  if (state === "countdown" || state === "capture") {
    status = roundInputs[index] ? "선택 완료" : "입력 대기";
    statusColor = roundInputs[index] ? "#8fe0a2" : "#f0c06a";
  } else if (state === "result") {
    const g = roundInputs[index];
    status = g ? GESTURE_LABEL[g] : "입력 없음";
    statusColor = g ? "#fff6e4" : "#f0b46a";
  } else if (state === "sharing") {
    if (isSharingWinner) {
      if (sharing.resolved) {
        status = sharing.choice === "share" ? "나눔 선택" : "보유 선택";
      } else {
        status = "선택해 주세요";
      }
    } else {
      status = "대기";
    }
    statusColor = isSharingWinner ? "#8fe0a2" : "rgba(255,246,226,0.45)";
  }

  textAlign(RIGHT, TOP);
  fill(statusColor);
  text(status, x + w - 18, y + 14);

  // 상태 카드 구분선
  stroke(255, 245, 225, 26);
  line(x + 18, y + 38, x + w - 18, y + 38);
  noStroke();

  if (isSharingWinner) {
    const keys = SHARE_KEYS[index];
    drawKeyGroup(x + 24, y + 58, keyLabel(keys.keep), "씨앗 보유", "#d9a441",
      sharing.choice === "keep" || sharing.choice === "timeout");
    drawKeyGroup(x + 176, y + 58, keyLabel(keys.share), "상대에게 나눔", "#6fbf7f",
      sharing.choice === "share");

    textAlign(LEFT, TOP);
    textStyle(NORMAL);
    textSize(11);
    fill(255, 240, 215, 150);
    text("남은 씨앗 " + (index === 0 ? game.p1.seeds : game.p2.seeds) + "개", x + 24, y + 108);
  } else {
    const mapping = index === 0
      ? [["A", "가위"], ["S", "바위"], ["D", "보"]]
      : [["J", "가위"], ["K", "바위"], ["L", "보"]];

    const chosen = roundInputs[index];
    const chosenLabel = state === "result" && chosen ? GESTURE_LABEL[chosen] : null;

    for (let i = 0; i < mapping.length; i++) {
      const [key, label] = mapping[i];
      drawKeyGroup(
        x + 24 + i * 138,
        y + 58,
        key,
        label,
        color,
        chosenLabel === label
      );
    }

    textAlign(LEFT, TOP);
    textStyle(NORMAL);
    textSize(11);
    fill(255, 240, 215, dim ? 90 : 150);
    text(
      state === "countdown" || state === "capture"
        ? "라운드마다 한 번 선택할 수 있습니다."
        : (index === 0 ? "A 가위 · S 바위 · D 보" : "J 가위 · K 바위 · L 보"),
      x + 24, y + 108
    );
  }
}

function drawKeyGroup(x, y, key, label, accent, active) {
  drawKeycap(x, y, key, accent, active);
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(12);
  fill(active ? "#fff6e4" : "rgba(255,246,230,0.82)");
  text(label, x + 38, y + 16);
}

function drawKeycap(x, y, label, accent, active, dark = false) {
  noStroke();
  if (active) {
    fill(accent);
  } else if (dark) {
    fill("#3b3127");
  } else {
    fill(244, 234, 217);
  }
  rect(x, y, 30, 30, 8);
  if (active) {
    fill(22, 26, 20);
  } else if (dark) {
    fill(255, 246, 228);
  } else {
    fill(COL.ink);
  }
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(13);
  text(label, x + 15, y + 16);
  textStyle(NORMAL);
}

function keyLabel(code) {
  if (code === "KeyA") return "A";
  if (code === "KeyS") return "S";
  if (code === "KeyD") return "D";
  if (code === "KeyJ") return "J";
  if (code === "KeyK") return "K";
  if (code === "KeyL") return "L";
  return "?";
}

function drawCenterOverlay(now) {
  if (state === "countdown") {
    const e = now - stateStart;
    const idx = Math.min(2, Math.floor(e / 1000));
    const labels = ["가위", "바위", "보!"];
    const dots = [0, 1, 2].map((i) => i <= idx);

    card(640 - 190, 246, 380, 186, 0.95);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(16);
    fill(COL.inkSoft);
    text("가위, 바위, 보!", 640, 274);

    textSize(82);
    fill(idx === 2 ? COL.p2 : COL.ink);
    text(labels[idx], 640, 336);

    noStroke();
    for (let i = 0; i < 3; i++) {
      fill(dots[i] ? COL.gold : "rgba(120,100,75,0.25)");
      ellipse(640 - 26 + i * 26, 396, 8, 8);
    }
  } else if (state === "capture") {
    card(640 - 260, 250, 520, 176, 0.95);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(34);
    fill(COL.p1);
    text("지금! 키를 선택하세요", 640, 300);

    textStyle(NORMAL);
    textSize(14);
    fill(COL.inkSoft);
    text("두 사람 모두 입력해야 승패가 정해집니다", 640, 338);

    for (let i = 0; i < 2; i++) {
      const g = roundInputs[i];
      const color = i === 0 ? COL.p1 : COL.p2;
      const bx = 640 + (i === 0 ? -170 : 20);
      textAlign(LEFT, TOP);
      fill(color);
      textStyle(BOLD);
      textSize(14);
      text("PLAYER " + (i + 1), bx, 366);
      textSize(20);
      fill(g ? COL.greenDeep : "rgba(80,65,50,0.4)");
      text(g ? "선택 완료" : "입력 대기", bx + 92, 360);
    }
  } else if (state === "result") {
    drawResultOverlay(now);
  } else if (state === "sharing") {
    drawSharingOverlay(now);
  }
}

function drawResultOverlay(now) {
  const r = currentResult;
  if (!r) return;

  card(640 - 280, 246, 560, 186, 0.95);
  textAlign(CENTER, CENTER);

  if (r.type === "win") {
    const isP1 = r.side === 0;
    const name = isP1 ? "PLAYER 1" : "PLAYER 2";
    textStyle(BOLD);
    textSize(38);
    fill(isP1 ? COL.p1 : COL.p2);
    text(name + " 승리!", 640, 292);

    textStyle(NORMAL);
    textSize(15);
    fill(COL.inkSoft);
    text("씨앗 +" + GAME_CONFIG.growth.seedsPerWin + "   ·   성장 +" + GAME_CONFIG.growth.growthPerWin, 640, 330);

    textSize(16);
    fill(COL.ink);
    text(GESTURE_LABEL[r.g1] + "   vs   " + GESTURE_LABEL[r.g2], 640, 362);
  } else if (r.type === "draw") {
    textStyle(BOLD);
    textSize(38);
    fill(COL.ink);
    text("무승부", 640, 294);
    textStyle(NORMAL);
    textSize(15);
    fill(COL.inkSoft);
    text("이번 라운드는 어느 땅도 성장하지 않습니다.", 640, 336);
    textSize(16);
    fill(COL.ink);
    text(GESTURE_LABEL[r.g1] + "   =   " + GESTURE_LABEL[r.g2], 640, 372);
  } else {
    textStyle(BOLD);
    textSize(30);
    fill(COL.warn);
    text("입력이 없습니다", 640, 290);
    textStyle(NORMAL);
    textSize(15);
    fill(COL.inkSoft);
    text(r.message || "두 플레이어 모두 키를 눌러 주세요.", 640, 332);
    textSize(13);
    text("잠시 후 다음 라운드가 시작됩니다.", 640, 362);
  }
}

function drawSharingOverlay(now) {
  if (!sharing) return;

  const isP1 = sharing.side === 0;
  const name = isP1 ? "PLAYER 1" : "PLAYER 2";
  const color = isP1 ? COL.p1 : COL.p2;
  const winner = isP1 ? game.p1 : game.p2;
  const keys = SHARE_KEYS[sharing.side];
  const top = 210;

  card(300, top, 680, 256, 0.97);

  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(14);
  fill(color);
  text(name + "의 선택", 640, top + 28);

  textStyle(NORMAL);
  textSize(13);
  fill(COL.inkSoft);
  text("남은 씨앗 " + winner.seeds + "개  ·  키를 눌러 선택하세요", 640, top + 52);

  const options = [
    {
      key: "keep",
      keyLabel: keyLabel(keys.keep),
      label: "씨앗 보유",
      sub: "다음 라운드로",
      x: 336,
      w: 268
    },
    {
      key: "share",
      keyLabel: keyLabel(keys.share),
      label: "상대에게 나눔",
      sub: "상대 성장 +1",
      x: 636,
      w: 268
    }
  ];

  for (const o of options) {
    const active = sharing.choice === o.key ||
      (sharing.choice === "timeout" && o.key === "keep");
    noStroke();
    fill(active ? (o.key === "share" ? "#e8f2df" : "#f7ecd8") : "#fbf4e8");
    rect(o.x, top + 70, o.w, 110, 14);

    noFill();
    stroke(active ? (o.key === "share" ? COL.green : COL.gold) : "rgba(160,140,110,0.35)");
    strokeWeight(active ? 2 : 1);
    rect(o.x, top + 70, o.w, 110, 14);
    noStroke();

    drawKeycap(o.x + o.w / 2 - 16, top + 82, o.keyLabel, color, active, true);

    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(18);
    fill(COL.ink);
    text(o.label, o.x + o.w / 2, top + 132);

    textStyle(NORMAL);
    textSize(12);
    fill(COL.inkSoft);
    text(o.sub, o.x + o.w / 2, top + 158);
  }

  textAlign(CENTER, CENTER);
  if (!sharing.resolved) {
    textStyle(BOLD);
    textSize(13);
    fill(color);
    text(
      keyLabel(keys.keep) + " 키 = 보유   ·   " + keyLabel(keys.share) + " 키 = 나눔",
      640, top + 204
    );
  } else {
    textStyle(BOLD);
    textSize(15);
    fill(sharing.choice === "share" ? COL.greenDeep : COL.ink);
    text(sharing.feedback, 640, top + 204);
  }

  // 남은 시간
  const remain = Math.max(0, GAME_CONFIG.sharing.durationMs - (now - stateStart));
  noStroke();
  fill(150, 130, 105, 30);
  rect(320, top + 242, 640, 4, 2);
  fill(color);
  rect(320, top + 242, 640 * (remain / GAME_CONFIG.sharing.durationMs), 4, 2);

  textAlign(RIGHT, BOTTOM);
  textStyle(NORMAL);
  textSize(11);
  fill(COL.inkSoft);
  text(Math.ceil(remain / 1000) + "초", 960, top + 238);
}

function card(x, y, w, h, alpha) {
  noStroke();
  fill(28, 22, 16, 30);
  rect(x + 4, y + 8, w, h, 18);
  fill(255, 249, 238, 255 * alpha);
  rect(x, y, w, h, 18);
  noFill();
  stroke(170, 145, 112, 90);
  rect(x, y, w, h, 18);
  noStroke();
}

function drawToasts(now) {
  let y = 158;
  for (const t of toasts) {
    const age = now - t.start;
    if (age < 0 || age > t.dur) continue;
    const fadeIn = Math.min(1, age / 300);
    const fadeOut = Math.min(1, (t.dur - age) / 500);
    const a = Math.min(fadeIn, fadeOut);

    textStyle(NORMAL);
    textSize(15);
    const tw = Math.min(820, textWidth(t.text) + 66);
    const x = 640 - tw / 2;

    noStroke();
    fill(40, 32, 24, 40 * a);
    rect(x + 3, y + 5, tw, 38, 12);
    fill(255, 249, 238, 242 * a);
    rect(x, y, tw, 38, 12);
    fill(217, 164, 65, 220 * a);
    rect(x, y + 8, 4, 22, 2);

    textAlign(CENTER, CENTER);
    fill(59, 49, 39, 255 * a);
    text(t.text, x + tw / 2, y + 19);
    y += 46;
  }
}

// -------------------------------------------------------------
// 시작 화면
// -------------------------------------------------------------
// -------------------------------------------------------------
// 시작 화면
// -------------------------------------------------------------
// -------------------------------------------------------------
// 시작 화면
// -------------------------------------------------------------
function drawIntroScreen(now) {
  noStroke();
  fill(18, 15, 11, 190);
  rect(0, 0, W, H);

  const x = 240;
  const y = 100;
  const w = 800;
  const h = 520;

  card(x, y, w, h, 0.98);

  textAlign(CENTER, TOP);
  textStyle(BOLD);
  textSize(44);
  fill(COL.ink);
  text("승자의 정원", 640, y + 24);

  textStyle(NORMAL);
  textSize(17);
  fill(COL.inkSoft);
  text("4분 안에 하나의 숲을 완성하세요.", 640, y + 86);

  stroke(196, 172, 138, 80);
  line(x + 70, y + 122, x + w - 70, y + 122);
  noStroke();

  drawIntroPlayer(0, 290, y + 150, 290, 190);
  drawIntroPlayer(1, 700, y + 150, 290, 190);

  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(22);
  fill(COL.inkSoft);
  text("VS", 640, y + 238);

  textStyle(NORMAL);
  textSize(14);
  fill(COL.inkSoft);
  text("두 플레이어가 각자 키를 눌러 가위 · 바위 · 보를 선택합니다.", 640, y + 372);

  const pulse = 0.75 + Math.sin(now * 0.004) * 0.25;
  textStyle(BOLD);
  textSize(22);
  fill(63, 127, 116, 230 * pulse);
  text("SPACE 또는 ENTER 로 시작", 640, y + 416);

  textSize(11);
  fill(COL.inkSoft);
  text("키보드 2인 플레이 · 마우스/웹캠 없이 진행", 640, y + 466);
}

function drawIntroPlayer(index, x, y, w, h) {
  const color = index === 0 ? COL.p1 : COL.p2;
  const keys = index === 0
    ? [["A", "가위"], ["S", "바위"], ["D", "보"]]
    : [["J", "가위"], ["K", "바위"], ["L", "보"]];

  noStroke();
  fill(36, 30, 24, 235);
  rect(x, y, w, h, 14);
  noFill();
  stroke(color);
  strokeWeight(1.5);
  rect(x, y, w, h, 14);
  noStroke();

  textAlign(LEFT, TOP);
  textStyle(BOLD);
  textSize(14);
  fill(color);
  text("PLAYER " + (index + 1), x + 20, y + 18);

  textStyle(NORMAL);
  textSize(11);
  fill(255, 240, 215, 160);
  text("한 라운드에 한 번 선택", x + 20, y + 42);

  for (let i = 0; i < keys.length; i++) {
    drawKeyGroup(x + 20 + i * 88, y + 76, keys[i][0], keys[i][1], color, false);
  }

  textStyle(NORMAL);
  textSize(11);
  fill(255, 240, 215, 140);
  text("이기면 씨앗 +1 · 성장 +1", x + 20, y + 140);
}

// -------------------------------------------------------------
// 엔딩
// -------------------------------------------------------------
function drawEnding(now) {
  const e = now - stateStart;
  const isSuccess = state === "success";

  const scrim = isSuccess
    ? Math.min(0.55, e / 2000 * 0.55)
    : Math.min(0.62, e / 1500 * 0.62);

  noStroke();
  fill(isSuccess ? 30 : 24, isSuccess ? 26 : 18, isSuccess ? 16 : 14, 255 * scrim);
  rect(0, 0, W, H);

  if (isSuccess) {
    for (let i = 0; i < 5; i++) {
      fill(255, 235, 175, 8 + i * 2);
      ellipse(640, 430, 300 + i * 180, 200 + i * 120);
    }
  }

  const textA = Math.min(1, Math.max(0, (e - 1400) / 900));

  if (textA > 0) {
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(13);
    fill(isSuccess ? "#e7c979" : "#c98d7d");
    text(isSuccess ? "SUCCESS ENDING" : "FAIL ENDING", 640, 232);

    textStyle(NORMAL);
    textSize(30);
    fill(255, 248, 232, 255 * textA);
    if (isSuccess) {
      text("승리는 나의 정원을 키우지만,", 640, 292);
      text("나눔은 우리가 살아갈 숲을 만든다.", 640, 338);
    } else {
      text("당신은 경쟁에서 이겼을지도 모릅니다.", 640, 292);
      text("하지만 우리가 살아갈 숲은 완성되지 않았습니다.", 640, 338);
    }

    textStyle(NORMAL);
    textSize(14);
    fill(255, 245, 225, 190 * textA);
    if (game) {
      text(
        "PLAYER 1 승리 " + game.p1.wins + "  ·  PLAYER 2 승리 " + game.p2.wins +
        "  ·  나눔 " + game.shares + "  ·  숲 " + Math.floor(shownCompleteness * 100) + "%",
        640, 400
      );
    }

    textSize(12);
    fill(255, 245, 225, 150 * textA);
    text("SPACE 또는 ENTER를 누르면 다시 시작할 수 있습니다.", 640, 454);
  }

  // 성공 엔딩의 빛가루
  if (isSuccess && e > 2200) {
    for (let i = 0; i < 30; i++) {
      const px = (i * 211 + e * 0.02) % W;
      const py = 140 + ((i * 131 + e * 0.01) % 480);
      noStroke();
      fill(255, 240, 180, 50 + Math.sin(e * 0.003 + i) * 40);
      ellipse(px, py, 2.5, 2.5);
    }
  }
}
