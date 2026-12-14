/* =========================================================================
   숨이 피었습니다 — 1인칭 폐가 잠행 프로토타입
   -------------------------------------------------------------------------
   사용 스택 : p5.js (렌더링/입력) + ml5.js (귀신의 노래 멜로디 생성)
   조작      : ↑/↓ 전진·후진, ←/→ 방향 전환, SPACE 숨 참기
   마이크·웹캠은 사용하지 않습니다. 모든 판정은 키보드 입력만으로 이루어집니다.

   [게임 규칙]
   1. 노래(singing) 동안 : 이동 가능, 호흡 게이지 회복, 귀신은 소리를 듣지 못함.
   2. 경고(warning)      : 노래가 끝나기 약 2.4초 전. 짧은 경고음과 배너가 나온다.
   3. 정적(silence)      : 귀신이 듣기 시작한다.
                            - 움직이면 발소리가 나고 귀신이 그 위치로 온다.
                            - SPACE를 누르고 있으면 숨소리가 나지 않지만 호흡이 준다.
                            - 숨을 참지 않으면 주기적인 숨소리가 귀신에게 들린다.
   4. 호흡이 0이 되면 강제로 숨을 내쉬며 매우 큰 소리를 낸다.
   5. 부적 조각을 얻은 뒤 출구에 도착하면 승리. 귀신에게 닿으면 실패.

   [주요 상태]
   - game.state : intro | playing | won | lost
   - game.phase : singing | silence (warning은 singing의 마지막 구간)
   - ghost.mode : wander(노래 중 배회) | investigate(마지막 소리로 이동)
                  | search(마지막 소리 주변 수색) | listen(대기)
   - 귀신은 시야 판정이 전혀 없다. 오직 emitNoise()로 전달되는 소리만 추적한다.
   ========================================================================= */

// ---------------------------------------------------------------------------
// 상수와 월드
// ---------------------------------------------------------------------------
const MAP_ROWS = [
  "#########################",
  "#.......#.......#.......#",
  "#.......#...A...#.......#",
  "#.......#.......#.......#",
  "#.......#.......#.......#",
  "#.......+.......+.......#",
  "#.......#.......#.......#",
  "###+#####...#####...#####",
  "#.......................#",
  "#.......................#",
  "#.......................#",
  "#####+#####...#####+#####",
  "#.......#.......#.......#",
  "#.......#.......#.......#",
  "#.......#.......#.......#",
  "#.......+.......+.......#",
  "#.......#.......#.......#",
  "###+#####...#####...#####",
  "#.......................#",
  "#.......................#",
  "#.......................#",
  "#####+#####...#####+#####",
  "#.......#.......#.......#",
  "#....P..#...E...#.......#",
  "#########################"
];

const FOV = 66 * Math.PI / 180;
const RAY_STEP = 2;
const PLAYER_SPEED = 2.38;
const PLAYER_BACK_SPEED = 1.5;
const PLAYER_TURN_SPEED = 2.35;
const PLAYER_RADIUS = 0.22;
const MAX_BREATH = 100;
const HOLD_DRAIN = 9.4;
const SING_RECOVERY = 42;
const SILENCE_RECOVERY = 11;
const GASP_RECOVERY = 32;
const WARNING_LEAD = 2.2;
const BREATH_DETECT_RADIUS = 3.15;
const BREATH_DETECT_TIME = 0.32;

// 폐가를 채우는 벽 장식. 좌표는 벽 타일(x,y)이며 '#' 타일 위에만 그려진다.
const WALL_DECOR = {
  "0,8": "window",
  "0,19": "window",
  "23,9": "window",
  "23,18": "window",
  "12,0": "window",
  "2,24": "window",
  "10,24": "crack",
  "8,14": "blood",
  "16,13": "portrait",
  "8,4": "blood",
  "20,17": "portrait"
};

// 바닥에 놓인 폐가의 살림살이. 충돌 판정은 없는 장식 오브젝트다.
const WORLD_PROPS = [
  { type: "lantern", x: 3.4, y: 19.2, worldHeight: 0.57, light: 0.95 },
  { type: "lantern", x: 14.4, y: 9.4, worldHeight: 0.57, light: 0.85 },
  { type: "lantern", x: 12.5, y: 22.35, worldHeight: 0.57, light: 0.7 },
  { type: "chair", x: 6.3, y: 19.45, worldHeight: 0.84 },
  { type: "chair", x: 18.1, y: 9.4, worldHeight: 0.84 },
  { type: "cabinet", x: 10.35, y: 14.55, worldHeight: 1.16 }
];

// 따뜻한 등불과 출구의 초록빛. 벽면 밝기에 실제로 기여한다.
const POINT_LIGHTS = [
  { x: 3.4, y: 19.2, color: [255, 156, 74], power: 1.15 },
  { x: 14.4, y: 9.4, color: [255, 169, 88], power: 1.0 },
  { x: 12.5, y: 22.35, color: [255, 148, 83], power: 0.8 },
  { x: 12.5, y: 23.5, color: [102, 166, 126], power: 1.1 }
];


const PHASE = { SINGING: "singing", SILENCE: "silence" };
const GHOST_MODE = {
  WANDER: "wander",
  INVESTIGATE: "investigate",
  SEARCH: "search",
  LISTEN: "listen"
};

let mapData = [];
let mapW = 0;
let mapH = 0;
let openCells = [];
let startPos = { x: 4.5, y: 23.5 };
let amuletPos = { x: 12.5, y: 2.5 };
let exitPos = { x: 12.5, y: 23.5 };

let player = {
  x: 4.5,
  y: 23.5,
  angle: -Math.PI / 2,
  breath: MAX_BREATH,
  bobPhase: 0,
  stepTimer: 0
};

let ghost = {
  x: 20.5,
  y: 3.5,
  angle: Math.PI,
  mode: GHOST_MODE.WANDER,
  target: null,
  lastHeard: null,
  path: [],
  pathTimer: 0,
  wanderTimer: 0,
  searchTimer: 0,
  stepTimer: 0,
  alertPulse: 0,
  moved: false
};

let game = null;
let keys = { up: false, down: false, left: false, right: false, space: false };
let audioEngine = null;
let composer = null;
let sprites = {};
let zBuffer = [];
let dust = [];
let ui = {};
let introGhostVisible = true;

// ---------------------------------------------------------------------------
// 작은 유틸리티
// ---------------------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const normAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const dist2D = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const hash2 = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
};

// ---------------------------------------------------------------------------
// 맵 파싱 / 충돌 / 길찾기
// ---------------------------------------------------------------------------
function parseMap() {
  mapData = MAP_ROWS.map((row) => row.split("").map((ch) => (ch === "#" ? 1 : 0)));
  mapH = mapData.length;
  mapW = mapData[0].length;
  openCells = [];

  for (let y = 0; y < mapH; y++) {
    for (let x = 0; x < mapW; x++) {
      const ch = MAP_ROWS[y][x];
      if (ch !== "#") openCells.push({ x, y });
      if (ch === "P") startPos = { x: x + 0.5, y: y + 0.5 };
      if (ch === "A") amuletPos = { x: x + 0.5, y: y + 0.5 };
      if (ch === "E") exitPos = { x: x + 0.5, y: y + 0.5 };
    }
  }
}

function isSolidCell(cx, cy) {
  if (cx < 0 || cy < 0 || cx >= mapW || cy >= mapH) return true;
  return mapData[cy][cx] === 1;
}

function canStand(x, y) {
  const r = PLAYER_RADIUS;
  const probes = [
    [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r],
    [x - r, y], [x + r, y], [x, y - r], [x, y + r]
  ];
  for (const p of probes) {
    if (isSolidCell(Math.floor(p[0]), Math.floor(p[1]))) return false;
  }
  return true;
}

function tryMovePlayer(dx, dy) {
  if (canStand(player.x + dx, player.y)) player.x += dx;
  if (canStand(player.x, player.y + dy)) player.y += dy;
}

function bfsPath(sx, sy, tx, ty) {
  const startX = clamp(Math.floor(sx), 0, mapW - 1);
  const startY = clamp(Math.floor(sy), 0, mapH - 1);
  let goalX = clamp(Math.floor(tx), 0, mapW - 1);
  let goalY = clamp(Math.floor(ty), 0, mapH - 1);
  if (isSolidCell(goalX, goalY)) return [];

  const total = mapW * mapH;
  const prev = new Int32Array(total).fill(-1);
  const seen = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const startIdx = startY * mapW + startX;
  const goalIdx = goalY * mapW + goalX;
  queue[tail++] = startIdx;
  seen[startIdx] = 1;

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) break;
    const cx = cur % mapW;
    const cy = Math.floor(cur / mapW);
    for (const d of dirs) {
      const nx = cx + d[0];
      const ny = cy + d[1];
      if (nx < 0 || ny < 0 || nx >= mapW || ny >= mapH) continue;
      if (mapData[ny][nx] === 1) continue;
      const ni = ny * mapW + nx;
      if (seen[ni]) continue;
      seen[ni] = 1;
      prev[ni] = cur;
      queue[tail++] = ni;
    }
  }

  if (!seen[goalIdx]) return [];
  const cells = [];
  let cur = goalIdx;
  while (cur !== startIdx && cur !== -1) {
    const x = cur % mapW;
    const y = Math.floor(cur / mapW);
    cells.push({ x: x + 0.5, y: y + 0.5 });
    cur = prev[cur];
  }
  cells.reverse();
  return cells;
}

function chooseOpenCell() {
  if (!openCells.length) return { x: 1.5, y: 1.5 };
  return openCells[Math.floor(Math.random() * openCells.length)];
}

function chooseSearchCell(origin) {
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.7 + Math.random() * 2.1;
    const x = clamp(origin.x + Math.cos(a) * r, 1, mapW - 2);
    const y = clamp(origin.y + Math.sin(a) * r, 1, mapH - 2);
    if (!isSolidCell(Math.floor(x), Math.floor(y))) return { x, y };
  }
  return { x: origin.x, y: origin.y };
}

function chooseOpenCellAway(minDistance) {
  for (let i = 0; i < 36; i++) {
    const cell = chooseOpenCell();
    const c = { x: cell.x + 0.5, y: cell.y + 0.5 };
    if (dist2D(c.x, c.y, player.x, player.y) >= minDistance) return c;
  }
  const fallback = chooseOpenCell();
  return { x: fallback.x + 0.5, y: fallback.y + 0.5 };
}

