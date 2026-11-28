export const DEG = Math.PI / 180;
export const MODE_COUNT = 12;
export const GRID_SIZE = 44;
export const SIGNAL_NAMES = ['S1', 'S2', 'S3', 'S4'];

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function getLight(cfg) {
  return cfg.dayNight
    ? Math.max(0.08, cfg.lightBase * (0.55 + 0.45 * Math.sin(cfg.time)))
    : cfg.lightBase;
}

export function getLightAngle(cfg) {
  const baseAng = (cfg.lightAngle ?? -90) * DEG;
  return cfg.lightRotate ? baseAng + (cfg.time || 0) * (cfg.lightRotSpeed ?? 0.35) : baseAng;
}

export function getLightAt(cfg, x, y, radius = 540) {
  const base = getLight(cfg);
  const style = cfg.lightStyle || 'rim';
  if (style === 'uniform' || !radius) return base;
  const ang = getLightAngle(cfg);
  const proj = (x * Math.cos(ang) + y * Math.sin(ang)) / radius;
  const rng = cfg.lightRange ?? 0.85;
  if (style === 'rim') {
    const distFromEdge = Math.max(0, 1 - proj);
    const att = Math.max(0.06, 1 - distFromEdge / (rng * 1.45));
    return base * (att * att * 0.7 + att * 0.3);
  }
  return base * Math.max(0.05, Math.min(1.0, (proj + 1) * 0.5 / Math.max(0.25, rng)));
}

export const CELL_TYPES = {
  phagocyte:    { name: 'Фагоцит (ест еду)',            short: 'Фаг',   hue: 155 },
  photocyte:    { name: 'Фотоцит (свет)',               short: 'Фото',  hue: 95  },
  flagellocyte: { name: 'Жгутоцит (плывёт)',            short: 'Жгут',  hue: 195 },
  devorocyte:   { name: 'Девороцит (хищник)',           short: 'Девор', hue: 350 },
  lipocyte:     { name: 'Липоцит (запас энергии)',      short: 'Липо',  hue: 45  },
  keratinocyte: { name: 'Кератиноцит (броня)',          short: 'Кер',   hue: 30  },
  stereocyte:   { name: 'Стереоцит (нюх Л/П → S)',      short: 'Стер',  hue: 285 },
  senseocyte:   { name: 'Сенсоцит (датчик → S)',        short: 'Сенс',  hue: 260 },
  myocyte:      { name: 'Миоцит (мышца от S)',          short: 'Мио',   hue: 10  },
  neurocyte:    { name: 'Нейроцит (осциллятор → S)',    short: 'Нейр',  hue: 225 },
  secrocyte:    { name: 'Секроцит (яд / феромон)',      short: 'Секр',  hue: 120 },
  virocyte:     { name: 'Вироцит (вирус → Д1)',         short: 'Вир',   hue: 315 },
  glueocyte:    { name: 'Глюоцит (прилипает)',          short: 'Глю',   hue: 65  },
  buoyocyte:    { name: 'Буйоцит (плавучесть)',         short: 'Буй',   hue: 175 },
  stemocyte:    { name: 'Стемоцит (мутация от S → Д1)', short: 'Стем',  hue: 205 },
  nitrocyte: { name: 'Нитроцит (азот в темноте)', short: 'Нитро', hue: 168 },
  gametocyte: { name: 'Гаметоцит (слияние + гены)', short: 'Гамет', hue: 330 },
  ciliocyte: { name: 'Цилиоцит (насос еды от S)', short: 'Цил', hue: 185 },
  spinocyte: { name: 'Спиноцит (шипы / контратака)', short: 'Спин', hue: 358 },
  sporocyte: { name: 'Спороцит (спячка в голод)', short: 'Спор', hue: 42 },
  vasculocyte: { name: 'Васкулоцит (сосуд / транспорт)', short: 'Васк', hue: 5 },
  osteocyte: { name: 'Остеоцит (скелет / жёсткость)', short: 'Остео', hue: 40 },
  macrophage: { name: 'Макрофаг (иммунитет / антивирус)', short: 'Макр', hue: 200 },
  hemostocyte: { name: 'Гемостоцит (заживление / ремонт)', short: 'Гем', hue: 340 },
  electrocyte: { name: 'Электроцит (разряд от S)', short: 'Элек', hue: 54 },
  barocyte: { name: 'Бароцит (датчик касания → S)', short: 'Баро', hue: 245 }
};

