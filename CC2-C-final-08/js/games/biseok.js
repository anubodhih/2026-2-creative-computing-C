/* 비석치기 — 사진전공 · 찰나의 조준
   표시된 표적을 손으로 스윙. 헛스윙은 기회 차감. 5회의 기회. */

window.BiseokGame = (() => {
  const AIM_TIME = 2.2;
  const GRACE = 0.75;
  const RESULT = 0.7;
  const TARGET_RADIUS = 72;
  const SWING_SPEED = 1.6;

  function create({ ctx, width, height, callbacks }) {
    let phase = "ready";
    let phaseTime = 0;
    let readyTime = 0;
    let round = 0;
    let successes = 0;
    let results = [];
    let target = null;
    let handPos = null;
    let prevHand = null;
    let speed = 0;
    let missingTime = 0;
    let trail = [];
    let outcome = null;
    let message = "";
    let flash = 0;
    let hitRipple = 0;
    let finished = false;

    function randomTarget() {
      return {
        x: 0.2 + Math.random() * 0.52,
        y: 0.25 + Math.random() * 0.41,
      };
    }

    function startRound() {
      phase = "aim";
      phaseTime = 0;
      target = randomTarget();
      outcome = null;
      message = "";
      prevHand = null;
      speed = 0;
      callbacks.onRoundStart(round);
    }

    function endRound(success) {
      outcome = success;
      results[round] = success;
      if (success) {
        successes += 1;
        flash = 1;
        hitRipple = 1;
        AudioFX.hit();
        message = "찰나!";
      } else {
        AudioFX.miss();
        message = "헛스윙!";
      }
      callbacks.onRoundResult(round, success);
      phase = "result";
      phaseTime = 0;
    }

    function getHandPoint() {
      const point = Camera.handPoint(Camera.getHand());
      if (!point) return null;
      return { x: point.x * width, y: point.y * height };
    }

    function update(dt) {
      phaseTime += dt;

      const rawHand = getHandPoint();
      if (rawHand) {
        missingTime = 0;
        if (!handPos) {
          handPos = { ...rawHand };
        } else {
          handPos.x = GameUtil.lerp(handPos.x, rawHand.x, 0.5);
          handPos.y = GameUtil.lerp(handPos.y, rawHand.y, 0.5);
        }

        if (prevHand) {
          const instant = GameUtil.dist(handPos.x, handPos.y, prevHand.x, prevHand.y) / Math.max(dt, 0.016);
          speed = speed * 0.7 + instant * 0.3;
        }
        prevHand = { ...handPos };

        trail.push({ x: handPos.x, y: handPos.y, life: 1 });
        if (trail.length > 10) trail.shift();
      } else {
        missingTime += dt;
        speed *= 0.85;
        if (missingTime > 0.4) handPos = null;
        prevHand = null;
      }

      for (const point of trail) point.life -= dt * 3.5;
      trail = trail.filter((point) => point.life > 0);

      if (phase === "ready") {
        readyTime = rawHand ? readyTime + dt : 0;
        if (readyTime > 0.45) startRound();
        return;
      }

      if (phase === "aim") {
        if (handPos && phaseTime > GRACE && speed > SWING_SPEED) {
          const distance = GameUtil.dist(handPos.x, handPos.y, target.x * width, target.y * height);
          if (distance < TARGET_RADIUS) endRound(true);
          else endRound(false);
        } else if (phaseTime >= AIM_TIME) {
          endRound(false);
        }
      } else if (phase === "result") {
        if (phaseTime >= RESULT) {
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

      flash = Math.max(0, flash - dt * 3.2);
      hitRipple = Math.max(0, hitRipple - dt * 2.2);
    }

    function drawBackground() {
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "#101a24");
      gradient.addColorStop(0.5, "#1e3445");
      gradient.addColorStop(1, "#0c1219");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.strokeStyle = "rgba(244, 239, 226, .06)";
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 50) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      const glow = ctx.createRadialGradient(width / 2, height * 0.4, 40, width / 2, height * 0.4, 360);
      glow.addColorStop(0, "rgba(43, 95, 143, .35)");
      glow.addColorStop(1, "rgba(43, 95, 143, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    }

    function drawTarget() {
      if (!target) return;
      const x = target.x * width;
      const y = target.y * height;
      const progress = phase === "aim" ? Math.min(1, phaseTime / AIM_TIME) : 1;
      const radius = TARGET_RADIUS;

      ctx.save();
      if (phase === "aim") {
        ctx.strokeStyle = "rgba(244, 239, 226, .22)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(x, y, radius + 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = phaseTime > GRACE ? "#ff8b7c" : "#e0a93b";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(x, y, radius + 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - progress));
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(244, 239, 226, .10)";
      ctx.strokeStyle = "#dbe8f2";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#ff8b7c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 22, y);
      ctx.lineTo(x + 22, y);
      ctx.moveTo(x, y - 22);
      ctx.lineTo(x, y + 22);
      ctx.stroke();

      ctx.fillStyle = "#ff8b7c";
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      GameUtil.drawText(ctx, "표적", x, y - radius - 32, 13, "rgba(219,232,242,.75)", "800");
    }

    function drawHand() {
      if (!handPos) {
        GameUtil.drawText(ctx, "손을 카메라에 보여주세요", width / 2, height * 0.88, 17, "#e0a93b", "800");
        return;
      }

      ctx.save();
      for (const point of trail) {
        ctx.fillStyle = `rgba(125, 223, 176, ${Math.max(0, point.life) * 0.18})`;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 16 * point.life, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = "#7ddfb0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(handPos.x, handPos.y, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(125, 223, 176, .18)";
      ctx.fill();

      ctx.fillStyle = "#7ddfb0";
      ctx.beginPath();
      ctx.arc(handPos.x, handPos.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function draw() {
      drawBackground();
      drawTarget();
      drawHand();

      if (hitRipple > 0) {
        const x = target ? target.x * width : width / 2;
        const y = target ? target.y * height : height / 2;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 248, 238, ${hitRipple * 0.8})`;
        ctx.lineWidth = 4;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.arc(x, y, TARGET_RADIUS + (1 - hitRipple) * 110 + i * 14, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 248, 238, ${flash * 0.34})`;
        ctx.fillRect(0, 0, width, height);
      }

      if (phase === "result") {
        GameUtil.drawText(
          ctx,
          message,
          width / 2,
          height * 0.17,
          44,
          outcome ? "#7ddfb0" : "#ff8b7c"
        );
      } else if (phase === "ready") {
        GameUtil.drawText(ctx, "손을 보여주세요", width / 2, height * 0.17, 34, "#e0a93b");
      }

      GameUtil.drawText(ctx, `${successes} / 5 학점`, 28, 34, 16, "#e0a93b", "900", "left");
    }

    function stop() {
      finished = true;
    }

    return { update, draw, stop };
  }

  return { create };
})();
