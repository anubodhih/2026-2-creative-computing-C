/* ============================================================
   서로를 띄우는 법
   달빛을 나르는 토끼와 거북이 — 2인 협력 퍼즐
   p5.js + ml5.js (웹캠 손 인식은 선택 기능)
   ============================================================ */

const W = 1000;
const H = 640;
const GRAVITY = 1900;
const PLAYER_W = 34;
const PLAYER_H = 46;
const GROUND_Y = 590;

const FONT_STACK = "sans-serif";

const PALETTES = [
  {
    top: "#07111f",
    mid: "#0d2030",
    bottom: "#183943",
    fog: "#28545b",
    ground: "#1f3f3e",
    groundTop: "#6b9f88",
    edge: "#0b1e21",
    accent: "#ffd98a",
    soft: "#9fe3cf",
  },
  {
    top: "#080d20",
    mid: "#17264a",
    bottom: "#2b3f63",
    fog: "#465d84",
    ground: "#2b3854",
    groundTop: "#7f95bd",
    edge: "#131c31",
    accent: "#bdd7ff",
    soft: "#9cc9ef",
  },
  {
    top: "#09091d",
    mid: "#1c1838",
    bottom: "#30294d",
    fog: "#574a7c",
    ground: "#403653",
    groundTop: "#a999cd",
    edge: "#201b32",
    accent: "#ffe2a4",
    soft: "#e5c9ff",
  },
];

let state = "title";
let stageIndex = 0;
let stage = null;
let players = [];
let rabbit = null;
let turtle = null;

let stars = [];
let fireflies = [];
let particles = [];
let floatTexts = [];
let screenShake = 0;
let clock = 0;
let delta = 0;
let introTimer = 0;
let clearTimer = 0;
let endingTimer = 0;
let paused = false;
let hintFlash = 0;

let soundOn = true;
let audioCtx = null;
let gameStartedAt = 0;
let finishedTime = 0;
let restarts = 0;

let cameraOn = false;
let cameraStatus = "off";
let cameraError = "";
let video = null;
let handPose = null;
let detectedHands = [];
let handWarmth = 0;
let handPoseReady = false;

let finalPress = { rabbit: -99, turtle: -99 };
let endingMoonGlow = 0;

/* ------------------------------------------------------------
   시작 / 무대 구성
   ------------------------------------------------------------ */

function setup() {
  const c = createCanvas(W, H);
  c.parent("canvas-holder");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  textFont(FONT_STACK);
  noStroke();
  buildStars();
  buildFireflies();
  const loading = document.getElementById("loading");
  if (loading) loading.classList.add("hidden");
}

function draw() {
  delta = Math.min(deltaTime / 1000, 0.032);
  clock += delta;
  screenShake = Math.max(0, screenShake - delta * 22);
  hintFlash = Math.max(0, hintFlash - delta);
  updateParticles(delta);

  if (state === "title") {
    drawTitle();
    return;
  }
  if (state === "howto") {
    drawTitleBackdrop();
    drawHowto();
    return;
  }
  if (state === "success") {
    drawSuccess();
    return;
  }

  if (!stage) {
    drawTitle();
    return;
  }

  update(delta);
  drawGameScene();

  if (state === "clear") drawClearOverlay();
  if (state === "ending") drawEndingOverlay();
  if (state === "playing" && paused) drawPauseOverlay();
}

function buildStars() {
  stars = [];
  for (let i = 0; i < 130; i++) {
    stars.push({
      x: random(W),
      y: random(H * 0.72),
      r: random(0.7, 2.2),
      phase: random(TWO_PI),
      speed: random(0.25, 0.9),
    });
  }
}

function buildFireflies() {
  fireflies = [];
  for (let i = 0; i < 34; i++) {
    fireflies.push({
      x: random(W),
      y: random(250, 545),
      phase: random(TWO_PI),
      speed: random(0.3, 0.9),
      size: random(1.5, 3.3),
    });
  }
}

function makePlayer(id, spawn) {
  const isRabbit = id === "rabbit";
  return {
    id,
    name: isRabbit ? "토끼" : "거북이",
    short: isRabbit ? "P1" : "P2",
    w: PLAYER_W,
    h: PLAYER_H,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    speed: isRabbit ? 300 : 225,
    accel: isRabbit ? 2500 : 1900,
    jumpPower: isRabbit ? -760 : -620,
    onGround: true,
    coyote: 0.1,
    facing: 1,
    padIndex: null,
    respawnTimer: 0,
    launchedTimer: 0,
    alpha: 1,
    walkPhase: 0,
  };
}

function buildStage(index) {
  stageIndex = index;
  if (index === 0) stage = makeStage0();
  if (index === 1) stage = makeStage1();
  if (index === 2) stage = makeStage2();
  rabbit = makePlayer("rabbit", stage.spawn.rabbit);
  turtle = makePlayer("turtle", stage.spawn.turtle);
  players = [rabbit, turtle];
  particles = [];
  floatTexts = [];
  introTimer = 2.8;
  clearTimer = 0;
  paused = false;
  finalPress = { rabbit: -99, turtle: -99 };
  state = "playing";
  playSound("stage");
}

function makeStage0() {
  return {
    index: 0,
    name: "숲길",
    kicker: "STAGE 01",
    subtitle: "거북이의 발판이 토끼의 길을 열어요.",
    palette: PALETTES[0],
    platforms: [
      { x: 0, y: GROUND_Y, w: 350, h: 50 },
      { x: 350, y: GROUND_Y, w: 270, h: 50, active: false, bridge: true },
      { x: 620, y: GROUND_Y, w: 380, h: 50 },
    ],
    spawn: {
      rabbit: { x: 105, y: GROUND_Y - PLAYER_H },
      turtle: { x: 175, y: GROUND_Y - PLAYER_H },
    },
    plate: { x: 270, y: GROUND_Y, w: 84, h: 22, activated: false },
    gatePlates: [
      { x: 680, y: GROUND_Y, w: 82, h: 22, lit: false, progress: 0 },
      { x: 790, y: GROUND_Y, w: 82, h: 22, lit: false, progress: 0 },
    ],
    gateOpen: false,
    gateProgress: 0,
    door: { x: 888, y: 408, w: 92, h: 182 },
    doorZone: { x: 880, w: 112 },
  };
}

function makeStage1() {
  return {
    index: 1,
    name: "바람 절벽",
    kicker: "STAGE 02",
    subtitle: "거북이가 토끼를 띄워 위쪽 스위치를 열어요.",
    palette: PALETTES[1],
    platforms: [
      { x: 0, y: GROUND_Y, w: 520, h: 50 },
      { x: 520, y: GROUND_Y, w: 300, h: 50, active: false, bridge: true },
      { x: 820, y: GROUND_Y, w: 180, h: 50 },
    ],
    spawn: {
      rabbit: { x: 105, y: GROUND_Y - PLAYER_H },
      turtle: { x: 175, y: GROUND_Y - PLAYER_H },
    },
    bridgeActive: false,
    switch: { x: 270, y: 272, r: 46, active: false, owner: "rabbit" },
    pads: [
      { id: "A", x: 170, y: GROUND_Y, w: 92 },
      { id: "B", x: 330, y: GROUND_Y, w: 92 },
    ],
    seesaw: {
      cooldown: 0,
      anim: 0,
      launchPower: 1120,
      launchTargets: { rabbit: 270, turtle: 270 },
    },
    door: { x: 888, y: 408, w: 92, h: 182 },
    doorZone: { x: 880, w: 112 },
  };
}

function makeStage2() {
  return {
    index: 2,
    name: "달빛 언덕",
    kicker: "STAGE 03",
    subtitle: "차례로 서로를 띄워 마지막 문을 열어요.",
    palette: PALETTES[2],
    platforms: [{ x: 0, y: GROUND_Y, w: 1000, h: 50 }],
    spawn: {
      rabbit: { x: 290, y: GROUND_Y - PLAYER_H },
      turtle: { x: 660, y: GROUND_Y - PLAYER_H },
    },
    switches: [
      { id: "left", x: 145, y: 278, r: 48, active: false, owner: "rabbit" },
      { id: "right", x: 855, y: 278, r: 48, active: false, owner: "turtle" },
    ],
    pads: [
      { id: "A", x: 300, y: GROUND_Y, w: 94 },
      { id: "B", x: 700, y: GROUND_Y, w: 94 },
    ],
    seesaw: {
      cooldown: 0,
      anim: 0,
      launchPower: 1180,
      launchTargets: { rabbit: 145, turtle: 855 },
    },
    gateOpen: false,
    gateGlow: 0,
    altar: { x: 500, zone: { x: 425, w: 150 }, seedY: 470, charge: 0 },
    door: { x: 410, y: 310, w: 180, h: 280 },
  };
}

/* ------------------------------------------------------------
   입력
   ------------------------------------------------------------ */

function keyPressed() {
  if (state === "title") {
    if (keyCode === ENTER || keyCode === RETURN || key === " ") {
      startGame();
    } else if (keyCode === 72) {
      state = "howto";
    } else if (keyCode === 67) {
      toggleCamera();
    } else if (keyCode === 77) {
      toggleSound();
    }
    return false;
  }

  if (state === "howto") {
    if (keyCode === ENTER || keyCode === RETURN || key === " ") {
      startGame();
    } else if (keyCode === ESCAPE) {
      state = "title";
    } else if (keyCode === 67) {
      toggleCamera();
    }
    return false;
  }

  if (state === "success") {
    if (keyCode === ENTER || keyCode === RETURN || key === " " || keyCode === 82) {
      resetToTitle();
    }
    return false;
  }

  if (state === "ending") {
    if ((keyCode === ENTER || keyCode === RETURN || key === " ") && endingTimer > 1.2) {
      finishEnding();
    }
    return false;
  }

  if (state === "clear") {
    if (keyCode === ENTER || keyCode === RETURN || key === " ") {
      advanceStage();
    }
    return false;
  }

  if (state !== "playing") return false;

  if (keyCode === ESCAPE) {
    paused = !paused;
    return false;
  }

  if (keyCode === 77) {
    toggleSound();
    return false;
  }
  if (keyCode === 67) {
    toggleCamera();
    return false;
  }
  if (keyCode === 82) {
    restartStage();
    return false;
  }

  if (paused) {
    if (keyCode === ENTER || keyCode === RETURN) paused = false;
    return false;
  }

  if (introTimer > 0) {
    if (keyCode === ENTER || keyCode === RETURN || key === " ") {
      introTimer = 0;
    } else if (introTimer > 0.55) {
      introTimer = 0.55;
    }
    return false;
  }

  // 한글 입력 상태에서도 W가 동작하도록 물리 키 코드로 판정합니다.
  if (keyCode === 87) tryJump(rabbit);
  if (keyCode === UP_ARROW) tryJump(turtle);
  return false;
}