export const env = {
  foodRate: 0.48,
  foodNutrition: 1.0,
  viscosity: 0.94,
  lightBase: 1.0,
  dayNight: false,
  lightStyle: 'rim',
  lightRotate: false,
  lightRotSpeed: 0.35,
  lightAngle: -90,
  lightRange: 0.85,
  mutationRate: 0.16,
  mutationMode: 'smart', // 'smart' | 'random' | 'off'
  gravity: 0.0,
  dishRadius: 540,
  maxCells: 420,
  time: 0
};

let _genomeId = 1;
export function genGenomeId() { return _genomeId++; }

export function makeMode(type, hue, splitMass, splitAngle, c1, c2, adhesin, extra = {}) {
  return {
    type,
    hue: hue ?? CELL_TYPES[type].hue,
    splitMass,
    splitAngle,
    child1: c1,
    child2: c2,
    adhesin,
    c1Angle: 0,
    c2Angle: 0,
    keepAdhesin1: true,
    keepAdhesin2: true,
    maxConnections: 4,
    neverSplit: false,
    nutrientPriority: 1.0,
    swimForce: 0.30,
    sigIn: 0,         // 0..3 -> S1..S4
    sigOut: 0,        // 0..3 -> S1..S4
    sigMult: 0.0,     // -2..+2 реакция на сигнал
    senseTarget: 'food', // 'food' | 'cell' | 'light'
    secType: 'toxin',    // 'toxin' | 'smell'
    buoyancy: 0.8,       // -1..+1
    oscFreq: 1.0,        // частота Нейроцита
    neuroMode: 'osc',    // 'osc' | 'amp' | 'thresh' | 'memory'
    sigBias: 0.0,        // смещение / порог b
    myoContract: 0.0,    // -2..+2 сжатие/вытягивание мышцы
    myoLift: 0.0,        // -2..+2 прилипание к дну (якорь)
    myoTurn: 0.0,        // -2..+2 поворот (руль) мышцы
    sigInContract: null, // канал для сжатия/вытягивания (null = sigIn)
    sigInLift: null,     // канал для прилипания (null = sigIn)
    sigInTurn: null,     // канал для поворота (null = sigIn)
    sigIn2: null,        // второй входной канал для доп. функций
    sigMult2: 0.0,       // реакция на второй канал
    sigInFreq: null,     // канал модуляции частоты нейроцита
    freqMult: 0.0,       // влияние на частоту нейроцита
    ...extra
  };
}

export function padModes(modes) {
  const out = modes.map(m => makeMode(m.type || 'phagocyte', m.hue, m.splitMass ?? 2.0, m.splitAngle ?? 0, m.child1 ?? 0, m.child2 ?? 0, !!m.adhesin, m));
  while (out.length < MODE_COUNT) {
    out.push(makeMode('phagocyte', 155, 2.0, 0, 0, 0, false));
  }
  return out;
}

export function cloneGenome(g, newId = false) {
  return {
    id: newId ? genGenomeId() : g.id,
    name: g.name,
    modes: padModes(g.modes)
  };
}

