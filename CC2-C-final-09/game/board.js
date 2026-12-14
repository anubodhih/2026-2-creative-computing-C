/* =========================================================
   두 개의 미래 — 보드/규칙 엔진
   p5에 의존하지 않는 순수 로직. 브라우저와 테스트에서 함께 사용.
   ========================================================= */

class GameBoard {
  constructor() {
    this.reset();
  }

  reset() {
    this.grid = MAP_ROWS.map((row, y) =>
      row.split("").map((ch, x) => ({
        id: y * BOARD_N + x,
        x,
        y,
        terrain: ch,
        owner: 0,          // 0 중립, 1 개발자, 2 보호자
        placedAt: 0,
        flip: null
      }))
    );

    // 시작 코너: P1 (0,0), P2 (4,4)
    this.grid[0][0].owner = 1;
    this.grid[BOARD_N - 1][BOARD_N - 1].owner = 2;

    this.placeLog = [];
    this.flipLog = [];
    this.version = 0;
  }

  inBounds(x, y) {
    return x >= 0 && x < BOARD_N && y >= 0 && y < BOARD_N;
  }

  cell(x, y) {
    return this.inBounds(x, y) ? this.grid[y][x] : null;
  }

  cellById(id) {
    return this.grid[Math.floor(id / BOARD_N)][id % BOARD_N];
  }

  allCells() {
    return this.grid.flat();
  }

  neighbors(c) {
    const out = [];
    if (!c) return out;
    if (c.y > 0) out.push(this.grid[c.y - 1][c.x]);
    if (c.x < BOARD_N - 1) out.push(this.grid[c.y][c.x + 1]);
    if (c.y < BOARD_N - 1) out.push(this.grid[c.y + 1][c.x]);
    if (c.x > 0) out.push(this.grid[c.y][c.x - 1]);
    return out;
  }

  areAdjacent(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  }

  touchesOwn(c, player) {
    return this.neighbors(c).some((n) => n.owner === player);
  }

  cellsForDir(cell, dir) {
    const d = DIRS[dir];
    const second = this.cell(cell.x + d.dx, cell.y + d.dy);
    return second ? [cell, second] : [cell];
  }

  validDomino(cells, player) {
    if (!cells || cells.length !== 2) return false;
    if (cells.some((c) => !c || c.owner !== 0)) return false;
    if (!this.areAdjacent(cells[0], cells[1])) return false;
    return cells.some((c) => this.touchesOwn(c, player));
  }

  validSingle(cell, player, anywhere = false) {
    if (!cell || cell.owner !== 0) return false;
    return anywhere || this.touchesOwn(cell, player);
  }

  hasDominoes(player) {
    for (const c of this.allCells()) {
      if (c.owner !== 0) continue;
      for (let d = 0; d < 4; d++) {
        const cells = this.cellsForDir(c, d);
        if (this.validDomino(cells, player)) return true;
      }
    }
    return false;
  }

  /* ---------------------------------------------------------
     미리보기: 원하는 방향이 안 되면 가능한 방향 중 가장 좋은 쪽을 고른다.
     같은 셀에서 4방향 중 하나만 가능하면 자동 회전.
     --------------------------------------------------------- */
  preview(cell, player, desiredDir = 0) {
    if (!cell || cell.owner !== 0) return null;

    const candidates = [];
    for (let d = 0; d < 4; d++) {
      const cells = this.cellsForDir(cell, d);
      if (this.validDomino(cells, player)) candidates.push({ cells, dir: d });
    }

    let chosen = candidates.find((c) => c.dir === desiredDir);
    let auto = false;

    if (!chosen && candidates.length) {
      // 원하는 방향이 막혔을 때는 시계방향으로 가장 가까운 가능한 방향을 고른다.
      // 이렇게 해야 R을 눌러 가능한 방향들을 예측 가능하게 순환할 수 있다.
      for (let step = 1; step <= 4 && !chosen; step++) {
        const dir = (desiredDir + step) % 4;
        chosen = candidates.find((c) => c.dir === dir);
      }
      auto = !!chosen;
    }

    if (chosen) {
      const flips = this.simulateFlips(chosen.cells, player);
      return {
        cells: chosen.cells,
        dir: chosen.dir,
        valid: true,
        auto,
        flips
      };
    }

    const fallback = this.cellsForDir(cell, desiredDir);
    return {
      cells: fallback.length === 2 ? fallback : [cell],
      dir: desiredDir,
      valid: false,
      auto: false,
      flips: []
    };
  }