function keyIsDownAny(...codes) {
  return codes.some((c) => keyIsDown(c));
}

function moveIntent(p) {
  if (p.id === "rabbit") {
    return {
      left: keyIsDown(65),
      right: keyIsDown(68),
    };
  }
  return {
    left: keyIsDown(LEFT_ARROW),
    right: keyIsDown(RIGHT_ARROW),
  };
}

function tryJump(p) {
  if (!p || p.respawnTimer > 0 || paused || introTimer > 0) return;

  markFinalPress(p);
  const partner = p === rabbit ? turtle : rabbit;
  if (
    stage.seesaw &&
    p.onGround &&
    p.padIndex !== null &&
    partner.onGround &&
    partner.padIndex !== null &&
    p.padIndex !== partner.padIndex &&
    stage.seesaw.cooldown <= 0
  ) {
    launchPartner(partner);
  }

  if (p.onGround || p.coyote > 0) {
    p.vy = p.jumpPower;
    p.onGround = false;
    p.coyote = 0;
    playSound("jump");
    spawnDust(p.x + p.w / 2, p.y + p.h, 4);
  }
}

function launchPartner(partner) {
  const target = stage.seesaw.launchTargets[partner.id] ?? partner.x + partner.w / 2;
  const dir = Math.sign(target - (partner.x + partner.w / 2)) || 0;
  partner.vy = -stage.seesaw.launchPower;
  partner.vx = dir * 300;
  partner.onGround = false;
  partner.launchedTimer = 1.15;
  partner.coyote = 0;
  stage.seesaw.cooldown = 0.75;
  stage.seesaw.anim = 1;
  screenShake = 5;
  addFloatText(partner.x + partner.w / 2, partner.y - 24, "둥실!", stage.palette.accent);
  addBurst(partner.x + partner.w / 2, partner.y + partner.h, stage.palette.accent, 18, 150);
  playSound("launch");
}

/* ------------------------------------------------------------
   업데이트
   ------------------------------------------------------------ */

function update(dt) {
  if (state === "playing") {
    if (paused) return;
    if (introTimer > 0) {
      introTimer = Math.max(0, introTimer - dt);
      updateAtmosphere(dt);
      return;
    }

    updateAtmosphere(dt);
    updateStageWorld(dt);
    if (state !== "playing") return;
    updatePlayers(dt);
    updateStageWorld(dt);
    checkStageGoal(dt);
  } else if (state === "clear") {
    clearTimer += dt;
    updateAtmosphere(dt);
    if (clearTimer > 2.7) advanceStage();
  } else if (state === "ending") {
    endingTimer += dt;
    endingMoonGlow = Math.min(1, endingTimer / 5.2);
    handWarmth = Math.max(0, handWarmth - dt * 0.5);
    updateAtmosphere(dt);
    if (endingTimer > 8.1) finishEnding();
  }

  updateHandWarmth(dt);
}

function updateAtmosphere(dt) {
  for (const f of fireflies) f.phase += dt * f.speed;
  if (stage && stage.seesaw) {
    stage.seesaw.cooldown = Math.max(0, stage.seesaw.cooldown - dt);
    stage.seesaw.anim = Math.max(0, stage.seesaw.anim - dt * 2.2);
  }
  if (stage && stage.index === 2 && stage.gateOpen) {
    stage.gateGlow = Math.min(1, stage.gateGlow + dt * 0.8);
  }
}

function updatePlayers(dt) {
  for (const p of players) updatePlayer(p, dt);
  for (const p of players) {
    if (p.respawnTimer > 0) {
      p.respawnTimer -= dt;
      p.alpha = 1 - Math.min(1, p.respawnTimer / 0.65);
      if (p.respawnTimer <= 0) respawnPlayer(p);
    } else {
      p.alpha = 1;
    }
  }
}

function updatePlayer(p, dt) {
  if (p.respawnTimer > 0) return;

  p.walkPhase += dt * Math.min(14, 5 + Math.abs(p.vx) * 0.03);
  p.launchedTimer = Math.max(0, p.launchedTimer - dt);

  const intent = moveIntent(p);
  const dir = (intent.right ? 1 : 0) - (intent.left ? 1 : 0);

  if (dir !== 0) {
    p.vx = approach(p.vx, dir * p.speed, p.accel * dt);
    p.facing = dir;
  } else {
    const friction = p.onGround ? 2200 : 320;
    p.vx = approach(p.vx, 0, friction * dt);
  }

  p.vy += GRAVITY * dt;
  if (p.vy > 1500) p.vy = 1500;

  movePlayerX(p, dt);
  movePlayerY(p, dt);

  p.x = constrain(p.x, 0, W - p.w);
  if (p.onGround) {
    p.coyote = 0.1;
  } else {
    p.coyote = Math.max(0, p.coyote - dt);
  }

  p.padIndex = findPadIndex(p);
  if (p.y > H + 120 && p.respawnTimer <= 0) {
    p.respawnTimer = 0.65;
    addBurst(p.x + p.w / 2, H - 10, "#8bd8cf", 20, 200);
    playSound("fall");
  }

  if (p.launchedTimer > 0 && random() < 0.4) {
    addParticle(p.x + p.w / 2 + random(-10, 10), p.y + p.h * 0.7, stage.palette.accent, {
      vx: random(-20, 20),
      vy: random(20, 70),
      life: 0.45,
      size: random(1.5, 3),
    });
  }
}

function getSolids() {
  return stage.platforms.filter((s) => s.active !== false);
}

function movePlayerX(p, dt) {
  p.x += p.vx * dt;
  for (const s of getSolids()) {
    if (!overlaps(p, s)) continue;
    if (p.vx > 0) p.x = s.x - p.w;
    else if (p.vx < 0) p.x = s.x + s.w;
    p.vx = 0;
  }
}

function movePlayerY(p, dt) {
  p.y += p.vy * dt;
  p.onGround = false;
  for (const s of getSolids()) {
    if (!overlaps(p, s)) continue;
    if (p.vy > 0) {
      p.y = s.y - p.h;
      p.vy = 0;
      p.onGround = true;
    } else if (p.vy < 0) {
      p.y = s.y + s.h;
      p.vy = 0;
    }
  }
}

function overlaps(a, b) {
  return (
    a.x + a.w > b.x + 0.01 &&
    a.x < b.x + b.w - 0.01 &&
    a.y + a.h > b.y + 0.01 &&
    a.y < b.y + b.h - 0.01
  );
}

function findPadIndex(p) {
  if (!stage || !stage.pads) return null;
  if (!p.onGround || Math.abs(p.y + p.h - GROUND_Y) > 3) return null;
  const cx = p.x + p.w / 2;
  for (let i = 0; i < stage.pads.length; i++) {
    const pad = stage.pads[i];
    if (Math.abs(cx - pad.x) <= pad.w / 2) return i;
  }
  return null;
}

function respawnPlayer(p) {
  const spawn = stage.spawn[p.id];
  p.x = spawn.x;
  p.y = spawn.y;
  p.vx = 0;
  p.vy = 0;
  p.onGround = true;
  p.padIndex = null;
  p.alpha = 1;
  p.respawnTimer = 0;
  addBurst(p.x + p.w / 2, p.y + p.h / 2, stage.palette.accent, 14, 90);
}

function updateStageWorld(dt) {
  if (!stage) return;

  if (stage.index === 0) {
    const plate = stage.plate;
    const onPlate =
      turtle.onGround &&
      Math.abs(turtle.x + turtle.w / 2 - (plate.x + plate.w / 2)) < plate.w / 2 + 8 &&
      Math.abs(turtle.y + turtle.h - GROUND_Y) < 5;

    if (onPlate && !plate.activated) {
      plate.activated = true;
      stage.platforms[1].active = true;
      addBurst(plate.x + plate.w / 2, GROUND_Y - 8, stage.palette.accent, 26, 180);
      addFloatText(plate.x + plate.w / 2, GROUND_Y - 58, "다리가 이어졌어요!", stage.palette.accent);
      playSound("plate");
      screenShake = 4;
    }

    let both = true;
    for (const gp of stage.gatePlates) {
      const playerOn = players.some(
        (p) =>
          p.onGround &&
          Math.abs(p.x + p.w / 2 - (gp.x + gp.w / 2)) < gp.w / 2 + 6 &&
          Math.abs(p.y + p.h - GROUND_Y) < 5
      );
      gp.lit = playerOn;
      if (!playerOn) both = false;
    }

    if (both) {
      stage.gateProgress = Math.min(1, stage.gateProgress + dt * 1.5);
      if (stage.gateProgress >= 0.55 && !stage.gateOpen) {
        stage.gateOpen = true;
        addFloatText(500, 430, "달빛 문이 열렸어요", stage.palette.accent);
        addBurst(930, 470, stage.palette.accent, 34, 220);
        playSound("door");
        screenShake = 5;
      }
    } else if (!stage.gateOpen) {
      stage.gateProgress = Math.max(0, stage.gateProgress - dt * 1.8);
    }
  }

  if (stage.index === 1) {
    const sw = stage.switch;
    if (!sw.active) {
      for (const p of players) {
        if (dist(p.x + p.w / 2, p.y + p.h / 2, sw.x, sw.y) < sw.r + 18) {
          sw.active = true;
          stage.bridgeActive = true;
          stage.platforms[1].active = true;
          addBurst(sw.x, sw.y, stage.palette.accent, 30, 210);
          addFloatText(sw.x, sw.y - 64, "다리가 내려왔어요!", stage.palette.accent);
          playSound("switch");
          screenShake = 6;
          break;
        }
      }
    }
  }

  if (stage.index === 2) {
    let activated = 0;
    for (const sw of stage.switches) {
      if (!sw.active) {
        for (const p of players) {
          if (dist(p.x + p.w / 2, p.y + p.h / 2, sw.x, sw.y) < sw.r + 16) {
            sw.active = true;
            addBurst(sw.x, sw.y, stage.palette.accent, 26, 180);
            addFloatText(sw.x, sw.y - 64, "달빛이 켜졌어요", stage.palette.accent);
            playSound("switch");
            screenShake = 5;
            break;
          }
        }
      }
      if (sw.active) activated++;
    }
    if (activated === 2 && !stage.gateOpen) {
      stage.gateOpen = true;
      addFloatText(500, 335, "마지막 문이 열렸어요", stage.palette.accent);
      addBurst(500, 430, stage.palette.accent, 40, 260);
      playSound("door");
      screenShake = 7;
    }
  }
}

