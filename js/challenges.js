import { ico } from './icons.js';
import { CELL_TYPES, makeMode, padModes, genGenomeId } from './config.js?v=1795817314';

export const STARTER_TYPES = ['phagocyte', 'photocyte'];
export const NATIVE_GID_BASE = 900000;
let _nativeGid = NATIVE_GID_BASE;
const STORAGE_KEY = 'cell_lab_evo_campaign_v1';

export const CHAPTERS = [
  { id: 1, title: 'Глава 1: Первые колонии', desc: 'Освойте питание, свет и базовое движение.' },
  { id: 2, title: 'Глава 2: Хищники и защита', desc: 'Охота, броня, гравитация и удержание высоты.' },
  { id: 3, title: 'Глава 3: Чувства и рефлексы', desc: 'Ориентация по запаху, сигналы и мышцы.' },
  { id: 4, title: 'Глава 4: Химия и выживание', desc: 'Фильтрация, токсины, спячка и ускоренный рост.' },
  { id: 5, title: 'Глава 5: Генетика и ткани', desc: 'Стволовые клетки, вирусы, слияние и сосуды.' },
  { id: 6, title: 'Глава 6: Высшие организмы', desc: 'Иммунитет, регенерация, разряды и финал.' }
];

export const CHALLENGES = [
  { id: 1, chapter: 1, title: 'Первая капля', desc: 'Питательный бульон со слабым светом. Вырастите устойчивую колонию из 35 клеток всего из 2 спор.', hint: 'Оптимизируйте массу деления Фагоцита и сажайте рядом с едой.', unlock: 'lipocyte', spawns: 2, initFood: 110, env: { foodRate: 0.52, foodNutrition: 1.2, lightBase: 0.12, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 480 }, goal: { cells: 35 }, goalText: 'Вырастить 35 клеток' },
  { id: 2, chapter: 1, title: 'Солнечный сад', desc: 'Еды нет совсем, а свет падает только с верхнего края чашки. Заселите освещённую дугу.', hint: 'Сажайте Фотоцит у светлого края и не давайте ему уплывать в тень.', unlock: 'flagellocyte', spawns: 2, initFood: 0, env: { foodRate: 0, foodNutrition: 1.0, lightBase: 1.05, lightStyle: 'rim', lightAngle: -90, lightRange: 0.72, lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 500 }, goal: { cells: 45 }, goalText: 'Вырастить 45 клеток в краевом свете' },
  { id: 3, chapter: 1, title: 'Ночная смена', desc: 'Испытание мастерства: еды нет, свет слабый, а ночи долгие. Обычный Фотоцит не переживёт цикл.', hint: 'Соберите связку Фотоцит + Липоцит (Adhesin) с грамотным приоритетом питания.', unlock: null, spawns: 2, initFood: 0, env: { foodRate: 0, foodNutrition: 1.0, lightBase: 0.72, lightStyle: 'uniform', lightRotate: false, dayNight: true, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 500 }, goal: { cells: 25, ticks: 2800, reqType: 'lipocyte', reqCount: 6 }, goalText: '2800 тиков, ≥25 кл. и ≥6 Липоцитов' },
  { id: 4, chapter: 1, title: 'К свету!', desc: 'Узкий луч света быстро вращается вокруг чашки. Неподвижные клетки не успевают набрать массу.', hint: 'Сделайте подвижного фото-пловца (Фотоцит + Жгутоцит + Липоцит).', unlock: 'keratinocyte', spawns: 3, initFood: 25, env: { foodRate: 0.06, foodNutrition: 1.1, lightBase: 1.15, lightStyle: 'rim', lightRange: 0.52, lightRotate: true, lightRotSpeed: 0.42, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 540 }, goal: { cells: 55 }, goalText: 'Вырастить 55 клеток' },
  { id: 5, chapter: 1, title: 'Охота в бульоне', desc: 'Большая тёмная чашка: еда редкая, но сытная. Сидячие клетки обречены на голод.', hint: 'Соберите быстрого пловца: Фагоцит спереди + Жгутоцит сзади (приоритет к Фагоциту).', unlock: 'devorocyte', spawns: 2, initFood: 55, env: { foodRate: 0.14, foodNutrition: 2.3, lightBase: 0.04, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 600 }, goal: { cells: 45 }, goalText: 'Вырастить 45 клеток' },

  { id: 6, chapter: 2, title: 'Первая охота', desc: 'Еды нет, но чашка кишит дикими Фотоцитами, которые сами размножаются на свету. Ваш Фотоцит запрещён — охотьтесь!', hint: 'Соберите подвижного хищника: Девороцит спереди + Жгутоцит сзади (и Липоцит для запаса).', unlock: 'glueocyte', spawns: 3, initFood: 0, bannedTypes: ['photocyte'], natives: [{ preset: 'photo_prey', count: 26 }], env: { foodRate: 0, foodNutrition: 1.0, lightBase: 1.1, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 540 }, goal: { reqType: 'devorocyte', reqCount: 20 }, goalText: 'Вырастить 20 Девороцитов (без Фотоцита)' },
  { id: 7, chapter: 2, title: 'Крепость под огнём', desc: '10 диких хищников патрулируют чашку со светом у края. Без брони колонию сожрут.', hint: 'Прикройте Фотоциты кольцом Кератиноцитов и держитесь в светлой зоне.', unlock: 'spinocyte', spawns: 3, initFood: 30, natives: [{ preset: 'predator', count: 5 }], env: { foodRate: 0.08, foodNutrition: 1.0, lightBase: 1.15, lightStyle: 'uniform', lightRange: 1.0, lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 540 }, goal: { cells: 35, ticks: 2400, reqType: 'keratinocyte', reqCount: 8 }, goalText: '2400 тиков, ≥35 кл. и ≥8 Кератиноцитов' },
  { id: 8, chapter: 2, title: 'Колючий ответ', desc: 'Испытание мастерства: 14 хищников в почти полной темноте. Выживет только колючий организм.', hint: 'Комбинируйте Спиноциты (контратака), Фагоциты и Кератиноциты.', unlock: null, spawns: 3, initFood: 95, natives: [{ preset: 'dark_predator', count: 5 }], env: { foodRate: 0.52, foodNutrition: 1.8, lightBase: 0.08, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 560 }, goal: { cells: 40, ticks: 2400, reqType: 'spinocyte', reqCount: 10 }, goalText: '2400 тиков, ≥40 кл. и ≥10 Спиноцитов' },
  { id: 9, chapter: 2, title: 'Липкий якорь', desc: 'Сильная гравитация сбрасывает всех на тёмное дно, а свет светит только тонкой полосой сверху.', hint: 'Приклейтесь Глюоцитом к верхнему краю у света или плывите вверх Жгутоцитом.', unlock: 'buoyocyte', spawns: 3, initFood: 20, env: { foodRate: 0.05, foodNutrition: 1.2, lightBase: 1.15, lightStyle: 'rim', lightAngle: -90, lightRange: 0.55, lightRotate: false, dayNight: false, gravity: 0.075, viscosity: 0.94, mutationMode: 'off', radius: 540 }, goal: { cells: 45 }, goalText: 'Вырастить 45 клеток при гравитации' },
  { id: 10, chapter: 2, title: 'Поплавок', desc: 'Гравитация ещё сильнее, а свет только под потолком. Удержите колонию на плаву Буйоцитами.', hint: 'Сбалансируйте плотность Буйоцита, чтобы он держал Фотоциты точно в верхнем луче.', unlock: 'stereocyte', spawns: 2, initFood: 25, env: { foodRate: 0.08, foodNutrition: 1.2, lightBase: 1.15, lightStyle: 'rim', lightAngle: -90, lightRange: 0.52, lightRotate: false, dayNight: false, gravity: 0.095, viscosity: 0.94, mutationMode: 'off', radius: 560 }, goal: { cells: 55, reqType: 'buoyocyte', reqCount: 8 }, goalText: '≥55 клеток и ≥8 Буйоцитов' },

  { id: 11, chapter: 3, title: 'По следу еды', desc: 'Огромная тёмная чашка с редкими гранулами. Слепые пловцы умрут с голоду — нужен нюх.', hint: 'Настройте Стереоцит (нюх на еду → S1) + два Жгутоцита с разным знаком сигнала.', unlock: 'senseocyte', spawns: 2, initFood: 65, env: { foodRate: 0.16, foodNutrition: 2.8, lightBase: 0.04, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 700 }, goal: { cells: 55, reqType: 'stereocyte', reqCount: 6 }, goalText: '≥55 клеток и ≥6 Стереоцитов' },
  { id: 12, chapter: 3, title: 'Умный пловец', desc: 'Узкий луч света стремительно вращается. Используйте датчики Сенсоцитов для управления.', hint: 'Сенсоцит чувствует свет и включает Жгутоциты или тормозит колонию в луче.', unlock: 'neurocyte', spawns: 3, initFood: 20, env: { foodRate: 0.05, foodNutrition: 1.3, lightBase: 1.2, lightStyle: 'rim', lightRange: 0.48, lightRotate: true, lightRotSpeed: 0.55, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 580 }, goal: { cells: 60, reqType: 'senseocyte', reqCount: 6 }, goalText: '≥60 клеток и ≥6 Сенсоцитов' },
  { id: 13, chapter: 3, title: 'Ритм жизни', desc: 'Очень вязкая среда гасит скорость. Постройте ритмичную колонию с Нейроцитами.', hint: 'Нейроцит задаёт импульсы S1–S4 для периодических рывков Жгутоцитов.', unlock: 'myocyte', spawns: 3, initFood: 85, env: { foodRate: 0.30, foodNutrition: 1.4, lightBase: 0.65, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.87, mutationMode: 'off', radius: 540 }, goal: { cells: 55, reqType: 'neurocyte', reqCount: 8 }, goalText: '≥55 клеток и ≥8 Нейроцитов' },
  { id: 14, chapter: 3, title: 'Мышечный толчок', desc: 'Испытание мастерства: густая тёмная среда с редкой едой. Соберите мышечный организм.', hint: 'Свяжите Нейроцит + Миоцит + Фагоцит, чтобы мышца ритмично сгибалась и толкала тело.', unlock: null, spawns: 3, initFood: 75, env: { foodRate: 0.24, foodNutrition: 2.2, lightBase: 0.12, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.86, mutationMode: 'off', radius: 560 }, goal: { cells: 50, ticks: 2200, reqType: 'myocyte', reqCount: 10 }, goalText: '2200 тиков, ≥50 кл. и ≥10 Миоцитов' },
  { id: 15, chapter: 3, title: 'Тихий фильтр', desc: 'Среда как густой кисель, света нет. Плыть тяжело — победит эффективный сбор еды.', hint: 'Делайте разветвлённую сеть Фагоцитов с Липоцитами и мощными Жгутоцитами.', unlock: 'ciliocyte', spawns: 2, initFood: 110, env: { foodRate: 0.42, foodNutrition: 1.35, lightBase: 0.06, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.84, mutationMode: 'off', radius: 540 }, goal: { cells: 75 }, goalText: 'Вырастить 75 клеток в вязкой среде' },

  { id: 16, chapter: 4, title: 'Водоворот еды', desc: 'В вязкой темноте еда не подплывает сама. Заставьте Цилиоциты качать поток к Фагоцитам.', hint: 'Ставьте Цилиоциты рядом с Фагоцитами — они втягивают гранулы с большого радиуса.', unlock: 'secrocyte', spawns: 2, initFood: 95, env: { foodRate: 0.34, foodNutrition: 1.35, lightBase: 0.08, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.88, mutationMode: 'off', radius: 560 }, goal: { cells: 70, reqType: 'ciliocyte', reqCount: 10 }, goalText: '≥70 клеток и ≥10 Цилиоцитов' },
  { id: 17, chapter: 4, title: 'Химическая война', desc: '18 чужих Фагоцитов уже заняли чашку и съедают всю еду. Вытесните их токсинами Секроцитов!', hint: 'Секроцит (токсин) травит чужие виды, не задевая ваш собственный геном.', unlock: 'sporocyte', spawns: 3, initFood: 95, natives: [{ preset: 'prey', count: 18 }], env: { foodRate: 0.30, foodNutrition: 1.3, lightBase: 0.12, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 560 }, goal: { cells: 65, reqType: 'secrocyte', reqCount: 10 }, goalText: '≥65 клеток и ≥10 Секроцитов' },
  { id: 18, chapter: 4, title: 'Долгая зима', desc: 'Суровый цикл день/ночь и почти ноль еды. Колония должна пережить 3200 тиков холода.', hint: 'Спороциты впадают в спячку при голоде и возрождают колонию с рассветом.', unlock: 'nitrocyte', spawns: 3, initFood: 15, env: { foodRate: 0.04, foodNutrition: 1.1, lightBase: 0.68, lightStyle: 'uniform', lightRotate: false, dayNight: true, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 540 }, goal: { cells: 22, ticks: 3200, reqType: 'sporocyte', reqCount: 6 }, goalText: '3200 тиков, ≥22 кл. и ≥6 Спороцитов' },
  { id: 19, chapter: 4, title: 'Ускоритель роста', desc: 'Испытание мастерства: мягкий градиент света без еды. Разгоните фото-колонию Нитроцитами до 95 клеток.', hint: 'Приклейте Нитроциты к Фотоцитам — они снижают порог деления и ускоряют фотосинтез.', unlock: null, spawns: 2, initFood: 15, env: { foodRate: 0.04, foodNutrition: 1.1, lightBase: 0.88, lightStyle: 'gradient', lightAngle: -90, lightRange: 0.72, lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 580 }, goal: { cells: 95, reqType: 'nitrocyte', reqCount: 12 }, goalText: '≥95 клеток и ≥12 Нитроцитов' },
  { id: 20, chapter: 4, title: 'Гибкий геном', desc: 'Высокая радиация мутаций (18%)! Удержите популяцию и доберитесь до 10-го поколения.', hint: 'Делайте компактный, устойчивый к случайным мутациям организм с быстрым делением.', unlock: 'stemocyte', spawns: 3, initFood: 100, env: { foodRate: 0.38, foodNutrition: 1.35, lightBase: 0.75, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'normal', mutationRate: 0.18, radius: 580 }, goal: { cells: 70, maxGen: 10 }, goalText: '≥70 клеток и поколение ≥10' },

  { id: 21, chapter: 5, title: 'Метаморфоз', desc: 'Краевой свет и умеренная еда. Встройте в организм Стемоциты и вырастите 70 клеток.', hint: 'Стемоцит перерождается по сигналу S — используйте его в адаптивной колонии.', unlock: 'virocyte', spawns: 3, initFood: 90, env: { foodRate: 0.34, foodNutrition: 1.3, lightBase: 0.95, lightStyle: 'rim', lightRange: 0.72, lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 560 }, goal: { cells: 70, reqType: 'stemocyte', reqCount: 8 }, goalText: '≥70 клеток и ≥8 Стемоцитов' },
  { id: 22, chapter: 5, title: 'Вспышка вируса', desc: '24 чужие клетки и 6 хищников захватили чашку. Перехватите контроль через Вироциты!', hint: 'Подвижный носитель Вироцита заражает чужие клетки и превращает их в ваш вид.', unlock: 'gametocyte', spawns: 2, initFood: 90, natives: [{ preset: 'photo_prey', count: 24 }, { preset: 'predator', count: 5 }], env: { foodRate: 0.35, foodNutrition: 1.3, lightBase: 0.75, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 600 }, goal: { cells: 85, reqType: 'virocyte', reqCount: 10 }, goalText: '≥85 клеток и ≥10 Вироцитов' },
  { id: 23, chapter: 5, title: 'Новая кровь', desc: 'Испытание мастерства: 10 конкурентов в чашке. Удержите колонию с Гаметоцитами 2200 тиков.', hint: 'Выведите Гаметоциты на отдельную ветку, чтобы колония и питалась, и скрещивалась.', unlock: null, spawns: 4, initFood: 95, natives: [{ preset: 'prey', count: 10 }], env: { foodRate: 0.38, foodNutrition: 1.3, lightBase: 0.72, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 580 }, goal: { cells: 75, ticks: 2200, reqType: 'gametocyte', reqCount: 10 }, goalText: '2200 тиков, ≥75 кл. и ≥10 Гаметоцитов' },
  { id: 24, chapter: 5, title: 'Кровеносная сеть', desc: 'Огромная чашка, узкий краевой свет и мало еды. Нужно масштабировать колонию до 110 клеток.', hint: 'Сочетайте Фотоциты, Нитроциты, Липоциты и подвижных собирателей еды.', unlock: 'vasculocyte', spawns: 3, initFood: 80, env: { foodRate: 0.22, foodNutrition: 1.35, lightBase: 1.1, lightStyle: 'rim', lightRange: 0.58, lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 700 }, goal: { cells: 110 }, goalText: 'Вырастить 110 клеток' },
  { id: 25, chapter: 5, title: 'Костяк колонии', desc: 'Тяжёлая гравитация и свет только сверху. Постройте сосудистую сеть из Васкулоцитов.', hint: 'Васкулоцит в 4× быстрее перекачивает энергию — кормите им удалённые части организма.', unlock: 'osteocyte', spawns: 3, initFood: 85, env: { foodRate: 0.28, foodNutrition: 1.35, lightBase: 1.05, lightStyle: 'rim', lightAngle: -90, lightRange: 0.62, lightRotate: false, dayNight: false, gravity: 0.095, viscosity: 0.94, mutationMode: 'off', radius: 600 }, goal: { cells: 85, reqType: 'vasculocyte', reqCount: 10 }, goalText: '≥85 клеток и ≥10 Васкулоцитов' },

  { id: 26, chapter: 6, title: 'Иммунный барьер', desc: '10 диких Вироцитов и 10 Фагоцитов. Удержите прочную колонию с Остеоцитами 2400 тиков.', hint: 'Остеоцит создаёт жёсткий скелет и защищает организм от пробоя и заражения.', unlock: 'macrophage', spawns: 4, initFood: 100, natives: [{ preset: 'virus', count: 5 }], env: { foodRate: 0.40, foodNutrition: 1.3, lightBase: 0.85, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 600 }, goal: { cells: 50, ticks: 2400, reqType: 'osteocyte', reqCount: 8 }, goalText: '2400 тиков, ≥50 кл. и ≥8 Остеоцитов' },
  { id: 27, chapter: 6, title: 'Чистильщик', desc: 'Тяжёлая вирусная эпидемия: 14 Вироцитов! Только Макрофаги остановят заражение.', hint: 'Встройте Макрофаги в внешний контур колонии — они уничтожают вирусы вокруг.', unlock: 'hemostocyte', spawns: 4, initFood: 105, natives: [{ preset: 'virus', count: 6 }], env: { foodRate: 0.42, foodNutrition: 1.3, lightBase: 0.80, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 600 }, goal: { cells: 55, ticks: 2400, reqType: 'macrophage', reqCount: 8 }, goalText: '2400 тиков, ≥55 кл. и ≥8 Макрофагов' },
  { id: 28, chapter: 6, title: 'Живая рана', desc: '16 хищников рвут колонию на части. Используйте Гемостоциты для быстрой регенерации.', hint: 'Гемостоцит экстренно заживляет разрывы колонии — комбинируйте его с бронёй.', unlock: 'electrocyte', spawns: 4, initFood: 100, natives: [{ preset: 'predator', count: 6 }], env: { foodRate: 0.38, foodNutrition: 1.3, lightBase: 0.90, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 620 }, goal: { cells: 55, ticks: 2600, reqType: 'hemostocyte', reqCount: 8 }, goalText: '2600 тиков, ≥55 кл. и ≥8 Гемостоцитов' },
  { id: 29, chapter: 6, title: 'Высокое напряжение', desc: '18 хищников на большой арене. Постройте мощную колонию с Электроцитами!', hint: 'Электроцит бьёт током врагов поблизости — питайте его через Васкулоциты.', unlock: 'barocyte', spawns: 4, initFood: 115, natives: [{ preset: 'predator', count: 7 }], env: { foodRate: 0.40, foodNutrition: 1.35, lightBase: 0.85, lightStyle: 'uniform', lightRotate: false, dayNight: false, gravity: 0, viscosity: 0.94, mutationMode: 'off', radius: 660 }, goal: { cells: 95, reqType: 'electrocyte', reqCount: 10 }, goalText: '≥95 клеток и ≥10 Электроцитов' },
  { id: 30, chapter: 6, title: 'Вершина эволюции', desc: 'Финал кампании! Вращающийся узкий свет, день/ночь, гравитация, 14 хищников и 6 вирусов.', hint: 'Соберите супер-организм: броня/макрофаги, запас энергии, сосуды и быстрое размножение.', unlock: null, spawns: 5, initFood: 120, natives: [{ preset: 'predator', count: 5 }, { preset: 'virus', count: 3 }], env: { foodRate: 0.30, foodNutrition: 1.35, lightBase: 1.15, lightStyle: 'rim', lightRange: 0.62, lightRotate: true, lightRotSpeed: 0.38, dayNight: true, gravity: 0.06, viscosity: 0.94, mutationMode: 'off', radius: 700 }, goal: { cells: 140, ticks: 3200 }, goalText: '3200 тиков и ≥140 клеток' }
];