  evaluate(cells, player) {
    const role = PLAYERS[player].role;
    let v = 0;
    for (const c of cells) v += TERRAIN[c.terrain][role] || 0;

    const seen = new Set();
    for (const c of cells) {
      for (const n of this.neighbors(c)) {
        if (seen.has(n.id)) continue;
        seen.add(n.id);
        if (n.owner === player) v += 0.8;
        else if (n.owner > 0) v += 1.2;
      }
    }

    v += this.simulateFlips(cells, player).length * 2.5;
    return v;
  }

  /* ---------------------------------------------------------
     뒤집기: 샌드위치 또는 완전 포위. 최대 8칸 연쇄.
     --------------------------------------------------------- */
  simulateFlips(cells, player) {
    const owners = new Map();
    for (const c of this.allCells()) owners.set(c.id, c.owner);
    for (const c of cells) owners.set(c.id, player);

    return this._runCapture(
      cells,
      player,
      (c) => owners.get(c.id),
      (c, p) => owners.set(c.id, p),
      8
    );
  }

  _runCapture(seedCells, player, getOwner, setOwner, cap = 8) {
    const enemy = player === 1 ? 2 : 1;
    const frontier = new Set();

    for (const c of seedCells) {
      for (const n of this.neighbors(c)) {
        if (getOwner(n) === enemy) frontier.add(n.id);
      }
    }

    const flips = [];
    let changed = true;

    while (changed && flips.length < cap) {
      changed = false;

      for (const id of Array.from(frontier)) {
        const c = this.cellById(id);

        if (getOwner(c) !== enemy) {
          frontier.delete(id);
          continue;
        }

        if (this._isSandwiched(c, player, getOwner) || this._isSurrounded(c, player, getOwner)) {
          setOwner(c, player);
          flips.push({ cell: c, from: enemy, to: player });

          frontier.delete(id);
          for (const n of this.neighbors(c)) {
            if (getOwner(n) === enemy) frontier.add(n.id);
          }

          changed = true;
          if (flips.length >= cap) break;
        }
      }
    }

    return flips;
  }

  _isSandwiched(c, player, getOwner) {
    const L = this.cell(c.x - 1, c.y);
    const R = this.cell(c.x + 1, c.y);
    const U = this.cell(c.x, c.y - 1);
    const D = this.cell(c.x, c.y + 1);
    const own = (n) => !!n && getOwner(n) === player;
    return (own(L) && own(R)) || (own(U) && own(D));
  }

  _isSurrounded(c, player, getOwner) {
    const ns = this.neighbors(c);
    return ns.length > 0 && ns.every((n) => getOwner(n) === player);
  }

  placeCells(cells, player, meta = {}) {
    for (const c of cells) {
      c.owner = player;
      c.placedAt = meta.time || 0;
      c.flip = null;
    }

    const flips = this._runCapture(
      cells,
      player,
      (c) => c.owner,
      (c, p) => { c.owner = p; },
      8
    );

    this.version++;
    const event = {
      round: meta.round || 0,
      player,
      placed: cells.slice(),
      flips: flips.slice(),
      time: meta.time || 0
    };
    this.placeLog.push(event);
    this.flipLog.push(...flips);

    return { placed: cells.slice(), flips, event };
  }

  /* ---------------------------------------------------------
     자동 배치 / 점수 / 그룹
     --------------------------------------------------------- */
  bestPlacement(player) {
    let best = null;

    for (const c of this.allCells()) {
      if (c.owner !== 0) continue;
      for (let d = 0; d < 4; d++) {
        const cells = this.cellsForDir(c, d);
        if (!this.validDomino(cells, player)) continue;
        const score = this.evaluate(cells, player) + Math.random() * 0.25;
        if (!best || score > best.score) {
          best = { cells, dir: d, score, single: false };
        }
      }
    }

    if (best) return best;

    for (const c of this.allCells()) {
      if (!this.validSingle(c, player)) continue;
      const score = this.evaluate([c], player) + Math.random() * 0.25;
      if (!best || score > best.score) {
        best = { cells: [c], dir: null, score, single: true };
      }
    }

    if (best) return best;

    for (const c of this.allCells()) {
      if (c.owner === 0) return { cells: [c], dir: null, score: 0, single: true, anywhere: true };
    }

    return null;
  }