function checkStageGoal() {
  if (stage.index === 0) {
    const r = rabbit.x + rabbit.w / 2;
    const t = turtle.x + turtle.w / 2;
    if (stage.gateOpen && r > stage.doorZone.x && t > stage.doorZone.x) {
      completeStage();
    }
  } else if (stage.index === 1) {
    const r = rabbit.x + rabbit.w / 2;
    const t = turtle.x + turtle.w / 2;
    if (stage.bridgeActive && r > stage.doorZone.x && t > stage.doorZone.x) {
      completeStage();
    }
  } else if (stage.index === 2) {
    if (!stage.gateOpen) return;
    const inAltar = (p) =>
      p.x + p.w / 2 > stage.altar.zone.x &&
      p.x + p.w / 2 < stage.altar.zone.x + stage.altar.zone.w;
    if (inAltar(rabbit) && inAltar(turtle)) {
      stage.altar.charge = Math.min(1, stage.altar.charge + delta * 0.55);
      const now = clock;
      if (now - finalPress.rabbit < 1.35 && now - finalPress.turtle < 1.35) {
        addFloatText(500, 405, "함께, 달빛을 올렸어요!", stage.palette.accent);
        addBurst(500, 460, stage.palette.accent, 50, 260);
        playSound("final");
        completeStage();
      }
    } else {
      stage.altar.charge = Math.max(0, stage.altar.charge - delta * 0.8);
    }
  }
}

function markFinalPress(p) {
  if (stage && stage.index === 2) finalPress[p.id] = clock;
}

/* ------------------------------------------------------------
   장면 전환
   ------------------------------------------------------------ */

function startGame() {
  ensureAudio();
  gameStartedAt = millis();
  restarts = 0;
  finishedTime = 0;
  stageIndex = 0;
  buildStage(0);
  playSound("start");
}

function resetToTitle() {
  state = "title";
  stage = null;
  stageIndex = 0;
  players = [];
  rabbit = null;
  turtle = null;
  particles = [];
  floatTexts = [];
  paused = false;
  introTimer = 0;
  endingTimer = 0;
  handWarmth = 0;
  stopCameraIfNeeded();
}

function restartStage() {
  if (state !== "playing") return;
  restarts++;
  buildStage(stageIndex);
  addFloatText(500, 300, "다시, 함께", stage.palette.accent);
}

function completeStage() {
  if (state !== "playing") return;
  state = "clear";
  clearTimer = 0;
  playSound("clear");
  screenShake = 7;
  for (const p of players) {
    addBurst(p.x + p.w / 2, p.y + p.h / 2, stage.palette.accent, 24, 160);
  }
}

function advanceStage() {
  if (stageIndex < 2) {
    buildStage(stageIndex + 1);
  } else {
    state = "ending";
    endingTimer = 0;
    endingMoonGlow = 0;
    playSound("ending");
  }
}

function finishEnding() {
  if (state !== "ending") return;
  state = "success";
  finishedTime = (millis() - gameStartedAt) / 1000;
  playSuccessMelody();
  stopCameraIfNeeded();
}

/* ------------------------------------------------------------
   그리기: 타이틀 / 안내
   ------------------------------------------------------------ */

function drawTitle() {
  drawTitleBackdrop();
  drawTitleDecor();
  drawTitlePanel();
  drawCameraBadge();
}

function drawTitleBackdrop() {
  drawGradient("#050814", "#101c2e", "#1b3242");
  drawStarField(1);
  drawMoon(790, 132, 82, 1, true);
  drawMountainLayer(545, "#0b1b27", 0.55, 0);
  drawMountainLayer(585, "#0b1821", 0.75, 2);
}

function drawTitleDecor() {
  // 달빛 씨앗을 사이에 둔 두 친구의 실루엣
  const bx = 690;
  const by = 548;
  fill(10, 24, 30, 190);
  ellipse(W / 2, by + 38, 760, 54);

  drawSeesawSilhouette(790, 520, 240, -0.1);
  drawRabbitFigure(700, 478, 1, 0.82, true);
  drawTurtleFigure(880, 468, -1, 0.82, true);

  // 가운데 작은 달빛 씨앗
  push();
  translate(790, 396 + sin(clock * 1.6) * 6);
  glowCircle(0, 0, 20, color(255, 226, 168, 150));
  fill(255, 240, 190);
  ellipse(0, 0, 12, 16);
  fill(255, 255, 255, 180);
  ellipse(-3, -4, 4, 5);
  pop();
}

function drawTitlePanel() {
  noStroke();
  fill(6, 14, 22, 138);
  rect(52, 64, 514, 508, 24);
  stroke(255, 230, 168, 38);
  noFill();
  rect(53, 65, 512, 506, 24);
  noStroke();

  fill(159, 227, 207, 230);
  textAlign(LEFT, CENTER);
  textSize(13);
  text("2인 협력 퍼즐 · 3개의 짧은 스테이지", 84, 97);

  fill(255, 244, 219);
  textAlign(LEFT, TOP);
  textSize(66);
  text("서로를", 82, 126);
  text("띄우는 법", 82, 198);

  fill(255, 226, 168, 225);
  textSize(18);
  text("달빛을 나르는 토끼와 거북이", 85, 285);

  fill(215, 230, 229, 210);
  textSize(14);
  drawTextBlock(
    "달빛 씨앗이 땅으로 떨어져 마을이 캄캄해졌어요.\n토끼와 거북이는 씨앗을 하늘 언덕에 돌려놓기 위해 함께 길을 나섭니다.",
    85,
    324,
    430,
    14,
    25,
    215,
    230,
    229,
    220
  );

  // controls card
  fill(8, 23, 30, 178);
  rect(82, 413, 444, 94, 16);
  fill(255, 238, 196, 225);
  textSize(12);
  text("P1 토끼", 103, 433);
  text("A · D 이동      W 점프", 103, 456);
  fill(169, 227, 198, 225);
  text("P2 거북이", 282, 433);
  text("← · → 이동      ↑ 점프", 282, 456);
  fill(223, 232, 230, 130);
  textSize(11);
  text("한 명이 점프하면, 다른 한 명이 높이 떠올라요.", 103, 486);

  const pulse = 0.72 + Math.sin(clock * 2.3) * 0.16;
  fill(255, 230, 166, 255 * pulse);
  textSize(18);
  text("Enter / 클릭 — 함께 시작하기", 85, 532);

  fill(207, 222, 222, 125);
  textSize(12);
  text("H 조작 안내     ·     C 웹캠 달빛 손길(선택)     ·     M 소리", 85, 560);
}

/* ------------------------------------------------------------
   그리기: 조작 안내
   ------------------------------------------------------------ */

function drawHowto() {
  fill(4, 10, 16, 130);
  rect(0, 0, W, H);

  fill(8, 18, 26, 247);
  rect(76, 42, 848, 556, 24);
  stroke(255, 226, 168, 45);
  noFill();
  rect(77, 43, 846, 554, 24);
  noStroke();

  fill(255, 244, 219);
  textAlign(LEFT, TOP);
  textSize(34);
  text("함께하는 법", 112, 74);
  fill(159, 227, 207, 220);
  textSize(13);
  text("두 사람이 서로의 발판이 되어야만 도착할 수 있어요.", 114, 120);

  const cards = [
    {
      x: 108,
      title: "01 · 움직이기",
      color: color(255, 226, 168),
      lines: [
        "P1 토끼",
        "A / D 로 이동, W 로 점프",
        "",
        "P2 거북이",
        "← / → 로 이동, ↑ 로 점프",
        "",
        "두 캐릭터가 모두 문에 닿아야",
        "스테이지를 깰 수 있어요.",
      ],
    },
    {
      x: 383,
      title: "02 · 서로 띄우기",
      color: color(159, 227, 207),
      lines: [
        "두 사람이 나란한 발판 위에",
        "함께 선 뒤, 한 사람이 점프!",
        "",
        "점프한 사람의 힘으로",
        "다른 사람이 높이 떠올라요.",
        "",
        "높은 스위치와 마지막 제단은",
        "이 방법으로만 닿을 수 있어요.",
      ],
    },
    {
      x: 658,
      title: "03 · 길 열기",
      color: color(193, 177, 255),
      lines: [
        "거북이의 발판 → 토끼의 다리",
        "토끼의 스위치 → 거북이의 다리",
        "",
        "두 발판에 동시에 서거나",
        "두 스위치를 차례로 켜면",
        "달빛 문이 열려요.",
        "",
        "한 사람만 앞서가면 안 돼요.",
      ],
    },
  ];

  for (const card of cards) {
    fill(5, 14, 22, 170);
    rect(card.x, 157, 234, 295, 18);
    fill(card.color);
    textSize(14);
    textStyle(BOLD);
    text(card.title, card.x + 22, 178);
    textStyle(NORMAL);
    fill(215, 229, 228, 218);
    textSize(13);
    let y = 216;
    for (const line of card.lines) {
      text(line, card.x + 22, y);
      y += 22;
    }
  }

  fill(255, 226, 168, 210);
  textSize(13);
  textAlign(LEFT, TOP);
  text("이야기", 112, 478);
  fill(218, 231, 230, 215);
  drawTextBlock(
    "경쟁하지 않는 토끼와 거북이. 한 사람이 다른 사람을 띄우고, 다른 사람이 길을 열어 주는 동안 둘은 함께 언덕 위로 올라갑니다.",
    112,
    504,
    520,
    13,
    22,
    218,
    231,
    230,
    215
  );

  fill(159, 227, 207, 210);
  textSize(12);
  text("C — 웹캠 달빛 손길 켜기 (선택)", 670, 505);
  fill(197, 210, 210, 120);
  text("마지막 제단에서 두 손을 펴면 달빛이 더 밝아져요.", 670, 526);
  text("웹캠이 없어도 게임은 끝까지 플레이할 수 있어요.", 670, 546);

  fill(255, 244, 219, 235);
  textAlign(CENTER, CENTER);
  textSize(15);
  text("Enter 함께 시작     ·     Esc 돌아가기     ·     C 웹캠", W / 2, 580);
  drawCameraBadge();
}

