// 장애물 정의와 레이스 전체에 동일하게 적용되는 장애물 패턴 생성.
const VIEW_METERS = 48;
const LANE_POSITIONS = [0.2, 0.5, 0.8];

const OBSTACLE_TYPES = {
  stump: {
    label: "나무 그루터기",
    size: 54,
    slow: 1.0,
    weight: 0,
  },
  rock: {
    label: "바위",
    size: 50,
    slow: 1.1,
    weight: 1,
  },
  mud: {
    label: "진흙 웅덩이",
    size: 66,
    slow: 2.2,
    weight: 2,
  },
  log: {
    label: "쓰러진 나무",
    size: 62,
    slow: 1.3,
    weight: 3,
  },
};

class Obstacle {
  constructor(distance, lane, type) {
    this.distance = distance;
    this.lane = lane;
    this.type = type;
    this.resolved = false;
    this.hit = false;
  }

  clone() {
    return new Obstacle(this.distance, this.lane, this.type);
  }
}

// 시드 기반 난수로 같은 레이스의 양쪽 트랙에 완전히 동일한 패턴을 만든다.
function mulberry32(seed) {
  let state = seed >>> 0;
  return function () {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateObstaclePattern(seed, raceLength) {
  const random = mulberry32(seed);
  const obstacles = [];
  let distance = 28;

  while (distance < raceLength - 12) {
    const lane = Math.floor(random() * LANE_POSITIONS.length);
    const roll = random();
    let type = "stump";
    if (roll >= 0.32 && roll < 0.58) type = "rock";
    else if (roll >= 0.58 && roll < 0.82) type = "mud";
    else if (roll >= 0.82) type = "log";

    obstacles.push(new Obstacle(distance, lane, type));

    // 거리가 늘어날수록 장애물 간격이 줄어든다 (난이도 상승).
    const progress = distance / raceLength;
    const baseGap = 35 - progress * 18; // 35m -> 17m
    const jitter = random() * 10 - 5;
    distance += Math.max(14, baseGap + jitter);
  }

  return obstacles;
}
