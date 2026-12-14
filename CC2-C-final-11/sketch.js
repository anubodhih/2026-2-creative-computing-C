/* =====================================================================
   시리얼 던지기 — 시리얼 하나 주면 안 잡아먹지
   p5.js + ml5.js(handPose) 웹캠 2인 타이밍 게임 (교대/핫시트)

   - 캘로그풍 호랑이가 입을 벌리는 "윈도우" 안에서 손을 던지듯 휘두르면 시리얼 명중.
   - ml5 handPose 손 좌표로 던지기 제스처를 판정한다.
   - 카메라/모델이 없거나 실패하면 Space/터치로 던지는 키보드 모드로 폴백.
   ===================================================================== */

const CONFIG = {
  rounds: 4,
  readyMs: 4000, // 카메라 앞으로 이동/준비 시간
  countdownMs: 1500,
  windowMin: 2000, // 판정 윈도우(원이 줄어드는 시간) 최소
  windowMax: 5000, // 최대 (2~5초 사이 랜덤)
  resolveMs: 1500,
  suddenDeathWindowMin: 2000,
  suddenDeathWindowMax: 4000,
  maxSuddenDeathPairs: 3,
};

// 2~5초 사이 랜덤 판정 윈도우
function randomWindow() {
  return CONFIG.windowMin + Math.random() * (CONFIG.windowMax - CONFIG.windowMin);
}

// 플레이어별 테마(배경/강조색) — 턴 구분을 확실하게
const THEMES = [
  {
    name: "플레이어 1",
    accent: "#2563eb",
    top: "#e7f0ff",
    bot: "#b9d3ff",
    floor: "#7fa5e6",
    rgb: [37, 99, 235],
  },
  {
    name: "플레이어 2",
    accent: "#059669",
    top: "#e9f8f0",
    bot: "#c0ecda",
    floor: "#86cfb3",
    rgb: [5, 150, 105],
  },
];
const NEUTRAL = { top: "#fdf6ea", bot: "#ecd9b0", floor: "#cbb389", accent: "#8a5a24", rgb: [138, 90, 36] };

// 배경 색 부드러운 전환용
let curTop, curBot, curFloor, curAccent;
let turnChangeAt = -99999;
const CEREAL_COLORS = [
  [237, 66, 63],
  [246, 148, 42],
  [244, 200, 62],
  [86, 178, 84],
  [66, 133, 220],
  [155, 89, 182],
];

// ---- 입력 추상화: 손/키보드/터치 모두 이걸 통해 "던지기"를 요청 ----
const Input = {
  pending: false,
  requestThrow() { this.pending = true; },
  consume() { const v = this.pending; this.pending = false; return v; },
  clear() { this.pending = false; },
};

// ---- 게임 상태 ----
let phase = "idle"; // idle | ready | countdown | window | resolve | gameover
let phaseStart = 0;
let schedule = [];
let attemptIndex = 0;
let activePlayer = 0;
let scores = [0, 0];
let outcome = null; // 'hit' | 'miss' | null
let lastPoints = 0;
let windowMs = 800;
let sdPairs = 0;

// ---- 미디어 / 모델 ----
let video = null;
let handPose = null;
let hands = [];
let videoReady = false;
let handReady = false;
let detecting = false;
let handMode = false;
let resourcesSettled = false;
let videoSettled = false;
let modelSettled = false;

// ---- 손동작 판정 ----
let samples = [];        // {t, cx, cy, scale, detected}
let prevScore = 0;
let lastDetectedAt = -99999;
let lastThrowAt = -99999;
let lastThrowScore = 0;
let sensitivity = 5; // 5~100 스케일, 기본 5 (낮을수록 덜 예민)

// ---- 연출 ----
let flyingCereal = null;
let tigerMouth = { x: 0, y: 0, r: 30 };

// ---- DOM ----
let el = {};