/* ------------------------------------------------------------
   그리기: 게임 장면
   ------------------------------------------------------------ */

function drawGameScene() {
  const shake = screenShake > 0.2 ? screenShake : 0;
  push();
  translate(random(-shake, shake), random(-shake, shake));

  drawStageBackground();
  drawStageScenery();
  drawPlatforms();
  drawStageWorld();
  drawCharacters();
  drawParticlesAndTexts();

  pop();

  if (state === "playing" || state === "clear") {
    drawHUD();
    if (state === "playing" && introTimer > 0) drawIntroCard();
  }
  if (cameraOn && state === "playing") drawCameraPreview();
}

function drawStageBackground() {
  const p = stage.palette;
  drawGradient(p.top, p.mid, p.bottom);
  drawStarField(1 - stage.index * 0.08);
  if (state !== "ending") {
    drawMoon(900, 152 + stage.index * 6, 64 - stage.index * 3, 0.85, false);
  }

  drawMountainLayer(510, p.fog, 0.23, 2 + stage.index);
  drawMountainLayer(555, p.edge, 0.4, 5 + stage.index);

  if (stage.index === 2) {
    // 언덕 실루엣
    noStroke();
    fill(18, 15, 35, 220);
    beginShape();
    vertex(0, 585);
    vertex(80, 500);
    vertex(170, 548);
    vertex(280, 464);
    vertex(380, 540);
    vertex(500, 482);
    vertex(620, 548);
    vertex(760, 450);
    vertex(890, 535);
    vertex(1000, 486);
    vertex(1000, 640);
    vertex(0, 640);
    endShape(CLOSE);
  }
}

function drawStageScenery() {
  const p = stage.palette;
  if (stage.index === 0) {
    // 숲 실루엣
    noStroke();
    for (let i = 0; i < 7; i++) {
      const x = 36 + i * 148;
      const h = 160 + (i % 3) * 48;
      fill(10, 30, 32, 80 + (i % 2) * 20);
      rect(x, GROUND_Y - h, 10, h);
      ellipse(x + 5, GROUND_Y - h + 12, 72, 86);
      ellipse(x - 8, GROUND_Y - h + 42, 58, 74);
      ellipse(x + 20, GROUND_Y - h + 56, 66, 82);
    }
    for (const f of fireflies) {
      const a = 45 + Math.sin(f.phase) * 45;
      glowCircle(f.x + sin(f.phase * 0.7) * 8, f.y + cos(f.phase) * 6, f.size * 3, color(186, 244, 214, a));
      fill(220, 255, 235, a + 50);
      circle(f.x + sin(f.phase * 0.7) * 8, f.y + cos(f.phase) * 6, f.size);
    }
  }

  if (stage.index === 1) {
    // 바람 절벽
    noStroke();
    fill(17, 29, 51, 230);
    beginShape();
    vertex(0, 590);
    vertex(0, 320);
    vertex(70, 292);
    vertex(150, 360);
    vertex(230, 334);
    vertex(320, 400);
    vertex(420, 384);
    vertex(520, 450);
    vertex(520, 590);
    endShape(CLOSE);
    fill(14, 24, 44, 220);
    beginShape();
    vertex(820, 590);
    vertex(820, 360);
    vertex(890, 320);
    vertex(950, 380);
    vertex(1000, 350);
    vertex(1000, 590);
    endShape(CLOSE);

    for (let i = 0; i < 6; i++) {
      const y = 150 + i * 52 + sin(clock * 0.8 + i) * 10;
      const x = (clock * (34 + i * 9)) % (W + 220) - 110;
      stroke(157, 199, 231, 30 + i * 4);
      strokeWeight(1.2);
      line(x, y, x + 150, y - 8);
      noStroke();
    }
  }

  if (stage.index === 2) {
    // 달빛 언덕의 빛가루
    for (let i = 0; i < 26; i++) {
      const x = (i * 167 + clock * (8 + i % 4) * 6) % W;
      const y = 120 + ((i * 89) % 400);
      const a = 20 + Math.sin(clock + i) * 16;
      glowCircle(x, y, 5, color(255, 226, 168, a));
      fill(255, 238, 190, a + 16);
      circle(x, y, 1.6);
    }
  }
}

function drawPlatforms() {
  const p = stage.palette;
  const topCol = color(p.groundTop);
  topCol.setAlpha(220);
  for (const s of stage.platforms) {
    if (s.active === false) {
      if (s.bridge) drawBridgeGhost(s);
      continue;
    }
    fill(p.edge);
    rect(s.x, s.y, s.w, s.h, 2);
    fill(p.ground);
    rect(s.x, s.y, s.w, Math.max(0, s.h - 9), 2);
    fill(topCol);
    rect(s.x, s.y, s.w, 6, 2);
    fill(255, 244, 210, 26);
    rect(s.x + 4, s.y + 9, Math.max(0, s.w - 8), 2, 2);

    // platform texture
    fill(0, 0, 0, 42);
    for (let x = s.x + 40; x < s.x + s.w - 20; x += 74) {
      circle(x, s.y + 29 + (x % 3) * 3, 4);
      circle(x + 12, s.y + 39, 2.5);
    }
  }
}

function drawBridgeGhost(s) {
  const p = stage.palette;
  drawingContext.save();
  drawingContext.setLineDash([8, 8]);
  stroke(159, 227, 207, 65);
  strokeWeight(2);
  noFill();
  rect(s.x + 2, s.y + 12, s.w - 4, 4, 1);
  drawingContext.restore();
  noStroke();
  fill(159, 227, 207, 24);
  textAlign(CENTER, CENTER);
  textSize(10);
  text("거북이의 발판으로 다리가 이어져요", s.x + s.w / 2, s.y - 14);
}

function drawStageWorld() {
  if (stage.index === 0) drawStage0World();
  if (stage.index === 1) drawStage1World();
  if (stage.index === 2) drawStage2World();
}

function drawStage0World() {
  const p = stage.palette;
  drawDoor(stage.door, stage.gateOpen, 0);

  // 거북이 발판
  const plate = stage.plate;
  const active = plate.activated;
  drawGroundPlate(plate, active, color(119, 212, 167), "달빛 발판", true);
  if (!active) {
    drawHintTag(plate.x + plate.w / 2, GROUND_Y - 58, "P2 거북이가 밟아 주세요", p.accent);
  }

  // 문 앞 두 발판
  for (const gp of stage.gatePlates) {
    drawGroundPlate(gp, gp.lit, color(255, 222, 146), "함께", false);
  }
  if (!stage.gateOpen) {
    const y = GROUND_Y - 92;
    drawHintTag(770, y, "두 발판에 함께 서기", p.accent, stage.gateProgress);
  }

  // 작은 숲길 표지
  noStroke();
  fill(255, 244, 210, 80);
  textAlign(LEFT, CENTER);
  textSize(10);
  text("숲길 · 달빛이 흐르는 길", 28, 552);

  // 달빛 씨앗 표시(스토리용)
  drawSeedIcon(560, 551, 0.7);
}

function drawStage1World() {
  const p = stage.palette;
  drawDoor(stage.door, stage.bridgeActive, 1);
  drawSwitch(stage.switch, 1.15);
  drawPads();

  if (!stage.switch.active) {
    drawHintTag(stage.switch.x, stage.switch.y + 78, "두 발판에 함께 선 뒤, 한 명이 점프!", p.accent);
  } else {
    fill(158, 220, 239, 140);
    textAlign(CENTER, CENTER);
    textSize(11);
    text("다리가 내려왔어요 · 함께 건너가요", 660, 548);
  }

  fill(255, 244, 210, 80);
  textAlign(LEFT, CENTER);
  textSize(10);
  text("바람 절벽 · 서로의 숨을 맞추는 곳", 28, 552);
  drawSeedIcon(610, 551, 0.7);
}

function drawStage2World() {
  const p = stage.palette;

  // 마지막 달빛 문
  drawMoonGate(stage.door, stage.gateOpen, stage.gateGlow);

  // 제단
  const altar = stage.altar;
  const seedY = altar.seedY - (stage.gateOpen ? 18 + Math.sin(clock * 1.6) * 4 : 0);
  drawAltar(altar, seedY);

  // 스위치와 발판은 플레이 중에만 보여 줍니다.
  if (state !== "ending") {
    stage.switches.forEach((sw) => drawSwitch(sw, 1.35));
    drawPads();
  }

  // 안내
  if (state === "playing") {
    if (!stage.gateOpen) {
      const left = stage.switches[0].active;
      const right = stage.switches[1].active;
      if (!left && !right) {
        drawHintTag(500, 544, "두 발판에 함께 서서 서로를 띄워요", p.accent);
      } else if (!left) {
        drawHintTag(500, 544, "이제 거북이가 토끼를 띄워 왼쪽 스위치로!", p.accent);
      } else if (!right) {
        drawHintTag(500, 544, "이제 토끼가 거북이를 띄워 오른쪽 스위치로!", p.accent);
      }
    } else {
      drawHintTag(500, 544, "제단 앞에 함께 서서 두 사람 모두 점프!", p.accent);
    }
  }

  fill(255, 244, 210, 80);
  textAlign(LEFT, CENTER);
  textSize(10);
  text("달빛 언덕 · 마지막 제단", 28, 552);
}

function drawDoor(door, open, index) {
  const p = stage.palette;
  const pulse = 0.6 + Math.sin(clock * 2) * 0.12;

  // 빛기둥
  if (open) {
    noStroke();
    for (let i = 0; i < 5; i++) {
      fill(255, 226, 168, (16 - i * 2) * (0.8 + pulse * 0.2));
      ellipse(door.x + door.w / 2, door.y + door.h / 2, door.w * (1.2 + i * 0.35), door.h * (1.05 + i * 0.09));
    }
  }

  fill(10, 22, 29, 220);
  rect(door.x - 10, door.y - 10, door.w + 20, door.h + 10, 36);
  fill(open ? color(255, 226, 168, 170) : color(48, 67, 74, 230));
  rect(door.x, door.y, door.w, door.h, 32);
  fill(open ? color(255, 241, 196, 240) : color(21, 38, 43, 240));
  rect(door.x + 10, door.y + 12, door.w - 20, door.h - 14, 26);
  fill(2, 14, 17, open ? 70 : 255);
  rect(door.x + 16, door.y + 20, door.w - 32, door.h - 22, 22);

  // arch highlight
  noFill();
  stroke(open ? color(255, 230, 170, 210) : color(119, 167, 165, 90));
  strokeWeight(2);
  arc(door.x + door.w / 2, door.y + 34, door.w - 8, 66, PI, TWO_PI);
  noStroke();

  if (open) {
    fill(255, 248, 215, 235);
    textAlign(CENTER, CENTER);
    textSize(11);
    text("함께", door.x + door.w / 2, door.y + door.h - 35);
    addDoorSparkle(door, pulse);
  } else {
    fill(175, 205, 199, 110);
    textAlign(CENTER, CENTER);
    textSize(10);
    text("달빛 문", door.x + door.w / 2, door.y + door.h - 31);
  }
}

