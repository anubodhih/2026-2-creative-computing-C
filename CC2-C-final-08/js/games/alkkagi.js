/* 알까기 — 디지털아트전공 · 충돌의 미학
   고개를 좌우로 돌려 조준하고 2초 뒤 자동 발사. 5번의 기회. */

window.AlkkagiGame = (() => {
  const AIM_TIME = 2.0;
  const SHOT_TIME = 0.48;
  const RESULT_TIME = 0.65;
  const STONE_RADIUS = 27;
  const PLAYER_RADIUS = 15;
  const HIT_RADIUS = STONE_RADIUS + PLAYER_RADIUS;

  function create({ ctx, width, height, callbacks }) {
    let phase = "ready";
    let phaseTime = 0;
    let readyTime = 0;
    let round = 0;
    let successes = 0;
    let results = [];
    let stones = [];
    let aimX = 0.5;
    let targetAimX = 0.5;
    let headMissing = 0;
    let shotFrom = null;
    let shotTo = null;
    let shotHitStone = null;
    let shotProgress = 0;
    let outcome = null;
    let message = "";
    let particles = [];
    let finished = false;

    function resetStones() {
      stones = [
        { x: 0.22, y: 0.27, alive: true, label: "1" },
        { x: 0.5, y: 0.2, alive: true, label: "2" },
        { x: 0.78, y: 0.27, alive: true, label: "3" },
        { x: 0.34, y: 0.47, alive: true, label: "4" },
        { x: 0.66, y: 0.47, alive: true, label: "5" },
      ];
      aimX = 0.5;
      targetAimX = 0.5;
    }

    resetStones();

    const playerStart = () => ({ x: width * 0.5, y: height * 0.86 });
    const aimTop = () => ({ x: width * aimX, y: -height * 0.12 });

    function headYaw() {
      const pose = Camera.getPose();
      if (!pose) return null;
      const nose = Camera.getPoint(pose, "nose");
      const leftEar = Camera.getPoint(pose, "left_ear");
      const rightEar = Camera.getPoint(pose, "right_ear");
      if (!nose || !leftEar || !rightEar) return null;
      if (
        (nose.confidence ?? 1) < 0.2 ||
        (leftEar.confidence ?? 1) < 0.2 ||
        (rightEar.confidence ?? 1) < 0.2
      ) {
        return null;
      }
      const mid = (leftEar.x + rightEar.x) / 2;
      const span = Math.abs(rightEar.x - leftEar.x);
      if (span < 22) return null;
      return (nose.x - mid) / span;
    }

    function startRound() {
      phase = "aim";
      phaseTime = 0;
      outcome = null;
      message = "";
      shotProgress = 0;
      shotHitStone = null;
      callbacks.onRoundStart(round);
    }

    function findHitStone() {
      const from = playerStart();
      const to = aimTop();
      let best = null;
      let bestT = Infinity;

      for (const stone of stones) {
        if (!stone.alive) continue;
        const sx = stone.x * width;
        const sy = stone.y * height;
        const distance = GameUtil.pointSegmentDistance(sx, sy, from.x, from.y, to.x, to.y);
        if (distance > HIT_RADIUS) continue;

        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const lengthSq = dx * dx + dy * dy;
        const t = lengthSq
          ? ((sx - from.x) * dx + (sy - from.y) * dy) / lengthSq
          : 0;
        if (t < 0 || t > 1) continue;
        if (t < bestT) {
          bestT = t;
          best = stone;
        }
      }
      return best;
    }

    function fire() {
      phase = "shot";
      phaseTime = 0;
      shotFrom = playerStart();
      shotHitStone = findHitStone();
      const top = aimTop();
      if (shotHitStone) {
        shotTo = {
          x: shotHitStone.x * width,
          y: shotHitStone.y * height,
        };
      } else {
        shotTo = top;
      }
      AudioFX.throw();
    }

    function endRound(success) {
      outcome = success;
      results[round] = success;
      if (success) {
        successes += 1;
        AudioFX.hit();
        message = "명중!";
        for (let i = 0; i < 18; i += 1) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.5 + Math.random() * 4;
          particles.push({
            x: shotTo.x,
            y: shotTo.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
            color: i % 2 ? "#e0a93b" : "#fff8ee",
          });
        }
      } else {
        AudioFX.miss();
        message = "빗나감";
      }
      callbacks.onRoundResult(round, success);
      phase = "result";
      phaseTime = 0;
    }

    function updateParticles(dt) {
      for (const particle of particles) {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vx *= 0.95;
        particle.vy *= 0.95;
        particle.life -= dt * 1.6;
      }
      particles = particles.filter((particle) => particle.life > 0);
    }

    function update(dt) {
      phaseTime += dt;
      updateParticles(dt);

      const yaw = headYaw();
      if (yaw != null) {
        headMissing = 0;
        targetAimX = GameUtil.clamp(0.5 + yaw * 2.1, 0.12, 0.88);
        aimX = GameUtil.lerp(aimX, targetAimX, 0.2);
      } else {
        headMissing += dt;
      }

      if (phase === "ready") {
        readyTime = yaw != null ? readyTime + dt : 0;
        if (readyTime > 0.55) startRound();
        return;
      }

      if (phase === "aim" && phaseTime >= AIM_TIME) {
        fire();
      } else if (phase === "shot") {
        shotProgress = Math.min(1, phaseTime / SHOT_TIME);
        if (shotProgress >= 1) {
          if (shotHitStone) shotHitStone.alive = false;
          endRound(Boolean(shotHitStone));
        }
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
      gradient.addColorStop(0, "#130f1c");
      gradient.addColorStop(0.55, "#241b36");
      gradient.addColorStop(1, "#0b0910");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.fillStyle = "rgba(107, 76, 154, .18)";
      ctx.beginPath();
      ctx.arc(width / 2, height * 0.35, 300, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "rgba(244, 239, 226, .12)";
      ctx.lineWidth = 3;
      GameUtil.roundRect(ctx, 54, 70, width - 108, height - 124, 22);
      ctx.stroke();
      ctx.restore();
    }

    function drawStones() {
      for (const stone of stones) {
        if (!stone.alive) continue;
        const x = stone.x * width;
        const y = stone.y * height;
        ctx.save();
        ctx.fillStyle = "rgba(0, 0, 0, .4)";
        ctx.beginPath();
        ctx.ellipse(x + 5, y + 8, STONE_RADIUS, STONE_RADIUS * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();

        const gradient = ctx.createRadialGradient(
          x - 8,
          y - 10,
          4,
          x,
          y,
          STONE_RADIUS
        );
        gradient.addColorStop(0, "#6a6a72");
        gradient.addColorStop(0.55, "#24242b");
        gradient.addColorStop(1, "#09090c");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, STONE_RADIUS, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(255,248,238,.65)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, STONE_RADIUS, 0, Math.PI * 2);
        ctx.stroke();

        GameUtil.drawText(ctx, stone.label, x, y + 1, 13, "rgba(255,248,238,.75)", "900");
        ctx.restore();
      }
    }

    function drawAim() {
      if (phase === "result" || phase === "shot") return;
      const from = playerStart();
      const top = aimTop();
      ctx.save();
      ctx.strokeStyle = "rgba(255, 159, 224, .8)";
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = "rgba(255, 159, 224, .95)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(top.x, 54, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(top.x - 26, 54);
      ctx.lineTo(top.x + 26, 54);
      ctx.moveTo(top.x, 28);
      ctx.lineTo(top.x, 80);
      ctx.stroke();
      ctx.restore();
    }

    function drawPlayer() {
      let x = width * 0.5;
      let y = height * 0.86;
      let scale = 1;

      if (phase === "shot") {
        const t = GameUtil.easeOutCubic(shotProgress);
        x = GameUtil.lerp(shotFrom.x, shotTo.x, t);
        y = GameUtil.lerp(shotFrom.y, shotTo.y, t);
        scale = 1 - t * 0.35;
      }

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 7, PLAYER_RADIUS * 1.2, PLAYER_RADIUS * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();

      const gradient = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, PLAYER_RADIUS);
      gradient.addColorStop(0, "#ffffff");
      gradient.addColorStop(1, "#cfd6df");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER_RADIUS * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#8ec5ff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER_RADIUS * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (phase === "aim") {
        const progress = Math.min(1, phaseTime / AIM_TIME);
        ctx.save();
        ctx.strokeStyle = progress > 0.75 ? "#ff9fe0" : "rgba(224, 169, 59, .9)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(
          width * 0.5,
          height * 0.86,
          30,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * (1 - progress)
        );
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawParticles() {
      for (const particle of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, particle.life);
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, 3 + particle.life * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function draw() {
      drawBackground();
      drawAim();
      drawStones();
      drawPlayer();
      drawParticles();

      if (phase === "aim") {
        const remain = Math.max(0, AIM_TIME - phaseTime);
        GameUtil.drawText(
          ctx,
          `발사까지 ${remain.toFixed(1)}초`,
          width / 2,
          height * 0.135,
          20,
          "#ff9fe0"
        );
      } else if (phase === "result") {
        GameUtil.drawText(
          ctx,
          message,
          width / 2,
          height * 0.78,
          40,
          outcome ? "#7ddfb0" : "#ff8b7c"
        );
      } else if (phase === "ready") {
        GameUtil.drawText(ctx, "고개를 보여주세요", width / 2, height * 0.78, 32, "#e0a93b");
      }

      if (headMissing > 0.6 && phase !== "result") {
        GameUtil.drawText(
          ctx,
          "상체가 보이게 앉아주세요 · 고개를 좌우로 돌려 조준",
          width / 2,
          height * 0.94,
          15,
          "#e0a93b",
          "800"
        );
      } else {
        GameUtil.drawText(
          ctx,
          "고개를 좌우로 돌려 조준하세요",
          width / 2,
          height * 0.94,
          15,
          "rgba(244,239,226,.55)",
          "800"
        );
      }

      GameUtil.drawText(ctx, `${successes} / 5 학점`, 28, 30, 15, "#e0a93b", "900", "left");
    }

    function stop() {
      finished = true;
    }

    return { update, draw, stop };
  }

  return { create };
})();