// =====================================================================
// p5 기본
// =====================================================================
function setup() {
  const holder = document.getElementById("canvas-holder");
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.parent(holder);
  pixelDensity(1);
  textAlign(CENTER, CENTER);
  noStroke();

  el = {
    score: [document.getElementById("score-0"), document.getElementById("score-1")],
    pcard: [document.getElementById("pcard-0"), document.getElementById("pcard-1")],
    round: document.getElementById("round-info"),
    status: document.getElementById("status"),
    loading: document.getElementById("loadingOverlay"),
    result: document.getElementById("resultOverlay"),
    resultTitle: document.getElementById("result-title"),
    resultSub: document.getElementById("result-sub"),
    resultEmoji: document.getElementById("result-emoji"),
    mode: document.getElementById("mode-indicator"),
    handStatus: document.getElementById("hand-status"),
    camRetry: document.getElementById("camRetry"),
    turnBanner: document.getElementById("turn-banner"),
    startBtn: document.getElementById("startBtn"),
    restartBtn: document.getElementById("restartBtn"),
    againBtn: document.getElementById("againBtn"),
    skipBtn: document.getElementById("skipBtn"),
    sens: document.getElementById("sens"),
  };

  bindUI(cnv);
  sensitivity = parseFloat(el.sens.value) || 5;
  const sv = document.getElementById("sensVal");
  if (sv) sv.textContent = String(sensitivity);
  initMedia();
  curTop = color(NEUTRAL.top);
  curBot = color(NEUTRAL.bot);
  curFloor = color(NEUTRAL.floor);
  curAccent = color(NEUTRAL.accent);
  updateHud();
  setStatus("불러오는 중…");
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function draw() {
  processHand();
  updateGame();
  renderScene();
  updateHandStatus();
}

// =====================================================================
// UI 바인딩
// =====================================================================
function bindUI(cnv) {
  el.startBtn.addEventListener("click", startGame);
  el.restartBtn.addEventListener("click", startGame);
  el.againBtn.addEventListener("click", () => {
    el.result.hidden = true;
    startGame();
  });
  el.skipBtn.addEventListener("click", () => {
    skipToStart("키보드 모드 · Space / 화면 터치로 던지기");
  });
  el.sens.addEventListener("input", () => {
    sensitivity = parseFloat(el.sens.value) || 5;
    const sv = document.getElementById("sensVal");
    if (sv) sv.textContent = String(sensitivity);
  });

  // 카메라 권한 재요청: 사용자 클릭(제스처) 안에서 요청해야 프롬프트가 뜬다.
  if (el.camRetry) {
    el.camRetry.addEventListener("click", async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        stream.getTracks().forEach((t) => t.stop());
        // 권한이 허용되면 페이지를 새로고침해 p5가 카메라를 다시 잡게 한다.
        location.reload();
      } catch (e) {
        if (el.handStatus) {
          el.handStatus.className = "hand-status warn";
          el.handStatus.textContent =
            "카메라 권한이 거부됨 — 주소창의 자물쇠/사이트 설정에서 카메라를 허용하세요";
        }
      }
    });
  }

  // 화면 터치/클릭도 던지기로 인정 (폴백)
  if (cnv && cnv.elt) {
    cnv.elt.addEventListener("pointerdown", () => Input.requestThrow());
  }
}

// =====================================================================
// 미디어(카메라) + ml5 모델 초기화
// =====================================================================
function initMedia() {
  // 카메라
  try {
    video = createCapture(VIDEO, () => {
      videoReady = true;
      videoSettled = true;
      video.hide();
      tryStartDetection();
      maybeSettle();
      updateModeIndicator();
    });
    if (video && video.size) video.size(640, 480);
    if (video && video.hide) video.hide();
  } catch (e) {
    console.warn("createCapture 실패:", e);
  }
  setTimeout(() => {
    if (!videoSettled) {
      videoSettled = true;
      maybeSettle();
      updateModeIndicator();
    }
  }, 5000);

  // ml5 handPose 모델
  try {
    if (window.ml5) {
      handPose = ml5.handPose({ maxHands: 1 }, () => {
        handReady = true;
        modelSettled = true;
        tryStartDetection();
        maybeSettle();
        updateModeIndicator();
      });
    } else {
      console.warn("ml5 가 로드되지 않았습니다.");
    }
  } catch (e) {
    console.warn("handPose 생성 실패:", e);
  }
  setTimeout(() => {
    if (!modelSettled) {
      modelSettled = true;
      maybeSettle();
      updateModeIndicator();
    }
  }, 9000);
}

function tryStartDetection() {
  if (detecting || !handReady || !videoReady) return;
  if (!handPose || !video || !video.elt) return;
  try {
    handPose.detectStart(video, gotHands);
    detecting = true;
    handMode = true;
    updateModeIndicator();
  } catch (e) {
    console.warn("detectStart 실패:", e);
  }
}

function gotHands(results) {
  hands = results || [];
}

function maybeSettle() {
  if (resourcesSettled) return;
  if (videoSettled && modelSettled) {
    resourcesSettled = true;
    settleToStart();
  }
}

function settleToStart() {
  el.loading.hidden = true;
  el.startBtn.hidden = false;
  el.startBtn.textContent = "시작하기";
  updateModeIndicator();
  setStatus("시작하기를 눌러 주세요");
}

function skipToStart(msg) {
  resourcesSettled = true;
  el.loading.hidden = true;
  el.startBtn.hidden = false;
  el.startBtn.textContent = "시작하기";
  if (el.mode) el.mode.textContent = msg;
  setStatus("시작하기를 눌러 주세요");
}

function updateModeIndicator(overrideMsg) {
  if (!el.mode) return;
  if (overrideMsg) { el.mode.textContent = overrideMsg; return; }
  if (handMode) el.mode.textContent = "손 인식 ON · 웹캠";
  else if (handReady && videoReady) el.mode.textContent = "손 인식 시작 중…";
  else el.mode.textContent = "키보드 모드 · Space / 화면 터치로 던지기";
}

