// 「떡 하나 주면 안 잡아먹지」 카드 짝 맞추기 (2인용 핫시트)
// 규칙: 두 사람이 번갈아 카드 2장을 뒤집는다.
//       같은 떡이면 획득(2장) + 한 번 더, 다르면 다시 뒤집고 상대 턴.
//       카드를 5개 이상 먼저 모으면 승리.

const WIN_TARGET = 5;

const TYPES = [
  { key: "songpyeon",  name: "송편",   emoji: "🟢" },
  { key: "baekseolgi", name: "백설기", emoji: "⚪" },
  { key: "injeolmi",   name: "인절미", emoji: "🟤" },
  { key: "sirutteok",  name: "시루떡", emoji: "🔴" },
  { key: "yaksik",     name: "약식",   emoji: "🟡" },
];

const TIGER_LINES = [
  "떡 하나 주면 안 잡아먹지!",
  "떡 하나만... 안 잡아먹지?",
  "어흥! 떡 하나 주면 안 잡아먹지!",
  "떡 하나 주면 안 잡아먹지~",
];

const PLAYER_COLORS = ["#3b82f6", "#ef4444"];

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const quoteEl = document.getElementById("tiger-quote");
const overlayEl = document.getElementById("overlay");
const winnerTextEl = document.getElementById("winner-text");

let deck = [];
let firstCard = null;
let secondCard = null;
let lock = false;
let currentPlayer = 0;
let scores = [0, 0];
let gameOver = false;

// Fisher-Yates 셔플
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDeck() {
  const cards = [];
  let id = 0;
  for (const type of TYPES) {
    for (let i = 0; i < 2; i++) {
      cards.push({ id: id++, type });
    }
  }
  return shuffle(cards);
}

function renderBoard() {
  boardEl.innerHTML = "";
  for (const card of deck) {
    const btn = document.createElement("button");
    btn.className = "card";
    btn.type = "button";
    btn.dataset.id = String(card.id);
    btn.dataset.type = card.type.key;
    btn.setAttribute("aria-label", "뒤집힌 떡 카드");

    btn.innerHTML = `
      <div class="card-inner">
        <div class="card-face card-back">🍡</div>
        <div class="card-face card-front">
          <span class="emoji">${card.type.emoji}</span>
          <span class="name">${card.type.name}</span>
        </div>
      </div>`;

    btn.addEventListener("click", () => onCardClick(btn));
    boardEl.appendChild(btn);
  }
}

function onCardClick(btn) {
  if (lock || gameOver) return;
  if (btn.dataset.matched === "1") return;
  if (btn.classList.contains("flipped")) return;

  btn.classList.add("flipped");
  btn.setAttribute("aria-label", "뒤집힌 떡 카드");

  if (!firstCard) {
    firstCard = btn;
    sayTigerLine();
    setStatus(`플레이어 ${currentPlayer + 1}, 한 장 더!`);
    return;
  }

  secondCard = btn;
  lock = true;
  evaluate();
}

function evaluate() {
  const same = firstCard.dataset.type === secondCard.dataset.type;

  if (same) {
    // 짝 성공
    const taken = [firstCard, secondCard];
    for (const c of taken) {
      c.dataset.matched = "1";
      c.classList.add("matched");
      c.style.setProperty("--ring", PLAYER_COLORS[currentPlayer]);
      c.setAttribute("aria-label", "획득한 떡 카드");
    }
    scores[currentPlayer] += 2;
    updateScores();

    if (scores[currentPlayer] >= WIN_TARGET) {
      endGame(currentPlayer);
      return;
    }

    setStatus(`짝! 플레이어 ${currentPlayer + 1}의 떡 카드 2개 획득 — 한 번 더!`);
    resetTurn(true);
    return;
  }

  // 불일치
  setStatus("다른 떡이야! 다시 뒤집힙니다...");
  const a = firstCard;
  const b = secondCard;
  lock = true;
  setTimeout(() => {
    a.classList.remove("flipped");
    b.classList.remove("flipped");
    resetTurn(false);
    switchPlayer();
  }, 950);
}

// 다음 턴 준비. keepTurn=true 면 같은 사람이 한 번 더.
function resetTurn(keepTurn) {
  firstCard = null;
  secondCard = null;
  lock = false;
  if (keepTurn) {
    updateTurnUI();
  }
}

function switchPlayer() {
  currentPlayer = 1 - currentPlayer;
  updateTurnUI();
  setStatus(`플레이어 ${currentPlayer + 1} 차례입니다`);
}

function updateTurnUI() {
  for (let i = 0; i < 2; i++) {
    document
      .getElementById(`player-${i}`)
      .classList.toggle("active", i === currentPlayer && !gameOver);
  }
}

function updateScores() {
  for (let i = 0; i < 2; i++) {
    document.getElementById(`score-${i}`).textContent = String(scores[i]);
    const pct = Math.min(100, (scores[i] / WIN_TARGET) * 100);
    document.getElementById(`fill-${i}`).style.width = pct + "%";
  }
}

function setStatus(msg) {
  statusEl.textContent = msg;
}

function sayTigerLine() {
  quoteEl.textContent = TIGER_LINES[Math.floor(Math.random() * TIGER_LINES.length)];
  quoteEl.classList.add("pop");
  setTimeout(() => quoteEl.classList.remove("pop"), 160);
}

function endGame(winner) {
  gameOver = true;
  lock = true;
  updateTurnUI();
  winnerTextEl.textContent = `플레이어 ${winner + 1} 승리!`;
  overlayEl.hidden = false;
  setStatus(`플레이어 ${winner + 1} 승리!`);
}

function newGame() {
  deck = buildDeck();
  firstCard = null;
  secondCard = null;
  lock = false;
  currentPlayer = 0;
  scores = [0, 0];
  gameOver = false;
  overlayEl.hidden = true;
  quoteEl.textContent = "떡 하나 주면 안 잡아먹지!";
  renderBoard();
  updateScores();
  updateTurnUI();
  setStatus("플레이어 1 차례입니다");
}

document.getElementById("restart").addEventListener("click", newGame);
document.getElementById("again").addEventListener("click", newGame);

newGame();