export function getCompletedIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}

export function isCampaignComplete() { const done = getCompletedIds(); return CHALLENGES.every(c => done.has(c.id)); }

export function markChallengeCompleted(id) {
  const done = getCompletedIds();
  const wasNew = !done.has(id);
  done.add(id);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...done])); } catch {}
  const ch = CHALLENGES.find(c => c.id === id);
  return { wasNew, unlockedType: (wasNew && ch && ch.unlock) ? ch.unlock : null, campaignDone: CHALLENGES.every(c => done.has(c.id)) };
}

export function resetCampaignProgress() {
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
}

export function getUnlockedTypes() {
  const done = getCompletedIds();
  if (CHALLENGES.every(c => done.has(c.id))) return new Set(Object.keys(CELL_TYPES));
  const set = new Set(STARTER_TYPES);
  for (const ch of CHALLENGES) if (ch.unlock && done.has(ch.id)) set.add(ch.unlock);
  return set;
}

export function isTypeUnlocked(type) { return getUnlockedTypes().has(type); }
export function getUnlockChallengeForType(type) { return CHALLENGES.find(ch => ch.unlock === type) || null; }
export function isChallengePlayable(ch) {
  const done = getCompletedIds();
  return ch.id === 1 || done.has(ch.id) || done.has(ch.id - 1);
}

