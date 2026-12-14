/* =========================================================
   준비 완료! (Ready to Freeze)
   2인용 로컬 레이스 프로토타입 · p5.js
   ========================================================= */

/* -----------------------------
   기본 설정
   ----------------------------- */
const W = 1200;
const H = 700;

const HEADER_H = 150;
const FIELD = {
  x: 24,
  y: 164,
  w: 1152,
  h: 484,
  left: 24,
  right: 1176,
  top: 164,
  bottom: 648
};

const PLAY_LEFT = 76;
const PLAY_RIGHT = 1152;
const PLAY_TOP = 296;
const PLAY_BOTTOM = 618;
const START_LINE = 58;
const START_POSITION_X = 156;
const START_POSITION_Y = [440, 550];
const FINISH_LINE = 1070;
const PLAYER_RADIUS = 23;
const RACE_LAPS = 6;
const NORMAL_SPEED = 72;
const BOOST_SPEED = 24;
const BOOST_TIME = 0.9;
const ITEM_PICK_RADIUS = 43;
const ITEM_SPAWN_TOP = 334;
const ITEM_SPAWN_BOTTOM = 596;
const ITEMS_PER_WAVE = 5;
const PENALTY_DISTANCE = 115;
const BAD_ITEM_PUSHBACK = 90;

const TOTAL_TIME = 210;
const ADVANCE_MIN = 4.0;
const ADVANCE_MAX = 4.6;
const WARNING_TIME = 1.5;
const FREEZE_TIME = 2.5;
const RESULT_TIME = 1.55;

const P1_COLOR = '#4BA5FF';
const P1_DARK = '#123D6B';
const P2_COLOR = '#FF6D7E';
const P2_DARK = '#6E202C';
const INK = '#111A2B';
const PAPER = '#F7FAFF';
const MUTED = '#97A8C2';
const MINT = '#63E4BA';
const ORANGE = '#FFC45C';
const RED = '#FF6B78';
const BLUE = '#76ABFF';

const THEME_KEYS = ['school', 'subway', 'home', 'studio', 'dance', 'rain'];

const THEMES = {
  school: {
    key: 'school',
    name: '학교',
    tag: 'SCHOOL',
    bg: '#F4DFA0',
    accent: '#D69A2C',
    deep: '#5A4514',
    spawnTypes: ['laptop'],
    itemLabel: '노트북',
    placeLine: '책상과 칠판이 있는 교실'
  },
  subway: {
    key: 'subway',
    name: '지하철',
    tag: 'SUBWAY',
    bg: '#B9D6E7',
    accent: '#2F76A5',
    deep: '#173E56',
    spawnTypes: ['card'],
    itemLabel: '교통카드',
    placeLine: '열차와 승강장이 있는 지하철역'
  },
  home: {
    key: 'home',
    name: '집',
    tag: 'HOME',
    bg: '#F0C7A4',
    accent: '#C47437',
    deep: '#683B1F',
    spawnTypes: ['blanket'],
    itemLabel: '이불',
    placeLine: '따뜻한 불빛이 새어 나오는 집'
  },
  studio: {
    key: 'studio',
    name: '음악 작업실',
    tag: 'STUDIO',
    bg: '#CFC2E9',
    accent: '#7654B5',
    deep: '#3C2A63',
    spawnTypes: ['headset', 'mic'],
    itemLabel: '헤드셋 · 마이크',
    placeLine: '스피커와 신디사이저가 있는 작업실'
  },
  dance: {
    key: 'dance',
    name: '댄스 연습실',
    tag: 'DANCE',
    bg: '#C1E7D8',
    accent: '#389B7B',
    deep: '#1F5D4B',
    spawnTypes: ['sneakers'],
    itemLabel: '운동화',
    placeLine: '거울과 바가 있는 연습실'
  },
  rain: {
    key: 'rain',
    name: '비 오는 거리',
    tag: 'RAIN',
    bg: '#C6CDD5',
    accent: '#566B7C',
    deep: '#2D3A45',
    spawnTypes: ['umbrella'],
    itemLabel: '우산',
    placeLine: '신호등과 횡단보도가 있는 거리'
  }
};

const ITEM_TYPES = {
  laptop: { name: '노트북', color: '#3677C9' },
  card: { name: '교통카드', color: '#2E87A8' },
  blanket: { name: '이불', color: '#D27C45' },
  headset: { name: '헤드셋', color: '#7958BF' },
  mic: { name: '마이크', color: '#9162CB' },
  sneakers: { name: '운동화', color: '#319B7C' },
  umbrella: { name: '우산', color: '#586D7E' }
};

/* -----------------------------
   게임 상태
   ----------------------------- */
let state = 'title'; // title | playing | clear | gameover
let phase = 'advance'; // advance | warning | freeze | resolve
let phaseDuration = ADVANCE_MIN;
let phaseRemaining = ADVANCE_MIN;
let gameRemaining = TOTAL_TIME;

let currentTheme = 'school';
let themeBag = [];
let players = [];
let items = [];
let particles = [];
let floaters = [];
let toast = null;
let lastResults = null;
let endTimeUsed = 0;
let confetti = [];
let winnerId = null;
let endReason = null;
let playerNames = ['P1', 'P2'];

let bgDisplay = null;
let bgTarget = null;
let themeFlash = 0;
let freezeFlash = 0;

const stats = {
  rounds: 0,
  penalties: 0,
  pushes: 0
};

const heldKeys = new Set();

/* -----------------------------
   p5 생명주기
   ----------------------------- */
function setup() {
  const canvas = createCanvas(W, H);
  canvas.parent('game-root');
  pixelDensity(Math.min(2, displayDensity()));
  frameRate(60);
  textFont('sans-serif');
  textStyle(NORMAL);
  strokeCap(ROUND);
  strokeJoin(ROUND);

  bgDisplay = color(THEMES[currentTheme].bg);
  bgTarget = color(THEMES[currentTheme].bg);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearHeldKeys);

  wireNicknameUi();
}

function wireNicknameUi() {
  const p1Input = document.getElementById('p1-name');
  const p2Input = document.getElementById('p2-name');
  const startButton = document.getElementById('start-button');

  if (startButton) {
    startButton.addEventListener('click', () => startGame());
  }

  for (const input of [p1Input, p2Input]) {
    if (!input) continue;
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        startGame();
      }
    });
  }
}

function commitPlayerNames() {
  const p1Input = document.getElementById('p1-name');
  const p2Input = document.getElementById('p2-name');
  const readName = (input, fallback) => {
    const value = input ? input.value.trim().replace(/\s+/g, ' ') : '';
    return value ? value.slice(0, 8) : fallback;
  };

  playerNames = [
    readName(p1Input, 'P1'),
    readName(p2Input, 'P2')
  ];
}

function hideNicknameUi() {
  const layer = document.getElementById('nickname-layer');
  if (layer) layer.classList.add('is-hidden');

  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}

function shortPlayerName(playerId, maxLength = 6) {
  const name = playerNames[playerId] || ('P' + (playerId + 1));
  const chars = Array.from(name);
  if (chars.length <= maxLength) return name;
  return chars.slice(0, maxLength).join('') + '…';
}

function draw() {
  const dt = Math.min(deltaTime, 42) / 1000;

  updateGlobalEffects(dt);

  if (state === 'title') {
    drawTitle();
    return;
  }

  if (state === 'playing') {
    updatePlaying(dt);
    if (state === 'playing') drawGame();
    else drawEndScreen();
    return;
  }

  updateEnd(dt);
  drawEndScreen();
}

/* -----------------------------
   입력
   ----------------------------- */
function onKeyDown(event) {
  const code = event.code;
  const target = event.target;

  if (target && (target.tagName === 'INPUT' || target.tagName === 'BUTTON' || target.tagName === 'TEXTAREA')) {
    return;
  }

  if (isGameKey(code)) event.preventDefault();
  if (event.repeat) return;

  heldKeys.add(code);

  if (state === 'title') {
    if (code === 'Space') startGame();
    return;
  }

  if (state === 'clear' || state === 'gameover') {
    if (code === 'KeyR') startGame();
    return;
  }

}

function onKeyUp(event) {
  heldKeys.delete(event.code);
}

function clearHeldKeys() {
  heldKeys.clear();
}

function isGameKey(code) {
  return [
    'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyR'
  ].includes(code);
}

function readPlayerInput(index) {
  let x = 0;
  let y = 0;

  if (index === 0) {
    if (heldKeys.has('KeyA')) x -= 1;
    if (heldKeys.has('KeyD')) x += 1;
    if (heldKeys.has('KeyW')) y -= 1;
    if (heldKeys.has('KeyS')) y += 1;
  } else {
    if (heldKeys.has('KeyJ')) x -= 1;
    if (heldKeys.has('KeyL')) x += 1;
    if (heldKeys.has('KeyI')) y -= 1;
    if (heldKeys.has('KeyK')) y += 1;
  }

  const magnitude = Math.hypot(x, y);
  if (magnitude > 0) {
    x /= magnitude;
    y /= magnitude;
  }

  return { x, y, moving: magnitude > 0 };
}

/* -----------------------------
   게임 흐름
   ----------------------------- */
function startGame() {
  commitPlayerNames();
  hideNicknameUi();

  state = 'playing';
  gameRemaining = TOTAL_TIME;
  items = [];
  particles = [];
  floaters = [];
  confetti = [];
  toast = null;
  lastResults = null;
  winnerId = null;
  endReason = null;
  stats.rounds = 0;
  stats.penalties = 0;
  stats.pushes = 0;
  themeFlash = 0;
  freezeFlash = 0;
  clearHeldKeys();

  themeBag = shuffle(THEME_KEYS.slice());
  currentTheme = themeBag.pop();
  bgDisplay = color(THEMES[currentTheme].bg);
  bgTarget = color(THEMES[currentTheme].bg);

  players = [
    createPlayer(0, P1_COLOR, START_POSITION_X, START_POSITION_Y[0]),
    createPlayer(1, P2_COLOR, START_POSITION_X, START_POSITION_Y[1])
  ];

  spawnThemeItems();
  enterAdvance(true);
}

function createPlayer(id, playerColor, x, y) {
  return {
    id,
    color: playerColor,
    x,
    y,
    r: PLAYER_RADIUS,
    vx: 0,
    vy: 0,
    facing: 1,
    walkPhase: 0,
    moved: false,
    freezeStartX: x,
    freezeStartY: y,
    itemsCollected: 0,
    badItemsEaten: 0,
    lapsCompleted: 0,
    boostTime: 0,
    collectFlash: 0,
    hurtFlash: 0,
    lastOutcome: null
  };
}

function enterAdvance(initial = false) {
  phase = 'advance';
  phaseDuration = random(ADVANCE_MIN, ADVANCE_MAX);
  phaseRemaining = phaseDuration;
  lastResults = null;
  for (const player of players) {
    player.moved = false;
    player.lastOutcome = null;
  }
  if (!initial) {
    showToast('다음 노래가 시작됩니다. 아이템을 먹고 앞으로!', MINT, 1.35);
  }
}

function enterWarning() {
  phase = 'warning';
  phaseDuration = WARNING_TIME;
  phaseRemaining = WARNING_TIME;
  pickNextTheme();
  changeTheme(currentTheme);
  spawnThemeItems();
  lastResults = null;
  players.forEach((player) => {
    player.lastOutcome = null;
  });
}

function enterFreeze() {
  phase = 'freeze';
  phaseDuration = FREEZE_TIME;
  phaseRemaining = FREEZE_TIME;
  freezeFlash = 1;
  for (const player of players) {
    player.moved = false;
    player.freezeStartX = player.x;
    player.freezeStartY = player.y;
    player.lastOutcome = null;
  }
}

function enterResolve() {
  phase = 'resolve';
  phaseDuration = RESULT_TIME;
  phaseRemaining = RESULT_TIME;
  judgeFreeze();
}

function pickNextTheme() {
  if (themeBag.length === 0) {
    themeBag = shuffle(THEME_KEYS.filter((key) => key !== currentTheme));
  }
  currentTheme = themeBag.pop();
}

function changeTheme(key) {
  currentTheme = key;
  bgTarget = color(THEMES[key].bg);
  themeFlash = 1;
}

function endGame(kind, winner = null) {
  state = kind;
  winnerId = winner;
  endReason = kind === 'clear' ? 'finish' : 'timeout';
  clearHeldKeys();
  endTimeUsed = TOTAL_TIME - gameRemaining;
  toast = null;

  if (winner !== null) {
    const winnerColor = winner === 0 ? P1_COLOR : P2_COLOR;
    confetti = [];
    for (let i = 0; i < 110; i++) {
      confetti.push({
        x: random(0, W),
        y: random(-H * 0.55, H * 0.2),
        w: random(5, 11),
        h: random(9, 18),
        vx: random(-22, 22),
        vy: random(55, 145),
        rot: random(TWO_PI),
        vr: random(-4, 4),
        color: random([winnerColor, '#FFC45C', '#63E4BA', '#E6D4FF'])
      });
    }
  }
}

function determineTimeoutWinner() {
  if (!players[0] || !players[1]) return null;
  if (players[0].x !== players[1].x) {
    return players[0].x > players[1].x ? 0 : 1;
  }
  if (players[0].itemsCollected !== players[1].itemsCollected) {
    return players[0].itemsCollected > players[1].itemsCollected ? 0 : 1;
  }
  return null;
}

