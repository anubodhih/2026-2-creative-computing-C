// game.js — 「설날 떡국 피하기」 게임 규칙 (2인 협력)
//
// p5.js 화면(sketch.js)과 분리해 규칙만 담당한다.
// 화면 코드는 이 상태를 읽어 그리기만 하고, 입력은 update(dt, {p1, p2})와 swingSpoon()으로 전달한다.
//
// P1: A/D 이동, Space 휘두르기
// P2: ←/→ 이동, ↑ 휘두르기
// 하트 3칸은 둘이 함께 나눠 쓰고, 떡국을 맞은 사람만 나이를 한 살 먹는다.

const WORLD_W = 480;
const WORLD_H = 270;
const GROUND_Y = 246;

const CONFIG = {
  surviveMs: 180000, // 3분 경기
  playerHearts: 2, // 각자 2칸
  stunMs: 5000, // 하트를 다 잃으면 5초 기절
  reviveInvulnMs: 1400,
  moveSpeed: 152, // world px / sec
  slowPerAge: 0.03, // 나이 1살당 이동 속도 -3%
  minSpeedMul: 0.75, // 아무리 늙어도 75% 속도는 유지
  invulnMs: 1300,
  swingCooldownMs: 430,
  swingActiveMs: 200,
  swingReach: 44,
  comboWindowMs: 2200,
  resultRevealMs: 900,
};

const TYPES = {
  bowl: { w: 14, h: 10, score: 100, speed: 1.0 },
  pot: { w: 22, h: 15, score: 170, speed: 0.84 },
  cake: { w: 8, h: 6, score: 70, speed: 1.34 },
};

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpN = (a, b, t) => a + (b - a) * t;
const smoothN = (t) => t * t * (3 - 2 * t);

class Game {
  constructor() {
    this.onEvent = null;
    this.state = "title"; // title | playing | result
    this.reset();
  }

  emit(type, data = {}) {
    if (typeof this.onEvent === "function") this.onEvent(type, data);
  }

  makePlayer(x, facing) {
    return {
      x,
      y: GROUND_Y - 22,
      facing,
      vx: 0,
      walking: false,
      invuln: 0,
      hearts: CONFIG.playerHearts,
      stun: 0,
      stunCount: 0,
      ageGain: 0,
      deflected: 0,
      combo: 0,
      bestCombo: 0,
      lastDeflectAt: -99999,
      swing: { active: 0, cooldown: 0 },
    };
  }

  reset() {
    this.players = {
      p1: this.makePlayer(182, 1),
      p2: this.makePlayer(298, -1),
    };

    this.score = 0;
    this.hits = 0;

    this.objects = [];
    this.warnings = [];
    this.floaters = [];
    this.particles = [];

    this.elapsed = 0;
    this.sinceResult = 0;
    this.spawnTimer = 800;
    this.shake = 0;
    this.result = null;
    this.stage = 0;
    this.animTime = 0;
  }

  get timeLeftMs() {
    return Math.max(0, CONFIG.surviveMs - this.elapsed);
  }

  get timeRatio() {
    return clampN(this.timeLeftMs / CONFIG.surviveMs, 0, 1);
  }

  get difficulty() {
    return clampN(this.elapsed / CONFIG.surviveMs, 0, 1);
  }

  get stageName() {
    return ["여유", "분주", "긴박"][this.stage] || "여유";
  }

  get ageTotal() {
    return this.players.p1.ageGain + this.players.p2.ageGain;
  }

  get bestCombo() {
    return Math.max(this.players.p1.bestCombo, this.players.p2.bestCombo);
  }

  start() {
    this.reset();
    this.state = "playing";
    this.emit("start");
  }

  // ---------------------------------------------------------------- update