// ---------------------------------------------------------------------------
// 오디오 엔진 — WebAudio로 귀신의 노래·발소리·숨소리를 합성한다.
// 마이크 입력은 전혀 사용하지 않는다.
// ---------------------------------------------------------------------------
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ready = false;
    this.noiseBuffer = null;
    this.songBus = null;
    this.songPan = null;
    this.songNodes = [];
    this.ambientStarted = false;
    this.vocalBuffer = null;
    this.vocalBytes = null;
    this.vocalNodes = [];
    this.vocalBus = null;
    this.vocalPanner = null;
    this.vocalFilter = null;
    this.vocalGain = null;
    this.vocalDelay = null;
    this.vocalWet = null;
    this.vocalActive = false;
    this.songActive = false;

    // 동요 음성은 사용자 클릭 전에 미리 받아 둔다. (재생은 클릭 후)
    fetch("assets/rhyme.wav")
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((data) => {
        this.vocalBytes = data;
        if (this.ready) this.loadVocalBuffer();
      })
      .catch(() => { this.vocalBytes = null; });
  }

  init() {
    if (this.ready) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.68;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoiseBuffer(2.2);
    this.buildAmbient();
    this.ready = true;
    this.loadVocalBuffer();
  }

  loadVocalBuffer() {
    if (!this.vocalBytes || !this.ctx) return;
    const bytes = this.vocalBytes;
    this.ctx.decodeAudioData(bytes.slice(0))
      .then((buffer) => {
        this.vocalBuffer = buffer;
        if (this.songActive && !this.vocalActive) this.startVocalLoop();
      })
      .catch((err) => console.warn("[audio] 동요 음성을 불러오지 못했습니다.", err));
  }

  makeNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.018 * white) / 1.018;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  buildAmbient() {
    if (this.ambientStarted || !this.ctx) return;
    this.ambientStarted = true;
    const t = this.ctx.currentTime;
    const ambient = this.ctx.createGain();
    ambient.gain.value = 0.6;
    ambient.connect(this.master);

    // 낮은 웅웅거림
    [36.5, 55.0, 73.2].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = i === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;
      osc.detune.value = i === 1 ? 6 : i === 2 ? -9 : 0;
      filter.type = "lowpass";
      filter.frequency.value = 140;
      gain.gain.value = i === 0 ? 0.022 : 0.009;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ambient);
      osc.start(t);
    });

    // 폐가의 바람
    const wind = this.ctx.createBufferSource();
    const windFilter = this.ctx.createBiquadFilter();
    const windGain = this.ctx.createGain();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    windFilter.type = "bandpass";
    windFilter.frequency.value = 260;
    windFilter.Q.value = 0.7;
    windGain.gain.value = 0.017;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ambient);
    wind.start(t);
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  startSong(notes, duration) {
    if (!this.ready || !notes || !notes.length) return;
    this.stopSong(0.08);
    this.songActive = true;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.08;

    this.songPan = ctx.createStereoPanner();
    this.songPan.pan.value = 0;
    this.songBus = ctx.createGain();
    this.songBus.gain.setValueAtTime(0.0001, now);
    this.songBus.gain.exponentialRampToValueAtTime(0.52, now + 0.65);
    this.songBus.connect(this.songPan);
    this.songPan.connect(this.master);

    const noteGaps = [0.52, 0.68, 0.44, 0.81, 0.57, 0.38, 0.73, 0.48];
    let t = now;
    let i = 0;
    this.songNodes = [];

    while (t < now + duration - 0.35 && i < 90) {
      const midi = notes[i % notes.length] - (i % 13 === 12 ? 12 : 0);
      const gap = noteGaps[i % noteGaps.length];
      this.scheduleSongNote(midi, t, gap * 1.7);
      t += gap;
      if (i % 8 === 7) t += 0.28;
      i++;
    }

    this.startVocalLoop();
  }

  scheduleSongNote(midi, start, length) {
    const ctx = this.ctx;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    const groupGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1100, start);
    filter.frequency.linearRampToValueAtTime(1900, start + length * 0.5);
    filter.Q.value = 1.1;
    groupGain.gain.setValueAtTime(0.0001, start);
    groupGain.gain.exponentialRampToValueAtTime(0.064, start + 0.09);
    groupGain.gain.exponentialRampToValueAtTime(0.023, start + length * 0.52);
    groupGain.gain.exponentialRampToValueAtTime(0.0001, start + length);

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = "sine";
    oscB.type = "triangle";
    oscA.frequency.setValueAtTime(freq, start);
    oscA.frequency.linearRampToValueAtTime(freq * 0.993, start + length);
    oscB.frequency.setValueAtTime(freq * 2, start);
    oscB.detune.value = -7;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.18;

    oscA.connect(filter);
    oscB.connect(bGain);
    bGain.connect(filter);
    filter.connect(groupGain);
    groupGain.connect(this.songBus);

    oscA.start(start);
    oscB.start(start);
    oscA.stop(start + length + 0.05);
    oscB.stop(start + length + 0.05);
    this.songNodes.push(oscA, oscB);
  }

  stopSong(fade = 0.18) {
    this.songActive = false;
    this.stopVocal(fade);
    if (!this.ready || !this.songBus) return;
    const t = this.ctx.currentTime;
    try {
      this.songBus.gain.cancelScheduledValues(t);
      this.songBus.gain.setValueAtTime(Math.max(0.0001, this.songBus.gain.value), t);
      this.songBus.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    } catch (e) {
      // 이미 정지된 노드의 경우 무시
    }
    const nodes = this.songNodes;
    this.songNodes = [];
    for (const node of nodes) {
      try { node.stop(t + fade + 0.03); } catch (e) { /* 이미 종료됨 */ }
    }
    this.songBus = null;
    this.songPan = null;
  }

  startVocalLoop() {
    if (!this.ready || !this.vocalBuffer || this.vocalActive || !this.songActive) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.14;

    this.vocalFilter = ctx.createBiquadFilter();
    this.vocalFilter.type = "lowpass";
    this.vocalFilter.frequency.value = 1600;
    this.vocalFilter.Q.value = 0.7;

    this.vocalGain = ctx.createGain();
    this.vocalGain.gain.value = 0.04;

    this.vocalPanner = ctx.createStereoPanner();
    this.vocalPanner.pan.value = 0;

    this.vocalDelay = ctx.createDelay(1.0);
    this.vocalDelay.delayTime.value = 0.23;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.24;
    this.vocalWet = ctx.createGain();
    this.vocalWet.gain.value = 0.2;

    const source = ctx.createBufferSource();
    source.buffer = this.vocalBuffer;
    source.loop = true;
    // 느리게 늘어진 목소리. 원래 동요보다 반음 이상 낮게 들린다.
    source.playbackRate.value = 0.86;

    source.connect(this.vocalFilter);
    this.vocalFilter.connect(this.vocalGain);
    this.vocalGain.connect(this.vocalPanner);
    this.vocalPanner.connect(this.master);
    this.vocalPanner.connect(this.vocalDelay);
    this.vocalDelay.connect(feedback);
    feedback.connect(this.vocalDelay);
    this.vocalDelay.connect(this.vocalWet);
    this.vocalWet.connect(this.master);

    source.start(t);
    this.vocalNodes = [source];
    this.vocalActive = true;
  }

  stopVocal(fade = 0.14) {
    if (!this.ready || !this.vocalActive) {
      this.vocalActive = false;
      return;
    }
    const t = this.ctx.currentTime;
    if (this.vocalGain) {
      try {
        this.vocalGain.gain.cancelScheduledValues(t);
        this.vocalGain.gain.setValueAtTime(Math.max(0.0001, this.vocalGain.gain.value), t);
        this.vocalGain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
      } catch (e) { /* 무시 */ }
    }
    for (const node of this.vocalNodes) {
      try { node.stop(t + fade + 0.03); } catch (e) { /* 무시 */ }
    }
    this.vocalNodes = [];
    this.vocalActive = false;
  }

  setVocalSpatial(distance, pan) {
    if (!this.ready || !this.vocalActive) return;
    const t = this.ctx.currentTime;
    const proximity = clamp(1 - distance / 16, 0, 1);
    const close = Math.pow(proximity, 1.65);
    if (this.vocalGain) {
      this.vocalGain.gain.setTargetAtTime(0.008 + close * 0.34, t, 0.11);
    }
    if (this.vocalFilter) {
      this.vocalFilter.frequency.setTargetAtTime(650 + close * 4700, t, 0.15);
    }
    if (this.vocalPanner) {
      this.vocalPanner.pan.setTargetAtTime(clamp(pan, -0.94, 0.94) * (0.35 + close * 0.65), t, 0.12);
    }
    if (this.vocalWet) {
      this.vocalWet.gain.setTargetAtTime(0.16 + (1 - close) * 0.52, t, 0.2);
    }
  }

  setSongPan(pan) {
    if (!this.ready || !this.songPan) return;
    this.songPan.pan.setTargetAtTime(clamp(pan, -0.9, 0.9), this.ctx.currentTime, 0.14);
  }

  playWarning() {
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.01;
    [880, 659.3, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.19);
      gain.gain.exponentialRampToValueAtTime(0.11, t + i * 0.19 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.19 + 0.7);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t + i * 0.19);
      osc.stop(t + i * 0.19 + 0.75);
    });
  }

  playGhostStep(distance, pan, phase) {
    if (!this.ready) return;
    const audible = Math.pow(clamp(1 - distance / 12, 0, 1), 1.55);
    const volume = audible * (phase === PHASE.SINGING ? 0.18 : 0.72);
    if (volume < 0.012) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 120 + (1 - audible) * 190;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.22), t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.master);

    noise.start(t);
    noise.stop(t + 0.24);

    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(72, t);
    thump.frequency.exponentialRampToValueAtTime(43, t + 0.12);
    thumpGain.gain.setValueAtTime(0.0001, t);
    thumpGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.13), t + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    thump.connect(thumpGain);
    thumpGain.connect(panner);
    thump.start(t);
    thump.stop(t + 0.2);
  }

  playPlayerStep(phase) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    noise.buffer = this.noiseBuffer;
    filter.type = "lowpass";
    filter.frequency.value = phase === PHASE.SILENCE ? 320 : 420;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.028, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(t);
    noise.stop(t + 0.14);
  }

  playBreath(volume = 0.04) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    noise.buffer = this.noiseBuffer;
    filter.type = "bandpass";
    filter.frequency.value = 650;
    filter.Q.value = 0.55;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(t);
    noise.stop(t + 0.75);
  }

  forceExhale() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // 크게 터지는 숨
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(380, t);
    filter.frequency.linearRampToValueAtTime(1050, t + 0.45);
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.9, t + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(t);
    noise.stop(t + 1.35);

    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = "sine";
    boom.frequency.setValueAtTime(56, t);
    boom.frequency.exponentialRampToValueAtTime(31, t + 0.8);
    boomGain.gain.setValueAtTime(0.27, t);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    boom.connect(boomGain);
    boomGain.connect(this.master);
    boom.start(t);
    boom.stop(t + 1.05);
  }

  heartbeat(intensity = 0.5) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(i === 0 ? 55 : 48, t + i * 0.16);
      gain.gain.setValueAtTime(0.0001, t + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.045 + intensity * 0.055, t + i * 0.16 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.19);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t + i * 0.16);
      osc.stop(t + i * 0.16 + 0.23);
    }
  }

  whisper(pan = 0, intensity = 0.5) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);

    const noise = ctx.createBufferSource();
    const band = ctx.createBiquadFilter();
    const band2 = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    band.type = "bandpass";
    band.frequency.setValueAtTime(820, t);
    band.frequency.linearRampToValueAtTime(1540, t + 0.8);
    band.Q.value = 4.5;
    band2.type = "bandpass";
    band2.frequency.value = 2180;
    band2.Q.value = 2.2;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.012 + intensity * 0.038, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);

    noise.connect(band);
    band.connect(band2);
    band2.connect(gain);
    gain.connect(panner);
    panner.connect(this.master);
    noise.start(t);
    noise.stop(t + 1.3);
  }

  pickup() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    [587.3, 880, 1174.7].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.065, t + i * 0.1 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.1 + 0.9);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t + i * 0.1);
      osc.stop(t + i * 0.1 + 1.0);
    });
  }

  win() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    [261.6, 329.6, 392, 523.3].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 3 ? "sine" : "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.07, t + i * 0.15 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t + i * 0.15);
      osc.stop(t + 3.4);
    });
  }

  lose() {
    if (!this.ready) return;
    this.stopSong(0.02);
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    noise.buffer = this.noiseBuffer;
    filter.type = "highpass";
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.8);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.34, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(t);
    noise.stop(t + 1.25);

    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = "sine";
    boom.frequency.setValueAtTime(48, t);
    boom.frequency.exponentialRampToValueAtTime(24, t + 1.5);
    boomGain.gain.setValueAtTime(0.38, t);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    boom.connect(boomGain);
    boomGain.connect(this.master);
    boom.start(t);
    boom.stop(t + 1.85);
  }
}

// ---------------------------------------------------------------------------
// ml5를 이용한 귀신 멜로디 생성
// 작은 회귀 신경망이 기존 선율의 음 진행을 학습한 뒤, 새로운 음을 예측한다.
// 학습이 끝나기 전/실패 시에는 손으로 만든 5음계 선율을 사용한다.
// ---------------------------------------------------------------------------
class GhostComposer {
  constructor() {
    this.model = null;
    this.ready = false;
    this.sequence = [];
    this.fallback = [0, 2, 3, 2, 4, 3, 2, 0, 1, 0, 3, 4, 5, 4, 3, 2, 0, 2, 3, 4, 3, 2, 1, 0, 2, 3, 2, 0];
    this.sequenceIndex = 0;
  }

  async init() {
    if (typeof ml5 === "undefined" || !ml5.neuralNetwork) {
      console.info("[composer] ml5를 찾지 못해 기본 선율을 사용합니다.");
      return;
    }

    try {
      // ml5의 기본 WebGPU 백엔드는 초기화를 기다리지 않으면 predict 시점에
      // "backend not initialized" 오류가 난다. 작은 모델이므로 CPU로 고정하고
      // TensorFlow 백엔드가 준비될 때까지 기다린다.
      if (ml5.setBackend) ml5.setBackend("cpu");
      if (ml5.tf && ml5.tf.ready) await ml5.tf.ready();

      const motifs = [
        [0, 2, 3, 2, 0, 4, 3, 2],
        [2, 4, 5, 4, 2, 0, 2, 3],
        [5, 4, 3, 2, 0, 2, 3, 0],
        [0, 2, 5, 4, 3, 2, 1, 0],
        [3, 4, 5, 7, 5, 4, 2, 0],
        [2, 3, 4, 2, 0, 1, 2, 3]
      ];

      const nn = ml5.neuralNetwork({ task: "regression", debug: false });
      for (const motif of motifs) {
        for (let i = 0; i < motif.length - 2; i++) {
          nn.addData(
            { a: motif[i] / 9, b: motif[i + 1] / 9 },
            { next: motif[i + 2] / 9 }
          );
        }
      }

      nn.train({ epochs: 90, batchSize: 8 }, () => {
        this.model = nn;
        this.ready = true;
        this.composeSequence();
        console.info("[composer] ml5 신경망이 귀신의 새 선율을 만들었습니다.");
      });
    } catch (e) {
      console.warn("[composer] ml5 선율 생성 실패, 기본 선율을 사용합니다.", e);
    }
  }

  composeSequence() {
    if (!this.ready || !this.model) return;
    const seq = [0, 2];
    let guard = 0;
    const step = () => {
      guard++;
      if (guard > 42 || seq.length >= 32) {
        this.sequence = seq;
        return;
      }
      const a = clamp(seq[seq.length - 2] / 9, 0, 1);
      const b = clamp(seq[seq.length - 1] / 9, 0, 1);
      this.model.predict({ a, b }, (result) => {
        if (!result || result instanceof Error) {
          this.ready = false;
          this.sequence = [];
          console.warn("[composer] 예측에 실패해 기본 선율로 전환합니다.", result);
          return;
        }
        let value = 0;
        if (Array.isArray(result)) {
          value = result[0] && result[0].value !== undefined ? result[0].value : Number(result[0]);
        } else if (result.value !== undefined) {
          value = result.value;
        }
        const degree = clamp(Math.round(Number(value) * 9), 0, 9);
        seq.push(degree);
        step();
      });
    };
    step();
  }

  nextSongNotes() {
    // E 단음계(자연 단음계)에서 귀신의 노래에 어울리는 음만 사용한다.
    const scale = [52, 55, 57, 59, 62, 64, 67, 71, 74, 76];
    let source = this.fallback;
    if (this.ready && this.sequence.length > 12) {
      source = this.sequence;
    }
    const notes = [];
    for (let i = 0; i < 21; i++) {
      const degree = source[(i + this.sequenceIndex) % source.length];
      const idx = clamp(Math.round(degree), 0, scale.length - 1);
      notes.push(scale[idx] + (i % 11 === 10 ? 12 : 0));
    }
    this.sequenceIndex = (this.sequenceIndex + 7) % Math.max(1, source.length);
    return notes;
  }
}

// ---------------------------------------------------------------------------
// p5 기본 설정
// ---------------------------------------------------------------------------
function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent("game");
  pixelDensity(1);
  frameRate(60);

  parseMap();
  cacheUI();
  buildSprites();
  initDust();
  bindUI();

  audioEngine = new AudioEngine();
  composer = new GhostComposer();
  composer.init();

  resetGame();
  game.state = "intro";
  ui.hud.classList.add("is-hidden");
  syncUI();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  initDust();
}

function initDust() {
  dust = [];
  const count = clamp(Math.floor((width * height) / 26000), 28, 85);
  for (let i = 0; i < count; i++) {
    dust.push({
      x: Math.random() * width,
      y: Math.random() * height,
      z: Math.random(),
      size: 0.5 + Math.random() * 1.7,
      speed: 4 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2
    });
  }
}

function cacheUI() {
  const ids = [
    "hud", "startScreen", "endScreen", "startBtn", "restartBtn", "breathVignette",
    "dangerVignette", "phaseBadge", "phaseLabel", "phaseDetail", "phaseTimer",
    "warningBanner", "objectiveText", "amuletState", "dangerIndicator", "dangerDir",
    "dangerDist", "dangerArrow", "dangerArrow2", "breathPanel", "breathFill", "breathValue",
    "breathStatus", "holdHint", "toast", "endKicker", "endTitle", "endReason",
    "endTime", "endGasps", "endAmulet", "amuletTracker", "compassArrow", "compassText", "compassLabel"
  ];
  ui = {};
  for (const id of ids) ui[id] = document.getElementById(id);
}

