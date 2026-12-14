// pose.js — ml5.js MoveNet(멀티포즈)으로 두 사람의 몸동작을 읽는 입력 장치
//
// 카메라/모델은 선택 사항이다. 준비되지 않아도 키보드로 끝까지 플레이할 수 있다.
//   · 화면 기준 왼쪽 사람 = P1, 오른쪽 사람 = P2
//   · 몸을 좌우로 기울이면 그 방향으로 이동한다. (처음 잡힌 자세를 기준점으로 삼는다)
//   · 왼손/오른손을 어깨 위로 들면 그 방향으로 숟가락을 휘두른다.
//
// 카메라 권한은 시작 버튼을 누른 뒤(사용자 제스처)에만 요청한다.

const POSE_OPTIONS = {
  modelType: "MULTIPOSE_LIGHTNING",
  flipped: false,
  enableSmoothing: true,
  minPoseScore: 0.2,
  multiPoseMaxDimension: 320,
  enableTracking: true,
  trackerType: "boundingBox",
  trackerConfig: { maxTracks: 2 },
};

const POSE_FRESH_MS = 700; // 이 시간 안에 자세가 잡혔으면 "인식 중"
const POSE_DROP_MS = 2200; // 이만큼 사라지면 기준 자세를 다시 잡는다
const LEAN_DEADZONE = 0.12;
const LEAN_SPAN = 0.2; // 화면 폭의 20%를 기울임 최대로 본다
const ARM_COOLDOWN_MS = 620;
const CAMERA_TIMEOUT_MS = 9000;

function makeTrack() {
  return {
    bodyX: null,
    neutralX: null,
    axis: 0,
    arm: { left: false, right: false },
    lastSwing: { left: -99999, right: -99999 },
    lastSeen: -99999,
  };
}

class PoseInput {
  constructor() {
    this.video = null;
    this.bodyPose = null;

    this.poses = [];
    this.preview = []; // [{ pose, player }]

    this.tracks = { p1: makeTrack(), p2: makeTrack() };
    this.swingQueue = [];

    this.cameraRequested = false;
    this.cameraReady = false;
    this.cameraFailed = false;
    this.modelReady = false;
    this.modelFailed = false;
    this.detecting = false;
    this.error = null;
    this.startedAt = 0;
  }

  init() {
    this.startedAt = millis();
    this.loadModel();
  }

  loadModel() {
    if (typeof ml5 === "undefined") {
      this.modelFailed = true;
      console.warn("[pose] ml5.js를 찾을 수 없습니다.");
      return;
    }

    try {
      // MoveNet 멀티포즈. 가중치는 최초 1회 네트워크에서 내려받는다.
      this.bodyPose = ml5.bodyPose("MoveNet", POSE_OPTIONS);
    } catch (err) {
      this.modelFailed = true;
      this.error = err;
      console.warn("[pose] 포즈 모델 생성 실패", err);
      return;
    }

    const ready =
      this.bodyPose && this.bodyPose.ready && typeof this.bodyPose.ready.then === "function"
        ? this.bodyPose.ready
        : Promise.resolve(this.bodyPose);

    ready
      .then(() => {
        this.modelReady = true;
        this.tryStartDetection();
      })
      .catch((err) => {
        this.modelFailed = true;
        this.error = err;
        console.warn("[pose] 포즈 모델 로딩 실패", err);
      });
  }

  enableCamera() {
    if (this.cameraRequested) return;
    this.cameraRequested = true;

    try {
      if (typeof createCapture !== "function") throw new Error("p5 createCapture 없음");
      const video = createCapture(VIDEO);
      video.size(320, 240);
      video.hide();
      if (video.elt) {
        video.elt.setAttribute("playsinline", "");
        video.elt.muted = true;
      }
      this.video = video;
    } catch (err) {
      this.cameraFailed = true;
      this.error = err;
      console.warn("[pose] 카메라를 열 수 없습니다.", err);
    }

    setTimeout(() => {
      if (!this.cameraReady) this.cameraFailed = true;
    }, CAMERA_TIMEOUT_MS);
  }

