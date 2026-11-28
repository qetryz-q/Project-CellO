import { DEG, MODE_COUNT, CELL_TYPES, wrapAngle, makeMode, cloneGenome, genGenomeId } from './config.js?v=1795814353';

export function createWorld(radius, maxCells, maxFood, isPreview = false) {
  return {
    radius, maxCells, maxFood, isPreview,
    cells: [], links: [], foods: [], particles: [], radZones: [], chems: [],
    nextCellId: 1, ticks: 0
  };
}

export function spawnCell(w, x, y, genome, modeIdx = 0, angle = 0, energy = 1.25, gen = 1) {
  if (w.cells.length >= w.maxCells) return null;
  const m = genome.modes[modeIdx] || genome.modes[0];
  const maxCap = m.type === 'lipocyte' ? 5.5 : 3.0;
  const c = {
    id: w.nextCellId++,
    x, y, vx: 0, vy: 0,
    angle: wrapAngle(angle),
    energy: Math.min(maxCap, energy),
    mass: Math.max(0.55, Math.min(2.8, energy)),
    r: 8,
    genome: cloneGenome(genome, false),
    modeIdx,
    generation: gen,
    age: 0,
    tailPhase: Math.random() * Math.PI * 2,
    signals: [0, 0, 0, 0],
    links: []
  };
  c.r = 5.5 + Math.sqrt(c.mass) * 4.5;
  w.cells.push(c);
  return c;
}

export function linkCells(w, a, b, customRelA = null, customRelB = null) {
  if (a.links.length >= 8 || b.links.length >= 8) return;
  if (a.links.some(l => l.a === b || l.b === b)) return;
  const dirAB = Math.atan2(b.y - a.y, b.x - a.x);
  const link = {
    a, b,
    relA: customRelA !== null ? customRelA : wrapAngle(dirAB - a.angle),
    relB: customRelB !== null ? customRelB : wrapAngle(dirAB + Math.PI - b.angle),
    bendOffset: 0
  };
  w.links.push(link);
  a.links.push(link);
  b.links.push(link);
}

export function removeCell(w, c) {
  for (let i = c.links.length - 1; i >= 0; i--) {
    const l = c.links[i];
    const other = l.a === c ? l.b : l.a;
    other.links = other.links.filter(x => x !== l);
    const idx = w.links.indexOf(l);
    if (idx !== -1) w.links.splice(idx, 1);
  }
  c.links = [];
  if (!w.isPreview && c.energy > -5 && w.foods.length < w.maxFood && Math.random() < 0.7) {
    w.foods.push({ x: c.x, y: c.y, val: 0.45, r: 3.4 });
  }
}

export function spawnFood(w, x, y, val = 0.55, force = false) {
  if (!force && w.foods.length >= w.maxFood) return;
  if (w.foods.length >= 5000) w.foods.shift();
  if (x === undefined) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * (w.radius - 20);
    x = Math.cos(a) * d;
    y = Math.sin(a) * d;
  }
  w.foods.push({ x, y, val, r: 2.5 + val * 2.1 });
}

export function spawnParticle(w, x, y, color, count = 4) {
  for (let i = 0; i < count; i++) {
    if (w.particles.length > 140) w.particles.shift();
    const a = Math.random() * Math.PI * 2;
    const s = 0.6 + Math.random() * 1.9;
    w.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.0, color });
  }
}

export function mutateGenome(genome) {
  const g = cloneGenome(genome, true);
  const reach = getReachableModes(g);
  const types = Object.keys(CELL_TYPES);
  const mutCount = Math.random() < 0.25 ? 2 : 1;
  for (let k = 0; k < mutCount; k++) {
    const mIdx = (reach.length > 0 && Math.random() < 0.82) ? reach[Math.floor(Math.random() * reach.length)] : Math.floor(Math.random() * MODE_COUNT);
    const m = g.modes[mIdx], r = Math.random();
    if (r < 0.22) {
      m.type = types[Math.floor(Math.random() * types.length)];
      m.hue = Math.random() < 0.5 ? Math.floor(Math.random() * 360) : Math.round((m.hue + (Math.random() - 0.5) * 90 + 360) % 360);
    } else if (r < 0.40) {
      const target = Math.floor(Math.random() * MODE_COUNT);
      if (Math.random() < 0.5) m.child1 = target; else m.child2 = target;
      if (!reach.includes(target) && Math.random() < 0.65) { g.modes[target].type = types[Math.floor(Math.random() * types.length)]; g.modes[target].hue = Math.floor(Math.random() * 360); }
    } else if (r < 0.52) {
      const sub = Math.floor(Math.random() * 3);
      if (sub === 0) m.splitMass = Math.max(0.75, Math.min(2.85, +(m.splitMass + (Math.random() - 0.5) * 0.9).toFixed(2)));
      else if (sub === 1) m.splitAngle = Math.round(((m.splitAngle + (Math.random() - 0.5) * 150 + 540) % 360) - 180);
      else if (Math.random() < 0.5) m.c1Angle = Math.round(((m.c1Angle + (Math.random() - 0.5) * 150 + 540) % 360) - 180);
      else m.c2Angle = Math.round(((m.c2Angle + (Math.random() - 0.5) * 150 + 540) % 360) - 180);
    } else if (r < 0.65) {
      const sub = Math.floor(Math.random() * 5);
      if (sub === 0) m.adhesin = !m.adhesin;
      else if (sub === 1) m.keepAdhesin1 = !(m.keepAdhesin1 !== false);
      else if (sub === 2) m.keepAdhesin2 = !(m.keepAdhesin2 !== false);
      else if (sub === 3) m.maxConnections = 1 + Math.floor(Math.random() * 8);
      else m.neverSplit = m.neverSplit ? false : (Math.random() < 0.35);
    } else if (r < 0.80) {
      const sub = Math.floor(Math.random() * 4);
      if (sub === 0) m.nutrientPriority = Math.max(0.2, Math.min(4.5, +(m.nutrientPriority + (Math.random() - 0.5) * 1.6).toFixed(2)));
      else if (sub === 1) m.swimForce = Math.max(0.05, Math.min(0.60, +(m.swimForce + (Math.random() - 0.5) * 0.3).toFixed(2)));
      else if (sub === 2) m.buoyancy = Math.max(-1, Math.min(1, +((m.buoyancy ?? 0.8) + (Math.random() - 0.5) * 1.0).toFixed(1)));
      else m.hue = Math.round((m.hue + (Math.random() - 0.5) * 80 + 360) % 360);
    } else {
      const sub = Math.floor(Math.random() * 10), rch = () => Math.floor(Math.random() * 4), c2 = v => Math.max(-2, Math.min(2, +v.toFixed(1)));
      if (sub === 0) m.sigIn = rch();
      else if (sub === 1) m.sigOut = rch();
      else if (sub === 2) m.sigMult = c2((m.sigMult ?? 0) + (Math.random() - 0.5) * 1.8);
      else if (sub === 3) { m.sigIn2 = rch(); m.sigMult2 = c2((m.sigMult2 ?? 0) + (Math.random() - 0.5) * 1.8); }
      else if (sub === 4) { m.sigInContract = rch(); m.myoContract = c2((m.myoContract ?? 0) + (Math.random() - 0.5) * 1.8); }
      else if (sub === 5) { m.sigInLift = rch(); m.myoLift = c2((m.myoLift ?? 0) + (Math.random() - 0.5) * 1.8); }
      else if (sub === 6) { m.sigInTurn = rch(); m.myoTurn = c2((m.myoTurn ?? 0) + (Math.random() - 0.5) * 1.8); }
      else if (sub === 7) { m.neuroMode = ['osc', 'amp', 'thresh', 'memory'][rch()]; m.oscFreq = Math.max(0.3, Math.min(3.0, +((m.oscFreq ?? 1) + (Math.random() - 0.5) * 1.2).toFixed(1))); }
      else if (sub === 8) { m.sigBias = Math.max(-1, Math.min(1, +((m.sigBias ?? 0) + (Math.random() - 0.5) * 0.8).toFixed(2))); m.sigInFreq = rch(); m.freqMult = c2((m.freqMult ?? 0) + (Math.random() - 0.5) * 1.6); }
      else { m.senseTarget = ['food', 'cell', 'light'][Math.floor(Math.random() * 3)]; m.secType = Math.random() < 0.5 ? 'toxin' : 'smell'; }
    }
  }
  return g;
}

