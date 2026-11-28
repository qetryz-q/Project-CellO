// Мост JS <-> Zig WebAssembly (wasm/cell_lab.wasm) с zero-copy буферами рендера.
import { CELL_TYPES, MODE_COUNT, getLight, makeMode, padModes } from './config.js?v=1795875229';
import { drawCellAnatomy, createDeathTracker, updateDeathTrackerFromList, stepAndRenderDeaths, drawPetriDish } from './render.js?v=1795875229';

export const CELL_TYPE_LIST = [
  'phagocyte', 'photocyte', 'flagellocyte', 'devorocyte', 'lipocyte',
  'keratinocyte', 'stereocyte', 'senseocyte', 'myocyte', 'neurocyte',
  'secrocyte', 'virocyte', 'glueocyte', 'buoyocyte', 'stemocyte',
  'nitrocyte', 'gametocyte', 'ciliocyte', 'spinocyte', 'sporocyte',
  'vasculocyte', 'osteocyte', 'macrophage', 'hemostocyte', 'electrocyte', 'barocyte'
];

const TYPE_TO_ID = Object.fromEntries(CELL_TYPE_LIST.map((t, i) => [t, i]));
const SENSE_TO_ID = { food: 0, cell: 1, light: 2 };
const ID_TO_SENSE = ['food', 'cell', 'light'];
const SEC_TO_ID = { toxin: 0, smell: 1 };
const ID_TO_SEC = ['toxin', 'smell'];
const NEURO_TO_ID = { osc: 0, amp: 1, thresh: 2, memory: 3 };
const ID_TO_NEURO = ['osc', 'amp', 'thresh', 'memory'];
const MUT_MODE_TO_ID = { smart: 0, random: 1, off: 2 };

// Размеры и смещения совпадают 1-в-1 с extern struct в zig/src/config.zig и world.zig
const MODE_SIZE = 84;
const RENDER_CELL_SIZE = 92;
const RENDER_LINK_SIZE = 28;
const FOOD_SIZE = 28;
const PARTICLE_SIZE = 24;
const RAD_SIZE = 16;
const CHEM_SIZE = 24;

function chanToI8(v) {
  return (v === null || v === undefined) ? -1 : (v & 3);
}
function i8ToChan(v) {
  return (v < 0 || v > 3) ? null : v;
}

export class WasmEngine {
  constructor(instance) {
    this.instance = instance;
    this.ex = instance.exports;
    this.memory = instance.exports.memory;
    this.radius = 540;
    this.maxCells = 420;
    this.maxFood = 520;
    this.genomeNames = new Map();
    this._deathTracker = createDeathTracker();

    // Проверка совпадения размеров структур ABI
    if (
      this.ex.getModeStructSize() !== MODE_SIZE ||
      this.ex.getRenderCellStructSize() !== RENDER_CELL_SIZE ||
      this.ex.getRenderLinkStructSize() !== RENDER_LINK_SIZE
    ) {
      throw new Error('WASM ABI struct size mismatch');
    }

    const seedLo = (Date.now() >>> 0) ^ ((Math.random() * 0xffffffff) >>> 0);
    const seedHi = ((Math.random() * 0xffffffff) >>> 0) ^ 0x9e3779b9;
    this.ex.initWorld(seedLo, seedHi);
  }

  _dv() {
    return new DataView(this.memory.buffer);
  }