function addDoorSparkle(door, pulse) {
  for (let i = 0; i < 4; i++) {
    const a = clock * 0.5 + i * 1.7;
    const x = door.x + door.w / 2 + cos(a) * (door.w * 0.65);
    const y = door.y + door.h / 2 + sin(a * 1.2) * (door.h * 0.4);
    fill(255, 245, 203, 100 + pulse * 80);
    circle(x, y, 2 + pulse * 2);
  }
}

function drawGroundPlate(plate, active, col, label, turtleOnly) {
  const cx = plate.x + plate.w / 2;
  const y = GROUND_Y - 7;
  noStroke();
  fill(active ? color(red(col), green(col), blue(col), 56) : color(255, 255, 255, 14));
  rect(plate.x, y - 4, plate.w, 14, 8);

  if (active) {
    glowCircle(cx, y, 30, color(red(col), green(col), blue(col), 80));
  }
  fill(active ? col : color(119, 142, 141, 190));
  rect(plate.x + 8, y - 2, plate.w - 16, 7, 4);

  // 달빛 문양
  fill(active ? color(255, 249, 220, 235) : color(111, 139, 137, 150));
  circle(cx, y + 1, 5);

  if (label) {
    fill(active ? color(red(col), green(col), blue(col), 230) : color(173, 197, 191, 120));
    textAlign(CENTER, BOTTOM);
    textSize(9);
    if (turtleOnly) {
      text("거북이 " + label, cx, GROUND_Y - 16);
    } else {
      text(label, cx, GROUND_Y - 16);
    }
  }
}

function drawSwitch(sw, scaleFactor) {
  const active = sw.active;
  const pulse = 0.7 + Math.sin(clock * 2.2 + sw.x) * 0.2;
  noStroke();

  if (active) {
    glowCircle(sw.x, sw.y, sw.r * 2.2, color(255, 226, 168, 62));
    glowCircle(sw.x, sw.y, sw.r * 1.5, color(255, 245, 205, 50));
  }

  fill(active ? color(255, 226, 168, 25) : color(159, 205, 216, 22));
  circle(sw.x, sw.y, sw.r * 2.3);

  noFill();
  stroke(active ? color(255, 235, 180, 190) : color(163, 200, 210, 120));
  strokeWeight(1.5);
  circle(sw.x, sw.y, sw.r * 2);
  arc(sw.x, sw.y, sw.r * 2.6, sw.r * 2.6, clock * 0.8, clock * 0.8 + 1.5);
  noStroke();

  fill(active ? color(255, 241, 195, 240) : color(98, 143, 156, 210));
  circle(sw.x, sw.y, sw.r * 1.25);
  fill(active ? color(255, 255, 235, 255) : color(196, 225, 225, 180));
  ellipse(sw.x - sw.r * 0.15, sw.y - sw.r * 0.15, sw.r * 0.45, sw.r * 0.62);

  fill(active ? color(255, 230, 164, 230) : color(116, 153, 160, 140));
  textAlign(CENTER, TOP);
  textSize(9);
  text(active ? "켜짐" : "달빛 스위치", sw.x, sw.y + sw.r + 10);
}

function drawPads() {
  if (!stage.pads) return;
  const a = stage.pads[0];
  const b = stage.pads[1];
  const both =
    rabbit &&
    turtle &&
    rabbit.padIndex !== null &&
    turtle.padIndex !== null &&
    rabbit.padIndex !== turtle.padIndex;

  // 두 발판 사이의 널뛰기 빛줄
  if (both) {
    const y = GROUND_Y - 18;
    stroke(255, 226, 168, 65);
    strokeWeight(2);
    line(a.x, y, b.x, y);
    noStroke();
    glowCircle((a.x + b.x) / 2, y, 30, color(255, 226, 168, 55));
  }

  stage.pads.forEach((pad, i) => {
    const occupied = [rabbit, turtle].some((p) => p && p.padIndex === i);
    drawPadsIcon(pad, occupied, both);
  });

  if (both) {
    const midX = (a.x + b.x) / 2;
    const pulse = 0.7 + Math.sin(clock * 4) * 0.2;
    fill(255, 230, 164, 200 * pulse);
    textAlign(CENTER, CENTER);
    textSize(11);
    text("↑ 한 명이 점프하면 다른 한 명이 떠올라요", midX, GROUND_Y - 78);
  }
}

function drawPadsIcon(pad, occupied, both) {
  const y = GROUND_Y - 8;
  noStroke();
  const glowA = occupied ? 60 : 24;
  glowCircle(pad.x, y, pad.w * 0.48, color(255, 226, 168, glowA));
  fill(occupied ? color(255, 226, 168, 38) : color(159, 227, 207, 18));
  rect(pad.x - pad.w / 2, y - 4, pad.w, 12, 8);
  fill(occupied ? color(255, 232, 176, 210) : color(113, 150, 148, 160));
  rect(pad.x - pad.w / 2 + 10, y - 1, pad.w - 20, 5, 3);

  fill(occupied ? color(255, 239, 188, 225) : color(159, 197, 193, 125));
  textAlign(CENTER, BOTTOM);
  textSize(9);
  text(occupied ? "함께!" : "발판", pad.x, GROUND_Y - 19);

  if (both) {
    fill(255, 230, 164, 170 + sin(clock * 5) * 60);
    textAlign(CENTER, CENTER);
    textSize(14);
    text("↑", pad.x, GROUND_Y - 45 - sin(clock * 5) * 3);
  }
}

function drawMoonGate(door, open, glow) {
  const cx = door.x + door.w / 2;
  const p = stage.palette;

  if (open) {
    for (let i = 0; i < 6; i++) {
      fill(255, 230, 168, (13 - i) * (0.5 + glow * 0.5));
      ellipse(cx, door.y + door.h * 0.55, door.w * (1 + i * 0.22), door.h * (0.8 + i * 0.08));
    }
  }

  fill(11, 16, 28, 190);
  rect(door.x - 14, door.y - 10, door.w + 28, door.h + 10, 50);
  noFill();
  stroke(open ? color(255, 231, 171, 220) : color(130, 118, 168, 120));
  strokeWeight(3);
  arc(cx, door.y + door.h * 0.65, door.w, door.h * 1.1, PI, TWO_PI);
  noStroke();

  fill(open ? color(255, 233, 176, 195) : color(50, 44, 74, 230));
  rect(door.x, door.y + 42, door.w, door.h - 42, 18);
  fill(open ? color(255, 247, 212, 225) : color(22, 21, 40, 245));
  rect(door.x + 14, door.y + 56, door.w - 28, door.h - 65, 12);

  if (open) {
    fill(255, 249, 220, 245);
    textAlign(CENTER, CENTER);
    textSize(12);
    text("달빛 문", cx, door.y + door.h - 24);
  } else {
    fill(172, 157, 197, 150);
    textAlign(CENTER, CENTER);
    textSize(11);
    text("두 스위치가 문을 열어요", cx, door.y + door.h - 24);
  }
}

function drawAltar(altar, seedY) {
  const cx = altar.x;
  noStroke();
  fill(30, 23, 49, 230);
  rect(cx - 82, 520, 164, 70, 24);
  fill(57, 44, 79, 230);
  rect(cx - 68, 529, 136, 49, 18);
  fill(255, 226, 168, stage.gateOpen ? 70 : 25);
  ellipse(cx, 530, 130, 18);

  // 두 손의 자리
  circle(cx - 35, 554, 26);
  circle(cx + 35, 554, 26);
  fill(255, 244, 210, 80);
  textAlign(CENTER, CENTER);
  textSize(9);
  text("토끼", cx - 35, 554);
  text("거북이", cx + 35, 554);

  // 받침
  fill(255, 231, 173, stage.gateOpen ? 55 : 25);
  ellipse(cx, 523, 88, 20);

  // 씨앗 (엔딩에서는 오버레이의 상승하는 씨앗으로 이어집니다)
  if (state !== "ending") {
    if (stage.gateOpen) {
      glowCircle(cx, seedY, 44, color(255, 226, 168, 70));
      glowCircle(cx, seedY, 26, color(255, 247, 210, 70));
    }
    fill(255, 239, 185, stage.gateOpen ? 245 : 110);
    ellipse(cx, seedY, 16, 22);
    fill(255, 255, 235, stage.gateOpen ? 240 : 100);
    ellipse(cx - 3, seedY - 6, 5, 7);
  }

  if (stage.gateOpen && state === "playing") {
    const charge = stage.altar.charge;
    noFill();
    stroke(255, 226, 168, 100);
    strokeWeight(2);
    arc(cx, 531, 120, 28, PI, PI + TWO_PI * charge);
    noStroke();
    fill(255, 244, 210, 150);
    textAlign(CENTER, CENTER);
    textSize(10);
    text("두 사람이 함께 점프!", cx, 492);
  }
}

function drawSeedIcon(x, y, scaleFactor) {
  push();
  translate(x, y + sin(clock * 1.5 + x) * 3);
  scale(scaleFactor);
  glowCircle(0, 0, 18, color(255, 226, 168, 55));
  fill(255, 239, 185, 190);
  ellipse(0, 0, 11, 15);
  fill(255, 255, 236, 160);
  ellipse(-2, -4, 3, 5);
  pop();
}

function drawHintTag(x, y, message, col, progress = 0) {
  const w = Math.max(190, textWidth(message) + 32);
  noStroke();
  fill(5, 15, 22, 185);
  rect(x - w / 2, y - 13, w, 26, 13);
  fill(red(col), green(col), blue(col), 220);
  textAlign(CENTER, CENTER);
  textSize(10.5);
  text(message, x, y - 1);

  if (progress > 0) {
    fill(red(col), green(col), blue(col), 50);
    rect(x - w / 2 + 12, y + 10, w - 24, 3, 2);
    fill(col);
    rect(x - w / 2 + 12, y + 10, (w - 24) * Math.min(1, progress), 3, 2);
  }
}