export function getLockedTypesInGenome(genome) {
  if (!genome || !genome.modes) return [];
  const unlocked = getUnlockedTypes();
  const visited = new Set([0]), q = [0];
  while (q.length) {
    const idx = q.shift(), m = genome.modes[idx];
    if (!m || m.neverSplit) continue;
    if (m.child1 >= 0 && m.child1 < genome.modes.length && !visited.has(m.child1)) { visited.add(m.child1); q.push(m.child1); }
    if (m.child2 >= 0 && m.child2 < genome.modes.length && !visited.has(m.child2)) { visited.add(m.child2); q.push(m.child2); }
  }
  const locked = new Set();
  for (const idx of visited) { const t = genome.modes[idx]?.type; if (t && !unlocked.has(t)) locked.add(t); }
  return [...locked];
}

export function getBannedTypesInGenome(genome, banned) {
  if (!genome || !genome.modes || !banned || !banned.length) return [];
  const banSet = new Set(banned), visited = new Set([0]), q = [0];
  while (q.length) {
    const idx = q.shift(), m = genome.modes[idx];
    if (!m || m.neverSplit) continue;
    if (m.child1 >= 0 && m.child1 < genome.modes.length && !visited.has(m.child1)) { visited.add(m.child1); q.push(m.child1); }
    if (m.child2 >= 0 && m.child2 < genome.modes.length && !visited.has(m.child2)) { visited.add(m.child2); q.push(m.child2); }
  }
  const found = new Set();
  for (const idx of visited) { const t = genome.modes[idx]?.type; if (t && banSet.has(t)) found.add(t); }
  return [...found];
}

