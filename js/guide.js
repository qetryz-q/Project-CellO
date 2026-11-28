import { ico } from './icons.js';
import { CELL_TYPES, makeMode, padModes, genGenomeId } from './config.js?v=1795814353';
import { spawnCell, linkCells } from './genetics.js?v=1795814353';
import { stepWorld } from './physics.js?v=1795814353';
import { renderWorld } from './render.js?v=1795814353';

const CELL_DOCS = [
  {
    type: 'phagocyte', tag: 'Питание', mode: 'Соло / Многокл.',
    desc: 'Базовая клетка-рот. Поглощает зелёные гранулы еды при контакте, растёт и делится энергией с приклеенными соседями.',
    org: 'В многоклеточных ставится спереди как рот и источник питания для хвоста, мозга и мышц.'
  },
  {
    type: 'photocyte', tag: 'Энергия', mode: 'Соло / Многокл.',
    desc: 'Фотосинтезирует энергию из света без еды. В плотной толпе клетки затеняют друг друга — выгоднее расти ветками.',
    org: 'Основа растений и солнечных пловцов. В паре с Липоцитом или Нитроцитом переживает ночь.'
  },
  {
    type: 'flagellocyte', tag: 'Движение', mode: 'Многокл.',
    desc: 'Толкает организм вперёд волнообразным жгутиком. Тягой и поворотом можно управлять раздельными сигналами S1–S4.',
    org: 'Сам еду не ест — обязательно крепится к Фагоциту, Фотоциту или Нитроциту.'
  },
  {
    type: 'devorocyte', tag: 'Хищник', mode: 'Многокл.',
    desc: 'Охотится на чужие клетки, высасывая из них энергию челюстями при столкновении. Свой вид не ест.',
    org: 'Ставится на носу хищников. Хорошо сочетается со Стереоцитом (наведение) и Кератиноцитом.'
  },
  {
    type: 'lipocyte', tag: 'Запас', mode: 'Многокл.',
    desc: 'Жировая батарейка с огромной ёмкостью энергии. Отдаёт накопленный запас голодающим соседям по связям.',
    org: 'Позволяет организму плыть и даже делиться без еды. Ставь низкий приоритет, чтобы не объедал рост.'
  },
  {
    type: 'keratinocyte', tag: 'Защита', mode: 'Многокл.',
    desc: 'Восьмиугольный панцирь. Гасит до 88% урона по себе и прикрывает соседей, но стачивается под атакой и чинится за энергию.',
    org: 'Прикрывает уязвимые части тела. Слабое место — шипы Спиноцита и яд Секроцита.'
  },
  {
    type: 'stereocyte', tag: 'Сенсор Л/П', mode: 'Многокл.',
    desc: 'Определяет, слева или справа находится еда, чужая клетка или свет, и выдаёт сигнал S (−1..+1).',
    org: 'Мозг-рулевой: подключи его выход к каналу поворота Жгутоцита или Миоцита — организм сам повернёт к цели.'
  },
  {
    type: 'senseocyte', tag: 'Датчик', mode: 'Многокл.',
    desc: 'Замечает еду, врага или свет в радиусе вокруг себя и выдаёт положительный сигнал S (0..+1).',
    org: 'Включает Секроцит (выброс яда при приближении врага), Спороцит или Стемоцит только по событию.'
  },
  {
    type: 'myocyte', tag: 'Мышца', mode: 'Многокл.',
    desc: 'Изгибает стык, сжимается/вытягивается, поворачивает и прилипает к дну (якорь) — на каждую функцию можно задать свой канал S.',
    org: 'В паре с Нейроцитом даёт ползание червя (перистальтику), захват или руление.'
  },
  {
    type: 'neurocyte', tag: 'Мозг / Сигнал', mode: 'Многокл.',
    desc: 'Генерирует ритмичные волны (осциллятор) или преобразует сигналы (усилитель, рефлекс, память) в каналы S1–S4.',
    org: 'Задаёт ритм Миоцитам и связывает датчики с исполнительными клетками.'
  },
  {
    type: 'secrocyte', tag: 'Химия', mode: 'Многокл.',
    desc: 'Выделяет облако токсина (травит чужаков и разъедает броню) или феромона. Два независимых канала запуска.',
    org: 'Полезен для защиты колоний или охоты в связке с Сенсоцитом.'
  },
  {
    type: 'virocyte', tag: 'Паразит', mode: 'Соло / Многокл.',
    desc: 'При контакте с чужой незащищённой клеткой заражает её и перезаписывает её геном на свой режим Д1.',
    org: 'Может летать сам как вирус или быть «жалом» на теле организма-паразита.'
  },
  {
    type: 'glueocyte', tag: 'Клей', mode: 'Многокл.',
    desc: 'При столкновении с другой клеткой мгновенно создаёт живую сцепку Adhesin, приклеивая её к себе.',
    org: 'Позволяет ловить добычу, цепляться к чужим пловцам или собирать колонии.'
  },
  {
    type: 'buoyocyte', tag: 'Плавучесть', mode: 'Многокл.',
    desc: 'Всплывает вверх или тонет вниз при включённой гравитации; плавучестью можно управлять сигналом S.',
    org: 'Удерживает растения ближе к свету наверху или опускает донных червей ко дну.'
  },
  {
    type: 'stemocyte', tag: 'Стволовая', mode: 'Многокл.',
    desc: 'Превращается в режим Д1 по первому каналу S или в режим Д2 по второму каналу S (метаморфоз).',
    org: 'Позволяет клетке перестроиться в новый орган прямо по ходу жизни.'
  },
  {
    type: 'nitrocyte', tag: 'Азот (ночь)', mode: 'Соло / Многокл.',
    desc: 'Фиксирует азот прямо из среды и вырабатывает стабильную энергию даже в полной темноте без еды.',
    org: 'Питает соседей по связям ночью и в пустых зонах чашки.'
  },
  {
    type: 'gametocyte', tag: 'Половое размн.', mode: 'Многокл.',
    desc: 'В одиночку не делится. При встрече двух Гаметоцитов они сливаются в зиготу Д1, смешивая гены родителей.',
    org: 'Запускает настоящую половую эволюцию (кроссинговер) между разными видами.'
  },
  {
    type: 'ciliocyte', tag: 'Насос еды', mode: 'Многокл.',
    desc: 'Колеблет ресничками и затягивает еду к себе (1-й канал — тяга/реверс, 2-й — вихрь).',
    org: 'В паре с Фагоцитом создаёт «пылесосы» и сидячие кораллы, собирающие еду с дистанции.'
  },
  {
    type: 'spinocyte', tag: 'Шипы', mode: 'Многокл.',
    desc: 'Шипастая контратака: при контакте ранит чужака, отбрасывает его и в 2.4 раза быстрее пробивает броню.',
    org: 'Лучшая активная защита против бронированных Девороцитов.'
  },
  {
    type: 'sporocyte', tag: 'Спячка', mode: 'Соло / Многокл.',
    desc: 'При падении энергии или по сигналу S закрывается в толстую капсулу (расход энергии в 12 раз ниже) и просыпается при норме.',
    org: 'Помогает пережить голод, ночь или атаку, а затем снова включиться в работу.'
  },
  { type: 'vasculocyte', tag: 'Сосуд', mode: 'Многокл.', desc: 'Перекачивает энергию в 4× быстрее обычных клеток (0.24/тик) и передаёт сигналы S1–S4 почти без затухания.', org: 'Кровеносная магистраль для крупных организмов.' },
  { type: 'osteocyte', tag: 'Скелет', mode: 'Многокл.', desc: 'Минерализованная костная клетка: удваивает жёсткость и прочность на разрыв всех подключённых связей Adhesin.', org: 'Держит жёсткий каркас больших тел при плавании и ударах.' },
  { type: 'macrophage', tag: 'Иммунитет', mode: 'Многокл.', desc: 'Нейтрализует вражеские облака токсинов в радиусе 95px, уничтожает Вироциты и блокирует заражение соседей.', org: 'Живая иммунная система колонии против вирусов и яда.' },
  { type: 'hemostocyte', tag: 'Ремонт', mode: 'Многокл.', desc: 'Ускоряет восстановление брони соседних Кератиноцитов в 3× и экстренно подкармливает голодающих соседей.', org: 'В паре с Кератиноцитом делает броню почти неразрушимой.' },
  { type: 'electrocyte', tag: 'Разряд S', mode: 'Многокл.', desc: 'По сигналу S бьёт током по врагам в радиусе 68px: оглушает (гасит скорость и сигналы) и наносит урон.', org: 'Эффективен в связке с Бароцитом или Сенсоцитом.' },
  { type: 'barocyte', tag: 'Касание → S', mode: 'Многокл.', desc: 'Механорецептор: мгновенно выдаёт импульс в канал S при касании чужой клетки или стенки чашки.', org: 'Запускает мгновенные рефлексы при столкновении.' }
];