  writeGenomeToStaging(genome) {
    const ptr = this.ex.getStagingModesPtr();
    const dv = this._dv();
    const modes = padModes(genome.modes);
    for (let i = 0; i < MODE_COUNT; i++) {
      const m = modes[i];
      const base = ptr + i * MODE_SIZE;
      dv.setUint8(base + 0, TYPE_TO_ID[m.type] ?? 0);
      dv.setUint8(base + 1, (m.child1 ?? 0) % MODE_COUNT);
      dv.setUint8(base + 2, (m.child2 ?? 0) % MODE_COUNT);
      dv.setUint8(base + 3, m.adhesin ? 1 : 0);
      dv.setUint8(base + 4, m.keepAdhesin1 !== false ? 1 : 0);
      dv.setUint8(base + 5, m.keepAdhesin2 !== false ? 1 : 0);
      dv.setUint8(base + 6, Math.max(1, Math.min(8, m.maxConnections ?? 4)));
      dv.setUint8(base + 7, m.neverSplit ? 1 : 0);

      dv.setUint8(base + 8, (m.sigIn ?? 0) & 3);
      dv.setUint8(base + 9, (m.sigOut ?? 0) & 3);
      dv.setUint8(base + 10, SENSE_TO_ID[m.senseTarget] ?? 0);
      dv.setUint8(base + 11, SEC_TO_ID[m.secType] ?? 0);
      dv.setUint8(base + 12, NEURO_TO_ID[m.neuroMode] ?? 0);
      dv.setInt8(base + 13, chanToI8(m.sigInContract));
      dv.setInt8(base + 14, chanToI8(m.sigInLift));
      dv.setInt8(base + 15, chanToI8(m.sigInTurn));

      dv.setInt8(base + 16, chanToI8(m.sigIn2));
      dv.setInt8(base + 17, chanToI8(m.sigInFreq));
      dv.setUint8(base + 18, 0);
      dv.setUint8(base + 19, 0);

      dv.setFloat32(base + 20, m.hue ?? 155, true);
      dv.setFloat32(base + 24, m.splitMass ?? 2.0, true);
      dv.setFloat32(base + 28, m.splitAngle ?? 0, true);
      dv.setFloat32(base + 32, m.c1Angle ?? 0, true);
      dv.setFloat32(base + 36, m.c2Angle ?? 0, true);
      dv.setFloat32(base + 40, m.nutrientPriority ?? 1.0, true);
      dv.setFloat32(base + 44, m.swimForce ?? 0.30, true);
      dv.setFloat32(base + 48, m.sigMult ?? 0, true);
      dv.setFloat32(base + 52, m.buoyancy ?? 0.8, true);
      dv.setFloat32(base + 56, m.oscFreq ?? 1.0, true);
      dv.setFloat32(base + 60, m.sigBias ?? 0, true);
      dv.setFloat32(base + 64, m.myoContract ?? 0, true);
      dv.setFloat32(base + 68, m.myoLift ?? 0, true);
      dv.setFloat32(base + 72, m.myoTurn ?? 0, true);
      dv.setFloat32(base + 76, m.sigMult2 ?? 0, true);
      dv.setFloat32(base + 80, m.freqMult ?? 0, true);
    }
  }