function getReachableModes(genome) {
  const seen = new Set([0]);
  const q = [0];
  while (q.length) {
    const idx = q.shift();
    const m = genome.modes[idx];
    if (!m || m.neverSplit) continue;
    if (!seen.has(m.child1)) { seen.add(m.child1); q.push(m.child1); }
    if (!seen.has(m.child2)) { seen.add(m.child2); q.push(m.child2); }
  }
  return [...seen];
}

function getFreeSlot(genome, reachable) {
  for (let i = 1; i < MODE_COUNT; i++) {
    if (!reachable.includes(i)) return i;
  }
  return -1;
}

function isViableGenome(genome, hasPrey = true) {
  const reach = getReachableModes(genome);
  let hasFeeder = false;
  let canReproduce = false;
  for (const idx of reach) {
    const m = genome.modes[idx];
    if (!m) continue;
    if (
      m.type === 'phagocyte' ||
      m.type === 'photocyte' ||
      m.type === 'nitrocyte' ||
      ((m.type === 'devorocyte' || m.type === 'virocyte') && hasPrey)
    ) {
      hasFeeder = true;
    }
    if (!m.neverSplit && m.type !== 'gametocyte' && (m.child1 === 0 || m.child2 === 0 || reach.includes(m.child1))) {
      canReproduce = true;
    }
  }
  return hasFeeder && canReproduce;
}

function tagSpeciesName(base, suffix) {
  const clean = (base || 'Вид').split('+')[0].slice(0, 10);
  return `${clean}+${suffix}`;
}