export function makeStarterGenome(type = 'phagocyte') {
  return {
    id: genGenomeId(), name: type === 'photocyte' ? 'Фото-старт' : 'Фаго-старт',
    modes: padModes([makeMode(type, CELL_TYPES[type]?.hue ?? 155, 1.85, 0, 0, 0, false, { nutrientPriority: 1.0 })])
  };
}

export function makeNativeGenome(kind) {
  if (kind === 'photo_prey') return {
    id: (++_nativeGid), name: 'Дикий Фотоцит',
    modes: padModes([makeMode('photocyte', 105, 1.75, 0, 0, 0, false, { nutrientPriority: 1.0 })])
  };
  if (kind === 'prey') return {
    id: (++_nativeGid), name: 'Дикий Фагоцит',
    modes: padModes([makeMode('phagocyte', 135, 1.9, 0, 0, 0, false, { nutrientPriority: 1.0 })])
  };
  if (kind === 'predator') return {
    id: (++_nativeGid), name: 'Патрульный Хищник',
    modes: padModes([
      makeMode('photocyte', 10, 1.55, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.3 }),
      makeMode('photocyte', 20, 1.65, 0, 3, 4, true, { maxConnections: 1, keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.5 }),
      makeMode('photocyte', 25, 1.65, 0, 5, 6, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 1.5 }),
      makeMode('devorocyte', 350, 3.0, 0, 3, 3, false, { neverSplit: true, nutrientPriority: 0.7 }),
      makeMode('photocyte', 30, 2.25, 80, 0, 4, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.3 }),
      makeMode('photocyte', 35, 3.0, 0, 5, 5, false, { neverSplit: true, nutrientPriority: 1.0 }),
      makeMode('flagellocyte', 15, 3.0, 0, 6, 6, false, { neverSplit: true, swimForce: 0.28, nutrientPriority: 0.45 })
    ])
  };
  if (kind === 'dark_predator') return {
    id: (++_nativeGid), name: 'Ночной Хищник',
    modes: padModes([
      makeMode('phagocyte', 10, 1.55, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.3 }),
      makeMode('phagocyte', 20, 1.65, 90, 3, 4, true, { maxConnections: 1, keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.5 }),
      makeMode('phagocyte', 25, 1.65, 0, 5, 6, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 1.5 }),
      makeMode('devorocyte', 350, 3.0, 0, 3, 3, false, { neverSplit: true, nutrientPriority: 0.7 }),
      makeMode('phagocyte', 30, 2.25, -80, 0, 4, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.3 }),
      makeMode('phagocyte', 35, 3.0, 0, 5, 5, false, { neverSplit: true, nutrientPriority: 1.0 }),
      makeMode('flagellocyte', 15, 3.0, 0, 6, 6, false, { neverSplit: true, swimForce: 0.36, nutrientPriority: 0.45 })
    ])
  };
  if (kind === 'virus') return {
    id: (++_nativeGid), name: 'Патрульный Вирус',
    modes: padModes([
      makeMode('photocyte', 310, 1.55, 0, 1, 2, true, { keepAdhesin1: false, keepAdhesin2: false, nutrientPriority: 1.3 }),
      makeMode('photocyte', 315, 1.65, 0, 3, 4, true, { maxConnections: 1, keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.5 }),
      makeMode('photocyte', 305, 1.65, 0, 5, 6, true, { maxConnections: 1, keepAdhesin1: true, keepAdhesin2: false, nutrientPriority: 1.5 }),
      makeMode('virocyte', 320, 3.0, 0, 3, 3, false, { neverSplit: true, nutrientPriority: 0.65 }),
      makeMode('photocyte', 300, 2.25, 80, 0, 4, false, { keepAdhesin1: false, keepAdhesin2: true, nutrientPriority: 1.3 }),
      makeMode('photocyte', 295, 3.0, 0, 5, 5, false, { neverSplit: true, nutrientPriority: 1.0 }),
      makeMode('flagellocyte', 290, 3.0, 0, 6, 6, false, { neverSplit: true, swimForce: 0.26, nutrientPriority: 0.45 })
    ])
  };
  return makeStarterGenome('photocyte');
}