function bindUI() {
  ui.startBtn.addEventListener("click", () => {
    audioEngine.init();
    audioEngine.resume();
    startGame();
  });

  ui.restartBtn.addEventListener("click", () => {
    audioEngine.init();
    audioEngine.resume();
    startGame();
  });

  window.addEventListener("keydown", handleKeyDown, { passive: false });
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", clearKeys);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearKeys();
  });
}

function handleKeyDown(e) {
  const code = e.code;
  if (code === "Space" || code.startsWith("Arrow")) e.preventDefault();
  if (code === "ArrowUp") keys.up = true;
  if (code === "ArrowDown") keys.down = true;
  if (code === "ArrowLeft") keys.left = true;
  if (code === "ArrowRight") keys.right = true;
  if (code === "Space") keys.space = true;
}

function handleKeyUp(e) {
  const code = e.code;
  if (code === "Space" || code.startsWith("Arrow")) e.preventDefault();
  if (code === "ArrowUp") keys.up = false;
  if (code === "ArrowDown") keys.down = false;
  if (code === "ArrowLeft") keys.left = false;
  if (code === "ArrowRight") keys.right = false;
  if (code === "Space") keys.space = false;
}

function clearKeys() {
  keys.up = keys.down = keys.left = keys.right = keys.space = false;
}

// ---------------------------------------------------------------------------
// 게임 상태 초기화 / 시작 / 종료
// ---------------------------------------------------------------------------
function resetGame() {
  player.x = startPos.x;
  player.y = startPos.y;
  player.angle = -Math.PI / 2;
  player.breath = MAX_BREATH;
  player.bobPhase = 0;
  player.stepTimer = 0;

  ghost.x = 20.5;
  ghost.y = 3.5;
  ghost.angle = Math.PI;
  ghost.mode = GHOST_MODE.WANDER;
  ghost.target = chooseOpenCell();
  ghost.lastHeard = null;
  ghost.path = [];
  ghost.pathTimer = 0;
  ghost.wanderTimer = 2.2;
  ghost.searchTimer = 0;
  ghost.stepTimer = 0.8;
  ghost.alertPulse = 0;
  ghost.moved = false;

  game = {
    state: "playing",
    phase: PHASE.SINGING,
    phaseTime: 0,
    phaseDuration: 18,
    warningShown: false,
    warningCount: 0,
    silenceCount: 0,
    elapsed: 0,
    breathNoiseTimer: 0.8,
    hasAmulet: false,
    amuletPicked: false,
    forcedGasps: 0,
    holdLocked: false,
    toastText: "",
    toastTimer: 0,
    exitHintCooldown: 0,
    heartTimer: 0,
    flash: 0,
    cause: "",
    caught: false,
    jumpscare: 0,
    endReveal: 0,
    endRevealed: false,
    whisperTimer: 1.4,
    exposureTimer: 0,
    lastNoiseSource: ""
  };

  syncUI();
}

function startGame() {
  if (audioEngine) {
    audioEngine.init();
    audioEngine.resume();
    audioEngine.stopSong(0.05);
  }
  resetGame();
  game.state = "playing";
  const duration = 24;
  game.phaseDuration = duration;
  enterSinging(true);

  ui.startScreen.classList.add("is-hidden");
  ui.endScreen.classList.add("is-hidden");
  ui.endScreen.classList.remove("is-fail");
  ui.hud.classList.remove("is-hidden");
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

  showToast("부적의 기척을 따라가라. 노래가 멈추면 잠깐 숨을 참어라.", 4400);
  syncUI();
}

function enterSinging(isFirst = false) {
  const wasSilence = game.phase === PHASE.SILENCE;
  game.phase = PHASE.SINGING;
  game.phaseTime = 0;
  game.phaseDuration = 22 + Math.random() * 4.5;
  game.warningShown = false;
  introGhostVisible = true;

  ghost.mode = GHOST_MODE.WANDER;
  ghost.target = chooseOpenCell();
  ghost.path = [];
  ghost.pathTimer = 0;
  ghost.wanderTimer = 2 + Math.random() * 3;

  if (audioEngine && audioEngine.ready && composer) {
    audioEngine.startSong(composer.nextSongNotes(), game.phaseDuration);
  }

  if (wasSilence && !isFirst) {
    showToast("노래가 다시 시작됐다. 지금 움직여라.", 1900);
  }
}

function enterSilence() {
  game.phase = PHASE.SILENCE;
  game.phaseTime = 0;
  game.phaseDuration = 4.4 + Math.random() * 1.4;
  game.warningShown = false;
  game.silenceCount++;
  game.breathNoiseTimer = 0.4;

  if (audioEngine) audioEngine.stopSong(0.14);

  if (ghost.lastHeard) {
    ghost.mode = GHOST_MODE.INVESTIGATE;
    ghost.target = { x: ghost.lastHeard.x, y: ghost.lastHeard.y };
    ghost.pathTimer = 0;
  } else {
    ghost.mode = GHOST_MODE.LISTEN;
  }

  if (game.silenceCount <= 2) {
    showToast("노래가 멈췄다. SPACE를 누르고 숨을 참아라.", 2700);
  }
}

function triggerWarning() {
  game.warningShown = true;
  game.warningCount++;
  if (audioEngine) audioEngine.playWarning();
}

function forceExhale() {
  player.breath = 0;
  game.holdLocked = true;
  game.forcedGasps++;
  game.flash = 1;
  if (audioEngine) audioEngine.forceExhale();
  emitNoise(player.x, player.y, 1.8, "gasp");
  showToast("숨이 터져 나왔다. 귀신이 이 소리를 들었다.", 3000);
}

function endGame(won, cause) {
  if (game.state !== "playing") return;
  game.state = won ? "won" : "lost";
  game.cause = cause || "";
  game.caught = !won;
  clearKeys();
  if (audioEngine) {
    audioEngine.stopSong(0.1);
    if (won) audioEngine.win();
    else audioEngine.lose();
  }

  ui.hud.classList.add("is-hidden");
  if (won) {
    showEndScreen(true);
  } else {
    // 실패 순간에는 엔딩 화면 대신 귀신의 얼굴이 화면을 덮는 점프스케어를 먼저 보여준다.
    game.jumpscare = 1.15;
    game.endReveal = 1.05;
    ui.endScreen.classList.add("is-hidden");
    ui.endScreen.classList.add("is-fail");
    syncUI();
  }
}

function showEndScreen(won) {
  if (!game || game.endRevealed) return;
  game.endRevealed = true;
  const cause = game.cause;
  ui.endScreen.classList.remove("is-hidden");
  ui.endScreen.classList.toggle("is-fail", !won);
  ui.endKicker.textContent = won ? "탈출 성공" : "탈출 실패";
  ui.endTitle.textContent = won ? "숨을 지켜냈다" : "숨이 들켰다";
  ui.endReason.textContent = won
    ? "부적 조각이 마지막 문틈에서 붉게 빛났다. 뒤에서 노래가 다시 시작되었지만, 이번에는 돌아보지 않았다."
    : cause;
  ui.endTime.textContent = formatTime(game.elapsed);
  ui.endGasps.textContent = `${game.forcedGasps}회`;
  ui.endAmulet.textContent = game.hasAmulet ? "1 / 1" : "0 / 1";
  syncUI();
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

// ---------------------------------------------------------------------------
// 메인 루프
// ---------------------------------------------------------------------------
function draw() {
  const dt = Math.min(deltaTime / 1000, 0.04);
  const t = performance.now() / 1000;

  if (game && game.state === "playing") {
    updateGame(dt);
  } else {
    updateAmbient(dt);
  }

  renderFrame(t);
  syncUI();
}

function updateAmbient(dt) {
  if (!game) return;
  if (game.toastTimer > 0) {
    game.toastTimer -= dt;
    if (game.toastTimer <= 0) ui.toast.classList.remove("is-visible");
  }
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 2.2);

  if (game.state === "lost") {
    if (game.jumpscare > 0) game.jumpscare = Math.max(0, game.jumpscare - dt);
    if (game.endReveal > 0) {
      game.endReveal -= dt;
      if (game.endReveal <= 0) showEndScreen(false);
    }
  }
}

function updateGame(dt) {
  game.elapsed += dt;
  game.phaseTime += dt;
  if (game.toastTimer > 0) {
    game.toastTimer -= dt;
    if (game.toastTimer <= 0) ui.toast.classList.remove("is-visible");
  }
  if (game.exitHintCooldown > 0) game.exitHintCooldown -= dt;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 2.6);

  // ---- 노래 / 정적 페이즈 전환 -------------------------------------------
  if (game.phase === PHASE.SINGING) {
    const remaining = game.phaseDuration - game.phaseTime;
    if (!game.warningShown && remaining <= WARNING_LEAD) triggerWarning();
    if (game.phaseTime >= game.phaseDuration) enterSilence();
  } else if (game.phase === PHASE.SILENCE) {
    if (game.phaseTime >= game.phaseDuration) enterSinging();
  }

  // ---- 플레이어 이동 -----------------------------------------------------
  updatePlayer(dt);

  // ---- 호흡 ---------------------------------------------------------------
  updateBreath(dt);

  // ---- 귀신 ---------------------------------------------------------------
  updateGhost(dt);

  // ---- 상호작용 -----------------------------------------------------------
  checkInteractions();

  // ---- 사운드 공간화 / 심박 ----------------------------------------------
  updateDangerAudio(dt);
}

// ---------------------------------------------------------------------------
// 플레이어
// ---------------------------------------------------------------------------
function updatePlayer(dt) {
  let moving = false;
  let forward = 0;
  if (keys.up) forward += 1;
  if (keys.down) forward -= 1;

  if (keys.left) player.angle -= PLAYER_TURN_SPEED * dt;
  if (keys.right) player.angle += PLAYER_TURN_SPEED * dt;
  player.angle = normAngle(player.angle);

  if (forward !== 0) {
    const speed = forward > 0 ? PLAYER_SPEED : PLAYER_BACK_SPEED;
    const amount = speed * dt * forward;
    tryMovePlayer(Math.cos(player.angle) * amount, Math.sin(player.angle) * amount);
    moving = true;
    player.bobPhase += dt * (forward > 0 ? 8.2 : 5.4);
  }

  // 이동 중에는 발소리가 난다. 정적 페이즈에서는 이 소리가 귀신에게 들린다.
  player.stepTimer -= dt;
  if (moving && player.stepTimer <= 0) {
    player.stepTimer = 0.41;
    if (audioEngine) audioEngine.playPlayerStep(game.phase);
    if (game.phase === PHASE.SILENCE) {
      emitNoise(player.x, player.y, 0.62, "footstep");
    }
  }
  if (!moving) player.stepTimer = Math.min(player.stepTimer, 0.18);
}

function updateBreath(dt) {
  const holding = keys.space && !game.holdLocked && game.state === "playing";

  if (holding) {
    player.breath = Math.max(0, player.breath - HOLD_DRAIN * dt);
    if (player.breath <= 0) forceExhale();
  } else {
    let recovery = game.phase === PHASE.SINGING ? SING_RECOVERY : SILENCE_RECOVERY;
    if (game.holdLocked) recovery = GASP_RECOVERY;
    player.breath = Math.min(MAX_BREATH, player.breath + recovery * dt);
    if (game.holdLocked && !keys.space) game.holdLocked = false;
  }

  // 숨을 참지 않을 때의 호흡 소리. 정적 중에는 귀신이 들을 수 있다.
  if (!holding) {
    game.breathNoiseTimer -= dt;
    if (game.breathNoiseTimer <= 0) {
      game.breathNoiseTimer = 1.8 - (player.breath / MAX_BREATH) * 0.28;
      if (game.phase === PHASE.SILENCE) {
        emitNoise(player.x, player.y, 0.3, "breath");
        if (audioEngine) audioEngine.playBreath(0.02);
      }
    }
  } else {
    game.breathNoiseTimer = 0.62;
  }
}

// ---------------------------------------------------------------------------
// 소리 → 귀신의 청각
// 귀신은 시야가 없고, hear 범위 안의 소음만 마지막 위치로 기억한다.
// ---------------------------------------------------------------------------
function emitNoise(x, y, strength, source) {
  if (!game || game.state !== "playing") return;
  if (game.phase !== PHASE.SILENCE) return; // 노래가 소리를 덮는다.

  const d = dist2D(ghost.x, ghost.y, x, y);
  let range = 5.8 + strength * 2.8;
  if (source === "gasp") range = 80;
  if (source === "breath") range = 4.5;
  if (d > range) return;

  ghost.lastHeard = { x, y };
  ghost.target = { x, y };
  ghost.mode = GHOST_MODE.INVESTIGATE;
  ghost.searchTimer = 0;
  ghost.pathTimer = 0;
  ghost.alertPulse = 1;
  game.lastNoiseSource = source;
}

