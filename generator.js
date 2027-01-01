// trajectory-lab/generator.js — 关卡模板生成器 v0.1
// 两层约束：①可解性（蒙特卡洛找到能穿圈的参数组）②陷阱深度分档
// 解析物理与游戏 Matter.js 近似一致：g=1 px/step²，步长 1 step（60fps）

const Gen = (() => {
  const G = 1;
  const LAUNCH = { x: 110, y: 130 };
  const GROUND = 520;
  const BALL_R = 9;
  const MAX_STEPS = 700;

  // 可种子随机数（mulberry32）：同种子同题库，可复现审查
  let _rand = Math.random;
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function seed(s) { _rand = mulberry32(s >>> 0); }
  function resetSeed() { _rand = Math.random; }

  // 场景参数范围（task-formulation 矩阵的像素版）
  const RANGES = {
    wallAngle: [0, 75],              // 度（墙与竖直方向的夹角）
    wallX: [380, 560],               // 第一面墙中心 x
    wallY: [160, 400],
    wallLen: [80, 450],              // 墙长度（矮墙→高墙）
    wallE: [0.55, 0.98],             // 恢复系数（沙袋→蹦床）
    obstacleX: [260, 700],
    obstacleY: [130, 460],
    obstacleR: [12, 55],             // 障碍圆半径（碎石→巨石）
    targetX: [420, 820],
    targetY: [100, 480],             // 目标 y（地面→高悬）
    targetR: [20, 70],               // 目标半径 px
  };
  const TEMPLATES = ['T1','T2','T3','T4','T5','T6','T7','T8','T9','T10','T11','T12','T13','T14','T15'];
  const rand = (a, b) => a + _rand() * (b - a);

  // 墙：从配置生成线段端点（与 Matter 一致：angle=π/2+a，y 向下坐标系，
  // 长边方向=(-sin a, cos a)，即顶端偏右的 "\" 形）
  function wallEndpoints(wallCfg) {
    const a = wallCfg.angle * Math.PI / 180;
    const half = wallCfg.len / 2;
    return {
      ax: wallCfg.x + Math.sin(a) * half, ay: wallCfg.y - Math.cos(a) * half,
      bx: wallCfg.x - Math.sin(a) * half, by: wallCfg.y + Math.cos(a) * half,
    };
  }

  // 每关全部碰撞体：墙段列表 + 障碍列表（圆 / 木板矩形）
  function collidersOf(cfg) {
    const walls = (cfg.walls || []).map(w => ({ kind: 'wall', ...wallEndpoints(w), e: w.e, thick: w.thickness }));
    const obs = (cfg.obstacles || []).map(o => {
      if (o.r !== undefined) return { kind: 'circle', x: o.x, y: o.y, r: o.r, e: 0.75 };
      // 木板：mini 墙（短矩形，复用线段碰撞模型）
      return { kind: 'wall', ...wallEndpoints(o), e: 0.75, thick: o.thickness };
    });
    return walls.concat(obs);
  }

  // 点到线段距离
  function distToSeg(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const t = Math.max(0, Math.min(1,
      ((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby)));
    return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
  }

  // 模拟一条轨迹（可跳过碰撞 = 直觉轨迹）
  // 返回 { path, hitTarget, landX, steps }
  function simulate(cfg, v0, thetaDeg, ignoreCollisions = false) {
    const colliders = ignoreCollisions ? [] : collidersOf(cfg);
    const th = thetaDeg * Math.PI / 180;
    let x = LAUNCH.x, y = LAUNCH.y;
    let vx = v0 * Math.cos(th), vy = -v0 * Math.sin(th);
    const path = [{ x, y }];
    let hitTarget = false, landX = null;

    for (let s = 0; s < MAX_STEPS; s++) {
      const px = x, py = y;
      x += vx; y += vy; vy += G;
      path.push({ x, y });

      // 穿圈判定（任何时刻）
      if (!hitTarget &&
          Math.hypot(x - cfg.targetX, y - cfg.targetY) <= cfg.targetR) {
        hitTarget = true;
      }
      // 落地（简化：不模拟弹跳；保守近似，弹跳进圈的关卡判为不可解）
      if (y >= GROUND - BALL_R) { landX = x; break; }
      // 出界
      if (x > 1000 || x < -100) { landX = x; break; }
      // 碰撞：6 子步采样（防高速穿透）+ 最近点法向量（端帽方向自动正确）
      let hitN = null, hitDist = 0, hitAt = null;
      for (let sub = 1; sub <= 6 && !hitN; sub++) {
        const sx = px + (x - px) * sub / 6;
        const sy = py + (y - py) * sub / 6;
        for (const c of colliders) {
          let cx, cy, dist, R;
          if (c.kind === 'wall') {
            const abx = c.bx - c.ax, aby = c.by - c.ay;
            const ab2 = abx * abx + aby * aby || 1;
            const t = Math.max(0, Math.min(1,
              ((sx - c.ax) * abx + (sy - c.ay) * aby) / ab2));
            cx = c.ax + t * abx; cy = c.ay + t * aby;
            R = BALL_R + c.thick / 2 + 1;
          } else {   // 障碍圆
            cx = c.x; cy = c.y;
            R = BALL_R + c.r + 1;
          }
          const ddx = sx - cx, ddy = sy - cy;
          dist = Math.hypot(ddx, ddy);
          if (dist < R && dist > 0.01) {
            hitN = { nx: ddx / dist, ny: ddy / dist, e: c.e, R };
            hitDist = dist; hitAt = { x: sx, y: sy };
            break;
          }
        }
      }
      if (hitN) {
        const dot = vx * hitN.nx + vy * hitN.ny;
        if (dot < 0) {           // 朝墙运动才反射
          vx -= 2 * dot * hitN.nx * hitN.e;
          vy -= 2 * dot * hitN.ny * hitN.e;
          // 位置修正（与游戏同款）：以命中采样点为基准推到墙面外
          const push = hitN.R + 0.5 - hitDist;
          x = hitAt.x + hitN.nx * push;
          y = hitAt.y + hitN.ny * push;
        }
      }
    }
    // 保险：跑满步数仍未落地/出界（如卡在墙上反复反弹），用最后位置当落点
    if (landX === null) landX = x;
    return { path, hitTarget, landX, steps: path.length };
  }

  // 蒙特卡洛分析：可解性 + 最优参数 + 陷阱深度
  // 返回 { solvable, bestV0, bestTheta, trapDepth, landIntuitive }
  function analyze(cfg) {
    let best = null, bestDist = Infinity;
    const N = 300;
    for (let i = 0; i < N; i++) {
      const v0 = rand(8, 40), th = rand(-45, 135);   // 目标在右侧，采样有效方向区间
      const sim = simulate(cfg, v0, th);
      if (!sim.hitTarget) continue;
      // 轨迹离圆心的最小距离（近似"最优"）
      let minD = Infinity;
      for (const p of sim.path) {
        const dd = Math.hypot(p.x - cfg.targetX, p.y - cfg.targetY);
        if (dd < minD) minD = dd;
      }
      if (minD < bestDist) { bestDist = minD; best = { v0, th }; }
    }
    if (!best) return { solvable: false };
    // 直觉轨迹（同参数、无碰撞）
    const intu = simulate(cfg, best.v0, best.th, true);
    const d = Math.hypot(intu.landX - cfg.targetX, GROUND - BALL_R - cfg.targetY)
      / cfg.targetR;
    return { solvable: true, bestV0: best.v0, bestTheta: best.th,
      trapDepth: d, landIntuitive: intu.landX };
  }

  // 陷阱深度档位
  function bandOf(d) { return d < 1 ? 'shallow' : d < 3 ? 'mid' : 'deep'; }

  // 按模板采样一关的布局（15 模板：墙家族/障碍家族/目标位置家族/材质融合/热身）
  function sampleTemplate(tpl) {
    const walls = [], obstacles = [];
    const wall = (over = {}) => Object.assign({
      angle: rand(...RANGES.wallAngle), x: rand(...RANGES.wallX),
      y: rand(...RANGES.wallY), len: rand(...RANGES.wallLen),
      thickness: 22, e: rand(0.7, 0.85),
    }, over);
    const obs = (over = {}) => Object.assign({
      x: rand(...RANGES.obstacleX), y: rand(...RANGES.obstacleY),
      r: rand(...RANGES.obstacleR),
    }, over);
    const plank = (over = {}) => Object.assign({
      x: rand(...RANGES.obstacleX), y: rand(...RANGES.obstacleY),
      len: rand(30, 70), thickness: rand(12, 22),
      angle: rand(0, 80),
    }, over);
    let targetX = rand(...RANGES.targetX),
        targetY = rand(...RANGES.targetY),
        targetR = rand(...RANGES.targetR);

    switch (tpl) {
      case 'T1':   // 单墙（矮→高）
        walls.push(wall());
        break;
      case 'T2': { // 走廊：两墙平行（同角度）、y 相近、x 拉开
        const ang = rand(...RANGES.wallAngle);
        const y = rand(200, 350);
        const gap = rand(300, 420);
        walls.push(wall({ angle: ang, x: rand(340, 450), y,
          len: rand(200, 340) }),
                   wall({ angle: ang, x: rand(340, 450) + gap,
                     y: y + rand(-50, 50), len: rand(200, 340) }));
        break; }
      case 'T3': { // 台球角：两墙靠近、角度差大（L 形墙角，区别于 T2 走廊）
        const cx = rand(480, 620), cy = rand(200, 320);
        walls.push(wall({ angle: rand(0, 25), x: cx, y: cy,
          len: rand(150, 260) }),
                   wall({ angle: rand(45, 70), x: cx + rand(90, 170),
                     y: cy + rand(40, 110), len: rand(150, 260) }));
        break; }
      case 'T3':   // 台球角：双墙成角
        walls.push(wall({ x: rand(380, 520), y: rand(170, 270) }),
                   wall({ x: rand(600, 800), y: rand(320, 430),
                     angle: rand(30, 70) }));
        break;
      case 'T4':   // 之字墙：双墙上下错开
        walls.push(wall({ x: rand(380, 520), y: rand(360, 440) }),
                   wall({ x: rand(620, 800), y: rand(130, 230) }));
        break;
      case 'T5': { // 双材质：软墙+硬墙，y 相近 x 拉开（球先后撞两面比较材质）
        const y = rand(200, 330);
        walls.push(wall({ e: rand(0.55, 0.68), x: rand(360, 470), y,
          len: rand(200, 320) }),
                   wall({ e: rand(0.9, 0.98), x: rand(560, 700),
                     y: y + rand(-40, 40), len: rand(200, 320) }));
        break; }
      case 'T6': { // 街角：墙 + 障碍（障碍在墙-目标路径带上，真正挡路）
        walls.push(wall());
        const ox = (walls[0].x + targetX) / 2 + rand(-70, 70);
        obstacles.push(obs({ x: Math.max(300, Math.min(750, ox)),
          y: rand(280, 440), r: rand(16, 34) }));
        break; }
      case 'T7':   // 隧道：两大障碍夹通道（y 相同）
        {
          const y = rand(200, 420);
          obstacles.push(obs({ x: rand(430, 520), y, r: rand(30, 48) }),
                         obs({ x: rand(560, 660), y, r: rand(30, 48) }));
        }
        break;
      case 'T8':   // 挡路石：大障碍在发射点-目标连线附近
        {
          const mx = (LAUNCH.x + targetX) / 2 + rand(-50, 50);
          const my = (LAUNCH.y + targetY) / 2 + rand(-50, 50);
          obstacles.push(obs({ x: mx, y: my, r: rand(38, 55) }));
        }
        break;
      case 'T9':   // 碎石阵：3-4 小障碍
        {
          const n = 3 + Math.floor(_rand() * 2);
          for (let k = 0; k < n; k++) obstacles.push(obs({ r: rand(12, 22) }));
        }
        break;
      case 'T10': { // 近靶 + 随机混合障碍（2-3 个木板+球）
        targetX = rand(430, 560); targetY = rand(380, 480);
        const n = 2 + Math.floor(_rand() * 2);
        for (let k = 0; k < n; k++) {
          if (_rand() < 0.5) obstacles.push(plank());
          else obstacles.push(obs({ r: rand(16, 34) }));
        }
        break; }
      case 'T11': { // 远靶 + 挡路石 + 随机混合（大障碍挡路 + 2 个木板/球）
        targetX = rand(700, 820); targetY = rand(380, 480);
        const mx = (LAUNCH.x + targetX) / 2 + rand(-50, 50);
        const my = (LAUNCH.y + targetY) / 2 + rand(-50, 50);
        obstacles.push(obs({ x: mx, y: my, r: rand(38, 55) }));
        const n = 2 + Math.floor(_rand() * 2);
        for (let k = 0; k < n; k++) {
          if (_rand() < 0.5) obstacles.push(plank());
          else obstacles.push(obs({ r: rand(12, 22) }));
        }
        break; }
      case 'T12': { // 高悬目标 + 随机混合（3-5 个木板+球）
        targetX = rand(560, 780); targetY = rand(100, 260);
        const n = 3 + Math.floor(_rand() * 3);
        for (let k = 0; k < n; k++) {
          if (_rand() < 0.5) obstacles.push(plank());
          else obstacles.push(obs({ r: rand(12, 24) }));
        }
        break; }
      case 'T13':  // 蹦床街角：高弹墙 + 障碍
        walls.push(wall({ e: rand(0.92, 0.98) }));
        obstacles.push(obs());
        break;
      case 'T14':  // 沙袋隧道：低弹墙 + 双大障碍
        walls.push(wall({ e: rand(0.55, 0.65) }));
        {
          const y = rand(200, 420);
          obstacles.push(obs({ x: rand(430, 520), y, r: rand(30, 48) }),
                         obs({ x: rand(560, 660), y, r: rand(30, 48) }));
        }
        break;
      case 'T15':  // 空地：无障碍（热身/基线）
        targetX = rand(500, 800); targetY = rand(380, 480);
        break;
    }
    return { tpl, walls, obstacles, targetX, targetY, targetR };
  }

  // 生成一个关卡；trapBand: 'shallow'|'mid'|'deep'|null(任意)；
  // template: 'T1'..'T15' | null(随机)
  // 拒绝采样：不可解或档位不符 → 重采（有限次数，防无限循环）
  function generate(trapBand = null, template = null) {
    const tpl = template || TEMPLATES[Math.floor(_rand() * TEMPLATES.length)];
    let last = null;
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 400; i++) {
        const s = sampleTemplate(tpl);
        const cfg = { template: s.tpl, walls: s.walls,
          obstacles: s.obstacles,
          targetX: s.targetX, targetY: s.targetY, targetR: s.targetR };
        // 障碍不得与目标区重叠（目标几乎不可达）
        let conflict = true, guard = 0;
        while (conflict && guard++ < 30) {
          conflict = false;
          for (const o of cfg.obstacles) {
            const oR = o.r !== undefined ? o.r : Math.max(o.len, o.thickness) / 2;
            if (Math.hypot(o.x - cfg.targetX, o.y - cfg.targetY) <
                oR + cfg.targetR + 20) {
              o.x = rand(...RANGES.obstacleX);
              o.y = rand(...RANGES.obstacleY);
              conflict = true;
            }
          }
        }
        const a = analyze(cfg);
        if (!a.solvable) { last = Object.assign(cfg, a); continue; }
        a.band = bandOf(a.trapDepth);
        if (round === 1 || !trapBand || a.band === trapBand) {
          return Object.assign(cfg, a);
        }
        last = Object.assign(cfg, a);
      }
    }
    // 兜底：返回最后一次尝试（可能不可解，但绝不无限递归）
    return last || { template: 'T1',
      walls: [{ angle: 20, x: 460, y: 260, len: 220, thickness: 22, e: 0.8 }],
      obstacles: [],
      targetX: 650, targetY: 400, targetR: 40, solvable: false, band: 'mid' };
  }

  // 墙法向量（与 wallEndpoints 一致；右法向量）
  function wallNormal(cfg) {
    const w = wallEndpoints(cfg);
    const wx = w.bx - w.ax, wy = w.by - w.ay;
    const L = Math.hypot(wx, wy) || 1;
    return { nx: -wy / L, ny: wx / L };
  }

  // 镜面反射速度（弹性系数 e）
  function reflect(vx, vy, nx, ny, e) {
    const dot = vx * nx + vy * ny;
    if (dot >= 0) return { vx, vy };   // 已远离墙
    return { vx: vx - 2 * dot * nx * e, vy: vy - 2 * dot * ny * e };
  }

  return { simulate, analyze, generate, bandOf, RANGES, TEMPLATES,
    wallEndpoints, wallNormal, reflect, distToSeg, collidersOf, seed,
    resetSeed };
})();

if (typeof window !== 'undefined') window.Gen = Gen;
if (typeof module !== 'undefined') module.exports = Gen;