export function checkChallengeProgress(ch, stats, spawnsUsed, elapsedTicks) {
  const g = ch.goal, parts = [];
  let sumPct = 0, cntPct = 0, allMet = spawnsUsed > 0 && elapsedTicks >= 45;
  if (g.cells) { sumPct += Math.min(1, stats.cells / g.cells); cntPct++; if (stats.cells < g.cells) allMet = false; parts.push(`Клетки: ${stats.cells}/${g.cells}`); }
  if (g.reqType && g.reqCount) { const cur = stats.byType[g.reqType] || 0; sumPct += Math.min(1, cur / g.reqCount); cntPct++; if (cur < g.reqCount) allMet = false; parts.push(`${CELL_TYPES[g.reqType]?.short || g.reqType}: ${cur}/${g.reqCount}`); }
  if (g.ticks) { sumPct += Math.min(1, elapsedTicks / g.ticks); cntPct++; if (elapsedTicks < g.ticks) allMet = false; parts.push(`Тики: ${Math.min(elapsedTicks, g.ticks)}/${g.ticks}`); }
  if (g.maxGen) { sumPct += Math.min(1, stats.maxGen / g.maxGen); cntPct++; if (stats.maxGen < g.maxGen) allMet = false; parts.push(`Покол.: ${stats.maxGen}/${g.maxGen}`); }
  return { won: allMet, failed: spawnsUsed >= ch.spawns && stats.cells === 0 && elapsedTicks > 30, pct: cntPct ? Math.round((sumPct / cntPct) * 100) : 0, statusText: parts.join(' • ') };
}

