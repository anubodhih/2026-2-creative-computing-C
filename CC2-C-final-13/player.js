// 플레이어(토끼/거북이)의 능력치, 입력, 에너지, 충돌 상태를 관리한다.
const PLAYER_CONFIGS = {
  rabbit: {
    name: "토끼",
    playerLabel: "P1",
    baseSpeed: 6.4,
    maxSpeed: 11.0,
    tapImpulse: 1.05,
    drag: 3.6,
    boostMultiplier: 1.12,
    accent: "#ff9f45",
  },
  turtle: {
    name: "거북이",
    playerLabel: "P2",
    baseSpeed: 4.2,
    maxSpeed: 7.2,
    tapImpulse: 0.7,
    drag: 1.6,
    boostMultiplier: 1.06,
    accent: "#3fa786",
  },
};

class Player {
  constructor(type, game) {
    this.type = type;
    this.game = game;
    this.config = PLAYER_CONFIGS[type];

    this.lane = 1;
    this.laneDisplay = 0.5;
    this.speed = this.config.baseSpeed;
    this.distance = 0;
    this.topSpeed = this.speed;

    this.energy = 100;
    this.maxEnergy = 100;

    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.lastTap = -99;
    this.totalTaps = 0;
    this.boostTimer = 0;

    this.restKey = false;
    this.resting = false;
    this.forcedRest = false;
    this.forcedRestTimer = 0;

    this.hitStun = 0;
    this.slowTimer = 0;
    this.shieldTimer = 0;
    this.shieldCooldown = 0;
    this.shake = 0;
    this.flash = 0;
    this.freezeTimer = 0;
    this.palmSkillUsed = false;

    this.collisions = 0;
    this.dodges = 0;
    this.dodgeStreak = 0;

    this.finished = false;
    this.finishTime = null;

    this.runPhase = 0;
    this.popupText = "";
    this.popupTimer = 0;
    this.popupColor = "#ffffff";
  }

  get maxSpeedNow() {
    return this.config.maxSpeed * (this.boostTimer > 0 ? this.config.boostMultiplier : 1);
  }

  get speedRatio() {
    return this.speed / this.maxSpeedNow;
  }

  get progress() {
    return Math.min(1, this.distance / this.game.raceLength);
  }

  get remaining() {
    return Math.max(0, this.game.raceLength - this.distance);
  }

  get isRabbit() {
    return this.type === "rabbit";
  }

  tap() {
    if (this.finished || this.resting || this.forcedRest || this.freezeTimer > 0) return;
    const now = this.game.raceTime;

    if (now - this.lastTap > 0.7) {
      this.combo = 1;
    } else {
      this.combo += 1;
    }
    this.lastTap = now;
    this.comboTimer = 0.72;
    this.totalTaps += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    if (this.combo % 10 === 0) {
      this.boostTimer = Math.max(this.boostTimer, 1.3);
      this.showPopup("BOOST!", "#fff3a6");
    }

    const impulseBonus = this.boostTimer > 0 ? 1.16 : 1;
    this.speed = Math.min(
      this.maxSpeedNow,
      this.speed + this.config.tapImpulse * impulseBonus
    );
  }

  setLane(direction) {
    if (this.finished || this.freezeTimer > 0) return;
    const nextLane = Math.max(0, Math.min(LANE_POSITIONS.length - 1, this.lane + direction));
    if (nextLane !== this.lane) {
      this.lane = nextLane;
    }
  }

  setLaneDirect(lane) {
    if (this.finished || this.freezeTimer > 0) return;
    this.lane = Math.max(0, Math.min(LANE_POSITIONS.length - 1, lane));
  }

  setRest(pressed) {
    if (!this.isRabbit || this.finished) return;
    this.restKey = pressed;
  }

  activateSpecial() {
    if (this.isRabbit || this.finished) return;
    if (this.shieldCooldown > 0) {
      this.showPopup("쿨다운", "#c9d6cc");
      return;
    }
    this.shieldTimer = 2.3;
    this.shieldCooldown = 9;
    this.speed = Math.min(this.maxSpeedNow, this.speed + 0.5);
    this.showPopup("껍질 방어!", "#a8f0d8");
  }

  update(dt) {
    if (this.finished) {
      this.runPhase += dt * 2;
      this.shake = Math.max(0, this.shake - dt * 28);
      this.flash = Math.max(0, this.flash - dt * 2.5);
      this.popupTimer = Math.max(0, this.popupTimer - dt);
      return;
    }

    // 타이머 갱신
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer <= 0) this.combo = 0;
    this.boostTimer = Math.max(0, this.boostTimer - dt);
    this.hitStun = Math.max(0, this.hitStun - dt);
    this.slowTimer = Math.max(0, this.slowTimer - dt);
    this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    this.shake = Math.max(0, this.shake - dt * 28);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.popupTimer = Math.max(0, this.popupTimer - dt);

