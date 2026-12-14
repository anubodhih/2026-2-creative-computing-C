// =============================================================
// 승자의 정원 - 게임 설정값
// 플레이 테스트에서 수치를 쉽게 조정할 수 있도록 한곳에 모았습니다.
// =============================================================

const GAME_CONFIG = {
  canvas: { width: 1280, height: 720 },

  time: {
    totalSec: 240,      // 제한 시간 (4분)
    warnSec: 30         // 타이머 경고 색으로 바뀌는 시점
  },

  round: {
    countdownMs: 3000,  // 가위 / 바위 / 보 카운트다운
    captureMs: 1400,    // 입력을 받는 구간
    resultMs: 2500      // 승패 결과 표시
  },

  growth: {
    seedsPerWin: 1,     // 승리 시 씨앗
    growthPerWin: 1,    // 승리 시 성장 포인트
    maxPlants: 56       // 정원 한쪽의 최대 식물 수(성능 보호)
  },

  sharing: {
    everyDecisiveRounds: 3, // 승패가 갈린 라운드 몇 번마다 나눔 단계를 열지
    minElapsedSec: 30,      // 나눔 단계가 처음 열리는 최소 경과 시간
    minSeeds: 1,            // 나눔 선택을 받으려면 필요한 최소 씨앗
    seedsPerShare: 1,       // 한 번에 건네는 씨앗 수
    growthPerSeed: 1,       // 씨앗 1개가 상대 땅에 주는 성장
    durationMs: 9000,       // 나눔 선택 제한 시간
    requiredShares: 4,      // 숲 완성에 필요한 누적 나눔 씨앗 수
    vitalityRestore: 0.55   // 나눔 시 승자 땅의 생기 회복량
  },

  sandstorm: {
    gapThreshold: 3,        // 두 땅 성장 격차가 이 이상이면 모래바람
    vitalityLossPerSec: 0.07,
    minVitality: 0.2
  },

  success: {
    minGrowthPerSide: 8,    // 성공을 위한 각 땅의 최소 성장
    maxGap: 7               // 성공을 위한 최대 성장 격차
  },

  forest: {
    capBeforeSuccess: 0.85  // 나눔/성공 전에는 완성도가 이 이상 오르지 않음
  },

  // 시간 흐름에 따라 순차적으로 보여줄 서사 문구
  story: [
    { atSec: 55,  text: "당신의 땅은 점점 풍요로워지고 있습니다." },
    { atSec: 90,  text: "하지만 숲은 아직 완성되지 않았습니다." },
    { atSec: 125, text: "한 사람의 풍요만으로 숲을 만들 수 있을까요?" }
  ]
};