export function renderCampaignUI(container, activeChallenge, handlers) {
  const done = getCompletedIds(), unlocked = getUnlockedTypes(), totalTypes = Object.keys(CELL_TYPES).length;
  const pct = Math.round((done.size / CHALLENGES.length) * 100);
  let html = `
    <div class="home-modes">
      <div class="home-mode-card sandbox">
        <div class="home-mode-title">${ico('sandbox', 18)} Песочница</div>
        <div class="home-mode-desc">Экспериментальная чашка со свободными настройками субстрата. Доступно видов: <b style="color:#9be564">${unlocked.size} / ${totalTypes}</b>.</div>
        <div class="home-mode-foot">
          <span class="camp-note">${done.size >= CHALLENGES.length ? 'Все виды и пресеты открыты!' : 'Пройдите кампанию, чтобы открыть все виды'}</span>
          <button class="btn primary" id="campSandboxBtn">▶ Играть</button>
        </div>
      </div>
      <div class="home-mode-card campaign">
        <div class="home-mode-title">${ico('trophy', 18)} Кампания (Испытания)</div>
        <div class="home-mode-desc">Пройдено: <b style="color:#ffd166">${done.size} / ${CHALLENGES.length}</b> • Открыто видов: <b style="color:#9be564">${unlocked.size} / ${totalTypes}</b></div>
        <div class="camp-pbar"><div class="camp-pbar-fill" style="width:${pct}%"></div></div>
        <div class="home-mode-foot">
          <span class="camp-note">${done.size >= CHALLENGES.length ? ico('crown', 14) + ' Кампания полностью завершена!' : 'Отдельный субстрат под каждый уровень'}</span>
          <button class="btn" id="campResetBtn" title="Сбросить прогресс">↺ Сброс</button>
        </div>
      </div>
    </div>`;
  for (const chap of CHAPTERS) {
    const items = CHALLENGES.filter(c => c.chapter === chap.id);
    const chapDone = items.filter(c => done.has(c.id)).length;
    html += `<div class="camp-chapter"><div class="camp-chap-hdr"><span>${chap.title}</span><span class="camp-chap-cnt">${chapDone}/${items.length}</span></div><div class="camp-chap-desc">${chap.desc}</div><div class="camp-grid">`;
    for (const ch of items) {
      const isDone = done.has(ch.id), playable = isChallengePlayable(ch), isAct = activeChallenge && activeChallenge.id === ch.id;
      const rName = ch.unlock ? (CELL_TYPES[ch.unlock]?.name.split(' (')[0] || ch.unlock) : null;
      const badge = rName ? `<span class="camp-badge ${isDone ? 'done' : 'reward'}">${isDone ? ico('check', 12) : ico('unlock', 12)} +${rName}</span>` : `<span class="camp-badge star">${ico('star', 12)} Мастерство</span>`;
      html += `
        <div class="camp-card ${isDone ? 'done' : ''} ${!playable ? 'locked' : ''} ${isAct ? 'active' : ''}">
          <div class="camp-card-top"><span class="camp-num">#${ch.id}</span><span class="camp-name">${ch.title}</span>${badge}</div>
          <div class="camp-desc">${ch.desc}</div>
          <div class="camp-foot"><span class="camp-goal">${ico('target', 14)} ${ch.goalText} (лимит: ${ch.spawns})</span>
            <button class="btn ${isAct ? 'active' : (playable ? 'primary' : '')}" data-start-ch="${ch.id}" ${playable ? '' : 'disabled'}>${isAct ? 'Идёт...' : (!playable ? '🔒' : (isDone ? '↻ Повтор' : '▶ Старт'))}</button>
          </div>
        </div>`;
    }
    html += `</div></div>`;
  }
  container.innerHTML = html;
  const sb = container.querySelector('#campSandboxBtn');
  if (sb) sb.onclick = () => handlers.onSandbox();
  const rb = container.querySelector('#campResetBtn');
  if (rb) rb.onclick = () => { if (confirm('Сбросить прогресс кампании и снова закрыть виды клеток?')) { resetCampaignProgress(); handlers.onReset(); } };
  container.querySelectorAll('[data-start-ch]').forEach(btn => {
    btn.onclick = (e) => { e.stopPropagation(); const ch = CHALLENGES.find(c => c.id === +btn.dataset.startCh); if (ch && isChallengePlayable(ch)) handlers.onStart(ch); };
  });
}