// 손 인식 상태를 화면에 명확히 보여주는 배지
function updateHandStatus() {
  if (!el.handStatus) return;

  // 카메라 다시 시도 버튼: 손 모드가 아닐 때만 노출
  if (el.camRetry) el.camRetry.hidden = handMode;

  let text, cls;
  const hasHand =
    hands.length > 0 && hands[0].keypoints && hands[0].keypoints.length >= 21;

  if (!handMode) {
    if (!videoReady && resourcesSettled) {
      text = "🎥 카메라 꺼짐 · 권한이 필요해요";
      cls = "hand-status warn";
    } else if (!resourcesSettled) {
      text = "🎥 카메라·모델 준비 중…";
      cls = "hand-status off";
    } else {
      text = "⌨️ 키보드 모드로 플레이 중";
      cls = "hand-status off";
    }
  } else if (phase === "window" && millis() - lastThrowAt < 380) {
    text = "🚀 던졌다!";
    cls = "hand-status boom";
  } else if (hasHand) {
    text = "✋ 손 인식 중";
    cls = "hand-status on";
  } else {
    text = "🖐️ 손을 카메라에 보여주세요";
    cls = "hand-status off";
  }

  if (el.handStatus.textContent !== text) el.handStatus.textContent = text;
  if (el.handStatus.className !== cls) el.handStatus.className = cls;
}

// =====================================================================
// 손동작 → 던지기 판정
// =====================================================================
function processHand() {
  const now = millis();

  if (!handMode) {
    samples = [];
    lastThrowScore = 0;
    return;
  }

  let kp = null;
  if (hands.length > 0 && hands[0].keypoints && hands[0].keypoints.length >= 21) {
    kp = hands[0].keypoints;
  }

  if (kp) {
    const palm = kp[9];   // 손바닥 중심
    const index = kp[5];  // 검지 뿌리
    const pinky = kp[17]; // 새끼 뿌리
    const cx = palm.x;
    const cy = palm.y;
    const scale = Math.max(1, dist(index.x, index.y, pinky.x, pinky.y));
    samples.push({ t: now, cx, cy, scale, detected: true });
    lastDetectedAt = now;
  } else {
    samples.push({ t: now, detected: false });
  }

  // 최근 600ms만 유지
  while (samples.length && now - samples[0].t > 600) samples.shift();

  // 최근 300ms의 검출 샘플로 속도 계산
  const recent = samples.filter((s) => s.detected && now - s.t <= 300);
  let score = 0;
  if (recent.length >= 4) {
    const scy = slope(recent, "cy");
    const sScale = slope(recent, "scale");
    const scaleNow = recent[recent.length - 1].scale || 1;
    const vDown = (scy * 1000) / scaleNow;   // 손 크기로 정규화한 하강 속도
    const vScale = (sScale * 1000) / scaleNow; // 손 크기 증가율(카메라로 다가옴)
    score = Math.max(0, vDown) * 1.0 + Math.max(0, vScale) * 1.6;
  }
  lastThrowScore = score;
  if (kp) prevScore = score;

  if (phase !== "window") return;

  const threshold = 5.0 / sensitivity;
  let fire = false;

  if (kp) {
    if (score > threshold) fire = true;
  } else {
    // 빠른 던지기 중 손 추적 유실은 유효 릴리스로 구제
    const lostRecently = now - lastDetectedAt < 260;
    if (lostRecently && prevScore > threshold) fire = true;
  }

  if (fire && now - lastThrowAt > 600) {
    lastThrowAt = now;
    Input.requestThrow();
  }
}

// y(또는 scale) ~ t(ms) 선형회귀 기울기
function slope(list, key) {
  const n = list.length;
  if (n < 2) return 0;
  const base = list[0].t;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const s of list) {
    const x = s.t - base;
    const y = s[key];
    sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const denom = n * sxx - sx * sx;
  if (denom === 0) return 0;
  return (n * sxy - sx * sy) / denom;
}

// =====================================================================
// 게임 진행 (상태 머신)
// =====================================================================
function startGame() {
  el.result.hidden = true;
  el.loading.hidden = true;
  el.startBtn.hidden = true;
  el.restartBtn.hidden = false;

  scores = [0, 0];
  attemptIndex = 0;
  activePlayer = 0;
  outcome = null;
  sdPairs = 0;
  flyingCereal = null;

  schedule = [];
  for (let r = 0; r < CONFIG.rounds; r++) {
    schedule.push({ player: 0, round: r, win: randomWindow() });
    schedule.push({ player: 1, round: r, win: randomWindow() });
  }

  startAttempt();
}

function startAttempt() {
  if (attemptIndex >= schedule.length) {
    finishOrSuddenDeath();
    return;
  }
  const a = schedule[attemptIndex];
  activePlayer = a.player;
  windowMs = a.win;
  outcome = null;
  flyingCereal = null;
  Input.clear();
  turnChangeAt = millis(); // 턴 전환 강조 연출 트리거
  setPhase("ready");
  setStatus(`${THEMES[activePlayer].name} 차례 — 카메라 앞으로 오세요!`);
  updateHud(true);
}

