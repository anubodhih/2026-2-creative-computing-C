// 게임 전체 상태, 레이스 규칙, 장애물 판정, 승패를 관리한다.
class Game {
  constructor() {
    this.raceLength = 500;
    this.state = "title";
    this.mode = "keyboard";
    this.raceTime = 0;
    this.countdown = 3;
    this.finishDelay = 0;
    this.winner = null;
    this.resultAnnounced = false;
    this.onResult = null;
    this.patternSeed = 0;
    this.pattern = [];
    this.obstacles = { rabbit: [], turtle: []};
    this.palmFlash = 0;

    this.reset();
  }

  reset() {
    this.rabbit = new Player("rabbit", this);
    this.turtle = new Player("turtle", this);
    this.patternSeed = Math.floor(Math.random() * 900000000) + 1;
    this.pattern = generateObstaclePattern(this.patternSeed, this.raceLength);
    this.obstacles = {
      rabbit: this.pattern.map((obstacle) => obstacle.clone()),
      turtle: this.pattern.map((obstacle) => obstacle.clone()),
    };
    this.raceTime = 0;
    this.countdown = 3;
    this.finishDelay = 0;
    this.winner = null;
    this.resultAnnounced = false;
    this.palmFlash = 0;
  }

  start(mode = "keyboard") {
    this.reset();
    this.mode = mode;
    this.state = "countdown";
  }

  toTitle() {
    this.state = "title";
    this.rabbit.clearInputs();
    this.turtle.clearInputs();
  }

  get isRacing() {
    return this.state === "racing";
  }

  get leader() {
    return this.rankOf(this.rabbit) === 1 ? this.rabbit : this.turtle;
  }

  rankOf(player) {
    const other = player === this.rabbit ? this.turtle : this.rabbit;
    if (player.finished && other.finished) {
      return player.finishTime <= other.finishTime ? 1 : 2;
    }
    if (player.finished) return 1;
    if (other.finished) return 2;
    if (Math.abs(player.distance - other.distance) < 0.05) return 0;
    return player.distance > other.distance ? 1 : 2;
  }

  update(dt) {
    if (this.state === "countdown") {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.countdown = 0;
        this.state = "racing";
        this.raceTime = 0;
      }
      return;
    }

    if (this.state !== "racing") return;

    this.raceTime += dt;
    this.palmFlash = Math.max(0, this.palmFlash - dt);

    const rabbitPrev = this.rabbit.distance;
    const turtlePrev = this.turtle.distance;

    this.rabbit.update(dt);
    this.turtle.update(dt);

    this.resolveObstacles(this.rabbit, "rabbit", rabbitPrev);
    this.resolveObstacles(this.turtle, "turtle", turtlePrev);

    this.checkFinish();

    if (this.winner) {
      this.finishDelay -= dt;
      if (this.finishDelay <= 0) {
        this.state = "result";
        if (!this.resultAnnounced) {
          this.resultAnnounced = true;
          if (this.onResult) this.onResult();
        }
      }
    }
  }

  resolveObstacles(player, key, previousDistance) {
    const obstacles = this.obstacles[key];
    for (const obstacle of obstacles) {
      if (obstacle.resolved) continue;
      if (obstacle.distance > player.distance) continue;

      obstacle.resolved = true;
      if (obstacle.lane === player.lane) {
        obstacle.hit = true;
        player.takeHit(obstacle);
      } else {
        player.onDodge();
      }
    }
    // previousDistance는 향후 확장(터널링 방지)을 위해 유지한다.
    void previousDistance;
  }

  checkFinish() {
    for (const player of [this.rabbit, this.turtle]) {
      if (player.finished) continue;
      if (player.distance >= this.raceLength) {
        player.distance = this.raceLength;
        player.finished = true;
        player.finishTime = this.raceTime;
        player.speed = 0;
        player.combo = 0;
        player.resting = false;
        if (!this.winner) {
          this.winner = player;
          this.finishDelay = 2.2;
        }
      }
    }
  }

  // 거북이의 게임당 1회 토끼 정지 스킬 (Space).
  triggerPalmSkill() {
    if (this.state !== "racing") return false;
    if (this.turtle.palmSkillUsed) return false;
    if (this.rabbit.finished || this.rabbit.freezeTimer > 0) return false;

    this.turtle.palmSkillUsed = true;
    this.rabbit.freezeTimer = 5;
    this.rabbit.speed = 0;
    this.rabbit.combo = 0;
    this.rabbit.boostTimer = 0;
    this.rabbit.resting = false;
    this.rabbit.forcedRest = false;
    this.rabbit.shake = 15;
    this.rabbit.showPopup("5초 정지!", "#9fd8ff");
    this.palmFlash = 2.1;
    return true;
  }

  handleKeyDown(event) {
    const code = event.code;
    const gameKeys = [
      "KeyA",
      "KeyW",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
    ];
    if (gameKeys.includes(code)) event.preventDefault();
    if (event.repeat) return;

    // 경기 중이 아니어도 눌린 상태가 남지 않도록 정리한다.
    if (!this.isRacing) return;

    if (code === "KeyW") this.rabbit.tap();
    else if (code === "KeyA") this.rabbit.setLane(-1);
    else if (code === "KeyD") this.rabbit.setLane(1);
    else if (code === "KeyS") this.rabbit.setRest(true);
    else if (code === "ArrowUp") this.turtle.tap();
    else if (code === "ArrowLeft") this.turtle.setLane(-1);
    else if (code === "ArrowRight") this.turtle.setLane(1);
    else if (code === "ArrowDown") this.turtle.activateSpecial();
    else if (code === "Space") this.triggerPalmSkill();
  }

  handleKeyUp(event) {
    if (event.code === "KeyS") {
      this.rabbit.setRest(false);
    }
  }

  clearInputs() {
    this.rabbit.clearInputs();
    this.turtle.clearInputs();
  }
}
