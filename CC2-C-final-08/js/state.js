/* 게임 진행 상태와 과목 메타데이터 */

const STORAGE_KEY = "grade12_state_v1";

const COURSES = [
  {
    id: "jegi",
    major: "공연학부 · 무용전공",
    className: "발끝의 리듬",
    game: "제기차기",
    prof: "박리듬",
    model: "body",
    color: "#d1462f",
    instruction:
      "카운트다운이 끝나는 순간, 발을 들어올리세요. 발이 화면에 보여야 합니다. 5번의 기회, 성공 1회당 1학점.",
    introLine: "\"발끝은 입보다 정직하다. 5번의 기회, 실패하면 1학점씩 날아가.\"",
    successLine: "\"합격. 발끝에 혼이 있군.\"",
    failLine: "\"박자 놓쳤어. 1학점 차감.\"",
  },
  {
    id: "biseok",
    major: "디자인학부 · 사진전공",
    className: "찰나의 조준",
    game: "비석치기",
    prof: "한순간",
    model: "hand",
    color: "#2b5f8f",
    instruction:
      "화면에 나타나는 표적을 향해 손을 천천히 이동한 뒤, 표적에서 스윙하세요. 헛스윙은 기회 1회 차감. 5번의 기회, 성공 1회당 1학점.",
    introLine: "\"5번의 셔터, 3번의 명작. 나머지는 휴지통.\"",
    successLine: "\"빛이 네 편이었어.\"",
    failLine: "\"초점이 나갔어. 휴지통.\"",
  },
  {
    id: "yut",
    major: "커뮤니케이션학부 · 예술경영전공",
    className: "우연의 경영",
    game: "윷놀이",
    prof: "윤판",
    model: "hand",
    color: "#1e6b4e",
    instruction:
      "손을 아래에서 위로 쓸어 올려 윷을 던지세요. 제시된 값이 나오면 성공. 한 기회당 최대 3번 던질 수 있습니다.",
    introLine: "\"운도 포트폴리오야. 5번의 기회, 잘 관리해봐.\"",
    successLine: "\"넌 운을 경영했어.\"",
    failLine: "\"운이 널 경영했네.\"",
  },
  {
    id: "alkkagi",
    major: "영상학부 · 디지털아트전공",
    className: "충돌의 미학",
    game: "알까기",
    prof: "프레임",
    model: "body",
    color: "#6b4c9a",
    instruction:
      "고개를 좌우로 돌려 조준하세요. 2초 뒤 자동 발사. 상대 알을 맞히면 1학점, 5번의 기회.",
    introLine: "\"1프레임의 충돌! 5번의 발사! 이게 예술이야!\"",
    successLine: "\"완벽한 충돌! 이 장면은 기억할게요!\"",
    failLine: "\"빗나갔어요. 충돌이... 부드러웠어요.\"",
  },
];

function courseById(id) {
  return COURSES.find((course) => course.id === id);
}

function freshCourseState() {
  const courses = {};
  for (const course of COURSES) {
    courses[course.id] = { done: false, successes: 0 };
  }
  return courses;
}

function defaultState(name) {
  return {
    playerName: name || "김학점",
    courses: freshCourseState(),
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const base = defaultState(parsed.playerName);
    for (const course of COURSES) {
      const saved = parsed.courses && parsed.courses[course.id];
      if (saved) {
        base.courses[course.id] = {
          done: Boolean(saved.done),
          successes: Math.max(0, Math.min(5, Number(saved.successes) || 0)),
        };
      }
    }
    return base;
  } catch (error) {
    console.warn("저장된 기록을 읽지 못했습니다.", error);
    return defaultState();
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("기록 저장에 실패했습니다.", error);
  }
}

function resetState(name) {
  return defaultState(name);
}

function totalCredits(state) {
  return COURSES.reduce((sum, course) => sum + (state.courses[course.id]?.successes || 0), 0);
}

function completedCount(state) {
  return COURSES.filter((course) => state.courses[course.id]?.done).length;
}

function remainingMaxCredits(state) {
  return COURSES.reduce((sum, course) => {
    const info = state.courses[course.id];
    return sum + (info?.done ? 0 : 5 - (info?.successes || 0));
  }, 0);
}

function hasProgress(state) {
  return completedCount(state) > 0 || totalCredits(state) > 0;
}