  tryStartDetection() {
    if (this.detecting || !this.modelReady || !this.cameraReady) return;
    if (!this.bodyPose || typeof this.bodyPose.detectStart !== "function") return;

    try {
      this.bodyPose.detectStart(this.video, (results) => this.onResults(results));
      this.detecting = true;
    } catch (err) {
      this.modelFailed = true;
      this.error = err;
      console.warn("[pose] 포즈 검출 시작 실패", err);
    }
  }

  onResults(results) {
    let poses = [];
    if (Array.isArray(results)) poses = results;
    else if (results && results.keypoints) poses = [results];
    else if (results && Array.isArray(results.poses)) poses = results.poses;

    const vw = this.videoWidth();
    const infos = [];
    for (const pose of poses) {
      if (!pose) continue;
      const score = pose.poseScore === undefined || pose.poseScore === null ? 1 : pose.poseScore;
      if (score < 0.15) continue;

      const kp = toKeypointMap(pose);
      const center = bodyCenter(kp);
      if (!center) continue;

      infos.push({ pose, kp, x: vw - center.x }); // selfie(거울) 기준
    }

    infos.sort((a, b) => a.x - b.x);

    // 화면 기준 왼쪽 사람 = P1, 오른쪽 사람 = P2
    const assigned = { p1: null, p2: null };
    if (infos.length >= 2) {
      assigned.p1 = infos[0];
      assigned.p2 = infos[1];
    } else if (infos.length === 1) {
      assigned[infos[0].x < vw / 2 ? "p1" : "p2"] = infos[0];
    }

    this.poses = infos.map((i) => i.pose);
    this.preview = [];

    const now = millis();
    for (const id of ["p1", "p2"]) {
      const info = assigned[id];
      const tr = this.tracks[id];

      if (!info) {
        tr.arm.left = false;
        tr.arm.right = false;
        continue;
      }

      tr.bodyX = info.x;
      tr.lastSeen = now;

      if (tr.neutralX === null && typeof game !== "undefined" && game && game.state === "playing") {
        tr.neutralX = info.x;
      }

      this.readRaisedHands(id, info.kp);
      this.preview.push({ pose: info.pose, player: id });
    }
  }

  readRaisedHands(playerId, kp) {
    if (typeof game === "undefined" || !game || game.state !== "playing") {
      const tr = this.tracks[playerId];
      tr.arm.left = false;
      tr.arm.right = false;
      return;
    }

    const tr = this.tracks[playerId];
    const ls = kp.left_shoulder;
    const rs = kp.right_shoulder;
    const armWidth = Math.max(18, ls && rs ? dist(ls.x, ls.y, rs.x, rs.y) : 40);

    for (const side of ["left", "right"]) {
      const shoulder = kp[`${side}_shoulder`];
      const wrist = kp[`${side}_wrist`];
      const raised =
        conf(shoulder) > 0.25 &&
        conf(wrist) > 0.25 &&
        wrist.y < shoulder.y - Math.max(14, armWidth * 0.55);

      if (raised && !tr.arm[side]) {
        const now = millis();
        if (now - tr.lastSwing[side] > ARM_COOLDOWN_MS) {
          tr.lastSwing[side] = now;
          this.swingQueue.push({ player: playerId, side });
          if (this.swingQueue.length > 4) this.swingQueue.shift();
        }
      }
      tr.arm[side] = raised;
    }
  }

  update() {
    if (this.video && !this.cameraReady) {
      const el = this.video.elt;
      if (el && el.readyState >= 2 && el.videoWidth > 0) {
        this.cameraReady = true;
        this.cameraFailed = false;
      }
    }
    this.tryStartDetection();

    // 자세가 오래 끊기면 기준점을 다시 잡게 한다.
    for (const id of ["p1", "p2"]) {
      if (this.tracks[id].neutralX !== null && millis() - this.tracks[id].lastSeen > POSE_DROP_MS) {
        this.tracks[id].neutralX = null;
      }
    }
  }

  trackAge(playerId) {
    return millis() - this.tracks[playerId].lastSeen;
  }

