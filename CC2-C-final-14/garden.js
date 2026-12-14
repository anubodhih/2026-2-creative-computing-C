// =============================================================
// garden.js - 정원 데이터와 식물/땅의 프로시저럴 드로잉
// =============================================================

const PLANT_PATTERN = [
  "grass", "flower", "grass", "tree", "flower", "grass",
  "tree", "flower", "grass", "tree", "flower", "tree"
];

// 결정적인(항상 같은) 난수. 새로고침해도 정원 배치가 안정적입니다.
function hashUnit(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function easeOutCubic(t) {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 3);
}

function mixHex(a, b, t) {
  return lerpColor(color(a), color(b), Math.min(1, Math.max(0, t)));
}

// -------------------------------------------------------------
// 식물 한 그루
// -------------------------------------------------------------
class Plant {
  constructor(type, x, depth, seed) {
    this.type = type;
    this.x = Math.min(0.96, Math.max(0.04, x));
    this.depth = Math.min(1, Math.max(0, depth));
    this.seed = seed;
    this.birth = millis();
    this.phase = hashUnit(seed * 3.1) * TAU;
    this.variant = hashUnit(seed * 7.7);
    this.growDur = type === "tree" ? 1900 : 1150;
    this.petal = ["#f5a9bd", "#f7c8d6", "#f9e3a6", "#f3b36e", "#e9e1f4", "#f6d1c1"][
      Math.floor(hashUnit(seed * 11.3) * 6) % 6
    ];
  }

  draw(now, x, y, vitality) {
    const age = Math.min(1, Math.max(0, (now - this.birth) / this.growDur));
    if (age <= 0) return;
    const grow = easeOutCubic(age);
    const wilt = 1 - Math.min(1, Math.max(0, vitality));
    const s = (0.55 + this.depth * 0.8) * grow;
    const sway = Math.sin(now * 0.0011 + this.phase) * (0.7 + this.depth * 0.6);

    noStroke();
    fill(55, 45, 32, 22);
    ellipse(x, y + 1, 26 * s + 6, 7 * s + 2);

    if (age < 0.16) {
      fill("#7a6244");
      ellipse(x, y - 2, 5, 7);
      return;
    }

    if (this.type === "grass") this._grass(x, y, s, sway, wilt);
    else if (this.type === "flower") this._flower(x, y, s, sway, wilt);
    else this._tree(now, x, y, s, sway, wilt);
  }

