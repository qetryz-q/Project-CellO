import { DEG, getLight, getLightAngle } from './config.js?v=1795874970';

function drawPolygon(ctx, sides, radius, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}


export function createDeathTracker() {
  return { prev: new Map(), anims: [], lastTick: -1 };
}
export function spawnDeathLysis(tr, x, y, r, hue, angle) {
  if (tr.anims.length >= 64) tr.anims.shift();
  const tear = angle + (Math.random() - 0.5) * 1.4;
  const flaps = [], fc = 4 + ((Math.random() * 2) | 0), seg = (Math.PI * 2) / fc;
  for (let i = 0; i < fc; i++) {
    const a0 = tear + i * seg + 0.08, a1 = tear + (i + 1) * seg - 0.08, mid = (a0 + a1) * 0.5;
    const spd = 0.55 + Math.random() * 0.9;
    flaps.push({ a0, a1, vx: Math.cos(mid) * spd, vy: Math.sin(mid) * spd, rotSpd: (Math.random() - 0.5) * 0.14 });
  }
  const drops = [], dc = 7 + ((Math.random() * 4) | 0);
  for (let i = 0; i < dc; i++) {
    const a = tear + (i < 4 ? (Math.random() - 0.5) * 1.1 : (Math.random() - 0.5) * Math.PI * 2);
    const spd = (i < 4 ? 1.1 : 0.45) + Math.random() * 1.35;
    drops.push({ x: x + Math.cos(a) * r * 0.35, y: y + Math.sin(a) * r * 0.35, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, rad: Math.max(1.2, r * (0.11 + Math.random() * 0.16)), isNuc: i === 0 });
  }
  tr.anims.push({ x, y, r, hue, tear, t: 0, flaps, drops });
}
export function updateDeathTrackerFromList(tr, curMap, splitSpots) {
  if (tr.prev.size > 8 && curMap.size === 0) { tr.prev = curMap; tr.anims.length = 0; return; }
  for (const [id, info] of tr.prev) {
    if (!curMap.has(id)) {
      let mit = false;
      const cr2 = (info.r * 2.5) ** 2;
      for (let i = 0; i < splitSpots.length; i++) {
        const sp = splitSpots[i], dx = sp.x - info.x, dy = sp.y - info.y;
        if (dx * dx + dy * dy < cr2) { mit = true; break; }
      }
      if (!mit) spawnDeathLysis(tr, info.x, info.y, info.r, info.hue, info.angle);
    }
  }
  tr.prev = curMap;
}
export function stepAndRenderDeaths(ctx, tr, adv = true) {
  for (let i = tr.anims.length - 1; i >= 0; i--) {
    const d = tr.anims[i];
    if (adv) {
      d.t += 0.018;
      if (d.t >= 1.0) { tr.anims.splice(i, 1); continue; }
      for (const dr of d.drops) { dr.x += dr.vx; dr.y += dr.vy; dr.vx *= 0.92; dr.vy *= 0.92; }
    }
    const t = d.t, dark = `hsl(${d.hue},78%,22%)`, fill = `hsl(${d.hue},72%,60%)`;
    ctx.save();
    const sT = Math.min(1, t * 1.25), sA = Math.max(0, (1 - t) * 0.62), sR = d.r * (0.9 + sT * 1.35);
    const ox = d.x + Math.cos(d.tear) * d.r * sT * 0.55, oy = d.y + Math.sin(d.tear) * d.r * sT * 0.55;
    const cg = ctx.createRadialGradient(ox, oy, d.r * 0.12, ox, oy, sR);
    cg.addColorStop(0, `hsla(${d.hue},75%,64%,${sA})`);
    cg.addColorStop(0.65, `hsla(${d.hue},65%,48%,${sA * 0.45})`);
    cg.addColorStop(1, `hsla(${d.hue},65%,40%,0)`);
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(ox, oy, sR, 0, Math.PI * 2); ctx.fill();
    if (t < 0.22) {
      const p = t / 0.22; ctx.globalAlpha = (1 - p) * 0.85; ctx.strokeStyle = fill;
      ctx.lineWidth = Math.max(1.5, d.r * 0.2 * (1 - p * 0.5));
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (1 + p * 0.26), 0, Math.PI * 2); ctx.stroke();
    }
    const fA = Math.max(0, 1 - t * 1.35);
    if (fA > 0.02) {
      ctx.globalAlpha = fA; ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.6, d.r * 0.2 * (1 - t * 0.45)); ctx.lineCap = 'round';
      const dm = t * 16.0;
      for (const fl of d.flaps) {
        ctx.beginPath();
        ctx.arc(d.x + fl.vx * dm, d.y + fl.vy * dm, d.r * (1.02 + t * 0.14), fl.a0 + fl.rotSpd * dm, fl.a0 + fl.rotSpd * dm + (fl.a1 - fl.a0) * (1 - t * 0.35));
        ctx.stroke();
      }
    }
    for (const dr of d.drops) {
      const a = Math.max(0, 1 - t * (dr.isNuc ? 0.95 : 1.18));
      if (a <= 0.02) continue;
      ctx.globalAlpha = a; ctx.fillStyle = dr.isNuc ? dark : fill;
      ctx.beginPath(); ctx.arc(dr.x, dr.y, dr.rad * (1 - t * 0.45), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function buildMembranePath(ctx, c, w, r, highDetail) {
  const prep = c._mitosisPrep || 0;
  const splitA = c._splitAnim || 0;
  const contacts = [];

  if (highDetail) {
    const maxCheck = r * 2.5 + 8;
    const checkNeighbor = (o) => {
      if (o === c) return;
      const dx = o.x - c.x, dy = o.y - c.y;
      const d2 = dx * dx + dy * dy;
      const touchD = r + o.r + 2.4;
      if (d2 < touchD * touchD && d2 > 0.01 && d2 < maxCheck * maxCheck) {
        const d = Math.sqrt(d2);
        const squash = Math.min(r * 0.28, Math.max(0, (touchD - d) * 0.46));
        if (squash > 0.22) {
          contacts.push({ ang: Math.atan2(dy, dx) - c.angle, sq: squash });
        }
      }
    };

    if (w._cGrid && w._gridCols) {
      const cols = w._gridCols;
      const gx0 = Math.max(0, (c._gx ?? 0) - 1), gx1 = Math.min(cols - 1, (c._gx ?? 0) + 1);
      const gy0 = Math.max(0, (c._gy ?? 0) - 1), gy1 = Math.min(cols - 1, (c._gy ?? 0) + 1);
      for (let gy = gy0; gy <= gy1; gy++) {
        const row = gy * cols;
        for (let gx = gx0; gx <= gx1; gx++) {
          const b = w._cGrid[row + gx];
          if (!b) continue;
          for (let k = 0; k < b.length; k++) checkNeighbor(b[k]);
        }
      }
    } else if (w.cells && w.cells.length <= 64) {
      for (let k = 0; k < w.cells.length; k++) checkNeighbor(w.cells[k]);
    }
  }

  const bend = c._bend || 0;
  if (contacts.length === 0 && prep <= 0.02 && splitA <= 0.02 && Math.abs(bend) <= 0.02) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    return;
  }

  const m = c.genome.modes[c.modeIdx] || c.genome.modes[0];
  const splitAxisLocal = prep > 0.02
    ? ((m.splitAngle || 0) * DEG)
    : ((c._splitAxis || c.angle) - c.angle);

  const segs = 28;
  ctx.beginPath();
  for (let i = 0; i < segs; i++) {
    const a = (i * Math.PI * 2) / segs;
    let rad = r;

    // Реалистичное вытягивание и перетяжка («арахис») перед митозом
    if (prep > 0.02) {
      const cos2 = Math.cos(2 * (a - splitAxisLocal));
      rad *= (1 + prep * 0.16 * cos2);
      const perp = Math.abs(Math.sin(a - splitAxisLocal));
      if (perp > 0.72) {
        const pt = (perp - 0.72) / 0.28;
        rad -= r * prep * 0.14 * pt * pt;
      }
    }

    // Мягкое округление после цитокинеза
    if (splitA > 0.02) {
      const cos2 = Math.cos(2 * (a - splitAxisLocal));
      rad *= (1 + splitA * 0.10 * cos2);
    }

    // Примятие мембраны при контакте с соседями
    for (let j = 0; j < contacts.length; j++) {
      const ct = contacts[j];
      const cs = Math.cos(a - ct.ang);
      if (cs > 0.42) {
        const t = (cs - 0.42) / 0.58;
        rad -= ct.sq * t * t;
      }
    }
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad + bend * (x * x / (r * r + 1)) * r * 0.34;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
function drawNucleus(ctx, x, y, rad, darkCol, midCol, pulse = 0, highDetail = true) {
  const rr = rad * (1 + pulse * 0.06);
  ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
  if (highDetail && rr > 2.2) {
    ctx.fillStyle = midCol; ctx.beginPath(); ctx.arc(x - rr * 0.22, y - rr * 0.22, rr * 0.36, 0, Math.PI * 2); ctx.fill();
  }
}
export function drawCellAnatomy(ctx, c, m, light, highDetail, w) {
  const r = c.r, hue = m.hue, type = m.type, age = c.age || 0;
  const seed = ((c.id || 1) * 1.73) % 6.283, breath = Math.sin(age * 0.05 + seed);
  const darkCol = `hsl(${hue}, 54%, 22%)`;
  const midCol  = `hsl(${hue}, 50%, 38%)`;
  const fillCol = `hsla(${hue}, 52%, 68%, 0.88)`;
  const paleCol = `hsla(${hue}, 42%, 88%, 0.85)`;
  const borderW = Math.max(1.5, r * 0.14);

  if (type === 'flagellocyte') {
    const tailLen = r * 2.55, amp = r * 0.46;
    const w1 = Math.sin(c.tailPhase) * amp, w2 = Math.sin(c.tailPhase - 1.7) * amp * 0.8;
    ctx.fillStyle = darkCol; ctx.beginPath();
    ctx.moveTo(-r * 0.86, -r * 0.24);
    ctx.bezierCurveTo(-r * 1.45, w1 - r * 0.13, -r * 2.25, -w2 - r * 0.05, -r - tailLen, w2 * 0.55);
    ctx.bezierCurveTo(-r * 2.25, -w2 + r * 0.05, -r * 1.45, w1 + r * 0.13, -r * 0.86, r * 0.24);
    ctx.closePath(); ctx.fill();
  } else if (type === 'devorocyte') {
    ctx.fillStyle = darkCol;
    for (let k = 0; k < 19; k++) {
      const a = (k * Math.PI * 2) / 19, tip = r * (1.28 + Math.sin(age * 0.12 + seed + k * 1.3) * 0.04);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.12) * r * 0.92, Math.sin(a - 0.12) * r * 0.92);
      ctx.lineTo(Math.cos(a) * tip, Math.sin(a) * tip);
      ctx.lineTo(Math.cos(a + 0.12) * r * 0.92, Math.sin(a + 0.12) * r * 0.92);
      ctx.closePath(); ctx.fill();
    }
  } else if (type === 'glueocyte' && highDetail) {
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.7, r * 0.055); ctx.lineCap = 'round';
    for (let k = 0; k < 32; k++) {
      const a = (k * Math.PI * 2) / 32, sw = Math.sin(age * 0.10 + seed + k * 0.8) * 0.06;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
      ctx.lineTo(Math.cos(a + sw) * r * 1.34, Math.sin(a + sw) * r * 1.34); ctx.stroke();
    }
  } else if (type === 'ciliocyte') {
    ctx.fillStyle = darkCol;
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI * 2) / 24 + Math.sin(age * 0.24 + seed - k * 0.5) * 0.04;
      const ext = r * (0.98 + Math.sin(age * 0.28 + seed - k * 0.65) * 0.05);
      ctx.beginPath(); ctx.arc(Math.cos(a) * ext, Math.sin(a) * ext, r * 0.12, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === 'nitrocyte' && highDetail) {
    ctx.fillStyle = darkCol; ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.8, r * 0.07);
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI * 2) / 10, ext = r * (1.17 + Math.sin(age * 0.08 + seed + k * 1.5) * 0.05);
      const bx = Math.cos(a) * ext, by = Math.sin(a) * ext;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx, by, r * 0.085, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + Math.cos(a + 0.55) * r * 0.11, by + Math.sin(a + 0.55) * r * 0.11, r * 0.055, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + Math.cos(a - 0.55) * r * 0.11, by + Math.sin(a - 0.55) * r * 0.11, r * 0.055, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === 'virocyte' && highDetail) {
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(1.0, r * 0.08);
    for (let k = 0; k < 20; k++) {
      const a = (k * Math.PI * 2) / 20, ext = r * (1.30 + Math.sin(age * 0.09 + seed + k) * 0.04);
      const tx = Math.cos(a) * ext, ty = Math.sin(a) * ext, px = -Math.sin(a) * r * 0.07, py = Math.cos(a) * r * 0.07;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); ctx.lineTo(tx, ty);
      ctx.moveTo(tx - px, ty - py); ctx.lineTo(tx + px, ty + py); ctx.stroke();
    }
  } else if (type === 'stereocyte' && highDetail) {
    const sv = Math.abs(c.signals?.[m.sigOut || 0] || 0);
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.7, r * 0.055); ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const by = side * r * 0.96;
      for (let k = -4; k <= 4; k++) {
        const sw = Math.sin(age * (0.09 + sv * 0.14) + seed + k * 0.6) * (0.10 + sv * 0.12);
        const a = side * (Math.PI / 2) + k * 0.22 + sw, len = r * (0.34 + (4 - Math.abs(k)) * 0.04);
        ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(Math.cos(a) * len, by + Math.sin(a) * len); ctx.stroke();
      }
    }
  } else if (type === 'senseocyte' && highDetail) {
    const sv = Math.abs(c.signals?.[m.sigOut || 0] || 0);
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.8, r * 0.065); ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI * 2) / 6 + Math.sin(age * 0.08 + seed + k) * (0.08 + sv * 0.1);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
      ctx.lineTo(Math.cos(a) * r * 1.24, Math.sin(a) * r * 1.24); ctx.stroke();
    }
  } else if (type === 'spinocyte') {
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(1.0, r * 0.08); ctx.lineCap = 'round';
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI * 2) / 12, ext = r * (1.18 + Math.max(0, Math.sin(age * 0.12 + seed + k * 0.9)) * 0.30);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); ctx.lineTo(Math.cos(a) * ext, Math.sin(a) * ext); ctx.stroke();
    }
  } else if (type === 'macrophage' && highDetail) {
    ctx.fillStyle = fillCol; ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(1.0, r * 0.09);
    for (let k = 0; k < 4; k++) {
      const ph = Math.sin(age * 0.07 + seed + k * 1.6);
      if (ph > 0.05) {
        const a = (k * Math.PI) / 2 + age * 0.015 + seed, d = r * (0.82 + ph * 0.34);
        ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.16 + ph * 0.10), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  } else if (type === 'hemostocyte' && highDetail) {
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.7, r * 0.06); ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const ph = Math.max(0, Math.sin(age * 0.09 + seed + k * 1.1));
      if (ph > 0.1) {
        const a = (k * Math.PI * 2) / 6 + seed;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
        ctx.lineTo(Math.cos(a) * r * (0.95 + ph * 0.30), Math.sin(a) * r * (0.95 + ph * 0.30)); ctx.stroke();
      }
    }
  } else if (type === 'barocyte' && highDetail) {
    const sv = Math.abs(c.signals?.[m.sigOut || 0] || 0);
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.9, r * 0.075); ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, len = r * (1.22 - sv * 0.18);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len); ctx.stroke();
    }
  }

  if (type === 'keratinocyte') {
    buildMembranePath(ctx, c, w, r, highDetail);
    ctx.fillStyle = fillCol; ctx.fill(); ctx.lineWidth = borderW * 1.15; ctx.strokeStyle = darkCol; ctx.stroke();
    const arm = c._armor ?? 1.0;
    ctx.beginPath(); ctx.arc(0, 0, r * (0.80 + 0.04 * arm), 0, Math.PI * 2);
    ctx.lineWidth = borderW * (0.65 + 0.45 * arm); ctx.strokeStyle = darkCol; ctx.stroke();
  } else {
    buildMembranePath(ctx, c, w, r, highDetail);
    ctx.fillStyle = type === 'stemocyte' ? 'rgba(232,236,248,0.88)' : fillCol; ctx.fill();
    ctx.lineWidth = borderW; ctx.strokeStyle = darkCol; ctx.stroke();
  }

  if (type === 'photocyte') {
    ctx.fillStyle = `hsla(${hue}, 68%, 34%, 0.78)`;
    const rot = age * (0.008 + Math.min(1.5, light) * 0.012) + seed;
    for (let k = 0; k < 8; k++) {
      const a = rot + (k * Math.PI * 2) / 8, dist = r * (0.56 + (k % 2) * 0.14);
      ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(dist, 0, r * 0.12, r * (0.18 + (k % 3) * 0.04), 0.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = midCol; ctx.beginPath(); ctx.arc(0, 0, r * 0.20, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'lipocyte') {
    const ff = Math.max(0.50, Math.min(0.84, 0.46 + (c.energy / 5.2) * 0.38)), wb = Math.sin(age * 0.06 + seed) * 0.03;
    ctx.fillStyle = `hsla(${hue}, 58%, 46%, 0.75)`; ctx.strokeStyle = `hsla(${hue}, 70%, 88%, 0.85)`; ctx.lineWidth = Math.max(1.2, r * 0.11);
    ctx.beginPath(); ctx.ellipse(0, 0, r * ff * (1 + wb), r * ff * (1 - wb), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'myocyte') {
    if ((c._grip || 0) > 0.25 && highDetail) { ctx.strokeStyle = 'rgba(20,20,40,0.45)'; ctx.lineWidth = Math.max(1.6, r * 0.14); ctx.beginPath(); ctx.arc(0, 0, r * 1.09, 0, Math.PI * 2); ctx.stroke(); }
    const st = c._stretch || 0, bend = c._bend || 0;
    ctx.fillStyle = `hsl(${hue}, 74%, 34%)`;
    for (const b of [-0.74, -0.46, -0.18, 0.18, 0.46, 0.74]) {
      const halfW = r * (0.095 - Math.abs(b) * 0.02);
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, u = t * 2 - 1, env = 1 - u * u, x = u * r * 0.92, wave = Math.sin(t * Math.PI * 6) * r * 0.025 * env;
        const yB = b * r * env * (0.98 - st * 0.22) + bend * (u * u) * r * 0.34;
        if (k === 0) ctx.moveTo(x, yB - halfW * env + wave); else ctx.lineTo(x, yB - halfW * env + wave);
      }
      for (let k = 16; k >= 0; k--) {
        const t = k / 16, u = t * 2 - 1, env = 1 - u * u, x = u * r * 0.92, wave = Math.sin(t * Math.PI * 6) * r * 0.025 * env;
        const yB = b * r * env * (0.98 - st * 0.22) + bend * (u * u) * r * 0.34;
        ctx.lineTo(x, yB + halfW * env - wave);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'stereocyte' || type === 'senseocyte' || type === 'neurocyte') {
    const sv = Math.abs(c.signals?.[m.sigOut || 0] || 0), rot = type === 'neurocyte' ? 0 : Math.sin(age * 0.04 + seed) * 0.06;
    for (let k = 0; k < 6; k++) {
      const a = rot + (k * Math.PI * 2) / 6, p = 1 + (sv > 0.12 ? Math.sin(age * 0.22 - k) * 0.10 * sv : 0);
      ctx.save(); ctx.rotate(a);
      ctx.fillStyle = sv > 0.20 ? `hsla(${(hue + 20) % 360}, 75%, 92%, 0.92)` : 'rgba(245, 248, 255, 0.72)';
      ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.7, r * 0.055);
      ctx.beginPath(); ctx.ellipse(r * 0.54, 0, r * 0.24 * p, r * 0.11 * p, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * (0.19 + sv * 0.04), 0, Math.PI * 2); ctx.fill();
  } else if (type === 'secrocyte') {
    const cyc = (age % 40) / 40; ctx.fillStyle = darkCol;
    for (let k = 0; k < 14; k++) { const a = k * 2.399 + seed, d = r * (0.24 + ((k * 0.13 + cyc) % 1.0) * 0.66); ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.06, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'buoyocyte') {
    const bob = Math.sin(age * 0.07 + seed) * r * 0.04;
    ctx.fillStyle = 'rgba(244, 246, 255, 0.88)'; ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(1.0, r * 0.08);
    ctx.beginPath(); ctx.ellipse(0, r * 0.20 + bob, r * 0.64, r * 0.44, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (highDetail) {
      ctx.fillStyle = midCol;
      for (let k = 0; k < 9; k++) { ctx.beginPath(); ctx.arc(((k % 3) - 1) * r * 0.24 + Math.sin(k * 3 + seed) * r * 0.06, r * 0.20 + bob + (((k / 3) | 0) - 1) * r * 0.16, r * 0.04, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, -r * 0.46, r * 0.17, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'stemocyte') {
    ctx.save(); ctx.rotate(age * 0.015 + seed);
    ctx.fillStyle = 'rgba(165, 195, 255, 0.55)'; ctx.beginPath(); ctx.arc(-r * 0.22, 0, r * 0.48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 175, 185, 0.55)'; ctx.beginPath(); ctx.arc(r * 0.22, 0, r * 0.48, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(90, 95, 115, 0.85)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'gametocyte') {
    const rot = age * 0.025 + seed; ctx.fillStyle = darkCol;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.24, rot, rot + Math.PI); ctx.closePath(); ctx.fill();
  } else if (type === 'keratinocyte') {
    const arm = c._armor ?? 1.0;
    if (arm < 0.85 && highDetail) {
      ctx.strokeStyle = 'rgba(25,25,35,0.72)'; ctx.lineWidth = Math.max(0.9, r * 0.075);
      for (let k = 0; k < (arm < 0.4 ? 4 : 2); k++) {
        const ca = k * 1.65 + 0.4; ctx.beginPath(); ctx.moveTo(Math.cos(ca) * r * 0.35, Math.sin(ca) * r * 0.35);
        ctx.lineTo(Math.cos(ca + 0.16) * r * 0.70, Math.sin(ca + 0.16) * r * 0.70); ctx.lineTo(Math.cos(ca - 0.08) * r * 0.98, Math.sin(ca - 0.08) * r * 0.98); ctx.stroke();
      }
    }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'sporocyte') {
    ctx.strokeStyle = darkCol; ctx.lineWidth = c._dormant ? borderW * 1.5 : borderW * 0.8;
    ctx.beginPath(); ctx.arc(0, 0, r * (c._dormant ? 0.62 : 0.68), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * (c._dormant ? 0.34 : 0.20), 0, Math.PI * 2); ctx.fill();
  } else if (type === 'vasculocyte') {
    ctx.fillStyle = paleCol; ctx.beginPath(); ctx.rect(-r * 0.78, -r * 0.26, r * 1.56, r * 0.52); ctx.fill();
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(1.0, r * 0.09);
    ctx.beginPath(); ctx.moveTo(-r * 0.78, -r * 0.26); ctx.lineTo(r * 0.78, -r * 0.26); ctx.moveTo(-r * 0.78, r * 0.26); ctx.lineTo(r * 0.78, r * 0.26); ctx.stroke();
    ctx.fillStyle = midCol;
    for (let k = 0; k < 3; k++) { const fx = (((age * 0.035 + seed + k * 0.66) % 2.0) - 1.0) * r * 0.60; ctx.beginPath(); ctx.ellipse(fx, 0, r * 0.13, r * 0.08, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.ellipse(0, r * 0.56, r * 0.22, r * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'osteocyte') {
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.9, r * 0.075);
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI * 2) / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.30, Math.sin(a) * r * 0.30); ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88); ctx.stroke(); }
    ctx.fillStyle = paleCol; ctx.strokeStyle = darkCol; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.34, r * 0.24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'macrophage') {
    const rot = Math.sin(age * 0.03 + seed) * 0.25;
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(2.2, r * 0.22); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-r * 0.05, 0, r * 0.30, rot - 1.0, rot + 1.45); ctx.stroke();
    if (highDetail) { ctx.fillStyle = midCol; for (let k = 0; k < 4; k++) { const a = age * 0.03 + seed + k * 1.6, d = r * 0.54; ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.075, 0, Math.PI * 2); ctx.fill(); } }
  } else if (type === 'hemostocyte') {
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.8, r * 0.065);
    const rot = age * 0.02 + seed;
    for (let k = 0; k < 5; k++) { const a = rot + (k * Math.PI) / 5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72); ctx.lineTo(-Math.cos(a) * r * 0.72, -Math.sin(a) * r * 0.72); ctx.stroke(); }
    ctx.fillStyle = darkCol;
    for (let k = 0; k < 4; k++) { const a = -rot + (k * Math.PI) / 2; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22, r * 0.08, 0, Math.PI * 2); ctx.fill(); }
  } else if (type === 'electrocyte') {
    const pulse = 0.5 + 0.5 * Math.sin(age * 0.22 + seed);
    ctx.fillStyle = `hsla(${hue}, 70%, ${76 + pulse * 16}%, 0.55)`; ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = darkCol; ctx.lineWidth = Math.max(0.9, r * 0.075);
    for (const oy of [-0.52, -0.26, 0, 0.26, 0.52]) { const hw = Math.sqrt(Math.max(0.05, 0.76 * 0.76 - oy * oy)) * r; ctx.beginPath(); ctx.moveTo(-hw, r * oy); ctx.lineTo(hw, r * oy); ctx.stroke(); }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(-r * 0.42, 0, r * 0.13, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'barocyte') {
    const sv = Math.abs(c.signals?.[m.sigOut || 0] || 0);
    ctx.strokeStyle = sv > 0.2 ? `hsl(${(hue + 170) % 360}, 65%, 35%)` : darkCol; ctx.lineWidth = Math.max(0.85, r * 0.07);
    for (const rf of [0.76, 0.58, 0.40]) { ctx.beginPath(); ctx.arc(0, 0, r * (rf - sv * 0.06), 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * (0.18 + sv * 0.05), 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = darkCol; ctx.beginPath(); ctx.arc(0, 0, r * 0.20, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawPetriDish(ctxEl, radius, cfg, opts = {}, isPreview = false) {
  const light = getLight(cfg), paused = !!opts.paused, speed = opts.speed || 1;
  const style = isPreview ? 'uniform' : (cfg.lightStyle || 'rim');
  let baseH = 250, baseS = 28, baseL = 96;
  if (paused) { baseH = 212; baseS = 82; baseL = 92; }
  else if (speed >= 8) {
    const heat = Math.min(1, Math.log2(Math.min(speed, 1024) / 4) / 8);
    baseH = Math.round(354 - heat * 6); baseS = Math.round(45 + heat * 45); baseL = Math.round(94 - heat * 10);
  }
  const effL = Math.round(14 + (baseL - 14) * Math.max(0.16, Math.min(1.0, light)));
  ctxEl.save(); ctxEl.beginPath(); ctxEl.arc(0, 0, radius, 0, Math.PI * 2); ctxEl.clip();
  if (style === 'rim' || style === 'gradient') {
    const ang = getLightAngle(cfg), lx = Math.cos(ang), ly = Math.sin(ang), rng = Math.max(0.25, cfg.lightRange ?? 0.85);
    if (style === 'rim') {
      const g = ctxEl.createLinearGradient(lx * radius * 1.05, ly * radius * 1.05, -lx * radius * (1.2 - Math.min(0.9, rng * 0.65)), -ly * radius * (1.2 - Math.min(0.9, rng * 0.65)));
      g.addColorStop(0, `hsl(${baseH}, ${Math.max(10, baseS - 18)}%, ${Math.min(99, effL + 5)}%)`);
      g.addColorStop(Math.min(0.85, 0.28 * rng), `hsl(${paused ? 215 : (speed >= 8 ? baseH : 252)}, ${Math.min(85, baseS + 32)}%, ${Math.max(20, effL - 12)}%)`);
      g.addColorStop(1, `hsl(${paused ? 220 : (speed >= 8 ? baseH : 248)}, ${Math.min(82, baseS + 28)}%, ${Math.max(12, effL - 26)}%)`);
      ctxEl.fillStyle = g;
    } else {
      const g = ctxEl.createLinearGradient(lx * radius, ly * radius, -lx * radius, -ly * radius);
      g.addColorStop(0, `hsl(${baseH}, ${baseS}%, ${Math.min(98, effL + 3)}%)`);
      g.addColorStop(1, `hsl(${paused ? 220 : baseH}, ${Math.min(80, baseS + 20)}%, ${Math.max(10, Math.round(effL * 0.35))}%)`);
      ctxEl.fillStyle = g;
    }
  } else {
    ctxEl.fillStyle = `hsl(${baseH}, ${baseS}%, ${effL}%)`;
  }
  ctxEl.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctxEl.strokeStyle = 'rgba(60, 60, 110, 0.07)'; ctxEl.lineWidth = 1; ctxEl.beginPath();
  const step = radius > 1000 ? 200 : (isPreview ? 50 : 100);
  for (let x = -radius; x <= radius; x += step) { ctxEl.moveTo(x, -radius); ctxEl.lineTo(x, radius); ctxEl.moveTo(-radius, x); ctxEl.lineTo(radius, x); }
  ctxEl.stroke(); ctxEl.restore();
  ctxEl.beginPath(); ctxEl.arc(0, 0, radius, 0, Math.PI * 2);
  ctxEl.lineWidth = Math.max(4, radius * 0.008); ctxEl.strokeStyle = '#0a0a12'; ctxEl.stroke();
  ctxEl.lineWidth = 1.5; ctxEl.strokeStyle = paused ? 'rgba(96,165,250,0.65)' : (speed >= 8 ? 'rgba(248,113,113,0.65)' : 'rgba(180,180,220,0.7)'); ctxEl.stroke();
}

export function renderWorld(canvasEl, ctxEl, w, camObj, cfg, opts = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = canvasEl.clientWidth, ch = canvasEl.clientHeight;
  if (!cw || !ch) return;
  if (canvasEl.width !== cw * dpr || canvasEl.height !== ch * dpr) {
    canvasEl.width = cw * dpr;
    canvasEl.height = ch * dpr;
  }
  ctxEl.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (!w._deathTracker) w._deathTracker = createDeathTracker();
  const curMap = new Map(), splitSpots = [];
  for (let i = 0; i < w.cells.length; i++) {
    const c = w.cells[i], m = c.genome.modes[c.modeIdx] || c.genome.modes[0];
    curMap.set(c.id, { x: c.x, y: c.y, r: c.r, hue: m.hue, angle: c.angle });
    if ((c._splitAnim || 0) > 0.35) splitSpots.push(c);
  }
  if (w._deathTracker.lastTick < 0 || w.ticks < w._deathTracker.lastTick) {
    w._deathTracker.prev.clear();
    w._deathTracker.anims.length = 0;
  }
  const tickMoved = w.ticks !== w._deathTracker.lastTick;
  if (opts.noDeathAnim) { w._deathTracker.prev.clear(); w._deathTracker.anims.length = 0; }
  else if (tickMoved) { updateDeathTrackerFromList(w._deathTracker, curMap, splitSpots); w._deathTracker.lastTick = w.ticks; }
  const light = getLight(cfg);
  const highDetail = camObj.zoom >= 0.22 && w.cells.length < 900;
  ctxEl.fillStyle = '#000000';
  ctxEl.fillRect(0, 0, cw, ch);

  ctxEl.save();
  ctxEl.translate(cw / 2, ch / 2);
  ctxEl.scale(camObj.zoom, camObj.zoom);
  ctxEl.translate(-camObj.x, -camObj.y);

  drawPetriDish(ctxEl, w.radius, cfg, opts, !!w.isPreview);

  // Зоны радиации (мутаген)
  for (const rz of w.radZones) {
    const rg = ctxEl.createRadialGradient(rz.x, rz.y, 4, rz.x, rz.y, rz.r);
    rg.addColorStop(0, `rgba(163, 230, 53, ${0.28 * rz.life})`);
    rg.addColorStop(1, 'rgba(163, 230, 53, 0)');
    ctxEl.fillStyle = rg;
    ctxEl.beginPath(); ctxEl.arc(rz.x, rz.y, rz.r, 0, Math.PI * 2); ctxEl.fill();
  }

  // Облака Секроцитов (яд / феромон)
  for (const ch of w.chems) {
    const cg = ctxEl.createRadialGradient(ch.x, ch.y, 2, ch.x, ch.y, ch.r);
    if (ch.type === 'toxin') {
      cg.addColorStop(0, `rgba(244, 63, 94, ${0.26 * ch.life})`);
      cg.addColorStop(1, 'rgba(244, 63, 94, 0)');
    } else {
      cg.addColorStop(0, `rgba(56, 189, 248, ${0.22 * ch.life})`);
      cg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    }
    ctxEl.fillStyle = cg;
    ctxEl.beginPath(); ctxEl.arc(ch.x, ch.y, ch.r, 0, Math.PI * 2); ctxEl.fill();
  }

  if (!opts.noDeathAnim) stepAndRenderDeaths(ctxEl, w._deathTracker, tickMoved);
  // Еда (органические питательные гранулы)
  ctxEl.fillStyle = '#38761d';
  for (let i = 0; i < w.foods.length; i++) {
    const fd = w.foods[i];
    const fdr = fd.r || (2.5 + (fd.val || 0.45) * 2.1);
    ctxEl.beginPath(); ctxEl.arc(fd.x, fd.y, fdr, 0, Math.PI * 2); ctxEl.fill();
  }


  // Клетки
  for (let i = 0; i < w.cells.length; i++) {
    const c = w.cells[i];
    const m = c.genome.modes[c.modeIdx] || c.genome.modes[0];

    ctxEl.save();
    ctxEl.translate(c.x, c.y);
    ctxEl.rotate(c.angle);
    if (m.type === 'myocyte' && c._stretch) {
      ctxEl.scale(1 + c._stretch * 0.58, 1 - c._stretch * 0.36);
    }
    drawCellAnatomy(ctxEl, c, m, light, highDetail, w);
    ctxEl.restore();

    // Подсветка выбранной клетки
    const isHi = (opts.selectedCell === c) || (opts.showLabels && opts.highlightMode === c.modeIdx);
    if (isHi) {
      ctxEl.beginPath();
      ctxEl.arc(c.x, c.y, c.r + 2.2, 0, Math.PI * 2);
      ctxEl.lineWidth = 2;
      ctxEl.strokeStyle = '#ffffff';
      ctxEl.stroke();
    }

    // Оверлеи редактора (стрелка, вектор деления и M1..M6)
    if (opts.showLabels) {
      const ax = c.x + Math.cos(c.angle) * (c.r + 4);
      const ay = c.y + Math.sin(c.angle) * (c.r + 4);
      ctxEl.strokeStyle = 'rgba(255,255,255,0.8)';
      ctxEl.lineWidth = 1.4;
      ctxEl.beginPath();
      ctxEl.moveTo(c.x + Math.cos(c.angle) * (c.r * 0.55), c.y + Math.sin(c.angle) * (c.r * 0.55));
      ctxEl.lineTo(ax, ay);
      ctxEl.stroke();

      if (opts.highlightMode === c.modeIdx) {
        const sr = c.angle + m.splitAngle * DEG;
        const dx = Math.cos(sr) * (c.r + 12);
        const dy = Math.sin(sr) * (c.r + 12);
        ctxEl.save();
        ctxEl.setLineDash([3, 3]);
        ctxEl.strokeStyle = 'rgba(56, 189, 248, 0.88)';
        ctxEl.lineWidth = 1.3;
        ctxEl.beginPath();
        ctxEl.moveTo(c.x - dx, c.y - dy);
        ctxEl.lineTo(c.x + dx, c.y + dy);
        ctxEl.stroke();
        ctxEl.restore();

        ctxEl.font = 'bold 8px sans-serif';
        ctxEl.textAlign = 'center';
        ctxEl.textBaseline = 'middle';
        ctxEl.fillStyle = '#38bdf8';
        ctxEl.fillText('1', c.x + dx * 1.15, c.y + dy * 1.15);
        ctxEl.fillStyle = '#f472b6';
        ctxEl.fillText('2', c.x - dx * 1.15, c.y - dy * 1.15);
      }

      ctxEl.font = 'bold 8px sans-serif';
      ctxEl.textAlign = 'center';
      ctxEl.textBaseline = 'middle';
      ctxEl.fillStyle = 'rgba(0,0,0,0.65)';
      ctxEl.fillText('M' + (c.modeIdx + 1), c.x + 0.7, c.y + 0.7);
      ctxEl.fillStyle = '#ffffff';
      ctxEl.fillText('M' + (c.modeIdx + 1), c.x, c.y);
    }
  }


  // Сцепление Adhesin: изогнутые тёмные белковые волокна через плоский стык мембран
  if (w.links.length > 0) {
    ctxEl.lineCap = 'round';
    for (let i = 0; i < w.links.length; i++) {
      const l = w.links[i];
      const a = l.a, b = l.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      const tx = -ny, ty = nx;

      const pAx = a.x + nx * (a.r * 0.58);
      const pAy = a.y + ny * (a.r * 0.58);
      const pBx = b.x - nx * (b.r * 0.58);
      const pBy = b.y - ny * (b.r * 0.58);
      const mx = (pAx + pBx) * 0.5;
      const my = (pAy + pBy) * 0.5;

      let best = 0;
      if (highDetail) {
        for (let s = 0; s < 4; s++) {
          const avg = (a.signals[s] + b.signals[s]) * 0.5;
          if (Math.abs(avg) > Math.abs(best)) best = avg;
        }
      }
      const mag = Math.abs(best);

      if (highDetail) {
        const span = Math.min(a.r, b.r) * 0.42;
        ctxEl.strokeStyle = mag > 0.22
          ? (best > 0 ? `rgba(56, 189, 248, ${Math.min(0.95, 0.5 + mag * 0.5)})` : `rgba(244, 114, 182, ${Math.min(0.95, 0.5 + mag * 0.5)})`)
          : 'rgba(65, 14, 14, 0.52)';
        ctxEl.lineWidth = 1.35;
        ctxEl.beginPath();
        for (const off of [-span, -span * 0.35, span * 0.35, span]) {
          ctxEl.moveTo(pAx + tx * off * 0.65, pAy + ty * off * 0.65);
          ctxEl.quadraticCurveTo(mx + tx * off * 1.15, my + ty * off * 1.15, pBx + tx * off * 0.65, pBy + ty * off * 0.65);
        }
        ctxEl.stroke();
      } else {
        ctxEl.strokeStyle = 'rgba(40, 12, 12, 0.55)';
        ctxEl.lineWidth = 1.8;
        ctxEl.beginPath();
        ctxEl.moveTo(pAx, pAy);
        ctxEl.lineTo(pBx, pBy);
        ctxEl.stroke();
      }
    }
  }

  for (let i = 0; i < w.particles.length; i++) {
    const pt = w.particles[i];
    ctxEl.globalAlpha = Math.max(0, pt.life);
    ctxEl.fillStyle = pt.color;
    ctxEl.beginPath(); ctxEl.arc(pt.x, pt.y, 2.1, 0, Math.PI * 2); ctxEl.fill();
  }
  ctxEl.globalAlpha = 1;
  ctxEl.restore();
}
