/* =========================================================
   두 개의 미래 — 마을 연대기 생성
   ========================================================= */

function quadrantLabel(cx, cy) {
  const left = cx < 2;
  const right = cx > 2;
  const top = cy < 2;
  const bottom = cy > 2;

  if (left && top) return "서북쪽";
  if (right && top) return "동북쪽";
  if (left && bottom) return "서남쪽";
  if (right && bottom) return "동남쪽";
  return "중앙";
}

function pickDistrictName(role, terrain) {
  const list = (STORY_NAMES[role] && STORY_NAMES[role][terrain]) || ["이름 없는 구역"];
  return list[Math.floor(Math.random() * list.length)];
}

// 받침 유무에 따라 주격 조사를 고른다. (지구 → 가, 공원 → 이)
function subjectParticle(word) {
  if (!word || !word.length) return "가";
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return "가";
  return (code - 0xac00) % 28 === 0 ? "가" : "이";
}

function dominantTerrainOfFlips(flips) {
  const counts = {};
  for (const f of flips) counts[f.cell.terrain] = (counts[f.cell.terrain] || 0) + 1;

  let dominant = "A";
  let dn = -1;
  for (const [t, n] of Object.entries(counts)) {
    if (n > dn) {
      dominant = t;
      dn = n;
    }
  }
  return dominant;
}

function buildStory(board, outcome) {
  const g1 = board.groups(1);
  const g2 = board.groups(2);
  const d1 = g1[0];
  const d2 = g2[0];

  const name1 = d1 ? pickDistrictName("dev", d1.dominant) : "개발 구역";
  const name2 = d2 ? pickDistrictName("eco", d2.dominant) : "보전 구역";
  const q1 = d1 ? quadrantLabel(d1.cx, d1.cy) : "한쪽";
  const q2 = d2 ? quadrantLabel(d2.cx, d2.cy) : "다른 쪽";

  const lines = [];
  lines.push(
    `${q1}에는 ${name1}${subjectParticle(name1)}, ` +
    `${q2}에는 ${name2}${subjectParticle(name2)} 들어섰다.`
  );

  let bestEvent = null;
  for (const ev of board.placeLog) {
    if (!ev.flips.length) continue;
    if (!bestEvent || ev.flips.length > bestEvent.flips.length) bestEvent = ev;
  }

  if (bestEvent) {
    const victim = bestEvent.flips[0].from;
    const terrain = dominantTerrainOfFlips(bestEvent.flips);
    const terrainName = TERRAIN[terrain] ? TERRAIN[terrain].name : "땅";
    lines.push(
      `${bestEvent.round}라운드, ${PLAYERS[victim].short}의 ${terrainName} ${bestEvent.flips.length}칸이 ` +
      `${PLAYERS[bestEvent.player].short}의 손에 넘어갔다.`
    );
  } else {
    lines.push("이번 판은 뒤집힘 없이, 두 미래가 각자의 자리에서 자랐다.");
  }

  const s1 = outcome.s1;
  const s2 = outcome.s2;
  const co = outcome.co;

  const balanceText =
    s1.tiles > s2.tiles
      ? "개발 쪽에 기울었고"
      : s2.tiles > s1.tiles
        ? "보전 쪽에 기울었고"
        : "팽팽하게 맞섰고";

  const contactText =
    co.contact > 0
      ? `경계에는 ${co.contact}개의 초록과 회색 칸이 맞닿아 있다.`
      : "경계에는 아직 초록과 회색이 닿지 않았다.";

  lines.push(`마을은 ${s1.tiles}대${s2.tiles}로 ${balanceText}, ${contactText}`);

  const grade = GRADES[co.grade] || GRADES.C;
  lines.push(grade.closing);

  return lines;
}

if (typeof globalThis !== "undefined") globalThis.buildStory = buildStory;