// ---------------------------------------------------------------------------
// 귀신 AI
// ---------------------------------------------------------------------------
function updateGhost(dt) {
  ghost.moved = false;
  ghost.alertPulse = Math.max(0, ghost.alertPulse - dt * 1.8);

  if (game.phase === PHASE.SINGING) {
    if (ghost.mode !== GHOST_MODE.WANDER) {
      ghost.mode = GHOST_MODE.WANDER;
      ghost.target = chooseOpenCell();
      ghost.path = [];
      ghost.pathTimer = 0;
      ghost.wanderTimer = 1.5 + Math.random() * 2.5;
    }

    ghost.wanderTimer -= dt;
    if (!ghost.target || ghost.wanderTimer <= 0) {
      ghost.target = chooseOpenCell();
      ghost.path = [];
      ghost.pathTimer = 0;
      ghost.wanderTimer = 3.5 + Math.random() * 4.0;
    }
    followPath(dt, 0.52);
  } else {
    if (ghost.mode === GHOST_MODE.INVESTIGATE) {
      if (!ghost.target && ghost.lastHeard) ghost.target = { ...ghost.lastHeard };
      followPath(dt, 0.88);
      if (!ghost.path.length && ghost.target) {
        if (dist2D(ghost.x, ghost.y, ghost.target.x, ghost.target.y) < 0.35) {
          ghost.mode = GHOST_MODE.SEARCH;
          ghost.searchTimer = 4.6;
          ghost.target = chooseSearchCell(ghost.lastHeard || { x: ghost.x, y: ghost.y });
          ghost.path = [];
          ghost.pathTimer = 0;
        }
      }
    } else if (ghost.mode === GHOST_MODE.SEARCH) {
      ghost.searchTimer -= dt;
      if (ghost.searchTimer <= 0) {
        ghost.mode = GHOST_MODE.LISTEN;
        ghost.path = [];
      } else {
        if (!ghost.target || !ghost.path.length) {
          ghost.target = chooseSearchCell(ghost.lastHeard || { x: ghost.x, y: ghost.y });
          ghost.path = [];
          ghost.pathTimer = 0;
        }
        followPath(dt, 0.45);
      }
    } else if (ghost.mode === GHOST_MODE.LISTEN) {
      // 마지막 소리를 놓친 뒤, 다음 노래가 시작될 때까지 숨을 죽이고 서 있다.
      ghost.path = [];
    }
  }

  // 발소리: 거리와 좌우 방향을 그대로 공간화한다.
  // 노래 중에는 노랫소리에 묻혀 작게, 정적에는 또렷하게 들린다.
  if (ghost.moved) {
    ghost.stepTimer -= dt;
    if (ghost.stepTimer <= 0) {
      ghost.stepTimer = 0.46 + Math.random() * 0.17;
      const d = dist2D(player.x, player.y, ghost.x, ghost.y);
      if (d < 12) {
        const pan = Math.sin(normAngle(Math.atan2(ghost.y - player.y, ghost.x - player.x) - player.angle));
        if (audioEngine) audioEngine.playGhostStep(d, pan, game.phase);
      }
    }
  }

  const contact = dist2D(player.x, player.y, ghost.x, ghost.y);
  const holding = keys.space && !game.holdLocked;

  // 몸이 닿으면 즉시 붙잡힌다.
  if (contact < 0.5) {
    endGame(false, "귀신의 손이 어깨에 닿았다. 그녀는 끝까지 앞을 보지 않았다.");
    return;
  }

  // 정적에 귀신과 마주쳤는데 숨을 참지 않으면, 숨소리를 듣고 곧바로 덮친다.
  if (game.phase === PHASE.SILENCE && !holding && contact < BREATH_DETECT_RADIUS) {
    game.exposureTimer += dt;
    if (game.exposureTimer >= BREATH_DETECT_TIME) {
      endGame(false, "귀신과 마주쳤는데 숨을 참지 않았다. 그녀가 숨소리를 따라 고개를 돌렸다.");
      return;
    }
  } else {
    game.exposureTimer = Math.max(0, game.exposureTimer - dt * 3);
  }
}

function followPath(dt, speed) {
  ghost.pathTimer -= dt;
  if (ghost.pathTimer <= 0 || !ghost.path.length) {
    ghost.pathTimer = 0.42;
    if (ghost.target) {
      ghost.path = bfsPath(ghost.x, ghost.y, ghost.target.x, ghost.target.y);
    }
  }

  if (!ghost.path.length) return;

  while (ghost.path.length && dist2D(ghost.x, ghost.y, ghost.path[0].x, ghost.path[0].y) < 0.12) {
    ghost.path.shift();
  }
  if (!ghost.path.length) return;

  const node = ghost.path[0];
  const a = Math.atan2(node.y - ghost.y, node.x - ghost.x);
  const step = speed * dt;
  const nx = ghost.x + Math.cos(a) * step;
  const ny = ghost.y + Math.sin(a) * step;
  if (!isSolidCell(Math.floor(nx), Math.floor(ny))) {
    ghost.x = nx;
    ghost.y = ny;
    ghost.angle = a;
    ghost.moved = true;
  } else {
    ghost.path = [];
  }
}

// ---------------------------------------------------------------------------
// 상호작용 / 위험 표시
// ---------------------------------------------------------------------------
function checkInteractions() {
  const dAmulet = dist2D(player.x, player.y, amuletPos.x, amuletPos.y);
  if (!game.hasAmulet && dAmulet < 0.72) {
    game.hasAmulet = true;
    game.amuletPicked = true;
    if (audioEngine) audioEngine.pickup();
    showToast("부적 조각을 얻었다. 이제 출구로 돌아가라.", 3600);
  }

  const dExit = dist2D(player.x, player.y, exitPos.x, exitPos.y);
  if (dExit < 0.83) {
    if (game.hasAmulet) {
      endGame(true);
    } else if (game.exitHintCooldown <= 0) {
      game.exitHintCooldown = 4.5;
      showToast("문이 열리지 않는다. 부적 조각이 필요하다.", 2600);
    }
  }
}

function getGhostPan() {
  return Math.sin(normAngle(Math.atan2(ghost.y - player.y, ghost.x - player.x) - player.angle));
}

function updateDangerAudio(dt) {
  const d = dist2D(player.x, player.y, ghost.x, ghost.y);
  const pan = getGhostPan();
  if (audioEngine) {
    audioEngine.setSongPan(pan * 0.58);
    audioEngine.setVocalSpatial(d, pan);
  }

  const danger = clamp(1 - d / 7, 0, 1);
  const lowBreath = clamp(1 - player.breath / 32, 0, 1);
  const trigger = danger > 0.48 || lowBreath > 0.58;
  game.heartTimer -= dt;
  if (trigger && game.heartTimer <= 0) {
    game.heartTimer = lerp(1.15, 0.48, Math.max(danger, lowBreath * 0.75));
    if (audioEngine) audioEngine.heartbeat(Math.max(danger, lowBreath));
  }

  // 가까이 있을 때만 들리는 처녀귀신의 속삭임
  if (d < 5.2) {
    game.whisperTimer -= dt;
    if (game.whisperTimer <= 0) {
      game.whisperTimer = 2.1 + Math.random() * 2.8;
      if (audioEngine) audioEngine.whisper(pan, clamp(1 - d / 5.2, 0.15, 1));
    }
  } else {
    game.whisperTimer = Math.max(game.whisperTimer, 0.8);
  }
}

// ---------------------------------------------------------------------------
// 렌더링
// ---------------------------------------------------------------------------
function renderFrame(time) {
  background(2, 2, 2);
  const lowBreath = game ? clamp(1 - player.breath / 28, 0, 1) : 0;
  const ghostDistance = game ? dist2D(player.x, player.y, ghost.x, ghost.y) : 99;
  const nearGhost = game && game.state === "playing" ? clamp(1 - ghostDistance / 4.5, 0, 1) : 0;
  const stress = Math.max(lowBreath, nearGhost * 0.22);
  const shakeAmount = stress * 11 + nearGhost * 3.4 + (game && game.phase === PHASE.SILENCE ? 0.7 : 0);
  const sx = (noise(time * 22.7) - 0.5) * shakeAmount * 2;
  const sy = (noise(time * 19.1 + 40) - 0.5) * shakeAmount * 1.5;
  const rot = (noise(time * 14.2 + 90) - 0.5) * stress * 0.009;

  push();
  translate(width / 2 + sx, height / 2 + sy);
  rotate(rot);
  scale(1 + stress * 0.014 + 0.012);
  translate(-width / 2, -height / 2);
  renderScene(time);
  pop();

  // 화면이 아주 어두워질 때의 막
  if (lowBreath > 0.02) {
    noStroke();
    fill(0, 0, 0, lowBreath * 72);
    rect(0, 0, width, height);
  }

  // 강제 호흡/피격 플래시
  if (game && game.flash > 0) {
    noStroke();
    fill(121, 24, 18, game.flash * 46);
    rect(0, 0, width, height);
  }

  if (game && game.state === "playing") drawEarWhisper(time);

  if (game && game.jumpscare > 0) drawJumpscare(time);
}

// 귀신이 가까울 때 화면 가장자리에서 손이 기어 들어와 귀를 향해 뻗는다.
function drawEarWhisper(time) {
  const distance = dist2D(player.x, player.y, ghost.x, ghost.y);
  const intensity = clamp(1 - distance / 5.4, 0, 1);
  if (intensity < 0.04) return;

  const pan = getGhostPan();
  const side = pan >= 0 ? 1 : -1;
  const tremble = Math.sin(time * 18.7) * (2 + intensity * 5);
  const breathe = Math.sin(time * 1.7) * 5;
  const alpha = 48 + intensity * 118;

  push();
  translate(side === 1 ? width : 0, height * 0.43 + breathe + tremble);
  scale(side === 1 ? -1 : 1, 1);
  translate(-(1 - intensity) * 150, 0);

  // 팔이 들어오는 쪽의 차가운 안개
  const ctx = drawingContext;
  ctx.save();
  const mist = ctx.createRadialGradient(50, 0, 10, 120, 0, 360);
  mist.addColorStop(0, `rgba(126, 158, 139, ${0.055 + intensity * 0.08})`);
  mist.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = mist;
  ctx.fillRect(-100, -240, 520, 480);
  ctx.restore();

  const handX = 72 + intensity * 185 + Math.sin(time * 1.35) * 7;
  const wristY = 10;

  // 소매
  noStroke();
  fill(15, 15, 14, 218);
  beginShape();
  vertex(-160, -84);
  vertex(handX - 58, -34);
  vertex(handX - 42, 36);
  vertex(-160, 112);
  endShape(CLOSE);
  fill(49, 51, 46, 68);
  beginShape();
  vertex(-130, -70);
  vertex(handX - 78, -30);
  vertex(handX - 60, 31);
  vertex(-130, 92);
  endShape(CLOSE);

  // 팔목과 손등
  fill(163, 164, 152, alpha);
  beginShape();
  vertex(handX - 73, -28 + wristY);
  vertex(handX - 8, -48 + wristY);
  vertex(handX + 54, -31 + wristY);
  vertex(handX + 81, 25 + wristY);
  vertex(handX + 39, 59 + wristY);
  vertex(handX - 31, 51 + wristY);
  vertex(handX - 77, 18 + wristY);
  endShape(CLOSE);

  // 손가락 — 귀 쪽으로 구부러진다
  for (let i = 0; i < 5; i++) {
    const spread = -34 + i * 20;
    const fingerLen = 58 + Math.sin(i * 1.7) * 13 + intensity * 22;
    const curl = Math.sin(time * 2.3 + i * 0.9) * (3 + intensity * 4);
    const fx = handX + 56 + curl;
    const fy = wristY - 31 + spread;
    fill(151 + (i % 2) * 10, 154 + (i % 3) * 5, 144, alpha * 0.92);
    ellipse(fx, fy, fingerLen, 16);
    fill(113, 119, 111, alpha * 0.55);
    ellipse(fx + fingerLen * 0.38, fy + 2, 17, 8);
    // 긴 손톱
    fill(20, 18, 18, alpha + 20);
    ellipse(fx + fingerLen * 0.57, fy + 3, 13, 4.5);
  }

  // 손등의 핏줄과 차가운 하이라이트
  noFill();
  stroke(90, 99, 93, 95);
  strokeWeight(1.2);
  bezier(handX - 46, -17, handX - 21, -21, handX + 2, -10, handX + 33, 7);
  bezier(handX - 39, 14, handX - 8, 15, handX + 17, 24, handX + 48, 37);
  stroke(210, 211, 192, 32);
  strokeWeight(1);
  line(handX - 4, -39, handX + 39, -20);
  line(handX + 6, 31, handX + 45, 46);
  noStroke();

  // 손끝의 핏방울
  if (intensity > 0.55) {
    fill(83, 13, 11, (intensity - 0.55) * 250);
    ellipse(handX + 112, wristY - 21, 3, 7);
    ellipse(handX + 118, wristY - 3, 2.5, 5);
  }

  pop();
}

function drawJumpscare(time) {
  const progress = 1 - clamp(game.jumpscare / 1.15, 0, 1);
  const scaleBase = Math.max(width / 700, height / 760);
  const zoom = 1.01 + progress * 0.45;
  const shake = (1 - progress) * 26;
  const ox = (noise(time * 53) - 0.5) * shake * 2;
  const oy = (noise(time * 47 + 20) - 0.5) * shake * 2;
  const rot = (noise(time * 31 + 70) - 0.5) * (1 - progress) * 0.02;

  push();
  imageMode(CENTER);
  translate(width / 2 + ox, height / 2 + oy);
  rotate(rot);
  scale(scaleBase * zoom);
  tint(255, 255);
  image(sprites.ghostFace, 0, 0);
  noTint();
  pop();

  // 점멸하는 흑백 노이즈와 붉은 잔상
  noStroke();
  if (frameCount % 3 === 0) {
    fill(235, 230, 216, 16 + Math.random() * 20);
    rect(0, 0, width, height);
  }
  fill(101, 8, 5, 28 + progress * 48);
  rect(0, 0, width, height);

  // 마지막에 검게 덮여 엔딩 화면으로 넘어간다.
  fill(0, 0, 0, clamp(progress * progress * 255, 0, 235));
  rect(0, 0, width, height);
}