export function mutateGenomeSmart(genome, w, parent, cfg) {
  const g = cloneGenome(genome, true);
  const reach = getReachableModes(g);
  const typesIn = new Set(reach.map(i => g.modes[i].type));
  const used = new Set(reach);
  const ALL_TYPES = Object.keys(CELL_TYPES);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const rndi = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const snap = (v, step = 15) => Math.round(v / step) * step;
  const randHue = (base = null) => (base !== null && Math.random() < 0.35)
    ? Math.round((base + rnd(-55, 55) + 360) % 360)
    : Math.floor(Math.random() * 360);
  const nextFree = () => {
    for (let i = 1; i < MODE_COUNT; i++) {
      if (!used.has(i)) { used.add(i); return i; }
    }
    return -1;
  };

  // Анализ среды
  const cells = w ? w.cells : [];
  const totalCells = cells.length || 1;
  const totalFood = w ? w.foods.length : 50;
  const foodPerCell = totalFood / totalCells;
  let predCells = 0, preyCells = 0, hasThreats = false;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], t = c.genome.modes[c.modeIdx]?.type;
    if (t === 'devorocyte') predCells++;
    if (c.genome.id !== genome.id) {
      if (t === 'devorocyte' || t === 'virocyte' || t === 'secrocyte' || t === 'spinocyte') hasThreats = true;
      if (t !== 'devorocyte' && t !== 'keratinocyte') preyCells++;
    }
  }
  const predRatio = predCells / totalCells;
  const isPred = typesIn.has('devorocyte');
  const hasLight = (cfg?.lightBase ?? 1) > 0.35;
  const hasGrav = (cfg?.gravity ?? 0) > 0.008;
  const starving = (isPred && (preyCells < 8 || predRatio > 0.32)) || (!isPred && foodPerCell < 1.1);
  let resetToRoot = false;

  const getEmittedChannels = () => {
    const ch = [];
    for (const i of getReachableModes(g)) {
      const m = g.modes[i];
      if (m && (m.type === 'stereocyte' || m.type === 'senseocyte' || m.type === 'neurocyte' || m.type === 'barocyte')) {
        const out = m.sigOut || 0;
        if (!ch.includes(out)) ch.push(out);
      }
    }
    return ch;
  };

  const pickCh = (emitted, avoid = -1) => {
    const pool = emitted.filter(c => c !== avoid);
    if (pool.length) return pick(pool);
    const all = [0, 1, 2, 3].filter(c => c !== avoid);
    return pick(all);
  };

  // Логичная настройка параметров для ЛЮБОЙ из 20 клеток
  const configureLogicalMode = (m, emitted = getEmittedChannels(), forceRandomColor = true) => {
    if (forceRandomColor) m.hue = randHue(g.modes[0]?.hue ?? null);
    const t = m.type;
    const ch1 = pickCh(emitted);
    const ch2 = emitted.length > 1 ? pickCh(emitted, ch1) : (Math.random() < 0.5 ? ch1 : rndi(0, 3));
    const nonZeroSign = () => (Math.random() < 0.5 ? 1 : -1);

    if (t === 'phagocyte' || t === 'photocyte' || t === 'nitrocyte') {
      m.nutrientPriority = +rnd(1.2, 2.8).toFixed(2);
      m.splitMass = +rnd(1.15, 2.25).toFixed(2);
      m.maxConnections = rndi(2, 8);
    } else if (t === 'devorocyte') {
      m.nutrientPriority = +rnd(1.4, 2.6).toFixed(2);
      m.splitMass = +rnd(1.25, 2.2).toFixed(2);
      m.maxConnections = rndi(2, 6);
    } else if (t === 'flagellocyte') {
      m.swimForce = +rnd(0.14, 0.52).toFixed(2);
      m.nutrientPriority = +rnd(0.35, 1.05).toFixed(2);
      m.sigIn = ch1;
      m.sigMult = emitted.length ? +(nonZeroSign() * rnd(0.5, 1.8)).toFixed(1) : +(rnd(-0.8, 1.2)).toFixed(1);
      m.sigIn2 = ch2;
      m.sigMult2 = (emitted.length && Math.random() < 0.65) ? +(nonZeroSign() * rnd(0.6, 1.8)).toFixed(1) : 0;
    } else if (t === 'lipocyte') {
      m.nutrientPriority = +rnd(0.35, 1.45).toFixed(2);
      m.splitMass = +rnd(1.4, 2.6).toFixed(2);
      m.maxConnections = rndi(3, 8);
    } else if (t === 'keratinocyte') {
      m.nutrientPriority = +rnd(0.75, 1.6).toFixed(2);
      m.maxConnections = rndi(2, 6);
    } else if (t === 'spinocyte') {
      m.nutrientPriority = +rnd(0.65, 1.55).toFixed(2);
      m.maxConnections = rndi(1, 5);
    } else if (t === 'glueocyte') {
      m.nutrientPriority = +rnd(0.7, 1.5).toFixed(2);
      m.maxConnections = rndi(2, 6);
    } else if (t === 'stereocyte' || t === 'senseocyte') {
      const targets = isPred ? ['cell', 'cell', 'food']
        : (typesIn.has('photocyte') ? ['light', 'food', 'cell'] : ['food', 'cell', 'light']);
      m.senseTarget = pick(targets);
      m.sigOut = emitted.length < 4 ? pick([0, 1, 2, 3].filter(c => !emitted.includes(c))) : rndi(0, 3);
      m.nutrientPriority = +rnd(1.1, 2.2).toFixed(2);
    } else if (t === 'neurocyte') {
      const modes = emitted.length ? ['osc', 'osc', 'amp', 'thresh', 'memory'] : ['osc'];
      m.neuroMode = pick(modes);
      m.sigIn = ch1;
      m.sigOut = m.neuroMode === 'osc'
        ? (emitted.length < 4 ? pick([0, 1, 2, 3].filter(c => !emitted.includes(c))) : rndi(0, 3))
        : pickCh([0, 1, 2, 3], m.sigIn);
      m.oscFreq = +rnd(0.4, 2.6).toFixed(1);
      m.sigMult = m.neuroMode === 'osc'
        ? (Math.random() < 0.4 ? +(nonZeroSign() * rnd(0.5, 2.0)).toFixed(1) : 0)
        : +(nonZeroSign() * rnd(0.7, 2.5)).toFixed(1);
      m.sigBias = +(rnd(-0.5, 0.5)).toFixed(2);
      m.sigInFreq = ch2;
      m.freqMult = (emitted.length && m.neuroMode === 'osc' && Math.random() < 0.45) ? +(rnd(-1.2, 1.5)).toFixed(1) : 0;
      m.nutrientPriority = +rnd(1.1, 2.4).toFixed(2);
    } else if (t === 'myocyte') {
      m.sigIn = ch1;
      m.sigInContract = Math.random() < 0.55 ? ch2 : ch1;
      m.sigInTurn = Math.random() < 0.65 ? ch1 : ch2;
      m.sigInLift = m.sigInContract;
      const style = rndi(0, 2);
      if (style === 0) {
        m.sigMult = +(nonZeroSign() * rnd(0.7, 1.9)).toFixed(1);
        m.myoContract = +(rnd(-0.8, 1.2)).toFixed(1);
        m.myoTurn = Math.random() < 0.4 ? +(nonZeroSign() * rnd(0.5, 1.5)).toFixed(1) : 0;
        m.myoLift = 0;
      } else if (style === 1) {
        m.sigMult = Math.random() < 0.5 ? +(nonZeroSign() * rnd(0.4, 1.2)).toFixed(1) : 0;
        m.myoContract = +(nonZeroSign() * rnd(1.0, 2.0)).toFixed(1);
        m.myoLift = +(nonZeroSign() * rnd(1.0, 2.0)).toFixed(1);
        m.myoTurn = Math.random() < 0.5 ? +(nonZeroSign() * rnd(0.5, 1.4)).toFixed(1) : 0;
      } else {
        m.sigMult = +(nonZeroSign() * rnd(0.5, 1.5)).toFixed(1);
        m.myoTurn = +(nonZeroSign() * rnd(0.8, 1.9)).toFixed(1);
        m.myoContract = +(rnd(-1.2, 1.4)).toFixed(1);
        m.myoLift = 0;
      }
      m.nutrientPriority = +rnd(0.7, 1.8).toFixed(2);
    } else if (t === 'secrocyte') {
      m.secType = Math.random() < 0.72 ? 'toxin' : 'smell';
      m.sigIn = ch1;
      m.sigMult = emitted.length ? +(rnd(0.8, 2.0)).toFixed(1) : 0;
      m.sigIn2 = ch2;
      m.sigMult2 = (emitted.length > 1 && Math.random() < 0.45) ? +(rnd(0.8, 1.8)).toFixed(1) : 0;
      m.nutrientPriority = +rnd(0.8, 1.6).toFixed(2);
    } else if (t === 'ciliocyte') {
      m.sigIn = ch1;
      m.sigMult = (emitted.length && Math.random() < 0.5) ? +(nonZeroSign() * rnd(0.6, 1.8)).toFixed(1) : 0;
      m.sigIn2 = ch2;
      m.sigMult2 = (emitted.length && Math.random() < 0.5) ? +(nonZeroSign() * rnd(0.6, 1.8)).toFixed(1) : 0;
      m.nutrientPriority = +rnd(0.8, 1.6).toFixed(2);
    } else if (t === 'buoyocyte') {
      m.buoyancy = typesIn.has('photocyte') ? +rnd(0.3, 1.0).toFixed(1) : +rnd(-1.0, 1.0).toFixed(1);
      m.sigIn = ch1;
      m.sigMult = emitted.length ? +(nonZeroSign() * rnd(0.5, 1.8)).toFixed(1) : 0;
      m.nutrientPriority = +rnd(0.7, 1.5).toFixed(2);
    } else if (t === 'sporocyte') {
      m.sigIn = ch1;
      m.sigMult = emitted.length ? +(nonZeroSign() * rnd(0.7, 1.8)).toFixed(1) : 0;
      m.sigIn2 = ch2;
      m.sigMult2 = (emitted.length > 1 && Math.random() < 0.5) ? +(nonZeroSign() * rnd(0.7, 1.8)).toFixed(1) : 0;
      m.nutrientPriority = +rnd(0.8, 1.5).toFixed(2);
    } else if (t === 'virocyte') {
      m.child1 = 0; // Заражённая клетка превращается в корень этого вида!
      m.nutrientPriority = +rnd(0.7, 1.5).toFixed(2);
      m.maxConnections = rndi(1, 4);
    } else if (t === 'gametocyte') {
      m.adhesin = false;
      m.child1 = 0; // Зигота стартует с корня M1
      m.child2 = 0;
      m.splitMass = +rnd(1.3, 2.2).toFixed(2);
      m.nutrientPriority = +rnd(0.8, 1.4).toFixed(2);
    } else if (t === 'vasculocyte' || t === 'osteocyte') { m.nutrientPriority = +rnd(1.0, 2.0).toFixed(2); m.maxConnections = rndi(4, 8);
    } else if (t === 'macrophage' || t === 'hemostocyte') { m.nutrientPriority = +rnd(0.9, 1.8).toFixed(2); m.maxConnections = rndi(2, 6);
    } else if (t === 'electrocyte') { m.sigIn = ch1; m.sigMult = emitted.length ? +(rnd(0.8, 2.0)).toFixed(1) : 0; m.nutrientPriority = +rnd(1.0, 1.9).toFixed(2);
    } else if (t === 'barocyte') { m.sigOut = emitted.length < 4 ? pick([0, 1, 2, 3].filter(c => !emitted.includes(c))) : rndi(0, 3); m.nutrientPriority = +rnd(0.9, 1.7).toFixed(2);
    } else if (t === 'stemocyte') {
      const altTargets = reach.filter(idx => idx !== 0);
      m.sigIn = ch1;
      m.sigMult = +(nonZeroSign() * rnd(0.8, 1.8)).toFixed(1);
      m.sigIn2 = ch2;
      m.sigMult2 = (emitted.length > 1 && Math.random() < 0.5) ? +(nonZeroSign() * rnd(0.8, 1.8)).toFixed(1) : 0;
      m.child1 = altTargets.length ? pick(altTargets) : 0;
      m.child2 = altTargets.length > 1 ? pick(altTargets) : 0;
      m.nutrientPriority = +rnd(0.9, 1.6).toFixed(2);
    }
    return m;
  };

  // Хелпер: безопасно встроить любой из 20 типов клеток в организм (сохраняя размножение!)
  const attachOrgan = (newType, opts = {}, suffix = '') => {
    const sNew = nextFree();
    if (sNew === -1) return -1;
    const curReach = getReachableModes(g);
    const hosts = curReach.filter(i => !g.modes[i].neverSplit && g.modes[i].type !== 'gametocyte' && g.modes[i].adhesin);
    const fallbackHosts = curReach.filter(i => !g.modes[i].neverSplit && g.modes[i].type !== 'gametocyte');
    const hIdx = hosts.length ? pick(hosts) : (fallbackHosts.length ? pick(fallbackHosts) : 0);
    const host = g.modes[hIdx];
    if (!host || host.neverSplit || host.type === 'gametocyte') return -1;

    const isTerminal = !!opts.neverSplit || newType === 'gametocyte' || newType === 'stemocyte';
    const ang = opts.angle ?? pick([-150, -120, -90, -60, -45, 0, 45, 60, 90, 120, 150]);
    const c1A = opts.c1Angle ?? pick([-60, -45, -30, 0, 30, 45, 60]);
    const c2A = opts.c2Angle ?? -c1A;

    const useChild2 = host.child1 === 0 || (host.child2 !== 0 && Math.random() < 0.65);
    const oldTarget = useChild2 ? host.child2 : host.child1;

    const mode = makeMode(
      newType,
      opts.hue ?? randHue(host.hue),
      opts.splitMass ?? +rnd(1.15, 2.0).toFixed(2),
      ang,
      isTerminal ? 0 : sNew,
      isTerminal ? 0 : oldTarget,
      newType !== 'gametocyte',
      {
        maxConnections: opts.maxConnections ?? rndi(2, 7),
        keepAdhesin1: opts.keepAdhesin1 ?? true,
        keepAdhesin2: opts.keepAdhesin2 ?? (Math.random() < 0.75),
        c1Angle: c1A,
        c2Angle: c2A,
        neverSplit: !!opts.neverSplit
      }
    );

    configureLogicalMode(mode, getEmittedChannels(), false);
    if (opts.extra) Object.assign(mode, opts.extra);
    if (!isTerminal && newType !== 'virocyte') {
      mode.child1 = sNew;
      mode.child2 = oldTarget;
    }
    if (newType === 'virocyte') {
      mode.child1 = 0;
      mode.child2 = oldTarget;
    }

    g.modes[sNew] = mode;

    // Если терминальный орган (напр. Гаметоцит или neverSplit) — не перекрываем единственный путь к 0
    if (isTerminal && host.child1 === 0 && host.child2 === 0) {
      host.child2 = sNew;
    } else if (isTerminal && oldTarget === 0) {
      if (useChild2 && host.child1 !== 0) {
        // Вставим промежуточную развилку, если есть слот, иначе делаем делящимся
        mode.neverSplit = false;
        if (newType !== 'gametocyte') mode.child2 = 0;
        host.child2 = sNew;
      } else {
        host.child1 = sNew;
      }
    } else {
      if (useChild2) host.child2 = sNew;
      else host.child1 = sNew;
    }

    host.adhesin = true;
    host.maxConnections = Math.max(host.maxConnections ?? 4, rndi(4, 8));
    if (suffix) g.name = tagSpeciesName(g.name, suffix);
    return sNew;
  };

  // Авто-подключение сигналов: если появился новый датчик/нейрон, подключаем совместимые органы
  const autoWireReceivers = (newCh) => {
    for (const i of getReachableModes(g)) {
      const m = g.modes[i];
      if (!m) continue;
      if (m.type === 'flagellocyte' && Math.abs(m.sigMult2 || 0) < 0.05) {
        m.sigIn2 = newCh; m.sigMult2 = +(pick([-1, 1]) * rnd(0.8, 1.7)).toFixed(1);
      } else if (m.type === 'myocyte' && Math.abs(m.sigMult || 0) < 0.05) {
        m.sigIn = newCh; m.sigMult = +(pick([-1, 1]) * rnd(0.8, 1.8)).toFixed(1);
      } else if (m.type === 'secrocyte' && Math.abs(m.sigMult || 0) < 0.05) {
        m.sigIn = newCh; m.sigMult = +rnd(1.0, 2.0).toFixed(1);
      } else if (m.type === 'buoyocyte' && Math.abs(m.sigMult || 0) < 0.05) {
        m.sigIn = newCh; m.sigMult = +(pick([-1, 1]) * rnd(0.6, 1.6)).toFixed(1);
      } else if (m.type === 'sporocyte' && Math.abs(m.sigMult || 0) < 0.05) {
        m.sigIn = newCh; m.sigMult = +(pick([-1, 1]) * rnd(0.8, 1.7)).toFixed(1);
      } else if (m.type === 'ciliocyte' && Math.abs(m.sigMult2 || 0) < 0.05) {
        m.sigIn2 = newCh; m.sigMult2 = +(pick([-1, 1]) * rnd(0.7, 1.6)).toFixed(1);
      }
    }
  };

  // Выбор любого из 20 типов клеток (с умными весами, но у ВСЕХ вес >= 1.2)
  const pickSmartCellType = () => {
    const weighted = ALL_TYPES.map(t => {
      let wt = typesIn.has(t) ? 1.2 : 2.6;
      if (t === 'buoyocyte' && hasGrav) wt += 2.8;
      if ((t === 'nitrocyte' || t === 'sporocyte' || t === 'lipocyte') && (cfg?.dayNight || starving)) wt += 2.2;
      if ((t === 'spinocyte' || t === 'keratinocyte' || t === 'secrocyte') && hasThreats) wt += 2.4;
      if ((t === 'devorocyte' || t === 'virocyte') && (preyCells < 8 || predRatio > 0.30)) wt *= 0.45;
      if (t === 'photocyte' && !hasLight) wt *= 0.45;
      return { t, wt };
    });
    let r = Math.random() * weighted.reduce((s, x) => s + x.wt, 0);
    for (const item of weighted) { r -= item.wt; if (r <= 0) return item.t; }
    return pick(ALL_TYPES);
  };

  // Выбираем стратегию мутации
  const op = Math.random();

  // === СТРАТЕГИЯ 1: Архитектурная эволюция крупного тела (для малых организмов или редкого скачка) ===
  if ((reach.length <= 3 && op < 0.48) || (reach.length <= 5 && op < 0.08)) {
    const baseHue = randHue();
    const coreFeeder = pick(
      hasLight
        ? ['phagocyte', 'photocyte', 'nitrocyte']
        : ['phagocyte', 'nitrocyte']
    );
    const arch = rndi(0, 7);

    if (arch === 0) {
      // Гекса-колония со случайным органом поддержки
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree(), s4 = nextFree();
      if (s4 !== -1) {
        const support = pick(['lipocyte', 'nitrocyte', 'keratinocyte', 'glueocyte', 'sporocyte', 'buoyocyte']);
        const outer = pick(['ciliocyte', 'flagellocyte', 'spinocyte', 'secrocyte', 'virocyte', 'gametocyte']);
        g.modes[0] = makeMode(coreFeeder, baseHue, +rnd(1.25, 1.55).toFixed(2), snap(rnd(-60, 60)), s1, s2, true, { maxConnections: rndi(5, 8), nutrientPriority: 2.0 });
        g.modes[s1] = configureLogicalMode(makeMode(support, randHue(baseHue), +rnd(1.3, 1.65).toFixed(2), 60, s1, s2, true, { maxConnections: rndi(5, 8), c1Angle: 60, c2Angle: -60 }), [], false);
        g.modes[s2] = makeMode(coreFeeder, randHue(baseHue), +rnd(1.3, 1.55).toFixed(2), 90, s3, s4, true, { maxConnections: 6, keepAdhesin2: false, c1Angle: 45, c2Angle: -45, nutrientPriority: 1.7 });
        g.modes[s3] = configureLogicalMode(makeMode(outer, randHue(), 2.6, 0, outer === 'virocyte' || outer === 'gametocyte' ? 0 : s3, s3, false, { neverSplit: outer !== 'gametocyte' }), [], false);
        g.modes[s4] = makeMode(coreFeeder, baseHue, +rnd(1.6, 2.0).toFixed(2), 0, 0, s2, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.5 });
        g.name = tagSpeciesName(g.name, 'Колон'); resetToRoot = true;
      }
    } else if (arch === 1) {
      // Двусторонний рулевой пловец / хищник / паразит (Стереоцит + 2 жгутика)
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree(), s4 = nextFree();
      if (s4 !== -1) {
        const head = (preyCells >= 10 && predRatio < 0.25 && Math.random() < 0.35) ? pick(['devorocyte', 'virocyte']) : coreFeeder;
        const ch = rndi(0, 3);
        const wingAng = pick([45, 55, 65, 75]);
        const spd = +rnd(0.22, 0.44).toFixed(2);
        const h2 = randHue();
        g.modes[0] = makeMode(head, baseHue, 1.45, 0, s1, s2, true, { maxConnections: 5, nutrientPriority: 1.8 });
        g.modes[s1] = makeMode(head === 'virocyte' ? coreFeeder : head, randHue(baseHue), 1.95, 0, 0, s1, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.9 });
        g.modes[s2] = makeMode('stereocyte', randHue(), 1.15, 90, s3, s4, true, { maxConnections: 4, c1Angle: -wingAng, c2Angle: wingAng, sigOut: ch, senseTarget: (head === 'devorocyte' || head === 'virocyte') ? 'cell' : (head === 'photocyte' ? 'light' : 'food'), nutrientPriority: 2.1 });
        g.modes[s3] = makeMode('flagellocyte', h2, 2.8, 0, s3, s3, false, { neverSplit: true, swimForce: spd, sigIn: ch, sigMult: 1.3, sigIn2: ch, sigMult2: 0.9, nutrientPriority: 0.45 });
        g.modes[s4] = makeMode('flagellocyte', h2, 2.8, 0, s4, s4, false, { neverSplit: true, swimForce: spd, sigIn: ch, sigMult: -1.3, sigIn2: ch, sigMult2: 0.9, nutrientPriority: 0.45 });
        g.name = tagSpeciesName(g.name, head === 'devorocyte' ? 'Хищн' : (head === 'virocyte' ? 'ВирПл' : 'Плов')); resetToRoot = true;
      }
    } else if (arch === 2) {
      // Многоканальный червь (S_move перистальтика + S_steer руление Стереоцитом)
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree(), s4 = nextFree(), s5 = nextFree();
      if (s5 !== -1) {
        const chSteer = 0, chOsc = 1;
        g.modes[0] = makeMode(coreFeeder, baseHue, 1.45, 0, s1, s2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.6 });
        g.modes[s1] = makeMode('stereocyte', randHue(), 1.95, 0, 0, s1, false, { keepAdhesin1: false, keepAdhesin2: true, sigOut: chSteer, senseTarget: 'food', nutrientPriority: 1.6 });
        g.modes[s2] = makeMode('myocyte', randHue(baseHue), 1.05, 0, s2, s3, true, { maxConnections: 3, keepAdhesin2: false, sigIn: chSteer, sigMult: 0.9, sigInTurn: chSteer, myoTurn: 1.1, sigInContract: chOsc, myoContract: 1.8, sigInLift: chOsc, myoLift: -1.8, nutrientPriority: 1.8 });
        g.modes[s3] = makeMode('neurocyte', randHue(), 1.0, 0, s3, s4, true, { maxConnections: 3, keepAdhesin2: false, neuroMode: 'osc', sigOut: chOsc, oscFreq: +rnd(1.3, 2.3).toFixed(1), nutrientPriority: 2.5 });
        g.modes[s4] = makeMode('myocyte', randHue(baseHue), 1.15, 0, s4, s5, true, { maxConnections: 3, keepAdhesin2: false, sigIn: chSteer, sigMult: -0.6, sigInContract: chOsc, myoContract: 1.8, sigInLift: chOsc, myoLift: 1.8, nutrientPriority: 1.2 });
        g.modes[s5] = makeMode(coreFeeder, randHue(baseHue), 2.8, 0, s5, s5, false, { neverSplit: true, nutrientPriority: 0.8 });
        g.name = tagSpeciesName(g.name, 'Червь'); resetToRoot = true;
      }
    } else if (arch === 3) {
      // Коралл-пылесос / шипастая ловушка (Цилиоцит + Фагоцит + Спиноцит/Глюоцит)
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree();
      if (s3 !== -1) {
        const trap = pick(['spinocyte', 'glueocyte', 'secrocyte', 'keratinocyte']);
        g.modes[0] = makeMode('phagocyte', baseHue, 1.45, 60, s1, s2, true, { maxConnections: 6, nutrientPriority: 1.8 });
        g.modes[s1] = makeMode('ciliocyte', randHue(), 1.4, -60, s1, s3, true, { maxConnections: 5, keepAdhesin2: false, nutrientPriority: 1.4 });
        g.modes[s2] = makeMode('nitrocyte', randHue(), 1.85, 0, 0, s2, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.3 });
        g.modes[s3] = configureLogicalMode(makeMode(trap, randHue(), 2.8, 0, s3, s3, false, { neverSplit: true }), [], false);
        g.name = tagSpeciesName(g.name, 'Пылес'); resetToRoot = true;
      }
    } else if (arch === 4) {
      // Плавучий плот / споровый организм (Фото/Нитро + Буйоцит + Липоцит + Спороцит)
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree();
      if (s3 !== -1) {
        g.modes[0] = makeMode(coreFeeder, baseHue, 1.4, 90, s1, s2, true, { maxConnections: 6, nutrientPriority: 1.8 });
        g.modes[s1] = configureLogicalMode(makeMode('buoyocyte', randHue(), 1.45, -90, s1, s3, true, { maxConnections: 5 }), [], false);
        g.modes[s2] = makeMode('lipocyte', randHue(), 1.9, 0, 0, s2, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.2 });
        g.modes[s3] = configureLogicalMode(makeMode('sporocyte', randHue(), 2.8, 0, s3, s3, false, { neverSplit: true }), [], false);
        g.name = tagSpeciesName(g.name, 'Плот'); resetToRoot = true;
      }
    } else if (arch === 5) {
      // Метаморф со Стемоцитом (Сенсоцит S3 -> Стемоцит превращается в боевую/быструю клетку!)
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree(), s4 = nextFree();
      if (s4 !== -1) {
        const ch = 2;
        const morph1 = pick(['spinocyte', 'devorocyte', 'secrocyte', 'keratinocyte', 'virocyte']);
        const morph2 = pick(['flagellocyte', 'sporocyte', 'ciliocyte']);
        g.modes[0] = makeMode(coreFeeder, baseHue, 1.4, 0, s1, s2, true, { maxConnections: 5, nutrientPriority: 1.9 });
        g.modes[s1] = makeMode('senseocyte', randHue(), 1.85, 90, 0, s1, false, { keepAdhesin1: false, keepAdhesin2: true, senseTarget: 'cell', sigOut: ch, nutrientPriority: 1.6 });
        g.modes[s2] = makeMode('stemocyte', randHue(), 2.8, 0, s3, s4, false, { neverSplit: true, sigIn: ch, sigMult: 1.5, sigIn2: ch, sigMult2: -1.2, nutrientPriority: 1.0 });
        g.modes[s3] = configureLogicalMode(makeMode(morph1, randHue(), 2.8, 0, morph1 === 'virocyte' ? 0 : s3, s3, false, { neverSplit: true }), [ch], false);
        g.modes[s4] = configureLogicalMode(makeMode(morph2, randHue(), 2.8, 0, s4, s4, false, { neverSplit: true }), [ch], false);
        g.name = tagSpeciesName(g.name, 'Стем'); resetToRoot = true;
      }
    } else if (arch === 6) {
      // Клейко-вирусный или шипастый охотник (Глюоцит + Вироцит/Девороцит + Жгутоцит)
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree();
      if (s3 !== -1) {
        const wpn = (preyCells >= 8 && Math.random() < 0.55) ? 'virocyte' : pick(['spinocyte', 'devorocyte', 'secrocyte']);
        g.modes[0] = makeMode(coreFeeder, baseHue, 1.45, 0, s1, s2, true, { maxConnections: 5, nutrientPriority: 1.8 });
        g.modes[s1] = makeMode('glueocyte', randHue(), 1.85, 60, 0, s3, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.5 });
        g.modes[s2] = configureLogicalMode(makeMode(wpn, randHue(), 2.8, 0, wpn === 'virocyte' ? 0 : s2, s2, false, { neverSplit: true }), [], false);
        g.modes[s3] = configureLogicalMode(makeMode('flagellocyte', randHue(), 2.8, 0, s3, s3, false, { neverSplit: true }), [], false);
        g.name = tagSpeciesName(g.name, wpn === 'virocyte' ? 'Вирус' : 'Ловуш'); resetToRoot = true;
      }
    } else {
      // Половая колония с Гаметоцитами + защитой
      const s1 = nextFree(), s2 = nextFree(), s3 = nextFree();
      if (s3 !== -1) {
        const extraCell = pick(['keratinocyte', 'spinocyte', 'ciliocyte', 'lipocyte', 'flagellocyte']);
        g.modes[0] = makeMode(coreFeeder, baseHue, 1.45, 60, s1, s2, true, { maxConnections: 6, nutrientPriority: 1.8 });
        g.modes[s1] = makeMode(coreFeeder, randHue(baseHue), 1.85, -60, 0, s3, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.6 });
        g.modes[s2] = makeMode('gametocyte', randHue(), 2.4, 0, 0, 0, false, { nutrientPriority: 1.1 });
        g.modes[s3] = configureLogicalMode(makeMode(extraCell, randHue(), 2.8, 0, s3, s3, false, { neverSplit: true }), [], false);
        g.name = tagSpeciesName(g.name, 'Гамет'); resetToRoot = true;
      }
    }
  }
  // === СТРАТЕГИЯ 2: Присоединить ЛЮБУЮ из 20 клеток (с логичной парой при необходимости) ===
  else if (reach.length < 10 && op < 0.72) {
    const newType = pickSmartCellType();
    const emitted = getEmittedChannels();
    const shortTag = CELL_TYPES[newType].short;

    // Если добавляем клетку, которой нужен сигнал (Миоцит, Стемоцит), а сигнала ещё нет — сначала добавим источник!
    if ((newType === 'myocyte' || newType === 'stemocyte') && emitted.length === 0) {
      const srcType = newType === 'myocyte' ? pick(['neurocyte', 'stereocyte']) : pick(['senseocyte', 'neurocyte']);
      const srcIdx = attachOrgan(srcType, {}, '');
      if (srcIdx !== -1) {
        const newCh = g.modes[srcIdx].sigOut || 0;
        const orgIdx = attachOrgan(newType, { neverSplit: newType === 'stemocyte' }, shortTag);
        if (orgIdx !== -1) {
          g.modes[orgIdx].sigIn = newCh;
          if (newType === 'myocyte') {
            g.modes[orgIdx].sigInContract = newCh;
            g.modes[orgIdx].sigInLift = newCh;
          }
          autoWireReceivers(newCh);
        }
      }
    } else if (newType === 'stereocyte' || newType === 'senseocyte' || newType === 'neurocyte') {
      const idx = attachOrgan(newType, {}, shortTag);
      if (idx !== -1) {
        const outCh = g.modes[idx].sigOut || 0;
        autoWireReceivers(outCh);
        // 45% шанс сразу привязать парный исполнительный орган к новому датчику/нейрону
        if (Math.random() < 0.45 && getReachableModes(g).length < 10) {
          const eff = pick(['flagellocyte', 'myocyte', 'secrocyte', 'ciliocyte', 'sporocyte', 'buoyocyte', 'stemocyte']);
          const eIdx = attachOrgan(eff, { neverSplit: eff === 'flagellocyte' || eff === 'stemocyte' }, '');
          if (eIdx !== -1) {
            g.modes[eIdx].sigIn = outCh;
            if (Math.abs(g.modes[eIdx].sigMult || 0) < 0.1) g.modes[eIdx].sigMult = +(pick([-1, 1]) * rnd(0.8, 1.8)).toFixed(1);
          }
        }
      }
    } else {
      const isTerm = (newType === 'flagellocyte' || newType === 'gametocyte' || newType === 'virocyte') && Math.random() < 0.65;
      attachOrgan(newType, { neverSplit: isTerm && newType !== 'gametocyte' }, shortTag);
    }
  }
  // === СТРАТЕГИЯ 3: Глубокая логичная мутация любых характеристик и цветов (1–3 режима) ===
  else if (op < 0.90) {
    const emitted = getEmittedChannels();
    const count = rndi(1, Math.min(3, reach.length));
    const recolorAll = Math.random() < 0.25;
    const shiftHue = rndi(25, 335);

    if (recolorAll) {
      for (const i of reach) g.modes[i].hue = Math.round((g.modes[i].hue + shiftHue) % 360);
    }

    for (let k = 0; k < count; k++) {
      const idx = pick(reach);
      const m = g.modes[idx];
      const prop = Math.random();

      if (prop < 0.18) {
        m.hue = Math.floor(Math.random() * 360);
      } else if (prop < 0.34) {
        m.splitMass = +Math.max(0.85, Math.min(2.65, m.splitMass + rnd(-0.35, 0.35))).toFixed(2);
      } else if (prop < 0.50) {
        m.splitAngle = Math.round(((m.splitAngle + rnd(-60, 60) + 540) % 360) - 180);
        if (Math.random() < 0.5) {
          m.c1Angle = snap(rnd(-90, 90), 15);
          m.c2Angle = Math.random() < 0.7 ? -m.c1Angle : snap(rnd(-90, 90), 15);
        }
      } else if (prop < 0.64) {
        m.maxConnections = Math.max(1, Math.min(8, (m.maxConnections ?? 4) + pick([-1, 1, 2])));
        if (Math.random() < 0.4) m.keepAdhesin2 = !m.keepAdhesin2;
      } else if (prop < 0.78) {
        const isApp = m.neverSplit || m.type === 'flagellocyte' || m.type === 'keratinocyte' || m.type === 'spinocyte';
        m.nutrientPriority = +Math.max(isApp ? 0.25 : 1.0, Math.min(isApp ? 1.5 : 3.6, m.nutrientPriority + rnd(-0.6, 0.6))).toFixed(2);
      } else {
        // Полная логичная перенастройка специфических параметров и каналов этой клетки!
        configureLogicalMode(m, emitted, Math.random() < 0.4);
      }
    }
  }
  // === СТРАТЕГИЯ 4: Логичная замена типа клетки в одном из режимов + перекалибровка ===
  else {
    const idx = pick(reach);
    const m = g.modes[idx];
    const feeders = ['phagocyte', 'photocyte', 'nitrocyte'];
    const weapons = ['devorocyte', 'spinocyte', 'secrocyte', 'virocyte', 'glueocyte'];
    const supports = ['lipocyte', 'keratinocyte', 'buoyocyte', 'ciliocyte', 'sporocyte', 'gametocyte'];
    const controls = ['stereocyte', 'senseocyte', 'neurocyte', 'myocyte', 'flagellocyte', 'stemocyte'];

    let newT;
    if (isPred && (preyCells < 8 || predRatio > 0.30) && m.type === 'devorocyte') {
      newT = hasLight && Math.random() < 0.5 ? 'photocyte' : 'phagocyte';
    } else if (idx === 0) {
      newT = pick(hasLight ? feeders : ['phagocyte', 'nitrocyte']);
    } else {
      // Любой тип из всех 20 (предпочтительно из родственной группы, но 45% — абсолютно любой!)
      if (Math.random() < 0.45) newT = pick(ALL_TYPES);
      else if (feeders.includes(m.type)) newT = pick(feeders);
      else if (weapons.includes(m.type)) newT = pick(weapons);
      else if (supports.includes(m.type)) newT = pick(supports);
      else newT = pick(controls);
    }

    m.type = newT;
    configureLogicalMode(m, getEmittedChannels(), true);
    if (newT === 'stereocyte' || newT === 'senseocyte' || newT === 'neurocyte') autoWireReceivers(m.sigOut || 0);
    g.name = tagSpeciesName(g.name, CELL_TYPES[newT].short);
  }

  const ok = isViableGenome(g, preyCells > 4);
  return { genome: ok ? g : cloneGenome(genome, false), resetToRoot: ok && resetToRoot };
}