    // 거북이의 정지 스킬: 토끼가 5초 동안 완전히 멈춘다.
    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
      this.speed = 0;
      this.combo = 0;
      this.boostTimer = 0;
      this.runPhase += dt * 1.4;
      this.laneDisplay += (LANE_POSITIONS[this.lane] - this.laneDisplay) * Math.min(1, dt * 13);
      if (this.freezeTimer <= 0) {
        this.showPopup("풀려났다! 다시 달려!", "#bde9ff");
      }
      return;
    }

    if (this.isRabbit) {
      this.updateRabbit(dt);
    } else {
      this.updateTurtle(dt);
    }

    // 자연 감속 / 기본 속도 회복
    if (!this.resting) {
      if (this.speed > this.config.baseSpeed) {
        const drag = this.hitStun > 0 ? this.config.drag * 3.4 : this.config.drag;
        this.speed -= drag * dt;
      } else if (this.speed < this.config.baseSpeed) {
        this.speed += (this.config.baseSpeed - this.speed) * dt * 2.2;
      }
    }

    // 부스트 중에는 최고 속도까지 조금씩 밀어준다.
    if (this.boostTimer > 0 && !this.resting && this.speed < this.maxSpeedNow) {
      this.speed = Math.min(this.maxSpeedNow, this.speed + 1.8 * dt);
    }

    this.speed = Math.max(0, Math.min(this.maxSpeedNow, this.speed));
    this.distance += this.speed * dt;
    this.topSpeed = Math.max(this.topSpeed, this.speed);
    this.runPhase += this.speed * dt * 2.2;

    this.laneDisplay += (LANE_POSITIONS[this.lane] - this.laneDisplay) * Math.min(1, dt * 13);
  }

  updateRabbit(dt) {
    if (this.forcedRest) {
      this.resting = true;
      this.forcedRestTimer -= dt;
      this.energy = Math.min(this.maxEnergy, this.energy + 30 * dt);
      this.speed += (1.2 - this.speed) * Math.min(1, dt * 5.5);
      if (this.energy >= 38 && this.forcedRestTimer <= 0) {
        this.forcedRest = false;
        this.resting = false;
        this.showPopup("휴식 끝!", "#d8ffcf");
      }
    } else if (this.restKey) {
      this.resting = true;
      this.energy = Math.min(this.maxEnergy, this.energy + 22 * dt);
      this.speed += (1.25 - this.speed) * Math.min(1, dt * 5.5);
      if (this.combo > 0) this.combo = 0;
    } else {
      this.resting = false;
      const overBase = Math.max(0, this.speed - 4.4);
      const drain = (overBase / (this.config.maxSpeed - 4.4)) * 20;
      this.energy = Math.max(0, this.energy - drain * dt);

      if (this.speed < 4.4) {
        this.energy = Math.min(this.maxEnergy, this.energy + 2.2 * dt);
      }

      if (this.energy <= 0) {
        this.energy = 0;
        this.forcedRest = true;
        this.forcedRestTimer = 1.2;
        this.resting = true;
        this.combo = 0;
        this.showPopup("탈진! 강제 휴식", "#ff8a72");
      }
    }
  }

  updateTurtle(dt) {
    this.resting = false;
    // 거북이는 달리는 동안에도 스태미나가 조금씩 회복된다.
    if (this.speed > 4.2) {
      this.energy = Math.max(0, this.energy - 1.0 * dt);
    } else {
      this.energy = Math.min(this.maxEnergy, this.energy + 1.4 * dt);
    }
    // 아주 느린 구간에서는 추가 회복
    if (this.speed < this.config.baseSpeed + 0.4) {
      this.energy = Math.min(this.maxEnergy, this.energy + 0.8 * dt);
    }
    this.energy = Math.min(this.maxEnergy, this.energy + 0.12 * dt);
  }

  takeHit(obstacle) {
    if (this.shieldTimer > 0) {
      this.shieldTimer = 0;
      this.flash = 0.25;
      this.showPopup("방어 성공!", "#a8f0d8");
      return false;
    }

    const type = OBSTACLE_TYPES[obstacle.type];
    this.speed *= obstacle.type === "mud" ? 0.5 : 0.44;
    this.hitStun = 0.55;
    this.slowTimer = type.slow;
    this.shake = 11;
    this.flash = 0.45;
    this.collisions += 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.boostTimer = 0;
    this.dodgeStreak = 0;
    this.showPopup(`${type.label}!`, "#ff9a86");
    return true;
  }

  onDodge() {
    this.dodges += 1;
    this.dodgeStreak += 1;
    if (this.dodgeStreak > 0 && this.dodgeStreak % 5 === 0) {
      this.energy = Math.min(this.maxEnergy, this.energy + 12);
      this.boostTimer = Math.max(this.boostTimer, 1.0);
      this.showPopup("연속 회피 보너스!", "#fff0a6");
    }
  }

  showPopup(text, color) {
    this.popupText = text;
    this.popupColor = color;
    this.popupTimer = 1.25;
  }

  clearInputs() {
    this.restKey = false;
    this.resting = false;
  }
}
