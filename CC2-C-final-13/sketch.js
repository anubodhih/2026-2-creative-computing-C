// p5.js 렌더링, 화면 전환, UI 바인딩.
let game;
let toastTimer = null;
let confetti = [];
let titleLeafSeed = [];

function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent("canvas-holder");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  textFont("Trebuchet MS");

  game = new Game();
  game.onResult = showResult;

  bindUI();
  buildTitleLeaves();

  window.addEventListener("keydown", onKeyDown, { passive: false });
  window.addEventListener("keyup", onKeyUp, { passive: false });
  window.addEventListener("blur", () => game.clearInputs());
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  buildTitleLeaves();
}

function draw() {
  const dt = Math.min(deltaTime / 1000, 0.05);
  game.update(dt);

  drawBackdrop();
  if (game.state === "title") {
    drawTitleScene();
  } else {
    drawRaceScene();
  }
  drawConfetti(dt);
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

function bindUI() {
  byId("btnKeyboard").addEventListener("click", () => {
    blurActive();
    hide("titleOverlay");
    game.start("keyboard");
    showToast("키보드 모드 · W / ↑ 연타로 출발!", 2000);
  });

  byId("btnRestart").addEventListener("click", () => {
    blurActive();
    hide("resultOverlay");
    confetti = [];
    game.start("keyboard");
  });

  byId("btnTitle").addEventListener("click", () => {
    blurActive();
    hide("resultOverlay");
    confetti = [];
    game.toTitle();
    show("titleOverlay");
  });
}

function onKeyDown(event) {
  game.handleKeyDown(event);
}

function onKeyUp(event) {
  game.handleKeyUp(event);
}

function byId(id) {
  return document.getElementById(id);
}

function show(id) {
  byId(id).classList.remove("hidden");
}

function hide(id) {
  byId(id).classList.add("hidden");
}

function blurActive() {
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
}

function showToast(message, duration = 2200) {
  const toast = byId("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("hidden");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), duration);
}

function showResult() {
  const winner = game.winner;
  if (!winner) return;
  const rabbitWin = winner.type === "rabbit";

  byId("resultTitle").textContent = `${winner.config.name} 승리!`;
  byId("resultTitle").style.color = rabbitWin ? "#d7771f" : "#24836a";
  byId("resultSub").textContent = rabbitWin
    ? "빠른 발과 휴식 타이밍이 만든 승리! 토끼가 먼저 결승선을 밟았습니다."
    : "느리지만 멈추지 않았다! 거북이의 꾸준함이 승리했습니다.";

  byId("resultStats").innerHTML = [
    statCard(game.rabbit, game.rankOf(game.rabbit) === 1),
    statCard(game.turtle, game.rankOf(game.turtle) === 1),
  ].join("");

  show("resultOverlay");
  spawnConfetti();
}

function statCard(player, isWinner) {
  const isRabbit = player.type === "rabbit";
  const record = player.finished ? `${player.finishTime.toFixed(1)}초` : "미완주";
  return `
    <div class="stat-card">
      <h3>
        <span class="dot ${isRabbit ? "rabbit-dot" : "turtle-dot"}"></span>
        ${player.config.playerLabel} · ${player.config.name}
        ${isWinner ? '<span class="winner-tag">WINNER</span>' : ""}
      </h3>
      <dl class="stat-grid">
        <dt>기록</dt><dd>${record}</dd>
        <dt>최고 속도</dt><dd>${player.topSpeed.toFixed(1)} m/s</dd>
        <dt>충돌</dt><dd>${player.collisions}회</dd>
        <dt>최대 콤보</dt><dd>${player.maxCombo}</dd>
        <dt>회피 성공</dt><dd>${player.dodges}회</dd>
      </dl>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* 배경 / 타이틀                                                       */
/* ------------------------------------------------------------------ */

function drawBackdrop() {
  const ctx = drawingContext;
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#d8f4ff");
  gradient.addColorStop(0.45, "#e7f7d5");
  gradient.addColorStop(1, "#bfe4a5");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // 햇살
  noStroke();
  fill(255, 255, 214, 60);
  ellipse(width * 0.78, height * 0.14, Math.min(width, height) * 0.5);
  fill(255, 255, 230, 40);
  ellipse(width * 0.2, height * 0.08, Math.min(width, height) * 0.34);

  // 하단 숲 실루엣
  fill(104, 169, 101, 95);
  for (let i = 0; i < 12; i += 1) {
    const x = (i / 11) * width;
    const r = 90 + ((i * 37) % 70);
    ellipse(x, height + 30, r * 1.5, r);
  }
}

function buildTitleLeaves() {
  titleLeafSeed = [];
  const count = 26;
  for (let i = 0; i < count; i += 1) {
    titleLeafSeed.push({
      x: Math.random() * windowWidth,
      y: Math.random() * windowHeight,
      size: 5 + Math.random() * 9,
      speed: 0.25 + Math.random() * 0.7,
      sway: Math.random() * TWO_PI,
      color: Math.random() > 0.5 ? [255, 196, 94] : [117, 198, 120],
    });
  }
}

function drawTitleScene() {
  const t = millis() / 1000;

  // 떨어지는 나뭇잎
  noStroke();
  for (const leaf of titleLeafSeed) {
    const y = (leaf.y + t * 18 * leaf.speed) % (height + 30);
    const x = leaf.x + Math.sin(t * 0.8 + leaf.sway) * 16;
    fill(leaf.color[0], leaf.color[1], leaf.color[2], 150);
    push();
    translate(x, y - 15);
    rotate(t * leaf.speed + leaf.sway);
    ellipse(0, 0, leaf.size * 1.7, leaf.size);
    pop();
  }

  // 바닥 잔디
  noStroke();
  fill(93, 155, 91, 130);
  rect(0, height - 86, width, 86);

  // 트랙 결승선 느낌의 장식
  const bandY = height - 72;
  for (let i = 0; i < Math.ceil(width / 44); i += 1) {
    fill(i % 2 === 0 ? 255 : 40, i % 2 === 0 ? 255 : 52, i % 2 === 0 ? 255 : 42, 44);
    rect(i * 44, bandY, 44, 12);
  }

  // 달리는 캐릭터 장식
  const bob = Math.sin(t * 5) * 4;
  drawRabbit(
    {
      resting: false,
      runPhase: t * 11,
      energy: 100,
      boostTimer: 0,
      shieldTimer: 0,
      flash: 0,
      popupTimer: 0,
    },
    width * 0.13,
    height - 118 + bob,
    1.55
  );
  drawTurtle(
    {
      resting: false,
      runPhase: t * 5.2,
      energy: 100,
      boostTimer: 0,
      shieldTimer: 0,
      flash: 0,
      popupTimer: 0,
      shieldCooldown: 0,
    },
    width * 0.87,
    height - 116 - bob,
    1.35
  );
}

/* ------------------------------------------------------------------ */
/* 레이스 화면                                                         */
/* ------------------------------------------------------------------ */

function getLayout() {
  const margin = width < 720 ? 8 : 14;
  const gap = width < 820 ? 18 : 34;
  const half = (width - margin * 2 - gap) / 2;
  const top = 116;
  return {
    margin,
    gap,
    left: { x: margin, y: top, w: half, h: height - top - 10 },
    right: { x: margin + half + gap, y: top, w: half, h: height - top - 10 },
  };
}

function drawRaceScene() {
  const layout = getLayout();

  drawHUD(layout);
  drawTrackPanel(layout.left, game.rabbit);
  drawTrackPanel(layout.right, game.turtle);
  drawCenterBadge(layout);

  if (game.state === "countdown") {
    drawCountdown();
  } else if (game.state === "racing" && game.raceTime < 0.8) {
    drawGoFlash();
  }

  if (game.winner && game.state === "racing" && game.finishDelay > 0.6) {
    drawWinnerFlash();
  }

  if (game.palmFlash > 0) {
    drawPalmFlash();
  }
}

function drawHUD(layout) {
  drawPlayerHUD(layout.left, game.rabbit);
  drawPlayerHUD(layout.right, game.turtle);
}

function drawPlayerHUD(panel, player) {
  const x = panel.x;
  const y = 8;
  const w = panel.w;
  const h = 96;
  const accent = player.config.accent;
  const rank = game.rankOf(player);
  const compact = w < 250;

  noStroke();
  fill(24, 43, 31, 224);
  rect(x, y, w, h, 16);

  // 상단 얇은 컬러 라인
  fill(accent);
  rect(x + 16, y, w - 32, 4, 4);

  // 캐릭터 이름
  textAlign(LEFT, BASELINE);
  noStroke();
  fill(accent);
  textSize(15);
  textStyle(BOLD);
  text(`${player.config.playerLabel} · ${player.config.name}`, x + 14, y + 26);

  // 순위 배지
  const rankText = rank === 0 ? "공동" : `${rank}위`;
  const badgeW = 44;
  noStroke();
  fill(255, 255, 255, rank === 1 ? 42 : 20);
  rect(x + w - badgeW - 14, y + 12, badgeW, 22, 11);
  fill(rank === 1 ? "#fff0b8" : "#e2efe2");
  textAlign(CENTER, CENTER);
  textSize(12);
  text(rankText, x + w - badgeW / 2 - 14, y + 23);

  // 속도 게이지
  const labelX = x + 14;
  const barX = x + (compact ? 42 : 50);
  const barW = w - (compact ? 96 : 128);
  textAlign(LEFT, CENTER);
  textSize(compact ? 9 : 10);
  noStroke();
  fill(196, 218, 198);
  text("속도", labelX, y + 43);
  drawGauge(barX, y + 38, barW, 9, player.speedRatio, accent);
  fill(235, 245, 236);
  textAlign(RIGHT, CENTER);
  text(`${player.speed.toFixed(1)}`, x + w - 14, y + 43);

  // 에너지 / 스태미나 게이지
  textAlign(LEFT, CENTER);
  fill(196, 218, 198);
  text(
    compact && !player.isRabbit ? "기력" : player.isRabbit ? "에너지" : "스태미나",
    labelX,
    y + 61
  );
  let energyColor = player.isRabbit ? "#ffb04d" : "#57c9a5";
  if (player.energy < 35) energyColor = "#ff7d66";
  else if (player.energy < 60) energyColor = "#ffd166";

  drawGauge(barX, y + 56, barW, 9, player.energy / player.maxEnergy, energyColor);
  fill(235, 245, 236);
  textAlign(RIGHT, CENTER);
  text(`${Math.round(player.energy)}`, x + w - 14, y + 61);

  // 하단 정보
  textAlign(LEFT, CENTER);
  textSize(11);
  fill(220, 236, 221);
  text(`거리 ${Math.floor(player.distance)}m`, x + 14, y + 82);

  if (player.combo > 1) {
    textAlign(CENTER, CENTER);
    fill(255, 235, 146);
    textSize(11);
    text(`COMBO ${player.combo}`, x + w * 0.55, y + 82);
  } else if (!player.isRabbit) {
    textAlign(CENTER, CENTER);
    fill(player.palmSkillUsed ? "#a9bbae" : "#9fd8ff");
    textSize(9);
    const palmLabel = player.palmSkillUsed
      ? (compact ? "사용됨" : "정지 스킬 사용 완료")
      : (compact ? "SKILL" : "정지 스킬 준비 (Space)");
    text(palmLabel, x + w * 0.55, y + 82);
  }

  textAlign(RIGHT, CENTER);
  fill(220, 236, 221);
  textSize(11);
  text(`남은 ${Math.ceil(player.remaining)}m`, x + w - 14, y + 82);

  // 상태 배지
  let status = "";
  let statusColor = "#e8f5e8";
  if (player.freezeTimer > 0) {
    status = `정지 ${Math.ceil(player.freezeTimer)}s`;
    statusColor = "#9fd8ff";
  } else if (player.isRabbit && player.forcedRest) {
    status = "강제 휴식";
    statusColor = "#ff9a86";
  } else if (player.isRabbit && player.resting) {
    status = "휴식 중";
    statusColor = "#ffe08f";
  } else if (!player.isRabbit && player.shieldTimer > 0) {
    status = "방어 중";
    statusColor = "#a8f0d8";
  } else if (!player.isRabbit && player.shieldCooldown > 0) {
    status = `방어 ${player.shieldCooldown.toFixed(1)}s`;
    statusColor = "#b8d8c6";
  } else if (player.boostTimer > 0) {
    status = "BOOST!";
    statusColor = "#fff3a6";
  }
  if (status) {
    textAlign(CENTER, CENTER);
    textSize(10);
    fill(statusColor);
    text(status, x + w * 0.58, y + 25);
  }
}

function drawGauge(x, y, w, h, ratio, color) {
  noStroke();
  fill(255, 255, 255, 30);
  rect(x, y, w, h, h / 2);
  const clamped = Math.max(0, Math.min(1, ratio));
  if (clamped > 0.001) {
    fill(color);
    rect(x, y, Math.max(h * 0.7, w * clamped), h, h / 2);
  }
}

function drawCenterBadge(layout) {
  const cx = width / 2;
  const cy = 55;
  push();
  noStroke();
  fill(255, 255, 255, 235);
  circle(cx, cy, 44);
  stroke(79, 157, 93, 110);
  strokeWeight(2);
  noFill();
  circle(cx, cy, 44);
  noStroke();
  fill(49, 75, 55);
  textAlign(CENTER, CENTER);
  textSize(15);
  textStyle(BOLD);
  text("VS", cx, cy + 1);
  pop();
}

function drawTrackPanel(panel, player) {
  const { x, y, w, h } = panel;

  // 그림자
  noStroke();
  fill(30, 65, 41, 45);
  rect(x + 3, y + 7, w, h, 20);

  push();
  translate(x, y);
  drawingContext.save();
  clipRoundRect(0, 0, w, h, 20);

  const shakeX = player.shake > 0 ? random(-player.shake, player.shake) * 0.45 : 0;
  const shakeY = player.shake > 0 ? random(-player.shake, player.shake) * 0.45 : 0;
  translate(shakeX, shakeY);

  drawForestInside(w, h, player);
  drawRoadInside(w, h, player);
  drawFinishLineInside(w, h, player);
  drawObstaclesInside(w, h, player);
  drawSpeedLinesInside(w, h, player);
  drawPlayerInside(w, h, player);
  drawPlayerPopup(w, h, player);

  if (player.flash > 0) {
    noStroke();
    fill(255, 83, 66, 90 * player.flash);
    rect(0, 0, w, h);
  }

  if (player.isRabbit && player.energy < 20) {
    const pulse = 0.35 + Math.sin(millis() / 120) * 0.18;
    noFill();
    stroke(255, 86, 68, 150 * pulse);
    strokeWeight(8);
    rect(4, 4, w - 8, h - 8, 18);
  }

  drawingContext.restore();

  // 테두리
  noFill();
  stroke(255, 255, 255, 150);
  strokeWeight(3);
  rect(1.5, 1.5, w - 3, h - 3, 20);
  pop();
}

function clipRoundRect(x, y, w, h, r) {
  const ctx = drawingContext;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
  }
  ctx.clip();
}

function drawForestInside(w, h, player) {
  const ctx = drawingContext;
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, "#9ad889");
  gradient.addColorStop(0.55, "#7bc477");
  gradient.addColorStop(1, "#5ba661");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  // 햇빛
  noStroke();
  fill(255, 255, 215, 34);
  ellipse(w * 0.22, h * 0.12, w * 0.85, h * 0.35);

  const scroll = player.distance * 11;
  const period = h + 150;

  // 좌우 나무와 덤불
  for (let i = 0; i < 14; i += 1) {
    const yy = mod(i * 78 - scroll, period) - 70;
    const left = i % 2 === 0;
    const baseX = left ? 12 + (i % 3) * 9 : w - 12 - (i % 3) * 9;
    const size = 26 + (i % 4) * 7;

    noStroke();
    fill(57, 128, 70, 190);
    ellipse(baseX, yy, size, size * 1.25);
    fill(85, 155, 83, 180);
    ellipse(baseX + (left ? 8 : -8), yy - 6, size * 0.7, size * 0.8);

    if (i % 3 === 0) {
      fill(110, 82, 52, 180);
      rect(baseX - 3, yy + size * 0.4, 6, 18, 3);
    }
  }

  // 반짝이는 꽃
  for (let i = 0; i < 8; i += 1) {
    const yy = mod(i * 131 - scroll * 0.7, h + 40) - 20;
    const xx = i % 2 === 0 ? 30 + (i % 3) * 10 : w - 30 - (i % 3) * 10;
    noStroke();
    fill(i % 2 === 0 ? "#ffe08a" : "#ffc3d0");
    circle(xx, yy, 5);
    fill(255, 255, 255, 130);
    circle(xx + 1, yy - 1, 2);
  }
}

function drawRoadInside(w, h, player) {
  const roadX = w * 0.16;
  const roadW = w * 0.68;

  const ctx = drawingContext;
  const roadGradient = ctx.createLinearGradient(roadX, 0, roadX + roadW, 0);
  roadGradient.addColorStop(0, "#c9a96f");
  roadGradient.addColorStop(0.5, "#e0c48c");
  roadGradient.addColorStop(1, "#c3a166");
  ctx.fillStyle = roadGradient;
  ctx.fillRect(roadX, 0, roadW, h);

  // 가장자리
  noStroke();
  fill(122, 94, 56, 80);
  rect(roadX - 4, 0, 5, h);
  rect(roadX + roadW - 1, 0, 5, h);

  // 차선 점선
  const scroll = player.distance * 12;
  const dashPeriod = 74;
  stroke(255, 248, 225, 110);
  strokeWeight(3);
  for (let laneIdx = 1; laneIdx <= 2; laneIdx += 1) {
    const lx = roadX + (roadW * laneIdx) / 3;
    for (let i = -2; i < h / dashPeriod + 2; i += 1) {
      const yy = mod(i * dashPeriod + scroll, h + dashPeriod) - dashPeriod;
      line(lx, yy, lx, yy + 26);
    }
  }

  // 흙먼지 텍스처
  noStroke();
  for (let i = 0; i < 10; i += 1) {
    const yy = mod(i * 97 - scroll * 0.8, h + 80) - 40;
    const xx = roadX + ((i * 53) % Math.max(1, roadW - 20)) + 10;
    fill(140, 105, 63, 28);
    ellipse(xx, yy, 26, 10);
  }
}

function obstacleScreenY(player, obstacle, baseY, topY) {
  const ratio = (obstacle.distance - player.distance) / VIEW_METERS;
  return baseY - ratio * (baseY - topY);
}

function drawFinishLineInside(w, h, player) {
  const remaining = game.raceLength - player.distance;
  if (remaining > VIEW_METERS || remaining < -1) return;

  const roadX = w * 0.16;
  const roadW = w * 0.68;
  const baseY = h - 66;
  const topY = 12;
  const y = baseY - (remaining / VIEW_METERS) * (baseY - topY);

  const cols = 8;
  const cellW = roadW / cols;
  const cellH = 10;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const dark = (row + col) % 2 === 0;
      noStroke();
      fill(dark ? 47 : 250, dark ? 53 : 248, dark ? 46 : 236, 230);
      rect(roadX + col * cellW, y + row * cellH, cellW + 0.5, cellH);
    }
  }

  noStroke();
  fill(255, 255, 255, 180);
  textAlign(CENTER, BOTTOM);
  textSize(11);
  textStyle(BOLD);
  text("FINISH", w / 2, y - 4);
}

function drawObstaclesInside(w, h, player) {
  const key = player.type;
  const roadX = w * 0.16;
  const roadW = w * 0.68;
  const baseY = h - 66;
  const topY = 12;

  for (const obstacle of game.obstacles[key]) {
    if (obstacle.resolved) continue;
    const relative = obstacle.distance - player.distance;
    if (relative < -3 || relative > VIEW_METERS) continue;

    const y = obstacleScreenY(player, obstacle, baseY, topY);
    const x = roadX + LANE_POSITIONS[obstacle.lane] * roadW;
    const sizeScale = Math.min(1.12, Math.max(0.72, w / 420));
    drawObstacle(obstacle, x, y, sizeScale);
  }
}

function drawObstacle(obstacle, x, y, sizeScale) {
  push();
  translate(x, y);
  scale(sizeScale);
  const s = OBSTACLE_TYPES[obstacle.type].size;

  // 그림자
  noStroke();
  fill(50, 35, 20, 45);
  ellipse(0, s * 0.34, s * 0.95, s * 0.3);

  if (obstacle.type === "stump") {
    noStroke();
    fill(112, 77, 45);
    rect(-s * 0.28, -s * 0.3, s * 0.56, s * 0.6, s * 0.15);
    fill(139, 100, 61);
    ellipse(0, -s * 0.3, s * 0.58, s * 0.3);
    fill(176, 133, 87);
    ellipse(0, -s * 0.3, s * 0.4, s * 0.2);
    noFill();
    stroke(133, 94, 55);
    strokeWeight(2);
    ellipse(0, -s * 0.3, s * 0.2, s * 0.1);
    noStroke();
    fill(116, 190, 102);
    ellipse(-s * 0.1, -s * 0.48, s * 0.18, s * 0.1);
    ellipse(s * 0.06, -s * 0.53, s * 0.14, s * 0.09);
  } else if (obstacle.type === "rock") {
    noStroke();
    fill(128, 133, 129);
    beginShape();
    vertex(-s * 0.38, s * 0.28);
    vertex(-s * 0.3, -s * 0.15);
    vertex(-s * 0.05, -s * 0.36);
    vertex(s * 0.26, -s * 0.22);
    vertex(s * 0.4, s * 0.18);
    vertex(s * 0.2, s * 0.32);
    vertex(-s * 0.18, s * 0.32);
    endShape(CLOSE);
    fill(166, 171, 165);
    beginShape();
    vertex(-s * 0.22, -s * 0.08);
    vertex(-s * 0.04, -s * 0.3);
    vertex(s * 0.18, -s * 0.17);
    vertex(s * 0.08, s * 0.03);
    endShape(CLOSE);
    fill(206, 210, 203, 190);
    ellipse(-s * 0.1, -s * 0.18, s * 0.16, s * 0.08);
  } else if (obstacle.type === "mud") {
    noStroke();
    fill(91, 68, 43);
    ellipse(0, 0, s * 0.95, s * 0.48);
    fill(112, 83, 50);
    ellipse(0, -s * 0.04, s * 0.66, s * 0.3);
    fill(153, 119, 70, 160);
    ellipse(-s * 0.18, -s * 0.13, s * 0.15, s * 0.06);
    fill(83, 62, 39, 150);
    circle(s * 0.22, s * 0.03, s * 0.08);
    circle(-s * 0.3, s * 0.1, s * 0.05);
  } else {
    noStroke();
    fill(104, 71, 41);
    push();
    rotate(-0.12);
    rect(-s * 0.42, -s * 0.2, s * 0.84, s * 0.4, s * 0.18);
    fill(139, 99, 59);
    ellipse(-s * 0.4, 0, s * 0.18, s * 0.4);
    ellipse(s * 0.4, 0, s * 0.18, s * 0.4);
    noFill();
    stroke(91, 60, 34);
    strokeWeight(2);
    ellipse(-s * 0.4, 0, s * 0.09, s * 0.22);
    ellipse(s * 0.4, 0, s * 0.09, s * 0.22);
    noStroke();
    fill(115, 76, 43, 160);
    rect(-s * 0.28, -s * 0.2, s * 0.5, s * 0.06, 3);
    pop();
  }
  pop();
}

function drawSpeedLinesInside(w, h, player) {
  if (player.speedRatio < 0.74 && player.boostTimer <= 0) return;
  const alpha = player.boostTimer > 0 ? 120 : 55;
  const roadX = w * 0.16;
  const roadW = w * 0.68;
  stroke(255, 255, 255, alpha);
  strokeWeight(2);
  const scroll = millis() * 0.6;
  for (let i = 0; i < 7; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = w / 2 + side * (roadW * (0.28 + ((i * 37) % 40) / 200));
    const y = mod(i * 97 + scroll, h + 60) - 30;
    line(x, y, x, y + 30);
  }
}

function drawPlayerInside(w, h, player) {
  const roadX = w * 0.16;
  const roadW = w * 0.68;
  const x = roadX + player.laneDisplay * roadW;
  const baseY = h - 66;
  const sizeScale = Math.min(1.18, Math.max(0.78, w / 400));
  const bob = player.resting ? Math.sin(millis() / 240) * 1.5 : Math.sin(player.runPhase) * 3.4;
  const y = baseY + bob;

  if (player.isRabbit) {
    drawRabbit(player, x, y, sizeScale);
  } else {
    drawTurtle(player, x, y, sizeScale);
  }
}

function drawRabbit(player, x, y, sizeScale) {
  push();
  translate(x, y);
  scale(sizeScale);

  // 그림자
  noStroke();
  fill(42, 30, 18, 52);
  ellipse(0, 28, 48, 16);

  // 다리
  const legSwing = player.resting ? 0 : Math.sin(player.runPhase) * 7;
  fill(244, 234, 219);
  noStroke();
  ellipse(-10, 20 + Math.abs(legSwing) * 0.25, 13, 19);
  ellipse(10, 20 - Math.abs(legSwing) * 0.25, 13, 19);
  fill(255, 196, 196, 170);
  ellipse(-18, 25, 8, 5);
  ellipse(18, 25, 8, 5);

  // 꼬리
  fill(255, 255, 255);
  circle(-19, 6, 13);

  // 몸통
  fill(255, 255, 252);
  ellipse(0, 3, 38, 44);
  fill(255, 245, 230);
  ellipse(1, 7, 25, 30);

  // 머리
  fill(255, 255, 252);
  circle(0, -22, 33);

  // 귀
  push();
  translate(-8, -44);
  rotate(-0.16);
  fill(255, 255, 252);
  ellipse(0, 0, 12, 30);
  fill(255, 194, 201);
  ellipse(0, 2, 6, 19);
  pop();
  push();
  translate(8, -44);
  rotate(0.16);
  fill(255, 255, 252);
  ellipse(0, 0, 12, 30);
  fill(255, 194, 201);
  ellipse(0, 2, 6, 19);
  pop();

  // 얼굴
  fill(44, 42, 40);
  if (player.resting) {
    stroke(44, 42, 40);
    strokeWeight(2);
    line(-8, -25, -3, -25);
    line(3, -25, 8, -25);
    noStroke();
  } else {
    circle(-7, -25, 4.2);
    circle(7, -25, 4.2);
    fill(255, 255, 255, 200);
    circle(-6, -26, 1.5);
    circle(8, -26, 1.5);
  }
  fill(255, 154, 168);
  ellipse(0, -17, 6, 4.4);
  stroke(128, 112, 101, 120);
  strokeWeight(1);
  line(-5, -14, -14, -16);
  line(5, -14, 14, -16);
  noStroke();

  fill(255, 179, 184, 150);
  ellipse(-11, -19, 7, 4);
  ellipse(11, -19, 7, 4);

  // 부스트 불꽃
  if (player.boostTimer > 0) {
    fill(255, 205, 84, 170);
    triangle(-12, 24, 12, 24, 0, 40 + Math.sin(millis() / 70) * 6);
  }

  // 휴식 Zzz
  if (player.resting) {
    const t = millis() / 600;
    fill(255, 255, 255, 220);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(13);
    text("Z", 24, -58 - Math.sin(t) * 3);
    textSize(10);
    text("z", 34, -70 - Math.sin(t + 1) * 3);
    textSize(8);
    text("z", 42, -80 - Math.sin(t + 2) * 3);
  }

  // 저에너지 경고
  if (player.energy < 20) {
    const pulse = 0.5 + Math.sin(millis() / 110) * 0.4;
    noFill();
    stroke(255, 86, 68, 170 * pulse);
    strokeWeight(3);
    circle(0, -6, 56);
    noStroke();
  }

  // 거북이의 정지 스킬로 인한 정지 상태
  if (player.freezeTimer > 0) {
    const pulse = 0.55 + Math.sin(millis() / 80) * 0.35;
    noFill();
    stroke(158, 224, 255, 230 * pulse);
    strokeWeight(3);
    circle(0, -6, 64);
    stroke(255, 255, 255, 160 * pulse);
    circle(0, -6, 54);
    noStroke();
    fill(200, 242, 255);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(17);
    text(`${Math.ceil(player.freezeTimer)}`, 0, -68);
    textSize(9);
    text("STOP", 0, -55);
    for (let i = 0; i < 6; i += 1) {
      const angle = (TWO_PI * i) / 6 + millis() / 800;
      const rx = Math.cos(angle) * 39;
      const ry = Math.sin(angle) * 39 - 6;
      fill(210, 245, 255, 170 * pulse);
      circle(rx, ry, 4);
    }
  }

  pop();
}

function drawTurtle(player, x, y, sizeScale) {
  push();
  translate(x, y);
  scale(sizeScale);

  // 그림자
  noStroke();
  fill(38, 48, 28, 52);
  ellipse(0, 27, 54, 17);

  // 다리
  const legSwing = Math.sin(player.runPhase) * 5;
  fill(104, 173, 116);
  ellipse(-20, 17 + legSwing * 0.3, 13, 16);
  ellipse(20, 17 - legSwing * 0.3, 13, 16);
  ellipse(-12, 23, 11, 10);
  ellipse(12, 23, 11, 10);

  // 꼬리
  fill(93, 160, 106);
  triangle(-24, 3, -34, -2, -25, 10);

  // 껍질
  fill(47, 112, 86);
  ellipse(0, 2, 50, 43);
  fill(66, 145, 111);
  ellipse(0, 2, 40, 34);
  stroke(39, 93, 73);
  strokeWeight(2);
  noFill();
  ellipse(0, 2, 30, 25);
  line(-20, 2, -8, 2);
  line(8, 2, 20, 2);
  line(0, -14, 0, -3);
  line(0, 8, 0, 19);
  line(-13, -8, -6, -2);
  line(6, -2, 13, -8);
  line(-13, 12, -6, 6);
  line(6, 6, 13, 12);
  noStroke();
  fill(113, 190, 146, 130);
  ellipse(-8, -7, 9, 6);

  // 머리
  fill(113, 190, 126);
  circle(0, -29, 25);
  fill(148, 215, 151);
  ellipse(-4, -33, 11, 6);

  // 얼굴
  fill(39, 52, 40);
  circle(-5, -31, 3.6);
  circle(5, -31, 3.6);
  fill(255, 255, 255, 200);
  circle(-4, -32, 1.3);
  circle(6, -32, 1.3);
  stroke(72, 101, 72);
  strokeWeight(1.3);
  noFill();
  arc(0, -25, 8, 5, 0.1, PI - 0.1);
  noStroke();
  fill(255, 143, 150, 130);
  ellipse(-10, -26, 5, 3);

  // 방어막
  if (player.shieldTimer > 0) {
    const pulse = 0.6 + Math.sin(millis() / 110) * 0.25;
    noFill();
    stroke(150, 245, 220, 220 * pulse);
    strokeWeight(3);
    circle(0, -4, 76);
    stroke(255, 255, 255, 150 * pulse);
    circle(0, -4, 68);
    noStroke();
  }

  // 방어 쿨다운 표시
  if (player.shieldCooldown > 0 && player.shieldTimer <= 0) {
    noFill();
    stroke(255, 255, 255, 90);
    strokeWeight(3);
    arc(0, -4, 62, 62, -HALF_PI, -HALF_PI + TWO_PI * (1 - player.shieldCooldown / 9));
    noStroke();
  }

  pop();
}

function drawPlayerPopup(w, h, player) {
  if (player.popupTimer <= 0) return;
  const alpha = Math.min(1, player.popupTimer * 2);
  const roadX = w * 0.16;
  const roadW = w * 0.68;
  const x = roadX + player.laneDisplay * roadW;
  const y = h - 118 - (1.25 - player.popupTimer) * 18;

  push();
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(12);
  const tw = Math.min(w - 20, textWidth(player.popupText) + 18);
  noStroke();
  fill(24, 42, 30, 190 * alpha);
  rect(x - tw / 2, y - 11, tw, 22, 11);
  fill(red(color(player.popupColor)), green(color(player.popupColor)), blue(color(player.popupColor)), 255 * alpha);
  text(player.popupText, x, y);
  pop();
}

function drawCountdown() {
  const n = Math.ceil(game.countdown);
  const t = game.countdown % 1;
  const size = Math.min(width, height) * 0.24;

  noStroke();
  fill(20, 45, 29, 150);
  rect(0, 0, width, height);

  push();
  translate(width / 2, height * 0.48);
  const popScale = 1 + (1 - t) * 0.12;
  scale(popScale);
  fill(255, 255, 255, 230);
  circle(0, 0, size);
  fill(68, 145, 83);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(size * 0.52);
  text(String(n), 0, size * 0.02);
  pop();

  fill(255, 255, 255, 225);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(Math.max(14, width * 0.015));
  text("W / ↑ 연타로 달리고, A D / ← → 로 장애물을 피하세요!", width / 2, height * 0.48 + size * 0.78);
}

function drawGoFlash() {
  const alpha = Math.max(0, 1 - game.raceTime / 0.8);
  push();
  noStroke();
  fill(255, 255, 255, 160 * alpha);
  rect(0, 0, width, height);
  fill(52, 132, 72, 255 * alpha);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(Math.min(width, height) * 0.16);
  text("GO!", width / 2, height * 0.45);
  pop();
}

function drawWinnerFlash() {
  const alpha = Math.min(1, (2.2 - game.finishDelay) * 2);
  push();
  noStroke();
  fill(24, 44, 30, 90 * alpha);
  rect(0, 0, width, height);
  fill(255, 255, 255, 240 * alpha);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(Math.min(width * 0.06, 54));
  text(`${game.winner.config.name} 결승선 통과!`, width / 2, height * 0.44);
  pop();
}

function drawPalmFlash() {
  const t = game.palmFlash;
  const alpha = Math.min(1, t * 1.5);
  const pulse = 0.6 + Math.sin(millis() / 90) * 0.4;
  push();
  noStroke();
  fill(28, 64, 93, 80 * alpha);
  rect(0, 0, width, 118);
  fill(170, 228, 255, 30 * alpha);
  rect(0, 0, width, height);

  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(Math.min(width * 0.032, 36));
  fill(190, 240, 255, 255 * alpha);
  text("거북이의 방해 스킬!", width / 2, height * 0.34);
  textSize(Math.min(width * 0.055, 62));
  fill(255, 255, 255, 255 * alpha);
  text("토끼 5초 정지!", width / 2, height * 0.42);

  noFill();
  stroke(160, 225, 255, 210 * alpha * pulse);
  strokeWeight(4);
  circle(width / 2, height * 0.38, Math.min(width, height) * 0.34);
  pop();
}

/* ------------------------------------------------------------------ */
/* 결과 연출                                                           */
/* ------------------------------------------------------------------ */

function spawnConfetti() {
  confetti = [];
  for (let i = 0; i < 120; i += 1) {
    confetti.push({
      x: Math.random() * width,
      y: -Math.random() * height * 0.6,
      vx: Math.random() * 80 - 40,
      vy: 60 + Math.random() * 140,
      size: 4 + Math.random() * 8,
      rot: Math.random() * TWO_PI,
      spin: Math.random() * 5 - 2.5,
      color: [
        [255, 201, 87],
        [255, 147, 111],
        [96, 197, 149],
        [124, 190, 255],
        [255, 255, 255],
      ][Math.floor(Math.random() * 5)],
    });
  }
}

function drawConfetti(dt) {
  if (!confetti.length) return;
  for (const c of confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.spin * dt;
    if (c.y > height + 20) c.y = -20;
    push();
    translate(c.x, c.y);
    rotate(c.rot);
    noStroke();
    fill(c.color[0], c.color[1], c.color[2], 200);
    rect(-c.size / 2, -c.size / 4, c.size, c.size / 2, 1);
    pop();
  }
  // 결과 오버레이가 떠도 뒤에서 계속 내린다.
}

function mod(n, m) {
  return ((n % m) + m) % m;
}