/* ------------------------------------------------------------
   캐릭터
   ------------------------------------------------------------ */

function drawCharacters() {
  const drawOrder = [...players].sort((a, b) => {
    if (a.onGround && !b.onGround) return -1;
    if (!a.onGround && b.onGround) return 1;
    return a.y - b.y;
  });
  for (const p of drawOrder) {
    if (p.respawnTimer > 0 && p.alpha <= 0.05) continue;
    push();
    translate(p.x + p.w / 2, p.y + p.h);
    if (p.alpha < 1) drawingContext.globalAlpha = p.alpha;
    if (p.id === "rabbit") {
      drawRabbitFigure(0, 0, p.facing, 1, false, p);
    } else {
      drawTurtleFigure(0, 0, p.facing, 1, false, p);
    }
    drawingContext.globalAlpha = 1;
    pop();

    if (state !== "ending") drawPlayerBadge(p);
  }
}

function drawPlayerBadge(p) {
  const x = p.x + p.w / 2;
  const y = p.y - 27;
  const isRabbit = p.id === "rabbit";
  const col = isRabbit ? color(255, 226, 168, 230) : color(159, 227, 207, 230);
  noStroke();
  fill(4, 13, 19, 185);
  rect(x - 27, y - 9, 54, 17, 8);
  fill(col);
  textAlign(CENTER, CENTER);
  textSize(9.5);
  text(`${p.short} ${p.name}`, x, y);
}

function drawRabbitFigure(x, y, facing, scaleFactor, silhouette, p) {
  const run = p ? sin(p.walkPhase) * (p.onGround ? 1 : 0.3) : 0;
  const squash = p && p.onGround ? 1 + Math.abs(run) * 0.08 : 1;
  push();
  translate(x, y);
  scale(facing * scaleFactor, scaleFactor);
  noStroke();

  // 그림자
  if (!silhouette) {
    fill(0, 0, 0, 55);
    ellipse(0, 3, 38, 9);
  }

  const fur = silhouette ? color(237, 222, 188) : color(255, 238, 207);
  const furShade = silhouette ? color(210, 194, 162) : color(239, 214, 175);
  const scarf = silhouette ? color(247, 170, 138) : color(255, 157, 129);

  if (silhouette) {
    fill(12, 27, 31, 220);
  } else {
    fill(furShade);
  }
  ellipse(-8, -8 + run * 2, 10, 15);
  ellipse(8, -8 - run * 2, 10, 15);
  fill(silhouette ? color(12, 27, 31, 220) : fur);
  ellipse(0, -19, 27 * squash, 27 / squash);
  fill(scarf);
  rect(-9, -24, 19, 6, 3);
  fill(silhouette ? color(12, 27, 31, 220) : furShade);
  ellipse(-13, -39, 9, 25);
  ellipse(-2, -41, 8, 24);
  fill(silhouette ? color(12, 27, 31, 220) : fur);
  ellipse(1, -38, 20, 20);
  fill(silhouette ? color(12, 27, 31, 220) : color(255, 249, 232));
  ellipse(2, -37, 14, 13);

  if (!silhouette) {
    fill(61, 49, 47);
    circle(-3, -40, 2.2);
    circle(7, -40, 2.2);
    fill(255, 167, 153, 190);
    circle(-8, -34, 3);
    circle(12, -34, 3);
    fill(86, 67, 60);
    ellipse(3, -34, 3, 2);
    fill(255, 255, 255, 100);
    circle(-4, -42, 0.8);
    // 목도리 끝
    fill(scarf);
    beginShape();
    vertex(-10, -23);
    vertex(-20 - Math.abs(run) * 3, -19 + run * 2);
    vertex(-11, -17);
    endShape(CLOSE);
  }
  pop();
}

function drawTurtleFigure(x, y, facing, scaleFactor, silhouette, p) {
  const run = p ? sin(p.walkPhase) * (p.onGround ? 1 : 0.4) : 0;
  push();
  translate(x, y);
  scale(facing * scaleFactor, scaleFactor);
  noStroke();

  if (!silhouette) {
    fill(0, 0, 0, 55);
    ellipse(0, 3, 42, 9);
  }

  const shell = silhouette ? color(76, 137, 110) : color(78, 145, 111);
  const shellDark = silhouette ? color(46, 101, 80) : color(47, 108, 80);
  const skin = silhouette ? color(85, 166, 135) : color(113, 195, 157);
  const scarf = silhouette ? color(157, 178, 255) : color(151, 184, 255);

  fill(skin);
  ellipse(-12, -7 + run * 2, 10, 14);
  ellipse(10, -7 - run * 2, 10, 14);
  fill(shellDark);
  ellipse(-1, -20, 33, 28);
  fill(shell);
  ellipse(-1, -22, 27, 21);
  fill(red(shellDark), green(shellDark), blue(shellDark), 150);
  ellipse(-7, -25, 10, 7);
  ellipse(7, -19, 8, 6);

  fill(skin);
  ellipse(15, -27, 16, 13);
  if (!silhouette) {
    fill(38, 51, 43);
    circle(20, -29, 2.2);
    fill(28, 45, 39);
    ellipse(24, -25, 2, 1.2);
    fill(255, 255, 255, 80);
    circle(19, -31, 0.8);
  }
  fill(scarf);
  rect(-2, -36, 18, 5, 2.5);
  if (!silhouette) {
    fill(scarf);
    beginShape();
    vertex(15, -33);
    vertex(25, -29 + run * 2);
    vertex(14, -27);
    endShape(CLOSE);
  }
  pop();
}

function drawSeesawSilhouette(x, y, width, angle) {
  push();
  translate(x, y);
  rotate(angle);
  noStroke();
  fill(13, 31, 34, 230);
  rect(-width / 2, -7, width, 14, 7);
  fill(255, 226, 168, 40);
  rect(-width / 2 + 16, -2, width - 32, 2, 1);
  pop();
  fill(13, 31, 34, 230);
  triangle(x - 18, y + 2, x + 18, y + 2, x, y + 30);
}

/* ------------------------------------------------------------
   HUD / 오버레이
   ------------------------------------------------------------ */

function drawHUD() {
  // 좌상단 스테이지
  noStroke();
  fill(4, 12, 18, 150);
  rect(18, 16, 334, 51, 14);
  fill(stage.palette.accent);
  textAlign(LEFT, CENTER);
  textSize(10);
  text(stage.kicker, 34, 34);
  fill(255, 245, 220, 235);
  textSize(19);
  text(stage.name, 34, 53);
  textAlign(RIGHT, CENTER);
  fill(255, 245, 220, 120);
  textSize(11);
  text(`${stageIndex + 1} / 3`, 332, 42);

  // 우상단 키 안내
  fill(4, 12, 18, 145);
  rect(676, 16, 306, 51, 14);
  fill(255, 226, 168, 220);
  textAlign(LEFT, CENTER);
  textSize(10);
  text("P1 토끼", 692, 33);
  fill(255, 245, 220, 140);
  textSize(10.5);
  text("A D 이동 · W 점프", 692, 51);
  fill(159, 227, 207, 220);
  textSize(10);
  text("P2 거북이", 838, 33);
  fill(255, 245, 220, 140);
  textSize(10.5);
  text("← → 이동 · ↑ 점프", 838, 51);
  fill(255, 255, 255, 24);
  rect(822, 29, 1, 25);

  // 하단 힌트
  const hint = getHint();
  fill(4, 12, 18, 165);
  rect(16, 604, W - 32, 25, 12);
  fill(235, 238, 224, 175);
  textAlign(LEFT, CENTER);
  textSize(10.5);
  text(hint, 32, 617);
  textAlign(RIGHT, CENTER);
  fill(255, 245, 220, 85);
  text("Esc 일시정지 · R 다시하기 · M 소리", W - 32, 617);

  // 진행 점
  for (let i = 0; i < 3; i++) {
    fill(i <= stageIndex ? stage.palette.accent : color(255, 255, 255, 35));
    circle(474 + i * 14, 42, i === stageIndex ? 6 : 4);
  }

  // 달빛 씨앗 잔량
  drawSeedIcon(502, 42, 0.55);
}

function getHint() {
  if (stage.index === 0) {
    if (!stage.plate.activated) return "P2 거북이 — 왼쪽의 달빛 발판을 밟아 다리를 이어 주세요.";
    if (!stage.gateOpen) return "두 사람 — 문 앞의 두 발판에 동시에 서서 달빛 문을 여세요.";
    return "달빛 문이 열렸어요. 토끼와 거북이가 함께 문으로 들어가세요.";
  }
  if (stage.index === 1) {
    if (!stage.switch.active) return "두 발판 위에 함께 선 뒤, 한 사람이 점프해 다른 사람을 높이 띄우세요.";
    return "다리가 이어졌어요. 두 사람이 함께 오른쪽 달빛 문으로 건너가세요.";
  }
  if (stage.index === 2) {
    if (!stage.gateOpen) {
      const done = stage.switches.filter((s) => s.active).length;
      if (done === 0) return "발판에 함께 서서 서로를 번갈아 띄워요. 먼저 높은 스위치 두 개를 켜세요.";
      return `달빛 스위치 ${done} / 2 — 남은 쪽도 서로의 힘으로 켜 주세요.`;
    }
    return "제단 앞에 함께 서서 두 사람 모두 점프하면 달빛 씨앗이 하늘로 올라가요.";
  }
  return "";
}

function drawIntroCard() {
  const alpha = Math.min(1, introTimer * 2);
  fill(4, 12, 18, 210 * alpha);
  rect(166, 176, 668, 220, 26);
  stroke(255, 226, 168, 45 * alpha);
  noFill();
  rect(167, 177, 666, 218, 26);
  noStroke();

  fill(255, 226, 168, 220 * alpha);
  textAlign(CENTER, CENTER);
  textSize(11);
  text(stage.kicker, W / 2, 218);
  fill(255, 246, 224, 245 * alpha);
  textSize(41);
  textStyle(BOLD);
  text(stage.name, W / 2, 266);
  textStyle(NORMAL);
  fill(211, 227, 225, 220 * alpha);
  textSize(14);
  text(stage.subtitle, W / 2, 312);
  fill(159, 227, 207, 200 * alpha);
  textSize(11);
  text("Enter — 준비 완료", W / 2, 360);
}