function renderScene(time) {
  if (!game) return;
  const w = width;
  const h = height;
  const moving = (keys.up || keys.down) && game.state === "playing";
  const bob = Math.sin(player.bobPhase) * (moving ? 4.1 : 1.0);
  const lowBreath = clamp(1 - player.breath / 28, 0, 1);
  const tremor = Math.sin(time * 31) * lowBreath * 2.3;
  const horizon = h * 0.5 + bob + tremor;

  drawCeilingFloor(horizon, time);

  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeLen = Math.tan(FOV / 2);
  const planeX = -dirY * planeLen;
  const planeY = dirX * planeLen;

  const cols = Math.ceil(w / RAY_STEP);
  zBuffer = new Array(cols);

  const phaseDark = game.phase === PHASE.SILENCE ? 0.8 : 1;
  const flicker = 0.91 + Math.sin(time * 13.2) * 0.035 + Math.sin(time * 3.7) * 0.025;
  const palettes = [
    [129, 116, 94],
    [105, 95, 78],
    [94, 85, 72],
    [118, 101, 80],
    [91, 92, 82]
  ];

  for (let i = 0; i < cols; i++) {
    const cameraX = (2 * i) / (cols - 1) - 1;
    const rayX = dirX + planeX * cameraX;
    const rayY = dirY + planeY * cameraX;
    const hit = castRay(rayX, rayY);
    zBuffer[i] = hit.dist;

    const perp = Math.max(0.02, hit.dist);
    const lineHeight = (h * 1.06) / perp;
    const top = horizon - lineHeight * 0.5;
    const palette = palettes[(hit.mapX * 7 + hit.mapY * 11) % palettes.length];
    const cellNoise = hash2(hit.mapX, hit.mapY);
    const sideShade = hit.side === 0 ? 1 : 0.72;
    const fog = Math.pow(clamp(1 - perp / 13.5, 0.03, 1), 1.06);
    const stain = cellNoise < 0.22 ? 0.72 : 1;
    const stripe = Math.floor(hit.wallX * 12) % 2 === 0 ? 1.035 : 0.952;
    const light = sideShade * fog * flicker * phaseDark * stain * stripe;
    let r = palette[0] * light;
    let g = palette[1] * light;
    let b = palette[2] * light;

    // 벽에 닿은 지점을 구해 랜턴/출구의 빛을 더한다.
    const hitX = player.x + rayX * hit.dist;
    const hitY = player.y + rayY * hit.dist;
    for (let li = 0; li < POINT_LIGHTS.length; li++) {
      const lightSource = POINT_LIGHTS[li];
      const lx = hitX - lightSource.x;
      const ly = hitY - lightSource.y;
      const d2 = lx * lx + ly * ly;
      const lampFlicker = 0.9 + Math.sin(time * (5.1 + li * 0.7) + li * 3.1) * 0.1;
      const contribution = (lightSource.power * lampFlicker) / (1 + d2 * 1.75);
      r += lightSource.color[0] * contribution * 0.17;
      g += lightSource.color[1] * contribution * 0.14;
      b += lightSource.color[2] * contribution * 0.1;
    }
    r = clamp(r, 0, 255);
    g = clamp(g, 0, 255);
    b = clamp(b, 0, 255);
    if (game.phase === PHASE.SILENCE) {
      r *= 0.92;
      b *= 1.04;
    }
    noStroke();
    fill(r, g, b);
    rect(i * RAY_STEP, top, RAY_STEP + 1, lineHeight);

    drawWallDecor(hit.mapX, hit.mapY, hit.wallX, i * RAY_STEP, top, lineHeight, r, g, b, perp);

    // 오래된 벽지의 세로 이음새
    const wx = hit.wallX;
    const seam = wx < 0.028 || wx > 0.972 || Math.abs(wx - 0.5) < 0.013;
    if (seam) {
      fill(r * 0.54, g * 0.54, b * 0.56, 220);
      rect(i * RAY_STEP, top, RAY_STEP + 1, lineHeight);
    }

    // 벽의 가로 균열
    if (cellNoise > 0.47) {
      const crack = 0.16 + cellNoise * 0.64;
      fill(r * 0.47, g * 0.47, b * 0.47, 190);
      rect(i * RAY_STEP, top + lineHeight * crack, RAY_STEP + 1, Math.max(1, lineHeight * 0.009));
    }

    // 물얼룩
    if (cellNoise > 0.68) {
      const blot = 0.24 + cellNoise * 0.34;
      fill(r * 0.64, g * 0.66, b * 0.6, 115);
      rect(i * RAY_STEP, top + lineHeight * blot, RAY_STEP + 1, Math.max(1, lineHeight * 0.07));
    }

    // 허리 높이의 낡은 몰딩
    fill(r * 0.52, g * 0.5, b * 0.5, 180);
    rect(i * RAY_STEP, top + lineHeight * 0.555, RAY_STEP + 1, Math.max(1, lineHeight * 0.012));

    // 걸레받이
    fill(r * 0.43, g * 0.43, b * 0.45, 235);
    rect(i * RAY_STEP, top + lineHeight * 0.94, RAY_STEP + 1, Math.max(1, lineHeight * 0.06));
  }

  drawSprites(horizon, time);
  drawDust(time);
  drawCobwebs(time);
  drawFirstPersonHands(time, lowBreath);
}

function drawCobwebs(time) {
  push();
  noFill();
  stroke(186, 177, 152, 26);
  strokeWeight(1);
  const sway = Math.sin(time * 0.4) * 3;

  // 왼쪽 위 모서리의 낡은 거미줄
  for (let i = 0; i < 6; i++) {
    const a = 0.1 + i * 0.12;
    line(0, 0, Math.cos(a) * 210, Math.sin(a) * 170);
  }
  for (let r = 50; r <= 210; r += 48) {
    beginShape();
    for (let i = 0; i <= 6; i++) {
      const a = 0.1 + i * 0.12;
      vertex(Math.cos(a) * (r + sway), Math.sin(a) * (r * 0.8));
    }
    endShape();
  }

  // 오른쪽 위의 찢어진 거미줄
  stroke(186, 177, 152, 18);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI - 0.18 - i * 0.13;
    line(width, 0, width + Math.cos(a) * 190, Math.sin(a) * 150);
  }
  for (let r = 55; r <= 190; r += 54) {
    beginShape();
    for (let i = 0; i <= 4; i++) {
      const a = Math.PI - 0.18 - i * 0.13;
      vertex(width + Math.cos(a) * r, Math.sin(a) * r * 0.8);
    }
    endShape();
  }
  pop();
}

// ---------------------------------------------------------------------------
// 1인칭 손과 랜턴 — PUBG식으로 화면 아래에 플레이어의 팔과 손이 보인다.
// 랜턴의 빛은 장면 위에 따뜻한 광량을 더하고, 공포/조작 상태에 따라 떨린다.
// ---------------------------------------------------------------------------
function drawFirstPersonHands(time, lowBreath) {
  const w = width;
  const h = height;
  const stillness = game && game.phase === PHASE.SILENCE ? 1 : 0.25;
  const bob = Math.sin(player.bobPhase) * ((keys.up || keys.down) ? 5.2 : 1.6);
  const sway = Math.sin(time * 1.25) * 2.6 + (keys.left ? -11 : 0) + (keys.right ? 11 : 0);
  const tremble = lowBreath * Math.sin(time * 42) * 4.5 + stillness * Math.sin(time * 17) * 0.9;
  const cx = w * 0.5;
  const lanternY = h * 0.865;

  push();
  translate(sway + tremble, bob + Math.abs(tremble) * 0.3);

  // 랜턴의 빛 번짐. 화면 전체를 약하게 밝힌다.
  const ctx = drawingContext;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const glowRadius = Math.max(w, h) * (0.74 + Math.sin(time * 9.3) * 0.015);
  const glow = ctx.createRadialGradient(cx, lanternY - 20, 6, cx, lanternY - 20, glowRadius);
  glow.addColorStop(0, "rgba(255, 206, 125, 0.19)");
  glow.addColorStop(0.17, "rgba(255, 165, 80, 0.095)");
  glow.addColorStop(0.5, "rgba(255, 125, 45, 0.025)");
  glow.addColorStop(1, "rgba(255, 90, 20, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(-100, -100, w + 200, h + 200);
  ctx.restore();

  // 오른쪽 소매
  noStroke();
  fill(22, 20, 17, 250);
  beginShape();
  vertex(w * 1.03, h * 1.03);
  vertex(w * 0.94, h * 1.05);
  vertex(w * 0.72, h * 0.925);
  vertex(w * 0.61, h * 0.825);
  vertex(w * 0.65, h * 0.755);
  vertex(w * 0.79, h * 0.86);
  vertex(w * 0.95, h * 0.925);
  endShape(CLOSE);

  // 오른쪽 소매 안감과 주름
  fill(42, 37, 30, 180);
  beginShape();
  vertex(w * 0.63, h * 0.782);
  vertex(w * 0.68, h * 0.75);
  vertex(w * 0.73, h * 0.79);
  vertex(w * 0.68, h * 0.84);
  endShape(CLOSE);
  stroke(63, 54, 42, 120);
  strokeWeight(1);
  line(w * 0.83, h * 0.9, w * 0.92, h * 0.965);
  line(w * 0.8, h * 0.94, w * 0.89, h * 1.0);
  noStroke();

  // 왼쪽 소매
  fill(19, 18, 16, 252);
  beginShape();
  vertex(-w * 0.04, h * 1.02);
  vertex(w * 0.05, h * 1.045);
  vertex(w * 0.25, h * 0.935);
  vertex(w * 0.4, h * 0.84);
  vertex(w * 0.36, h * 0.755);
  vertex(w * 0.21, h * 0.855);
  vertex(w * 0.05, h * 0.91);
  endShape(CLOSE);

  fill(49, 41, 31, 170);
  beginShape();
  vertex(w * 0.08, h * 0.925);
  vertex(w * 0.17, h * 0.88);
  vertex(w * 0.23, h * 0.905);
  vertex(w * 0.14, h * 0.98);
  endShape(CLOSE);
  stroke(71, 57, 41, 100);
  line(w * 0.12, h * 0.96, w * 0.22, h * 1.01);
  noStroke();

  // 소매 커프스
  fill(48, 36, 26, 255);
  quad(
    w * 0.605, h * 0.771,
    w * 0.652, h * 0.747,
    w * 0.683, h * 0.786,
    w * 0.634, h * 0.817
  );
  quad(
    w * 0.355, h * 0.768,
    w * 0.398, h * 0.748,
    w * 0.429, h * 0.787,
    w * 0.384, h * 0.819
  );
  fill(116, 91, 54, 170);
  ellipse(w * 0.645, h * 0.778, 4, 4);
  ellipse(w * 0.394, h * 0.779, 4, 4);

  // 왼손 팔목과 손바닥
  fill(132, 99, 76, 255);
  beginShape();
  vertex(w * 0.36, h * 0.775);
  vertex(w * 0.405, h * 0.752);
  vertex(w * 0.465, h * 0.784);
  vertex(w * 0.455, h * 0.834);
  vertex(w * 0.398, h * 0.831);
  vertex(w * 0.372, h * 0.807);
  endShape(CLOSE);
  fill(171, 132, 104, 90);
  ellipse(w * 0.414, h * 0.786, 30, 12);

  // 오른손 팔목과 손바닥
  fill(139, 105, 80, 255);
  beginShape();
  vertex(w * 0.64, h * 0.772);
  vertex(w * 0.596, h * 0.749);
  vertex(w * 0.538, h * 0.784);
  vertex(w * 0.546, h * 0.834);
  vertex(w * 0.603, h * 0.833);
  vertex(w * 0.632, h * 0.808);
  endShape(CLOSE);
  fill(185, 143, 111, 75);
  ellipse(w * 0.587, h * 0.788, 30, 12);

  // 랜턴 손잡이
  noFill();
  stroke(28, 25, 21, 255);
  strokeWeight(10);
  arc(cx, lanternY - 72, 170, 142, Math.PI, Math.PI * 2);
  stroke(88, 73, 51, 210);
  strokeWeight(2.5);
  arc(cx, lanternY - 72, 160, 132, Math.PI, Math.PI * 2);
  noStroke();

  // 랜턴 상단 금속
  fill(32, 29, 23, 255);
  rect(cx - 44, lanternY - 55, 88, 20, 4);
  fill(71, 59, 41, 255);
  rect(cx - 49, lanternY - 45, 98, 13, 3);

  // 유리 안쪽 불빛
  const lampGlow = 0.72 + Math.sin(time * 11.1) * 0.13 + Math.sin(time * 4.3) * 0.06;
  const lanternGrad = ctx.createRadialGradient(cx, lanternY + 20, 2, cx, lanternY + 20, 82);
  lanternGrad.addColorStop(0, `rgba(255, 228, 157, ${0.9 * lampGlow})`);
  lanternGrad.addColorStop(0.35, `rgba(255, 169, 68, ${0.7 * lampGlow})`);
  lanternGrad.addColorStop(1, "rgba(122, 47, 9, 0.12)");
  ctx.fillStyle = lanternGrad;
  ctx.beginPath();
  ctx.ellipse(cx, lanternY + 20, 47, 66, 0, 0, Math.PI * 2);
  ctx.fill();

  // 유리 테두리
  noFill();
  stroke(67, 50, 31, 180);
  strokeWeight(2);
  ellipse(cx, lanternY + 19, 96, 134);
  stroke(167, 129, 65, 44);
  strokeWeight(1);
  ellipse(cx, lanternY + 19, 86, 124);
  noStroke();

  // 심지와 작은 불꽃
  fill(255, 221, 139, 235);
  ellipse(cx, lanternY + 12, 13, 22);
  fill(255, 249, 213, 255);
  ellipse(cx, lanternY + 8, 5, 11);
  fill(255, 164, 64, 105);
  ellipse(cx, lanternY + 13, 25, 38);

  // 랜턴 하단
  fill(28, 25, 20, 255);
  rect(cx - 42, lanternY + 74, 84, 17, 4);
  fill(70, 57, 38, 255);
  rect(cx - 50, lanternY + 87, 100, 11, 3);

  // 손가락 — 손잡이를 감싼다.
  const gripPulse = stillness * 1.0;
  for (let i = 0; i < 4; i++) {
    const y = lanternY - 75 + i * 13 + gripPulse * 1.6;
    const grip = 38 + i * 5;
    fill(i % 2 === 0 ? 145 : 127, i % 2 === 0 ? 108 : 94, i % 2 === 0 ? 83 : 72, 255);
    ellipse(w * 0.475 - i * 3, y + 4, grip * 0.6, 12);
    ellipse(w * 0.527 + i * 3, y + 4, grip * 0.6, 12);
  }

  // 손 등쪽의 하이라이트와 랜턴 반사광
  fill(225, 168, 116, 55);
  ellipse(w * 0.41, h * 0.787, 38, 9);
  ellipse(w * 0.59, h * 0.787, 38, 9);
  fill(255, 175, 87, 38);
  ellipse(cx - 34, lanternY + 18, 18, 64);
  ellipse(cx + 34, lanternY + 18, 18, 64);

  pop();
}

function castRay(rayX, rayY) {
  let mapX = Math.floor(player.x);
  let mapY = Math.floor(player.y);
  const deltaX = rayX === 0 ? 1e30 : Math.abs(1 / rayX);
  const deltaY = rayY === 0 ? 1e30 : Math.abs(1 / rayY);

  let stepX;
  let stepY;
  let sideDistX;
  let sideDistY;

  if (rayX < 0) {
    stepX = -1;
    sideDistX = (player.x - mapX) * deltaX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1 - player.x) * deltaX;
  }
  if (rayY < 0) {
    stepY = -1;
    sideDistY = (player.y - mapY) * deltaY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1 - player.y) * deltaY;
  }

  let hit = false;
  let side = 0;
  let guard = 0;
  while (!hit && guard++ < 80) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaY;
      mapY += stepY;
      side = 1;
    }
    if (mapX < 0 || mapY < 0 || mapX >= mapW || mapY >= mapH) break;
    if (mapData[mapY][mapX] === 1) hit = true;
  }

  let dist = 30;
  let wallX = 0;
  if (hit) {
    if (side === 0) {
      dist = (mapX - player.x + (1 - stepX) / 2) / rayX;
      wallX = player.y + dist * rayY;
    } else {
      dist = (mapY - player.y + (1 - stepY) / 2) / rayY;
      wallX = player.x + dist * rayX;
    }
    wallX -= Math.floor(wallX);
  }
  return { dist, side, mapX, mapY, wallX };
}