  update(dt, input = {}) {
    this.animTime += dt;
    this.shake = Math.max(0, this.shake - dt * 0.02);
    this.updateEffects(dt);

    if (this.state === "result") {
      this.sinceResult += dt;
      return;
    }
    if (this.state !== "playing") return;

    this.elapsed += dt;

    // 난이도 구간
    const t = this.difficulty;
    const stage = t < 0.33 ? 0 : t < 0.68 ? 1 : 2;
    if (stage !== this.stage) {
      this.stage = stage;
      this.emit("stage", { stage });
    }

    // 두 플레이어 이동 + 개별 쿨타임
    for (const id of ["p1", "p2"]) {
      const p = this.players[id];

      p.invuln = Math.max(0, p.invuln - dt);
      p.swing.active = Math.max(0, p.swing.active - dt);
      p.swing.cooldown = Math.max(0, p.swing.cooldown - dt);

      // 기절 중에는 움직이지 못하고, 5초가 지나면 하트 2칸으로 복귀한다.
      if (p.stun > 0) {
        p.stun = Math.max(0, p.stun - dt);
        p.walking = false;
        p.vx = 0;
        if (p.stun === 0) this.revivePlayer(id);
        continue;
      }

      const dir = clampN(input[id] || 0, -1, 1);

      // 나이를 먹을수록 이동이 조금씩 느려진다. (최대 25%까지만)
      const speedMul = Math.max(CONFIG.minSpeedMul, 1 - p.ageGain * CONFIG.slowPerAge);
      p.vx = dir * CONFIG.moveSpeed * speedMul;
      p.x = clampN(p.x + p.vx * (dt / 1000), 24, WORLD_W - 24);
      p.walking = Math.abs(dir) > 0.15;
      if (dir > 0.2) p.facing = 1;
      else if (dir < -0.2) p.facing = -1;
    }

    // 생존 점수
    this.score += dt * 0.02;

    // 낙하 생성
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnPattern();
      this.spawnTimer = this.nextSpawnDelay();
    }

    // 예고 표시 → 실제 낙하
    for (let i = this.warnings.length - 1; i >= 0; i--) {
      const w = this.warnings[i];
      w.t -= dt;
      if (w.t <= 0) {
        this.dropObject(w.x, w.type);
        this.warnings.splice(i, 1);
      }
    }

    // 낙하물
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const o = this.objects[i];

      if (o.state === "fall") {
        o.y += o.vy * (dt / 1000);
        o.x += Math.sin(this.animTime * 0.004 + o.phase) * o.sway * (dt / 1000);
        o.x = clampN(o.x, o.w / 2 + 6, WORLD_W - o.w / 2 - 6);

        if (o.y > GROUND_Y - 3) {
          this.splash(o.x, GROUND_Y - 4, o);
          this.objects.splice(i, 1);
          continue;
        }
      } else if (o.state === "fly") {
        o.x += o.vx * (dt / 1000);
        o.y += o.vy * (dt / 1000);
        o.vy += 560 * (dt / 1000);
        if (o.y > WORLD_H + 30 || o.x < -40 || o.x > WORLD_W + 40) {
          this.objects.splice(i, 1);
          continue;
        }
      }

      if (o.state !== "fall") continue;

      let hitBy = null;
      for (const id of ["p1", "p2"]) {
        const p = this.players[id];
        if (p.invuln > 0 || p.stun > 0) continue;
        if (this.overlap(this.playerRect(p), this.objectRect(o))) {
          hitBy = id;
          break;
        }
      }