/* -----------------------------
   업데이트
   ----------------------------- */
function updateGlobalEffects(dt) {
  themeFlash = Math.max(0, themeFlash - dt * 2.3);
  freezeFlash = Math.max(0, freezeFlash - dt * 1.8);

  if (toast) {
    toast.life -= dt;
    if (toast.life <= 0) toast = null;
  }

  updateParticles(dt);
  updateFloaters(dt);

  if (bgDisplay && bgTarget) {
    bgDisplay = lerpColor(bgDisplay, bgTarget, Math.min(1, dt * 7.5));
  }
}

function updatePlaying(dt) {
  gameRemaining = Math.max(0, gameRemaining - dt);
  if (gameRemaining <= 0) {
    gameRemaining = 0;
    endGame('gameover', determineTimeoutWinner());
    return;
  }

  updatePhase(dt);
  if (state !== 'playing') return;

  updatePlayers(dt);
  updateItems();

  checkFinish();
}

function updatePhase(dt) {
  phaseRemaining -= dt;
  if (phaseRemaining > 0) return;

  if (phase === 'advance') {
    enterWarning();
  } else if (phase === 'warning') {
    enterFreeze();
  } else if (phase === 'freeze') {
    enterResolve();
  } else if (phase === 'resolve') {
    enterAdvance(false);
  }
}

function updatePlayers(dt) {
  for (const player of players) {
    player.collectFlash = Math.max(0, player.collectFlash - dt * 3);
    player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.4);

    if (phase === 'resolve') {
      player.vx = 0;
      player.vy = 0;
      continue;
    }

    player.boostTime = Math.max(0, player.boostTime - dt);
    const input = readPlayerInput(player.id);
    const boostBonus = player.boostTime > 0 ? BOOST_SPEED : 0;
    const maxSpeed = NORMAL_SPEED + boostBonus;

    if (currentTheme === 'dance') {
      const acceleration = 1580;
      if (input.moving) {
        player.vx += input.x * acceleration * dt;
        player.vy += input.y * acceleration * dt;
      }

      const damping = Math.pow(0.07, dt);
      player.vx *= damping;
      player.vy *= damping;

      const speed = Math.hypot(player.vx, player.vy);
      if (speed > maxSpeed) {
        player.vx = (player.vx / speed) * maxSpeed;
        player.vy = (player.vy / speed) * maxSpeed;
      }
    } else {
      player.vx = input.x * maxSpeed;
      player.vy = input.y * maxSpeed;
    }

    if (input.moving) {
      player.walkPhase += dt * 12;
      if (Math.abs(input.x) > 0.05) player.facing = Math.sign(input.x);
    }

    if (phase === 'freeze') {
      if (input.moving || Math.hypot(player.vx, player.vy) > 8) {
        player.moved = true;
      }
    }

    const oldX = player.x;
    const oldY = player.y;
    const rightLimit = phase === 'freeze' ? FINISH_LINE - 1 : PLAY_RIGHT;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = constrain(player.x, PLAY_LEFT, rightLimit);
    player.y = constrain(player.y, PLAY_TOP, PLAY_BOTTOM);

    if (player.x !== oldX && (player.x === PLAY_LEFT || player.x === rightLimit)) {
      player.vx = 0;
    }
    if (player.y !== oldY && (player.y === PLAY_TOP || player.y === PLAY_BOTTOM)) {
      player.vy = 0;
    }

    if (phase === 'freeze') {
      const movedDistance = Math.hypot(
        player.x - player.freezeStartX,
        player.y - player.freezeStartY
      );
      if (movedDistance > 1.5) player.moved = true;
    }
  }
}

function updateItems() {
  for (const item of items) {
    if (item.collected) continue;
    if (phase === 'freeze' || phase === 'resolve') continue;

    let collector = null;
    let closest = Infinity;

    for (const player of players) {
      const itemDistance = dist(player.x, player.y, item.x, item.y);
      if (itemDistance > ITEM_PICK_RADIUS) continue;

      const isCloser = itemDistance < closest - 0.5;
      const isTie = Math.abs(itemDistance - closest) <= 0.5;
      const isTieBreak = isTie && collector !== null &&
        player.itemsCollected < collector.itemsCollected;
      const isCoinFlip = isTie && collector !== null &&
        player.itemsCollected === collector.itemsCollected &&
        random() < 0.5;

      if (isCloser || isTieBreak || isCoinFlip) {
        collector = player;
        closest = itemDistance;
      }
    }

    if (collector) {
      collectItem(item, collector);
    }
  }

  items = items.filter((item) => !item.collected);
}

function collectItem(item, player) {
  item.collected = true;

  if (item.wrong) {
    const beforeX = player.x;
    player.badItemsEaten += 1;
    player.x = constrain(player.x - BAD_ITEM_PUSHBACK, PLAY_LEFT, PLAY_RIGHT);
    player.vx = 0;
    player.boostTime = 0;
    player.hurtFlash = 1;
    player.collectFlash = 0;

    const pushedDistance = Math.round(beforeX - player.x);
    addBurst(item.x, item.y, color(RED), 15, 96);
    addBurst(player.x, player.y, color(RED), 8, 58);
    floaters.push({
      text: pushedDistance > 0 ? '낯선 아이템! -' + pushedDistance : '낯선 아이템!',
      x: beforeX,
      y: player.y - 50,
      color: RED,
      life: 1.25,
      maxLife: 1.25,
      vy: -34,
      size: 16
    });
    showToast(
      shortPlayerName(player.id, 6) + ', 장소에 맞지 않는 ' + ITEM_TYPES[item.type].name + '!  뒤로!',
      RED,
      1.35
    );
    return;
  }

  player.itemsCollected += 1;
  player.boostTime = BOOST_TIME;
  player.collectFlash = 1;

  addBurst(item.x, item.y, color(ITEM_TYPES[item.type].color), 10, 82);
  floaters.push({
    text: '+1',
    x: player.x,
    y: player.y - 48,
    color: ITEM_TYPES[item.type].color,
    life: 0.85,
    maxLife: 0.85,
    vy: -44,
    size: 17
  });
  showToast(
    shortPlayerName(player.id, 6) + '  ' + ITEM_TYPES[item.type].name + ' +1  ·  잠깐 가속!',
    player.color,
    0.75
  );
}

function updateEnd(dt) {
  if (state !== 'clear') return;

  for (const piece of confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.rot += piece.vr * dt;
    piece.vy += 16 * dt;
    if (piece.y > H + 30) {
      piece.y = -20;
      piece.x = random(0, W);
    }
  }
}

function updateParticles(dt) {
  for (const particle of particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += particle.gravity * dt;
  }
  particles = particles.filter((particle) => particle.life > 0);
}

function updateFloaters(dt) {
  for (const floater of floaters) {
    floater.life -= dt;
    floater.y += floater.vy * dt;
  }
  floaters = floaters.filter((floater) => floater.life > 0);
}

function checkFinish() {
  if (!players[0] || !players[1] || phase === 'resolve') return;

  const candidates = players.filter((player) => {
    if (player.x < FINISH_LINE) return false;
    if (phase === 'freeze' && player.moved) return false;
    return true;
  });

  if (candidates.length === 0) return;

  const finalists = candidates.filter((player) => player.lapsCompleted >= RACE_LAPS - 1);

  if (finalists.length > 0) {
    finalists.sort((a, b) => {
      if (b.x !== a.x) return b.x - a.x;
      return b.itemsCollected - a.itemsCollected;
    });
    finalists[0].lapsCompleted = RACE_LAPS;
    endGame('clear', finalists[0].id);
    return;
  }

  const ordered = candidates.slice().sort((a, b) => b.x - a.x);
  for (const player of ordered) {
    completeLap(player);
  }
}

function completeLap(player) {
  player.lapsCompleted += 1;
  player.x = START_POSITION_X;
  player.vx = 0;
  player.boostTime = 0;

  const playerColor = color(player.color);
  addBurst(FINISH_LINE - 10, player.y, playerColor, 13, 100);
  addBurst(START_POSITION_X, player.y, playerColor, 10, 76);
  floaters.push({
    text: 'LAP ' + player.lapsCompleted + ' / ' + RACE_LAPS,
    x: START_POSITION_X,
    y: player.y - 54,
    color: player.color,
    life: 1.4,
    maxLife: 1.4,
    vy: -32,
    size: 18
  });
  showToast(
    shortPlayerName(player.id, 6) + '  LAP ' + player.lapsCompleted + ' / ' + RACE_LAPS + ' 완료!',
    player.color,
    1.2
  );
}

/* -----------------------------
   테마 아이템 생성
   ----------------------------- */
function spawnThemeItems() {
  items = [];

  const theme = THEMES[currentTheme];
  const leaderX = Math.max(players[0].x, players[1].x);
  const startX = constrain(leaderX + 76, 250, FINISH_LINE - 95);
  const endX = FINISH_LINE - 55;
  const available = endX - startX;
  const count = available < 90 ? 1 : (available < 210 ? 3 : ITEMS_PER_WAVE);

  let wrongCount = 0;
  if (count >= 2 && random() < 0.55) {
    wrongCount = count >= 3 && random() < 0.3 ? 2 : 1;
  }

  const wrongIndices = shuffle(Array.from({ length: count }, (_, index) => index))
    .slice(0, wrongCount);
  const wrongPool = shuffle(
    Object.keys(ITEM_TYPES).filter((type) => !theme.spawnTypes.includes(type))
  );

  for (let index = 0; index < count; index++) {
    const ratio = (index + 1) / (count + 1);
    const isWrong = wrongIndices.includes(index);
    const type = isWrong
      ? wrongPool[wrongIndices.indexOf(index) % wrongPool.length]
      : theme.spawnTypes[index % theme.spawnTypes.length];

    items.push({
      type,
      themeKey: theme.key,
      x: constrain(lerp(startX, endX, ratio) + random(-16, 16), 230, FINISH_LINE - 35),
      y: random(ITEM_SPAWN_TOP, ITEM_SPAWN_BOTTOM),
      collected: false,
      wrong: isWrong,
      bornAt: millis(),
      phaseOffset: random(TWO_PI)
    });
  }
}

/* -----------------------------
   정지 판정
   ----------------------------- */
function judgeFreeze() {
  const theme = THEMES[currentTheme];
  const results = [];

  stats.rounds += 1;

  for (const player of players) {
    const moved = player.moved;
    const reasons = moved ? ['움직임 감지'] : [];
    const success = !moved;
    let pushed = false;

    if (!success) {
      const beforeX = player.x;
      player.x = constrain(player.x - PENALTY_DISTANCE, PLAY_LEFT, PLAY_RIGHT);
      player.vx = 0;
      player.boostTime = 0;
      pushed = player.x < beforeX;

      stats.penalties += 1;
      if (pushed) stats.pushes += 1;

      const pushedDistance = Math.round(beforeX - player.x);
      addBurst(beforeX, player.y, color(theme.accent), 12, 90);
      floaters.push({
        text: pushed ? '-' + pushedDistance : '출발선',
        x: beforeX,
        y: player.y - 54,
        color: RED,
        life: 1.25,
        maxLife: 1.25,
        vy: -34,
        size: 18
      });
    } else {
      addBurst(player.x, player.y, color(MINT), 9, 55);
    }

    player.lastOutcome = { success, moved, reasons, pushed };
    results.push({
      id: player.id,
      success,
      moved,
      reasons,
      pushed
    });
  }

  lastResults = {
    themeKey: currentTheme,
    results,
    allSuccess: results.every((result) => result.success)
  };
}

/* -----------------------------
   렌더링 · 공통
   ----------------------------- */
function drawGame() {
  background(10, 16, 28);
  drawField();
  drawTagger();
  drawItems();
  drawPlayers();
  drawFieldEffects();
  drawBanner();
  drawHeader();
  drawFooter();
  drawToast();
}

function drawField() {
  push();
  drawingContext.save();
  roundedClip(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 22);
  noStroke();
  fill(bgDisplay);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  drawThemeScene(THEMES[currentTheme], millis() / 1000);
  drawStartAndFinish();
  drawThemeWatermark();
  drawingContext.restore();
  pop();

  noFill();
  stroke(255, 255, 255, 34);
  strokeWeight(1);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 22);

  if (themeFlash > 0) {
    push();
    noStroke();
    fill(255, 255, 255, themeFlash * 72);
    rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 22);
    pop();
  }
}

function drawStartAndFinish() {
  const top = FIELD.top + 30;
  const bottom = FIELD.bottom - 20;

  noStroke();
  fill(255, 255, 255, 38);
  rect(START_LINE, top, 3, bottom - top);
  rect(FINISH_LINE, top, 3, bottom - top);

  fill(255, 255, 255, 18);
  rect(FINISH_LINE + 3, top, FIELD.right - FINISH_LINE, bottom - top);

  stroke(255, 255, 255, 96);
  strokeWeight(2);
  for (let y = top; y < bottom; y += 18) {
    line(FINISH_LINE, y, FINISH_LINE, Math.min(y + 9, bottom));
  }

  noStroke();
  textAlign(LEFT, TOP);
  textSize(10);
  textStyle(BOLD);
  fill(255, 255, 255, 145);
  text('출발', START_LINE + 9, FIELD.top + 16);

  textAlign(RIGHT, TOP);
  text('결승', FINISH_LINE - 12, FIELD.top + 16);
  fill(255, 255, 255, 135);
  textSize(9);
  text('↺  ' + RACE_LAPS + ' LAPS', FINISH_LINE - 12, FIELD.top + 31);
}

