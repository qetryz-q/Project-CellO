import { wrapAngle, getLight, getLightAt, getLightAngle, cloneGenome } from './config.js?v=1795875229';
import { spawnFood, spawnParticle, removeCell, linkCells, divideCell } from './genetics.js?v=1795875229';

const CELL_SIZE = 44;

function ensureGrids(w) {
  if (w._gridCols && w._gridRadius === w.radius) return;
  w._gridRadius = w.radius;
  const cols = Math.ceil((w.radius * 2) / CELL_SIZE) + 2;
  const total = cols * cols;
  w._gridCols = cols;
  w._gridHalf = (cols * CELL_SIZE) * 0.5;
  w._invCell = 1 / CELL_SIZE;
  w._cGrid = Array.from({ length: total }, () => []);
  w._fGrid = Array.from({ length: total }, () => []);
}

function getEffectiveArmor(c) {
  const m = c.genome.modes[c.modeIdx];
  if (m && m.type === 'keratinocyte') return 0.88 * (c._armor ?? 1.0);
  let shield = 0;
  for (let i = 0; i < c.links.length; i++) {
    const l = c.links[i], o = l.a === c ? l.b : l.a;
    if (o.genome.modes[o.modeIdx]?.type === 'keratinocyte') shield += 0.42 * (o._armor ?? 1.0);
  }
  return Math.min(0.72, shield);
}

function applyArmoredDamage(c, rawDmg, shredMult = 1.0) {
  const m = c.genome.modes[c.modeIdx];
  let blocked = 0;
  if (m && m.type === 'keratinocyte') {
    const cur = c._armor ?? 1.0;
    blocked = 0.90 * cur;
    c._armor = Math.max(0, cur - rawDmg * 0.75 * shredMult);
    if (c._armor <= 0.02) c.energy -= rawDmg * 0.35;
  } else {
    const q = [{ cell: c, d: 0 }];
    const vis = new Set([c]);
    let qi = 0;
    while (qi < q.length && vis.size < 24) {
      const { cell: curC, d } = q[qi++];
      if (d >= 4) continue;
      for (let i = 0; i < curC.links.length; i++) {
        const l = curC.links[i], o = l.a === curC ? l.b : l.a;
        if (vis.has(o)) continue;
        vis.add(o);
        const nd = d + 1;
        if (o.genome.modes[o.modeIdx]?.type === 'keratinocyte') {
          const cur = o._armor ?? 1.0;
          if (cur > 0.01) {
            blocked += (nd === 1 ? 0.82 : 0.68) * cur;
            o._armor = Math.max(0, cur - rawDmg * (nd === 1 ? 0.80 : 0.70) * shredMult);
            o.energy -= rawDmg * (nd === 1 ? 0.18 : 0.14);
          }
        }
        if (vis.size < 24) q.push({ cell: o, d: nd });
      }
    }
    if (blocked > 0.88) blocked = 0.88;
  }
  return rawDmg * (1 - blocked);
}