function advance() {
  attemptIndex++;
  if (attemptIndex >= schedule.length) {
    finishOrSuddenDeath();
    return;
  }
  startAttempt();
}

function finishOrSuddenDeath() {
  if (scores[0] === scores[1]) {
    if (sdPairs >= CONFIG.maxSuddenDeathPairs) {
      endGame(true);
      return;
    }
    sdPairs++;
    schedule.push({ player: 0, round: "SD", win: randomWindow() });
    schedule.push({ player: 1, round: "SD", win: randomWindow() });
    startAttempt();
    return;
  }
  endGame(false);
}

function updateGame() {
  const t = millis() - phaseStart;
  switch (phase) {
    case "ready":
      if (t >= CONFIG.readyMs) beginCountdown();
      break;
    case "countdown":
      if (t >= CONFIG.countdownMs) openWindow();
      break;
    case "window":
      if (Input.consume()) resolveThrow(true);
      else if (t >= windowMs) resolveThrow(false);
      break;
    case "resolve":
      if (t >= CONFIG.resolveMs) advance();
      break;
  }
  if (handMode && !detecting) tryStartDetection();
}

function setPhase(p) {
  phase = p;
  phaseStart = millis();
}

function beginCountdown() {
  setPhase("countdown");
  setStatus("긴장하세요…");
  updateHud();
}

function openWindow() {
  setPhase("window");
  Input.clear();
  setStatus("시리얼 하나 주면 안 잡아먹지!");
}

function resolveThrow(hit) {
  if (phase !== "window") return;
  const t = millis() - phaseStart;
  outcome = hit ? "hit" : "miss";
  setPhase("resolve");
  if (hit) {
    const p = constrain(t / windowMs, 0, 1);
    const pts = p >= 0.9 ? 10 : Math.max(1, Math.round(p * 10));
    lastPoints = pts;
    scores[activePlayer] += pts;
    spawnFlyingCereal();
    setStatus(pts >= 10 ? "PERFECT! +10점 🥣" : `명중! +${pts}점 🥣`);
  } else {
    lastPoints = 0;
    setStatus("놓쳤다! 호랑이가 다가온다…");
  }
  updateHud();
}

function spawnFlyingCereal() {
  flyingCereal = { t0: millis() };
}

function endGame(isDraw) {
  setPhase("gameover");
  updateHud();
  if (isDraw) {
    el.resultEmoji.textContent = "🤝";
    el.resultTitle.textContent = "무승부!";
    el.resultSub.textContent = `최종 점수 ${scores[0]} : ${scores[1]}`;
  } else {
    const w = scores[0] > scores[1] ? 0 : 1;
    el.resultEmoji.textContent = "🎉";
    el.resultTitle.textContent = `${THEMES[w].name} 승리!`;
    el.resultSub.textContent = `최종 점수 ${scores[0]} : ${scores[1]}`;
  }
  el.result.hidden = false;
  setStatus("게임 끝!");
}

// =====================================================================
// HUD 갱신
// =====================================================================
function updateHud(flash) {
  if (!el.score) return;
  el.score[0].textContent = String(scores[0]);
  el.score[1].textContent = String(scores[1]);

  const playing = phase !== "idle" && phase !== "gameover";
  el.pcard[0].classList.toggle("active", playing && activePlayer === 0);
  el.pcard[1].classList.toggle("active", playing && activePlayer === 1);

  // 턴 배너: 색 + 문구를 플레이어에 맞춰 강하게 표시
  if (el.turnBanner) {
    if (playing) {
      const th = THEMES[activePlayer];
      el.turnBanner.textContent = `${th.name} 차례`;
      el.turnBanner.style.background = th.accent;
      if (flash) {
        el.turnBanner.classList.remove("flash");
        void el.turnBanner.offsetWidth; // 애니메이션 재시작
        el.turnBanner.classList.add("flash");
      }
    } else if (phase === "gameover") {
      el.turnBanner.textContent = "게임 종료";
      el.turnBanner.style.background = "#8a5a24";
    }
  }

  if (phase === "gameover") {
    el.round.textContent = "게임 종료";
    return;
  }
  const a = schedule[attemptIndex];
  if (a) {
    const label = a.round === "SD" ? "서든데스" : `라운드 ${a.round + 1}/${CONFIG.rounds}`;
    el.round.textContent = `${label} · 남은 도전 ${schedule.length - attemptIndex}`;
  }
}

function setStatus(msg) {
  if (el.status) el.status.textContent = msg;
}

// =====================================================================
// 렌더링
// =====================================================================
function renderScene() {
  drawBackground();
  drawPlayerFrame();
  drawTiger();
  drawWindowRing();
  drawFlyingCereal();
  drawCenterText();
  drawThrowMeter();
  drawHandPanel();
  drawTurnFlash();
}

