/* 제기차기 — 무용전공 · 발끝의 리듬
   카운트다운에 맞춰 발목을 들어올리면 성공. 5회의 기회. */

window.JegiGame = (() => {
  const COUNTDOWN = 1.15;
  const WINDOW = 0.55;
  const RESULT = 0.7;
  const KICK_RISE = 0.05;

  function create({ ctx, width, height, callbacks }) {
    let phase = "ready";
    let phaseTime = 0;
    let readyTime = 0;
    let round = 0;
    let successes = 0;
    let results = [];
    let baselines = { left: null, right: null };
    let kickDetected = false;
    let jegiY = 0.58;
    let jegiV = 0;
    let flash = 0;
    let countStep = -1;
    let outcome = null;
    let finished = false;

    function anklePoints() {
      const pose = Camera.getPose();
      if (!pose) return { left: null, right: null };
      const left = Camera.getPoint(pose, "left_ankle");
      const right = Camera.getPoint(pose, "right_ankle");
      return {
        left: left && left.confidence > 0.2 ? Camera.norm(left) : null,
        right: right && right.confidence > 0.2 ? Camera.norm(right) : null,
      };
    }

    function startRound() {
      phase = "countdown";
      phaseTime = 0;
      baselines = { left: null, right: null };
      kickDetected = false;
      outcome = null;
      countStep = -1;
      jegiY = 0.58;
      jegiV = 0;
      callbacks.onRoundStart(round);
    }

    function update(dt) {
      phaseTime += dt;
      const ankles = anklePoints();
      const hasAnkle = Boolean(ankles.left || ankles.right);

      if (phase === "ready") {
        readyTime = hasAnkle ? readyTime + dt : 0;
        if (readyTime > 0.55) startRound();
        return;
      }

      if (phase === "countdown") {
        if (ankles.left) {
          baselines.left =
            baselines.left == null
              ? ankles.left.y
              : baselines.left * 0.9 + ankles.left.y * 0.1;
        }
        if (ankles.right) {
          baselines.right =
            baselines.right == null
              ? ankles.right.y
              : baselines.right * 0.9 + ankles.right.y * 0.1;
        }

        const step = Math.floor(phaseTime / (COUNTDOWN / 3));
        if (step !== countStep) {
          countStep = step;
          if (step < 3) AudioFX.count(step);
        }

        if (phaseTime >= COUNTDOWN) {
          phase = "window";
          phaseTime = 0;
          AudioFX.go();
        }
      } else if (phase === "window") {
        if (!kickDetected) {
          const riseLeft =
            ankles.left && baselines.left != null
              ? baselines.left - ankles.left.y
              : -1;
          const riseRight =
            ankles.right && baselines.right != null
              ? baselines.right - ankles.right.y
              : -1;

          if (Math.max(riseLeft, riseRight) > KICK_RISE) {
            kickDetected = true;
            outcome = true;
            successes += 1;
            results[round] = true;
            flash = 1;
            jegiY = 0.58;
            jegiV = -1.75;
            AudioFX.success();
            callbacks.onRoundResult(round, true);
            phase = "result";
            phaseTime = 0;
          }
        }

        if (phase === "window" && phaseTime >= WINDOW) {
          if (!kickDetected) {
            outcome = false;
            results[round] = false;
            AudioFX.fail();
            callbacks.onRoundResult(round, false);
            phase = "result";
            phaseTime = 0;
          }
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

      if (phase === "window" || phase === "result") {
        jegiV += 4.2 * dt;
        jegiY += jegiV * dt;
        if (jegiY > 0.79) {
          jegiY = 0.79;
          jegiV = 0;
        }
      }

      flash = Math.max(0, flash - dt * 2.8);
    }

    function drawBackground() {
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, "#191d1a");
      gradient.addColorStop(0.55, "#263029");
      gradient.addColorStop(1, "#111512");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.strokeStyle = "rgba(244, 239, 226, .08)";
      ctx.lineWidth = 1;
      for (let x = 40; x < width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 40; y < height; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = "rgba(224, 169, 59, .10)";
      ctx.beginPath();
      ctx.arc(width / 2, height * 0.36, 210, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#0b0f0c";
      ctx.fillRect(0, height * 0.8, width, height * 0.2);
      ctx.strokeStyle = "rgba(224, 169, 59, .5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.8);
      ctx.lineTo(width, height * 0.8);
      ctx.stroke();
    }

    function drawRing() {
      const cx = width / 2;
      const cy = height * 0.34;
      const radius = 104;
      let progress = 0;
      let color = "rgba(244, 239, 226, .25)";

      if (phase === "countdown") {
        progress = Math.min(1, phaseTime / COUNTDOWN);
        color = "#e0a93b";
      } else if (phase === "window") {
        progress = 1;
        color = "#7ddfb0";
      } else if (phase === "result") {
        progress = 1;
        color = outcome ? "#7ddfb0" : "#d1462f";
      }

      ctx.save();
      ctx.lineWidth = 10;
      ctx.strokeStyle = "rgba(244, 239, 226, .14)";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
      ctx.restore();

      if (phase === "countdown") {
        const count = Math.max(1, 3 - countStep);
        GameUtil.drawText(ctx, String(count), cx, cy - 4, 76, "#fff8ee");
        GameUtil.drawText(ctx, "준비...", cx, cy + 58, 17, "rgba(244,239,226,.65)", "800");
      } else if (phase === "window") {
        GameUtil.drawText(ctx, "킥!", cx, cy - 8, 72, "#7ddfb0");
        GameUtil.drawText(ctx, "지금 발을 들어올려!", cx, cy + 58, 17, "#d9efe3", "800");
      } else if (phase === "result") {
        GameUtil.drawText(ctx, outcome ? "성공!" : "실패", cx, cy - 10, 58, outcome ? "#7ddfb0" : "#ff8b7c");
        GameUtil.drawText(ctx, outcome ? "+1학점" : "다음 기회에", cx, cy + 52, 17, "rgba(244,239,226,.7)", "800");
      } else if (phase === "ready") {
        GameUtil.drawText(ctx, "준비", cx, cy - 6, 56, "#e0a93b");
        GameUtil.drawText(ctx, "발이 화면에 보이게 서주세요", cx, cy + 54, 17, "rgba(244,239,226,.75)", "800");
      }
    }

    function drawJegi() {
      const x = width / 2;
      const y = height * jegiY;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(phase === "result" && outcome ? -0.25 : 0.15);

      ctx.strokeStyle = "#e0a93b";
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.quadraticCurveTo(i * 10, -30, i * 17, -55);
        ctx.stroke();
      }

      ctx.fillStyle = "#fff8ee";
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d1462f";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = "#d1462f";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawFeet() {
      const ankles = anklePoints();
      const feet = [
        { point: ankles.left, baseline: baselines.left, label: "L" },
        { point: ankles.right, baseline: baselines.right, label: "R" },
      ];

      for (const foot of feet) {
        if (!foot.point) continue;
        const x = foot.point.x * width;
        const y = foot.point.y * height;
        const active = phase === "window";
        const color = active ? "#7ddfb0" : "rgba(224, 169, 59, .8)";

        if (foot.baseline != null) {
          const baseY = foot.baseline * height;
          ctx.save();
          ctx.strokeStyle = "rgba(244, 239, 226, .22)";
          ctx.setLineDash([5, 7]);
          ctx.beginPath();
          ctx.moveTo(x - 34, baseY);
          ctx.lineTo(x + 34, baseY);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = active ? "rgba(125, 223, 176, .28)" : "rgba(224, 169, 59, .18)";
        ctx.fill();
        GameUtil.drawText(ctx, foot.label, x, y, 12, color, "900");
        ctx.restore();
      }

      if (!ankles.left && !ankles.right) {
        GameUtil.drawText(
          ctx,
          "발이 보이지 않아요 · 한 걸음 뒤로 가주세요",
          width / 2,
          height * 0.89,
          17,
          "#e0a93b",
          "800"
        );
      }
    }

    function draw() {
      drawBackground();
      drawRing();
      drawJegi();
      drawFeet();

      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.16})`;
        ctx.fillRect(0, 0, width, height);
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