  readGenomeFromStaging(genomeId) {
    const ptr = this.ex.getStagingModesPtr();
    const dv = this._dv();
    const modes = [];
    for (let i = 0; i < MODE_COUNT; i++) {
      const base = ptr + i * MODE_SIZE;
      const type = CELL_TYPE_LIST[dv.getUint8(base + 0)] || 'phagocyte';
      modes.push(makeMode(
        type,
        Math.round(dv.getFloat32(base + 20, true)),
        +dv.getFloat32(base + 24, true).toFixed(2),
        Math.round(dv.getFloat32(base + 28, true)),
        dv.getUint8(base + 1),
        dv.getUint8(base + 2),
        dv.getUint8(base + 3) !== 0,
        {
          keepAdhesin1: dv.getUint8(base + 4) !== 0,
          keepAdhesin2: dv.getUint8(base + 5) !== 0,
          maxConnections: dv.getUint8(base + 6),
          neverSplit: dv.getUint8(base + 7) !== 0,
          sigIn: dv.getUint8(base + 8),
          sigOut: dv.getUint8(base + 9),
          senseTarget: ID_TO_SENSE[dv.getUint8(base + 10)] || 'food',
          secType: ID_TO_SEC[dv.getUint8(base + 11)] || 'toxin',
          neuroMode: ID_TO_NEURO[dv.getUint8(base + 12)] || 'osc',
          sigInContract: i8ToChan(dv.getInt8(base + 13)),
          sigInLift: i8ToChan(dv.getInt8(base + 14)),
          sigInTurn: i8ToChan(dv.getInt8(base + 15)),
          sigIn2: i8ToChan(dv.getInt8(base + 16)),
          sigInFreq: i8ToChan(dv.getInt8(base + 17)),
          c1Angle: Math.round(dv.getFloat32(base + 32, true)),
          c2Angle: Math.round(dv.getFloat32(base + 36, true)),
          nutrientPriority: +dv.getFloat32(base + 40, true).toFixed(2),
          swimForce: +dv.getFloat32(base + 44, true).toFixed(2),
          sigMult: +dv.getFloat32(base + 48, true).toFixed(2),
          buoyancy: +dv.getFloat32(base + 52, true).toFixed(2),
          oscFreq: +dv.getFloat32(base + 56, true).toFixed(2),
          sigBias: +dv.getFloat32(base + 60, true).toFixed(2),
          myoContract: +dv.getFloat32(base + 64, true).toFixed(2),
          myoLift: +dv.getFloat32(base + 68, true).toFixed(2),
          myoTurn: +dv.getFloat32(base + 72, true).toFixed(2),
          sigMult2: +dv.getFloat32(base + 76, true).toFixed(2),
          freqMult: +dv.getFloat32(base + 80, true).toFixed(2)
        }
      ));
    }
    return {
      id: genomeId,
      name: this.genomeNames.get(genomeId) || ('Вид #' + genomeId),
      modes
    };
  }

  syncEnv(cfg) {
    this.ex.setEnv(
      cfg.foodRate,
      cfg.foodNutrition ?? 1.0,
      cfg.viscosity,
      cfg.lightBase,
      cfg.dayNight ? 1 : 0,
      MUT_MODE_TO_ID[cfg.mutationMode] ?? 0,
      cfg.mutationRate,
      cfg.gravity,
      this.radius,
      this.maxCells,
      this.maxFood,
      cfg.time
    );
    if (this.ex.setLightEnv) {
      const stId = cfg.lightStyle === 'uniform' ? 0 : (cfg.lightStyle === 'gradient' ? 2 : 1);
      this.ex.setLightEnv(stId, cfg.lightRotate ? 1 : 0, cfg.lightAngle ?? -90, cfg.lightRotSpeed ?? 0.35, cfg.lightRange ?? 0.85);
    }
  }

  step(steps, turbo, cfg) {
    this.syncEnv(cfg);
    this.ex.stepSim(steps, turbo ? 1 : 0);
    cfg.time = this.ex.getEnvTime();
  }

  resetDeathTracker() {
    this._deathTracker.prev.clear();
    this._deathTracker.anims.length = 0;
    this._deathTracker.lastTick = -1;
  }

  clear() {
    this.ex.clearWorld();
    this.resetDeathTracker();
  }

  spawnCell(x, y, genome, modeIdx = 0, angle = 0, energy = 1.35, gen = 1) {
    if (genome.name) this.genomeNames.set(genome.id, genome.name);
    this.writeGenomeToStaging(genome);
    return this.ex.spawnCellFromStaging(x, y, genome.id || 0, modeIdx, angle, energy, gen);
  }

  spawnFood(x, y, val = 0.55, force = false) {
    if (x === undefined) this.ex.spawnFoodRandom(val, force ? 1 : 0);
    else this.ex.spawnFoodAt(x, y, val, force ? 1 : 0);
  }

  spawnParticle(x, y, hexColor, count = 4) {
    const rgb = typeof hexColor === 'string' ? parseInt(hexColor.replace('#', ''), 16) : (hexColor >>> 0);
    this.ex.spawnParticle(x, y, rgb, count);
  }