  _grass(x, y, s, sway, wilt) {
    const base = mixHex("#5d8946", "#9c8357", wilt * 0.85);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const r = hashUnit(this.seed * 5 + i * 2.3);
      const off = (i - (n - 1) / 2) * 4.2;
      const bh = 20 + r * 22;
      const bend = sway * (4 + r * 4) + wilt * (3 + r * 6);
      stroke(lerpColor(base, color("#7fae5a"), r * 0.35));
      strokeWeight(Math.max(1.1, 2.2 * s));
      noFill();
      beginShape();
      vertex(x + off * s, y);
      quadraticVertex(
        x + (off + bend * 0.3) * s, y - bh * 0.62 * s,
        x + (off + bend) * s, y - bh * s
      );
      endShape();
    }
  }

  _flower(x, y, s, sway, wilt) {
    const h = (46 + this.variant * 18) * s;
    const topX = x + (sway * 5 + wilt * 10) * s;
    const topY = y - h;

    noFill();
    stroke(mixHex("#5f8445", "#90784f", wilt * 0.8));
    strokeWeight(Math.max(1.2, 2.4 * s));
    beginShape();
    vertex(x, y);
    bezierVertex(
      x - 3 * s, y - h * 0.35,
      x + 4 * s + sway * 3 * s, y - h * 0.7,
      topX, topY
    );
    endShape();

    const leafCol = mixHex("#6f9a50", "#9c8357", wilt * 0.7);
    noStroke();
    fill(leafCol);
    push();
    translate(x - 2 * s, y - h * 0.45);
    rotate(-0.5 + sway * 0.1);
    ellipse(0, 0, 10 * s, 4 * s);
    pop();
    push();
    translate(x + 3 * s, y - h * 0.62);
    rotate(0.6 + sway * 0.1);
    ellipse(0, 0, 9 * s, 3.5 * s);
    pop();

    push();
    translate(topX, topY);
    rotate(sway * 0.08 + wilt * 0.6);
    const petalCol = mixHex(this.petal, "#a58a62", wilt * 0.7);
    fill(petalCol);
    noStroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      ellipse(cos(a) * 6 * s, sin(a) * 6 * s, 9 * s, 7 * s);
    }
    fill(mixHex("#f2c14e", "#8f7440", wilt));
    ellipse(0, 0, 6 * s, 6 * s);
    pop();

    if (wilt > 0.5) {
      fill(mixHex(this.petal, "#9b815c", 0.5), 160);
      ellipse(x + 10 * s, y - 2, 4 * s, 2.5 * s);
    }
  }

  _tree(now, x, y, s, sway, wilt) {
    const h = (64 + this.variant * 24) * s;
    const topX = x + (sway * 4 + wilt * 6) * s;
    const topY = y - h;
    const trunkCol = mixHex("#7c5c3d", "#8a7358", wilt * 0.4);

    noStroke();
    fill(trunkCol);
    beginShape();
    vertex(x - 5 * s, y);
    vertex(x - 2.2 * s, y - h * 0.62);
    vertex(x + 2.2 * s, y - h * 0.62);
    vertex(x + 5 * s, y);
    endShape(CLOSE);

    stroke(trunkCol);
    strokeWeight(Math.max(1.4, 2.6 * s));
    noFill();
    line(x, y - h * 0.45, x - 10 * s + sway * 2 * s, y - h * 0.62);
    line(x, y - h * 0.5, x + 11 * s + sway * 2 * s, y - h * 0.68);

    const cy = topY + 4 * s;
    const greenBase = mixHex("#5d8a45", "#9a7b4e", wilt * 0.8);
    noStroke();
    for (let i = 0; i < 5; i++) {
      const r = hashUnit(this.seed + i * 7.1);
      const ang = i * 1.9 + this.phase;
      const ox = cos(ang) * (10 + r * 15) * s;
      const oy = sin(ang * 1.3) * (5 + r * 8) * s + wilt * 8 * s;
      const rad = (12 + r * 11) * s;
      fill(lerpColor(greenBase, color("#89b063"), r * 0.55));
      ellipse(topX + ox + sway * 2.5 * s, cy + oy, rad * 2, rad * 1.7);
    }

    fill(255, 235, 150, 26 + this.variant * 20);
    noStroke();
    ellipse(topX + 8 * s + sway * 2 * s, cy - 6 * s, 20 * s, 14 * s);

    if (wilt > 0.35) {
      for (let k = 0; k < 2; k++) {
        const tt = (now * 0.00035 + k * 0.43 + this.variant) % 1;
        const lx = topX + Math.sin((tt + k) * TAU + this.phase) * 22 * s;
        const ly = cy + tt * (y - cy);
        push();
        translate(lx, ly);
        rotate(tt * 5 + this.phase);
        fill(mixHex("#c9a45d", "#8a6b45", k * 0.3), 200);
        noStroke();
        ellipse(0, 0, 3.2 * s, 5.5 * s);
        pop();
      }
    }
  }
}

// -------------------------------------------------------------
// 플레이어 한 명의 땅
// -------------------------------------------------------------
class Garden {
  constructor(side) {
    this.side = side;          // 0 = 왼쪽(PLAYER 1), 1 = 오른쪽(PLAYER 2)
    this.wins = 0;
    this.seeds = 0;
    this.growth = 0;
    this.received = 0;
    this.vitality = 1;
    this.plants = [];
    this.plantCount = 0;
    this.seedBase = side === 0 ? 17.3 : 83.7;

    this.cracks = [];
    for (let i = 0; i < 9; i++) {
      const r1 = hashUnit(this.seedBase + i * 4.1);
      const r2 = hashUnit(this.seedBase + i * 9.7 + 2);
      this.cracks.push({
        x: 0.08 + r1 * 0.84,
        y: 0.18 + r2 * 0.7,
        a: (r1 - 0.5) * 1.8,
        len: 0.04 + r2 * 0.12,
        w: 1 + r1 * 1.5
      });
    }

    this.pecks = [];
    for (let i = 0; i < 26; i++) {
      const r1 = hashUnit(this.seedBase + i * 3.3 + 5);
      const r2 = hashUnit(this.seedBase + i * 6.1 + 8);
      this.pecks.push({ x: r1, y: 0.3 + r2 * 0.65, s: 1.5 + r1 * 3 });
    }

    this.tufts = [];
    for (let i = 0; i < 40; i++) {
      const r1 = hashUnit(this.seedBase + i * 2.7 + 13);
      const r2 = hashUnit(this.seedBase + i * 5.9 + 21);
      this.tufts.push({ x: r1, y: 0.22 + r2 * 0.74, h: 0.5 + r1 * 0.8, p: r1 * TAU });
    }
  }