function drawThemeWatermark() {
  const theme = THEMES[currentTheme];
  push();
  noStroke();
  fill(red(color(theme.deep)), green(color(theme.deep)), blue(color(theme.deep)), 18);
  textAlign(RIGHT, BOTTOM);
  textStyle(BOLD);
  textSize(46);
  text(theme.tag, FIELD.right - 26, FIELD.bottom - 22);
  pop();
}

/* -----------------------------
   테마별 장면 배경
   ----------------------------- */
function fillScene(hex, alpha = 255) {
  const sceneColor = color(hex);
  fill(red(sceneColor), green(sceneColor), blue(sceneColor), alpha);
}

function strokeScene(hex, alpha = 255) {
  const sceneColor = color(hex);
  stroke(red(sceneColor), green(sceneColor), blue(sceneColor), alpha);
}

function drawThemeScene(theme, t) {
  if (theme.key === 'school') drawSchoolScene(theme, t);
  if (theme.key === 'subway') drawSubwayScene(theme, t);
  if (theme.key === 'home') drawHomeScene(theme, t);
  if (theme.key === 'studio') drawStudioScene(theme, t);
  if (theme.key === 'dance') drawDanceScene(theme, t);
  if (theme.key === 'rain') drawRainScene(theme, t);
  drawCuteAccents(theme, t);
}

function drawCuteFace(x, y, size, eyeColor = '#3B4052', cheekColor = '#FFAFB9') {
  push();
  translate(x, y);
  noStroke();
  const cheek = color(cheekColor);
  fill(red(cheek), green(cheek), blue(cheek), 170);
  ellipse(-size * 0.34, size * 0.08, size * 0.22, size * 0.12);
  ellipse(size * 0.34, size * 0.08, size * 0.22, size * 0.12);
  fill(eyeColor);
  ellipse(-size * 0.22, -size * 0.04, size * 0.10, size * 0.16);
  ellipse(size * 0.22, -size * 0.04, size * 0.10, size * 0.16);
  noFill();
  stroke(eyeColor);
  strokeWeight(max(1, size * 0.045));
  arc(0, size * 0.08, size * 0.26, size * 0.20, 0.18, PI - 0.18);
  pop();
}

function drawCuteHeart(x, y, size, heartColor = '#FF8FA7', alpha = 220) {
  push();
  translate(x, y);
  noStroke();
  fill(red(color(heartColor)), green(color(heartColor)), blue(color(heartColor)), alpha);
  ellipse(-size * 0.23, -size * 0.12, size * 0.54, size * 0.54);
  ellipse(size * 0.23, -size * 0.12, size * 0.54, size * 0.54);
  triangle(-size * 0.48, 0, size * 0.48, 0, 0, size * 0.62);
  pop();
}

function drawCuteCloud(x, y, size, alpha = 190, bob = 0) {
  push();
  translate(x, y + Math.sin(millis() / 700 + bob) * 3);
  noStroke();
  fill(255, 255, 255, alpha);
  ellipse(-size * 0.55, size * 0.06, size * 0.60, size * 0.44);
  ellipse(0, -size * 0.08, size * 0.82, size * 0.62);
  ellipse(size * 0.56, size * 0.08, size * 0.62, size * 0.42);
  rect(-size * 0.62, size * 0.04, size * 1.24, size * 0.26, size * 0.12);
  drawCuteFace(0, 0, size * 0.58, '#5F7082', '#FFB8C0');
  pop();
}

function drawCuteCat(x, y, size, bodyColor = '#FFF9ED') {
  push();
  translate(x, y);
  noStroke();
  fill(0, 0, 0, 25);
  ellipse(0, size * 0.58, size * 0.88, size * 0.18);
  fill(bodyColor);
  ellipse(0, size * 0.28, size * 0.72, size * 0.62);
  ellipse(0, -size * 0.10, size * 0.62, size * 0.54);
  triangle(-size * 0.28, -size * 0.26, -size * 0.12, -size * 0.63, -size * 0.02, -size * 0.28);
  triangle(size * 0.28, -size * 0.26, size * 0.12, -size * 0.63, size * 0.02, -size * 0.28);
  fill('#FFC3C9');
  triangle(-size * 0.22, -size * 0.29, -size * 0.13, -size * 0.52, -size * 0.07, -size * 0.29);
  triangle(size * 0.22, -size * 0.29, size * 0.13, -size * 0.52, size * 0.07, -size * 0.29);
  drawCuteFace(0, -size * 0.10, size * 0.48, '#465064', '#FFAFB9');
  stroke(bodyColor);
  strokeWeight(max(2, size * 0.08));
  noFill();
  arc(size * 0.28, size * 0.32, size * 0.58, size * 0.50, -HALF_PI, HALF_PI);
  pop();
}

function drawCuteFlower(x, y, size, petalColor, alpha = 220) {
  push();
  translate(x, y);
  stroke(82, 132, 78, 180);
  strokeWeight(max(1.5, size * 0.08));
  line(0, 0, 0, size * 0.72);
  noStroke();
  fill(red(color(petalColor)), green(color(petalColor)), blue(color(petalColor)), alpha);
  for (let i = 0; i < 5; i++) {
    rotate(TWO_PI / 5);
    ellipse(0, -size * 0.24, size * 0.22, size * 0.42);
  }
  fill(255, 218, 115, alpha);
  ellipse(0, 0, size * 0.22, size * 0.22);
  pop();
}

function drawCuteSparkle(x, y, size, sparkleColor = '#FFE38A', alpha = 210) {
  push();
  translate(x, y);
  noStroke();
  fill(red(color(sparkleColor)), green(color(sparkleColor)), blue(color(sparkleColor)), alpha);
  beginShape();
  vertex(0, -size);
  vertex(size * 0.22, -size * 0.22);
  vertex(size, 0);
  vertex(size * 0.22, size * 0.22);
  vertex(0, size);
  vertex(-size * 0.22, size * 0.22);
  vertex(-size, 0);
  vertex(-size * 0.22, -size * 0.22);
  endShape(CLOSE);
  pop();
}

function drawCuteAccents(theme, t) {
  if (theme.key === 'school') {
    push();
    noStroke();
    fill(255, 232, 132, 220);
    ellipse(974, 257, 54, 54);
    drawCuteFace(974, 259, 30, '#5E563D', '#FFC3A9');
    drawCuteHeart(446, 274, 18, '#F6A7B7', 210);
    drawCuteHeart(468, 287, 11, '#F6A7B7', 155);

    // 화분 친구
    fillScene('#D58A53', 230);
    rect(552, 438, 42, 30, 5);
    fillScene('#7BB56E', 230);
    ellipse(562, 424, 20, 27);
    ellipse(581, 419, 19, 30);
    fillScene('#93C783', 230);
    ellipse(573, 414, 22, 28);
    drawCuteFace(573, 433, 20, '#4D5547', '#FFB7B7');

    drawCuteSparkle(692, 334, 8, '#FFFFFF', 150);
    drawCuteSparkle(726, 354, 5, '#FFFFFF', 110);
    pop();
  }

  if (theme.key === 'subway') {
    drawCuteCat(275, 382, 34, '#FFF9ED');
    drawCuteHeart(1042, 222, 18, '#F38DA3', 220);
    drawCuteSparkle(804, 236, 7, '#FFFFFF', 150);
    drawCuteSparkle(817, 251, 4, '#FFFFFF', 110);
    drawCuteSparkle(916, 330, 5, '#FFFFFF', 90);
  }

  if (theme.key === 'home') {
    fill(255, 234, 156, 230);
    noStroke();
    ellipse(180, 268, 58, 58);
    drawCuteFace(180, 270, 32, '#64583C', '#FFB9A9');
    drawCuteCloud(1050, 188, 58, 150, 1.4);
    drawCuteHeart(831, 194, 19, '#F48AA0', 195);
    drawCuteHeart(845, 175, 12, '#F48AA0', 170);
    drawCuteHeart(648, 414, 16, '#F6A3B3', 210);

    // 창문 속 표정
    drawCuteFace(477, 419, 42, '#7A5639', '#FFB7AF');
    drawCuteCat(720, 490, 40, '#FFF9ED');
    drawCuteFlower(154, 538, 20, '#F29AAE', 215);
    drawCuteFlower(192, 558, 14, '#FFD16F', 210);
    drawCuteFlower(1020, 550, 18, '#F29AAE', 200);
    drawCuteSparkle(994, 458, 6, '#FFE7A3', 160);
  }

  if (theme.key === 'studio') {
    drawCuteCat(714, 276, 30, '#FFF8E8');
    drawCuteHeart(210, 268, 15, '#FF9FB0', 165);
    drawCuteHeart(248, 244, 9, '#FF9FB0', 120);
    drawCuteSparkle(596, 236, 8, '#FFE7A1', 180);
    drawCuteSparkle(552, 254, 4, '#FFFFFF', 120);

    // 컵 친구
    fillScene('#F9EFFF', 230);
    rect(608, 360, 34, 25, 7);
    fillScene('#CFBDF2', 220);
    ellipse(625, 361, 26, 8);
    drawCuteFace(625, 371, 16, '#4D405E', '#FFB8C2');

    // 화분 친구
    fillScene('#6C568B', 230);
    rect(82, 410, 38, 27, 5);
    fillScene('#84C99E', 220);
    ellipse(93, 398, 18, 24);
    ellipse(109, 394, 17, 26);
    drawCuteFace(101, 408, 18, '#3B4A40', '#FFB9C3');
  }

  if (theme.key === 'dance') {
    drawCuteHeart(522, 289, 12, '#F58AA4', 165);
    drawCuteHeart(680, 342, 16, '#F58AA4', 130);
    drawCuteSparkle(438, 328, 6, '#FFFFFF', 160);
    drawCuteSparkle(752, 303, 5, '#FFFFFF', 140);
    drawCuteSparkle(1008, 422, 5, '#FFE7A0', 170);

    // 물병 표정
    drawCuteFace(898, 450, 13, '#386F62', '#FFB7C0');
    drawCuteCloud(322, 214, 42, 80, 2.2);
    drawCuteHeart(932, 228, 13, '#F58AA4', 125);
  }

  if (theme.key === 'rain') {
    drawCuteCloud(286, 228, 62, 205, 0.2);
    drawCuteCloud(752, 208, 48, 180, 1.8);
    drawCuteFace(899, 344, 18, '#F4F8FF', '#FFC0C6');
    drawCuteHeart(1048, 245, 13, '#F58AA4', 155);
    drawCuteHeart(1018, 269, 8, '#F58AA4', 120);

    // 오리 친구
    push();
    translate(292, 570);
    noStroke();
    fill(255, 226, 102, 235);
    ellipse(0, 0, 52, 30);
    ellipse(-19, -19, 27, 26);
    fill(255, 190, 70, 240);
    triangle(-34, -21, -48, -14, -33, -9);
    fill(24, 32, 44);
    ellipse(-24, -22, 4, 4);
    fill(255, 160, 174, 180);
    ellipse(-13, -12, 8, 4);
    fill(255, 255, 255, 100);
    ellipse(0, 8, 26, 9);
    pop();

    drawCuteSparkle(430, 246, 5, '#FFFFFF', 150);
    drawCuteSparkle(628, 276, 4, '#FFFFFF', 120);
  }
}