export const PRESETS = [
  {
    name: 'Классический пловец',
    desc: 'Фагоцит (приор. 1.8) кормит Жгутоцит (приор. 0.5) и отпочковывает новых пловцов вперёд.',
    genome: {
      id: genGenomeId(), name: 'Пловец',
      modes: padModes([
        makeMode('phagocyte', 155, 1.75, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.5 }),
        makeMode('phagocyte', 145, 2.05, 0, 0, 1, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.8 }),
        makeMode('flagellocyte', 195, 2.8, 0, 2, 2, false, { neverSplit: true, swimForce: 0.34, nutrientPriority: 0.5 })
      ])
    }
  },
  {
    name: 'Умный пловец (Стереоцит + 2 жгутика)',
    desc: 'M2 (голова) + M6 (стереоцит-мозг) + M4/M5 (левый и правый жгутики). Быстро раскрывается и рулит на еду.',
    genome: {
      id: genGenomeId(), name: 'Умный пловец',
      modes: padModes([
        makeMode('phagocyte', 155, 1.45, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.5 }),
        makeMode('phagocyte', 145, 2.25, 0, 0, 1, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.3 }),
        makeMode('stereocyte', 285, 1.05, 60, 5, 3, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, c1Angle: -60, c2Angle: -60, sigOut: 0, senseTarget: 'food', nutrientPriority: 2.8 }),
        makeMode('flagellocyte', 195, 2.8, 0, 3, 3, false, { neverSplit: true, swimForce: 0.24, sigIn: 0, sigMult: 1.5, nutrientPriority: 0.4 }),
        makeMode('flagellocyte', 210, 2.8, 0, 4, 4, false, { neverSplit: true, swimForce: 0.24, sigIn: 0, sigMult: -1.5, nutrientPriority: 0.4 }),
        makeMode('stereocyte', 295, 1.10, -60, 5, 4, true, { maxConnections: 2, keepAdhesin1: true, keepAdhesin2: false, c1Angle: 60, c2Angle: 60, sigOut: 0, senseTarget: 'food', nutrientPriority: 2.4 })
      ])
    }
  },
  {
    name: 'Бронированный хищник',
    desc: 'Девороцит + Кератиноцит (броня) + Жгутоцит. Вылупляется сразу со жгутиком и держит его в строю.',
    genome: {
      id: genGenomeId(), name: 'Бронехищник',
      modes: padModes([
        makeMode('devorocyte', 350, 1.15, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.5 }),
        makeMode('devorocyte', 355, 2.30, 0, 0, 1, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.4 }),
        makeMode('keratinocyte', 30, 0.80, 0, 4, 3, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 4.5 }),
        makeMode('flagellocyte', 15, 2.8, 0, 3, 3, false, { neverSplit: true, swimForce: 0.38, nutrientPriority: 0.65 }),
        makeMode('keratinocyte', 35, 2.8, 0, 4, 4, false, { neverSplit: true, nutrientPriority: 0.70 })
      ])
    }
  },
  {
    name: 'Вирусная торпеда (Вироцит)',
    desc: 'Заражает чужие клетки своим геномом при касании, превращая их в инкубатор новых вирусов.',
    genome: {
      id: genGenomeId(), name: 'Вирус',
      modes: padModes([
        makeMode('phagocyte', 300, 1.65, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false }),
        makeMode('virocyte', 320, 2.5, 0, 0, 1, false, { neverSplit: true, nutrientPriority: 0.6 }),
        makeMode('flagellocyte', 280, 2.8, 0, 2, 2, false, { neverSplit: true, swimForce: 0.40, nutrientPriority: 0.45 })
      ])
    }
  },
  {
    name: 'Червь-миоцит (Нейроцит + Миоцит)',
    desc: 'Фагоцит-рот + 2 Миоцита (сжатие/вытягивание + якорь) + Нейроцит. Сам вырастает до полного тела и ползёт вперёд!',
    genome: {
      id: genGenomeId(), name: 'Червь',
      modes: padModes([
        makeMode('phagocyte', 150, 1.45, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.5 }),
        makeMode('phagocyte', 140, 2.25, 0, 0, 1, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.0 }),
        makeMode('myocyte', 12, 0.95, 0, 2, 3, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, sigIn: 0, sigMult: 0.0, myoContract: 1.8, myoLift: -1.8, nutrientPriority: 1.8 }),
        makeMode('neurocyte', 225, 0.92, 0, 3, 4, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, sigOut: 0, oscFreq: 1.8, nutrientPriority: 3.2 }),
        makeMode('myocyte', 22, 2.8, 0, 4, 4, false, { neverSplit: true, sigIn: 0, sigMult: 0.0, myoContract: 1.8, myoLift: 1.8, nutrientPriority: 0.65 })
      ])
    }
  },
  {
    name: 'Рефлекторный защитник (Мозг S1→S2)',
    desc: 'Сенсоцит (S1) → Нейроцит-рефлекс (S2) → Секроцит (яд) + Жгутик (турбо). Хвост растёт до деления головы.',
    genome: {
      id: genGenomeId(), name: 'Рефлекс',
      modes: padModes([
        makeMode('phagocyte', 155, 1.25, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.5 }),
        makeMode('phagocyte', 145, 2.35, 0, 0, 1, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.4 }),
        makeMode('senseocyte', 260, 0.85, 0, 2, 3, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, sigOut: 0, senseTarget: 'cell', nutrientPriority: 2.0 }),
        makeMode('neurocyte', 220, 0.85, 0, 3, 4, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, neuroMode: 'thresh', sigIn: 0, sigOut: 1, sigMult: 2.0, sigBias: -0.1, nutrientPriority: 2.4 }),
        makeMode('secrocyte', 125, 0.85, 0, 4, 5, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, secType: 'toxin', sigIn: 1, sigMult: 1.0, nutrientPriority: 3.2 }),
        makeMode('flagellocyte', 195, 2.8, 0, 5, 5, false, { neverSplit: true, swimForce: 0.24, sigIn: 1, sigMult: 1.4, nutrientPriority: 0.65 })
      ])
    }
  },
  {
    name: 'Левиафан (Умный всеядный червь)',
    desc: '11 клеток: Фагоцит + Стереоцит-руль (S1) + Девороцит + Броня + Фотоцит + Липоцит + Нейро-волна (S2) + Жгутик.',
    genome: {
      id: genGenomeId(), name: 'Левиафан',
      modes: padModes([
        makeMode('phagocyte', 155, 1.30, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.5 }),
        makeMode('phagocyte', 145, 2.85, 0, 0, 1, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.5 }),
        makeMode('stereocyte', 285, 0.95, 0, 2, 3, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, sigOut: 0, senseTarget: 'food', nutrientPriority: 1.7 }),
        makeMode('myocyte', 15, 0.95, 0, 3, 4, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, sigIn: 0, sigMult: 1.4, nutrientPriority: 1.8 }),
        makeMode('devorocyte', 350, 0.95, 0, 4, 5, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 1.9 }),
        makeMode('keratinocyte', 32, 0.95, 0, 5, 6, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 2.0 }),
        makeMode('photocyte', 95, 0.95, 0, 6, 7, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 2.1 }),
        makeMode('lipocyte', 48, 0.95, 0, 7, 8, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 2.2 }),
        makeMode('neurocyte', 225, 0.95, 0, 8, 9, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, neuroMode: 'osc', sigOut: 1, oscFreq: 1.5, nutrientPriority: 2.3 }),
        makeMode('myocyte', 8, 0.95, 0, 9, 10, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, sigIn: 1, sigMult: 1.5, nutrientPriority: 2.4 }),
        makeMode('myocyte', 22, 0.95, 0, 10, 11, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, sigIn: 1, sigMult: -1.5, nutrientPriority: 2.6 }),
        makeMode('flagellocyte', 195, 2.8, 0, 11, 11, false, { neverSplit: true, swimForce: 0.24, sigIn: 0, sigMult: 0.4, nutrientPriority: 0.70 })
      ])
    }
  },
  {
    name: 'Первичный бульон (Эволюция)',
    desc: '18 случайных мутантов всех типов. Смотри, кто захватит чашку!',
    isSoup: true
  }
];