  poseFresh(playerId) {
    return (
      this.cameraReady &&
      this.modelReady &&
      this.trackAge(playerId) < POSE_FRESH_MS &&
      this.tracks[playerId].bodyX !== null
    );
  }

  // -1(왼쪽) ~ +1(오른쪽)
  leanAxis(playerId, dt = 16) {
    const tr = this.tracks[playerId];

    if (!this.poseFresh(playerId) || tr.neutralX === null) {
      tr.axis += (0 - tr.axis) * Math.min(1, dt / 120);
      if (Math.abs(tr.axis) < 0.01) tr.axis = 0;
      return tr.axis;
    }

    const span = Math.max(36, this.videoWidth() * LEAN_SPAN);
    let raw = (tr.bodyX - tr.neutralX) / span;
    raw = clampN(raw, -1, 1);

    const mag = Math.abs(raw);
    const shaped = mag < LEAN_DEADZONE ? 0 : Math.sign(raw) * ((mag - LEAN_DEADZONE) / (1 - LEAN_DEADZONE));

    tr.axis += (shaped - tr.axis) * Math.min(1, dt / 110);
    return tr.axis;
  }

  takeSwings() {
    const out = this.swingQueue.slice();
    this.swingQueue.length = 0;
    return out;
  }

  resetForRun() {
    this.tracks = { p1: makeTrack(), p2: makeTrack() };
    this.preview = [];
    this.swingQueue.length = 0;
  }

  visibleCount() {
    let n = 0;
    if (this.poseFresh("p1")) n++;
    if (this.poseFresh("p2")) n++;
    return n;
  }

  videoWidth() {
    const el = this.video && this.video.elt;
    return el && el.videoWidth ? el.videoWidth : 320;
  }

  videoHeight() {
    const el = this.video && this.video.elt;
    return el && el.videoHeight ? el.videoHeight : 240;
  }

  statusLabel() {
    if (this.modelFailed) return "몸동작 인식 불가 · 키보드로 플레이";
    if (!this.cameraRequested) return "시작하면 웹캠을 켭니다";
    if (this.cameraFailed) return "카메라 없음 · 키보드로 플레이";
    if (!this.cameraReady) return "카메라 여는 중…";
    if (!this.modelReady) return "몸동작 모델 불러오는 중…";
    if (!this.detecting) return "몸동작 인식 시작 중…";

    const n = this.visibleCount();
    if (n >= 2) return "두 사람 인식 중 · 기울여 이동, 손 들면 휘두르기";
    if (n === 1) return "한 명 인식 중 · 두 사람이 나란히 서 주세요";
    return "몸을 화면 안에 보여주세요";
  }

  statusReady() {
    return this.cameraReady && this.modelReady && this.detecting;
  }
}

function conf(point) {
  if (!point) return 0;
  if (point.confidence === undefined || point.confidence === null) return 1;
  return point.confidence;
}

function bodyCenter(kp) {
  const ls = kp.left_shoulder;
  const rs = kp.right_shoulder;
  if (conf(ls) > 0.25 && conf(rs) > 0.25) {
    return { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
  }

  const lh = kp.left_hip;
  const rh = kp.right_hip;
  if (conf(lh) > 0.25 && conf(rh) > 0.25) {
    return { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 };
  }

  const nose = kp.nose;
  if (conf(nose) > 0.25) return { x: nose.x, y: nose.y };
  return null;
}

function toKeypointMap(pose) {
  const map = {};
  if (pose && Array.isArray(pose.keypoints)) {
    for (const k of pose.keypoints) {
      if (k && k.name) map[k.name] = k;
    }
  }
  const names = [
    "nose",
    "left_shoulder", "right_shoulder",
    "left_elbow", "right_elbow",
    "left_wrist", "right_wrist",
    "left_hip", "right_hip",
    "left_knee", "right_knee",
    "left_ankle", "right_ankle",
  ];
  for (const n of names) {
    if (!map[n] && pose && pose[n]) map[n] = pose[n];
  }
  return map;
}