function drawSchoolScene(theme, t) {
  const deep = theme.deep;
  const accent = theme.accent;

  noStroke();
  fillScene(theme.bg);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // 바닥
  fillScene('#C49A58', 210);
  rect(FIELD.x, 474, FIELD.w, FIELD.h - 310);
  strokeScene('#76532D', 48);
  strokeWeight(1);
  for (let y = 492; y < FIELD.bottom; y += 28) {
    line(FIELD.left, y, FIELD.right, y);
  }
  for (let x = 80; x < FIELD.right; x += 90) {
    line(x, 474, x - 60, FIELD.bottom);
  }

  // 칠판
  noStroke();
  fillScene('#6D4A2A');
  rect(126, 214, 374, 170, 10);
  fillScene('#295846');
  rect(138, 226, 350, 146, 6);
  fillScene('#F4F1DC', 205);
  textAlign(LEFT, TOP);
  textStyle(BOLD);
  textSize(24);
  text('오늘의 준비', 162, 246);
  textSize(14);
  textStyle(NORMAL);
  text('무궁화 꽃이 피었습니다', 162, 286);
  strokeScene('#F4F1DC', 90);
  strokeWeight(1.5);
  line(162, 311, 432, 311);
  line(162, 331, 332, 331);
  noStroke();
  fillScene('#F4F1DC', 80);
  ellipse(425, 330, 34, 34);
  ellipse(448, 347, 16, 16);

  // 창문
  fillScene('#EAF7FF', 215);
  rect(764, 214, 280, 176, 8);
  strokeScene('#FFFFFF', 150);
  strokeWeight(4);
  line(904, 216, 904, 388);
  line(766, 302, 1042, 302);
  noStroke();
  fillScene('#D6EFF8', 120);
  rect(772, 222, 128, 76);
  rect(910, 222, 126, 76);
  fillScene('#F4DFA0', 50);
  ellipse(868, 240, 46, 16);
  ellipse(966, 267, 55, 17);

  // 시계
  strokeScene(deep, 105);
  strokeWeight(4);
  fillScene('#FFF7E4', 220);
  ellipse(610, 238, 52, 52);
  line(610, 238, 610, 221);
  line(610, 238, 624, 245);
  noStroke();

  // 사물함
  fillScene('#E4C06C', 210);
  rect(78, 244, 60, 153, 5);
  strokeScene('#A87726', 80);
  strokeWeight(2);
  line(108, 246, 108, 396);
  line(80, 300, 136, 300);
  line(80, 351, 136, 351);
  noStroke();
  fillScene('#8A6420', 130);
  ellipse(99, 274, 4, 4);
  ellipse(117, 274, 4, 4);
  ellipse(99, 326, 4, 4);
  ellipse(117, 326, 4, 4);

  // 책상과 의자
  const desks = [
    { x: 130, y: 490, s: 1 },
    { x: 488, y: 505, s: 0.9 },
    { x: 850, y: 492, s: 1.05 }
  ];
  for (const desk of desks) {
    noStroke();
    fillScene('#9B6B36', 145);
    rect(desk.x, desk.y, 126 * desk.s, 13 * desk.s, 4);
    rect(desk.x + 9, desk.y + 12, 8, 42 * desk.s, 3);
    rect(desk.x + 109 * desk.s, desk.y + 12, 8, 42 * desk.s, 3);
    fillScene('#D9B66D', 170);
    rect(desk.x + 21, desk.y - 8, 47 * desk.s, 9, 3);
    fillScene('#7C512A', 130);
    rect(desk.x + 24, desk.y + 48, 77 * desk.s, 10, 3);
  }

  // 조명과 분필 가루
  noStroke();
  fillScene(accent, 75);
  ellipse(600, 184, 110, 22);
  for (let i = 0; i < 10; i++) {
    const x = 210 + i * 83;
    const y = 420 + Math.sin(t * 0.6 + i) * 12;
    fillScene('#FFFFFF', 60);
    ellipse(x, y, 3, 3);
  }
}

function drawSubwayScene(theme, t) {
  const accent = theme.accent;
  const deep = theme.deep;

  noStroke();
  fillScene(theme.bg);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // 벽 타일
  strokeScene('#FFFFFF', 42);
  strokeWeight(1);
  for (let x = 30; x < FIELD.right; x += 62) {
    line(x, 190, x, 430);
  }
  for (let y = 200; y < 430; y += 52) {
    line(FIELD.left, y, FIELD.right, y);
  }

  // 전동차
  noStroke();
  fillScene('#DDEAF1', 230);
  rect(70, 225, 670, 190, 18);
  fillScene('#C3D6E2', 210);
  rect(86, 241, 638, 143, 12);
  fillScene('#2B5269', 220);
  rect(70, 368, 670, 17);

  for (let index = 0; index < 4; index++) {
    const x = 106 + index * 151;
    fillScene('#617F93', 210);
    rect(x, 258, 104, 67, 9);
    fillScene('#B9D6E7', 100);
    rect(x + 7, 264, 44, 52, 6);
    rect(x + 55, 264, 42, 52, 6);
  }

  // 문
  fillScene('#8AA5B5', 230);
  rect(654, 251, 88, 140, 9);
  fillScene('#6F8A9B', 180);
  rect(665, 263, 66, 116, 6);
  strokeScene('#D7E8F0', 150);
  strokeWeight(3);
  line(698, 265, 698, 377);

  // 노선 안내판
  noStroke();
  fillScene('#F6FAFC', 230);
  rect(828, 202, 234, 92, 10);
  fillScene(accent, 220);
  ellipse(852, 223, 18, 18);
  fillScene('#FFFFFF');
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(10);
  text('2', 852, 224);
  fillScene(deep, 230);
  textAlign(LEFT, CENTER);
  textSize(17);
  text('준비역  Ready Stn.', 872, 223);
  textStyle(NORMAL);
  textSize(10);
  text('이번 역에서 내려 앞으로!', 872, 252);
  strokeScene(accent, 170);
  strokeWeight(5);
  line(842, 274, 1038, 274);
  noStroke();
  for (let x = 860; x < 1040; x += 44) {
    fillScene('#FFFFFF');
    ellipse(x, 274, 12, 12);
    fillScene(accent);
    ellipse(x, 274, 5, 5);
  }

  // 기둥과 벤치
  fillScene('#6B8798', 155);
  rect(760, 210, 26, 218, 4);
  fillScene('#9AB4C1', 125);
  rect(108, 430, 210, 14, 4);
  rect(120, 444, 10, 36, 3);
  rect(294, 444, 10, 36, 3);

  // 승강장 바닥
  fillScene('#A9BFCB', 230);
  rect(FIELD.x, 440, FIELD.w, FIELD.h - 276);
  fillScene('#E5C74C', 210);
  rect(FIELD.left, 596, FIELD.w, 10);
  strokeScene('#6E8795', 35);
  strokeWeight(1);
  for (let y = 454; y < FIELD.bottom; y += 30) {
    line(FIELD.left, y, FIELD.right, y);
  }
  for (let x = 100; x < FIELD.right; x += 140) {
    line(x, 440, x - 60, FIELD.bottom);
  }
  noStroke();
  fillScene('#FFFFFF', 70);
  ellipse(906, 586, 180, 28);
  fillScene(accent, 35);
  ellipse(906, 586, 120, 16);

  // 지나가는 열차 표시
  fillScene(accent, 100);
  ellipse(116, 414, 12, 12 + Math.sin(t * 2) * 2);
}

function drawHomeScene(theme, t) {
  const accent = theme.accent;
  const deep = theme.deep;

  noStroke();
  fillScene(theme.bg);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // 하늘과 잔디
  fillScene('#FFE9C4', 85);
  ellipse(930, 235, 280, 160);
  fillScene('#8DB96A', 165);
  rect(FIELD.x, 508, FIELD.w, FIELD.h - 344);
  fillScene('#6F9D53', 100);
  ellipse(180, 600, 310, 80);
  ellipse(860, 594, 420, 92);

  // 집 본체
  fillScene('#F8E7C8', 245);
  rect(386, 334, 526, 186, 8);
  fillScene('#D88A53', 240);
  triangle(332, 344, 646, 180, 966, 344);
  fillScene('#B66E3F', 215);
  triangle(358, 344, 646, 207, 938, 344);
  fillScene('#A45A34', 230);
  rect(798, 214, 42, 99, 3);
  fillScene('#E7D1AD', 240);
  rect(786, 201, 66, 19, 4);

  // 창문과 문
  fillScene('#FFD57C', 235);
  rect(430, 380, 94, 78, 5);
  rect(760, 380, 94, 78, 5);
  strokeScene('#A45A34', 170);
  strokeWeight(4);
  line(477, 382, 477, 456);
  line(432, 419, 522, 419);
  line(807, 382, 807, 456);
  line(762, 419, 852, 419);
  noStroke();
  fillScene('#7D4A2A', 240);
  rect(602, 385, 92, 135, 5);
  fillScene('#EBCB83', 230);
  ellipse(679, 454, 9, 9);
  fillScene('#F6E5C5', 230);
  rect(542, 498, 210, 22, 4);
  rect(562, 520, 170, 13, 4);

  // 굴뚝 연기
  for (let i = 0; i < 4; i++) {
    const puff = (t * 18 + i * 33) % 130;
    fillScene('#FFFFFF', 32 - i * 4);
    ellipse(817 + Math.sin(t + i) * 8, 180 - puff, 20 + puff * 0.22, 16 + puff * 0.14);
  }

  // 울타리와 우편함
  strokeScene('#7A532F', 160);
  strokeWeight(5);
  line(FIELD.left, 530, FIELD.right, 530);
  line(FIELD.left, 562, FIELD.right, 562);
  for (let x = 42; x < FIELD.right; x += 54) {
    line(x, 520, x, 582);
  }
  noStroke();
  fillScene('#9A6A39', 220);
  rect(198, 466, 44, 30, 4);
  fillScene('#D8AF69', 220);
  rect(203, 457, 34, 15, 5);
  fillScene(accent, 160);
  rect(198, 481, 44, 5, 2);

  // 나무와 덤불
  fillScene('#6A4A2C', 190);
  rect(1050, 350, 18, 162, 5);
  fillScene('#6D9B51', 230);
  ellipse(1058, 326, 132, 110);
  ellipse(1012, 352, 92, 76);
  ellipse(1098, 358, 86, 68);
  fillScene('#6F9D53', 200);
  ellipse(300, 522, 98, 46);
  ellipse(988, 518, 118, 50);

  // 집 앞길
  fillScene('#D5B88C', 210);
  rect(610, 543, 108, 105, 12);
  fillScene('#EAD3AC', 135);
  rect(623, 548, 82, 100, 10);
  noStroke();
  fillScene('#6C4A2A', 170);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(10);
  text('WELCOME', 664, 570);
}

function drawStudioScene(theme, t) {
  const accent = theme.accent;
  const deep = theme.deep;

  noStroke();
  fillScene(theme.bg);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // 흡음 패널
  for (let x = 62; x < 1130; x += 48) {
    for (let y = 194; y < 342; y += 48) {
      fillScene('#FFFFFF', 18);
      rect(x, y, 35, 35, 6);
    }
  }

  // 바닥
  fillScene('#8C75AF', 120);
  rect(FIELD.x, 438, FIELD.w, FIELD.h - 274);
  strokeScene(deep, 35);
  strokeWeight(1);
  for (let y = 458; y < FIELD.bottom; y += 28) {
    line(FIELD.left, y, FIELD.right, y);
  }

  // ON AIR 사인
  fillScene('#241A3B', 235);
  rect(920, 196, 166, 42, 10);
  fillScene('#FF6D7E', 225);
  ellipse(945, 217, 9, 9);
  fillScene('#F1E8FF', 235);
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(15);
  text('ON AIR', 960, 217);

  // 책상과 모니터
  fillScene('#5A4576', 235);
  rect(248, 382, 510, 18, 5);
  rect(274, 400, 18, 92, 4);
  rect(714, 400, 18, 92, 4);
  fillScene('#2C2342', 240);
  rect(350, 270, 214, 122, 8);
  fillScene('#6E5AB4', 220);
  rect(360, 280, 194, 100, 5);

  // DAW 파형
  strokeScene('#B7A4FF', 210);
  strokeWeight(2);
  const waveY = 330;
  for (let i = 0; i < 34; i++) {
    const x = 368 + i * 5.5;
    const h = 9 + Math.abs(Math.sin(t * 2.4 + i * 0.55)) * 40;
    line(x, waveY - h / 2, x, waveY + h / 2);
  }
  noStroke();

  // 스피커
  fillScene('#302640', 245);
  rect(278, 298, 62, 82, 8);
  rect(680, 298, 62, 82, 8);
  fillScene('#7968A0', 200);
  ellipse(309, 326, 28, 28);
  ellipse(711, 326, 28, 28);
  fillScene('#413455', 235);
  ellipse(309, 358, 16, 16);
  ellipse(711, 358, 16, 16);

  // 키보드
  fillScene('#EDE6FA', 230);
  rect(396, 395, 194, 28, 4);
  fillScene('#55446E', 210);
  for (let i = 0; i < 12; i++) {
    rect(404 + i * 15, 400, 10, 17, 2);
  }

  // 마이크와 기타
  strokeScene('#D9CFF0', 235);
  strokeWeight(4);
  line(844, 436, 864, 312);
  line(864, 312, 894, 292);
  noStroke();
  fillScene('#2B223C', 245);
  ellipse(900, 286, 33, 26);
  fillScene('#D9CFF0', 160);
  ellipse(900, 286, 22, 16);
  fillScene('#2B223C', 240);
  ellipse(844, 437, 60, 12);

  // 벽 기타
  push();
  translate(1008, 330);
  rotate(-0.28);
  fillScene('#D39A52', 235);
  ellipse(0, 0, 82, 64);
  fillScene('#4D3728', 240);
  ellipse(0, 0, 25, 25);
  rect(-10, 29, 20, 122, 4);
  fillScene('#7A5332', 240);
  rect(-14, 146, 28, 34, 4);
  noStroke();
  strokeScene('#F4E6C9', 150);
  strokeWeight(1);
  line(-2, 36, -2, 142);
  for (let i = 0; i < 4; i++) {
    line(-2, 55 + i * 21, 6, 58 + i * 21);
  }
  pop();

  // 이퀄라이저
  for (let i = 0; i < 28; i++) {
    const x = 70 + i * 36;
    const h = 12 + (Math.sin(t * 2.1 + i * 0.7) + 1) * 24;
    fillScene(accent, 55);
    rect(x, 430 - h, 9, h, 4);
  }
}

