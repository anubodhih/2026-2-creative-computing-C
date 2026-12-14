/* =========================================================
   두 개의 미래 — 공통 설정
   ========================================================= */

const BASE_W = 1200;
const BASE_H = 820;

const BOARD_N = 5;
const ROUNDS = 5;
const TURN_MS = 15000;

/* 지형: 같은 땅이 역할에 따라 다른 가치를 가진다. */
const TERRAIN = {
  D: { key: "D", name: "구도심", dev: 4, eco: 0, bg: "#E8DFD3", ink: "#7B6754", note: "재개발의 핵심" },
  V: { key: "V", name: "공터",   dev: 3, eco: 1, bg: "#F1E5C8", ink: "#A47B42", note: "개발이 쉬운 땅" },
  A: { key: "A", name: "농지",   dev: 2, eco: 2, bg: "#E5E8C8", ink: "#808A43", note: "가장 치열한 경합" },
  F: { key: "F", name: "숲",     dev: 1, eco: 3, bg: "#CFE2CB", ink: "#3F7B50", note: "보전의 뼈대" },
  W: { key: "W", name: "습지",   dev: 0, eco: 4, bg: "#CBE1E8", ink: "#3C7F96", note: "개발자에겐 0점" }
};

/* 5×5 추천 배치. P1은 좌상단 구도심, P2는 우하단 습지에서 시작. */
const MAP_ROWS = [
  "DDVAW",
  "DVAFW",
  "VAAFV",
  "DDFFW",
  "VAFWW"
];

const PLAYERS = {
  1: {
    id: 1,
    role: "dev",
    name: "도시 개발자",
    short: "개발자",
    tagline: "짓고, 넓히고, 다시 개발한다",
    color: "#C2611E",
    dark: "#7C3A12",
    light: "#F1CFAF",
    soft: "#FBEDE0",
    pieceLabel: "개발"
  },
  2: {
    id: 2,
    role: "eco",
    name: "환경 보호자",
    short: "보호자",
    tagline: "잇고, 지키고, 다시 피어난다",
    color: "#1F7A5C",
    dark: "#0D4937",
    light: "#C4E6D6",
    soft: "#E8F5EF",
    pieceLabel: "보전"
  }
};

const DIRS = [
  { dx: 1,  dy: 0,  glyph: "→", name: "가로" },
  { dx: 0,  dy: 1,  glyph: "↓", name: "세로" },
  { dx: -1, dy: 0,  glyph: "←", name: "가로" },
  { dx: 0,  dy: -1, glyph: "↑", name: "세로" }
];

/* 엔딩 구역 이름 */
const STORY_NAMES = {
  dev: {
    D: ["구도심 재개발 지구", "옛 시장 빌딩 숲", "중앙 업무 지구"],
    V: ["신시가지 업무 지구", "중앙 상업 블록", "역세권 개발 지구"],
    A: ["주거 단지", "택지 개발 지구", "가든 시티"],
    F: ["산업 단지", "물류 센터", "외곽 개발 지구"],
    W: ["매립 산업 부지", "수변 개발 지구", "강변 고층 단지"]
  },
  eco: {
    D: ["역사 문화 지구", "옛 골목 정원", "보존 골목"],
    V: ["틈새 정원", "주민 쉼터", "마을 마당"],
    A: ["도시 농업 텃밭", "녹색 완충지", "주말 농장"],
    F: ["마을 숲", "도시 생태 통로", "숲속 산책로"],
    W: ["철새 습지 보호구역", "갈대 수변 공원", "생태 습지"]
  }
};

const GRADES = {
  S: {
    label: "S",
    color: "#B8860B",
    desc: "개발과 보전이 서로의 자리에 뿌리내린, 드문 마을.",
    closing: "두 미래는 같은 땅에서 서로를 지우지 않고 자랐다."
  },
  A: {
    label: "A",
    color: "#1F7A5C",
    desc: "경계가 길게 이어진, 대화하는 마을.",
    closing: "경계는 길게 이어졌고, 대화는 계속되고 있다."
  },
  B: {
    label: "B",
    color: "#B5651D",
    desc: "한쪽의 목소리가 조금 더 큰 마을.",
    closing: "한쪽의 목소리가 조금 더 크지만, 경계는 아직 열려 있다."
  },
  C: {
    label: "C",
    color: "#A23B3B",
    desc: "한 미래가 다른 미래를 밀어낸, 긴장의 마을.",
    closing: "한 미래가 다른 미래를 밀어냈지만, 땅은 모든 것을 기억한다."
  }
};

/* 팔레트 */
const PAL = {
  paper: "#F4EFE5",
  paperDeep: "#EDE5D6",
  card: "#FFFDF8",
  ink: "#2B2521",
  inkSoft: "#5F554C",
  muted: "#8A7D70",
  line: "#DED2C0",
  lineSoft: "#E9E0D1",
  shadow: "rgba(43,37,33,0.18)",
  danger: "#B23A32",
  gold: "#B8860B"
};