function drawWallDecor(mapX, mapY, wx, x, top, lh, r, g, b, perp) {
  const decor = WALL_DECOR[`${mapX},${mapY}`];
  if (!decor || perp > 15) return;

  if (decor === "window") {
    if (wx <= 0.275 || wx >= 0.725) return;
    // 안쪽에서 바라본 낡은 창. 달빛이 비스듬히 새어 든다.
    fill(15, 24, 29, 238);
    rect(x, top + lh * 0.155, RAY_STEP + 1, lh * 0.315);
    fill(36, 55, 57, 118 + Math.sin(wx * 27) * 18);
    rect(x, top + lh * 0.175, RAY_STEP + 1, lh * 0.275);
    // 창틀
    fill(28, 24, 19, 246);
    if (wx < 0.305 || wx > 0.695 || Math.abs(wx - 0.5) < 0.012) {
      rect(x, top + lh * 0.15, RAY_STEP + 1, lh * 0.33);
    }
    // 못으로 고정된 판자
    fill(44, 32, 21, 246);
    rect(x, top + lh * 0.225, RAY_STEP + 1, lh * 0.032);
    rect(x, top + lh * 0.385, RAY_STEP + 1, lh * 0.025);
    fill(82, 65, 42, 110);
    rect(x, top + lh * 0.225, RAY_STEP + 1, Math.max(1, lh * 0.007));
    // 창가의 이끼와 먼지
    if (Math.floor(wx * 42) % 9 === 0) {
      fill(91, 97, 75, 60);
      rect(x, top + lh * 0.32, RAY_STEP + 1, lh * 0.08);
    }
  } else if (decor === "blood") {
    if (wx <= 0.17 || wx >= 0.64) return;
    fill(74, 12, 10, 115);
    rect(x, top + lh * (0.27 + Math.sin(wx * 31) * 0.018), RAY_STEP + 1, lh * (0.24 + wx * 0.1));
    fill(103, 20, 15, 95);
    rect(x, top + lh * 0.33, RAY_STEP + 1, lh * 0.11);
    if (Math.floor(wx * 48) % 7 === 0) {
      fill(57, 8, 7, 190);
      rect(x, top + lh * 0.28, RAY_STEP + 1, lh * (0.28 + wx * 0.23));
    }
    // 길게 흘러내린 손가락 자국
    for (let k = 0; k < 4; k++) {
      const cx0 = 0.24 + k * 0.075;
      if (Math.abs(wx - cx0) < 0.018) {
        fill(49, 6, 6, 160);
        rect(x, top + lh * (0.35 + k * 0.018), RAY_STEP + 1, lh * (0.23 - k * 0.025));
      }
    }
  } else if (decor === "portrait") {
    if (wx <= 0.28 || wx >= 0.72) return;
    // 액자와 검게 그을린 초상화
    fill(17, 14, 12, 245);
    rect(x, top + lh * 0.17, RAY_STEP + 1, lh * 0.34);
    fill(56, 44, 31, 235);
    rect(x, top + lh * 0.19, RAY_STEP + 1, lh * 0.30);
    fill(21, 18, 14, 230);
    rect(x, top + lh * 0.21, RAY_STEP + 1, lh * 0.25);
    const rel = (wx - 0.5) / 0.115;
    if (Math.abs(rel) < 1) {
      const half = Math.sqrt(1 - rel * rel) * 0.062;
      fill(130, 118, 98, 150);
      rect(x, top + lh * (0.315 - half), RAY_STEP + 1, lh * half * 2);
      if (Math.abs(Math.abs(rel) - 0.46) < 0.08) {
        fill(20, 15, 12, 190);
        rect(x, top + lh * 0.3, RAY_STEP + 1, lh * 0.012);
      }
      // 이마를 덮은 머리와 입
      if (Math.abs(rel) < 0.72 && rel > -0.45) {
        fill(25, 20, 16, 175);
        rect(x, top + lh * (0.315 - half), RAY_STEP + 1, lh * half * 0.75);
      }
      if (Math.abs(rel) < 0.24) {
        fill(44, 24, 18, 190);
        rect(x, top + lh * 0.357, RAY_STEP + 1, lh * 0.008);
      }
    }
    // 액자를 가로지른 금
    if (wx > 0.36 && wx < 0.64) {
      fill(116, 93, 64, 115);
      rect(x, top + lh * (0.21 + (wx - 0.36) * 0.1), RAY_STEP + 1, Math.max(1, lh * 0.004));
    }
  } else if (decor === "crack") {
    const rel = Math.abs(wx - 0.5);
    if (rel < 0.065) {
      const y = 0.12 + Math.abs(Math.sin(wx * 53)) * 0.28;
      fill(18, 16, 13, 190);
      rect(x, top + lh * y, RAY_STEP + 1, lh * 0.007);
    }
  }
}

function drawCeilingFloor(horizon, time) {
  const ctx = drawingContext;
  const ceil = ctx.createLinearGradient(0, 0, 0, horizon);
  ceil.addColorStop(0, "#020202");
  ceil.addColorStop(0.62, "#080807");
  ceil.addColorStop(1, "#12100d");
  ctx.fillStyle = ceil;
  ctx.fillRect(-80, -80, width + 160, horizon + 80);

  const floor = ctx.createLinearGradient(0, horizon, 0, height);
  floor.addColorStop(0, "#0d0c09");
  floor.addColorStop(0.48, "#080706");
  floor.addColorStop(1, "#020202");
  ctx.fillStyle = floor;
  ctx.fillRect(-80, horizon, width + 160, height - horizon + 80);

  // 바닥의 원근선
  ctx.save();
  ctx.strokeStyle = "rgba(91, 74, 55, 0.10)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    const y = horizon + Math.pow(t, 2.1) * (height - horizon) * 1.05;
    ctx.beginPath();
    ctx.moveTo(-100, y);
    ctx.lineTo(width + 100, y);
    ctx.stroke();
  }
  const vanishX = width * 0.5;
  for (let i = -6; i <= 6; i++) {
    ctx.strokeStyle = "rgba(89, 74, 56, 0.045)";
    ctx.beginPath();
    ctx.moveTo(vanishX + i * 10, horizon);
    ctx.lineTo(vanishX + i * 180, height + 40);
    ctx.stroke();
  }
  ctx.restore();

  // 천장의 낮은 빛 번짐
  const glow = ctx.createRadialGradient(width * 0.5, horizon - 80, 10, width * 0.5, horizon - 40, width * 0.48);
  glow.addColorStop(0, "rgba(75, 65, 50, 0.055)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, horizon);
}

function drawDust(time) {
  noStroke();
  for (const d of dust) {
    const x = (d.x + Math.sin(time * 0.3 + d.phase) * 12 + d.speed * time * 0.6) % width;
    const y = (d.y + Math.cos(time * 0.22 + d.phase) * 8) % height;
    const alpha = 7 + d.z * 23;
    fill(216, 206, 180, alpha);
    ellipse(x, y, d.size * (0.6 + d.z), d.size * (0.6 + d.z));
  }
}

// ---------------------------------------------------------------------------
// 스프라이트
// ---------------------------------------------------------------------------
function buildSprites() {
  sprites.ghost = makeGhostSprite();
  sprites.ghostFace = makeGhostFaceSprite();
  sprites.amulet = makeAmuletSprite();
  sprites.exit = makeExitSprite();
  sprites.lantern = makeLanternSprite();
  sprites.chair = makeChairSprite();
  sprites.cabinet = makeCabinetSprite();
}

function makeLanternSprite() {
  const g = createGraphics(180, 260);
  g.pixelDensity(1);
  g.clear();
  const cx = 90;
  const cy = 160;

  for (let i = 8; i >= 1; i--) {
    g.noStroke();
    g.fill(255, 155, 61, 3.2);
    g.ellipse(cx, cy, 20 + i * 10, 20 + i * 12);
  }

  // 격자 손잡이
  g.noFill();
  g.stroke(39, 31, 22, 220);
  g.strokeWeight(7);
  g.arc(cx, cy - 88, 74, 98, Math.PI, Math.PI * 2);
  g.stroke(120, 89, 50, 90);
  g.strokeWeight(2);
  g.arc(cx, cy - 88, 65, 88, Math.PI, Math.PI * 2);

  // 상단 금속
  g.noStroke();
  g.fill(24, 21, 17, 245);
  g.rect(cx - 27, cy - 85, 54, 14, 3);
  g.fill(88, 67, 39, 210);
  g.rect(cx - 32, cy - 72, 64, 9, 2);

  // 유리
  const grad = g.drawingContext.createRadialGradient(cx, cy, 2, cx, cy, 48);
  grad.addColorStop(0, "rgba(255, 238, 174, 0.92)");
  grad.addColorStop(0.45, "rgba(255, 178, 77, 0.6)");
  grad.addColorStop(1, "rgba(107, 48, 12, 0.09)");
  g.drawingContext.fillStyle = grad;
  g.beginShape();
  g.rect(cx - 27, cy - 65, 54, 112);
  g.endShape();
  g.noFill();
  g.stroke(84, 60, 34, 150);
  g.strokeWeight(2);
  g.rect(cx - 29, cy - 66, 58, 116, 8);
  g.stroke(208, 158, 78, 55);
  g.strokeWeight(1);
  g.line(cx - 18, cy - 60, cx - 18, cy + 50);
  g.line(cx + 18, cy - 60, cx + 18, cy + 50);

  // 심지와 불꽃
  g.noStroke();
  g.fill(255, 233, 155, 230);
  g.ellipse(cx, cy + 14, 11, 20);
  g.fill(255, 253, 224, 245);
  g.ellipse(cx, cy + 11, 4, 9);
  g.fill(255, 145, 51, 100);
  g.ellipse(cx, cy + 15, 30, 52);

  // 하단
  g.fill(28, 24, 18, 245);
  g.rect(cx - 26, cy + 49, 52, 12, 3);
  g.fill(91, 70, 43, 230);
  g.rect(cx - 33, cy + 59, 66, 8, 2);
  g.fill(33, 27, 20, 245);
  g.rect(cx - 21, cy + 67, 42, 7, 2);

  // 빛 알갱이
  g.fill(255, 210, 119, 115);
  g.ellipse(cx - 35, cy - 84, 2, 2);
  g.ellipse(cx + 41, cy - 28, 3, 3);
  g.ellipse(cx - 44, cy + 22, 2, 2);
  return g;
}

function makeChairSprite() {
  const g = createGraphics(190, 250);
  g.pixelDensity(1);
  g.clear();
  g.noStroke();

  // 바닥의 그림자
  g.fill(0, 0, 0, 120);
  g.ellipse(98, 221, 150, 20);

  // 기울어진 등받이
  g.push();
  g.translate(96, 116);
  g.rotate(-0.08);
  g.stroke(39, 30, 22, 245);
  g.strokeWeight(10);
  g.line(-43, -85, -39, 38);
  g.line(41, -79, 39, 38);
  g.line(-43, -82, 41, -76);
  g.strokeWeight(6);
  g.line(-35, -56, 35, -52);
  g.line(-34, -25, 35, -21);
  g.strokeWeight(3);
  g.stroke(93, 73, 50, 100);
  g.line(-38, -80, -35, 30);
  g.pop();

  // 좌판
  g.noStroke();
  g.fill(48, 37, 26, 245);
  g.beginShape();
  g.vertex(45, 148);
  g.vertex(147, 140);
  g.vertex(158, 161);
  g.vertex(52, 172);
  g.endShape(g.CLOSE);
  g.fill(90, 69, 44, 120);
  g.beginShape();
  g.vertex(51, 150);
  g.vertex(143, 143);
  g.vertex(146, 149);
  g.vertex(55, 158);
  g.endShape(g.CLOSE);

  // 다리
  g.stroke(42, 33, 24, 245);
  g.strokeWeight(7);
  g.line(55, 166, 45, 231);
  g.line(141, 154, 154, 219);
  g.line(74, 166, 85, 220);
  g.line(154, 163, 137, 229);
  g.stroke(103, 80, 52, 80);
  g.strokeWeight(2);
  g.line(58, 168, 49, 226);
  g.line(138, 160, 149, 218);

  // 부서진 부분
  g.noStroke();
  g.fill(0, 0, 0, 140);
  g.triangle(94, 146, 111, 150, 96, 170);
  g.fill(58, 44, 30, 230);
  g.triangle(126, 147, 145, 142, 152, 157);
  return g;
}

function makeCabinetSprite() {
  const g = createGraphics(210, 350);
  g.pixelDensity(1);
  g.clear();
  g.noStroke();

  g.fill(0, 0, 0, 120);
  g.ellipse(106, 324, 178, 24);

  // 캐비닛 몸체
  g.fill(36, 28, 20, 252);
  g.rect(25, 36, 161, 285, 4);
  g.fill(64, 48, 32, 245);
  g.rect(33, 43, 145, 270, 2);

  // 문
  g.fill(49, 36, 24, 255);
  g.rect(42, 53, 60, 225, 2);
  g.rect(109, 53, 59, 225, 2);
  g.fill(81, 61, 39, 90);
  g.rect(48, 59, 46, 210, 1);
  g.rect(116, 59, 44, 210, 1);

  // 한쪽 문이 삐걱거리며 열려 있다
  g.fill(9, 9, 8, 255);
  g.beginShape();
  g.vertex(108, 57);
  g.vertex(145, 52);
  g.vertex(161, 273);
  g.vertex(111, 278);
  g.endShape(g.CLOSE);
  g.fill(36, 32, 24, 255);
  g.beginShape();
  g.vertex(145, 54);
  g.vertex(180, 67);
  g.vertex(174, 274);
  g.vertex(162, 273);
  g.endShape(g.CLOSE);

  // 손잡이와 경첩
  g.fill(125, 101, 61, 210);
  g.ellipse(57, 166, 5, 12);
  g.ellipse(153, 164, 6, 15);
  g.fill(96, 74, 45, 180);
  g.rect(139, 80, 5, 18);
  g.rect(139, 236, 5, 18);

  // 긁힌 자국과 먼지
  g.stroke(17, 14, 11, 130);
  g.strokeWeight(2);
  g.line(52, 84, 91, 96);
  g.line(55, 101, 96, 114);
  g.line(119, 216, 153, 209);
  g.noStroke();
  g.fill(143, 128, 92, 22);
  g.ellipse(58, 72, 17, 7);
  return g;
}