function drawDanceScene(theme, t) {
  const accent = theme.accent;
  const deep = theme.deep;

  noStroke();
  fillScene(theme.bg);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // 거울 벽
  for (let x = 60; x < 1120; x += 208) {
    fillScene('#E7FFF7', 45);
    rect(x, 204, 184, 220, 10);
    strokeScene('#FFFFFF', 90);
    strokeWeight(3);
    rect(x + 8, 212, 168, 204, 7);
    noStroke();
    fillScene('#FFFFFF', 18);
    triangle(x + 14, 408, x + 82, 220, x + 150, 408);
  }

  // 바와 스피커
  strokeScene('#F2FFFA', 190);
  strokeWeight(7);
  line(84, 368, 1080, 368);
  strokeWeight(5);
  line(120, 368, 120, 430);
  line(1030, 368, 1030, 430);
  noStroke();
  fillScene('#305E50', 225);
  rect(998, 388, 96, 76, 8);
  fillScene('#A6E8D2', 165);
  ellipse(1036, 420, 34, 34);
  ellipse(1070, 420, 34, 34);

  // 나무 바닥
  fillScene('#D7B77B', 220);
  rect(FIELD.x, 438, FIELD.w, FIELD.h - 274);
  strokeScene('#8F693B', 50);
  strokeWeight(1);
  for (let i = 0; i < 9; i++) {
    const y = 452 + i * 23;
    line(FIELD.left, y, FIELD.right, y);
  }
  for (let i = 0; i < 15; i++) {
    const x = 80 + i * 76;
    line(x, 438, 600 + (x - 600) * 0.52, FIELD.bottom);
  }

  // 천장 조명
  noStroke();
  for (let i = 0; i < 4; i++) {
    const x = 240 + i * 240;
    fillScene('#FFFFFF', 70);
    ellipse(x, 188, 88, 14);
    fillScene('#FFF8D8', 42);
    triangle(x - 40, 197, x + 40, 197, x + 110, 290);
  }

  // DANCE 네온
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(22);
  fillScene(accent, 130);
  text('D A N C E', 590, 314);

  // 물병
  fillScene('#FFFFFF', 125);
  rect(892, 430, 13, 48, 5);
  rect(895, 423, 7, 8, 2);
  fillScene(accent, 90);
  rect(894, 442, 9, 20, 3);

  // 반짝임
  for (let i = 0; i < 12; i++) {
    const x = 140 + i * 84;
    const y = 480 + Math.sin(t * 1.1 + i) * 18;
    fillScene('#FFFFFF', 55);
    ellipse(x, y, 3, 3);
  }
}

function drawRainScene(theme, t) {
  const accent = theme.accent;
  const deep = theme.deep;

  noStroke();
  fillScene(theme.bg);
  rect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // 도시 건물
  const buildings = [
    { x: 40, w: 150, h: 226, c: '#6F7C87' },
    { x: 202, w: 118, h: 178, c: '#7B8792' },
    { x: 334, w: 180, h: 250, c: '#62707B' },
    { x: 528, w: 135, h: 195, c: '#77848F' },
    { x: 678, w: 160, h: 230, c: '#697680' },
    { x: 850, w: 120, h: 170, c: '#798691' },
    { x: 984, w: 156, h: 214, c: '#68757F' }
  ];

  for (const building of buildings) {
    fillScene(building.c, 180);
    rect(building.x, 190, building.w, building.h, 5);
    fillScene('#FFE6A5', 55);
    for (let x = building.x + 20; x < building.x + building.w - 15; x += 34) {
      for (let y = 220; y < 190 + building.h - 30; y += 44) {
        rect(x, y, 13, 18, 2);
      }
    }
  }

  // 노면과 보도
  fillScene('#59636B', 235);
  rect(FIELD.x, 438, FIELD.w, FIELD.h - 274);
  fillScene('#737E86', 220);
  rect(FIELD.x, 438, FIELD.w, 82);
  fillScene('#465159', 230);
  rect(FIELD.x, 520, FIELD.w, FIELD.h - 356);
  strokeScene('#D9E1E7', 100);
  strokeWeight(3);
  line(FIELD.left, 520, FIELD.right, 520);

  // 횡단보도
  noStroke();
  for (let i = 0; i < 7; i++) {
    fillScene('#E8EEF2', 130);
    rect(430 + i * 62, 545, 35, 88, 2);
  }

  // 신호등
  fillScene('#333D45', 245);
  rect(862, 261, 75, 142, 13);
  fillScene('#1D252C', 245);
  rect(873, 276, 53, 31, 8);
  rect(873, 313, 53, 31, 8);
  rect(873, 350, 53, 31, 8);
  fillScene(phase === 'freeze' ? '#FF5D69' : '#5F3A3E', phase === 'freeze' ? 255 : 180);
  ellipse(899, 291, 17, 17);
  fillScene(phase === 'warning' ? '#FFC85A' : '#5C5038', phase === 'warning' ? 255 : 180);
  ellipse(899, 328, 17, 17);
  fillScene(phase === 'advance' ? '#62E0B0' : '#355648', phase === 'advance' ? 255 : 180);
  ellipse(899, 365, 17, 17);
  fillScene('#414C54', 245);
  rect(894, 402, 11, 143, 3);

  // 가로등
  fillScene('#39454D', 235);
  rect(190, 295, 10, 245, 3);
  rect(160, 288, 62, 7, 3);
  fillScene('#FFE8A8', 105);
  ellipse(158, 300, 20, 22);
  for (let i = 0; i < 3; i++) {
    fillScene('#FFE8A8', 15 - i * 3);
    ellipse(158, 300, 80 + i * 55, 80 + i * 55);
  }

  // 빗줄기와 물웅덩이
  strokeScene('#ECF5FF', 120);
  strokeWeight(1.2);
  for (let i = 0; i < 75; i++) {
    const x = (i * 67 + t * 52) % (FIELD.w + 120) + FIELD.x - 60;
    const y = (i * 113 + t * 310) % (FIELD.h + 90) + FIELD.top - 45;
    line(x, y, x - 8, y + 19);
  }

  noStroke();
  fillScene('#C9D7E0', 36);
  ellipse(300, 590, 170, 26);
  ellipse(760, 610, 230, 32);
  ellipse(1040, 577, 120, 20);

  // 작은 표지판
  fillScene('#E4EBF0', 210);
  rect(330, 326, 122, 44, 6);
  fillScene(deep, 220);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(10);
  text('천천히 · STOP', 391, 348);
  fillScene('#424D55', 235);
  rect(386, 370, 9, 68, 3);
}

/* -----------------------------
   술래 / 시선
   ----------------------------- */
function drawTagger() {
  const x = 1128;
  const y = 455;
  const t = millis() / 1000;

  if (phase === 'freeze') {
    noStroke();
    for (let i = 0; i < 3; i++) {
      const spread = i * 76;
      const alpha = 15 - i * 2;
      fill(255, 58, 73, alpha);
      triangle(
        x - 25, y - 18,
        FIELD.left + 12, y - 152 + spread,
        FIELD.left + 12, y + 94 + spread
      );
    }
  }

  push();
  translate(x, y);

  noStroke();
  fill(0, 0, 0, 38);
  ellipse(0, 44, 78, 22);

  if (phase === 'advance') {
    fill(30, 40, 58);
    ellipse(0, 18, 58, 70);
    fill(42, 55, 79);
    ellipse(0, 21, 40, 54);
    fill(28, 34, 48);
    ellipse(0, -18, 46, 45);
    fill(55, 66, 88);
    ellipse(-12, -20, 24, 30);
    fill(255, 255, 255, 115);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(17);
    text('♪', 33, -52 + Math.sin(t * 2.2) * 5);
    textSize(12);
    text('♫', 52, -27 + Math.sin(t * 2.2 + 0.8) * 4);
  } else {
    fill(30, 40, 58);
    ellipse(0, 18, 58, 70);
    fill(42, 55, 79);
    ellipse(0, 21, 40, 54);
    fill(28, 34, 48);
    ellipse(0, -18, 48, 47);

    const eyeGlow = phase === 'freeze' ? 255 : 100;
    fill(255, 90, 100, eyeGlow);
    ellipse(-12, -20, 7, 7);
    ellipse(8, -20, 7, 7);
    fill(255, 225, 225, phase === 'freeze' ? 230 : 80);
    ellipse(-13, -21, 2.5, 2.5);
    ellipse(7, -21, 2.5, 2.5);

    if (phase === 'freeze') {
      noFill();
      stroke(255, 80, 94, 100);
      strokeWeight(2);
      ellipse(0, -18, 60 + Math.sin(t * 8) * 6, 60 + Math.sin(t * 8) * 6);
    }
  }

  noStroke();
  textAlign(CENTER, BOTTOM);
  textStyle(BOLD);
  textSize(11);
  fill(255, 255, 255, 170);
  text('술래', 0, -62);
  pop();

  if (phase === 'freeze') {
    push();
    noFill();
    stroke(255, 66, 82, 55 + Math.sin(t * 7) * 25);
    strokeWeight(6);
    rect(FIELD.x + 4, FIELD.y + 4, FIELD.w - 8, FIELD.h - 8, 20);
    pop();
  }
}

/* -----------------------------
   아이템 / 플레이어
   ----------------------------- */
function drawItems() {
  for (const item of items) {
    const age = (millis() - item.bornAt) / 1000;
    const popScale = easeOutBack(Math.min(1, age / 0.36));
    const bob = Math.sin(millis() / 480 + (item.phaseOffset || 0)) * 3;
    const itemColor = ITEM_TYPES[item.type].color;
    const wrong = item.wrong === true;
    const outlineColor = wrong ? RED : itemColor;

    push();
    translate(item.x, item.y + bob);
    scale(popScale);
    if (wrong) rotate(Math.sin(millis() / 150 + item.phaseOffset) * 0.055);

    noStroke();
    fill(red(color(outlineColor)), green(color(outlineColor)), blue(color(outlineColor)), wrong ? 35 : 28);
    rect(-12, 14, 24, 44, 12);

    if (wrong) {
      const warningAlpha = 34 + Math.sin(millis() / 180) * 20;
      fill(255, 77, 94, warningAlpha);
      ellipse(0, 0, 84, 84);
    }

    fill(0, 0, 0, 35);
    ellipse(0, 33, 50, 14);

    fillScene(wrong ? '#FFF2F1' : '#FFFFFF', 240);
    rect(-27, -27, 54, 54, 16);
    noFill();
    stroke(red(color(outlineColor)), green(color(outlineColor)), blue(color(outlineColor)), wrong ? 235 : 210);
    strokeWeight(wrong ? 3 : 2.5);
    rect(-27, -27, 54, 54, 16);
    noStroke();
    drawItemIcon(item.type, 0, 0, 31, itemColor);

    if (wrong) {
      noStroke();
      fill(RED);
      ellipse(20, -20, 20, 20);
      fill(255);
      textAlign(CENTER, CENTER);
      textStyle(BOLD);
      textSize(13);
      text('!', 20, -21);
    }

    noStroke();
    const labelBackground = color(wrong ? '#8F2430' : '#0F1725');
    fill(red(labelBackground), green(labelBackground), blue(labelBackground), 220);
    const label = wrong ? '낯선 ' + ITEM_TYPES[item.type].name : ITEM_TYPES[item.type].name;
    textStyle(BOLD);
    textSize(10);
    const labelW = Math.max(44, textWidth(label) + 16);
    rect(-labelW / 2, 36, labelW, 19, 9);
    fill(255, 255, 255, 235);
    textAlign(CENTER, CENTER);
    textSize(10);
    text(label, 0, 45.5);

    pop();
  }
}