export function stepWorld(w, cfg, turbo = false) {
  w.ticks++;
  ensureGrids(w);

  const light = getLight(cfg);
  const cols = w._gridCols;
  const half = w._gridHalf;
  const invCell = w._invCell;
  const cGrid = w._cGrid;
  const fGrid = w._fGrid;
  const totalBuckets = cGrid.length;

  for (let i = 0; i < totalBuckets; i++) {
    cGrid[i].length = 0;
    fGrid[i].length = 0;
  }

  const areaScale = Math.max(1, Math.min(8, Math.round((w.radius / 540) ** 1.5)));
  for (let fs = 0; fs < areaScale; fs++) {
    if (Math.random() < cfg.foodRate && w.foods.length < w.maxFood) spawnFood(w);
  }

  // Броуновское движение еды + укладка в сетку fGrid
  const maxFoodR = w.radius - 10;
  const maxFoodR2 = maxFoodR * maxFoodR;
  const foods = w.foods;
  for (let i = 0; i < foods.length; i++) {
    const fd = foods[i];
    fd.vx = (fd.vx || 0) * 0.92 + (Math.random() - 0.5) * 0.14;
    fd.vy = (fd.vy || 0) * 0.92 + (Math.random() - 0.5) * 0.14;
    fd.x += fd.vx;
    fd.y += fd.vy;
    const d2 = fd.x * fd.x + fd.y * fd.y;
    if (d2 > maxFoodR2) {
      const d = Math.sqrt(d2);
      fd.x = (fd.x / d) * maxFoodR;
      fd.y = (fd.y / d) * maxFoodR;
      fd.vx *= -0.5; fd.vy *= -0.5;
    }
    const gx = Math.max(0, Math.min(cols - 1, ((fd.x + half) * invCell) | 0));
    const gy = Math.max(0, Math.min(cols - 1, ((fd.y + half) * invCell) | 0));
    fGrid[gy * cols + gx].push(fd);
  }

  for (let i = w.radZones.length - 1; i >= 0; i--) {
    w.radZones[i].life -= 0.0018;
    if (w.radZones[i].life <= 0) w.radZones.splice(i, 1);
  }

  for (let i = w.chems.length - 1; i >= 0; i--) {
    const ch = w.chems[i];
    ch.life -= 0.0045;
    ch.r += 0.14;
    if (ch.life <= 0) w.chems.splice(i, 1);
  }

  // Укладка клеток в cGrid
  const cells = w.cells;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const gx = Math.max(0, Math.min(cols - 1, ((c.x + half) * invCell) | 0));
    const gy = Math.max(0, Math.min(cols - 1, ((c.y + half) * invCell) | 0));
    c._gx = gx;
    c._gy = gy;
    cGrid[gy * cols + gx].push(c);
  }

  // 1. Сигналы S1..S4 (сенсоры работают по пространственной сетке)
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const mode = c.genome.modes[c.modeIdx] || c.genome.modes[0];
    const sigs = c.signals;
    sigs[0] *= 0.82; sigs[1] *= 0.82; sigs[2] *= 0.82; sigs[3] *= 0.82;

    if (mode.type === 'neurocyte') {
      const nMode = mode.neuroMode || 'osc';
      const rawIn = sigs[mode.sigIn || 0] || 0;
      const rawFreqIn = sigs[mode.sigInFreq ?? mode.sigIn ?? 0] || 0;
      const mult = mode.sigMult ?? 0;
      const bias = mode.sigBias ?? 0;
      const fMult = mode.freqMult ?? 0;
      let out = 0;

      if (nMode === 'osc') {
        const gate = Math.abs(mult) < 0.05 ? 1.0 : Math.max(0, Math.min(1.5, rawIn * mult + bias));
        const freqScale = Math.max(0.1, 1 + rawFreqIn * fMult);
        c._oscPhase = (c._oscPhase ?? (c.age * 0.08 * (mode.oscFreq || 1.0))) + 0.08 * (mode.oscFreq || 1.0) * freqScale;
        out = Math.sin(c._oscPhase) * gate;
      } else if (nMode === 'amp') {
        out = Math.tanh(rawIn * (Math.abs(mult) < 0.01 ? 1.0 : mult) + bias);
      } else if (nMode === 'thresh') {
        const act = rawIn * (Math.abs(mult) < 0.01 ? 1.0 : mult) + bias;
        out = act >= 0.45 ? 1.0 : (act <= -0.45 ? -1.0 : 0.0);
      } else if (nMode === 'memory') {
        const prev = c._mem || 0;
        const drive = rawIn * (Math.abs(mult) < 0.01 ? 1.0 : mult) + bias;
        c._mem = Math.max(-1, Math.min(1, prev * 0.965 + drive * 0.075));
        out = c._mem;
      }

      sigs[mode.sigOut || 0] = out;
      c.energy -= Math.abs(out) * 0.00018;
    } else if (mode.type === 'stereocyte') {
      if (turbo && ((w.ticks + c.id) & 1)) continue;
      const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
      const rx = -fy, ry = fx;
      let steer = 0;
      const range2 = 380 * 380;
      const rCells = 9;
      const gx0 = Math.max(0, c._gx - rCells), gx1 = Math.min(cols - 1, c._gx + rCells);
      const gy0 = Math.max(0, c._gy - rCells), gy1 = Math.min(cols - 1, c._gy + rCells);

      if (mode.senseTarget === 'food') {
        for (let gy = gy0; gy <= gy1; gy++) {
          const row = gy * cols;
          for (let gx = gx0; gx <= gx1; gx++) {
            const b = fGrid[row + gx];
            for (let k = 0; k < b.length; k++) {
              const fd = b[k];
              const dx = fd.x - c.x, dy = fd.y - c.y;
              const d2 = dx * dx + dy * dy;
              if (d2 < range2 && d2 > 4) {
                const d = Math.sqrt(d2);
                steer += ((dx * rx + dy * ry) / d) * (2600 / (d2 + 450));
              }
            }
          }
        }
        for (let k = 0; k < w.chems.length; k++) {
          const ch = w.chems[k];
          if (ch.type !== 'smell') continue;
          const dx = ch.x - c.x, dy = ch.y - c.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < range2 && d2 > 4) {
            const d = Math.sqrt(d2);
            steer += ((dx * rx + dy * ry) / d) * (1200 / (d2 + 300)) * ch.life;
          }
        }
      } else if (mode.senseTarget === 'cell') {
        for (let gy = gy0; gy <= gy1; gy++) {
          const row = gy * cols;
          for (let gx = gx0; gx <= gx1; gx++) {
            const b = cGrid[row + gx];
            for (let k = 0; k < b.length; k++) {
              const o = b[k];
              if (o.genome.id === c.genome.id) continue;
              const dx = o.x - c.x, dy = o.y - c.y;
              const d2 = dx * dx + dy * dy;
              if (d2 < range2 && d2 > 4) {
                const d = Math.sqrt(d2);
                steer += ((dx * rx + dy * ry) / d) * (1800 / (d2 + 300));
              }
            }
          }
        }
      } else {
        steer = Math.sin(c.angle);
      }
      sigs[mode.sigOut || 0] = Math.tanh(steer * 1.15);
    } else if (mode.type === 'senseocyte') {
      if (turbo && ((w.ticks + c.id) & 1)) continue;
      let val = 0;
      const range2 = 170 * 170;
      const rCells = 4;
      const gx0 = Math.max(0, c._gx - rCells), gx1 = Math.min(cols - 1, c._gx + rCells);
      const gy0 = Math.max(0, c._gy - rCells), gy1 = Math.min(cols - 1, c._gy + rCells);
      if (mode.senseTarget === 'light') {
        val = Math.min(1, getLightAt(cfg, c.x, c.y, w.radius));
      } else if (mode.senseTarget === 'food') {
        for (let gy = gy0; gy <= gy1; gy++) {
          const row = gy * cols;
          for (let gx = gx0; gx <= gx1; gx++) {
            const b = fGrid[row + gx];
            for (let k = 0; k < b.length; k++) {
              const fd = b[k];
              if ((fd.x - c.x) ** 2 + (fd.y - c.y) ** 2 < range2) val += 0.25;
            }
          }
        }
      } else {
        for (let gy = gy0; gy <= gy1; gy++) {
          const row = gy * cols;
          for (let gx = gx0; gx <= gx1; gx++) {
            const b = cGrid[row + gx];
            for (let k = 0; k < b.length; k++) {
              const o = b[k];
              if (o.genome.id !== c.genome.id && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < range2) val += 0.35;
            }
          }
        }
      }
      sigs[mode.sigOut || 0] = Math.min(1, val);
    }
  }

  // 2. Жёсткие связи Adhesin (3 итерации)
  const links = w.links;
  for (let iter = 0; iter < 5; iter++) {
    for (let i = links.length - 1; i >= 0; i--) {
      const l = links[i];
      const a = l.a, b = l.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const splitEase = (a._splitAnim > 0 && a._splitPartner === b) ? (1 - a._splitAnim * 0.44) : 1;
      const target = (a.r + b.r) * (1 + (l.stretchOffset || 0)) * splitEase;
      const isBone = a.genome.modes[a.modeIdx]?.type === 'osteocyte' || b.genome.modes[b.modeIdx]?.type === 'osteocyte';
      if (iter === 0 && dist > target * (isBone ? 8.5 : 4.6)) {
        a.links = a.links.filter(x => x !== l);
        b.links = b.links.filter(x => x !== l);
        links.splice(i, 1);
        continue;
      }
      const nx = dx / dist, ny = dy / dist;
      const invAs = (a._grip || 0) > 0.15 ? 1 / (1 + a._grip * 6.0) : 1.0;
      const invBs = (b._grip || 0) > 0.15 ? 1 / (1 + b._grip * 6.0) : 1.0;
      const wAs = (2 * invAs) / (invAs + invBs), wBs = (2 * invBs) / (invAs + invBs);
      const corr = (dist - target) * (isBone ? 0.62 : 0.42);
      a.x += nx * corr * wAs; a.y += ny * corr * wAs;
      b.x -= nx * corr * wBs; b.y -= ny * corr * wBs;

      if (iter === 0) {
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        a.vx += nx * vn * 0.35; a.vy += ny * vn * 0.35;
        b.vx -= nx * vn * 0.35; b.vy -= ny * vn * 0.35;

        const ma = a.genome.modes[a.modeIdx];
        const mb = b.genome.modes[b.modeIdx];
        const pa = ma?.nutrientPriority ?? 1.0;
        const pb = mb?.nutrientPriority ?? 1.0;
        const totalE = a.energy + b.energy;
        const floor = Math.min(0.42, totalE * 0.45);
        const surplus = Math.max(0, totalE - floor * 2);
        const desiredA = floor + surplus * (pa / (pa + pb));
        let flow = (desiredA - a.energy) * 0.24; if (a.energy < 0.78 && b.energy > 1.3) flow += 0.018; if (b.energy < 0.78 && a.energy > 1.3) flow -= 0.018;
        if (ma?.type === 'lipocyte' && b.energy < 1.1 && a.energy > 1.2) flow -= 0.02;
        if (mb?.type === 'lipocyte' && a.energy < 1.1 && b.energy > 1.2) flow += 0.02;
        const isVasc = ma?.type === 'vasculocyte' || mb?.type === 'vasculocyte';
        if (isVasc) flow = (desiredA - a.energy) * 0.45;
        const maxFlow = isVasc ? 0.24 : ((ma?.type === 'lipocyte' || mb?.type === 'lipocyte') ? 0.012 : 0.065);
        if (flow > maxFlow) flow = maxFlow;
        else if (flow < -maxFlow) flow = -maxFlow;
        a.energy += flow;
        b.energy -= flow;

        const sa = a.signals, sb = b.signals;
        for (let s = 0; s < 4; s++) {
          const avg = (sa[s] + sb[s]) * 0.5;
          const sigK = isVasc ? 0.96 : 0.72;
          sa[s] += (avg - sa[s]) * sigK;
          sb[s] += (avg - sb[s]) * sigK;
        }

        let bendTarget = 0;
        if (ma?.type === 'myocyte') bendTarget += (sa[ma.sigIn || 0] || 0) * (ma.sigMult ?? 0) * 0.52;
        if (mb?.type === 'myocyte') bendTarget -= (sb[mb.sigIn || 0] || 0) * (mb.sigMult ?? 0) * 0.52;
        bendTarget = Math.max(-0.95, Math.min(0.95, bendTarget));
        const prevBend = l.bendOffset || 0;
        l.bendOffset = prevBend + (bendTarget - prevBend) * 0.36;

        let stretchTarget = 0;
        if (ma?.type === 'myocyte') stretchTarget += (sa[ma.sigInContract ?? ma.sigIn ?? 0] || 0) * (ma.myoContract || 0) * 0.12;
        if (mb?.type === 'myocyte') stretchTarget += (sb[mb.sigInContract ?? mb.sigIn ?? 0] || 0) * (mb.myoContract || 0) * 0.12;
        stretchTarget = Math.max(-0.38, Math.min(0.48, stretchTarget));
        const prevSt = l.stretchOffset || 0;
        l.stretchOffset = prevSt + (stretchTarget - prevSt) * 0.34;
        const dSt = l.stretchOffset - prevSt;
        if (Math.abs(dSt) > 0.001) {
          const invA0 = (a._grip || 0) > 0.15 ? 1 / (1 + a._grip * 6.0) : 1.0;
          const invB0 = (b._grip || 0) > 0.15 ? 1 / (1 + b._grip * 6.0) : 1.0;
          const wA0 = (2 * invA0) / (invA0 + invB0);
          const wB0 = (2 * invB0) / (invA0 + invB0);
          const push = dSt * (a.r + b.r) * 0.55;
          a.vx -= nx * push * wA0; a.vy -= ny * push * wA0;
          b.vx += nx * push * wB0; b.vy += ny * push * wB0;
        }
      }

      const bo = l.bendOffset || 0;
      // Физика краевых якорей P_A <-> P_B (как в оригинальном Cell Lab)
      const angA = a.angle + l.relA + bo;
      const angB = b.angle + l.relB - bo;
      const stScale = 1 + (l.stretchOffset || 0);
      const rAx = Math.cos(angA) * a.r * stScale, rAy = Math.sin(angA) * a.r * stScale;
      const rBx = Math.cos(angB) * b.r * stScale, rBy = Math.sin(angB) * b.r * stScale;
      const gx = (b.x + rBx) - (a.x + rAx);
      const gy = (b.y + rBy) - (a.y + rAy);

      // Возврат клеток обратно на ось стыка с учётом прилипания к дну (якорь)
      const invA = (a._grip || 0) > 0.15 ? 1 / (1 + a._grip * 6.0) : 1.0;
      const invB = (b._grip || 0) > 0.15 ? 1 / (1 + b._grip * 6.0) : 1.0;
      const wA = (2 * invA) / (invA + invB);
      const wB = (2 * invB) / (invA + invB);
      a.x += gx * 0.22 * wA; a.y += gy * 0.22 * wA;
      b.x -= gx * 0.22 * wB; b.y -= gy * 0.22 * wB;
      if (iter === 0 && (a.genome.modes[a.modeIdx]?.type === 'myocyte' || b.genome.modes[b.modeIdx]?.type === 'myocyte')) {
        a.vx += gx * 0.45 * wA; a.vy += gy * 0.45 * wA;
        b.vx -= gx * 0.45 * wB; b.vy -= gy * 0.45 * wB;
      }

      // Крутящий момент (r x F) на обе мембраны
      const tA = (rAx * gy - rAy * gx) / (a.r * a.r + 1);
      const tB = (rBx * (-gy) - rBy * (-gx)) / (b.r * b.r + 1);
      a.angle = wrapAngle(a.angle + Math.max(-0.22, Math.min(0.22, tA * 0.28)));
      b.angle = wrapAngle(b.angle + Math.max(-0.22, Math.min(0.22, tB * 0.28)));

      // Упругая пружина встречного выравнивания краёв
      const relErr = wrapAngle((b.angle + l.relB - bo + Math.PI) - (a.angle + l.relA + bo));
      const angK = isBone ? 0.28 : 0.14;
      a.angle = wrapAngle(a.angle + relErr * angK);
      b.angle = wrapAngle(b.angle - relErr * angK);
    }
  }

  // 3. Обновление клеток (поедание еды и столкновения — только по 3×3 соседям в сетке!)
  const toSpawn = [];
  for (let i = cells.length - 1; i >= 0; i--) {
    const c = cells[i];
    const mode = c.genome.modes[c.modeIdx] || c.genome.modes[0];
    c.age++;
    if (c._fusionCooldown > 0) c._fusionCooldown--;
    if (c._splitAnim > 0) {
      c._splitAnim = Math.max(0, c._splitAnim - 0.045);
      if (c._splitAnim === 0) c._splitPartner = null;
    }
    const maxConnPrep = mode.maxConnections ?? 4;
    if (!mode.neverSplit && !c._fusionCooldown && mode.type !== 'gametocyte' && !c._dormant && c.links.length <= maxConnPrep && mode.splitMass > 0.2) {
      const ratio = c.energy / mode.splitMass;
      c._mitosisPrep = ratio > 0.78 ? Math.min(1, (ratio - 0.78) / 0.22) : 0;
    } else {
      c._mitosisPrep = 0;
    }

    const coopMult = c.links.length === 0 ? 1.18 : (c.links.length >= 2 ? 0.78 : 0.90);
    let drain = ((mode.type === 'lipocyte' ? 0.00048 : (mode.type === 'devorocyte' ? 0.00195 : 0.00088)) + c.mass * 0.00028) * coopMult;
    if (c.age > 14000) drain += (c.age - 14000) * 0.0000018;
    const sig = c.signals[mode.sigIn || 0] || 0;

    if (mode.type === 'photocyte') {
      let crowd = 0;
      const px0 = Math.max(0, c._gx - 1), px1 = Math.min(cols - 1, c._gx + 1);
      const py0 = Math.max(0, c._gy - 1), py1 = Math.min(cols - 1, c._gy + 1);
      const shR2 = (c.r * 3.1) ** 2;
      for (let py = py0; py <= py1; py++) {
        const prow = py * cols;
        for (let px = px0; px <= px1; px++) {
          const pb = cGrid[prow + px];
          for (let pk = 0; pk < pb.length; pk++) {
            const po = pb[pk];
            if (po !== c && (po.x - c.x) ** 2 + (po.y - c.y) ** 2 < shR2) crowd++;
          }
        }
      }
      const shade = 1 / (1 + Math.max(0, crowd - (c.links.length > 0 ? 2 : 0)) * 0.24);
      const locL = getLightAt(cfg, c.x, c.y, w.radius);
      const nBoost = c.links.some(l => (l.a === c ? l.b : l.a).genome.modes[(l.a === c ? l.b : l.a).modeIdx]?.type === 'nitrocyte') ? 1.24 : 1.0;
      c.energy += locL * 0.0046 * shade * nBoost;
    } else if (mode.type === 'flagellocyte') {
      const sig2 = c.signals[mode.sigIn2 ?? mode.sigIn ?? 0] || 0;
      const f = Math.max(0, Math.min(0.75, mode.swimForce + sig * (mode.sigMult || 0) * 0.42));
      if (Math.abs(mode.sigMult2 || 0) > 0.02) {
        c.angle = wrapAngle(c.angle + sig2 * mode.sigMult2 * 0.045);
      }
      c.vx += Math.cos(c.angle) * f;
      c.vy += Math.sin(c.angle) * f;
      c.tailPhase += 0.22 + f * 0.9;
      drain += f * 0.0038;
    } else if (mode.type === 'buoyocyte') {
      const bForce = (mode.buoyancy ?? 0.8) + sig * (mode.sigMult || 0) * 0.8;
      c.vy -= bForce * cfg.gravity * 2.6;
    } else if (mode.type === 'secrocyte') {
      const sig2 = c.signals[mode.sigIn2 ?? mode.sigIn ?? 0] || 0;
      const active1 = Math.abs(mode.sigMult || 0) < 0.05 || sig * (mode.sigMult || 1) > 0.2;
      const active2 = Math.abs(mode.sigMult2 || 0) >= 0.05 && sig2 * mode.sigMult2 > 0.2;
      if ((active1 || active2) && c.age % 35 === 0 && c.energy > 0.6 && w.chems.length < 45) {
        const emitType = active2 && !active1 ? (mode.secType === 'toxin' ? 'smell' : 'toxin') : (mode.secType || 'toxin');
        w.chems.push({ x: c.x, y: c.y, r: c.r + 6, type: emitType, ownerGenomeId: c.genome.id, life: 1.0 });
        c.energy -= 0.05;
      }
    } else if (mode.type === 'stemocyte') {
      const sig2 = c.signals[mode.sigIn2 ?? mode.sigIn ?? 0] || 0;
      const m1 = Math.abs(mode.sigMult || 0) < 0.05 ? 1.0 : mode.sigMult;
      if (sig * m1 > 0.45) {
        c.modeIdx = mode.child1;
        if (!turbo) spawnParticle(w, c.x, c.y, '#38bdf8', 4);
      } else if (Math.abs(mode.sigMult2 || 0) >= 0.05 && sig2 * mode.sigMult2 > 0.45) {
        c.modeIdx = mode.child2;
        if (!turbo) spawnParticle(w, c.x, c.y, '#f472b6', 4);
      }
    } else if (mode.type === 'myocyte') {
      const sigContract = c.signals[mode.sigInContract ?? mode.sigIn ?? 0] || 0;
      const sigLift = c.signals[mode.sigInLift ?? mode.sigIn ?? 0] || 0;
      const sigTurn = c.signals[mode.sigInTurn ?? mode.sigIn ?? 0] || 0;
      const targetBend = Math.max(-0.85, Math.min(0.85, sig * (mode.sigMult ?? 0) * 0.55));
      c._bend = (c._bend || 0) + (targetBend - (c._bend || 0)) * 0.34;
      const targetSt = Math.max(-0.38, Math.min(0.46, sigContract * (mode.myoContract || 0) * 0.32));
      c._stretch = (c._stretch || 0) + (targetSt - (c._stretch || 0)) * 0.34;
      const dSig = sigLift - (c._prevSig ?? sigLift);
      c._prevSig = sigLift;
      if (Math.abs(mode.myoLift || 0) > 0.02) {
        // Прилипание к дну в противофазе (90°): +1 якорит при растяжении, -1 якорит при сжатии
        const phaseGrip = Math.tanh(dSig * 22) * mode.myoLift;
        c._grip = Math.max(0, phaseGrip);
      } else {
        c._grip = 0;
      }
      if (Math.abs(mode.myoTurn || 0) > 0.02) {
        const dAng = sigTurn * mode.myoTurn * 0.045;
        c.angle = wrapAngle(c.angle + dAng);
        for (let li = 0; li < c.links.length; li++) {
          const lk = c.links[li], other = lk.a === c ? lk.b : lk.a;
          other.angle = wrapAngle(other.angle + dAng * 0.75);
        }
      }
      drain += (Math.abs(c._stretch) + Math.abs(sig * (mode.sigMult || 0)) * 0.15 + Math.abs(sigTurn * (mode.myoTurn || 0)) * 0.12) * 0.0008;
    } else if (mode.type === 'nitrocyte') {
      drain += 0.00045;
    } else if (mode.type === 'ciliocyte') {
      // Ресничный насос: канал 1 — всасывание/отталкивание, канал 2 — закручивание потока
      const sig2 = c.signals[mode.sigIn2 ?? mode.sigIn ?? 0] || 0;
      const dir = Math.abs(mode.sigMult || 0) > 0.05 ? Math.sign(sig * mode.sigMult || 1) : 1;
      const swirl = sig2 * (mode.sigMult2 || 0) * 0.35;
      const pullR2 = 105 * 105;
      for (let fi = 0; fi < w.foods.length; fi++) {
        const fd = w.foods[fi];
        const dx = c.x - fd.x, dy = c.y - fd.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 4 && d2 < pullR2) {
          const d = Math.sqrt(d2);
          const falloff = 1 - d / 105;
          const f = falloff * 0.42 * dir;
          const nx = dx / d, ny = dy / d;
          fd.x += nx * f - ny * falloff * swirl;
          fd.y += ny * f + nx * falloff * swirl;
        }
      }
      drain += 0.00055;
    } else if (mode.type === 'sporocyte') {
      // Анабиоз: канал 1 — уход в спячку, канал 2 — принудительное пробуждение
      const sig2 = c.signals[mode.sigIn2 ?? mode.sigIn ?? 0] || 0;
      const sigSleep = (mode.sigMult || 0) !== 0 && (sig * mode.sigMult > 0.35);
      const sigWake = (mode.sigMult2 || 0) !== 0 && (sig2 * mode.sigMult2 > 0.35);
      c._dormant = !sigWake && (c.energy < 0.72 || sigSleep);
      if (c._dormant) drain *= 0.08;
    } else if (mode.type === 'spinocyte') {
      drain += 0.00045;
    } else if (mode.type === 'gametocyte') {
      drain += 0.00035;
    } else if (mode.type === 'vasculocyte') { drain += 0.00035;
    } else if (mode.type === 'osteocyte') { drain += 0.00040;
    } else if (mode.type === 'macrophage') {
      drain += 0.00075;
      for (let k = 0; k < w.chems.length; k++) {
        const ch = w.chems[k];
        if (ch.type === 'toxin' && ch.ownerGenomeId !== c.genome.id && (c.x - ch.x) ** 2 + (c.y - ch.y) ** 2 < 95 * 95) ch.life -= 0.035;
      }
    } else if (mode.type === 'hemostocyte') {
      drain += 0.00065;
      for (let li = 0; li < c.links.length; li++) {
        const o = c.links[li].a === c ? c.links[li].b : c.links[li].a, om = o.genome.modes[o.modeIdx];
        if (om?.type === 'keratinocyte' && (o._armor ?? 1) < 1.0 && c.energy > 0.55) { o._armor = Math.min(1.0, (o._armor ?? 1) + 0.016); c.energy -= 0.0025; }
        if (o.energy < 0.75 && c.energy > 0.95) { o.energy += 0.015; c.energy -= 0.015; }
      }
    } else if (mode.type === 'electrocyte') {
      drain += 0.00060;
      const m1 = Math.abs(mode.sigMult || 0) < 0.05 ? 1.0 : mode.sigMult;
      const fire = Math.abs(mode.sigMult || 0) < 0.05 ? true : (sig * m1 > 0.40);
      if (fire && c.age % 22 === 0 && c.energy > 0.95) {
        let hit = false;
        const ex0 = Math.max(0, c._gx - 2), ex1 = Math.min(cols - 1, c._gx + 2), ey0 = Math.max(0, c._gy - 2), ey1 = Math.min(cols - 1, c._gy + 2);
        for (let gy = ey0; gy <= ey1; gy++) for (let gx = ex0; gx <= ex1; gx++) {
          const b = cGrid[gy * cols + gx];
          for (let k = 0; k < b.length; k++) {
            const o = b[k];
            if (o.genome.id !== c.genome.id && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < 68 * 68) {
              o.vx *= 0.15; o.vy *= 0.15; o.signals[0] = o.signals[1] = o.signals[2] = o.signals[3] = 0;
              o.energy -= applyArmoredDamage(o, 0.055, 1.2); hit = true;
            }
          }
        }
        if (hit) { c.energy -= 0.16; if (!turbo) spawnParticle(w, c.x, c.y, '#facc15', 7); }
      }
    } else if (mode.type === 'barocyte') {
      drain += 0.00040;
      if (Math.hypot(c.x, c.y) + c.r > w.radius - 6) c.signals[mode.sigOut || 0] = 1.0;
    } else if (mode.type === 'keratinocyte') {
      if (c._armor === undefined) c._armor = 1.0;
      drain += 0.00085;
      if (c._armor < 1.0 && c.energy > 0.65) {
        c._armor = Math.min(1.0, c._armor + 0.0075);
        drain += 0.0038;
      }
    }

    if (w.chems.length > 0) {
      for (let k = 0; k < w.chems.length; k++) {
        const ch = w.chems[k];
        if (ch.type !== 'toxin' || ch.ownerGenomeId === c.genome.id) continue;
        if ((c.x - ch.x) ** 2 + (c.y - ch.y) ** 2 < (ch.r + c.r) ** 2) {
          c.energy -= applyArmoredDamage(c, 0.022 * ch.life, 1.8);
        }
      }
    }

    c.energy -= drain;


    const gx0 = Math.max(0, c._gx - 1), gx1 = Math.min(cols - 1, c._gx + 1);
    const gy0 = Math.max(0, c._gy - 1), gy1 = Math.min(cols - 1, c._gy + 1);

    // Поедание еды через fGrid (O(1)!)
    if (mode.type === 'phagocyte' || mode.type === 'devorocyte') {
      const eatBonus = mode.type === 'phagocyte' ? 1.0 : 0.02;
      let ate = false;
      for (let gy = gy0; gy <= gy1 && !ate; gy++) {
        const row = gy * cols;
        for (let gx = gx0; gx <= gx1 && !ate; gx++) {
          const b = fGrid[row + gx];
          for (let k = b.length - 1; k >= 0; k--) {
            const fd = b[k];
            if (fd._eaten) continue;
            const dx = fd.x - c.x, dy = fd.y - c.y;
            const rr = c.r + (fd.r || 3.4) + 4.5;
            if (dx * dx + dy * dy < rr * rr) {
              c.energy += fd.val * eatBonus * (cfg.foodNutrition ?? 1.0);
              fd._eaten = true;
              if (!turbo) spawnParticle(w, fd.x, fd.y, '#4ade80', 3);
              ate = true;
              break;
            }
          }
        }
      }
    }

    // Столкновения и атаки через cGrid
    for (let gy = gy0; gy <= gy1; gy++) {
      const row = gy * cols;
      for (let gx = gx0; gx <= gx1; gx++) {
        const bucket = cGrid[row + gx];
        for (let j = 0; j < bucket.length; j++) {
          const o = bucket[j];
          if (o.id <= c.id) continue;
          const dx = o.x - c.x, dy = o.y - c.y;
          const minD = c.r + o.r;
          const d2 = dx * dx + dy * dy;
          if (d2 < minD * minD && d2 > 0.0001) {
            const d = Math.sqrt(d2);
            let isLinked = false;
            for (let k = 0; k < c.links.length; k++) {
              const l = c.links[k];
              if (l.a === o || l.b === o) { isLinked = true; break; }
            }
            if (!isLinked) {
              const overlap = (minD - d) * 0.35;
              const oMode = o.genome.modes[o.modeIdx];
              // Слияние двух Гаметоцитов -> зигота с кроссинговером генов
              if (mode.type === 'gametocyte' && oMode?.type === 'gametocyte' && o.energy > 0 && c.energy > 0) {
                const mixedModes = c.genome.modes.map((gm, idx) => ({ ...(Math.random() < 0.5 ? gm : (o.genome.modes[idx] || gm)) }));
                c.genome = { id: c.genome.id, name: c.genome.name, modes: mixedModes };
                c.x = (c.x + o.x) * 0.5; c.y = (c.y + o.y) * 0.5;
                c.vx = (c.vx + o.vx) * 0.5; c.vy = (c.vy + o.vy) * 0.5;
                c.energy = Math.min(3.5, c.energy + o.energy);
                c.modeIdx = mode.child1 ?? 0;
                c.generation = Math.max(c.generation, o.generation) + 1;
                c._fusionCooldown = 60;
                c._splitAnim = 0.85; c._splitAxis = Math.atan2(dy, dx);
                const oLinks = o.links.map(l => l.a === o ? { nb: l.b, oRel: l.relA, nbRel: l.relB } : { nb: l.a, oRel: l.relB, nbRel: l.relA });
                for (let li = o.links.length - 1; li >= 0; li--) {
                  const lk = o.links[li], nb = lk.a === o ? lk.b : lk.a;
                  nb.links = nb.links.filter(x => x !== lk);
                  const wi = w.links.indexOf(lk); if (wi !== -1) w.links.splice(wi, 1);
                }
                o.links = [];
                for (const it of oLinks) {
                  if (it.nb !== c) linkCells(w, c, it.nb, wrapAngle(o.angle + it.oRel - c.angle), it.nbRel);
                }
                if (!turbo) spawnParticle(w, c.x, c.y, '#f472b6', 8);
                o.energy = -9;
                continue;
              }
              // Спиноцит: анти-броневые шипы (симметрично в обе стороны)
            if (c.genome.id !== o.genome.id) {
              const nxS = dx / d, nyS = dy / d;
              if (mode.type === 'spinocyte' && oMode?.type !== 'spinocyte') {
                const dmg = applyArmoredDamage(o, 0.075, 2.4);
                o.energy -= dmg; c.energy = Math.min(2.8, c.energy + dmg * 0.45);
                o.vx += nxS * 0.65; o.vy += nyS * 0.65;
              }
              if (oMode?.type === 'spinocyte' && mode.type !== 'spinocyte') {
                const dmg = applyArmoredDamage(c, 0.075, 2.4);
                c.energy -= dmg; o.energy = Math.min(2.8, o.energy + dmg * 0.45);
                c.vx -= nxS * 0.65; c.vy -= nyS * 0.65;
              }
            }
              const nx = dx / d, ny = dy / d;
              c.vx -= nx * overlap * 0.5; c.vy -= ny * overlap * 0.5;
              o.vx += nx * overlap * 0.5; o.vy += ny * overlap * 0.5;
            }

            if (c.genome.id !== o.genome.id) {
            const oMode = o.genome.modes[o.modeIdx] || o.genome.modes[0];
            if (mode.type === 'barocyte') c.signals[mode.sigOut || 0] = 1.0;
            if (oMode.type === 'barocyte') o.signals[oMode.sigOut || 0] = 1.0;
            if (mode.type === 'macrophage' && oMode.type === 'virocyte') { o.energy -= 0.14; if (!turbo) spawnParticle(w, o.x, o.y, '#38bdf8', 3); }
            if (oMode.type === 'macrophage' && mode.type === 'virocyte') { c.energy -= 0.14; if (!turbo) spawnParticle(w, c.x, c.y, '#38bdf8', 3); }
            if ((mode.type === 'glueocyte' || oMode.type === 'glueocyte') && !isLinked) {
              linkCells(w, c, o);
            }
            if (mode.type === 'devorocyte' && oMode.type !== 'devorocyte') {
              const bite = Math.min(o.energy, applyArmoredDamage(o, 0.21, 1.0));
              o.energy -= bite; c.energy += bite * 0.78;
              if (!turbo && bite > 0.015 && Math.random() < 0.25) spawnParticle(w, (c.x + o.x) / 2, (c.y + o.y) / 2, '#fb7185', 2);
            } else if (oMode.type === 'devorocyte' && mode.type !== 'devorocyte') {
              const bite = Math.min(c.energy, applyArmoredDamage(c, 0.21, 1.0));
              c.energy -= bite; o.energy += bite * 0.78;
              if (!turbo && bite > 0.015 && Math.random() < 0.25) spawnParticle(w, (c.x + o.x) / 2, (c.y + o.y) / 2, '#fb7185', 2);
            }
            if (mode.type === 'virocyte' && c.energy > 0.4) {
              const oImm = o.links.some(l => (l.a === o ? l.b : l.a).genome.modes[(l.a === o ? l.b : l.a).modeIdx]?.type === 'macrophage') || oMode.type === 'macrophage';
              if (!oImm && getEffectiveArmor(o) < 0.45) {
                o.genome = cloneGenome(c.genome, false); o.modeIdx = mode.child1; c.energy -= 0.12;
                if (!turbo) spawnParticle(w, o.x, o.y, '#e879f9', 6);
              } else applyArmoredDamage(o, 0.09, 1.4);
            } else if (oMode.type === 'virocyte' && o.energy > 0.4) {
              const cImm = c.links.some(l => (l.a === c ? l.b : l.a).genome.modes[(l.a === c ? l.b : l.a).modeIdx]?.type === 'macrophage') || mode.type === 'macrophage';
              if (!cImm && getEffectiveArmor(c) < 0.45) {
                c.genome = cloneGenome(o.genome, false); c.modeIdx = oMode.child1; o.energy -= 0.12;
                if (!turbo) spawnParticle(w, c.x, c.y, '#e879f9', 6);
              } else applyArmoredDamage(c, 0.09, 1.4);
            }
          }
          }
        }
      }
    }

    c.vx += (Math.random() - 0.5) * 0.035;
    c.vy += (Math.random() - 0.5) * 0.035 + cfg.gravity;
    const drag = mode.type === 'keratinocyte' ? cfg.viscosity * 0.985 : cfg.viscosity;
    if (c.links.length > 0) {
      const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
      const st = mode.type === 'myocyte' ? (c._stretch || 0) : 0;
      const grip = c._grip || 0;
      const longDrag = grip > 0.15 ? drag / (1 + grip * 2.4) : drag;
      const vLong = (c.vx * fx + c.vy * fy) * longDrag;
      const vLat = (-c.vx * fy + c.vy * fx) * (drag * 0.52);
      c.vx = fx * vLong - fy * vLat;
      c.vy = fy * vLong + fx * vLat;
    } else {
      c.vx *= drag; c.vy *= drag;
    }
    c.x += c.vx; c.y += c.vy;

    const distCenter = Math.hypot(c.x, c.y);
    if (distCenter + c.r > w.radius) {
      const nx = c.x / distCenter, ny = c.y / distCenter;
      c.x = nx * (w.radius - c.r);
      c.y = ny * (w.radius - c.r);
      const vn = c.vx * nx + c.vy * ny;
      if (vn > 0) { c.vx -= nx * vn * 1.45; c.vy -= ny * vn * 1.45; }
      if (c.links.length === 0) {
        c.angle = wrapAngle(Math.atan2(-ny, -nx) + (Math.random() - 0.5) * 0.45);
      }
    }

    const maxCap = mode.type === 'lipocyte' ? 5.5 : 3.0;
    if (c.energy > maxCap) c.energy = maxCap;
    c.mass += (Math.max(0.35, Math.min(3.1, c.energy)) - c.mass) * 0.1;
    c.r = 5.5 + Math.sqrt(c.mass) * 4.5;

    if (c.energy <= 0.12 || c.age > 24000) {
      removeCell(w, c);
      cells.splice(i, 1);
      continue;
    }

    const maxConn = mode.maxConnections ?? 4;
    const hasNitro = c.links.some(l => (l.a === c ? l.b : l.a).genome.modes[(l.a === c ? l.b : l.a).modeIdx]?.type === 'nitrocyte');
    if (!mode.neverSplit && !c._fusionCooldown && mode.type !== 'gametocyte' && c.links.length <= maxConn && c.energy >= (hasNitro ? mode.splitMass * 0.80 : mode.splitMass) && cells.length + toSpawn.length < w.maxCells) {
      toSpawn.push(c);
    }
  }

  // Быстрая уборка съеденной еды за один проход
  let fw = 0;
  for (let i = 0; i < foods.length; i++) {
    if (!foods[i]._eaten) foods[fw++] = foods[i];
  }
  foods.length = fw;

  for (let i = 0; i < toSpawn.length; i++) {
    const parent = toSpawn[i];
    if (!cells.includes(parent)) continue;
    let mutChance = cfg.mutationMode === 'off' ? 0 : cfg.mutationRate;
    if (mutChance > 0) {
      for (let k = 0; k < w.radZones.length; k++) {
        const rz = w.radZones[k];
        if ((parent.x - rz.x) ** 2 + (parent.y - rz.y) ** 2 < rz.r * rz.r) {
          mutChance = Math.min(0.95, mutChance * 6 + 0.35);
          break;
        }
      }
    }
    divideCell(w, parent, mutChance, 0.36, cfg);
  }

  if (!turbo || w.particles.length > 0) {
    for (let i = w.particles.length - 1; i >= 0; i--) {
      const p = w.particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= 0.04;
      if (p.life <= 0) w.particles.splice(i, 1);
    }
  }
}