function drawPauseOverlay() {
  fill(2, 7, 12, 170);
  rect(0, 0, W, H);
  fill(255, 246, 224, 245);
  textAlign(CENTER, CENTER);
  textSize(30);
  text("잠시, 숨을 고르기", W / 2, 264);
  fill(211, 227, 225, 190);
  textSize(13);
  text("Esc — 계속하기     ·     R — 이 스테이지 다시하기", W / 2, 320);
  fill(255, 226, 168, 210);
  textSize(12);
  text("두 사람 모두 준비되면 다시 함께해요.", W / 2, 355);
}

function drawClearOverlay() {
  const t = Math.min(1, clearTimer * 1.8);
  fill(4, 12, 18, 210 * t);
  rect(0, 0, W, H);

  fill(255, 226, 168, 220 * t);
  textAlign(CENTER, CENTER);
  textSize(12);
  text(stage.kicker + "  완료", W / 2, 240);
  fill(255, 247, 222, 245 * t);
  textSize(38);
  textStyle(BOLD);
  text("둘이 함께 길을 열었어요", W / 2, 291);
  textStyle(NORMAL);
  fill(211, 227, 225, 220 * t);
  textSize(15);
  text(stageIndex < 2 ? "다음 언덕으로 함께 올라가요." : "달빛 씨앗이 빛나기 시작합니다.", W / 2, 342);
  fill(159, 227, 207, 180 * t);
  textSize(11);
  text("Enter — 다음 장면", W / 2, 392);
}

function drawEndingOverlay() {
  const t = endingTimer;
  fill(3, 7, 14, Math.min(0.72, t * 0.16));
  rect(0, 0, W, H);

  const cx = 500;
  const seedStart = 470;
  const seedY = lerp(seedStart, 92, Math.min(1, t / 5.4));
  const glow = Math.min(1, t / 3.8);

  // 빛기둥
  for (let i = 0; i < 8; i++) {
    fill(255, 228, 166, (10 - i) * glow * 0.8);
    ellipse(cx, 420, 20 + i * 18, 330 + i * 40);
  }
  glowCircle(cx, seedY, 55 + glow * 60, color(255, 230, 168, 80 * glow));
  fill(255, 244, 206, 240);
  ellipse(cx, seedY, 16, 22);
  fill(255, 255, 242, 240);
  ellipse(cx - 3, seedY - 6, 5, 7);

  // 달
  const moonA = 0.4 + endingMoonGlow * 0.6;
  drawMoon(900, 158, 84 + endingMoonGlow * 18, moonA, false);

  noStroke();
  fill(3, 9, 15, 175);
  rect(250, 32, 500, 72, 18);
  fill(255, 246, 220, 235);
  textAlign(CENTER, CENTER);
  textSize(18);
  if (t < 2.3) {
    text("두 사람의 손길이 달빛 씨앗을 감쌉니다.", cx, 57);
  } else if (t < 4.7) {
    text("씨앗이 하늘로 올라갑니다.", cx, 57);
  } else {
    text("마을이 다시 밝아집니다.", cx, 57);
  }
  fill(255, 230, 168, 145);
  textSize(9.5);
  text("Enter — 이야기 마치기", cx, 84);
}

/* ------------------------------------------------------------
   성공 화면
   ------------------------------------------------------------ */

function drawSuccess() {
  drawGradient("#081021", "#24344a", "#b88976");
  drawStarField(0.5);
  drawMoon(944, 126, 54, 0.92, true);

  // 새벽 언덕
  noStroke();
  fill(34, 45, 57, 235);
  beginShape();
  vertex(0, 520);
  vertex(180, 474);
  vertex(340, 528);
  vertex(500, 456);
  vertex(670, 520);
  vertex(840, 458);
  vertex(1000, 510);
  vertex(1000, 640);
  vertex(0, 640);
  endShape(CLOSE);
  fill(18, 27, 35, 250);
  ellipse(500, 600, 920, 120);

  drawRabbitFigure(438, 545, 1, 1.05, false, null);
  drawTurtleFigure(560, 548, -1, 1.05, false, null);
  drawSeedIcon(500, 458, 1.1);

  fill(5, 11, 18, 155);
  rect(103, 42, 794, 358, 26);
  stroke(255, 230, 168, 55);
  noFill();
  rect(104, 43, 792, 356, 26);
  noStroke();

  fill(255, 230, 168, 220);
  textAlign(CENTER, CENTER);
  textSize(11);
  text("EPILOGUE · 달빛 언덕", W / 2, 82);
  fill(255, 247, 222, 245);
  textSize(40);
  textStyle(BOLD);
  text("달빛이 돌아왔어요", W / 2, 128);
  textStyle(NORMAL);

  fill(214, 229, 227, 220);
  textSize(14);
  text("토끼와 거북이는 서로의 힘을 빌려 씨앗을 하늘에 돌려놓았습니다.", W / 2, 173);

  fill(7, 18, 25, 175);
  rect(156, 201, 688, 80, 16);
  rect(156, 293, 688, 80, 16);
  fill(255, 226, 168, 225);
  textAlign(LEFT, CENTER);
  textSize(13);
  text("토끼", 184, 222);
  fill(255, 246, 220, 235);
  textSize(15);
  text("“네가 나를 띄워 줘서 여기까지 왔어.”", 184, 251);
  fill(159, 227, 207, 225);
  textSize(13);
  text("거북이", 184, 314);
  fill(255, 246, 220, 235);
  textSize(15);
  text("“나도 네가 길을 열어 줘서 올라올 수 있었어.”", 184, 343);

  fill(255, 242, 214, 190);
  textAlign(CENTER, CENTER);
  textSize(12);
  text("누가 더 빠른지가 아니라, 서로의 힘으로 함께 도착한 이야기.", W / 2, 395);
  fill(211, 227, 225, 125);
  textSize(10);
  const timeText = finishedTime > 0 ? `함께 걸은 시간 ${formatTime(finishedTime)} · 다시 시도 ${restarts}회` : "";
  text(timeText, W / 2, 420);

  fill(255, 226, 168, 225);
  textSize(15);
  text("Enter / 클릭 — 처음부터 다시 함께하기", W / 2, 478);
  fill(205, 220, 219, 100);
  textSize(10);
  text("서로를 띄우는 법 · 2인 협력 퍼즐 · p5.js + ml5.js", W / 2, 618);
}

/* ------------------------------------------------------------
   효과 / 사운드
   ------------------------------------------------------------ */

function addBurst(x, y, col, count, power) {
  const c = color(col);
  for (let i = 0; i < count; i++) {
    const a = random(TWO_PI);
    const v = random(power * 0.35, power);
    addParticle(x, y, c, {
      vx: cos(a) * v,
      vy: sin(a) * v - 25,
      life: random(0.55, 1.25),
      size: random(1.5, 4.2),
    });
  }
  for (let i = 0; i < 2; i++) {
    particles.push({
      kind: "ring",
      x,
      y,
      life: 0.55 + i * 0.18,
      maxLife: 0.55 + i * 0.18,
      size: 18 + i * 10,
      col: c,
    });
  }
}

function addParticle(x, y, col, opts) {
  const c = color(col);
  particles.push({
    kind: "dot",
    x,
    y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    life: opts.life ?? 0.7,
    maxLife: opts.life ?? 0.7,
    size: opts.size ?? 2,
    col: c,
  });
}