function makeGhostFaceSprite() {
  const g = createGraphics(760, 900);
  g.pixelDensity(1);
  g.clear();
  g.background(3, 3, 3, 255);
  const cx = 380;
  const cy = 448;

  // 차갑고 축축한 후광
  const halo = g.drawingContext.createRadialGradient(cx, cy - 50, 20, cx, cy - 20, 470);
  halo.addColorStop(0, "rgba(153, 175, 154, 0.13)");
  halo.addColorStop(0.58, "rgba(63, 82, 70, 0.05)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  g.drawingContext.fillStyle = halo;
  g.drawingContext.fillRect(0, 0, 760, 900);

  // 뒤에서 얼굴을 감싸는 검은 머리 덩어리
  g.noStroke();
  g.fill(1, 2, 2, 255);
  g.beginShape();
  g.vertex(24, 0);
  g.vertex(736, 0);
  g.vertex(736, 900);
  g.vertex(590, 900);
  g.bezierVertex(634, 720, 654, 560, 618, 320);
  g.bezierVertex(590, 170, 506, 80, 380, 74);
  g.bezierVertex(258, 80, 175, 171, 147, 322);
  g.bezierVertex(108, 561, 126, 724, 171, 900);
  g.vertex(24, 900);
  g.endShape(g.CLOSE);

  // 굵고 불규칙한 머리카락 가닥
  for (let i = 0; i < 20; i++) {
    const x = 135 + i * 25 + Math.sin(i * 1.7) * 26;
    const endX = x + Math.sin(i * 3.1) * 160;
    g.stroke(1, 1, 2, 205 + (i % 3) * 16);
    g.strokeWeight(5 + (i % 4) * 5);
    g.noFill();
    g.bezier(x, 30, x - 60, 240, endX - 130, 600, endX, 895);
  }

  // 얼굴 — 안쪽이 창백하고 가장자리로 갈수록 푸르게 죽은 살색
  g.noStroke();
  g.fill(139, 140, 128, 255);
  g.beginShape();
  g.vertex(cx, 94);
  g.bezierVertex(492, 100, 555, 209, 553, 363);
  g.bezierVertex(552, 507, 507, 653, 437, 730);
  g.bezierVertex(408, 760, 352, 760, 323, 730);
  g.bezierVertex(253, 653, 208, 507, 207, 363);
  g.bezierVertex(205, 209, 268, 100, cx, 94);
  g.endShape(g.CLOSE);

  g.fill(167, 165, 149, 145);
  g.ellipse(cx, 362, 270, 405);
  g.fill(101, 109, 96, 82);
  g.ellipse(255, 482, 92, 280);
  g.ellipse(505, 482, 92, 280);
  g.fill(75, 83, 73, 75);
  g.beginShape();
  g.vertex(cx, 92);
  g.bezierVertex(468, 104, 445, 200, 431, 260);
  g.vertex(325, 260);
  g.bezierVertex(313, 200, 287, 107, cx, 92);
  g.endShape(g.CLOSE);

  // 이마의 정맥
  g.stroke(56, 64, 58, 70);
  g.strokeWeight(1.8);
  g.bezier(310, 220, 338, 245, 350, 270, 369, 286);
  g.bezier(430, 187, 420, 225, 402, 252, 396, 280);
  g.noStroke();

  // 움푹 들어간 눈구멍 — 살짝 비대칭
  g.push();
  g.translate(287, 358);
  g.rotate(-0.12);
  g.fill(2, 3, 3, 255);
  g.ellipse(0, 0, 104, 50);
  g.fill(15, 11, 11, 230);
  g.ellipse(0, 5, 77, 31);
  g.fill(188, 183, 166, 190);
  g.ellipse(-7, -2, 3.4, 3.4);
  g.pop();

  g.push();
  g.translate(473, 366);
  g.rotate(0.17);
  g.fill(2, 3, 3, 255);
  g.ellipse(0, 0, 108, 52);
  g.fill(13, 10, 10, 230);
  g.ellipse(0, 5, 81, 33);
  g.fill(188, 183, 166, 170);
  g.ellipse(8, -2, 3, 3);
  g.pop();

  // 눈 아래의 검은 눈물과 핏자국
  g.fill(3, 3, 3, 210);
  g.beginShape();
  g.vertex(239, 381);
  g.bezierVertex(227, 468, 247, 551, 263, 594);
  g.bezierVertex(280, 535, 274, 445, 286, 377);
  g.endShape(g.CLOSE);
  g.beginShape();
  g.vertex(516, 393);
  g.bezierVertex(530, 462, 502, 533, 487, 567);
  g.bezierVertex(467, 506, 476, 443, 463, 386);
  g.endShape(g.CLOSE);
  g.fill(93, 12, 10, 150);
  g.beginShape();
  g.vertex(275, 389);
  g.vertex(284, 464);
  g.vertex(292, 438);
  g.vertex(291, 397);
  g.endShape(g.CLOSE);

  // 콧대와 콧구멍
  g.fill(95, 93, 82, 82);
  g.beginShape();
  g.vertex(cx, 371);
  g.bezierVertex(352, 438, 352, 486, 360, 508);
  g.vertex(400, 508);
  g.bezierVertex(408, 486, 408, 438, cx, 371);
  g.endShape(g.CLOSE);
  g.fill(30, 27, 24, 180);
  g.ellipse(357, 518, 11, 6);
  g.ellipse(404, 518, 11, 6);

  // 입 — 세로로 길게 벌어진 검은 구멍
  g.fill(2, 2, 3, 255);
  g.beginShape();
  g.vertex(336, 568);
  g.bezierVertex(360, 552, 401, 552, 424, 568);
  g.bezierVertex(428, 653, 411, 726, 380, 762);
  g.bezierVertex(347, 725, 332, 650, 336, 568);
  g.endShape(g.CLOSE);
  g.fill(91, 17, 14, 185);
  g.beginShape();
  g.vertex(355, 603);
  g.bezierVertex(371, 590, 394, 591, 406, 605);
  g.vertex(394, 643);
  g.bezierVertex(381, 635, 372, 635, 363, 644);
  g.endShape(g.CLOSE);
  // 부서진 이
  g.fill(142, 135, 118, 160);
  g.triangle(350, 570, 370, 568, 360, 589);
  g.triangle(394, 568, 410, 572, 400, 584);

  // 입가와 턱으로 흐르는 피
  g.fill(78, 10, 9, 190);
  g.beginShape();
  g.vertex(379, 754);
  g.vertex(395, 752);
  g.vertex(391, 850);
  g.vertex(381, 815);
  g.endShape(g.CLOSE);
  g.fill(68, 8, 8, 145);
  g.ellipse(427, 686, 9, 28);
  g.ellipse(323, 673, 6, 21);

  // 이마와 뺨을 타고 내려오는 얇은 머리카락
  g.stroke(1, 2, 2, 170);
  g.strokeWeight(1.4);
  g.noFill();
  const strands = [
    [174, 60, 214, 260, 202, 520, 252, 880],
    [214, 62, 264, 240, 250, 500, 292, 860],
    [320, 70, 294, 250, 309, 425, 280, 700],
    [440, 70, 467, 250, 452, 425, 480, 700],
    [546, 64, 503, 248, 516, 518, 468, 880],
    [586, 60, 544, 260, 556, 540, 508, 890]
  ];
  for (const s of strands) {
    g.bezier(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]);
  }
  g.noStroke();

  // 거친 피부 질감
  g.fill(52, 52, 46, 28);
  for (let i = 0; i < 130; i++) {
    const x = 220 + Math.random() * 320;
    const y = 140 + Math.random() * 550;
    g.ellipse(x, y, 0.8 + Math.random() * 2.2, 0.6 + Math.random() * 1.2);
  }
  g.stroke(117, 109, 91, 32);
  g.strokeWeight(1);
  for (let i = 0; i < 8; i++) {
    const y = 240 + i * 42;
    g.line(250 + Math.random() * 30, y, 490 + Math.random() * 20, y + Math.random() * 16);
  }

  // 화면을 스치는 필름 스크래치
  g.stroke(218, 211, 188, 20);
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 760;
    g.line(x, 0, x + (Math.random() - 0.5) * 30, 900);
  }
  g.noStroke();
  return g;
}

function makeGhostSprite() {
  const g = createGraphics(300, 600);
  g.pixelDensity(1);
  g.clear();
  const cx = 150;

  // 축축한 후광
  for (let i = 8; i >= 1; i--) {
    g.noStroke();
    g.fill(127, 163, 143, 2.2 + i * 0.45);
    g.ellipse(cx, 310, 145 + i * 18, 390 + i * 17);
  }

  // 바닥까지 흘러내리는 검은 머리
  g.noStroke();
  g.fill(2, 3, 3, 232);
  g.beginShape();
  g.vertex(cx - 78, 78);
  g.vertex(cx - 126, 238);
  g.vertex(cx - 88, 380);
  g.vertex(cx - 108, 538);
  g.vertex(cx - 52, 460);
  g.vertex(cx - 20, 590);
  g.vertex(cx + 8, 472);
  g.vertex(cx + 43, 568);
  g.vertex(cx + 66, 436);
  g.vertex(cx + 123, 527);
  g.vertex(cx + 94, 360);
  g.vertex(cx + 128, 205);
  g.vertex(cx + 73, 70);
  g.endShape(g.CLOSE);

  // 마른 팔 — 수의 밖으로 길게 늘어진다
  g.fill(166, 168, 156, 168);
  g.beginShape();
  g.vertex(cx - 74, 220);
  g.vertex(cx - 132, 330);
  g.vertex(cx - 155, 420);
  g.vertex(cx - 140, 465);
  g.vertex(cx - 112, 387);
  g.vertex(cx - 79, 314);
  g.endShape(g.CLOSE);
  g.beginShape();
  g.vertex(cx + 72, 220);
  g.vertex(cx + 136, 328);
  g.vertex(cx + 156, 425);
  g.vertex(cx + 141, 462);
  g.vertex(cx + 111, 386);
  g.vertex(cx + 75, 314);
  g.endShape(g.CLOSE);

  // 수의
  g.fill(201, 202, 188, 180);
  g.beginShape();
  g.vertex(cx - 46, 185);
  g.vertex(cx - 102, 273);
  g.vertex(cx - 88, 389);
  g.vertex(cx - 54, 500);
  g.vertex(cx - 24, 558);
  g.vertex(cx + 4, 514);
  g.vertex(cx + 35, 572);
  g.vertex(cx + 66, 489);
  g.vertex(cx + 92, 372);
  g.vertex(cx + 102, 266);
  g.vertex(cx + 44, 184);
  g.endShape(g.CLOSE);

  // 수의의 그림자와 피얼룩
  g.fill(82, 96, 85, 70);
  g.beginShape();
  g.vertex(cx - 73, 315);
  g.vertex(cx - 51, 548);
  g.vertex(cx - 30, 510);
  g.vertex(cx - 38, 350);
  g.endShape(g.CLOSE);
  g.fill(101, 21, 16, 95);
  g.beginShape();
  g.vertex(cx + 34, 306);
  g.vertex(cx + 65, 370);
  g.vertex(cx + 48, 428);
  g.vertex(cx + 24, 378);
  g.endShape(g.CLOSE);
  g.fill(70, 14, 12, 72);
  g.ellipse(cx - 22, 413, 59, 32);

  // 해진 옷자락
  g.fill(217, 217, 202, 48);
  g.beginShape();
  g.vertex(cx - 59, 496);
  g.vertex(cx - 25, 580);
  g.vertex(cx + 3, 531);
  g.vertex(cx + 31, 582);
  g.vertex(cx + 63, 489);
  g.vertex(cx + 39, 542);
  g.vertex(cx + 4, 503);
  g.vertex(cx - 28, 548);
  g.endShape(g.CLOSE);

  // 목 — 비정상적으로 길고 기울어져 있다
  g.fill(183, 183, 170, 205);
  g.beginShape();
  g.vertex(cx - 21, 127);
  g.vertex(cx + 22, 128);
  g.vertex(cx + 13, 205);
  g.vertex(cx - 10, 207);
  g.endShape(g.CLOSE);
  g.stroke(65, 52, 47, 120);
  g.strokeWeight(2);
  g.line(cx - 12, 166, cx + 9, 179);
  g.noStroke();

  // 푸르스름한 얼굴
  g.fill(193, 194, 177, 215);
  g.beginShape();
  g.vertex(cx, 40);
  g.bezierVertex(cx + 56, 44, cx + 75, 94, cx + 66, 143);
  g.bezierVertex(cx + 57, 188, cx + 30, 215, cx, 218);
  g.bezierVertex(cx - 32, 217, cx - 58, 190, cx - 66, 144);
  g.bezierVertex(cx - 76, 94, cx - 55, 43, cx, 40);
  g.endShape(g.CLOSE);

  // 얼굴을 덮은 머리카락
  g.fill(3, 4, 4, 240);
  g.beginShape();
  g.vertex(cx - 72, 42);
  g.vertex(cx - 85, 124);
  g.vertex(cx - 65, 187);
  g.vertex(cx - 49, 145);
  g.vertex(cx - 38, 185);
  g.vertex(cx - 18, 103);
  g.vertex(cx - 3, 155);
  g.vertex(cx + 10, 92);
  g.vertex(cx + 28, 151);
  g.vertex(cx + 48, 94);
  g.vertex(cx + 69, 178);
  g.vertex(cx + 82, 105);
  g.vertex(cx + 70, 38);
  g.vertex(cx + 20, 17);
  g.vertex(cx - 33, 20);
  g.endShape(g.CLOSE);

  // 검은 눈구멍과 희미한 눈동자
  g.fill(4, 5, 5, 245);
  g.ellipse(cx - 28, 113, 36, 26);
  g.ellipse(cx + 28, 113, 36, 26);
  g.fill(215, 214, 195, 180);
  g.ellipse(cx - 25, 113, 2.4, 2.4);
  g.ellipse(cx + 31, 113, 2.4, 2.4);
  g.fill(69, 13, 11, 200);
  g.ellipse(cx - 28, 125, 8, 2);
  g.ellipse(cx + 28, 125, 8, 2);

  // 검은 눈물과 피 섞인 자국
  g.fill(3, 4, 4, 180);
  g.beginShape();
  g.vertex(cx - 37, 124);
  g.vertex(cx - 29, 188);
  g.vertex(cx - 23, 146);
  g.endShape(g.CLOSE);
  g.fill(87, 15, 12, 150);
  g.beginShape();
  g.vertex(cx + 28, 128);
  g.vertex(cx + 35, 180);
  g.vertex(cx + 40, 150);
  g.endShape(g.CLOSE);

  // 벌어진 검은 입
  g.fill(3, 3, 3, 238);
  g.beginShape();
  g.vertex(cx - 22, 165);
  g.bezierVertex(cx - 10, 158, cx + 10, 158, cx + 22, 164);
  g.bezierVertex(cx + 18, 194, cx + 8, 206, cx, 212);
  g.bezierVertex(cx - 10, 205, cx - 21, 192, cx - 22, 165);
  g.endShape(g.CLOSE);
  g.fill(74, 13, 11, 120);
  g.ellipse(cx + 3, 190, 15, 6);

  // 붉은 머리끈과 흘러내린 리본
  g.fill(114, 24, 19, 225);
  g.ellipse(cx + 61, 77, 17, 11);
  g.fill(147, 40, 31, 150);
  g.beginShape();
  g.vertex(cx + 66, 83);
  g.vertex(cx + 83, 145);
  g.vertex(cx + 72, 139);
  g.vertex(cx + 63, 94);
  g.endShape(g.CLOSE);

  // 긴 손톱
  g.stroke(15, 12, 11, 220);
  g.strokeWeight(4);
  g.line(cx - 149, 456, cx - 163, 490);
  g.line(cx - 140, 458, cx - 143, 500);
  g.line(cx + 151, 459, cx + 165, 492);
  g.line(cx + 141, 459, cx + 145, 502);
  g.noStroke();

  // 얼굴의 미세한 금
  g.stroke(106, 107, 95, 65);
  g.strokeWeight(1);
  g.line(cx + 21, 152, cx + 38, 167);
  g.line(cx - 41, 146, cx - 29, 156);
  g.line(cx + 2, 225, cx - 6, 247);
  g.noStroke();
  return g;
}