function drawPlayers() {
  for (const player of players) {
    const bob = Math.sin(player.walkPhase) * 1.7;
    const px = player.x;
    const py = player.y + bob;
    const ringOk = !player.moved;
    const ringColor = phase === 'freeze' ? (ringOk ? MINT : RED) : player.color;
    const direction = player.facing >= 0 ? 1 : -1;

    push();
    translate(px, py);

    if (player.boostTime > 0) {
      const boostAlpha = 70 + Math.sin(millis() / 50) * 25;
      stroke(red(color(player.color)), green(color(player.color)), blue(color(player.color)), boostAlpha);
      strokeWeight(3);
      for (let i = 0; i < 3; i++) {
        const offset = 36 + i * 12;
        line(-direction * offset, -10 + i * 7, -direction * (offset + 18), -10 + i * 7);
      }
      noStroke();
    }

    fill(0, 0, 0, 44);
    ellipse(0, 28, 54, 16);

    if (player.collectFlash > 0) {
      noFill();
      stroke(red(color(ringColor)), green(color(ringColor)), blue(color(ringColor)), player.collectFlash * 150);
      strokeWeight(3);
      ellipse(0, 0, player.r * 2 + 16 + (1 - player.collectFlash) * 24, player.r * 2 + 16 + (1 - player.collectFlash) * 24);
    }

    if (player.hurtFlash > 0) {
      noFill();
      stroke(255, 72, 88, player.hurtFlash * 220);
      strokeWeight(4);
      ellipse(0, 0, player.r * 2 + 22 + (1 - player.hurtFlash) * 28, player.r * 2 + 22 + (1 - player.hurtFlash) * 28);
    }

    if (phase === 'freeze') {
      noFill();
      stroke(red(color(ringColor)), green(color(ringColor)), blue(color(ringColor)), 165);
      strokeWeight(4);
      ellipse(0, 0, player.r * 2 + 14, player.r * 2 + 14);
    }

    noStroke();
    fill(red(color(player.color)), green(color(player.color)), blue(color(player.color)), 55);
    ellipse(0, 0, player.r * 2 + 10, player.r * 2 + 10);
    fill(player.color);
    ellipse(0, 0, player.r * 2, player.r * 2);

    noFill();
    stroke(255, 255, 255, 190);
    strokeWeight(2);
    ellipse(0, 0, player.r * 2 - 3, player.r * 2 - 3);

    noStroke();
    fill(255, 255, 255, 52);
    ellipse(-7, -9, 16, 12);

    const eyeOffset = player.moved && phase === 'freeze' ? 0 : player.facing * 2;
    fill(17, 28, 46);
    if (phase === 'freeze' && player.moved) {
      ellipse(-8, -4, 8, 9);
      ellipse(8, -4, 8, 9);
    } else {
      ellipse(-7 + eyeOffset, -4, 4, 5);
      ellipse(7 + eyeOffset, -4, 4, 5);
    }

    noFill();
    stroke(17, 28, 46, 170);
    strokeWeight(1.5);
    arc(0, 5, 12, 9, 0.15, PI - 0.15);

    noStroke();
    fill(255, 255, 255, 220);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(9);
    text('P' + (player.id + 1), 0, 15);

    if (phase === 'freeze') {
      noStroke();
      fill(red(color(ringColor)), green(color(ringColor)), blue(color(ringColor)));
      ellipse(29, -28, 20, 20);
      fill(255);
      textAlign(CENTER, CENTER);
      textStyle(BOLD);
      textSize(12);
      text(ringOk ? '✓' : '!', 29, -29);
    }

    pop();

    if (player.moved && phase === 'freeze') {
      noStroke();
      fill(255, 65, 81, 240);
      rect(player.x - 44, py - 91, 88, 22, 11);
      fill(255);
      textAlign(CENTER, CENTER);
      textStyle(BOLD);
      textSize(11);
      text('움직임 감지!', player.x, py - 80);
    }

    const lapNumber = Math.min(player.lapsCompleted + 1, RACE_LAPS);
    const lapLabel = shortPlayerName(player.id, 6) + '  ·  LAP ' + lapNumber + ' / ' + RACE_LAPS;
    textStyle(BOLD);
    textSize(10);
    const lapWidth = Math.max(84, textWidth(lapLabel) + 18);
    const lapTop = py > 380 ? py - 55 : py + 37;
    noStroke();
    fill(15, 23, 37, 220);
    rect(player.x - lapWidth / 2, lapTop, lapWidth, 22, 11);
    noFill();
    stroke(red(color(player.color)), green(color(player.color)), blue(color(player.color)), 145);
    strokeWeight(1);
    rect(player.x - lapWidth / 2, lapTop, lapWidth, 22, 11);
    noStroke();
    fill(player.color);
    textAlign(CENTER, CENTER);
    textSize(10);
    text(lapLabel, player.x, lapTop + 11);
  }
}

/* -----------------------------
   필드 이펙트
   ----------------------------- */
function drawFieldEffects() {
  if (phase === 'freeze') {
    push();
    noFill();
    stroke(255, 58, 74, 40 + Math.sin(millis() / 90) * 20);
    strokeWeight(10);
    rect(FIELD.x + 5, FIELD.y + 5, FIELD.w - 10, FIELD.h - 10, 20);
    pop();
  }

  for (const particle of particles) {
    const alpha = particle.life / particle.maxLife;
    noStroke();
    fill(red(particle.color), green(particle.color), blue(particle.color), alpha * 220);
    ellipse(particle.x, particle.y, particle.size * alpha, particle.size * alpha);
  }

  for (const floater of floaters) {
    const alpha = floater.life / floater.maxLife;
    noStroke();
    fill(red(floater.color), green(floater.color), blue(floater.color), alpha * 255);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(floater.size);
    text(floater.text, floater.x, floater.y);
  }
}

/* -----------------------------
   배너 / 오버레이
   ----------------------------- */
function drawBanner() {
  if (phase === 'warning') drawWarningBanner();
  if (phase === 'freeze') drawFreezeBanner();
  if (phase === 'resolve') drawResultBanner();
}

function drawWarningBanner() {
  const theme = THEMES[currentTheme];
  const t = millis() / 1000;
  const x = 260;
  const y = FIELD.top + 12;
  const w = 680;
  const h = 126;

  push();
  noStroke();
  fill(11, 18, 31, 238);
  rect(x, y, w, h, 18);
  noFill();
  stroke(red(color(theme.accent)), green(color(theme.accent)), blue(color(theme.accent)), 210);
  strokeWeight(2);
  rect(x, y, w, h, 18);

  noStroke();
  fill(red(color(theme.accent)), green(color(theme.accent)), blue(color(theme.accent)));
  rect(x, y, 7, h, 18, 0, 0, 18);

  textAlign(LEFT, TOP);
  fill(MUTED);
  textStyle(BOLD);
  textSize(10);
  text('THEME CHANGE  ·  아이템 등장!', x + 28, y + 18);

  fill(PAPER);
  textSize(28);
  text(theme.name, x + 28, y + 36);

  fill(theme.accent);
  textStyle(BOLD);
  textSize(13);
  text('수집 아이템  ·  ' + theme.itemLabel, x + 28, y + 78);

  fill(190, 204, 223);
  textStyle(NORMAL);
  textSize(11);
  text(theme.placeLine + '  ·  낯선 아이템은 먹으면 뒤로!', x + 28, y + 99, 470, 22);

  const iconX = x + w - 112;
  const iconY = y + 63;
  if (theme.spawnTypes.length === 1) {
    drawItemIcon(theme.spawnTypes[0], iconX + 35, iconY, 42, theme.accent);
    textAlign(CENTER, TOP);
    textStyle(BOLD);
    textSize(10);
    fill(theme.accent);
    text(ITEM_TYPES[theme.spawnTypes[0]].name, iconX + 35, y + 96);
  } else {
    drawItemIcon(theme.spawnTypes[0], iconX + 4, iconY, 34, theme.accent);
    fill(MUTED);
    textSize(12);
    text('+', iconX + 34, iconY - 9);
    drawItemIcon(theme.spawnTypes[1], iconX + 54, iconY, 34, theme.accent);
    textAlign(CENTER, TOP);
    textStyle(BOLD);
    textSize(9);
    fill(theme.accent);
    text(ITEM_TYPES[theme.spawnTypes[0]].name + ' / ' + ITEM_TYPES[theme.spawnTypes[1]].name, iconX + 36, y + 94);
  }

  textAlign(RIGHT, TOP);
  fill(theme.accent);
  textStyle(BOLD);
  textSize(13);
  text(ceil(phaseRemaining * 10) / 10 + '초', x + w - 28, y + 18);

  fill(255, 255, 255, 55);
  rect(x + 28, y + 112, w - 56, 3, 2);
  fill(theme.accent);
  rect(x + 28, y + 112, (w - 56) * (phaseRemaining / phaseDuration), 3, 2);

  if (Math.sin(t * 10) > 0) {
    textAlign(CENTER, TOP);
    fill(255, 255, 255, 105);
    textSize(9);
    text('지금 달리세요! 낯선 아이템은 피하고 좋은 아이템만 드세요.', x + w / 2, y + h + 6);
  }

  pop();
}

function drawFreezeBanner() {
  const x = 288;
  const y = FIELD.top + 12;
  const w = 624;
  const h = 100;

  push();
  noStroke();
  fill(18, 12, 22, 238);
  rect(x, y, w, h, 18);
  noFill();
  stroke(255, 82, 98, 210 + Math.sin(millis() / 100) * 30);
  strokeWeight(2);
  rect(x, y, w, h, 18);

  textAlign(LEFT, TOP);
  fill(RED);
  textStyle(BOLD);
  textSize(10);
  text('FREEZE  ·  술래가 보고 있어요', x + 26, y + 16);

  fill(PAPER);
  textSize(26);
  text('정지!', x + 26, y + 32);

  fill(236, 240, 248);
  textStyle(NORMAL);
  textSize(13);
  text('움직이면 115px 뒤로 밀립니다. WASD · IJKL에서 손을 떼세요.', x + 113, y + 38, 460, 34);

  textAlign(RIGHT, TOP);
  fill(RED);
  textStyle(BOLD);
  textSize(13);
  text(ceil(phaseRemaining * 10) / 10 + '초', x + w - 26, y + 16);

  const p1ok = !players[0].moved;
  const p2ok = !players[1].moved;
  textAlign(CENTER, TOP);
  textSize(11);
  fill(p1ok ? MINT : RED);
  text(shortPlayerName(0, 5) + ' ' + (p1ok ? '정지 완료' : '움직임 감지!'), x + 146, y + 74);
  fill(p2ok ? MINT : RED);
  text(shortPlayerName(1, 5) + ' ' + (p2ok ? '정지 완료' : '움직임 감지!'), x + 300, y + 74);

  fill(255, 255, 255, 55);
  rect(x + 26, y + 92, w - 52, 3, 2);
  fill(RED);
  rect(x + 26, y + 92, (w - 52) * (phaseRemaining / phaseDuration), 3, 2);
  pop();
}

function drawResultBanner() {
  if (!lastResults) return;

  const success = lastResults.allSuccess;
  const resultColor = success ? MINT : RED;
  const x = 286;
  const y = FIELD.top + 58;
  const w = 628;
  const h = 190;

  push();
  noStroke();
  fill(11, 18, 31, 242);
  rect(x, y, w, h, 20);
  noFill();
  stroke(red(color(resultColor)), green(color(resultColor)), blue(color(resultColor)), 210);
  strokeWeight(2);
  rect(x, y, w, h, 20);

  textAlign(CENTER, TOP);
  noStroke();
  fill(resultColor);
  textStyle(BOLD);
  textSize(10);
  text('ROUND RESULT', x + w / 2, y + 19);

  fill(PAPER);
  textSize(31);
  text(success ? '완벽한 정지!' : '움직임이 감지됐어요', x + w / 2, y + 39);

  textStyle(NORMAL);
  textSize(13);
  fill(216, 225, 238);
  text('아이템은 그대로 유지됩니다. 잠시 후 다시 달리세요!', x + 40, y + 79, w - 80, 24);

  const columns = [
    { x: x + w * 0.28, id: 0 },
    { x: x + w * 0.72, id: 1 }
  ];

  for (const column of columns) {
    const result = lastResults.results[column.id];
    const playerColor = column.id === 0 ? P1_COLOR : P2_COLOR;
    const lineColor = result.success ? MINT : RED;
    textAlign(CENTER, TOP);
    fill(playerColor);
    textStyle(BOLD);
    textSize(14);
    text(shortPlayerName(column.id, 6), column.x, y + 115);

    fill(lineColor);
    textSize(12);
    text(result.success ? '정지 성공' : '뒤로 밀림', column.x, y + 137);

    fill(220, 228, 240);
    textStyle(NORMAL);
    textSize(10);
    text(
      result.success ? '그대로 멈췄습니다.' : (result.reasons.join(' · ') || '움직임 감지'),
      column.x - 132,
      y + 156,
      264,
      22
    );
  }

  textAlign(CENTER, TOP);
  fill(144, 158, 179);
  textSize(10);
  text(
    success ? '두 사람 모두 완벽하게 멈췄습니다.' : '실패한 플레이어는 출발선 쪽으로 115px 밀렸습니다.',
    x + w / 2,
    y + 178
  );
  pop();
}

/* -----------------------------
   HUD
   ----------------------------- */