  score(player) {
    const role = PLAYERS[player].role;
    let base = 0;
    let density = 0;
    let frontier = 0;
    let tiles = 0;

    for (const c of this.allCells()) {
      if (c.owner !== player) continue;
      tiles++;
      base += TERRAIN[c.terrain][role] || 0;

      const R = this.cell(c.x + 1, c.y);
      const D = this.cell(c.x, c.y + 1);
      if (R && R.owner === player) density++;
      if (D && D.owner === player) density++;

      if (this.neighbors(c).some((n) => n.owner > 0 && n.owner !== player)) frontier++;
    }

    return { base, density, frontier, total: base + density + frontier, tiles };
  }

  coexistence() {
    const s1 = this.score(1);
    const s2 = this.score(2);

    const diff = Math.abs(s1.tiles - s2.tiles);
    const balance = diff <= 3 ? 2 : diff <= 6 ? 1 : 0;

    const contact = s1.frontier + s2.frontier;
    const contactPts = contact >= 8 ? 2 : contact >= 4 ? 1 : 0;

    let cross = 0;
    if (this.allCells().some((c) => c.owner === 1 && (c.terrain === "F" || c.terrain === "W"))) cross++;
    if (this.allCells().some((c) => c.owner === 2 && (c.terrain === "D" || c.terrain === "V"))) cross++;

    const total = balance + contactPts + cross;
    // S는 균형이 최고 수준이어야 한다. 한쪽으로 기울었지만 접점이 많은 마을은 A.
    const grade = total >= 5 && balance === 2 ? "S" : total >= 4 ? "A" : total >= 2 ? "B" : "C";

    return { balance, contact, contactPts, cross, total, grade };
  }

  outcome() {
    const s1 = this.score(1);
    const s2 = this.score(2);
    const co = this.coexistence();

    let winner = 0;
    let tie = "score";

    if (s1.total > s2.total) winner = 1;
    else if (s2.total > s1.total) winner = 2;
    else if (s1.frontier !== s2.frontier) {
      winner = s1.frontier > s2.frontier ? 1 : 2;
      tie = "frontier";
    } else {
      winner = 0;
      tie = "draw";
    }

    return { s1, s2, co, winner, tie };
  }

  groups(player) {
    const seen = new Set();
    const out = [];

    for (const c of this.allCells()) {
      if (c.owner !== player || seen.has(c.id)) continue;

      const q = [c];
      seen.add(c.id);
      const cells = [];

      while (q.length) {
        const cur = q.shift();
        cells.push(cur);
        for (const n of this.neighbors(cur)) {
          if (n.owner === player && !seen.has(n.id)) {
            seen.add(n.id);
            q.push(n);
          }
        }
      }

      const terrainCounts = {};
      for (const x of cells) terrainCounts[x.terrain] = (terrainCounts[x.terrain] || 0) + 1;

      let dominant = null;
      let dn = -1;
      for (const [t, n] of Object.entries(terrainCounts)) {
        const role = PLAYERS[player].role;
        const val = TERRAIN[t][role] || 0;
        const prevVal = dominant ? (TERRAIN[dominant][role] || 0) : -1;
        if (n > dn || (n === dn && val > prevVal)) {
          dominant = t;
          dn = n;
        }
      }

      const cx = cells.reduce((s, x) => s + x.x, 0) / cells.length;
      const cy = cells.reduce((s, x) => s + x.y, 0) / cells.length;

      out.push({ cells, size: cells.length, terrainCounts, dominant, cx, cy });
    }

    out.sort((a, b) => b.size - a.size);
    return out;
  }
}

if (typeof globalThis !== "undefined") globalThis.GameBoard = GameBoard;