function drawBackground() {
  // 활성 플레이어 테마로 배경색을 부드럽게 전환 → 턴 구분을 강하게
  const playing = phase !== "idle" && phase !== "gameover";
  const th = playing ? THEMES[activePlayer] : NEUTRAL;

  curTop = lerpColor(curTop, color(th.top), 0.2);
  curBot = lerpColor(curBot, color(th.bot), 0.2);
  curFloor = lerpColor(curFloor, color(th.floor), 0.2);
  curAccent = lerpColor(curAccent, color(th.accent), 0.2);

  const ctx = drawingContext;
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, rgbStr(curTop));
  g.addColorStop(1, rgbStr(curBot));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // 바닥
  noStroke();
  fill(red(curFloor), green(curFloor), blue(curFloor), 45);
  ellipse(width / 2, height * 0.82, width * 0.9, height * 0.28);
}

function rgbStr(c) {
  return `rgb(${red(c) | 0},${green(c) | 0},${blue(c) | 0})`;
}

// 활성 플레이어 색 테두리
function drawPlayerFrame() {
  const playing = phase !== "idle" && phase !== "gameover";
  if (!playing) return;
  const th = THEMES[activePlayer];
  noFill();
  stroke(th.rgb[0], th.rgb[1], th.rgb[2]);
  strokeWeight(10);
  rect(6, 6, width - 12, height - 12, 20);
  noStroke();
}

// 턴 전환 시 색 워시 + 큰 이름 표시
function drawTurnFlash() {
  const playing = phase !== "idle" && phase !== "gameover";
  if (!playing) return;
  const dt = millis() - turnChangeAt;
  if (dt < 0 || dt > 700) return;
  const k = 1 - dt / 700;
  const th = THEMES[activePlayer];
  noStroke();
  fill(th.rgb[0], th.rgb[1], th.rgb[2], 100 * k);
  rect(0, 0, width, height);
  fill(255, 255, 255, 240 * k);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(Math.min(width, height) * 0.1);
  text(th.name, width / 2, height * 0.5);
  textStyle(NORMAL);
}