const CELL_LOOKS = {
  phagocyte: 'Гладкая круглая мембрана без наростов — максимум площади для обтекания и поглощения гранул еды.',
  photocyte: 'Пятна-хлоропласты вдоль края мембраны улавливают свет и дрейфуют по цитоплазме (циклоз).',
  flagellocyte: 'Плавный сужающийся жгутик позади тела создаёт волновую тягу в вязкой жидкости.',
  devorocyte: '19 коротких острых шипов по периметру (как булава) пробивают чужую мембрану при касании.',
  lipocyte: 'Огромная внутренняя липидная капля со светлой каймой занимает почти весь объём для запаса энергии.',
  keratinocyte: 'Двойная концентрическая стенка («клетка в клетке») гасит удары, укусы и вирусы.',
  stereocyte: '6 внутренних линз-рецепторов и 2 веерных пучка волосков сравнивают концентрацию цели слева и справа.',
  senseocyte: '6 радиальных рецепторных долей и короткие волоски по кругу улавливают близость цели со всех сторон.',
  myocyte: 'Продольные дуги актин-миозиновых волокон от полюса к полюсу сжимают и изгибают клетку.',
  neurocyte: '6 синаптических камер вокруг ядра обрабатывают и излучают сигнальные импульсы S1–S4.',
  secrocyte: 'Мелкие везикулы непрерывно движутся от ядра к мембране, выбрасывая яд или феромон наружу.',
  virocyte: '20 радиальных T-образных белковых шипов (как у вирусов) цепляются за чужую мембрану для инъекции генома.',
  glueocyte: '32 частых тонких клейких волоска по кругу действуют как репейник, сцепляясь при касании.',
  buoyocyte: 'Крупная светлая газовая вакуоль с пузырьками регулирует плотность и оттесняет ядро к краю.',
  stemocyte: 'Два цветных сектора в полупрозрачной цитоплазме отражают готовность переключиться в Д1 или Д2.',
  nitrocyte: '10 ветвистых пучков по краю увеличивают площадь поглощения азота из среды для синтеза нитратов.',
  gametocyte: 'Полулунное гаплоидное ядро (половина набора хромосом) ждёт вторую гамету для слияния в полное ядро.',
  ciliocyte: 'Ряды коротких бугорков-ресничек по мембране бегут волной, создавая микропоток жидкости.',
  spinocyte: '12 тонких кремниевых спикул (как у радиолярий) выдвигаются из мембраны для пробития вражеской брони.',
  sporocyte: 'Толстая многослойная капсула эндоспоры сжимает ядро в спячке, снижая расход энергии в 12 раз.',
  vasculocyte: 'Продольный сосудистый просвет с плывущими каплями плазмы и прижатым к стенке ядром ускоряет транспорт в 4×.',
  osteocyte: 'Минерализованная костная лакуна с 8 лучистыми каналикулами армирует мембрану и связи Adhesin.',
  macrophage: 'Круглая клетка с почковидным ядром периодически выпускает наружу полупрозрачные псевдоподии для захвата токсинов.',
  hemostocyte: 'Фибриновые микронити внутри и вытягивающиеся короткие филоподии (как у тромбоцитов) латают соседнюю броню.',
  electrocyte: 'Стопка параллельных мембранных электропластин (как у электрического угря) накапливает и сбрасывает разряд.',
  barocyte: 'Концентрические слои-ламеллы тельца Пачини и 4 тактильных волоска сжимаются при контакте, запуская сигнал S.'
};