export function divideCell(w, parent, mutChance = 0, stepDistMult = 0.58, cfg = null) {
  if (!w.cells.includes(parent)) return;
  const mode = parent.genome.modes[parent.modeIdx] || parent.genome.modes[0];

  let g1 = parent.genome;
  let g2 = parent.genome;
  let c2Mode = mode.child2;
  let makeAdhesin = !!mode.adhesin;
  let detachedMutant = false;
  const genNext = parent.generation + 1;
  const mutMode = cfg?.mutationMode || 'smart';

  if (mutMode !== 'off' && mutChance > 0) {
    if (mutMode === 'random') {
      if (Math.random() < mutChance) {
        g2 = mutateGenome(parent.genome);
        if (mode.adhesin) { makeAdhesin = false; detachedMutant = true; }
      }
    } else if (!mode.adhesin && Math.random() < mutChance) {
      const res = mutateGenomeSmart(parent.genome, w, parent, cfg);
      g2 = res.genome || res;
      if (res.resetToRoot) c2Mode = 0;
    } else if (mode.adhesin && Math.random() < mutChance * 0.25) {
      const reachNow = getReachableModes(parent.genome);
      const hasDetacher = reachNow.some(ri => {
        const rm = parent.genome.modes[ri];
        return rm && !rm.neverSplit && !rm.adhesin;
      });
      if (!hasDetacher) {
        const res = mutMode === 'smart' ? mutateGenomeSmart(parent.genome, w, parent, cfg) : mutateGenome(parent.genome);
        g2 = res.genome || res;
        c2Mode = 0;
        makeAdhesin = false;
        detachedMutant = true;
      }
    }
  }

  const splitRad = wrapAngle(parent.angle + mode.splitAngle * DEG);
  const ox = Math.cos(splitRad) * (parent.r * stepDistMult);
  const oy = Math.sin(splitRad) * (parent.r * stepDistMult);
  const halfE = parent.energy * 0.5;

  const oldLinks = parent.links.map(l => l.a === parent
    ? { nb: l.b, parentRel: l.relA, nbRel: l.relB }
    : { nb: l.a, parentRel: l.relB, nbRel: l.relA }
  );
  removeCell(w, parent);
  const pIdx = w.cells.indexOf(parent);
  if (pIdx !== -1) w.cells.splice(pIdx, 1);

  const a1 = wrapAngle(splitRad + (mode.c1Angle || 0) * DEG);
  const a2 = wrapAngle(splitRad + (mode.c2Angle || 0) * DEG);

  const c1 = spawnCell(w, parent.x + ox, parent.y + oy, g1, mode.child1, a1, halfE, genNext);
  const c2 = spawnCell(w, parent.x - ox, parent.y - oy, g2, c2Mode, a2, halfE, genNext);

  if (c1 && c2) {
    c1._splitAnim = 1.0; c2._splitAnim = 1.0;
    c1._splitAxis = splitRad; c2._splitAxis = splitRad;
    c1._splitPartner = c2; c2._splitPartner = c1;
    const kick = makeAdhesin ? 0.35 : 0.65;
    c1.vx = parent.vx + Math.cos(splitRad) * kick;
    c1.vy = parent.vy + Math.sin(splitRad) * kick;
    c2.vx = parent.vx - Math.cos(splitRad) * kick;
    c2.vy = parent.vy - Math.sin(splitRad) * kick;
    if (makeAdhesin) {
      linkCells(w, c1, c2, wrapAngle(splitRad + Math.PI - a1), wrapAngle(splitRad - a2));
    }
    const keep1 = mode.keepAdhesin1 !== false;
    const keep2 = detachedMutant ? false : (mode.keepAdhesin2 !== false);
    for (const item of oldLinks) {
      const nb = item.nb;
      if (!w.cells.includes(nb)) continue;
      const worldDir = parent.angle + item.parentRel;
      const dot = Math.cos(wrapAngle(item.parentRel - mode.splitAngle * DEG));
      if (dot > 0.05) {
        if (keep1) linkCells(w, c1, nb, wrapAngle(worldDir - c1.angle), item.nbRel);
      } else if (dot < -0.05) {
        if (keep2) linkCells(w, c2, nb, wrapAngle(worldDir - c2.angle), item.nbRel);
      } else {
        if (keep1) linkCells(w, c1, nb, wrapAngle(worldDir - c1.angle), item.nbRel);
        if (keep2) linkCells(w, c2, nb, wrapAngle(worldDir - c2.angle), item.nbRel);
      }
    }
  }
}

