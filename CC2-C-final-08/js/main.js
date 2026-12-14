/* 메인 — 화면 상태 머신, 수업 진행, 엔딩 */

(function () {
  const DEFAULT_NAME = "김학점";
  const W = 800;
  const H = 600;
  const ctx = document.getElementById("game-canvas").getContext("2d");

  let state = loadState();
  let currentCourse = null;
  let currentGame = null;
  let gameRAF = null;
  let lastFrame = 0;
  let roundResults = [];
  let prologueIndex = 0;
  let launching = false;
  let launchToken = 0;

  const PROLOGUE = [
    { speaker: "나", text: "졸업까지 남은 학점, 12." },
    {
      speaker: "나",
      text: "3년 동안 전공을 네 번 갈아탔다. 무용, 사진, 예술경영, 디지털아트.",
    },
    {
      speaker: "교무처",
      text: "지하 4층에 '전통놀이 연구실'이 있습니다. 거기서 놀이로 학점을 준대요.",
    },
    { speaker: "나", text: "그게 되나요?" },
    {
      speaker: "교무처",
      text: "원래는 안 됩니다. 근데 그분들이... 아주 오래전부터 거기 계셔서요.",
    },
    {
      speaker: "박리듬",
      text: "5번의 기회. 성공하면 1학점. 12학점을 채우면 졸업이다.",
    },
    { speaker: "나", text: "과연 나는 졸업할 수 있을까..?" },
  ];

  const $ = (id) => document.getElementById(id);

  /* ---------- 타이틀 ---------- */

  function initTitle() {
    $("player-name").value = state.playerName || DEFAULT_NAME;
    const progress = hasProgress(state);
    $("btn-start").textContent = progress ? "새로 시작" : "입학하기";
    $("btn-continue").classList.toggle("hidden", !progress);
  }

  function startNewGame() {
    AudioFX.unlock();
    const name = ($("player-name").value || "").trim().slice(0, 8) || DEFAULT_NAME;

    if (hasProgress(state) && !window.confirm("진행 중인 학기를 처음부터 다시 시작할까요?")) {
      return;
    }

    state = resetState(name);
    saveState(state);
    prologueIndex = 0;
    renderPrologue();
    UI.setScreen("screen-prologue");
  }

  /* ---------- 프롤로그 ---------- */

  function renderPrologue() {
    const line = PROLOGUE[prologueIndex];
    $("prologue-speaker").textContent = line.speaker;
    $("prologue-text").textContent = line.text;
    $("prologue-progress").textContent = `${prologueIndex + 1} / ${PROLOGUE.length}`;
    $("btn-prologue-next").textContent =
      prologueIndex === PROLOGUE.length - 1 ? "입학 →" : "다음 →";
  }

  function nextPrologue() {
    prologueIndex += 1;
    if (prologueIndex >= PROLOGUE.length) {
      showHub();
    } else {
      renderPrologue();
    }
  }

  /* ---------- 허브 ---------- */

  function showHub() {
    abortLaunch();
    Camera.release();
    currentCourse = null;
    currentGame = null;
    UI.setScreen("screen-hub");
    renderHub();
    window.scrollTo(0, 0);
  }

  function renderHub() {
    const credits = totalCredits(state);
    const allDone = completedCount(state) === COURSES.length;
    const remaining = remainingMaxCredits(state);
    const impossible = !allDone && credits + remaining < 12;

    $("hub-eyebrow").textContent = `2026학년도 2학기 · ${state.playerName}`;
    $("hub-credit").textContent = credits;
    $("hub-meter-fill").style.width = `${Math.min(100, (credits / 12) * 100)}%`;

    const grid = $("course-grid");
    grid.innerHTML = "";

    for (const course of COURSES) {
      const info = state.courses[course.id];
      const done = Boolean(info?.done);
      const successes = info?.successes || 0;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "course-card" + (done ? " done" : "");
      card.style.setProperty("--c", course.color);
      card.dataset.id = course.id;
      card.disabled = done;

      const dots = Array.from({ length: 5 }, (_, index) => {
        if (!done) return '<span></span>';
        return `<span class="${index < successes ? "on" : "fail"}"></span>`;
      }).join("");

      card.innerHTML = `
        <div class="card-top">
          <span class="card-major">${course.major}</span>
          <span class="card-status">${done ? "이수 완료" : "수강 전"}</span>
        </div>
        <h3 class="card-class">${course.className}</h3>
        <p class="card-game">${course.game} · ${course.prof} 교수</p>
        <div class="card-dots">${dots}</div>
        <div class="card-score">${successes} / 5 학점</div>
      `;

      if (!done) {
        card.addEventListener("click", () => startIntro(course));
      }
      grid.appendChild(card);
    }

    $("btn-graduate").disabled = !allDone;
    $("btn-end-semester").classList.toggle("hidden", !impossible);

    if (allDone) {
      $("hub-hint").textContent = "4과목 이수 완료. 졸업 심사를 받으세요.";
    } else if (impossible) {
      $("hub-hint").textContent = "졸업 학점 확보가 불가능합니다. 학기를 종료할 수 있습니다.";
    } else {
      $("hub-hint").textContent = "4과목을 모두 이수하면 졸업 심사를 받을 수 있습니다.";
    }
  }

  /* ---------- 수업 인트로 ---------- */

  function startIntro(course) {
    abortLaunch();
    Camera.release();
    currentCourse = course;
    currentGame = null;

    $("intro-major").textContent = course.major;
    $("intro-class").textContent = course.className;
    $("intro-prof").textContent = `${course.prof} 교수 · ${course.game}`;
    $("intro-line").textContent = course.introLine;
    $("intro-instruction").textContent = course.instruction;
    $("btn-class-start").disabled = false;
    $("btn-class-start").textContent = "수업 시작";

    UI.setScreen("screen-intro");
    window.scrollTo(0, 0);
  }

  /* ---------- 게임 시작 ---------- */

  async function launchGame() {
    if (!currentCourse || launching) return;

    launching = true;
    const token = ++launchToken;
    $("btn-class-start").disabled = true;

    UI.setScreen("screen-game");
    resetGameScreen();
    showLoading("카메라를 준비하는 중...");

    try {
      await Camera.init();
      if (token !== launchToken) return;

      showLoading("AI 모델을 불러오는 중... (처음엔 시간이 걸릴 수 있어요)");
      await Camera.load(currentCourse.model);
      if (token !== launchToken) {
        Camera.release();
        return;
      }

      hideLoading();
      startGame(currentCourse);
    } catch (error) {
      if (token !== launchToken) return;
      hideLoading();
      showCameraError(error);
      console.error(error);
    } finally {
      if (token === launchToken) {
        launching = false;
        $("btn-class-start").disabled = false;
      }
    }
  }

  function resetGameScreen() {
    hideLoading();
    $("error-overlay").classList.add("hidden");
    $("game-title-label").textContent = currentCourse ? currentCourse.game : "";
    $("game-round-label").textContent = "1 / 5";
    $("round-dots").innerHTML = '<span class="current"></span><span></span><span></span><span></span><span></span>';
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0c0f0d";
    ctx.fillRect(0, 0, W, H);
  }

  function startGame(course) {
    const games = {
      jegi: window.JegiGame,
      biseok: window.BiseokGame,
      yut: window.YutGame,
      alkkagi: window.AlkkagiGame,
    };
    const Game = games[course.id];
    if (!Game) {
      showCameraError(new Error("게임을 찾을 수 없습니다: " + course.id));
      return;
    }

    roundResults = [];
    $("game-title-label").textContent = course.game;
    updateGameHud(0);

    currentGame = Game.create({
      ctx,
      width: W,
      height: H,
      callbacks: {
        onRoundStart(index) {
          updateGameHud(index);
        },
        onRoundResult(index, success) {
          roundResults[index] = success;
          updateGameHud(index);
        },
        onFinish(successes) {
          endGame(successes);
        },
      },
    });

    lastFrame = performance.now();
    gameRAF = requestAnimationFrame(gameLoop);
  }

  function updateGameHud(index) {
    $("game-round-label").textContent = `${Math.min(index + 1, 5)} / 5`;

    const dots = [];
    for (let i = 0; i < 5; i += 1) {
      const result = roundResults[i];
      if (result === true) dots.push('<span class="on"></span>');
      else if (result === false) dots.push('<span class="fail"></span>');
      else if (i === index) dots.push('<span class="current"></span>');
      else dots.push("<span></span>");
    }
    $("round-dots").innerHTML = dots.join("");
  }

  function gameLoop(now) {
    if (!currentGame) return;
    const game = currentGame;
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    game.update(dt);
    if (currentGame !== game) return;
    game.draw(ctx);

    gameRAF = requestAnimationFrame(gameLoop);
  }

  function endGame(successes) {
    if (!currentCourse) return;
    const course = currentCourse;

    if (gameRAF) cancelAnimationFrame(gameRAF);
    gameRAF = null;
    if (currentGame && typeof currentGame.stop === "function") currentGame.stop();
    currentGame = null;
    Camera.release();

    state.courses[course.id] = { done: true, successes };
    saveState(state);

    showResult(course, successes);
  }

  /* ---------- 결과 ---------- */

  function showResult(course, successes) {
    $("result-major").textContent = course.major;
    $("result-class").textContent = course.className;
    $("result-score").textContent = successes;
    $("result-score").style.color = successes >= 2 ? "var(--green)" : "var(--red)";

    let line;
    if (successes >= 4) {
      line = `${course.prof}: ${course.successLine}`;
    } else if (successes >= 2) {
      line = `${course.prof}: "${successes}학점. 쓸 만하군."`;
    } else {
      line = `${course.prof}: ${course.failLine}`;
    }
    $("result-line").textContent = line;

    UI.setScreen("screen-result");
    window.scrollTo(0, 0);
  }

  /* ---------- 엔딩 ---------- */

  function showEnding() {
    abortLaunch();
    Camera.release();
    currentCourse = null;
    currentGame = null;

    const credits = totalCredits(state);
    $("ending-content").className = "";
    $("ending-content").innerHTML = "";
    UI.setScreen("screen-ending");
    if (credits >= 12) {
      renderDiploma(credits);
    } else {
      renderBill(credits);
    }
    window.scrollTo(0, 0);
  }

  function endingDust(count) {
    const pieces = [];
    for (let i = 0; i < count; i += 1) {
      const left = (Math.random() * 100).toFixed(2);
      const top = (Math.random() * 100).toFixed(2);
      const size = (1 + Math.random() * 3).toFixed(2);
      const delay = (Math.random() * 5).toFixed(2);
      const duration = (3 + Math.random() * 5).toFixed(2);
      pieces.push(
        `<i style="left:${left}%;top:${top}%;width:${size}px;height:${size}px;animation-delay:${delay}s;animation-duration:${duration}s"></i>`
      );
    }
    return pieces.join("");
  }

  function renderDiploma(credits) {
    const name = UI.escapeHtml(state.playerName);
    $("ending-content").className = "ending-stage diploma-stage";
    $("ending-content").innerHTML = `
      <div class="ending-fx" aria-hidden="true">
        <div class="ending-light"></div>
        <div class="ending-rays"></div>
        <div class="ending-beam"></div>
        <div class="ending-dust">${endingDust(28)}</div>
      </div>
      <div class="paper-scene">
        <div class="ending-doc diploma">
          <p class="doc-eyebrow">SEOUL INSTITUTE OF THE ARTS</p>
          <h2>졸업장</h2>
          <p class="doc-sub">예술전문학사</p>
          <p class="doc-name">${name}</p>
          <p class="doc-body">위 사람은 본교 예술전문학사 과정을 이수하고<br />졸업하였음을 증명합니다.</p>
          <p class="doc-date">2027년 2월 20일</p>
          <p class="doc-sign">서울예술대학교 총장</p>
          <div class="seal">전통놀이<br />연구실</div>
          <p class="doc-credits">총 ${credits}학점 취득 · 졸업 요건 12학점 충족</p>
        </div>
      </div>
      <div class="ending-copy">
        <p>박리듬: "졸업 축하한다. 그리고..."</p>
        <p>넷: "전통놀이 사랑회 가입은 필수다."</p>
        <p>나: (조용히 도망친다)</p>
        <p class="ending-final">졸업은 성공했다. 탈출은 실패했다.</p>
        <div class="ending-actions">
          <button class="btn btn-primary" data-action="replay">다시 하기</button>
          <button class="btn btn-ghost" data-action="title">타이틀</button>
        </div>
      </div>
    `;
  }

  function renderBill(credits) {
    const shortfall = Math.max(0, 12 - credits);
    const tuition = 3600000;
    const retake = shortfall * 150000;
    const practice = 120000;
    const kit = 80000;
    const total = tuition + retake + practice + kit;
    const name = UI.escapeHtml(state.playerName);

    $("ending-content").className = "ending-stage bill-stage";
    $("ending-content").innerHTML = `
      <div class="ending-fx" aria-hidden="true">
        <div class="ending-light"></div>
        <div class="ending-rays"></div>
        <div class="ending-beam"></div>
        <div class="ending-dust">${endingDust(22)}</div>
      </div>
      <div class="paper-scene bill-paper">
        <div class="ending-doc bill">
          <div class="bill-header">2027학년도 1학기 등록금 고지서</div>
          <div class="bill-meta">
            학번: 2020-XXXX<br />
            성명: ${name}<br />
            소속: 서울예술대학교
          </div>
          <table class="bill-table">
            <thead><tr><th>항목</th><th style="text-align:right">금액(원)</th></tr></thead>
            <tbody>
              <tr><td>수업료</td><td class="amount">${UI.formatWon(tuition)}</td></tr>
              <tr><td>재수강료 (부족 ${shortfall}학점)</td><td class="amount">${UI.formatWon(retake)}</td></tr>
              <tr><td>전통놀이 실습비</td><td class="amount">${UI.formatWon(practice)}</td></tr>
              <tr><td>제기·윷·알 세트</td><td class="amount">${UI.formatWon(kit)}</td></tr>
              <tr class="total"><td>합계</td><td class="amount">${UI.formatWon(total)}</td></tr>
            </tbody>
          </table>
          <p class="bill-due">납부 기한: 2027.02.28</p>
          <div class="bill-note">
            "다음 학기 봐요. 우리는 항상 여기 있어요."<br />
            — 박리듬, 한순간, 윤판, 프레임
          </div>
          <div class="bill-stamp">납부</div>
        </div>
      </div>
      <div class="ending-copy">
        <p class="ending-final">졸업은 실패했다. 인생은 계속된다. 등록금도 계속된다.</p>
        <div class="ending-actions">
          <button class="btn btn-primary" data-action="replay">다시 도전</button>
          <button class="btn btn-ghost" data-action="title">타이틀</button>
        </div>
      </div>
    `;
  }

  /* ---------- 로딩/에러 ---------- */

  function showLoading(message) {
    $("loading-text").textContent = message;
    $("loading-overlay").classList.remove("hidden");
    $("error-overlay").classList.add("hidden");
  }

  function hideLoading() {
    $("loading-overlay").classList.add("hidden");
  }

  function showCameraError(error) {
    $("error-text").textContent = friendlyCameraError(error);
    $("error-overlay").classList.remove("hidden");
    $("loading-overlay").classList.add("hidden");
  }

  function friendlyCameraError(error) {
    const name = error && error.name;
    if (location.protocol === "file:") {
      return "카메라는 로컬 서버(localhost)에서만 동작합니다. 터미널에서 `python3 -m http.server 8000`을 실행한 뒤 http://localhost:8000 으로 접속해 주세요.";
    }
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "카메라 권한이 거부되었습니다. 주소창의 카메라 아이콘을 눌러 허용해 주세요.";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return "웹캠을 찾을 수 없습니다. 카메라를 연결한 뒤 다시 시도해 주세요.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "카메라를 다른 앱이 사용 중입니다. 다른 앱을 닫고 다시 시도해 주세요.";
    }
    return (error && error.message) || "카메라를 준비하지 못했습니다. 다시 시도해 주세요.";
  }

  function abortLaunch() {
    launchToken += 1;
    launching = false;
    hideLoading();
    $("error-overlay").classList.add("hidden");
  }

  /* ---------- 이벤트 ---------- */

  $("btn-start").addEventListener("click", startNewGame);
  $("btn-continue").addEventListener("click", () => {
    AudioFX.unlock();
    showHub();
  });

  $("btn-prologue-next").addEventListener("click", () => {
    AudioFX.unlock();
    nextPrologue();
  });

  $("btn-skip-prologue").addEventListener("click", () => {
    AudioFX.unlock();
    showHub();
  });

  $("btn-class-start").addEventListener("click", launchGame);

  $("btn-result-hub").addEventListener("click", () => {
    currentCourse = null;
    showHub();
  });

  $("btn-graduate").addEventListener("click", showEnding);
  $("btn-end-semester").addEventListener("click", showEnding);

  $("btn-retry-camera").addEventListener("click", () => {
    AudioFX.unlock();
    launchGame();
  });

  $("btn-error-hub").addEventListener("click", () => {
    currentCourse = null;
    showHub();
  });

  $("ending-content").addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "replay") {
      state = resetState(state.playerName);
      saveState(state);
      showHub();
    } else if (action === "title") {
      initTitle();
      UI.setScreen("screen-title");
      window.scrollTo(0, 0);
    }
  });

  document.addEventListener(
    "click",
    () => {
      AudioFX.unlock();
    },
    { once: true }
  );

  document.addEventListener("keydown", (event) => {
    if (!$("screen-prologue").classList.contains("active")) return;
    if (event.code === "Space") {
      event.preventDefault();
      nextPrologue();
    }
  });

  /* ---------- 시작 ---------- */

  initTitle();
  UI.setScreen("screen-title");
})();