function drawTiger() {
  const unit = Math.min(width, height);
  const cx = width / 2;
  let cy = height * 0.46;
  let r = Math.min(width * 0.14, height * 0.16);
  let mouthOpen = 0;
  let lunge = 0;
  let chew = 0;

  const t = millis() - phaseStart;

  if (phase === "window") {
    const rise = constrain(t / 380, 0, 1);
    cy = lerp(height * 0.56, height * 0.46, rise);
    mouthOpen = 1;
    // 윈도우 남은 시간에 따라 살짝 흔들림
    cy += Math.sin(millis() * 0.01) * 4;
  } else if (phase === "resolve") {
    if (outcome === "hit") {
      chew = Math.sin((t / CONFIG.resolveMs) * Math.PI * 3) * 0.5 + 0.5;
      mouthOpen = 0.35;
    } else {
      lunge = constrain(t / 260, 0, 1);
      mouthOpen = 1;
    }
  } else if (phase === "ready" || phase === "countdown") {
    cy = height * 0.56;
    r *= 0.84;
  } else if (phase === "idle") {
    cy = height * 0.58;
    r *= 0.86;
  }

  if (lunge > 0) r *= 1 + lunge * 0.55;

  // 그림자
  noStroke();
  fill(80, 60, 30, 40);
  ellipse(cx, cy + r * 1.15, r * 1.9, r * 0.4);

  // 귀
  fill(230, 140, 45);
  stroke(90, 55, 20);
  strokeWeight(3);
  circle(cx - r * 0.72, cy - r * 0.72, r * 0.6);
  circle(cx + r * 0.72, cy - r * 0.72, r * 0.6);
  noStroke();
  fill(120, 60, 30, 120);
  circle(cx - r * 0.72, cy - r * 0.72, r * 0.28);
  circle(cx + r * 0.72, cy - r * 0.72, r * 0.28);

  // 얼굴
  if (lunge > 0) {
    fill(lerp(232, 220, lunge), lerp(145, 90, lunge), lerp(48, 40, lunge));
  } else {
    fill(240, 150, 50);
  }
  stroke(90, 55, 20);
  strokeWeight(3);
  circle(cx, cy, r * 2);

  // 줄무늬
  noStroke();
  fill(70, 45, 20, 160);
  for (let i = -1; i <= 1; i++) {
    push();
    translate(cx + i * r * 0.42, cy - r * 0.62);
    rotate(i * 0.15);
    rect(-r * 0.06, -r * 0.12, r * 0.12, r * 0.34, r * 0.05);
    pop();
  }

  // 볼(흰 부분)
  fill(255, 245, 230, 210);
  ellipse(cx - r * 0.42, cy + r * 0.18, r * 0.7, r * 0.6);
  ellipse(cx + r * 0.42, cy + r * 0.18, r * 0.7, r * 0.6);

  // 흰 주둥이
  fill(255, 250, 242);
  ellipse(cx, cy + r * 0.42, r * 1.02, r * 0.8);

  // 눈
  const eyeY = cy - r * 0.18;
  const eyeDX = r * 0.42;
  fill(255);
  stroke(70, 45, 20);
  strokeWeight(2);
  circle(cx - eyeDX, eyeY, r * 0.36);
  circle(cx + eyeDX, eyeY, r * 0.36);
  noStroke();
  // 파란 홍채 (캘로그풍)
  fill(60, 120, 200);
  const pupilShift = lunge > 0 ? r * 0.06 : 0;
  circle(cx - eyeDX, eyeY + pupilShift, r * 0.24);
  circle(cx + eyeDX, eyeY + pupilShift, r * 0.24);
  fill(25, 20, 15);
  circle(cx - eyeDX, eyeY + pupilShift, r * 0.14);
  circle(cx + eyeDX, eyeY + pupilShift, r * 0.14);
  fill(255);
  circle(cx - eyeDX - r * 0.05, eyeY + pupilShift - r * 0.06, r * 0.06);
  circle(cx + eyeDX - r * 0.05, eyeY + pupilShift - r * 0.06, r * 0.06);

  // 화난 눈썹 (lunge)
  if (lunge > 0) {
    stroke(60, 35, 15);
    strokeWeight(4);
    line(cx - eyeDX - r * 0.2, eyeY - r * 0.28, cx - eyeDX + r * 0.16, eyeY - r * 0.12);
    line(cx + eyeDX + r * 0.2, eyeY - r * 0.28, cx + eyeDX - r * 0.16, eyeY - r * 0.12);
    noStroke();
  }

  // 코
  fill(150, 70, 45);
  triangle(cx - r * 0.12, cy + r * 0.16, cx + r * 0.12, cy + r * 0.16, cx, cy + r * 0.3);

  // 빨간 스카프 (캘로그풍 호랑이) — 입보다 먼저 그려 입에 가리도록
  noStroke();
  fill(200, 45, 45);
  ellipse(cx, cy + r * 0.98, r * 1.0, r * 0.26);
  fill(217, 56, 56);
  triangle(cx - r * 0.34, cy + r * 1.0, cx + r * 0.34, cy + r * 1.0, cx, cy + r * 1.24);

  // 입
  const mouthY = cy + r * 0.52;
  if (mouthOpen > 0.05) {
    const mw = r * (0.7 + 0.5 * mouthOpen);
    const mh = r * (0.2 + 0.7 * mouthOpen);
    fill(120, 30, 30);
    stroke(80, 40, 25);
    strokeWeight(3);
    ellipse(cx, mouthY, mw, mh);
    noStroke();
    // 혀
    fill(220, 110, 110);
    ellipse(cx, mouthY + mh * 0.28, mw * 0.55, mh * 0.4);
    // 이빨
    fill(255);
    triangle(cx - mw * 0.32, mouthY - mh * 0.28, cx - mw * 0.18, mouthY - mh * 0.28, cx - mw * 0.25, mouthY + mh * 0.05);
    triangle(cx + mw * 0.32, mouthY - mh * 0.28, cx + mw * 0.18, mouthY - mh * 0.28, cx + mw * 0.25, mouthY + mh * 0.05);

    tigerMouth = { x: cx, y: mouthY, r: mh };
  } else {
    // 웃는 입
    noFill();
    stroke(90, 50, 25);
    strokeWeight(3);
    arc(cx, cy + r * 0.42, r * 0.5, r * 0.32, 0.15 * PI, 0.85 * PI);
    noStroke();
    // 씹는 시리얼
    if (chew > 0) {
      drawCerealRing(cx + r * 0.28, cy + r * 0.6, r * 0.2 * (0.6 + chew * 0.4), 0);
    }
    tigerMouth = { x: cx, y: cy + r * 0.5, r: r * 0.2 };
  }

  // 수염 (좌우 3개씩)
  noStroke();
  stroke(90, 55, 20, 150);
  strokeWeight(2.5);
  // 왼쪽
  line(cx - r * 0.98, cy + r * 0.14, cx - r * 0.44, cy + r * 0.2);
  line(cx - r * 1.02, cy + r * 0.26, cx - r * 0.44, cy + r * 0.28);
  line(cx - r * 0.98, cy + r * 0.38, cx - r * 0.44, cy + r * 0.36);
  // 오른쪽
  line(cx + r * 0.98, cy + r * 0.14, cx + r * 0.44, cy + r * 0.2);
  line(cx + r * 1.02, cy + r * 0.26, cx + r * 0.44, cy + r * 0.28);
  line(cx + r * 0.98, cy + r * 0.38, cx + r * 0.44, cy + r * 0.36);
  noStroke();
}

function drawWindowRing() {
  if (phase !== "window") return;
  const t = millis() - phaseStart;
  const k = constrain(t / windowMs, 0, 1);

  // 목표 링 (원이 여기까지 줄면 '딱 맞는' 타이밍)
  noFill();
  stroke(255, 255, 255, 180);
  strokeWeight(2.5);
  circle(tigerMouth.x, tigerMouth.y, tigerMouth.r * 1.3);

  // 줄어드는 링
  const rad = lerp(tigerMouth.r * 4.2, tigerMouth.r * 1.3, k);
  const hue = lerp(130, 45, k);
  stroke(hue, 200, 120, 225);
  strokeWeight(6);
  circle(tigerMouth.x, tigerMouth.y, rad);
  noStroke();
}