function spawnDust(x, y, count) {
  for (let i = 0; i < count; i++) {
    addParticle(x + random(-16, 16), y - 2, stage.palette.soft, {
      vx: random(-50, 50),
      vy: random(-35, -8),
      life: random(0.28, 0.5),
      size: random(1.2, 2.6),
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    if (p.kind === "dot") {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
      p.vx *= 0.98;
    }
  }
  for (let i = floatTexts.length - 1; i >= 0; i--) {
    const f = floatTexts[i];
    f.life -= dt;
    f.y -= 24 * dt;
    if (f.life <= 0) floatTexts.splice(i, 1);
  }
}

function drawParticlesAndTexts() {
  for (const p of particles) {
    const alpha = Math.min(1, p.life / (p.maxLife * 0.55));
    if (p.kind === "ring") {
      noFill();
      stroke(red(p.col), green(p.col), blue(p.col), 150 * alpha);
      strokeWeight(2);
      circle(p.x, p.y, p.size + (1 - p.life / p.maxLife) * 46);
      noStroke();
    } else {
      noStroke();
      fill(red(p.col), green(p.col), blue(p.col), 230 * alpha);
      circle(p.x, p.y, p.size);
    }
  }
  for (const f of floatTexts) {
    const alpha = Math.min(1, f.life * 2.5);
    fill(red(f.col), green(f.col), blue(f.col), 240 * alpha);
    textAlign(CENTER, CENTER);
    textSize(13);
    textStyle(BOLD);
    text(f.text, f.x, f.y);
    textStyle(NORMAL);
  }
}

function addFloatText(x, y, message, col) {
  floatTexts.push({ x, y, text: message, col: color(col), life: 1.4, maxLife: 1.4 });
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ------------------------------------------------------------
   사운드
   ------------------------------------------------------------ */

function ensureAudio() {
  if (!soundOn) return;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}

function toggleSound() {
  soundOn = !soundOn;
  if (soundOn) {
    ensureAudio();
    playSound("tick");
  }
}

function tone(freq, duration, when = 0, volume = 0.028, type = "sine") {
  if (!soundOn) return;
  ensureAudio();
  if (!audioCtx) return;
  const t = audioCtx.currentTime + when;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

function playSound(name) {
  if (!soundOn) return;
  if (name === "jump") {
    tone(420, 0.12, 0, 0.022, "triangle");
  } else if (name === "launch") {
    tone(225, 0.24, 0, 0.035, "sine");
    tone(380, 0.2, 0.04, 0.025, "triangle");
    tone(570, 0.18, 0.09, 0.02, "sine");
  } else if (name === "plate") {
    tone(392, 0.2, 0, 0.03, "triangle");
    tone(523, 0.26, 0.08, 0.026, "sine");
  } else if (name === "switch") {
    tone(660, 0.22, 0, 0.03, "sine");
    tone(880, 0.3, 0.06, 0.022, "sine");
  } else if (name === "door") {
    tone(523, 0.3, 0, 0.026, "sine");
    tone(659, 0.35, 0.09, 0.024, "sine");
    tone(784, 0.45, 0.18, 0.022, "sine");
  } else if (name === "fall") {
    tone(180, 0.22, 0, 0.02, "sine");
    tone(120, 0.25, 0.1, 0.018, "sine");
  } else if (name === "stage") {
    tone(392, 0.16, 0, 0.018, "sine");
    tone(523, 0.22, 0.08, 0.02, "sine");
  } else if (name === "start") {
    tone(330, 0.2, 0, 0.02, "sine");
    tone(440, 0.24, 0.08, 0.02, "sine");
    tone(660, 0.4, 0.18, 0.022, "sine");
  } else if (name === "clear") {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.38, i * 0.1, 0.024, "sine"));
  } else if (name === "final") {
    [523, 659, 784, 987, 1046].forEach((f, i) => tone(f, 0.5, i * 0.12, 0.022, "sine"));
  } else if (name === "tick") {
    tone(660, 0.1, 0, 0.02, "sine");
  }
}

function playSuccessMelody() {
  if (!soundOn) return;
  const notes = [523, 659, 784, 1046, 1318];
  notes.forEach((n, i) => {
    tone(n, 0.8, 0.4 + i * 0.22, 0.022, "sine");
    tone(n / 2, 0.9, 0.4 + i * 0.22, 0.012, "triangle");
  });
}

/* ------------------------------------------------------------
   ml5.js — 웹캠 손 인식 (선택)
   ------------------------------------------------------------ */

function toggleCamera() {
  if (cameraOn) {
    stopCameraIfNeeded();
    cameraStatus = "off";
    return;
  }

  ensureAudio();
  cameraOn = true;
  cameraStatus = "requesting";
  cameraError = "";
  detectedHands = [];
  handPoseReady = false;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraStatus = "error";
    cameraError = "이 브라우저에서는 웹캠을 사용할 수 없습니다.";
    return;
  }

  // 먼저 권한을 확인해, 거부되었을 때 p5의 카메라 오류가 게임을 방해하지 않게 합니다.
  navigator.mediaDevices
    .getUserMedia({ video: true, audio: false })
    .then((stream) => {
      stream.getTracks().forEach((track) => track.stop());
      if (!cameraOn) return;
      cameraStatus = "loading";
      try {
        video = createCapture(VIDEO, { flipped: true });
        video.size(220, 165);
        video.hide();

        if (typeof ml5 !== "undefined" && ml5.handPose) {
          handPose = ml5.handPose({ maxHands: 2, flipped: true }, () => {
            if (!cameraOn || !handPose) return;
            handPoseReady = true;
            cameraStatus = "ready";
            handPose.detectStart(video, (hands) => {
              detectedHands = hands || [];
            });
          });
        } else {
          cameraStatus = "no-ml5";
        }
      } catch (err) {
        cameraStatus = "error";
        cameraError = String(err);
      }
    })
    .catch((err) => {
      cameraOn = true;
      cameraStatus = "error";
      cameraError = String(err);
    });
}

function stopCameraIfNeeded() {
  cameraOn = false;
  handPoseReady = false;
  detectedHands = [];
  handWarmth = 0;
  if (handPose && handPose.detectStop) {
    try {
      handPose.detectStop();
    } catch (e) {
      // ignore
    }
  }
  handPose = null;
  if (video) {
    try {
      const stream = video.elt && video.elt.srcObject;
      if (stream) stream.getTracks().forEach((t) => t.stop());
      video.remove();
    } catch (e) {
      // ignore
    }
    video = null;
  }
  cameraStatus = "off";
}

function updateHandWarmth(dt) {
  if (!cameraOn || !handPoseReady) return;
  if (detectedHands.length >= 2) {
    handWarmth = Math.min(1, handWarmth + dt * 0.55);
  } else {
    handWarmth = Math.max(0, handWarmth - dt * 0.35);
  }
  if (handWarmth > 0.45 && state === "playing" && stage && stage.index === 2) {
    if (random() < 0.22) {
      addParticle(random(430, 570), random(410, 560), "#ffe6a8", {
        vx: random(-12, 12),
        vy: random(-55, -20),
        life: random(0.6, 1.2),
        size: random(1, 2.5),
      });
    }
  }
}

function drawCameraBadge() {
  fill(255, 230, 168, 115);
  textAlign(RIGHT, CENTER);
  textSize(10);
  if (!cameraOn) {
    text("C — 웹캠 손 인식 (선택)", W - 28, H - 18);
    return;
  }
  let label = "웹캠 · 모델 준비 중";
  if (cameraStatus === "requesting") label = "웹캠 · 권한을 기다리는 중";
  if (cameraStatus === "ready") label = `웹캠 · ml5 손 ${detectedHands.length}개`;
  if (cameraStatus === "no-ml5") label = "웹캠 · ml5를 찾지 못했어요";
  if (cameraStatus === "error") label = "웹캠 · 권한/카메라 오류";
  text(label + "  (C로 끄기)", W - 28, H - 18);
}

function drawCameraPreview() {
  if (!cameraOn) return;
  const pw = 150;
  const ph = 112;
  const x = W - pw - 24;
  const y = H - ph - 46;
  push();
  noStroke();
  fill(4, 12, 18, 200);
  rect(x - 6, y - 22, pw + 12, ph + 34, 12);
  if (video && video.elt && video.elt.readyState >= 2) {
    drawingContext.save();
    drawingContext.beginPath();
    drawingContext.roundRect(x, y, pw, ph, 8);
    drawingContext.clip();
    image(video, x, y, pw, ph);
    drawingContext.restore();
  } else {
    fill(16, 30, 38);
    rect(x, y, pw, ph, 8);
    fill(176, 203, 199, 150);
    textAlign(CENTER, CENTER);
    textSize(10);
    text(cameraStatus === "error" ? "웹캠을 열 수 없어요" : "카메라 준비 중…", x + pw / 2, y + ph / 2);
  }

  fill(255, 230, 168, 180);
  textAlign(LEFT, CENTER);
  textSize(8.5);
  let label = "ml5 · 손 인식";
  if (cameraStatus === "ready") label = `ml5 · 손 ${detectedHands.length}개`;
  if (cameraStatus === "no-ml5") label = "ml5 없음";
  if (cameraStatus === "error") label = "카메라 오류";
  text(label, x, y - 10);
  if (handWarmth > 0.2) {
    fill(159, 227, 207, 210);
    textAlign(RIGHT, CENTER);
    text("달빛 온기", x + pw, y - 10);
    fill(255, 230, 168, 45);
    rect(x, y + ph + 5, pw, 4, 2);
    fill(255, 230, 168, 220);
    rect(x, y + ph + 5, pw * handWarmth, 4, 2);
  }
  pop();
}

/* ------------------------------------------------------------
   공통 그리기 도우미
   ------------------------------------------------------------ */

function drawGradient(c1, c2, c3) {
  const ctx = drawingContext;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, c1);
  g.addColorStop(0.58, c2);
  g.addColorStop(1, c3);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawStarField(brightness = 1) {
  noStroke();
  for (const s of stars) {
    const tw = 0.45 + Math.sin(clock * s.speed + s.phase) * 0.35;
    fill(235, 242, 255, 160 * tw * brightness);
    circle(s.x, s.y, s.r);
  }
}

function drawMoon(x, y, r, alpha = 1, craters = false) {
  push();
  glowCircle(x, y, r * 2.7, color(255, 226, 168, 22 * alpha));
  glowCircle(x, y, r * 1.8, color(255, 235, 190, 30 * alpha));
  noStroke();
  fill(255, 235, 181, 255 * alpha);
  circle(x, y, r * 2);
  fill(255, 247, 213, 230 * alpha);
  circle(x - r * 0.16, y - r * 0.12, r * 1.78);
  if (craters) {
    fill(245, 219, 159, 70 * alpha);
    circle(x + r * 0.32, y - r * 0.14, r * 0.22);
    circle(x + r * 0.12, y + r * 0.35, r * 0.14);
    circle(x - r * 0.32, y + r * 0.18, r * 0.1);
  }
  pop();
}

function drawMountainLayer(baseY, col, alpha, seedOffset) {
  const c = color(col);
  c.setAlpha(alpha * 255);
  fill(c);
  noStroke();
  beginShape();
  vertex(0, H);
  vertex(0, baseY + 34);
  let x = 0;
  while (x <= W) {
    const n = 86 + ((x / 3 + seedOffset * 91) % 180);
    vertex(x, baseY + 20 - n * 0.34);
    x += 86 + ((x + seedOffset * 33) % 62);
  }
  vertex(W, baseY + 34);
  vertex(W, H);
  endShape(CLOSE);
}

function glowCircle(x, y, r, col) {
  noStroke();
  const c = color(col);
  for (let i = 4; i >= 1; i--) {
    fill(red(c), green(c), blue(c), (alpha(c) / 255) * (i / 4) * 0.16);
    circle(x, y, r * (1 + i * 0.36));
  }
}

function drawTextBlock(textValue, x, y, maxW, size, leading, r, g, b, a) {
  textSize(size);
  textAlign(LEFT, TOP);
  fill(r, g, b, a);
  const paragraphs = textValue.split("\n");
  let yy = y;
  for (const para of paragraphs) {
    if (para.trim() === "") {
      yy += leading * 0.7;
      continue;
    }
    const words = para.split(" ");
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (textWidth(test) > maxW && line) {
        text(line, x, yy);
        yy += leading;
        line = word;
      } else {
        line = test;
      }
    }
    if (line) {
      text(line, x, yy);
      yy += leading;
    }
  }
  return yy;
}

function approach(value, target, amount) {
  if (value < target) return Math.min(target, value + amount);
  if (value > target) return Math.max(target, value - amount);
  return target;
}

/* ------------------------------------------------------------
   마우스 / 기본 브라우저 동작
   ------------------------------------------------------------ */

function mousePressed() {
  if (state === "title" || state === "howto") {
    if (state === "howto") state = "title";
    else startGame();
  } else if (state === "success") {
    resetToTitle();
  } else if (state === "playing") {
    if (paused) paused = false;
  }
  return false;
}

window.addEventListener("keydown", (e) => {
  const blocked = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Enter"];
  if (blocked.includes(e.key)) e.preventDefault();
});

window.addEventListener("blur", () => {
  if (state === "playing") paused = true;
});
