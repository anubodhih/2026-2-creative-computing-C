/* 윷놀이 — 예술경영전공 · 우연의 경영
   제시된 윷 값이 나오도록 손을 아래에서 위로 쓸어 올려 던진다. 기회당 최대 3투척. */

window.YutGame = (() => {
  const THROW_TIME = 0.8;
  const RESULT_TIME = 0.85;
  const RETRY_TIME = 0.6;
  const SWIPE_WINDOW = 0.55;
  const SWIPE_RISE = 0.18;
  const COOLDOWN = 0.9;

  const VALUES = {
    도: { count: 1, color: "#e0a93b" },
    개: { count: 2, color: "#7ddfb0" },
    걸: { count: 3, color: "#8ec5ff" },
    윷: { count: 4, color: "#ff9fe0" },
    모: { count: 5, color: "#ffb86b" },
  };

  const OUTCOME_BY_FLAT = ["모", "도", "개", "걸", "윷"];
  const TARGETS = [
    { key: "도", weight: 0.25 },
    { key: "개", weight: 0.375 },
    { key: "걸", weight: 0.25 },
    { key: "윷", weight: 0.0625 },
    { key: "모", weight: 0.0625 },
  ];

  function create({ ctx, width, height, callbacks }) {
    let phase = "ready";
    let phaseTime = 0;
    let readyTime = 0;
    let round = 0;
    let successes = 0;
    let results = [];
    let target = null;
    let throwsLeft = 3;
    let motionHistory = [];
    let cooldown = 0;
    let throwResult = null;
    let stickFlats = [];
    let stickSeeds = [];
    let outcome = null;
    let message = "";
    let lastRise = 0;
    let finished = false;

    function pickTarget() {
      return GameUtil.weightedPick(TARGETS).key;
    }

    function startRound() {
      phase = "aim";
      phaseTime = 0;
      target = pickTarget();
      throwsLeft = 3;
      motionHistory = [];
      cooldown = 0;
      throwResult = null;
      stickFlats = [];
      stickSeeds = [];
      outcome = null;
      message = "";
      callbacks.onRoundStart(round);
    }

    function makeSticks(flatCount) {
      const flats = [];
      for (let i = 0; i < 4; i += 1) flats.push(i < flatCount);
      for (let i = flats.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [flats[i], flats[j]] = [flats[j], flats[i]];
      }
      stickFlats = flats;
      stickSeeds = Array.from({ length: 4 }, () => 1 + Math.random() * 1.6);
    }

    function endChance(success) {
      outcome = success;
      results[round] = success;
      if (success) {
        successes += 1;
        AudioFX.hit();
        message = "성공!";
      } else {
        AudioFX.miss();
        message = "실패...";
      }
      callbacks.onRoundResult(round, success);
      phase = "result";
      phaseTime = 0;
    }

    function throwYut() {
      throwsLeft -= 1;
      phase = "throw";
      phaseTime = 0;
      cooldown = COOLDOWN;
      motionHistory = [];

      let flatCount = 0;
      for (let i = 0; i < 4; i += 1) {
        if (Math.random() < 0.5) flatCount += 1;
      }
      throwResult = OUTCOME_BY_FLAT[flatCount];
      makeSticks(flatCount);
      AudioFX.throw();
    }

    function updateSwipe(dt) {
      cooldown = Math.max(0, cooldown - dt);
      const wrist = Camera.handWrist(Camera.getHand());
      const now = performance.now();

      if (!wrist) {
        motionHistory = [];
        return 0;
      }

      motionHistory.push({ x: wrist.x, y: wrist.y, t: now });
      while (motionHistory.length > 2 && now - motionHistory[0].t > SWIPE_WINDOW * 1000) {
        motionHistory.shift();
      }

      // 윈도우 안에서 가장 아래(큰 y)였던 지점 대비 현재 손목이 얼마나 올라왔는지
      let lowestY = -Infinity;
      for (const point of motionHistory) {
        if (point.y > lowestY) lowestY = point.y;
      }
      const current = motionHistory[motionHistory.length - 1];
      return Math.max(0, lowestY - current.y);
    }

    function update(dt) {
      phaseTime += dt;

      if (phase === "ready") {
        const wrist = Camera.handWrist(Camera.getHand());
        readyTime = wrist ? readyTime + dt : 0;
        if (readyTime > 0.45) startRound();
        return;
      }

      if (phase === "aim") {
        const rise = updateSwipe(dt);
        lastRise = rise;
        if (rise > SWIPE_RISE && cooldown <= 0 && phaseTime > 0.25) {
          throwYut();
        }
      } else {
        lastRise = 0;
        cooldown = Math.max(0, cooldown - dt);
      }

      if (phase === "throw" && phaseTime >= THROW_TIME) {
        if (throwResult === target) {
          endChance(true);
        } else if (throwsLeft <= 0) {
          endChance(false);
        } else {
          message = "다시!";
          phase = "retry";
          phaseTime = 0;
        }
      } else if (phase === "retry" && phaseTime >= RETRY_TIME) {
        phase = "aim";
        phaseTime = 0;
        motionHistory = [];
        cooldown = 0.25;
      } else if (phase === "result" && phaseTime >= RESULT_TIME) {
        if (round >= 4) {
          phase = "done";
          if (!finished) {
            finished = true;
            callbacks.onFinish(successes);
          }
        } else {
          round += 1;
          startRound();
        }
      }
    }

    function drawBackground() {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, "#0d1913");
      gradient.addColorStop(0.5, "#173326");
      gradient.addColorStop(1, "#09120d");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.strokeStyle = "rgba(125, 223, 176, .10)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.arc(width / 2, height * 0.54, 120 + i * 48, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTargetCard() {
      if (!target) return;
      const info = VALUES[target];
      const cardW = 280;
      const cardH = 116;
      const x = width / 2 - cardW / 2;
      const y = 46;

      ctx.save();
      ctx.fillStyle = "rgba(255, 253, 246, .96)";
      ctx.strokeStyle = "#0b120e";
      ctx.lineWidth = 3;
      GameUtil.roundRect(ctx, x, y, cardW, cardH, 14);
      ctx.fill();
      ctx.stroke();

      GameUtil.drawText(ctx, "목표", x + 26, y + 24, 12, "rgba(27,26,23,.55)", "900", "left");
      GameUtil.drawText(ctx, target, x + 26, y + 74, 52, info.color, "900", "left");

      const dotStart = x + 150;
      for (let i = 0; i < info.count; i += 1) {
        ctx.fillStyle = info.color;
        ctx.beginPath();
        ctx.arc(dotStart + i * 22, y + 63, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      GameUtil.drawText(ctx, `${info.count}칸`, x + 150, y + 92, 12, "rgba(27,26,23,.55)", "900", "left");
      ctx.restore();

      GameUtil.drawText(
        ctx,
        `남은 투척 ${throwsLeft} / 3`,
        width / 2,
        y + cardH + 24,
        14,
        "rgba(244,239,226,.72)",
        "800"
      );
    }

    function drawSticks() {
      const baseY = height * 0.55;
      const progress = phase === "throw" ? Math.min(1, phaseTime / THROW_TIME) : 1;
      const lift = phase === "throw" ? Math.sin(progress * Math.PI) * 110 : 0;

      for (let i = 0; i < 4; i += 1) {
        const seed = stickSeeds[i] || 1.4;
        const x = width / 2 + (i - 1.5) * 78;
        const y = baseY - lift;
        const spin = phase === "throw" ? progress * Math.PI * 2 * seed : 0;
        const showFlat = phase === "throw" ? Math.random() < 0.5 : stickFlats[i];
        const color = showFlat ? "#f4e6c8" : "#5b3b25";

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(spin + (i - 1.5) * 0.05);
        ctx.fillStyle = "rgba(0,0,0,.35)";
        GameUtil.roundRect(ctx, -21, 30, 42, 96, 20);
        ctx.fill();

        ctx.fillStyle = color;
        ctx.strokeStyle = "#1b1a17";
        ctx.lineWidth = 3;
        GameUtil.roundRect(ctx, -21, -48, 42, 96, 20);
        ctx.fill();
        ctx.stroke();

        if (showFlat) {
          ctx.strokeStyle = "rgba(27,26,23,.22)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-11, -34);
          ctx.lineTo(-11, 34);
          ctx.moveTo(0, -34);
          ctx.lineTo(0, 34);
          ctx.moveTo(11, -34);
          ctx.lineTo(11, 34);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawSwipeMeter(rise) {
      const meterW = 300;
      const x = width / 2 - meterW / 2;
      const y = height * 0.84;
      const ratio = Math.min(1, rise / SWIPE_RISE);

      ctx.save();
      ctx.strokeStyle = "rgba(244,239,226,.25)";
      ctx.lineWidth = 2;
      GameUtil.roundRect(ctx, x, y, meterW, 14, 7);
      ctx.stroke();

      ctx.fillStyle = ratio > 0.75 ? "#7ddfb0" : "rgba(224,169,59,.85)";
      GameUtil.roundRect(ctx, x + 2, y + 2, Math.max(0, (meterW - 4) * ratio), 10, 5);
      ctx.fill();

      // 위로 쓸어 올리는 방향 표시
      const arrowX = x + meterW + 26;
      const arrowY = y + 7;
      ctx.strokeStyle = ratio > 0.75 ? "#7ddfb0" : "rgba(224,169,59,.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(arrowX, arrowY + 12);
      ctx.lineTo(arrowX, arrowY - 14);
      ctx.moveTo(arrowX - 7, arrowY - 7);
      ctx.lineTo(arrowX, arrowY - 14);
      ctx.lineTo(arrowX + 7, arrowY - 7);
      ctx.stroke();
      ctx.restore();

      GameUtil.drawText(
        ctx,
        "손을 아래에서 위로 쓸어 올려 윷을 던지세요",
        width / 2,
        y + 36,
        14,
        "rgba(244,239,226,.72)",
        "800"
      );
    }

    function draw() {
      drawBackground();
      drawTargetCard();
      drawSticks();
      if (phase === "aim" || phase === "ready") drawSwipeMeter(lastRise);

      if (phase === "throw") {
        GameUtil.drawText(ctx, "던지는 중...", width / 2, height * 0.78, 18, "rgba(244,239,226,.72)", "800");
      } else if (phase === "result") {
        const info = VALUES[throwResult] || { count: 0 };
        GameUtil.drawText(
          ctx,
          `${throwResult} (${info.count}칸)`,
          width / 2,
          height * 0.78,
          32,
          outcome ? "#7ddfb0" : "#ff8b7c"
        );
        GameUtil.drawText(ctx, message, width / 2, height * 0.78 + 38, 17, "rgba(244,239,226,.7)", "800");
      } else if (phase === "retry") {
        GameUtil.drawText(ctx, "다시!", width / 2, height * 0.78, 30, "#e0a93b");
      } else if (phase === "ready") {
        GameUtil.drawText(ctx, "손을 보여주세요", width / 2, height * 0.76, 30, "#e0a93b");
      }

      GameUtil.drawText(ctx, `${successes} / 5 학점`, 28, 26, 16, "#e0a93b", "900", "left");
    }

    function stop() {
      finished = true;
    }

    return { update, draw, stop };
  }

  return { create };
})();