function drawHeader() {
  push();
  noStroke();
  fill(11, 18, 31);
  rect(0, 0, W, HEADER_H);

  const theme = THEMES[currentTheme];
  const phaseInfo = getPhaseInfo();
  const timerDanger = gameRemaining <= 30;

  fill(255, 255, 255, 8);
  rect(24, 20, 176, 108, 16);

  textAlign(LEFT, TOP);
  fill(MUTED);
  textStyle(BOLD);
  textSize(10);
  text('남은 시간', 40, 34);

  textAlign(RIGHT, TOP);
  fill(ORANGE);
  textSize(9);
  text(RACE_LAPS + ' LAPS', 184, 35);
  textAlign(LEFT, TOP);

  fill(timerDanger && Math.sin(millis() / 120) > -0.15 ? RED : PAPER);
  textSize(35);
  text(formatTime(gameRemaining), 40, 48);

  fill(red(color(P1_COLOR)), green(color(P1_COLOR)), blue(color(P1_COLOR)), 28);
  rect(40, 91, 68, 22, 8);
  fill(red(color(P2_COLOR)), green(color(P2_COLOR)), blue(color(P2_COLOR)), 24);
  rect(112, 91, 72, 22, 8);

  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(10);
  fill(P1_COLOR);
  text(shortPlayerName(0, 3) + '  ' + players[0].itemsCollected, 74, 102);
  fill(P2_COLOR);
  text(shortPlayerName(1, 3) + '  ' + players[1].itemsCollected, 148, 102);

  textAlign(CENTER, TOP);
  fill(red(color(phaseInfo.color)), green(color(phaseInfo.color)), blue(color(phaseInfo.color)), 30);
  rect(564, 14, 72, 22, 11);
  fill(phaseInfo.color);
  textStyle(BOLD);
  textSize(10);
  text(phaseInfo.label, 600, 20);

  fill(PAPER);
  textSize(24);
  text('무궁화 꽃이 피었습니다', 600, 41);

  const gaugeX = 320;
  const gaugeY = 76;
  const gaugeW = 550;
  const gaugeH = 10;
  noStroke();
  fill(255, 255, 255, 22);
  rect(gaugeX, gaugeY, gaugeW, gaugeH, 5);
  fill(phaseInfo.color);
  const progress = phase === 'freeze'
    ? phaseRemaining / phaseDuration
    : Math.max(0, phaseRemaining / phaseDuration);
  rect(gaugeX, gaugeY, Math.max(4, gaugeW * progress), gaugeH, 5);

  noStroke();
  fill(167, 182, 204);
  textStyle(NORMAL);
  textSize(11);
  text(phaseInfo.helper, 600, 98);

  const panelX = 879;
  const panelY = 20;
  const panelW = 297;
  fill(red(color(theme.accent)), green(color(theme.accent)), blue(color(theme.accent)), 23);
  rect(panelX, panelY, panelW, 108, 16);
  noFill();
  stroke(red(color(theme.accent)), green(color(theme.accent)), blue(color(theme.accent)), 82);
  strokeWeight(1);
  rect(panelX, panelY, panelW, 108, 16);

  noStroke();
  fill(theme.accent);
  ellipse(panelX + 18, panelY + 20, 8, 8);
  textAlign(LEFT, TOP);
  fill(MUTED);
  textStyle(BOLD);
  textSize(9);
  text('CURRENT THEME', panelX + 30, panelY + 14);

  fill(PAPER);
  textSize(21);
  text(theme.name, panelX + 18, panelY + 31);

  fill(theme.accent);
  textStyle(BOLD);
  textSize(11);
  text('수집  ·  ' + theme.itemLabel, panelX + 18, panelY + 62);

  fill(174, 190, 211);
  textStyle(NORMAL);
  textSize(9);
  text(theme.placeLine, panelX + 18, panelY + 84, panelW - 36, 22);
  pop();
}

function getPhaseInfo() {
  if (phase === 'advance') {
    return {
      label: '전진 페이즈',
      color: MINT,
      helper: 'WASD · IJKL로 달리세요. 아이템에 닿으면 자동으로 먹습니다.'
    };
  }
  if (phase === 'warning') {
    return {
      label: '경고 페이즈',
      color: ORANGE,
      helper: '테마 변경! 새 아이템을 먹고 결승선을 향해 달리세요.'
    };
  }
  if (phase === 'freeze') {
    return {
      label: '정지 페이즈',
      color: RED,
      helper: '술래가 보고 있어요! 움직이면 115px 뒤로 밀립니다.'
    };
  }
  return {
    label: '판정',
    color: BLUE,
    helper: '잠시 후 다음 라운드가 시작됩니다.'
  };
}

function drawFooter() {
  push();
  noStroke();
  fill(11, 18, 31);
  rect(0, 655, W, 45, 0, 0, 20, 20);

  fill(P1_COLOR);
  ellipse(34, 677, 9, 9);
  fill(199, 211, 228);
  textAlign(LEFT, CENTER);
  textStyle(NORMAL);
  textSize(11);
  text('WASD  상하좌우 이동', 48, 677);

  fill(P2_COLOR);
  ellipse(382, 677, 9, 9);
  fill(199, 211, 228);
  text('IJKL  상하좌우 이동', 396, 677);

  textAlign(RIGHT, CENTER);
  fill(MINT);
  textStyle(BOLD);
  textSize(10);
  text('아이템 자동 획득 · 낯선 것은 뒤로! · 6바퀴 먼저 완주!', 1164, 677);
  pop();
}

function drawToast() {
  if (!toast) return;

  const alpha = Math.min(1, toast.life * 2.8);
  push();
  textSize(11);
  const textW = textWidth(toast.text);
  const width = Math.min(680, textW + 34);
  const x = 600 - width / 2;
  const y = 609;

  noStroke();
  fill(10, 17, 29, 220 * alpha);
  rect(x, y, width, 28, 14);
  fill(red(color(toast.color)), green(color(toast.color)), blue(color(toast.color)), 230 * alpha);
  ellipse(x + 15, y + 14, 6, 6);
  fill(255, 255, 255, 238 * alpha);
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(11);
  text(toast.text, x + 27, y + 14);
  pop();
}

function showToast(text, colorValue = MUTED, life = 1.5) {
  toast = {
    text,
    color: colorValue,
    life,
    maxLife: life
  };
}

/* -----------------------------
   타이틀
   ----------------------------- */
function drawTitle() {
  background(10, 15, 27);
  const t = millis() / 1000;

  drawTitleBackground(t);

  textAlign(CENTER, CENTER);
  noStroke();

  fill(255, 255, 255, 15);
  rect(490, 23, 220, 26, 13);
  fill(MINT);
  textStyle(BOLD);
  textSize(10);
  text('2P LOCAL RACE  ·  6 LAPS', 600, 36);

  textStyle(BOLD);
  const titleSize = 66;
  textSize(titleSize);
  const firstPart = '준비 ';
  const secondPart = '완료!';
  const fullWidth = textWidth(firstPart) + textWidth(secondPart);
  const titleStart = 600 - fullWidth / 2;

  textAlign(LEFT, CENTER);
  fill(PAPER);
  text(firstPart, titleStart, 106);
  fill(MINT);
  text(secondPart, titleStart + textWidth(firstPart), 106);

  textAlign(CENTER, CENTER);
  fill(155, 177, 209);
  textStyle(BOLD);
  textSize(11);
  text('R E A D Y   T O   F R E E Z E', 600, 145);

  textStyle(NORMAL);
  fill(184, 198, 219);
  textSize(14);
  text('아이템을 먹고 6바퀴를 달려 먼저 완주하는 사람이 승리!', 600, 172);

  drawControlCard(103, 202, 318, 150, 0);
  drawControlCard(441, 202, 318, 150, 1);
  drawRulesCard(779, 202, 318, 150);

  textAlign(LEFT, CENTER);
  fill(PAPER);
  textStyle(BOLD);
  textSize(14);
  text('6가지 테마 · 수집 아이템', 62, 380);
  textAlign(RIGHT, CENTER);
  fill(MUTED);
  textStyle(NORMAL);
  textSize(10);
  text('경고 페이즈마다 테마가 무작위로 바뀝니다', 1138, 380);

  THEME_KEYS.forEach((key, index) => {
    drawThemeCard(THEMES[key], 61 + index * 182, 395, 168, 135);
  });

  textAlign(CENTER, CENTER);
  noStroke();
  fill(137, 157, 181);
  textStyle(NORMAL);
  textSize(9);
  text('닉네임을 입력하고 Enter 또는 시작 버튼을 누르세요', 600, 541);

  textAlign(CENTER, CENTER);
  noStroke();
  fill(136, 153, 176);
  textStyle(NORMAL);
  textSize(10);
  text('한 키보드로 두 명이 경쟁합니다. 아이템을 먹고 6바퀴를 먼저 완주하세요!', 600, 635);

  drawFlower(74, 628, 24, '#4BA5FF', 60);
  drawFlower(1127, 626, 28, '#FF6D7E', 52);
}

function drawTitleBackground(t) {
  noStroke();
  for (let i = 0; i < 8; i++) {
    fill(57, 119, 255, 4);
    ellipse(190, 105, 250 + i * 100, 250 + i * 100);
    fill(255, 95, 118, 3);
    ellipse(1030, 560, 300 + i * 95, 300 + i * 95);
  }

  for (let x = 40; x < W; x += 44) {
    for (let y = 48; y < H; y += 44) {
      fill(255, 255, 255, 11);
      ellipse(x, y, 1.5, 1.5);
    }
  }

  stroke(255, 255, 255, 10);
  strokeWeight(1);
  line(61, 473, 1138, 473);
  line(61, 544, 1138, 544);

  noFill();
  stroke(255, 255, 255, 16);
  strokeWeight(2);
  for (let i = 0; i < 15; i++) {
    const x = 90 + i * 72;
    line(x, 690, x, 700);
  }

  drawFlower(1100, 84, 44, '#FFC45C', 38);
  drawFlower(95, 100, 30, '#63E4BA', 30);
  drawFlower(880, 625, 18, '#4BA5FF', 34);

  noFill();
  stroke(255, 255, 255, 20);
  strokeWeight(1);
  ellipse(1100, 84, 150 + Math.sin(t * 0.8) * 8, 150 + Math.sin(t * 0.8) * 8);
}

function drawControlCard(x, y, w, h, playerId) {
  const playerColor = playerId === 0 ? P1_COLOR : P2_COLOR;
  const playerName = playerId === 0 ? 'PLAYER 1' : 'PLAYER 2';
  const keyRows = playerId === 0
    ? [
        { keys: 'WASD', action: '상하좌우 이동' },
        { keys: 'AUTO', action: '아이템 자동 획득' },
        { keys: '!', action: '낯선 아이템은 피하기' }
      ]
    : [
        { keys: 'IJKL', action: '상하좌우 이동' },
        { keys: 'AUTO', action: '아이템 자동 획득' },
        { keys: '!', action: '낯선 아이템은 피하기' }
      ];

  push();
  noStroke();
  fill(17, 26, 43, 225);
  rect(x, y, w, h, 16);
  noFill();
  stroke(255, 255, 255, 20);
  strokeWeight(1);
  rect(x, y, w, h, 16);

  noStroke();
  fill(playerColor);
  rect(x + 16, y, 68, 3, 0, 0, 3, 3);

  fill(playerColor);
  ellipse(x + 24, y + 29, 11, 11);
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(10);
  text(playerName, x + 38, y + 26);
  fill(PAPER);
  textSize(17);
  text(playerId === 0 ? '파란 원' : '빨간 원', x + 38, y + 44);

  keyRows.forEach((row, index) => {
    const rowY = y + 71 + index * 25;
    const keyW = row.keys.length > 2 ? 54 : 32;
    drawKeyChip(row.keys, x + 18, rowY, keyW, 20, playerColor);
    fill(202, 214, 230);
    textAlign(LEFT, CENTER);
    textStyle(NORMAL);
    textSize(11);
    text(row.action, x + 18 + keyW + 10, rowY + 10);
  });
  pop();
}

function drawRulesCard(x, y, w, h) {
  push();
  noStroke();
  fill(17, 26, 43, 225);
  rect(x, y, w, h, 16);
  noFill();
  stroke(255, 255, 255, 20);
  strokeWeight(1);
  rect(x, y, w, h, 16);

  noStroke();
  fill(ORANGE);
  rect(x + 16, y, 68, 3, 0, 0, 3, 3);

  fill(ORANGE);
  ellipse(x + 24, y + 29, 11, 11);
  textAlign(LEFT, CENTER);
  textStyle(BOLD);
  textSize(10);
  text('HOW TO PLAY', x + 38, y + 26);
  fill(PAPER);
  textSize(17);
  text('레이스 규칙', x + 38, y + 44);

  const rules = [
    'WASD · IJKL로 상하좌우 이동',
    '아이템 자동 획득 + 가속',
    '낯선 아이템을 먹으면 뒤로!',
    '노래가 멈추면 완전히 정지',
    '6바퀴 먼저 완주한 사람 승리'
  ];

  rules.forEach((rule, index) => {
    const rowY = y + 69 + index * 17;
    fill(255, 255, 255, 40);
    ellipse(x + 23, rowY + 6, 5, 5);
    if (index === 2) fill(255, 154, 165);
    else fill(184, 199, 218);
    textStyle(index === 2 ? BOLD : NORMAL);
    textSize(9.5);
    text(rule, x + 35, rowY + 6);
  });
  pop();
}

function drawThemeCard(theme, x, y, w, h) {
  push();
  noStroke();
  fill(17, 26, 43, 226);
  rect(x, y, w, h, 15);

  fill(red(color(theme.accent)), green(color(theme.accent)), blue(color(theme.accent)), 168);
  rect(x + 14, y, w - 28, 3, 0, 0, 3, 3);

  noFill();
  stroke(red(color(theme.accent)), green(color(theme.accent)), blue(color(theme.accent)), 55);
  strokeWeight(1);
  rect(x, y, w, h, 15);

  noStroke();
  textAlign(LEFT, TOP);
  fill(PAPER);
  textStyle(BOLD);
  textSize(16);
  text(theme.name, x + 14, y + 16);

  textAlign(RIGHT, TOP);
  fill(theme.accent);
  textSize(8);
  text(theme.tag, x + w - 14, y + 21);

  const iconY = y + 69;
  if (theme.spawnTypes.length === 1) {
    drawItemIcon(theme.spawnTypes[0], x + w / 2, iconY, 31, theme.accent);
  } else {
    drawItemIcon(theme.spawnTypes[0], x + w / 2 - 19, iconY, 27, theme.accent);
    drawItemIcon(theme.spawnTypes[1], x + w / 2 + 19, iconY, 27, theme.accent);
  }

  noStroke();
  textAlign(CENTER, CENTER);
  fill(179, 194, 214);
  textStyle(NORMAL);
  textSize(10);
  text(theme.itemLabel, x + w / 2, y + h - 25);

  if (theme.key === 'dance') {
    fill(ORANGE);
    textSize(8);
    text('미끄러움 주의', x + w / 2, y + h - 11);
  }
  pop();
}