      if (hitBy) {
        this.takeHit(o, hitBy);
        this.objects.splice(i, 1);
        if (this.state === "result") break;
      }
    }

    // 게임이 끝났으면 이번 프레임의 나머지 판정은 건너뛴다.
    if (this.state !== "playing") return;

    // 숟가락 쳐내기 판정 (플레이어별)
    for (const id of ["p1", "p2"]) {
      if (this.players[id].swing.active > 0) this.tryDeflect(id);
    }

    if (this.elapsed >= CONFIG.surviveMs) this.finish("time");
  }

  nextSpawnDelay() {
    const t = smoothN(this.difficulty);
    return lerpN(1060, 340, t) * (0.86 + Math.random() * 0.3);
  }

  baseFallSpeed() {
    return lerpN(60, 140, smoothN(this.difficulty));
  }

  randX(type) {
    const w = TYPES[type].w;
    const min = 22 + w / 2;
    const max = WORLD_W - 22 - w / 2;
    let x = min + Math.random() * (max - min);

    // 초반에는 두 플레이어 머리 위로 바로 떨어지지 않게 한다.
    if (this.elapsed < 14000) {
      for (let i = 0; i < 10; i++) {
        const nearP1 = Math.abs(x - this.players.p1.x) < 34;
        const nearP2 = Math.abs(x - this.players.p2.x) < 34;
        if (!nearP1 && !nearP2) break;
        x = min + Math.random() * (max - min);
      }
    }
    return x;
  }

  spawnPattern() {
    const t = this.difficulty;
    const r = Math.random();
    const warn = lerpN(560, 330, smoothN(t));

    if (r < 0.34 + 0.22 * (1 - t)) {
      this.queueDrop(this.randX("bowl"), "bowl", warn);
      return;
    }
    if (r < 0.56 && t > 0.1) {
      const cx = this.randX("bowl");
      this.queueDrop(clampN(cx - 30, 26, WORLD_W - 26), "bowl", warn);
      this.queueDrop(clampN(cx + 30, 26, WORLD_W - 26), "bowl", warn + 60);
      return;
    }
    if (r < 0.72 && t > 0.28) {
      this.queueDrop(this.randX("pot"), "pot", warn + 90);
      return;
    }
    if (r < 0.9 && t > 0.4) {
      const cx = this.randX("cake");
      const n = t > 0.7 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        this.queueDrop(clampN(cx + (i - 1) * 26, 24, WORLD_W - 24), "cake", warn + i * 110);
      }
      return;
    }
    this.queueDrop(this.randX("bowl"), "bowl", warn);
  }

  queueDrop(x, type, delay) {
    if (this.warnings.length > 14) this.warnings.shift();
    this.warnings.push({ x, type, t: delay, total: delay });
  }

  dropObject(x, type) {
    const def = TYPES[type];
    this.objects.push({
      x,
      y: 44,
      w: def.w,
      h: def.h,
      type,
      vy: this.baseFallSpeed() * def.speed * (0.94 + Math.random() * 0.12),
      vx: 0,
      state: "fall",
      phase: Math.random() * Math.PI * 2,
      sway: type === "cake" ? 18 : 7,
    });
    this.emit("drop", { type });
  }

  // ---------------------------------------------------------------- input

  swingSpoon(playerId = "p1", direction = null) {
    if (this.state !== "playing") return false;
    const p = this.players[playerId];
    if (!p) return false;
    if (p.stun > 0) return false;
    if (p.swing.cooldown > 0) return false;

    if (direction === "left") p.facing = -1;
    else if (direction === "right") p.facing = 1;

    p.swing.cooldown = CONFIG.swingCooldownMs;
    p.swing.active = CONFIG.swingActiveMs;
    this.emit("swing", { player: playerId, facing: p.facing });
    return true;
  }

  playerRect(p) {
    return { x: p.x - 5, y: p.y + 4, w: 10, h: 20 };
  }

  objectRect(o) {
    return { x: o.x - o.w / 2, y: o.y - o.h / 2, w: o.w, h: o.h };
  }

  swingRect(p) {
    const f = p.facing;
    return {
      x: f > 0 ? p.x + 3 : p.x - 3 - CONFIG.swingReach,
      y: p.y - 2,
      w: CONFIG.swingReach,
      h: 27,
    };
  }

  overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  tryDeflect(playerId) {
    const p = this.players[playerId];
    if (p.stun > 0) return;
    const sr = this.swingRect(p);

    for (const o of this.objects) {
      if (o.state !== "fall") continue;
      if (!this.overlap(sr, this.objectRect(o))) continue;

      const f = p.facing;
      o.state = "fly";
      o.vx = f * (210 + Math.random() * 90);
      o.vy = -190 - Math.random() * 70;
      p.deflected += 1;

      const now = this.animTime;
      p.combo = now - p.lastDeflectAt <= CONFIG.comboWindowMs ? p.combo + 1 : 1;
      p.lastDeflectAt = now;
      p.bestCombo = Math.max(p.bestCombo, p.combo);

      const base = TYPES[o.type].score;
      const gain = Math.round(base + (p.combo - 1) * 25);
      this.score += gain;

      this.addFloater(`+${gain}`, o.x, o.y - 4, "#ffe6a8", 7);
      if (p.combo >= 3) {
        this.addFloater(`P${playerId === "p1" ? 1 : 2} x${p.combo}!`, p.x, p.y - 20, playerId === "p1" ? "#f2c14e" : "#7ad7c6", 6.2);
      }
      this.addParticles(o.x, o.y, 8, ["#fff4d6", "#f2c14e", "#5ab0a0"], 90);
      this.shake = Math.max(this.shake, 1.2);
      this.emit("deflect", { player: playerId, combo: p.combo });
    }
  }

  takeHit(o, playerId) {
    if (this.state !== "playing") return;
    const p = this.players[playerId];
    if (p.stun > 0) return;

    this.hits += 1;
    p.hearts = Math.max(0, p.hearts - 1);
    p.ageGain += 1;
    p.combo = 0;
    p.invuln = CONFIG.invulnMs;
    this.shake = 5;

    this.addFloater("나이 +1", p.x, p.y - 14, "#ffb4a0", 8);
    this.addParticles(o.x, o.y, 16, ["#fff4d6", "#e05a45", "#f2c14e"], 130);

    // 하트를 모두 잃으면 5초 기절 후 하트 2칸으로 복귀한다.
    if (p.hearts <= 0) {
      p.stun = CONFIG.stunMs;
      p.stunCount += 1;
      p.swing.active = 0;
      p.combo = 0;
      this.addFloater("기절! 5초", p.x, p.y - 28, "#ff9c8c", 9);
      this.emit("stun", { player: playerId });
    }

    this.emit("hit", { player: playerId, hearts: p.hearts });
  }

  revivePlayer(playerId) {
    const p = this.players[playerId];
    p.hearts = CONFIG.playerHearts;
    p.invuln = CONFIG.reviveInvulnMs;
    p.swing.active = 0;
    p.swing.cooldown = 0;
    p.combo = 0;

    this.addFloater("하트 2칸!", p.x, p.y - 24, "#9ef0b8", 8);
    this.addParticles(p.x, p.y + 12, 12, ["#9ef0b8", "#fff4d6", "#f2c14e"], 90);
    this.emit("revive", { player: playerId });
  }

  // ---------------------------------------------------------------- effects

  addFloater(text, x, y, color, size = 7) {
    this.floaters.push({ text, x, y, color, size, life: 1, vy: -24 });
    if (this.floaters.length > 24) this.floaters.shift();
  }

  addParticles(x, y, count, colors, spread = 100) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = spread * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.7 + Math.random() * 0.5,
        max: 1.2,
        size: 1 + Math.floor(Math.random() * 2),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    if (this.particles.length > 180) this.particles.splice(0, this.particles.length - 180);
  }

  splash(x, y, o) {
    this.addParticles(x, y, o.type === "pot" ? 12 : 7, ["#fff4d6", "#e9d9b4", "#e05a45"], 70);
    this.emit("splat", { type: o.type });
  }

  updateEffects(dt) {
    const s = dt / 1000;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.y += f.vy * s;
      f.life -= s * 1.15;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.vy += 420 * s;
      p.life -= s;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- result

  finish(kind = "time") {
    if (this.state === "result") return;

    const p1 = this.players.p1;
    const p2 = this.players.p2;
    const d1 = p1.deflected;
    const d2 = p2.deflected;

    // 3분 종료: 많이 쳐낸 쪽 승리
    let winner = "tie";
    if (d1 > d2) winner = "p1";
    else if (d2 > d1) winner = "p2";

    const name = winner === "p1" ? "P1" : "P2";
    let title;
    let lines;
    let accent;

    const ageLine =
      p1.ageGain === 0 && p2.ageGain === 0
        ? "둘 다 떡국 한 그릇도 먹지 않았다!"
        : `나이 P1 +${p1.ageGain} · P2 +${p2.ageGain}`;

    // P1은 받침이 있어 '이', P2는 '가'
    const subj = (n) => (n === "P1" ? "이" : "가");

    if (winner === "tie") {
      title = "무승부!";
      accent = "tie";
      lines = [
        `3분 동안 둘 다 ${d1}그릇씩 쳐냈다.`,
        "다음 설날에 다시 붙자!",
        ageLine,
      ];
    } else {
      title = `${name} 승리!`;
      accent = winner === "p1" ? "gold" : "jade";
      lines = [
        `P1 ${d1}그릇 · P2 ${d2}그릇`,
        `${name}${subj(name)} 떡국을 가장 많이 쳐냈다!`,
        ageLine,
      ];
    }

    this.state = "result";
    this.sinceResult = 0;
    this.result = {
      kind: "time",
      winner,
      p1Deflected: d1,
      p2Deflected: d2,
      p1Stun: p1.stunCount,
      p2Stun: p2.stunCount,
      p1Age: p1.ageGain,
      p2Age: p2.ageGain,
      p1Hearts: p1.hearts,
      p2Hearts: p2.hearts,
      score: Math.floor(this.score),
      bestCombo: this.bestCombo,
      elapsedMs: Math.min(this.elapsed, CONFIG.surviveMs),
      title,
      lines,
      accent,
    };

    this.emit("finish", { kind: "time", winner });
  }
}