function drawCerealRing(x, y, rad, ci) {
  const c = CEREAL_COLORS[((ci % CEREAL_COLORS.length) + CEREAL_COLORS.length) % CEREAL_COLORS.length];
  noFill();
  stroke(c[0], c[1], c[2]);
  strokeWeight(Math.max(3, rad * 0.5));
  circle(x, y, rad * 2);
  noStroke();
}

function drawFlyingCereal() {
  if (!flyingCereal || phase !== "resolve" || outcome !== "hit") return;
  const t = millis() - flyingCereal.t0;
  const k = constrain(t / (CONFIG.resolveMs * 0.55), 0, 1);
  if (k >= 1) return;

  const fromX = width / 2;
  const fromY = height * 0.9;
  const baseX = lerp(fromX, tigerMouth.x, k);
  const baseY = lerp(fromY, tigerMouth.y, k) - Math.sin(k * PI) * height * 0.18;
  const s = Math.min(width, height) * 0.028;

  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * s * 2.6;
    const oy = Math.sin(k * PI + i * 1.3) * s * 1.4;
    drawCerealRing(baseX + ox, baseY + oy, s * (0.85 + 0.15 * i), i);
  }
}

function drawCenterText() {
  const unit = Math.min(width, height);
  noStroke();
  const promptY = height * 0.72;

  if (phase === "ready") {
    const th = THEMES[activePlayer];
    const k = constrain((millis() - phaseStart) / CONFIG.readyMs, 0, 1);
    textStyle(BOLD);
    textSize(unit * 0.045);
    stroke(255, 255, 255, 230);
    strokeWeight(unit * 0.012);
    fill(th.rgb[0], th.rgb[1], th.rgb[2]);
    text("카메라 앞으로!", width / 2, promptY);
    noStroke();
    textStyle(NORMAL);

    // 준비 게이지
    const bw = unit * 0.42;
    const bh = unit * 0.02;
    const bx = width / 2 - bw / 2;
    const by = height * 0.79;
    noStroke();
    fill(0, 0, 0, 25);
    rect(bx, by, bw, bh, bh);
    fill(th.rgb[0], th.rgb[1], th.rgb[2]);
    rect(bx, by, bw * k, bh, bh);
  } else if (phase === "countdown") {
    const n = 3 - Math.floor((millis() - phaseStart) / 500);
    const num = constrain(n, 1, 3);
    const frac = ((millis() - phaseStart) % 500) / 500;
    const th = THEMES[activePlayer];
    textStyle(BOLD);
    textSize(unit * (0.13 + frac * 0.03));
    stroke(255, 255, 255, 230);
    strokeWeight(unit * 0.012);
    fill(th.rgb[0], th.rgb[1], th.rgb[2]);
    text(String(num), width / 2, height * 0.8);
    noStroke();
    textStyle(NORMAL);
  } else if (phase === "resolve" && outcome === "hit") {
    const dt = millis() - phaseStart;
    if (dt < 900) {
      const a = 1 - constrain((dt - 500) / 400, 0, 1);
      const sc = 1 + Math.sin(constrain(dt / 250, 0, 1) * PI) * 0.25;
      push();
      translate(width / 2, promptY);
      scale(sc);
      textStyle(BOLD);
      textSize(unit * 0.075);
      stroke(255, 255, 255, 235 * a);
      strokeWeight(unit * 0.01);
      fill(215, 56, 56, 245 * a);
      text("GRRREAT!", 0, 0);
      noStroke();
      textStyle(NORMAL);
      pop();
    }
  } else if (phase === "window") {
    const t = millis() - phaseStart;
    const p = constrain(t / windowMs, 0, 1);
    const potential = p >= 0.9 ? 10 : Math.max(1, Math.round(p * 10));

    drawSpeechBubble(width / 2, height * 0.64, "시리얼 하나 주면 안 잡아먹지!");

    // 지금 던지면 받을 점수
    const th = THEMES[activePlayer];
    textStyle(BOLD);
    textSize(unit * 0.05);
    stroke(255, 255, 255, 235);
    strokeWeight(unit * 0.012);
    fill(th.rgb[0], th.rgb[1], th.rgb[2]);
    text(`+${potential}점`, width / 2, height * 0.75);
    noStroke();
    textStyle(NORMAL);
  }
}