/* -----------------------------
   엔딩
   ----------------------------- */
function drawEndScreen() {
  background(10, 15, 27);
  const finished = state === 'clear';
  const hasWinner = winnerId !== null;
  const accent = hasWinner
    ? (winnerId === 0 ? P1_COLOR : P2_COLOR)
    : (finished ? MINT : ORANGE);
  const winnerName = hasWinner ? shortPlayerName(winnerId, 8) : null;
  const p1Progress = getPlayerProgress(players[0]);
  const p2Progress = getPlayerProgress(players[1]);
  const t = millis() / 1000;

  noStroke();
  for (let i = 0; i < 8; i++) {
    fill(red(color(accent)), green(color(accent)), blue(color(accent)), finished ? 4 : 3);
    ellipse(finished ? 230 : 980, 130, 260 + i * 90, 260 + i * 90);
    fill(73, 142, 255, 3);
    ellipse(finished ? 1020 : 200, 570, 300 + i * 88, 300 + i * 88);
  }

  if (finished) drawConfetti();

  textAlign(CENTER, CENTER);
  fill(255, 255, 255, 15);
  rect(523, 38, 154, 26, 13);
  fill(accent);
  textStyle(BOLD);
  textSize(10);
  text('RACE RESULT', 600, 51);

  fill(finished && hasWinner ? accent : PAPER);
  textSize(64);
  text(finished && hasWinner ? winnerName + ' 승리!' : '시간 초과!', 600, 124);

  fill(accent);
  textStyle(BOLD);
  textSize(12);
  text(finished ? 'F I N I S H' : 'T I M E   O V E R', 600, 170);

  textStyle(NORMAL);
  fill(190, 204, 222);
  textSize(16);
  let subtitle = '';
  if (finished && hasWinner) {
    subtitle = winnerName + ' 플레이어가 6바퀴를 먼저 완주했습니다!';
  } else if (hasWinner) {
    subtitle = '완주 전 시간 종료! 더 멀리 달린 ' + winnerName + '의 승리입니다.';
  } else {
    subtitle = '시간 종료! 두 플레이어가 같은 지점에 도착했습니다.';
  }
  text(subtitle, 600, 202);

  const cardX = 262;
  const cardY = 236;
  const cardW = 676;
  const cardH = 238;

  noStroke();
  fill(17, 26, 43, 232);
  rect(cardX, cardY, cardW, cardH, 22);
  noFill();
  stroke(red(color(accent)), green(color(accent)), blue(color(accent)), 90);
  strokeWeight(1.5);
  rect(cardX, cardY, cardW, cardH, 22);

  const statItems = finished
    ? [
        { label: '도착 시간', value: formatTime(endTimeUsed), color: accent },
        { label: shortPlayerName(0, 6) + ' 수집 아이템', value: players[0].itemsCollected + '개', color: P1_COLOR },
        { label: shortPlayerName(1, 6) + ' 수집 아이템', value: players[1].itemsCollected + '개', color: P2_COLOR }
      ]
    : [
        { label: shortPlayerName(0, 6) + ' 도달 지점', value: Math.round(p1Progress) + '%', color: P1_COLOR },
        { label: shortPlayerName(1, 6) + ' 도달 지점', value: Math.round(p2Progress) + '%', color: P2_COLOR },
        { label: '수집 아이템', value: players[0].itemsCollected + ' : ' + players[1].itemsCollected, color: accent }
      ];

  statItems.forEach((stat, index) => {
    const cx = cardX + cardW * (0.2 + index * 0.3);
    noStroke();
    fill(255, 255, 255, 10);
    rect(cx - 88, cardY + 42, 176, 80, 14);
    textAlign(CENTER, CENTER);
    fill(MUTED);
    textStyle(BOLD);
    textSize(10);
    text(stat.label, cx, cardY + 63);
    fill(stat.color);
    textSize(28);
    text(stat.value, cx, cardY + 94);
  });

  textAlign(CENTER, CENTER);
  noStroke();
  fill(183, 198, 218);
  textStyle(NORMAL);
  textSize(12);
  text(
    shortPlayerName(0, 3) + ' ' + players[0].lapsCompleted + '/' + RACE_LAPS + '바퀴 · ' + players[0].itemsCollected + '개 · 실수 ' + players[0].badItemsEaten + '   ·   ' +
    shortPlayerName(1, 3) + ' ' + players[1].lapsCompleted + '/' + RACE_LAPS + '바퀴 · ' + players[1].itemsCollected + '개 · 실수 ' + players[1].badItemsEaten + '   ·   ' +
    '밀림 ' + stats.penalties + '회',
    600,
    cardY + 164
  );

  textStyle(BOLD);
  fill(finished ? accent : ORANGE);
  textSize(12);
  text(
    finished
      ? '6바퀴 완주! 아이템을 먹으며 달린 결과입니다.'
      : '다음에는 아이템을 더 빨리 먹고 6바퀴를 완주해 보세요.',
    600,
    cardY + 194
  );

  const pulse = 0.5 + Math.sin(t * 3.3) * 0.5;
  push();
  noFill();
  stroke(red(color(accent)), green(color(accent)), blue(color(accent)), 80 + pulse * 100);
  strokeWeight(2);
  rect(422, 520, 356, 52, 26);
  noStroke();
  fill(16, 27, 43);
  rect(424, 522, 352, 48, 24);
  fill(PAPER);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(17);
  text('R 키로 다시 시작', 600, 547);
  pop();

  textAlign(CENTER, CENTER);
  fill(125, 142, 165);
  textStyle(NORMAL);
  textSize(10);
  text('준비 완료!  ·  Ready to Freeze', 600, 625);

  drawFlower(90, 620, 25, accent, 40);
  drawFlower(1110, 620, 25, accent, 40);
}

function drawConfetti() {
  for (const piece of confetti) {
    push();
    translate(piece.x, piece.y);
    rotate(piece.rot);
    noStroke();
    fill(piece.color);
    rect(-piece.w / 2, -piece.h / 2, piece.w, piece.h, 2);
    pop();
  }
}

/* -----------------------------
   유틸리티
   ----------------------------- */
function addBurst(x, y, burstColor, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = random(TWO_PI);
    const velocity = random(speed * 0.35, speed);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - random(5, 30),
      gravity: 140,
      life: random(0.42, 0.72),
      maxLife: 0.72,
      size: random(4, 9),
      color: burstColor
    });
  }
}

function getPlayerProgress(player) {
  const span = FINISH_LINE - START_POSITION_X;
  const lapProgress = constrain((player.x - START_POSITION_X) / span, 0, 1);
  const overall = (player.lapsCompleted + lapProgress) / RACE_LAPS;
  return constrain(overall, 0, 1) * 100;
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
}

function roundedClip(x, y, w, h, r) {
  const ctx = drawingContext;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.clip();
}

function drawKeyChip(label, x, y, w, h, accent) {
  push();
  noStroke();
  fill(255, 255, 255, 12);
  rect(x, y, w, h, 6);
  noFill();
  stroke(red(color(accent)), green(color(accent)), blue(color(accent)), 115);
  strokeWeight(1);
  rect(x, y, w, h, 6);
  noStroke();
  fill(PAPER);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(8);
  text(label, x + w / 2, y + h / 2 + 0.5);
  pop();
}

function drawFlower(x, y, size, flowerColor, alpha) {
  push();
  translate(x, y);
  noStroke();
  fill(red(color(flowerColor)), green(color(flowerColor)), blue(color(flowerColor)), alpha);
  for (let i = 0; i < 5; i++) {
    rotate(TWO_PI / 5);
    ellipse(0, -size * 0.32, size * 0.28, size * 0.58);
  }
  fill(255, 222, 126, alpha + 18);
  ellipse(0, 0, size * 0.24, size * 0.24);
  pop();
}

function easeOutBack(value) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(value - 1, 3) + c1 * Math.pow(value - 1, 2);
}

/* -----------------------------
   아이템 아이콘 (도형만 사용)
   ----------------------------- */
function drawItemIcon(type, x, y, size, tint = null) {
  push();
  translate(x, y);
  const c = tint || ITEM_TYPES[type].color;
  const s = size;

  if (type === 'laptop') {
    noStroke();
    fill(c);
    rect(-s * 0.37, -s * 0.29, s * 0.74, s * 0.45, 3);
    fill(255, 255, 255, 220);
    rect(-s * 0.30, -s * 0.23, s * 0.60, s * 0.31, 2);
    fill(c);
    rect(-s * 0.46, s * 0.17, s * 0.92, s * 0.13, 3);
    fill(255, 255, 255, 90);
    rect(-s * 0.07, s * 0.22, s * 0.14, s * 0.03, 1);
  }

  if (type === 'card') {
    noStroke();
    fill(c);
    rect(-s * 0.40, -s * 0.27, s * 0.80, s * 0.54, 4);
    fill(255, 255, 255, 210);
    rect(-s * 0.32, -s * 0.17, s * 0.64, s * 0.09, 2);
    fill(255, 255, 255, 155);
    rect(-s * 0.32, s * 0.04, s * 0.22, s * 0.16, 2);
    fill(255, 255, 255, 105);
    rect(-s * 0.05, s * 0.04, s * 0.37, s * 0.06, 2);
    rect(-s * 0.05, s * 0.14, s * 0.27, s * 0.06, 2);
  }

  if (type === 'blanket') {
    noStroke();
    fill(c);
    rect(-s * 0.40, -s * 0.31, s * 0.80, s * 0.64, 5);
    fill(255, 255, 255, 135);
    rect(-s * 0.31, -s * 0.23, s * 0.62, s * 0.13, 3);
    rect(-s * 0.31, -s * 0.02, s * 0.62, s * 0.13, 3);
    rect(-s * 0.31, s * 0.19, s * 0.62, s * 0.13, 3);
    stroke(255, 255, 255, 125);
    strokeWeight(1.2);
    for (let i = -3; i <= 3; i++) {
      line(i * s * 0.10, s * 0.31, i * s * 0.10, s * 0.41);
    }
  }

  if (type === 'headset') {
    noFill();
    stroke(c);
    strokeWeight(Math.max(2, s * 0.10));
    arc(0, 0, s * 0.72, s * 0.72, PI + 0.15, TWO_PI - 0.15);
    noStroke();
    fill(c);
    rect(-s * 0.43, -s * 0.05, s * 0.19, s * 0.34, s * 0.08);
    rect(s * 0.24, -s * 0.05, s * 0.19, s * 0.34, s * 0.08);
    fill(255, 255, 255, 110);
    rect(-s * 0.38, 0, s * 0.08, s * 0.18, 3);
    rect(s * 0.30, 0, s * 0.08, s * 0.18, 3);
  }

  if (type === 'mic') {
    noStroke();
    fill(c);
    rect(-s * 0.12, -s * 0.43, s * 0.24, s * 0.46, s * 0.12);
    fill(255, 255, 255, 85);
    for (let i = 0; i < 3; i++) {
      rect(-s * 0.08, -s * 0.34 + i * s * 0.10, s * 0.16, 1.5, 1);
    }
    noFill();
    stroke(c);
    strokeWeight(Math.max(1.5, s * 0.07));
    arc(0, s * 0.05, s * 0.52, s * 0.52, 0.05, PI - 0.05);
    line(0, s * 0.30, 0, s * 0.43);
    line(-s * 0.16, s * 0.43, s * 0.16, s * 0.43);
  }

  if (type === 'sneakers') {
    noStroke();
    fill(c);
    rect(-s * 0.43, -s * 0.02, s * 0.37, s * 0.23, 4);
    rect(-s * 0.43, s * 0.16, s * 0.53, s * 0.10, 4);
    rect(s * 0.02, -s * 0.18, s * 0.38, s * 0.23, 4);
    rect(s * 0.02, 0, s * 0.52, s * 0.10, 4);
    fill(255, 255, 255, 150);
    rect(-s * 0.34, s * 0.04, s * 0.18, s * 0.04, 2);
    rect(s * 0.11, -s * 0.12, s * 0.18, s * 0.04, 2);
    stroke(255, 255, 255, 120);
    strokeWeight(1.2);
    line(-s * 0.39, s * 0.26, s * 0.08, s * 0.26);
    line(s * 0.06, s * 0.10, s * 0.50, s * 0.10);
  }

  if (type === 'umbrella') {
    noStroke();
    fill(c);
    arc(0, -s * 0.02, s * 0.82, s * 0.72, PI, TWO_PI);
    fill(255, 255, 255, 65);
    arc(-s * 0.10, -s * 0.02, s * 0.30, s * 0.40, PI, TWO_PI);
    fill(c);
    rect(-s * 0.03, s * 0.12, s * 0.06, s * 0.29, 2);
    noFill();
    stroke(c);
    strokeWeight(Math.max(1.5, s * 0.06));
    arc(s * 0.10, s * 0.32, s * 0.26, s * 0.26, 0, PI * 0.85);
  }

  pop();
}