  addRadZone(x, y, r = 65) {
    this.ex.addRadZone(x, y, r);
  }

  zapAt(x, y, r = 22) {
    return this.ex.zapAt(x, y, r);
  }

  spawnPrimordialSoup() {
    this.ex.spawnPrimordialSoup();
  }

  inspectAt(x, y) {
    const idx = this.ex.findCellAt(x, y);
    if (idx === 0xffffffff) return null;
    this.ex.syncRender();
    const gid = this.ex.loadCellGenomeToStaging(idx);
    const genome = this.readGenomeFromStaging(gid);
    const dv = this._dv();
    const base = this.ex.getRenderCellsPtr() + idx * RENDER_CELL_SIZE;
    return {
      id: dv.getUint32(base + 68, true),
      x: dv.getFloat32(base + 0, true),
      y: dv.getFloat32(base + 4, true),
      r: dv.getFloat32(base + 8, true),
      energy: dv.getFloat32(base + 20, true),
      signals: [
        dv.getFloat32(base + 52, true),
        dv.getFloat32(base + 56, true),
        dv.getFloat32(base + 60, true),
        dv.getFloat32(base + 64, true)
      ],
      age: dv.getUint32(base + 72, true),
      generation: dv.getUint32(base + 76, true),
      modeIdx: dv.getUint8(base + 85),
      links: { length: dv.getUint8(base + 89) },
      genome
    };
  }

  getCellStateById(cellId) {
    if (!cellId) return null;
    this.ex.syncRender();
    const dv = this._dv(), count = this.ex.getCellCount(), ptr = this.ex.getRenderCellsPtr();
    for (let i = 0; i < count; i++) {
      const b = ptr + i * RENDER_CELL_SIZE;
      if (dv.getUint32(b + 68, true) === cellId) {
        return {
          id: cellId,
          x: dv.getFloat32(b + 0, true), y: dv.getFloat32(b + 4, true), r: dv.getFloat32(b + 8, true),
          energy: dv.getFloat32(b + 20, true), armor: dv.getFloat32(b + 36, true),
          signals: [dv.getFloat32(b + 52, true), dv.getFloat32(b + 56, true), dv.getFloat32(b + 60, true), dv.getFloat32(b + 64, true)],
          age: dv.getUint32(b + 72, true), generation: dv.getUint32(b + 76, true),
          modeIdx: dv.getUint8(b + 85), dormant: dv.getUint8(b + 86) !== 0, linkCount: dv.getUint8(b + 89)
        };
      }
    }
    return null;
  }

  getCellCount() { return this.ex.getCellCount(); }
  getFoodCount() { return this.ex.getFoodCount(); }
  getMaxGeneration() { return this.ex.getMaxGeneration(); }
  setRadius(r) { this.radius = r; }
  getTicks() { return this.ex.getTicks(); }
  collectGenomeIds(targetSet) {
    const dv = this._dv(), count = this.ex.getCellCount(), ptr = this.ex.getRenderCellsPtr();
    for (let i = 0; i < count; i++) targetSet.add(dv.getUint32(ptr + i * RENDER_CELL_SIZE + 80, true));
  }
  getPlayerStats(excludeGenomeIds) {
    const dv = this._dv(), count = this.ex.getCellCount(), ptr = this.ex.getRenderCellsPtr(), byType = {};
    let cells = 0, maxGen = 0;
    for (let i = 0; i < count; i++) {
      const b = ptr + i * RENDER_CELL_SIZE;
      const gid = dv.getUint32(b + 80, true);
      if (gid >= 900000) continue;
      cells++;
      const gen = dv.getUint32(b + 76, true);
      if (gen > maxGen) maxGen = gen;
      const t = CELL_TYPE_LIST[dv.getUint8(b + 84)] || 'phagocyte';
      byType[t] = (byType[t] || 0) + 1;
    }
    return { cells, byType, maxGen };
  }
  getTypeCounts() {
    const dv = this._dv(), count = this.ex.getCellCount(), ptr = this.ex.getRenderCellsPtr(), byType = {};
    for (let i = 0; i < count; i++) {
      const t = CELL_TYPE_LIST[dv.getUint8(ptr + i * RENDER_CELL_SIZE + 84)] || 'phagocyte';
      byType[t] = (byType[t] || 0) + 1;
    }
    return byType;
  }
}