  addGrowth(amount = 1, shared = false) {
    this.growth += amount;
    if (shared) this.received += amount;
    for (let i = 0; i < amount; i++) this._addPlant();
  }

  _addPlant() {
    if (this.plants.length >= GAME_CONFIG.growth.maxPlants) return;
    const i = this.plantCount++;
    const type = PLANT_PATTERN[i % PLANT_PATTERN.length];
    const x = 0.08 + hashUnit(this.seedBase + i * 13.7) * 0.84;
    const depth = 0.12 + hashUnit(this.seedBase + i * 7.3 + 1) * 0.88;
    this.plants.push(new Plant(type, x, depth, this.seedBase + i * 3.7));
  }

  richness() {
    return Math.min(1, this.growth / GAME_CONFIG.success.minGrowthPerSide);
  }

  draw(now, x, y, w, h) {
    this._drawGround(now, x, y, w, h);

    const sorted = this.plants.slice().sort((a, b) => a.depth - b.depth);
    for (const p of sorted) {
      const bx = x + p.x * w;
      const by = y + h * 0.12 + p.depth * h * 0.82;
      p.draw(now, bx, by, this.vitality);
    }
  }

  _drawGround(now, x, y, w, h) {
    const rich = this.richness() * (0.55 + 0.45 * this.vitality);
    const topCol = mixHex("#b8a88d", "#8aa65d", rich);
    const bottomCol = mixHex("#907d61", "#597640", rich);

    noStroke();
    for (let i = 0; i < 20; i++) {
      const t = i / 19;
      fill(lerpColor(topCol, bottomCol, t));
      rect(x, y + t * h, w, h / 19 + 1);
    }

    // 따뜻한 햇빛 얼룩
    fill(255, 220, 150, 14 + 26 * rich);
    ellipse(x + w * 0.68, y + h * 0.16, w * 0.95, h * 0.3);

    // 마른 땅의 갈라진 흔적
    const dryness = 1 - Math.min(1, rich / 0.5);
    if (dryness > 0.05) {
      for (const c of this.cracks) {
        const bx = x + c.x * w;
        const by = y + c.y * h;
        const ex = bx + Math.cos(c.a) * c.len * w;
        const ey = by + Math.sin(c.a) * c.len * h;
        stroke(92, 76, 56, 70 * dryness);
        strokeWeight(c.w);
        line(bx, by, ex, ey);
        line(
          (bx + ex) / 2, (by + ey) / 2,
          (bx + ex) / 2 + Math.cos(c.a + 1.2) * 9,
          (by + ey) / 2 + Math.sin(c.a + 1.2) * 9
        );
      }
      noStroke();
      for (const p of this.pecks) {
        fill(120, 105, 84, 55 * dryness);
        ellipse(x + p.x * w, y + p.y * h, p.s, p.s * 0.6);
      }
    }

    // 풍요로워진 땅의 잔풀
    const lush = this.richness() * this.vitality;
    if (lush > 0.05) {
      for (const t of this.tufts) {
        const bx = x + t.x * w;
        const by = y + h * 0.12 + t.y * h * 0.82;
        const sway = Math.sin(now * 0.0012 + t.p) * 3;
        stroke(lerpColor(color("#8aa15c"), color("#5f7f42"), hashUnit(t.x * 100)));
        strokeWeight(1.4);
        line(bx, by, bx + sway, by - 8 * t.h * (0.5 + lush));
      }
    }

    // 흙의 윗면
    noStroke();
    fill(255, 245, 220, 26);
    rect(x, y, w, 4);
    fill(60, 48, 34, 22 + 12 * (1 - rich));
    rect(x, y + 12, w, 3);
  }
}