function relaxSchematic(w, iters = 36) {
  for (let it = 0; it < iters; it++) {
    for (const l of w.links) {
      const a = l.a, b = l.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const splitScale = (a._splitPartner === b && a._splitEase !== undefined)
        ? (0.28 + 0.72 * a._splitEase) : 1.0;
      const tgt = (a.r + b.r) * splitScale;
      const corr = (d - tgt) * 0.45;
      const nx = dx / d, ny = dy / d;
      a.x += nx * corr; a.y += ny * corr;
      b.x -= nx * corr; b.y -= ny * corr;

      // Мягко держим краевые углы, как в основной физике
      const angA = a.angle + l.relA;
      const angB = b.angle + l.relB;
      const rAx = Math.cos(angA) * a.r * splitScale, rAy = Math.sin(angA) * a.r * splitScale;
      const rBx = Math.cos(angB) * b.r * splitScale, rBy = Math.sin(angB) * b.r * splitScale;
      const gx = (b.x + rBx) - (a.x + rAx);
      const gy = (b.y + rBy) - (a.y + rAy);
      a.x += gx * 0.14; a.y += gy * 0.14;
      b.x -= gx * 0.14; b.y -= gy * 0.14;
    }
    for (let i = 0; i < w.cells.length; i++) {
      for (let j = i + 1; j < w.cells.length; j++) {
        const a = w.cells[i], b = w.cells[j];
        const linked = a.links.some(l => l.a === b || l.b === b);
        const isPair = a._splitPartner === b && a._splitEase !== undefined;
        let minD;
        if (isPair) {
          minD = (a.r + b.r) * (0.28 + 0.72 * a._splitEase) + (linked ? 0 : 7 * a._splitEase);
        } else {
          minD = a.r + b.r + (linked ? 0 : 7);
        }
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        if (d < minD) {
          const push = (minD - d) * 0.44;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }
  }
}

function centerSchematic(w) {
  if (w.cells.length === 0) return;
  let sx = 0, sy = 0;
  for (const c of w.cells) { sx += c.x; sy += c.y; }
  sx /= w.cells.length; sy /= w.cells.length;
  for (const c of w.cells) { c.x -= sx; c.y -= sy; }
}

export function buildSchematic(schemeWorld, genome, steps) {
  schemeWorld.cells = [];
  schemeWorld.links = [];
  schemeWorld.foods = [];
  schemeWorld.particles = [];
  schemeWorld.chems = [];
  schemeWorld.nextCellId = 1;
  schemeWorld.ticks = steps;

  spawnCell(schemeWorld, 0, 0, genome, 0, -Math.PI / 2, 1.5, 1);

  for (let st = 0; st < steps; st++) {
    const snapshot = [...schemeWorld.cells];
    for (const parent of snapshot) {
      if (!schemeWorld.cells.includes(parent)) continue;
      if (schemeWorld.cells.length >= 48) break;
      const mode = parent.genome.modes[parent.modeIdx] || parent.genome.modes[0];
      if (mode.neverSplit || mode.type === 'gametocyte' || parent.links.length > (mode.maxConnections ?? 4)) continue;
      divideCell(schemeWorld, parent, 0, mode.adhesin ? 0.92 : 1.35);
    }
    for (const c of schemeWorld.cells) {
      c._splitAnim = 0; c._splitEase = undefined; c._splitPartner = null;
    }
    relaxSchematic(schemeWorld, 36);
  }
  centerSchematic(schemeWorld);
}
export function spawnPrimordialSoup(w) {
  const types = Object.keys(CELL_TYPES);
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * (w.radius - 80);
    const modes = [];
    for (let k = 0; k < MODE_COUNT; k++) {
      const t = types[Math.floor(Math.random() * types.length)];
      modes.push(makeMode(
        t, Math.round((CELL_TYPES[t].hue + (Math.random() - 0.5) * 40 + 360) % 360),
        +(1.4 + Math.random() * 1.1).toFixed(2),
        Math.floor(Math.random() * 360 - 180),
        Math.floor(Math.random() * MODE_COUNT),
        Math.floor(Math.random() * MODE_COUNT),
        Math.random() < 0.45,
        { swimForce: +(0.15 + Math.random() * 0.25).toFixed(2), nutrientPriority: +(0.5 + Math.random() * 1.5).toFixed(2) }
      ));
    }
    spawnCell(w, Math.cos(a) * d, Math.sin(a) * d, { id: genGenomeId(), name: 'Мутант', modes }, 0, Math.random() * Math.PI * 2, 1.35, 1);
  }
}


export function buildSchematicAnimated(w, genome, timeFloat) {
  const fullSteps = Math.max(0, Math.floor(timeFloat));
  const frac = Math.max(0, Math.min(1, timeFloat - fullSteps));
  buildSchematic(w, genome, fullSteps);
  if (frac <= 0.002 || w.cells.length >= 48) return;

  // Фаза 1 (0..0.32): предмитозное вытягивание и перетяжка перед разрывом
  if (frac < 0.32) {
    const prep = frac / 0.32;
    for (const c of w.cells) {
      const m = genome.modes[c.modeIdx];
      if (!m || m.neverSplit || m.type === 'gametocyte' || c.links.length > (m.maxConnections ?? 4)) continue;
      c._mitosisPrep = prep;
    }
    return;
  }

  // Фаза 2 (0.32..1.0): честное разделение с плавным расхождением и расталкиванием соседей
  const t = (frac - 0.32) / 0.68;
  const ease = t * t * (3 - 2 * t);
  const snapshot = [...w.cells];
  for (const parent of snapshot) {
    if (!w.cells.includes(parent)) continue;
    if (w.cells.length >= 48) break;
    const mode = parent.genome.modes[parent.modeIdx] || parent.genome.modes[0];
    if (mode.neverSplit || mode.type === 'gametocyte' || parent.links.length > (mode.maxConnections ?? 4)) continue;

    const prevCount = w.cells.length;
    divideCell(w, parent, 0, (mode.adhesin ? 0.92 : 1.35) * (0.28 + 0.72 * ease));
    if (w.cells.length > prevCount) {
      const c2 = w.cells[w.cells.length - 1];
      const c1 = w.cells[w.cells.length - 2];
      const rScale = 0.78 + 0.22 * ease;
      c1.r *= rScale; c2.r *= rScale;
      c1._splitEase = ease; c2._splitEase = ease;
      c1._splitAnim = 1 - ease; c2._splitAnim = 1 - ease;
    }
  }
  relaxSchematic(w, 36);
  centerSchematic(w);
}