/** Пытается загрузить скомпилированный Zig WASM. При отсутствии файла возвращает null (fallback на JS). */
export async function tryLoadWasmEngine() {
  try {
    const url = `wasm/cell_lab.wasm?v=${Date.now()}`;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    return new WasmEngine(instance);
  } catch (err) {
    console.info('[Cell Lab EVO] Zig WASM не загружен, используется JS-движок:', err?.message || err);
    return null;
  }
}

/** Отрисовка мира напрямую из линейной памяти Zig WASM (zero-copy). */
export function renderWasmWorld(canvasEl, ctxEl, eng, camObj, cfg, opts = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = canvasEl.clientWidth, ch = canvasEl.clientHeight;
  if (!cw || !ch) return;
  if (canvasEl.width !== cw * dpr || canvasEl.height !== ch * dpr) {
    canvasEl.width = cw * dpr;
    canvasEl.height = ch * dpr;
  }
  ctxEl.setTransform(dpr, 0, 0, dpr, 0, 0);

  eng.ex.syncRender();
  const dv = eng._dv();
  const cellCount = eng.ex.getCellCount();
  const linkCount = eng.ex.getLinkCount();
  const foodCount = eng.ex.getFoodCount();
  const radCount = eng.ex.getRadCount();
  const chemCount = eng.ex.getChemCount();
  const partCount = eng.ex.getParticleCount();

  const light = getLight(cfg);
  const highDetail = camObj.zoom >= 0.22 && cellCount < 900;
  ctxEl.fillStyle = '#000000';
  ctxEl.fillRect(0, 0, cw, ch);

  ctxEl.save();
  ctxEl.translate(cw / 2, ch / 2);
  ctxEl.scale(camObj.zoom, camObj.zoom);
  ctxEl.translate(-camObj.x, -camObj.y);

  drawPetriDish(ctxEl, eng.radius, cfg, opts, false);

  // Зоны радиации
  const radPtr = eng.ex.getRadZonesPtr();
  for (let i = 0; i < radCount; i++) {
    const b = radPtr + i * RAD_SIZE;
    const rx = dv.getFloat32(b + 0, true), ry = dv.getFloat32(b + 4, true);
    const rr = dv.getFloat32(b + 8, true), rl = dv.getFloat32(b + 12, true);
    const rg = ctxEl.createRadialGradient(rx, ry, 4, rx, ry, rr);
    rg.addColorStop(0, `rgba(163, 230, 53, ${0.28 * rl})`);
    rg.addColorStop(1, 'rgba(163, 230, 53, 0)');
    ctxEl.fillStyle = rg;
    ctxEl.beginPath(); ctxEl.arc(rx, ry, rr, 0, Math.PI * 2); ctxEl.fill();
  }

  // Облака Секроцитов
  const chemPtr = eng.ex.getChemsPtr();
  for (let i = 0; i < chemCount; i++) {
    const b = chemPtr + i * CHEM_SIZE;
    const cx = dv.getFloat32(b + 0, true), cy = dv.getFloat32(b + 4, true);
    const cr = dv.getFloat32(b + 8, true), cl = dv.getFloat32(b + 12, true);
    const ctype = dv.getUint8(b + 20);
    const cg = ctxEl.createRadialGradient(cx, cy, 2, cx, cy, cr);
    if (ctype === 0) {
      cg.addColorStop(0, `rgba(244, 63, 94, ${0.26 * cl})`);
      cg.addColorStop(1, 'rgba(244, 63, 94, 0)');
    } else {
      cg.addColorStop(0, `rgba(56, 189, 248, ${0.22 * cl})`);
      cg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    }
    ctxEl.fillStyle = cg;
    ctxEl.beginPath(); ctxEl.arc(cx, cy, cr, 0, Math.PI * 2); ctxEl.fill();
  }

  const curTicks = eng.ex.getTicks();
  if (eng._deathTracker.lastTick < 0 || curTicks < eng._deathTracker.lastTick) {
    eng._deathTracker.prev.clear();
    eng._deathTracker.anims.length = 0;
  }
  const tickMoved = curTicks !== eng._deathTracker.lastTick;
  if (tickMoved) {
    const pScan = eng.ex.getRenderCellsPtr(), curMap = new Map(), splitSpots = [];
    for (let i = 0; i < cellCount; i++) {
      const b = pScan + i * RENDER_CELL_SIZE;
      const cid = dv.getUint32(b + 68, true), cx = dv.getFloat32(b + 0, true), cy = dv.getFloat32(b + 4, true);
      const cr = dv.getFloat32(b + 8, true), cang = dv.getFloat32(b + 12, true), chue = dv.getFloat32(b + 16, true);
      curMap.set(cid, { x: cx, y: cy, r: cr, hue: chue, angle: cang });
      if (dv.getFloat32(b + 44, true) > 0.35) splitSpots.push({ x: cx, y: cy });
    }
    updateDeathTrackerFromList(eng._deathTracker, curMap, splitSpots);
    eng._deathTracker.lastTick = curTicks;
  }
  stepAndRenderDeaths(ctxEl, eng._deathTracker, tickMoved);
  // Еда
  const foodPtr = eng.ex.getFoodsPtr();
  ctxEl.fillStyle = '#38761d';
  for (let i = 0; i < foodCount; i++) {
    const b = foodPtr + i * FOOD_SIZE;
    const fx = dv.getFloat32(b + 0, true), fy = dv.getFloat32(b + 4, true);
    const fr = dv.getFloat32(b + 20, true) || 3.4;
    ctxEl.beginPath(); ctxEl.arc(fx, fy, fr, 0, Math.PI * 2); ctxEl.fill();
  }

  // Клетки (переиспользуем 1 временный объект-прокси без аллокаций в GC!)
  const cellPtr = eng.ex.getRenderCellsPtr();
  const proxySignals = [0, 0, 0, 0];
  const proxyMode = { type: 'phagocyte', hue: 155, secType: 'toxin', sigOut: 0, splitAngle: 0 };
  const proxyCell = {
    x: 0, y: 0, r: 8, angle: 0, energy: 1, tailPhase: 0, age: 0,
    _stretch: 0, _grip: 0, _armor: 1, _mitosisPrep: 0, _splitAnim: 0, _splitAxis: 0, _dormant: false,
    signals: proxySignals, modeIdx: 0, genome: { modes: [proxyMode] }
  };
  const dummyWorld = { cells: [] };
  const selId = opts.selectedCellId || 0;

  for (let i = 0; i < cellCount; i++) {
    const b = cellPtr + i * RENDER_CELL_SIZE;
    const cx = dv.getFloat32(b + 0, true);
    const cy = dv.getFloat32(b + 4, true);
    const cr = dv.getFloat32(b + 8, true);
    const cang = dv.getFloat32(b + 12, true);
    const chue = dv.getFloat32(b + 16, true);
    const ctype = CELL_TYPE_LIST[dv.getUint8(b + 84)] || 'phagocyte';
    const cid = dv.getUint32(b + 68, true);

    proxyCell.id = cid;
    proxyCell.x = cx;
    proxyCell.y = cy;
    proxyCell.r = cr;
    proxyCell.angle = cang;
    proxyCell.energy = dv.getFloat32(b + 20, true);
    proxyCell.tailPhase = dv.getFloat32(b + 24, true);
    proxyCell._stretch = dv.getFloat32(b + 28, true);
    proxyCell._grip = dv.getFloat32(b + 32, true);
    proxyCell._armor = dv.getFloat32(b + 36, true);
    proxyCell._mitosisPrep = dv.getFloat32(b + 40, true);
    proxyCell._splitAnim = dv.getFloat32(b + 44, true);
    proxyCell._splitAxis = dv.getFloat32(b + 48, true);
    proxySignals[0] = dv.getFloat32(b + 52, true);
    proxySignals[1] = dv.getFloat32(b + 56, true);
    proxySignals[2] = dv.getFloat32(b + 60, true);
    proxySignals[3] = dv.getFloat32(b + 64, true);
    proxyCell.age = dv.getUint32(b + 72, true);
    proxyCell._dormant = dv.getUint8(b + 86) !== 0;

    proxyMode.type = ctype;
    proxyMode.hue = chue;
    proxyMode.secType = dv.getUint8(b + 87) === 0 ? 'toxin' : 'smell';
    proxyMode.sigOut = dv.getUint8(b + 88);

    ctxEl.save();
    ctxEl.translate(cx, cy);
    ctxEl.rotate(cang);
    if (ctype === 'myocyte' && proxyCell._stretch) {
      ctxEl.scale(1 + proxyCell._stretch * 0.58, 1 - proxyCell._stretch * 0.36);
    }
    drawCellAnatomy(ctxEl, proxyCell, proxyMode, light, highDetail, dummyWorld);
    ctxEl.restore();

    if (selId && cid === selId) {
      ctxEl.beginPath();
      ctxEl.arc(cx, cy, cr + 2.2, 0, Math.PI * 2);
      ctxEl.lineWidth = 2;
      ctxEl.strokeStyle = '#ffffff';
      ctxEl.stroke();
    }
  }

  // Связи Adhesin
  if (linkCount > 0) {
    const linkPtr = eng.ex.getRenderLinksPtr();
    ctxEl.lineCap = 'round';
    for (let i = 0; i < linkCount; i++) {
      const b = linkPtr + i * RENDER_LINK_SIZE;
      const ax = dv.getFloat32(b + 0, true), ay = dv.getFloat32(b + 4, true), ar = dv.getFloat32(b + 8, true);
      const bx = dv.getFloat32(b + 12, true), by = dv.getFloat32(b + 16, true), br = dv.getFloat32(b + 20, true);
      const best = dv.getFloat32(b + 24, true);

      const dx = bx - ax, dy = by - ay;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      const tx = -ny, ty = nx;
      const pAx = ax + nx * (ar * 0.58), pAy = ay + ny * (ar * 0.58);
      const pBx = bx - nx * (br * 0.58), pBy = by - ny * (br * 0.58);

      if (highDetail) {
        const mx = (pAx + pBx) * 0.5, my = (pAy + pBy) * 0.5;
        const mag = Math.abs(best);
        const span = Math.min(ar, br) * 0.42;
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

  // Частицы
  const partPtr = eng.ex.getParticlesPtr();
  for (let i = 0; i < partCount; i++) {
    const b = partPtr + i * PARTICLE_SIZE;
    const px = dv.getFloat32(b + 0, true), py = dv.getFloat32(b + 4, true);
    const pl = dv.getFloat32(b + 16, true);
    const rgb = dv.getUint32(b + 20, true);
    ctxEl.globalAlpha = Math.max(0, pl);
    ctxEl.fillStyle = '#' + rgb.toString(16).padStart(6, '0');
    ctxEl.beginPath(); ctxEl.arc(px, py, 2.1, 0, Math.PI * 2); ctxEl.fill();
  }
  ctxEl.globalAlpha = 1;
  ctxEl.restore();
}