const CYCLE_TICKS = 300;

function makeGenome(name, modes) {
  return { id: genGenomeId(), name, modes: padModes(modes) };
}

function makeBaseEnv(overrides = {}) {
  return {
    lightBase: 0.9,
    dayNight: false,
    time: 0,
    foodRate: 0,
    foodNutrition: 1.8,
    viscosity: 0.94,
    gravity: 0,
    mutationMode: 'off',
    mutationRate: 0,
    ...overrides
  };
}

function updateDemoCamera(cam, w, canvas, type, instant = false) {
  if (!w.cells || w.cells.length === 0) return;
  const anchor = w.cells[0];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const maxTrack = type === 'senseocyte' ? 115 : 140;

  for (let i = 0; i < w.cells.length; i++) {
    const c = w.cells[i];
    if (i > 0 && Math.hypot(c.x - anchor.x, c.y - anchor.y) > maxTrack) continue;
    const pad = (c.r || 11) + 14;
    if (c.x - pad < minX) minX = c.x - pad;
    if (c.x + pad > maxX) maxX = c.x + pad;
    if (c.y - pad < minY) minY = c.y - pad;
    if (c.y + pad > maxY) maxY = c.y + pad;
  }

  if (w.foods && (type === 'phagocyte' || type === 'ciliocyte' || type === 'stereocyte' || type === 'flagellocyte' || type === 'myocyte')) {
    for (let i = 0; i < w.foods.length; i++) {
      const f = w.foods[i];
      if (Math.hypot(f.x - anchor.x, f.y - anchor.y) > 85) continue;
      const pad = 8;
      if (f.x - pad < minX) minX = f.x - pad;
      if (f.x + pad > maxX) maxX = f.x + pad;
      if (f.y - pad < minY) minY = f.y - pad;
      if (f.y + pad > maxY) maxY = f.y + pad;
    }
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const spanW = Math.max(76, maxX - minX);
  const spanH = Math.max(46, maxY - minY);
  // Важно: используем CSS-размеры (clientWidth/clientHeight), а не физические пиксели DPR!
  const cw = canvas.clientWidth || 148;
  const ch = canvas.clientHeight || 74;
  const fitZoom = Math.min((cw * 0.88) / spanW, (ch * 0.86) / spanH);
  const targetZoom = Math.max(0.54, Math.min(1.08, fitZoom));

  if (instant) {
    cam.x = cx; cam.y = cy; cam.zoom = targetZoom;
  } else {
    cam.x += (cx - cam.x) * 0.16;
    cam.y += (cy - cam.y) * 0.16;
    cam.zoom += (targetZoom - cam.zoom) * 0.14;
  }
}

function createDemoWorld(type) {
  const w = {
    radius: type === 'senseocyte' ? 210 : (type === 'flagellocyte' || type === 'stereocyte' ? 165 : 130),
    maxCells: 12,
    maxFood: 40,
    isPreview: true,
    cells: [],
    links: [],
    foods: [],
    mutagens: [],
    particles: [],
    radZones: [],
    chems: [],
    nextCellId: 1,
    ticks: 0
  };
  let env = makeBaseEnv();
  const addFood = (x, y, val = 0.45) => w.foods.push({ x, y, val, r: 2.6 + val * 1.9 });

  if (type === 'phagocyte') {
    const g = makeGenome('Phag', [makeMode('phagocyte', 145, 1.55, 0, 0, 0, false)]);
    spawnCell(w, -46, 0, g, 0, 0, 0.95, 1);
    for (let i = 0; i < 6; i++) addFood(-20 + i * 14, Math.sin(i * 0.9) * 6, 0.48);
  } else if (type === 'photocyte') {
    env = makeBaseEnv({ lightBase: 1.0 });
    const g = makeGenome('Photo', [makeMode('photocyte', 105, 1.38, 0, 0, 0, true, { maxConnections: 4 })]);
    spawnCell(w, 0, 0, g, 0, 0, 1.02, 1);
  } else if (type === 'flagellocyte') {
    const g = makeGenome('Swim', [
      makeMode('phagocyte', 145, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('flagellocyte', 200, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.17 })
    ]);
    const a = spawnCell(w, -46, 0, g, 0, 0, 1.35, 1);
    const b = spawnCell(w, -69, 0, g, 1, 0, 1.35, 1);
    linkCells(w, a, b);
    for (let i = 0; i < 7; i++) addFood(-12 + i * 18, Math.sin(i * 1.1) * 10, 0.45);
  } else if (type === 'devorocyte') {
    const gPred = makeGenome('Pred', [
      makeMode('devorocyte', 0, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('flagellocyte', 16, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.15 })
    ]);
    const gPrey = makeGenome('Prey', [makeMode('phagocyte', 145, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    const p1 = spawnCell(w, -40, 0, gPred, 0, 0, 1.4, 1);
    const p2 = spawnCell(w, -63, 0, gPred, 1, 0, 1.4, 1);
    linkCells(w, p1, p2);
    spawnCell(w, 28, 0, gPrey, 0, Math.PI, 1.25, 1);
  } else if (type === 'lipocyte') {
    const g = makeGenome('Lipo', [
      makeMode('lipocyte', 45, 5.2, 0, 0, 0, false, { neverSplit: true, nutrientPriority: 0.35 }),
      makeMode('phagocyte', 145, 1.55, 0, 1, 1, true, { maxConnections: 2, nutrientPriority: 2.6 }),
      makeMode('flagellocyte', 200, 2.8, 0, 2, 2, false, { neverSplit: true, swimForce: 0.05, nutrientPriority: 0.85 })
    ]);
    const l = spawnCell(w, -16, 0, g, 0, 0, 4.2, 1);
    const p = spawnCell(w, 7, 0, g, 1, 0, 0.62, 1);
    const f = spawnCell(w, -39, 0, g, 2, 0, 0.82, 1);
    linkCells(w, f, l); linkCells(w, l, p);
  } else if (type === 'keratinocyte') {
    const gDef = makeGenome('Def', [
      makeMode('keratinocyte', 38, 2.8, 0, 0, 0, false, { neverSplit: true, nutrientPriority: 1.4 }),
      makeMode('phagocyte', 145, 2.8, 0, 1, 1, false, { neverSplit: true, nutrientPriority: 1.2 })
    ]);
    const gPred = makeGenome('Pred', [
      makeMode('devorocyte', 0, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('flagellocyte', 14, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.16 })
    ]);
    const k = spawnCell(w, -20, 0, gDef, 0, 0, 1.7, 1);
    const p = spawnCell(w, -44, 0, gDef, 1, 0, 1.7, 1);
    linkCells(w, k, p);
    const d1 = spawnCell(w, 38, 0, gPred, 0, Math.PI, 1.5, 1);
    const d2 = spawnCell(w, 61, 0, gPred, 1, Math.PI, 1.5, 1);
    linkCells(w, d1, d2);
  } else if (type === 'stereocyte') {
    // Настоящее руление: Стереоцит (S1) -> канал поворота Жгутоцита (sigIn2: 0, sigMult2: 1.5)
    const g = makeGenome('Steer', [
      makeMode('stereocyte', 280, 2.8, 0, 0, 0, false, { neverSplit: true, senseTarget: 'food', sigOut: 0 }),
      makeMode('flagellocyte', 200, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.16, sigIn: 0, sigMult: 0, sigIn2: 0, sigMult2: 1.6 })
    ]);
    const s = spawnCell(w, -48, 24, g, 0, 0, 1.5, 1);
    const f = spawnCell(w, -71, 24, g, 1, 0, 1.5, 1);
    linkCells(w, s, f);
    addFood(18, -22, 0.55); addFood(28, -18, 0.55); addFood(22, -30, 0.55); addFood(34, -26, 0.55);
  } else if (type === 'senseocyte') {
    // Враг стартует ЗА пределами радиуса 170 -> подплывает -> срабатывает датчик -> Секроцит выпускает яд
    const g = makeGenome('Sens', [
      makeMode('senseocyte', 270, 2.8, 0, 0, 0, false, { neverSplit: true, senseTarget: 'cell', sigOut: 0 }),
      makeMode('secrocyte', 325, 2.8, 0, 1, 1, false, { neverSplit: true, secType: 'toxin', sigIn: 0, sigMult: 2.0 })
    ]);
    const gEn = makeGenome('Enemy', [
      makeMode('phagocyte', 145, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('flagellocyte', 175, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.16 })
    ]);
    const s = spawnCell(w, -22, 0, g, 0, 0, 1.8, 1);
    const sc = spawnCell(w, -45, 0, g, 1, 0, 1.8, 1);
    linkCells(w, s, sc);
    const e1 = spawnCell(w, 152, 0, gEn, 0, Math.PI, 0.95, 1);
    const e2 = spawnCell(w, 175, 0, gEn, 1, Math.PI, 0.95, 1);
    linkCells(w, e1, e2);
  } else if (type === 'myocyte') {
    const g = makeGenome('Worm', [
      makeMode('phagocyte', 140, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('myocyte', 12, 2.8, 0, 1, 1, false, { neverSplit: true, sigIn: 0, sigMult: 0, sigInContract: 0, myoContract: 1.8, sigInLift: 0, myoLift: -1.8 }),
      makeMode('neurocyte', 225, 2.8, 0, 2, 2, false, { neverSplit: true, sigOut: 0, oscFreq: 1.7 }),
      makeMode('myocyte', 22, 2.8, 0, 3, 3, false, { neverSplit: true, sigIn: 0, sigMult: 0, sigInContract: 0, myoContract: 1.8, sigInLift: 0, myoLift: 1.8 })
    ]);
    const c0 = spawnCell(w, 10, 0, g, 0, 0, 1.5, 1);
    const c1 = spawnCell(w, -13, 0, g, 1, 0, 1.5, 1);
    const c2 = spawnCell(w, -36, 0, g, 2, 0, 1.5, 1);
    const c3 = spawnCell(w, -59, 0, g, 3, 0, 1.5, 1);
    linkCells(w, c0, c1); linkCells(w, c1, c2); linkCells(w, c2, c3);
    for (let i = 0; i < 4; i++) addFood(30 + i * 14, Math.cos(i) * 5, 0.45);
  } else if (type === 'neurocyte') {
    const g = makeGenome('Neuro', [
      makeMode('neurocyte', 225, 2.8, 0, 0, 0, false, { neverSplit: true, sigOut: 0, oscFreq: 1.5 }),
      makeMode('myocyte', 15, 2.8, 0, 1, 1, false, { neverSplit: true, sigIn: 0, sigMult: 1.5, sigInContract: 0, myoContract: 1.1 })
    ]);
    const n = spawnCell(w, -14, 0, g, 0, 0, 1.6, 1);
    const m = spawnCell(w, 10, 0, g, 1, 0, 1.6, 1);
    linkCells(w, n, m);
  } else if (type === 'secrocyte') {
    const g = makeGenome('Secr', [
      makeMode('secrocyte', 325, 2.8, 0, 0, 0, false, { neverSplit: true, secType: 'toxin', sigMult: 0 })
    ]);
    const gEn = makeGenome('Enemy', [makeMode('phagocyte', 145, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    const sc = spawnCell(w, -20, 0, g, 0, 0, 2.0, 1);
    sc.age = 10;
    spawnCell(w, 34, 0, gEn, 0, Math.PI, 1.05, 1);
  } else if (type === 'virocyte') {
    const gV = makeGenome('Virus', [
      makeMode('virocyte', 310, 2.8, 0, 1, 1, false, { neverSplit: true }),
      makeMode('virocyte', 310, 1.45, 0, 1, 1, false, { neverSplit: true })
    ]);
    const gT = makeGenome('Host', [makeMode('phagocyte', 145, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    spawnCell(w, -42, 0, gV, 0, 0, 1.6, 1);
    spawnCell(w, 24, 0, gT, 0, Math.PI, 1.5, 1);
  } else if (type === 'glueocyte') {
    const gG = makeGenome('Glue', [makeMode('glueocyte', 75, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    const gO = makeGenome('Other', [
      makeMode('phagocyte', 145, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('flagellocyte', 195, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.14 })
    ]);
    spawnCell(w, -32, 0, gG, 0, 0, 1.5, 1);
    const b1 = spawnCell(w, 28, 0, gO, 0, Math.PI, 1.5, 1);
    const b2 = spawnCell(w, 51, 0, gO, 1, Math.PI, 1.5, 1);
    linkCells(w, b1, b2);
  } else if (type === 'buoyocyte') {
    env = makeBaseEnv({ gravity: 0.045 });
    const gB = makeGenome('Buoy', [makeMode('buoyocyte', 190, 2.8, 0, 0, 0, false, { neverSplit: true, buoyancy: 0.85 })]);
    const gP = makeGenome('Sink', [makeMode('phagocyte', 145, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    spawnCell(w, -20, 36, gB, 0, 0, 1.55, 1);
    spawnCell(w, 20, -36, gP, 0, 0, 1.55, 1);
  } else if (type === 'stemocyte') {
    // Нейроцит начинает с отрицательной фазы (-1.5), на ~85 тике пересекает порог -> Стемоцит становится Жгутоцитом и плывёт!
    const g = makeGenome('Stem', [
      makeMode('neurocyte', 225, 2.8, 0, 0, 0, false, { neverSplit: true, sigOut: 0, oscFreq: 0.36 }),
      makeMode('stemocyte', 205, 2.8, 0, 2, 2, false, { neverSplit: true, sigIn: 0, sigMult: 1.0 }),
      makeMode('flagellocyte', 195, 2.8, 0, 2, 2, false, { neverSplit: true, swimForce: 0.18 })
    ]);
    const n = spawnCell(w, 12, 0, g, 0, 0, 1.6, 1);
    n._oscPhase = -1.5;
    const st = spawnCell(w, -12, 0, g, 1, 0, 1.6, 1);
    linkCells(w, n, st);
  } else if (type === 'nitrocyte') {
    env = makeBaseEnv({ lightBase: 0.0 });
    const g = makeGenome('Nitro', [
      makeMode('nitrocyte', 168, 2.8, 0, 0, 0, false, { neverSplit: true, nutrientPriority: 0.8 }),
      makeMode('phagocyte', 145, 1.48, 0, 1, 1, true, { maxConnections: 4, nutrientPriority: 1.2 })
    ]);
    const n1 = spawnCell(w, -22, 0, g, 0, 0, 1.18, 1);
    const p = spawnCell(w, 1, 0, g, 1, 0, 1.18, 1);
    const n2 = spawnCell(w, 24, 0, g, 0, Math.PI, 1.18, 1);
    linkCells(w, n1, p); linkCells(w, p, n2);
  } else if (type === 'gametocyte') {
    const g1 = makeGenome('GamA', [
      makeMode('gametocyte', 330, 2.5, 0, 1, 1, false),
      makeMode('phagocyte', 305, 1.55, 0, 1, 1, true)
    ]);
    const g2 = makeGenome('GamB', [
      makeMode('gametocyte', 265, 2.5, 0, 1, 1, false),
      makeMode('phagocyte', 275, 1.55, 0, 1, 1, true)
    ]);
    spawnCell(w, -40, 0, g1, 0, 0, 0.88, 1);
    spawnCell(w, 40, 0, g2, 0, Math.PI, 0.88, 1);
  } else if (type === 'ciliocyte') {
    const g = makeGenome('Cilio', [
      makeMode('ciliocyte', 185, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('phagocyte', 145, 2.8, 0, 1, 1, false, { neverSplit: true })
    ]);
    const c = spawnCell(w, -10, 0, g, 0, 0, 1.5, 1);
    const p = spawnCell(w, 14, 0, g, 1, 0, 1.5, 1);
    linkCells(w, c, p);
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI * 2) / 10;
      addFood(-6 + Math.cos(ang) * 52, Math.sin(ang) * 34, 0.35);
    }
  } else if (type === 'spinocyte') {
    const gSp = makeGenome('Spin', [makeMode('spinocyte', 358, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    const gPred = makeGenome('Pred', [
      makeMode('devorocyte', 0, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('flagellocyte', 14, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.16 })
    ]);
    spawnCell(w, -22, 0, gSp, 0, 0, 1.65, 1);
    const d1 = spawnCell(w, 34, 0, gPred, 0, Math.PI, 1.0, 1);
    const d2 = spawnCell(w, 57, 0, gPred, 1, Math.PI, 1.0, 1);
    linkCells(w, d1, d2);
  } else if (type === 'sporocyte') {
    // Нейроцит плавно включает и выключает спячку: Активна -> Спячка -> Проснулась
    const g = makeGenome('Spore', [
      makeMode('neurocyte', 225, 2.8, 0, 0, 0, false, { neverSplit: true, sigOut: 0, oscFreq: 0.42 }),
      makeMode('sporocyte', 42, 2.8, 0, 1, 1, false, { neverSplit: true, sigIn: 0, sigMult: 1.15 })
    ]);
    const n = spawnCell(w, -16, 0, g, 0, 0, 1.6, 1);
    n._oscPhase = -1.6;
    const sp = spawnCell(w, 10, 0, g, 1, 0, 1.5, 1);
    linkCells(w, n, sp);
  } else if (type === 'vasculocyte') {
    const g = makeGenome('Vasc', [
      makeMode('lipocyte', 45, 2.8, 0, 0, 0, false, { neverSplit: true, nutrientPriority: 0.4 }),
      makeMode('vasculocyte', 5, 2.8, 0, 1, 1, false, { neverSplit: true, nutrientPriority: 1.0 }),
      makeMode('phagocyte', 155, 1.55, 0, 2, 2, false, { nutrientPriority: 2.5 })
    ]);
    const a = spawnCell(w, -26, 0, g, 0, 0, 3.8, 1), v = spawnCell(w, 0, 0, g, 1, 0, 0.9, 1), b = spawnCell(w, 26, 0, g, 2, 0, 0.55, 1);
    linkCells(w, a, v); linkCells(w, v, b);
  } else if (type === 'osteocyte') {
    const g = makeGenome('Bone', [
      makeMode('osteocyte', 40, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('flagellocyte', 195, 2.8, 0, 1, 1, false, { neverSplit: true, swimForce: 0.25 })
    ]);
    const o1 = spawnCell(w, -14, 0, g, 0, 0, 1.6, 1), o2 = spawnCell(w, 12, 0, g, 0, 0, 1.6, 1), fl = spawnCell(w, -38, 0, g, 1, 0, 1.6, 1);
    linkCells(w, fl, o1); linkCells(w, o1, o2);
  } else if (type === 'macrophage') {
    const g1 = makeGenome('Imm', [makeMode('macrophage', 200, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    const g2 = makeGenome('Vir', [makeMode('virocyte', 315, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    spawnCell(w, -16, 0, g1, 0, 0, 1.8, 1);
    const v = spawnCell(w, 16, 0, g2, 0, Math.PI, 1.4, 1); v.vx = -0.6;
    w.chems.push({ x: -4, y: 0, r: 28, type: 'toxin', ownerGenomeId: g2.id, life: 1.0 });
  } else if (type === 'hemostocyte') {
    const g = makeGenome('Heal', [
      makeMode('hemostocyte', 340, 2.8, 0, 0, 0, false, { neverSplit: true }),
      makeMode('keratinocyte', 30, 2.8, 0, 1, 1, false, { neverSplit: true })
    ]);
    const h = spawnCell(w, -14, 0, g, 0, 0, 2.2, 1), k = spawnCell(w, 14, 0, g, 1, 0, 1.4, 1);
    k._armor = 0.20; linkCells(w, h, k);
  } else if (type === 'electrocyte') {
    const g1 = makeGenome('Elec', [
      makeMode('neurocyte', 225, 2.8, 0, 0, 0, false, { neverSplit: true, sigOut: 0, oscFreq: 1.5 }),
      makeMode('electrocyte', 54, 2.8, 0, 1, 1, false, { neverSplit: true, sigIn: 0, sigMult: 1.5 })
    ]);
    const g2 = makeGenome('Foe', [makeMode('flagellocyte', 350, 2.8, 0, 0, 0, false, { neverSplit: true, swimForce: 0.28 })]);
    const n = spawnCell(w, -28, 0, g1, 0, 0, 1.8, 1), e = spawnCell(w, -4, 0, g1, 1, 0, 2.2, 1);
    linkCells(w, n, e); spawnCell(w, 34, 0, g2, 0, Math.PI, 1.4, 1);
  } else if (type === 'barocyte') {
    const g1 = makeGenome('Baro', [
      makeMode('barocyte', 245, 2.8, 0, 0, 0, false, { neverSplit: true, sigOut: 0 }),
      makeMode('electrocyte', 54, 2.8, 0, 1, 1, false, { neverSplit: true, sigIn: 0, sigMult: 1.5 })
    ]);
    const g2 = makeGenome('Foe', [makeMode('phagocyte', 155, 2.8, 0, 0, 0, false, { neverSplit: true })]);
    const b = spawnCell(w, -6, 0, g1, 0, 0, 1.6, 1), e = spawnCell(w, -30, 0, g1, 1, 0, 2.0, 1);
    linkCells(w, b, e); const f = spawnCell(w, 26, 0, g2, 0, Math.PI, 1.3, 1); f.vx = -0.9;
  }

  return { w, env, cam: { x: 0, y: 0, zoom: 0.85 }, initSnap: true };
}

function guideStepAssist(sim, type) {
  const w = sim.w;
  const t = w.ticks;

  // Мягкое плавное сближение в сценах без жгутика, чтобы клетки не тормозили в 5px до цели и не сталкивались мгновенно
  if ((type === 'macrophage' || type === 'barocyte') && w.cells.length >= 2 && t > 10) {
    const a = w.cells[0], b = w.cells[w.cells.length - 1];
    const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (d > a.r + b.r - 2) { b.vx += (dx / d) * 0.14; b.vy += (dy / d) * 0.14; }
  }
  if (type === 'phagocyte' && w.cells.length === 1 && t > 18) {
    const c = w.cells[0];
    if (w.foods.length > 0) {
      let best = w.foods[0], bestD = Infinity;
      for (const f of w.foods) {
        const d = Math.hypot(f.x - c.x, f.y - c.y);
        if (d < bestD) { bestD = d; best = f; }
      }
      const d = bestD || 1;
      c.vx += ((best.x - c.x) / d) * 0.055;
      c.vy += ((best.y - c.y) / d) * 0.055;
    }
  } else if (type === 'virocyte' && w.cells.length >= 2 && t > 20 && t < 140) {
    const a = w.cells[0], b = w.cells[1];
    if (a.genome.id !== b.genome.id) {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      a.vx += (dx / d) * 0.048; a.vy += (dy / d) * 0.048;
    }
  } else if (type === 'gametocyte' && w.cells.length === 2 && t > 20 && t < 150) {
    const a = w.cells[0], b = w.cells[1];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    a.vx += (dx / d) * 0.036; a.vy += (dy / d) * 0.036;
    b.vx -= (dx / d) * 0.036; b.vy -= (dy / d) * 0.036;
  } else if (type === 'secrocyte' && w.cells.length >= 2 && t > 20) {
    const a = w.cells[0], b = w.cells[1];
    const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (d > 28) { b.vx += (dx / d) * 0.025; b.vy += (dy / d) * 0.025; }
  } else if (type === 'ciliocyte' && t % 110 === 0 && w.foods.length < 4 && w.cells.length > 0) {
    const c = w.cells[0];
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI * 2) / 8 + t * 0.01;
      w.foods.push({ x: c.x + Math.cos(ang) * 52, y: c.y + Math.sin(ang) * 34, val: 0.35, r: 3.3 });
    }
  }
}

function getDemoStatus(sim, type) {
  const w = sim.w;
  if (type === 'phagocyte') return w.cells.length > 1 ? 'Поделился!' : 'Ест еду';
  if (type === 'photocyte') return w.cells.length > 1 ? 'Вырос из света' : 'Фотосинтез';
  if (type === 'devorocyte') return w.cells.length <= 2 ? 'Добыча съедена' : 'Охота';
  if (type === 'lipocyte') return w.cells.length > 3 ? 'Деление из запаса' : 'Питает соседей';
  if (type === 'keratinocyte') {
    const k = w.cells.find(c => c.genome.modes[c.modeIdx]?.type === 'keratinocyte');
    return k ? `Броня: ${Math.round((k._armor ?? 1) * 100)}%` : 'Пробита';
  }
  if (type === 'senseocyte') {
    const s = w.cells[0];
    return (s && (s.signals[0] || 0) > 0.2) ? 'Враг → яд!' : 'Ожидание';
  }
  if (type === 'virocyte') {
    const inf = w.cells.length >= 2 && w.cells[0].genome.id === w.cells[1].genome.id;
    return inf ? 'Заражение!' : 'Атака вируса';
  }
  if (type === 'glueocyte') return w.links.length > 1 ? 'Сцеплены!' : 'Сближение';
  if (type === 'stemocyte') {
    const morphed = w.cells.some(c => c.genome.modes[c.modeIdx]?.type === 'flagellocyte');
    return morphed ? '→ Жгутоцит!' : 'Ждёт сигнал S1';
  }
  if (type === 'nitrocyte') return w.cells.length > 3 ? 'Деление в темноте' : 'Ночь (0% света)';
  if (type === 'gametocyte') { const hasG = w.cells.some(c => c.genome.modes[c.modeIdx]?.type === 'gametocyte'); return hasG ? 'Сближение' : (w.cells.length === 1 ? 'Зигота!' : 'Рост зиготы'); }
  if (type === 'spinocyte') return w.cells.length <= 2 ? 'Хищник повержен' : 'Контратака';
  if (type === 'vasculocyte') return w.cells.length > 3 ? 'Быстрая доставка!' : 'Поток энергии 4×';
  if (type === 'osteocyte') return 'Жёсткий скелет 2×';
  if (type === 'macrophage') return w.cells.length < 2 ? 'Вирус уничтожен!' : 'Нейтрализация';
  if (type === 'hemostocyte') { const k = w.cells.find(c => c.genome.modes[c.modeIdx]?.type === 'keratinocyte'); return k ? `Ремонт брони: ${Math.round((k._armor ?? 1) * 100)}%` : 'Ремонт'; }
  if (type === 'electrocyte') return 'Электроразряд S1';
  if (type === 'barocyte') { const b = w.cells[0]; return (b && (b.signals[0] || 0) > 0.2) ? 'КОНТАКТ → S1!' : 'Ожидание касания'; }
  if (type === 'sporocyte') {
    const sp = w.cells.find(c => c.genome.modes[c.modeIdx]?.type === 'sporocyte');
    return sp && sp._dormant ? 'СПЯЧКА (−92%)' : 'АКТИВНА';
  }
  return '';
}

export function createGuide() {
  let initialized = false;
  const demos = [];
  let observer = null;

  function init() {
    if (initialized) return;
    initialized = true;
    const container = document.getElementById('guideContent');
    if (!container) return;

    container.innerHTML = `
      <div class="guide-header">
        <div style="font-size:15px;font-weight:700;">${ico('book', 16)} Справочник клеток (${CELL_DOCS.length})</div>
        <div style="font-size:11px;color:var(--muted);">Живая физика на практике (цикличные мини-симуляции)</div>
      </div>
      <div class="guide-grid">
        ${CELL_DOCS.map((d, i) => `
          <div class="guide-card">
            <div class="guide-top">
              <canvas class="guide-canvas" width="148" height="74" data-gidx="${i}"></canvas>
              <div class="guide-meta">
                <div class="guide-title">${CELL_TYPES[d.type]?.name.split(' (')[0] || d.type}</div>
                <div class="guide-badges">
                  <span class="guide-badge">${d.tag}</span>
                  <span class="guide-badge muted">${d.mode}</span>
                </div>
              </div>
            </div>
            <div class="guide-desc">${d.desc}</div>
            <div class="guide-org"><b>В организме:</b> ${d.org}</div>
            <div class="guide-org" style="border-left-color:#38bdf8;margin-top:4px;"><b>Внешний вид:</b> ${CELL_LOOKS[d.type] || ''}</div>
          </div>
        `).join('')}
      </div>
    `;

    observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const idx = +e.target.dataset.gidx;
        const d = demos[idx];
        if (!d) continue;
        // Когда карточка попадает на экран — сбрасываем сцену на старт, чтобы процесс всегда был виден с начала!
        if (e.isIntersecting && !d.visible) {
          d.sim = createDemoWorld(d.type);
        }
        d.visible = e.isIntersecting;
      }
    }, { root: null, threshold: 0.15 });

    container.querySelectorAll('.guide-canvas').forEach(cv => {
      const idx = +cv.dataset.gidx;
      const type = CELL_DOCS[idx].type;
      const sim = createDemoWorld(type);
      demos[idx] = {
        canvas: cv,
        ctx: cv.getContext('2d'),
        type,
        sim,
        visible: false
      };
      observer.observe(cv);
    });
  }

  function tick() {
    if (!initialized) init();
    for (let i = 0; i < demos.length; i++) {
      const d = demos[i];
      if (!d || !d.visible) continue;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = d.canvas.clientWidth || 148;
      const ch = d.canvas.clientHeight || 74;

      try {
        d.sim.env.time += 0.008;
        guideStepAssist(d.sim, d.type);
        stepWorld(d.sim.w, d.sim.env, false);

        if (d.sim.w.ticks >= CYCLE_TICKS) {
          d.sim = createDemoWorld(d.type);
        }

        updateDemoCamera(d.sim.cam, d.sim.w, d.canvas, d.type, d.sim.initSnap);
        d.sim.initSnap = false;
        renderWorld(d.canvas, d.ctx, d.sim.w, d.sim.cam, d.sim.env, { showLabels: false });

        // Чёткая отрисовка еды и оверлеев в CSS-координатах
        d.ctx.save();
        d.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (d.sim.w.foods && d.sim.w.foods.length > 0) {
          const z = d.sim.cam.zoom || 1;
          d.ctx.save();
          d.ctx.translate(cw / 2, ch / 2);
          d.ctx.scale(z, z);
          d.ctx.translate(-d.sim.cam.x, -d.sim.cam.y);
          d.ctx.fillStyle = '#4ade80';
          d.ctx.strokeStyle = '#052e16';
          d.ctx.lineWidth = 1.1 / z;
          for (let fi = 0; fi < d.sim.w.foods.length; fi++) {
            const fd = d.sim.w.foods[fi];
            const fdr = fd.r || 3.2;
            d.ctx.beginPath();
            d.ctx.arc(fd.x, fd.y, Math.max(fdr, 3.0), 0, Math.PI * 2);
            d.ctx.fill();
            d.ctx.stroke();
          }
          d.ctx.restore();
        }

        // Подпись фазы в левом верхнем углу
        const stText = getDemoStatus(d.sim, d.type);
        if (stText) {
          d.ctx.font = 'bold 9px sans-serif';
          const tw = d.ctx.measureText(stText).width + 8;
          d.ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          d.ctx.fillRect(3, 3, tw, 13);
          d.ctx.fillStyle = '#e2e8f0';
          d.ctx.textAlign = 'left';
          d.ctx.textBaseline = 'middle';
          d.ctx.fillText(stText, 7, 9.5);
        }

        // Полоска прогресса цикла внизу мини-чашки
        const prog = Math.min(1, d.sim.w.ticks / CYCLE_TICKS);
        d.ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
        d.ctx.fillRect(0, ch - 2.5, cw * prog, 2.5);
        d.ctx.restore();
      } catch (err) {
        d.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        d.ctx.fillStyle = '#1e293b';
        d.ctx.fillRect(0, 0, cw, ch);
        d.ctx.fillStyle = '#f87171';
        d.ctx.font = '9px sans-serif';
        d.ctx.fillText(String(err.message || err).slice(0, 26), 4, 16);
      }
    }
  }

  return { init, tick };
}