function makeAmuletSprite() {
  const g = createGraphics(132, 132);
  g.pixelDensity(1);
  g.clear();
  const cx = 66;
  const cy = 66;

  for (let i = 7; i >= 1; i--) {
    g.noStroke();
    g.fill(190, 155, 74, 3.5);
    g.ellipse(cx, cy, 30 + i * 12, 30 + i * 12);
  }

  g.push();
  g.translate(cx, cy);
  g.rotate(-0.15);
  g.noStroke();
  g.fill(199, 180, 124, 232);
  g.beginShape();
  g.vertex(-24, -40);
  g.vertex(22, -37);
  g.vertex(27, 31);
  g.vertex(10, 41);
  g.vertex(-14, 35);
  g.vertex(-28, 15);
  g.endShape(g.CLOSE);
  g.stroke(103, 33, 27, 225);
  g.strokeWeight(2.2);
  g.noFill();
  g.rect(-18, -32, 37, 61);
  g.line(-3, -25, -3, 17);
  g.line(-13, -15, 7, -15);
  g.line(-11, 5, 8, 5);
  g.line(-3, -6, 7, 11);
  g.noStroke();
  g.fill(102, 31, 25, 210);
  g.rect(-16, 23, 31, 2);
  g.pop();

  g.fill(255, 232, 175, 130);
  g.ellipse(cx - 28, cy - 43, 3, 3);
  g.ellipse(cx + 36, cy - 16, 2, 2);
  g.ellipse(cx + 27, cy + 31, 2.5, 2.5);
  return g;
}

function makeExitSprite() {
  const g = createGraphics(240, 360);
  g.pixelDensity(1);
  g.clear();
  const cx = 120;

  for (let i = 7; i >= 1; i--) {
    g.noStroke();
    g.fill(91, 139, 109, 4 + i * 0.8);
    g.ellipse(cx, 190, 70 + i * 22, 240 + i * 15);
  }

  // 문틀
  g.fill(18, 19, 17, 248);
  g.rect(27, 45, 186, 275);
  g.fill(57, 66, 55, 255);
  g.rect(38, 56, 164, 254);
  g.fill(12, 15, 13, 255);
  g.rect(49, 68, 142, 231);

  // 문 안쪽의 초록 빛
  const grad = g.drawingContext.createLinearGradient(0, 70, 0, 295);
  grad.addColorStop(0, "rgba(143, 176, 154, 0.28)");
  grad.addColorStop(0.47, "rgba(71, 119, 91, 0.28)");
  grad.addColorStop(1, "rgba(8, 15, 11, 0.1)");
  g.drawingContext.fillStyle = grad;
  g.drawingContext.fillRect(50, 69, 140, 229);

  // 문턱
  g.fill(43, 53, 42, 255);
  g.rect(35, 292, 170, 15);

  // 출구 표식
  g.noStroke();
  g.fill(160, 195, 169, 160);
  g.rect(cx - 42, 84, 84, 1);
  g.textAlign(g.CENTER, g.CENTER);
  g.textFont("sans-serif");
  g.textSize(21);
  g.textStyle(g.NORMAL);
  g.fill(183, 211, 190, 178);
  g.text("EXIT", cx, 116);
  g.textSize(9);
  g.fill(151, 181, 158, 115);
  g.text("출구", cx, 139);

  // 빛 입자
  g.fill(196, 224, 198, 120);
  g.ellipse(cx - 30, 194, 2, 2);
  g.ellipse(cx + 39, 219, 3, 3);
  g.ellipse(cx - 8, 246, 2, 2);
  g.ellipse(cx + 18, 168, 2, 2);
  return g;
}

function drawSprites(horizon, time) {
  const visible = [];

  if (!game.hasAmulet) {
    visible.push({
      x: amuletPos.x,
      y: amuletPos.y,
      type: "amulet",
      image: sprites.amulet,
      worldHeight: 0.55,
      alpha: 230,
      bob: Math.sin(time * 2.4) * 0.05
    });
  }
  visible.push({
    x: exitPos.x,
    y: exitPos.y,
    type: "exit",
    image: sprites.exit,
    worldHeight: 1.62,
    alpha: 240,
    bob: 0
  });

  for (const prop of WORLD_PROPS) {
    const image = prop.type === "lantern"
      ? sprites.lantern
      : prop.type === "chair"
        ? sprites.chair
        : sprites.cabinet;
    visible.push({
      x: prop.x,
      y: prop.y,
      type: prop.type,
      image,
      worldHeight: prop.worldHeight,
      alpha: prop.type === "lantern" ? 250 : 215,
      bob: prop.type === "lantern" ? Math.sin(time * 2.1 + prop.x) * 0.012 : 0
    });
  }

  // 귀신은 노래 중에도 폐가를 배회한다. 모습을 확인할 수 있다.
  visible.push({
    x: ghost.x,
    y: ghost.y,
    type: "ghost",
    image: sprites.ghost,
    worldHeight: 1.9,
    alpha: 235,
    bob: Math.sin(time * 1.35) * 0.065
  });

  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeLen = Math.tan(FOV / 2);
  const planeX = -dirY * planeLen;
  const planeY = dirX * planeLen;

  for (const s of visible) {
    s.dist = dist2D(player.x, player.y, s.x, s.y);
  }
  visible.sort((a, b) => b.dist - a.dist);

  for (const s of visible) {
    const relX = s.x - player.x;
    const relY = s.y - player.y;
    const invDet = 1 / (planeX * dirY - dirX * planeY);
    const transformX = invDet * (dirY * relX - dirX * relY);
    const transformY = invDet * (-planeY * relX + planeX * relY);
    if (transformY <= 0.08) continue;

    const img = s.image;
    const screenX = (width / 2) * (1 + transformX / transformY);
    let spriteH = (height * s.worldHeight) / transformY;
    const spriteW = spriteH * (img.width / img.height);
    if (spriteH > height * 8) continue;

    let swayX = 0;
    let swayY = 0;
    if (s.type === "ghost") {
      const near = clamp(1 - s.dist / 7, 0, 1);
      const twitch = Math.sin(time * 19.7) * Math.sin(time * 3.1) * near;
      swayX = Math.sin(time * 1.7 + s.x) * spriteW * 0.012;
      swayX += twitch * spriteW * 0.025;
      swayY = Math.sin(time * 2.3) * 3;
      spriteH *= 1 + Math.sin(time * 1.9) * 0.008;
    }

    let alpha = s.alpha;
    if (s.type === "ghost") {
      const flicker = 0.78 + 0.22 * Math.sin(time * 9.3 + s.x * 2.1);
      const closeBoost = clamp(1.15 - s.dist / 16, 0.45, 1);
      alpha = alpha * flicker * closeBoost;
      if (s.dist < 2.2) alpha = 255;
    }

    const screenXWithSway = screenX + swayX;
    const bottom = horizon + (height * 0.5) / transformY + s.bob * spriteH + swayY;
    const top = bottom - spriteH;
    const left = screenXWithSway - spriteW / 2;
    const startX = Math.max(0, Math.floor(left));
    const endX = Math.min(width, Math.ceil(left + spriteW));
    if (endX <= startX) continue;

    tint(255, alpha);
    for (let x = startX; x < endX; x += RAY_STEP) {
      const col = Math.floor(x / RAY_STEP);
      if (col < 0 || col >= zBuffer.length) continue;
      if (transformY >= zBuffer[col]) continue;
      const u = clamp((x - left) / spriteW, 0, 0.999);
      const sourceX = Math.floor(u * img.width);
      const sourceW = Math.max(1, (RAY_STEP / spriteW) * img.width);
      image(img, x, top, RAY_STEP + 1, spriteH, sourceX, 0, sourceW, img.height);
    }
    noTint();
  }
}

// ---------------------------------------------------------------------------
// HUD 갱신
// ---------------------------------------------------------------------------
function syncUI() {
  if (!game || !ui.hud) return;

  const playing = game.state === "playing";
  const low = player.breath < 30;
  const holding = keys.space && !game.holdLocked && playing;
  const silence = game.phase === PHASE.SILENCE;
  const ghostDist = dist2D(player.x, player.y, ghost.x, ghost.y);
  const stress = clamp(1 - player.breath / 30, 0, 1);
  const danger = clamp(1 - ghostDist / 7.5, 0, 1);
  const near = playing && ghostDist < 7.5;

  // 호흡 게이지
  const pct = clamp(player.breath, 0, MAX_BREATH);
  ui.breathFill.style.width = `${pct}%`;
  ui.breathFill.classList.toggle("is-low", low);
  ui.breathFill.classList.toggle("is-holding", holding);
  ui.breathValue.textContent = Math.round(pct).toString();
  ui.breathPanel.classList.toggle("is-low", low);
  ui.breathVignette.style.opacity = (0.26 + stress * 0.62).toFixed(3);
  ui.dangerVignette.style.opacity = (near ? danger * 0.52 : 0).toFixed(3);

  // 흔들림은 호흡이 바닥에 가까울 때만 HUD에도 적용한다.
  ui.hud.classList.toggle("is-shaking", playing && player.breath < 14);

  // 오브젝티브
  ui.objectiveText.textContent = game.hasAmulet
    ? "부적 조각을 지니고 출구로 돌아가세요."
    : "부적 조각을 찾아 출구로 돌아가세요.";
  ui.amuletState.textContent = game.hasAmulet ? "부적 조각 1 / 1" : "부적 조각 0 / 1";
  ui.amuletState.classList.toggle("has-amulet", game.hasAmulet);

  // 부적(또는 출구)의 방향을 화면 상단에 조용히 표시한다.
  const trackerTarget = game.hasAmulet ? exitPos : amuletPos;
  const trackerAngle = normAngle(
    Math.atan2(trackerTarget.y - player.y, trackerTarget.x - player.x) - player.angle
  );
  const trackerDistance = dist2D(player.x, player.y, trackerTarget.x, trackerTarget.y);
  ui.compassArrow.style.transform = `rotate(${(trackerAngle * 180 / Math.PI).toFixed(1)}deg)`;
  ui.compassLabel.textContent = game.hasAmulet ? "출구의 기척" : "부적의 기척";
  ui.compassText.textContent = trackerDistance < 1.1
    ? "바로 앞"
    : `${Math.max(1, Math.round(trackerDistance))} 걸음`;
  ui.amuletTracker.classList.toggle("is-exit", game.hasAmulet);

  // 페이즈 표시
  ui.phaseBadge.className = "phase-badge";
  ui.warningBanner.classList.remove("is-visible");

  if (game.phase === PHASE.SINGING) {
    if (game.warningShown) {
      ui.phaseBadge.classList.add("warning");
      ui.phaseLabel.textContent = "노래가 흔들린다";
      ui.phaseDetail.textContent = "곧 멈춥니다 · 숨을 참을 준비";
      ui.warningBanner.classList.add("is-visible");
    } else {
      ui.phaseBadge.classList.add("singing");
      ui.phaseLabel.textContent = "귀신의 노래";
      ui.phaseDetail.textContent = "움직여도 좋습니다 · 호흡 회복";
    }
  } else {
    ui.phaseBadge.classList.add("silence");
    ui.phaseLabel.textContent = "정적";
    ui.phaseDetail.textContent = "움직이지 말고 SPACE — 숨을 참아라";
  }

  const remain = Math.max(0, game.phaseDuration - game.phaseTime);
  ui.phaseTimer.textContent = playing ? `${Math.ceil(remain).toString().padStart(2, "0")}` : "";

  // 호흡 안내 문구
  if (game.holdLocked) {
    ui.breathStatus.textContent = "숨이 터졌다 · SPACE를 놓고 다시 호흡하세요";
    ui.holdHint.textContent = "강제 호흡 중";
  } else if (holding) {
    ui.breathStatus.textContent = silence
      ? "숨을 참는 중 · 발소리는 여전히 들립니다"
      : "숨을 참는 중 · 호흡이 줄어듭니다";
    ui.holdHint.textContent = "숨을 참는 중";
  } else if (silence) {
    ui.breathStatus.textContent = "숨소리가 새고 있습니다 · SPACE로 참으세요";
    ui.holdHint.textContent = "누르고 있으면 숨을 참습니다";
  } else {
    ui.breathStatus.textContent = "노래가 덮어 주는 동안 숨을 고르세요";
    ui.holdHint.textContent = "누르고 있으면 숨을 참습니다";
  }

  // 발소리 방향 표시
  if (near) {
    const pan = getGhostPan();
    const dir = pan < -0.16 ? "왼쪽" : pan > 0.16 ? "오른쪽" : "정면";
    ui.dangerDir.textContent = dir;
    ui.dangerDist.textContent = Math.max(1, Math.round(ghostDist)).toString();
    ui.dangerIndicator.classList.add("is-visible");
    ui.dangerArrow.classList.toggle("is-hot", pan < -0.16);
    ui.dangerArrow2.classList.toggle("is-hot", pan > 0.16);
  } else {
    ui.dangerIndicator.classList.remove("is-visible");
    ui.dangerArrow.classList.remove("is-hot");
    ui.dangerArrow2.classList.remove("is-hot");
  }
}

function showToast(text, duration = 2600) {
  if (!game) return;
  game.toastText = text;
  game.toastTimer = duration / 1000;
  ui.toast.textContent = text;
  ui.toast.classList.add("is-visible");
}