// 호랑이 말풍선
function drawSpeechBubble(cx, cy, message) {
  const unit = Math.min(width, height);
  textStyle(BOLD);
  textSize(unit * 0.032);
  const tw = textWidth(message);
  const padX = unit * 0.03;
  const padY = unit * 0.016;
  const w = tw + padX * 2;
  const h = unit * 0.05 + padY * 2;
  const x = cx - w / 2;
  const y = cy - h / 2;

  // 꼬리(위쪽, 호랑이를 향함)
  fill(255, 255, 255);
  stroke(90, 55, 20);
  strokeWeight(3);
  triangle(cx - unit * 0.014, y + 3, cx + unit * 0.014, y + 3, cx, y - unit * 0.03);

  // 말풍선
  fill(255, 255, 255);
  rect(x, y, w, h, h * 0.45);

  // 텍스트
  noStroke();
  fill(70, 45, 20);
  text(message, cx, cy);
  textStyle(NORMAL);
}

function drawThrowMeter() {
  if (!handMode) return;
  const unit = Math.min(width, height);
  const w = unit * 0.18;
  const h = 14;
  const x = 16;
  const y = height - 60;
  const threshold = 5.0 / sensitivity;
  const ratio = constrain(lastThrowScore / threshold, 0, 1);
  const ready = phase === "window";
  const th = THEMES[activePlayer];

  noStroke();
  fill(0, 0, 0, 30);
  rect(x, y, w, h, 7);
  fill(ready ? lerpColor(color(th.accent), color(230, 60, 40), ratio) : color(150, 140, 120));
  rect(x, y, w * ratio, h, 7);

  fill(90, 75, 55);
  textSize(12);
  textAlign(LEFT, BOTTOM);
  text("던지기 힘", x, y - 4);
  textAlign(CENTER, CENTER);
}

function drawHandPanel() {
  if (!handMode) return;
  const unit = Math.min(width, height);
  const pw = Math.min(240, unit * 0.28);
  const ph = pw * 0.75;
  const px = width - pw - 16;
  const py = height - ph - 70;

  const ready =
    video && video.elt && video.elt.readyState >= 2 && video.elt.videoWidth > 0;
  const hasHand =
    ready && hands.length > 0 && hands[0].keypoints && hands[0].keypoints.length >= 21;

  // 테두리(손 인식 시 초록빛)
  noStroke();
  fill(255, 255, 255, 150);
  rect(px - 5, py - 5, pw + 10, ph + 10, 10);
  if (hasHand) {
    noFill();
    stroke(47, 182, 115, 230);
    strokeWeight(3);
    rect(px - 5, py - 5, pw + 10, ph + 10, 10);
    noStroke();
  }

  if (ready) {
    push();
    translate(px + pw, py);
    scale(-1, 1);
    image(video, 0, 0, pw, ph);
    pop();
  } else {
    fill(180, 165, 140);
    rect(px, py, pw, ph, 6);
    fill(255);
    textSize(13);
    text("카메라 준비 중", px + pw / 2, py + ph / 2);
  }

  // 손 골격 + 손바닥 점 (거울 반전 좌표)
  if (hasHand) {
    const kp = hands[0].keypoints;
    const vw = video.elt.videoWidth || 640;
    const vh = video.elt.videoHeight || 480;
    const mapPt = (p) => ({
      x: px + (1 - p.x / vw) * pw,
      y: py + (p.y / vh) * ph,
    });
    const chains = [
      [0, 1, 2, 3, 4],
      [0, 5, 6, 7, 8],
      [0, 9, 10, 11, 12],
      [0, 13, 14, 15, 16],
      [0, 17, 18, 19, 20],
    ];
    stroke(40, 210, 130, 220);
    strokeWeight(2.5);
    for (const chain of chains) {
      for (let i = 0; i < chain.length - 1; i++) {
        const a = mapPt(kp[chain[i]]);
        const b = mapPt(kp[chain[i + 1]]);
        line(a.x, a.y, b.x, b.y);
      }
    }
    noStroke();
    for (let i = 0; i < kp.length; i++) {
      const p = mapPt(kp[i]);
      fill(255, 255, 255, 200);
      circle(p.x, p.y, 4);
    }
    // 손바닥 중심 강조 + 펄스
    const palm = mapPt(kp[9]);
    const pulse = 1 + Math.sin(millis() * 0.012) * 0.25;
    noFill();
    stroke(40, 210, 130, 160);
    strokeWeight(2);
    circle(palm.x, palm.y, 22 * pulse);
    noStroke();
    fill(30, 190, 120);
    circle(palm.x, palm.y, 12);
    fill(255);
    circle(palm.x, palm.y, 5);
  }

  // 라벨 + 상태
  noStroke();
  fill(90, 75, 55);
  textSize(12);
  textAlign(CENTER, BOTTOM);
  text("웹캠 (거울)", px + pw / 2, py - 12);
  textAlign(CENTER, CENTER);

  // 패널 하단 상태 띠
  fill(0, 0, 0, hasHand ? 150 : 110);
  rect(px, py + ph - 22, pw, 22);
  fill(255);
  textSize(12);
  textStyle(BOLD);
  text(hasHand ? "✓ 손 인식됨" : "손을 비춰 주세요", px + pw / 2, py + ph - 11);
  textStyle(NORMAL);
}
