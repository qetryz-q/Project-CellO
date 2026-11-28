import { ico } from './icons.js';
import { CELL_TYPES, env, PRESETS, cloneGenome, getLight } from './config.js?v=1795875229';
import { createWorld, spawnCell, spawnFood, spawnParticle, removeCell, spawnPrimordialSoup } from './genetics.js?v=1795875229';
import { stepWorld } from './physics.js?v=1795875229';
import { renderWorld } from './render.js?v=1795875229';
import { createGuide } from './guide.js?v=1795875229';
import { createEditor } from './editor.js?v=1795875229';
import { tryLoadWasmEngine, renderWasmWorld } from './wasm_bridge.js?v=1795875229';
import { CHALLENGES, renderCampaignUI, isCampaignComplete, checkChallengeProgress, markChallengeCompleted, getLockedTypesInGenome, getBannedTypesInGenome, getUnlockChallengeForType, makeStarterGenome, makeNativeGenome } from './challenges.js?v=1795875229';

const mainCanvas = document.getElementById('sim');
const mainCtx = mainCanvas.getContext('2d');
const pvCanvas = document.getElementById('previewCanvas');
const pvCtx = pvCanvas.getContext('2d');
const graphCanvas = document.getElementById('graph');
const gctx = graphCanvas.getContext('2d');
const drawer = document.getElementById('drawer');

const mainWorld = createWorld(540, 420, 520, false);
let wasmEng = null;
const mainCam = { x: 0, y: 0, zoom: 0.65 };

let activeTab = 'dish';
let dishPaused = false;
let dishAutoFeed = false;
let dishSpeed = 1;
let currentTool = 'spawn';
let selectedCell = null;
let selectedCellId = 0;
let followSelected = false;
let inspectorOpen = false;
let popHistory = [];
let activeGenome = getLockedTypesInGenome(PRESETS[0].genome).length ? makeStarterGenome('phagocyte') : cloneGenome(PRESETS[0].genome, true);
let activeChallenge = null, savedSandboxEnv = null;

const editor = createEditor(() => activeGenome);
const guide = createGuide();

function getDishRadius() { return wasmEng ? wasmEng.radius : mainWorld.radius; }
function getDishMaxCells() { return wasmEng ? wasmEng.maxCells : mainWorld.maxCells; }
function getDishCellCount() { return wasmEng ? wasmEng.getCellCount() : mainWorld.cells.length; }
function getDishFoodCount() { return wasmEng ? wasmEng.getFoodCount() : mainWorld.foods.length; }

function closeDrawer() { drawer.classList.remove('open'); inspectorOpen = false; followSelected = false; }
function updateToolBtns() {
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === currentTool));
}

function switchTab(tab) {
  activeTab = tab;
    document.getElementById('tabDishBtn').classList.toggle('active', tab === 'dish');
  document.getElementById('tabGenomeBtn').classList.toggle('active', tab === 'genome');
  document.getElementById('tabGuideBtn').classList.toggle('active', tab === 'guide');
  document.getElementById('viewCampaign').classList.toggle('active', tab === 'campaign');
  document.getElementById('viewDish').classList.toggle('active', tab === 'dish');
  document.getElementById('viewGenome').classList.toggle('active', tab === 'genome');
  document.getElementById('viewGuide').classList.toggle('active', tab === 'guide');
  const tabsEl = document.getElementById('mainTabs');
  if (tabsEl) tabsEl.style.display = tab === 'campaign' ? 'none' : 'flex';
  const bkEl = document.getElementById('clBackBtn');
  if (bkEl) bkEl.style.visibility = tab === 'campaign' ? 'hidden' : 'visible';
  if (tab === 'campaign') {
    const hdr = document.querySelector('.cl-header'); if (hdr) hdr.classList.remove('in-campaign');
    const tEl = document.querySelector('.cl-title'); if (tEl) tEl.textContent = 'Project CellO • by Qetryz';
  }
  document.getElementById('navDishControls').style.display = tab === 'dish' ? 'flex' : 'none';
  document.getElementById('navGenomeControls').style.display = tab === 'genome' ? 'flex' : 'none';
  if (tab === 'genome') {
    editor.renderUI();
    editor.resetPreview();
  } else if (tab === 'guide') {
    guide.init();
  } else if (tab === 'campaign') {
    refreshCampaignUI();
  }
}

document.getElementById('tabDishBtn').onclick = () => switchTab('dish');
document.getElementById('tabGenomeBtn').onclick = () => switchTab('genome');
document.getElementById('tabGuideBtn').onclick = () => switchTab('guide');

const _bk = document.getElementById('clBackBtn'); if (_bk) _bk.onclick = () => exitChallenge('campaign');

function setChallengeLocks(locked) {
  ['feed', 'mutagen', 'zap'].forEach(t => { const b = document.querySelector(`[data-tool="${t}"]`); if (b) b.classList.toggle('ch-locked', locked); });
  ['openPresets', 'btnDishAutoFeed', 'btnClear'].forEach(id => { const b = document.getElementById(id); if (b) b.classList.toggle('ch-locked', locked); });
  if (locked && ['feed', 'mutagen', 'zap'].includes(currentTool)) { currentTool = 'spawn'; updateToolBtns(); }
}

function updateChallengeHud(prog) {
  const hud = document.getElementById('challengeHud'); if (!hud) return;
  if (!activeChallenge) { hud.style.display = 'none'; return; }
  const { ch, spawnsUsed } = activeChallenge;
  hud.style.display = 'flex';
  document.getElementById('chHudTitle').textContent = `#${ch.id} ${ch.title}`;
  document.getElementById('chHudSpawns').textContent = `Спавны: ${Math.max(0, ch.spawns - spawnsUsed)}/${ch.spawns}`;
  document.getElementById('chHudFill').style.width = (prog ? prog.pct : 0) + '%';
  const gEl = document.getElementById('chHudGoal');
  if (prog && prog.failed) gEl.innerHTML = `<span class="ch-hud-fail">${ico('skull', 13)} Клетки погибли — нажмите ↻ или измените геном</span>`;
  else gEl.textContent = (prog && prog.statusText) ? prog.statusText : ch.goalText;
  document.getElementById('chHudHint').innerHTML = spawnsUsed === 0 ? (ico('hint', 12) + ' ' + ch.hint) : '';
}

function startChallenge(ch) {
  if (!savedSandboxEnv) savedSandboxEnv = { ...env, _radius: getDishRadius() };
  Object.assign(env, ch.env); env.time = 0; dishAutoFeed = false;
  const afBtn = document.getElementById('btnDishAutoFeed'); if (afBtn) afBtn.classList.remove('active');
  const rad = ch.env.radius || 520;
  if (wasmEng) {
    wasmEng.radius = rad; wasmEng.clear(); wasmEng.syncEnv(env);
    for (let i = 0; i < (ch.initFood || 0); i++) wasmEng.spawnFood();
    for (const n of (ch.natives || [])) {
      const ng = makeNativeGenome(n.preset);
      for (let i = 0; i < n.count; i++) { const a = Math.random() * 6.283, d = (0.25 + Math.random() * 0.55) * rad; wasmEng.spawnCell(Math.cos(a)*d, Math.sin(a)*d, ng, 0, Math.random()*6.283, 1.8, 1); }
    }
  } else {
    mainWorld.radius = rad; mainWorld.cells = []; mainWorld.links = []; mainWorld.foods = []; mainWorld.particles = []; mainWorld.chems = []; mainWorld.radZones = []; mainWorld.ticks = 0;
    for (let i = 0; i < (ch.initFood || 0); i++) spawnFood(mainWorld);
    for (const n of (ch.natives || [])) {
      const ng = makeNativeGenome(n.preset);
      for (let i = 0; i < n.count; i++) { const a = Math.random() * 6.283, d = (0.25 + Math.random() * 0.55) * rad; spawnCell(mainWorld, Math.cos(a)*d, Math.sin(a)*d, ng, 0, Math.random()*6.283, 1.8, 1); }
    }
  }
  window.__activeBannedTypes = ch.bannedTypes || [];
  if (getLockedTypesInGenome(activeGenome).length || getBannedTypesInGenome(activeGenome, ch.bannedTypes).length) activeGenome = makeStarterGenome((ch.bannedTypes || []).includes('photocyte') ? 'devorocyte' : (ch.env.foodRate === 0 ? 'photocyte' : 'phagocyte'));
  activeChallenge = { ch, aliveTicks: 0, lastTick: wasmEng ? wasmEng.getTicks() : mainWorld.ticks, spawnsUsed: 0, won: false };
  if (!activeChallenge.nativeIds) activeChallenge.nativeIds = new Set();
  if (wasmEng && wasmEng.collectGenomeIds) wasmEng.collectGenomeIds(activeChallenge.nativeIds);
  else for (const c of mainWorld.cells) activeChallenge.nativeIds.add(c.genome.id);
  selectedCell = null; selectedCellId = 0; popHistory = [];
  mainCam.x = 0; mainCam.y = 0; mainCam.zoom = Math.min(window.innerWidth, window.innerHeight - 90) / (rad * 2.18);
  const hdr = document.querySelector('.cl-header'); if (hdr) hdr.classList.add('in-campaign');
  const tEl = document.querySelector('.cl-title'); if (tEl) tEl.innerHTML = `<span class="cl-camp-pill">${ico('trophy', 13)} УР. #${ch.id}</span> ${ch.title}`;
  setChallengeLocks(true); closeDrawer(); currentTool = 'spawn'; updateToolBtns(); updateChallengeHud(null); switchTab('dish');
}

function exitChallenge(toTab = 'dish') {
  const wasCh = !!activeChallenge;
  activeChallenge = null;
  window.__activeBannedTypes = [];
  if (wasCh) {
    if (wasmEng) wasmEng.clear();
    mainWorld.cells = []; mainWorld.links = []; mainWorld.foods = []; mainWorld.particles = []; mainWorld.chems = []; mainWorld.radZones = [];
  }
  if (savedSandboxEnv) {
    const rad = savedSandboxEnv._radius || 540; delete savedSandboxEnv._radius;
    Object.assign(env, savedSandboxEnv); savedSandboxEnv = null;
    if (wasmEng) { wasmEng.radius = rad; wasmEng.syncEnv(env); } else mainWorld.radius = rad;
  }
  setChallengeLocks(false); updateChallengeHud(null);
  const hdr = document.querySelector('.cl-header'); if (hdr) hdr.classList.remove('in-campaign');
  const tEl = document.querySelector('.cl-title'); if (tEl) tEl.textContent = 'Экспериментальная чашка';
  if (toTab) switchTab(toTab);
}

function showChallengeVictoryModal(ch, res) {
  const modal = document.getElementById('challengeModal'); if (!modal) return;
  document.getElementById('chModTitle').innerHTML = res.campaignDone ? ico('crown', 18) + ' Кампания полностью пройдена!' : `${ico('trophy', 18)} Испытание #${ch.id} пройдено!`;
  let body = `<div>Вы успешно выполнили задачу <b>«${ch.title}»</b> (${ch.goalText}).</div>`;
  if (res.unlockedType) body += `<div class="ch-unlock-box">${ico('unlock', 15)} Открыт новый вид клетки: <b>${CELL_TYPES[res.unlockedType]?.name || res.unlockedType}</b>!<br>Теперь он доступен в Редакторе и Песочнице.</div>`;
  else if (res.campaignDone) body += `<div class="ch-unlock-box">${ico('crown', 15)} Все виды клеток полностью открыты для свободной песочницы!</div>`;
  else body += `<div class="ch-unlock-box">${ico('star', 15)} Испытание мастерства засчитано! Открыт следующий уровень.</div>`;
  document.getElementById('chModBody').innerHTML = body;
  const nextCh = CHALLENGES.find(c => c.id === ch.id + 1), nBtn = document.getElementById('chModNext');
  if (nextCh) { nBtn.textContent = `Уровень #${nextCh.id} →`; nBtn.onclick = () => { modal.style.display = 'none'; startChallenge(nextCh); }; }
  else { nBtn.innerHTML = ico('sandbox', 14) + ' В песочницу'; nBtn.onclick = () => { modal.style.display = 'none'; exitChallenge('dish'); }; }
  document.getElementById('chModList').textContent = 'К выбору уровней';
  document.getElementById('chModList').onclick = () => { modal.style.display = 'none'; exitChallenge('campaign'); };
  modal.style.display = 'flex';
}

function refreshCampaignUI() {
  const el = document.getElementById('campContent'); if (!el) return;
  renderCampaignUI(el, activeChallenge ? activeChallenge.ch : null, {
    onStart: (ch) => startChallenge(ch), onSandbox: () => exitChallenge('dish'),
    onReset: () => { if (activeChallenge) exitChallenge(null); if (getLockedTypesInGenome(activeGenome).length) activeGenome = makeStarterGenome('phagocyte'); refreshCampaignUI(); }
  });
}
document.getElementById('chHudRestart').onclick = () => { if (activeChallenge) startChallenge(activeChallenge.ch); };
document.getElementById('chHudExit').onclick = () => exitChallenge('campaign');
document.getElementById('btnDeploy').onclick = () => {
  activeGenome = cloneGenome(activeGenome, true);
  currentTool = 'spawn';
  updateToolBtns();
  switchTab('dish');
};

// Инструменты чашки
function screenToMainWorld(sx, sy) {
  const rect = mainCanvas.getBoundingClientRect();
  return {
    x: (sx - rect.left - rect.width / 2) / mainCam.zoom + mainCam.x,
    y: (sy - rect.top - rect.height / 2) / mainCam.zoom + mainCam.y
  };
}

function applyMainTool(sx, sy, isDrag = false) {
  const pt = screenToMainWorld(sx, sy);
  if (Math.hypot(pt.x, pt.y) > getDishRadius()) return;
  if (currentTool === 'spawn' && !isDrag) {
    const lkT = getLockedTypesInGenome(activeGenome);
    if (lkT.length) { const uc = getUnlockChallengeForType(lkT[0]); alert(`Вид «${CELL_TYPES[lkT[0]]?.name.split(' (')[0] || lkT[0]}» ещё закрыт! Пройдите испытание #${uc ? uc.id : '?'} в Кампании.`); return; }
    if (activeChallenge) { const banT = getBannedTypesInGenome(activeGenome, activeChallenge.ch.bannedTypes); if (banT.length) { alert(`Вид «${CELL_TYPES[banT[0]]?.name.split(' (')[0] || banT[0]}» запрещён в этом испытании!`); return; } if (activeChallenge.spawnsUsed >= activeChallenge.ch.spawns) return; activeChallenge.spawnsUsed++; updateChallengeHud(null); }
    if (wasmEng) {
      wasmEng.spawnCell(pt.x, pt.y, activeGenome, 0, Math.random() * Math.PI * 2, 1.35, 1);
      wasmEng.spawnParticle(pt.x, pt.y, '#38bdf8', 6);
    } else {
      spawnCell(mainWorld, pt.x, pt.y, activeGenome, 0, Math.random() * Math.PI * 2, 1.35, 1);
      spawnParticle(mainWorld, pt.x, pt.y, '#38bdf8', 6);
    }
  } else if (currentTool === 'feed') {
    for (let i = 0; i < 3; i++) {
      const fx = pt.x + (Math.random() - 0.5) * 30, fy = pt.y + (Math.random() - 0.5) * 30;
      if (wasmEng) wasmEng.spawnFood(fx, fy, 0.6, true);
      else spawnFood(mainWorld, fx, fy, 0.6, true);
    }
  } else if (currentTool === 'mutagen') {
    if (wasmEng) {
      wasmEng.addRadZone(pt.x, pt.y, 65);
    } else {
      if (mainWorld.radZones.length >= 120) mainWorld.radZones.shift();
      mainWorld.radZones.push({ x: pt.x, y: pt.y, r: 65, life: 1.0 });
    }
  } else if (currentTool === 'zap') {
    if (wasmEng) {
      wasmEng.zapAt(pt.x, pt.y, 22);
    } else {
      for (let i = mainWorld.cells.length - 1; i >= 0; i--) {
        const c = mainWorld.cells[i];
        if ((c.x - pt.x) ** 2 + (c.y - pt.y) ** 2 < (c.r + 22) ** 2) {
          spawnParticle(mainWorld, c.x, c.y, '#f43f5e', 6);
          removeCell(mainWorld, c);
          mainWorld.cells.splice(i, 1);
        }
      }
    }
  } else if (currentTool === 'inspect' && !isDrag) {
    if (wasmEng) {
      const found = wasmEng.inspectAt(pt.x, pt.y);
      selectedCell = found;
      selectedCellId = found ? found.id : 0;
      if (found) openInspector(found);
    } else {
      let found = null, best = 40 * 40;
      for (const c of mainWorld.cells) {
        const d2 = (c.x - pt.x) ** 2 + (c.y - pt.y) ** 2;
        if (d2 < Math.max(best, (c.r + 14) ** 2)) { best = d2; found = c; }
      }
      selectedCell = found;
      selectedCellId = found ? found.id : 0;
      if (found) openInspector(found);
    }
  }
}

let mPtrs = new Map(), mPinch = null, mMid = null, mDragging = false, mPanning = false, mPanLast = null;
window.__spaceDown = false;
const keysDown = new Set();
mainCanvas.addEventListener('contextmenu', e => e.preventDefault());
mainCanvas.addEventListener('pointerdown', e => {
  mainCanvas.setPointerCapture(e.pointerId);
  mPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mPtrs.size === 1 && (e.button === 1 || e.button === 2 || window.__spaceDown || currentTool === 'pan')) {
    mPanning = true; mPanLast = { x: e.clientX, y: e.clientY }; mainCanvas.style.cursor = 'grabbing';
    return;
  }
  if (mPtrs.size === 1) { mDragging = true; applyMainTool(e.clientX, e.clientY, false); }
  else if (mPtrs.size === 2) {
    mDragging = false; mPanning = false;
    const pts = [...mPtrs.values()];
    mPinch = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    mMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  }
});
mainCanvas.addEventListener('pointermove', e => {
  if (!mPtrs.has(e.pointerId)) return;
  mPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mPanning && mPanLast && mPtrs.size === 1) {
    if (followSelected) { followSelected = false; document.getElementById('btnFollowC')?.classList.remove('active'); }
    mainCam.x -= (e.clientX - mPanLast.x) / mainCam.zoom;
    mainCam.y -= (e.clientY - mPanLast.y) / mainCam.zoom;
    mPanLast = { x: e.clientX, y: e.clientY };
  } else if (mPtrs.size === 1 && mDragging) {
    if (currentTool === 'feed' || currentTool === 'mutagen' || currentTool === 'zap') applyMainTool(e.clientX, e.clientY, true);
  } else if (mPtrs.size === 2 && mPinch && mMid) {
    const pts = [...mPtrs.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    mainCam.zoom = Math.max(0.06, Math.min(3.5, mainCam.zoom * (dist / mPinch)));
    mainCam.x -= (mid.x - mMid.x) / mainCam.zoom;
    mainCam.y -= (mid.y - mMid.y) / mainCam.zoom;
    mPinch = dist; mMid = mid;
  }
});
mainCanvas.addEventListener('pointerup', e => {
  mPtrs.delete(e.pointerId);
  if (mPtrs.size < 2) { mPinch = null; mMid = null; }
  if (mPtrs.size === 0) { mDragging = false; mPanning = false; mPanLast = null; mainCanvas.style.cursor = ''; }
});
mainCanvas.addEventListener('wheel', e => {
  e.preventDefault();
  const rect = mainCanvas.getBoundingClientRect();
  const sx = e.clientX - rect.left - rect.width / 2, sy = e.clientY - rect.top - rect.height / 2;
  const wx = sx / mainCam.zoom + mainCam.x, wy = sy / mainCam.zoom + mainCam.y;
  mainCam.zoom = Math.max(0.06, Math.min(3.5, mainCam.zoom * (e.deltaY < 0 ? 1.15 : 0.87)));
  mainCam.x = wx - sx / mainCam.zoom; mainCam.y = wy - sy / mainCam.zoom;
}, { passive: false });

function openPresets() {
  if (activeChallenge) return;
  drawer.innerHTML = `
    <div class="drawer-header"><h3>${ico('sandbox', 16)} Пресеты Project CellO</h3><button class="close-btn" id="closeD">×</button></div>
    ${PRESETS.map((p, idx) => {
      const soupLk = p.isSoup && !isCampaignComplete(), lk = p.isSoup ? [] : getLockedTypesInGenome(p.genome), isLk = soupLk || lk.length > 0;
      return `<div class="preset-card ${isLk ? 'locked' : ''}" data-pi="${idx}" data-locked="${isLk ? '1' : ''}">
        <div><div class="preset-title">${isLk ? ico('lock', 13) + ' ' : ''}${p.name}</div><div class="preset-desc">${isLk ? (soupLk ? 'Откроется после прохождения всей кампании' : ('Нужно открыть: ' + lk.map(t => CELL_TYPES[t]?.short || t).join(', '))) : p.desc}</div></div>
        <span class="badge">${isLk ? 'Закрыто' : 'Выбрать'}</span></div>`;
    }).join('')}
  `;
  drawer.classList.add('open');
  document.getElementById('closeD').onclick = closeDrawer;
  drawer.querySelectorAll('.preset-card').forEach(card => {
    card.onclick = () => {
      if (card.dataset.locked) return;
      const p = PRESETS[+card.dataset.pi];
      if (p.isSoup) {
        if (wasmEng) wasmEng.spawnPrimordialSoup();
        else spawnPrimordialSoup(mainWorld);
        closeDrawer();
      } else {
        activeGenome = cloneGenome(p.genome, true);
        currentTool = 'spawn'; updateToolBtns();
        closeDrawer();
      }
    };
  });
}

function openEnv() {
  const curRadius = getDishRadius();
  const curMaxCells = getDishMaxCells();
  drawer.innerHTML = `
    <div class="drawer-header"><h3>${ico('globe', 16)} Среда чашки ${activeChallenge ? ico('lock', 14) : ''}</h3><button class="close-btn" id="closeD">×</button></div>
    ${activeChallenge ? `<div class="env-locked-banner">${ico('lock', 14)} В испытании настройки субстрата заблокированы (только просмотр)</div>` : ''}
    <div class="field">
      <label>Режим мутации</label>
      <select id="eMutMode">
        <option value="smart" ${env.mutationMode === 'smart' ? 'selected' : ''}>🧠 Умная (рабочие виды)</option>
        <option value="random" ${env.mutationMode === 'random' ? 'selected' : ''}>🎲 Обычная (рандом)</option>
        <option value="off" ${env.mutationMode === 'off' ? 'selected' : ''}>🚫 Выключена</option>
      </select>
    </div>
    <div class="field" id="eMutWrap" style="${env.mutationMode === 'off' ? 'opacity:0.4;pointer-events:none;' : ''}"><label>Шанс мутации <span id="vMut">${Math.round(env.mutationRate * 100)}%</span></label><input type="range" id="eMut" min="0" max="0.8" step="0.02" value="${env.mutationRate}"></div>
    <div class="field"><label>Приток еды <span id="vFood">${Math.round(env.foodRate * 100)}%</span></label><input type="range" id="eFood" min="0" max="1.0" step="0.05" value="${env.foodRate}"></div>
    <div class="field"><label>Питательность еды <span id="vFoodNut">${(env.foodNutrition ?? 1).toFixed(1)}x</span></label><input type="range" id="eFoodNut" min="0.3" max="5.0" step="0.1" value="${env.foodNutrition ?? 1}"></div>
    <div class="field"><label>Стиль освещения</label><select id="eLightStyle">
      <option value="rim" ${(env.lightStyle || 'rim') === 'rim' ? 'selected' : ''}>🌗 С края (как в Cell Lab)</option>
      <option value="gradient" ${env.lightStyle === 'gradient' ? 'selected' : ''}>🌅 Градиент глубины</option>
      <option value="uniform" ${env.lightStyle === 'uniform' ? 'selected' : ''}>☀️ Равномерный</option>
    </select></div>
    <div class="field"><label>Яркость света <span id="vLight">${Math.round(env.lightBase * 100)}%</span></label><input type="range" id="eLight" min="0.05" max="1.8" step="0.05" value="${env.lightBase}"></div>
    <div class="field"><label>Дальность света <span id="vLightRng">${(env.lightRange ?? 0.85).toFixed(2)}</span></label><input type="range" id="eLightRng" min="0.25" max="1.6" step="0.05" value="${env.lightRange ?? 0.85}"></div>
    <div class="field"><label>Угол света <span id="vLightAng">${Math.round(env.lightAngle ?? -90)}°</span></label><input type="range" id="eLightAng" min="-180" max="180" step="10" value="${env.lightAngle ?? -90}"></div>
    <div class="toggle-row"><span>Вращение света (солнце)</span><input type="checkbox" id="eLightRot" ${env.lightRotate ? 'checked' : ''} style="transform:scale(1.3)"></div>
    <div class="field"><label>Скорость вращения <span id="vLightSpd">${(env.lightRotSpeed ?? 0.35).toFixed(2)}</span></label><input type="range" id="eLightSpd" min="0.05" max="2.0" step="0.05" value="${env.lightRotSpeed ?? 0.35}"></div>
    <div class="toggle-row"><span>Смена дня и ночи</span><input type="checkbox" id="eDay" ${env.dayNight ? 'checked' : ''} style="transform:scale(1.3)"></div>
    <div class="field"><label>Вязкость среды <span id="vVisc">${(env.viscosity ?? 0.94).toFixed(2)}</span></label><input type="range" id="eVisc" min="0.80" max="0.99" step="0.01" value="${env.viscosity ?? 0.94}"></div>
    <div class="field"><label>Гравитация <span id="vGrav">${env.gravity.toFixed(2)}</span></label><input type="range" id="eGrav" min="0" max="0.12" step="0.01" value="${env.gravity}"></div>
    <div class="field">
      <label>Размер колбы</label>
      <select id="eRadius">
        <option value="540" ${curRadius === 540 ? 'selected' : ''}>🧪 Обычная (540)</option>
        <option value="900" ${curRadius === 900 ? 'selected' : ''}>⚗️ Большая (900)</option>
        <option value="1400" ${curRadius === 1400 ? 'selected' : ''}>🫧 Огромная (1400)</option>
        <option value="2000" ${curRadius === 2000 ? 'selected' : ''}>🌊 Гигантская (2000)</option>
      </select>
    </div>
    <div class="field"><label>Макс. клеток <span id="vMaxCells">${curMaxCells}</span></label><input type="range" id="eMaxCells" min="100" max="10000" step="100" value="${curMaxCells}"></div>
  `;
  drawer.classList.add('open');
  document.getElementById('closeD').onclick = closeDrawer;
  if (activeChallenge) {
    drawer.querySelectorAll('input, select, button:not(#closeD)').forEach(el => { el.disabled = true; });
    drawer.querySelectorAll('.field, .toggle-row').forEach(el => { el.classList.add('env-locked-body'); });
    return;
  }
  document.getElementById('eMutMode').onchange = e => {
    env.mutationMode = e.target.value;
    const wrap = document.getElementById('eMutWrap');
    if (wrap) {
      wrap.style.opacity = env.mutationMode === 'off' ? '0.4' : '1';
      wrap.style.pointerEvents = env.mutationMode === 'off' ? 'none' : 'auto';
    }
  };
  document.getElementById('eMut').oninput = e => { env.mutationRate = +e.target.value; document.getElementById('vMut').textContent = Math.round(env.mutationRate * 100) + '%'; };
  document.getElementById('eFood').oninput = e => { env.foodRate = +e.target.value; document.getElementById('vFood').textContent = Math.round(env.foodRate * 100) + '%'; };
  document.getElementById('eFoodNut').oninput = e => { env.foodNutrition = +e.target.value; document.getElementById('vFoodNut').textContent = env.foodNutrition.toFixed(1) + 'x'; };
  document.getElementById('eLight').oninput = e => { env.lightBase = +e.target.value; document.getElementById('vLight').textContent = Math.round(env.lightBase * 100) + '%'; };
  document.getElementById('eDay').onchange = e => env.dayNight = e.target.checked;
  document.getElementById('eLightStyle').onchange = e => env.lightStyle = e.target.value;
  document.getElementById('eLightRng').oninput = e => { env.lightRange = +e.target.value; document.getElementById('vLightRng').textContent = env.lightRange.toFixed(2); };
  document.getElementById('eLightAng').oninput = e => { env.lightAngle = +e.target.value; document.getElementById('vLightAng').textContent = Math.round(env.lightAngle) + '°'; };
  document.getElementById('eLightRot').onchange = e => env.lightRotate = e.target.checked;
  document.getElementById('eLightSpd').oninput = e => { env.lightRotSpeed = +e.target.value; document.getElementById('vLightSpd').textContent = env.lightRotSpeed.toFixed(2); };
  document.getElementById('eVisc').oninput = e => { env.viscosity = +e.target.value; document.getElementById('vVisc').textContent = env.viscosity.toFixed(2); };
  document.getElementById('eGrav').oninput = e => { env.gravity = +e.target.value; document.getElementById('vGrav').textContent = env.gravity.toFixed(2); };
  document.getElementById('eRadius').onchange = e => {
    const r = +e.target.value;
    env.dishRadius = r;
    const mf = Math.min(4500, Math.round(520 * (r / 540) ** 1.45));
    mainWorld.radius = r; mainWorld.maxFood = mf;
    if (wasmEng) { wasmEng.radius = r; wasmEng.maxFood = mf; wasmEng.syncEnv(env); }
    mainCam.zoom = Math.min(mainCanvas.clientWidth, mainCanvas.clientHeight) / (r * 2.15);
    mainCam.x = 0; mainCam.y = 0;
  };
  document.getElementById('eMaxCells').oninput = e => {
    const mc = +e.target.value;
    env.maxCells = mc;
    mainWorld.maxCells = mc;
    if (wasmEng) { wasmEng.maxCells = mc; wasmEng.syncEnv(env); }
    document.getElementById('vMaxCells').textContent = mc;
  };
}

function openInspector(c) {
  inspectorOpen = true;
  drawer.innerHTML = `
    <div class="drawer-header" style="margin-bottom:6px;padding-bottom:4px;">
      <h3 style="font-size:13px;">${ico('inspect', 14)} #${c.id} · ${c.genome.name} <span style="color:var(--muted);font-weight:400;">(ID ${c.genome.id})</span></h3>
      <button class="close-btn" id="closeD">×</button>
    </div>
    <div id="inspLive" style="font-size:11px;line-height:1.45;margin-bottom:7px;"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;">
      <button class="btn ${followSelected ? 'active' : ''}" id="btnFollowC" style="justify-content:center;padding:5px 4px;font-size:11px;">${ico('target', 13)} Следить</button>
      <button class="btn" id="btnCloneG" style="justify-content:center;padding:5px 4px;font-size:11px;">${ico('dna', 13)} Спавн</button>
      <button class="btn primary" id="btnEditG" style="justify-content:center;padding:5px 4px;font-size:11px;">${ico('gear', 13)} Редактор</button>
    </div>
  `;
  drawer.classList.add('open');
  updateInspectorLive(c);
  document.getElementById('closeD').onclick = closeDrawer;
  document.getElementById('btnFollowC').onclick = e => {
    followSelected = !followSelected;
    e.currentTarget.classList.toggle('active', followSelected);
  };
  document.getElementById('btnCloneG').onclick = () => {
    activeGenome = cloneGenome(c.genome, true);
    activeGenome.name = 'Клон Gen' + c.generation;
    currentTool = 'spawn'; updateToolBtns(); closeDrawer();
  };
  document.getElementById('btnEditG').onclick = () => {
    activeGenome = cloneGenome(c.genome, true);
    activeGenome.name = 'Мутант Gen' + c.generation;
    editor.setEditingMode(c.modeIdx);
    closeDrawer(); switchTab('genome');
  };
}

function updateInspectorLive(live) {
  const el = document.getElementById('inspLive');
  if (!el) return;
  if (!live || !selectedCell) {
    el.innerHTML = '<div style="color:#fb7185;">💀 Клетка погибла или поделилась</div>';
    return;
  }
  const m = selectedCell.genome.modes[live.modeIdx] || selectedCell.genome.modes[0];
  const linksN = live.linkCount ?? live.links?.length ?? 0;
  const sigStr = live.signals.map((v, i) => `S${i + 1}:${v.toFixed(1)}`).join(' ');
  const extra = m.type === 'keratinocyte'
    ? ` | Броня: <b>${Math.round((live.armor ?? live._armor ?? 1) * 100)}%</b>`
    : (m.type === 'sporocyte' ? ` | <b>${(live.dormant ?? live._dormant) ? 'Спячка' : 'Активна'}</b>` : '');
  el.innerHTML = `
    <div><b>M${live.modeIdx + 1}</b> ${CELL_TYPES[m.type].short} · Gen <b>${live.generation}</b> · Связей: <b>${linksN}</b> · Возр: <b>${live.age ?? 0}</b></div>
    <div>Энергия: <b>${live.energy.toFixed(2)} / ${m.splitMass.toFixed(2)}</b> (Пр.${m.nutrientPriority.toFixed(1)})${extra}</div>
    <div style="color:var(--muted);font-size:10px;">${sigStr}</div>
  `;
}

document.querySelectorAll('[data-tool]').forEach(b => {
  b.onclick = () => { currentTool = b.dataset.tool; updateToolBtns(); closeDrawer(); };
});
document.getElementById('openPresets').onclick = openPresets;
document.getElementById('openEnv').onclick = openEnv;
document.getElementById('btnDishAutoFeed').onclick = e => { if (activeChallenge) return; dishAutoFeed = !dishAutoFeed; e.target.classList.toggle('active', dishAutoFeed); };
document.getElementById('btnClear').onclick = () => { if (activeChallenge) return;
  if (wasmEng) wasmEng.clear();
  mainWorld.cells = []; mainWorld.links = []; mainWorld.foods = [];
  mainWorld.radZones = []; mainWorld.chems = []; mainWorld.ticks = 0; resetDishDeaths(); selectedCell = null; selectedCellId = 0; popHistory = [];
};
document.getElementById('btnPause').onclick = e => { dishPaused = !dishPaused; e.target.textContent = dishPaused ? '▶' : '⏸'; };
const DISH_SPEEDS = [1, 2, 4, 8, 16, 64, 250, 9999];
let dishSpeedIdx = 0;
document.getElementById('btnSpeed').onclick = e => {
  dishSpeedIdx = (dishSpeedIdx + 1) % DISH_SPEEDS.length;
  dishSpeed = DISH_SPEEDS[dishSpeedIdx];
  e.target.textContent = dishSpeed >= 9999 ? 'CPU MAX ⚡' : (dishSpeed + 'x');
  e.target.classList.toggle('active', dishSpeed >= 8);
};
document.getElementById('btnResetView').onclick = () => {
  mainCam.x = 0; mainCam.y = 0;
  mainCam.zoom = Math.min(mainCanvas.clientWidth, mainCanvas.clientHeight) / (getDishRadius() * 2.15);
};

// Адаптивный цикл 60 TPS с турбо-бюджетом процессора
let frame = 0, lastTime = performance.now(), acc = 0;
let tpsAccum = 0, tpsLastMark = performance.now(), currentTps = 60;
const STEP_MS = 1000 / 60;

document.addEventListener('visibilitychange', () => {
  lastTime = performance.now();
  acc = 0;
});

function loop(now = performance.now()) {
  frame++;
  const rawDt = now - lastTime;
  lastTime = now;
  const dt = rawDt > 1000 ? STEP_MS : Math.min(100, Math.max(0, rawDt));
  acc += dt;
  let ticksToRun = 0;
  while (acc >= STEP_MS && ticksToRun < 4) { acc -= STEP_MS; ticksToRun++; }

  if (!wasmEng && selectedCell && !mainWorld.cells.includes(selectedCell)) {
    selectedCell = null; selectedCellId = 0;
  }

  if (activeTab === 'dish') {
    const camSpd = 12 / mainCam.zoom;
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) mainCam.y -= camSpd;
    if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) mainCam.y += camSpd;
    if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) mainCam.x -= camSpd;
    if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) mainCam.x += camSpd;

    if (!dishPaused && ticksToRun > 0) {
      if (dishAutoFeed) {
        const maxF = wasmEng ? wasmEng.maxFood : mainWorld.maxFood;
        if (getDishFoodCount() < maxF * 0.85) {
          for (let af = 0; af < 4; af++) {
            if (wasmEng) wasmEng.spawnFood();
            else spawnFood(mainWorld);
          }
        }
      }
      const targetSteps = dishSpeed >= 9999 ? 4000 : (ticksToRun * dishSpeed);
      const budgetMs = dishSpeed >= 9999 ? 58 : (dishSpeed >= 64 ? 36 : (dishSpeed >= 8 ? 22 : 14));
      const turbo = dishSpeed >= 8;
      const tStart = performance.now();
      let done = 0;

      if (wasmEng) {
        const batch = dishSpeed >= 64 ? 16 : (dishSpeed >= 8 ? 4 : 1);
        while (done < targetSteps) {
          const chunk = Math.min(batch, targetSteps - done);
          wasmEng.step(chunk, turbo, env);
          done += chunk;
          if ((performance.now() - tStart) >= budgetMs) break;
        }
      } else {
        while (done < targetSteps) {
          env.time += 0.004;
          stepWorld(mainWorld, env, turbo);
          done++;
          if ((done & 3) === 0 && (performance.now() - tStart) >= budgetMs) break;
        }
      }
      tpsAccum += done;
    }

    if (selectedCell && (followSelected || (inspectorOpen && frame % 5 === 0))) {
      const live = wasmEng
        ? wasmEng.getCellStateById(selectedCellId)
        : (mainWorld.cells.includes(selectedCell) ? selectedCell : null);
      if (live) {
        if (followSelected) {
          mainCam.x += (live.x - mainCam.x) * 0.18;
          mainCam.y += (live.y - mainCam.y) * 0.18;
        }
        if (inspectorOpen && frame % 5 === 0) updateInspectorLive(live);
      } else {
        if (followSelected) { followSelected = false; document.getElementById('btnFollowC')?.classList.remove('active'); }
        if (inspectorOpen) updateInspectorLive(null);
      }
    }
    const skipRender = !dishPaused && ((dishSpeed >= 9999 && (frame % 4 !== 0)) || (dishSpeed >= 64 && dishSpeed < 9999 && (frame % 2 !== 0)));
    if (!skipRender) {
      if (wasmEng) {
        renderWasmWorld(mainCanvas, mainCtx, wasmEng, mainCam, env, { selectedCellId, paused: dishPaused, speed: dishSpeed });
      } else {
        renderWorld(mainCanvas, mainCtx, mainWorld, mainCam, env, { showLabels: false, selectedCell, paused: dishPaused, speed: dishSpeed });
      }
    }

    const elapsedTps = now - tpsLastMark;
    if (elapsedTps >= 350) {
      currentTps = Math.round((tpsAccum * 1000) / elapsedTps);
      tpsAccum = 0;
      tpsLastMark = now;
      const tpsEl = document.getElementById('stTps');
      if (tpsEl) tpsEl.textContent = (dishPaused ? 0 : currentTps) + ' TPS';
    }

    if (frame % 15 === 0) {
      const cCount = getDishCellCount();
      document.getElementById('stCells').textContent = cCount;
      document.getElementById('stFood').textContent = getDishFoodCount();
      let maxGen = 1;
      if (wasmEng) {
        maxGen = wasmEng.getMaxGeneration();
      } else {
        for (let i = 0; i < mainWorld.cells.length; i++) if (mainWorld.cells[i].generation > maxGen) maxGen = mainWorld.cells[i].generation;
      }
      document.getElementById('stGen').textContent = maxGen;
      document.getElementById('stLight').textContent = Math.round(getLight(env) * 100) + '%';
      if (activeChallenge && !activeChallenge.won) {
        let pStats;
        const natIds = activeChallenge.nativeIds;
        if (activeChallenge.spawnsUsed === 0) {
          pStats = { cells: 0, byType: {}, maxGen: 0 };
        } else if (wasmEng) {
          pStats = wasmEng.getPlayerStats(natIds);
        } else {
          const byType = {}; let pCells = 0, pMaxGen = 0;
          for (const c of mainWorld.cells) {
            if (c.genome.id >= 900000) continue;
            pCells++; if (c.generation > pMaxGen) pMaxGen = c.generation;
            const t = (c.genome.modes[c.modeIdx] || c.genome.modes[0]).type;
            byType[t] = (byType[t] || 0) + 1;
          }
          pStats = { cells: pCells, byType, maxGen: pMaxGen };
        }
        const curT = wasmEng ? wasmEng.getTicks() : mainWorld.ticks;
        const dtTicks = Math.max(0, curT - activeChallenge.lastTick);
        activeChallenge.lastTick = curT;
        if (activeChallenge.spawnsUsed > 0 && pStats.cells > 0) activeChallenge.aliveTicks += dtTicks;
        const prog = checkChallengeProgress(activeChallenge.ch, pStats, activeChallenge.spawnsUsed, activeChallenge.aliveTicks);
        updateChallengeHud(prog);
        if (prog.won) { activeChallenge.won = true; showChallengeVictoryModal(activeChallenge.ch, markChallengeCompleted(activeChallenge.ch.id)); }
      }

      popHistory.push(cCount);
      if (popHistory.length > 60) popHistory.shift();
      gctx.clearRect(0, 0, 116, 24);
      if (popHistory.length > 1) {
        gctx.strokeStyle = '#76c92e'; gctx.lineWidth = 1.5; gctx.beginPath();
        const maxP = Math.max(20, ...popHistory);
        popHistory.forEach((v, i) => {
          const x = (i / 59) * 116, y = 22 - (v / maxP) * 18;
          if (i === 0) gctx.moveTo(x, y); else gctx.lineTo(x, y);
        });
        gctx.stroke();
      }
    }
  } else if (activeTab === 'genome') {
    const st = editor.getState();
    if (st.pvMode === 'scheme') {
      editor.tickSchemeAnim();
      renderWorld(pvCanvas, pvCtx, editor.schemeWorld, editor.pvCam, { lightBase: 1, dayNight: false, time: 0 }, {
        showLabels: st.pvShowLabels, highlightMode: st.editingModeIdx, noDeathAnim: true
      });
      if (frame % 6 === 0) {
        document.getElementById('pvCells').textContent = editor.schemeWorld.cells.length;
        document.getElementById('pvTicks').textContent = 't=' + st.pvStep.toFixed(1);
      }
    } else {
      const pvEnv = editor.getPreviewEnv();
      if (!st.pvPaused && ticksToRun > 0) {
        const targetSteps = ticksToRun * st.pvSpeed;
        const turbo = st.pvSpeed >= 8;
        const tStart = performance.now();
        let done = 0;
        while (done < targetSteps) {
          stepWorld(editor.pvWorld, pvEnv, turbo);
          done++;
          if (done > 0 && (performance.now() - tStart) >= 16) break;
        }
      }
      if (st.pvFollow && editor.pvWorld.cells.length > 0) {
        let sx = 0, sy = 0;
        for (const c of editor.pvWorld.cells) { sx += c.x; sy += c.y; }
        editor.pvCam.x += (sx / editor.pvWorld.cells.length - editor.pvCam.x) * 0.1;
        editor.pvCam.y += (sy / editor.pvWorld.cells.length - editor.pvCam.y) * 0.1;
      }
      renderWorld(pvCanvas, pvCtx, editor.pvWorld, editor.pvCam, pvEnv, {
        showLabels: st.pvShowLabels, highlightMode: st.editingModeIdx
      });
      if (frame % 8 === 0) {
        document.getElementById('pvCells').textContent = editor.pvWorld.cells.length;
        document.getElementById('pvTicks').textContent = 'Тик ' + editor.pvWorld.ticks;
      }
    }
  } else if (activeTab === 'guide') {
    guide.tick(now);
  }
  requestAnimationFrame(loop);
}

function seedInitialDish() {
  if (wasmEng) {
    wasmEng.syncEnv(env);
    for (let i = 0; i < 120; i++) wasmEng.spawnFood();
    for (let i = 0; i < 4; i++) {
      wasmEng.spawnCell((Math.random() - 0.5) * 220, (Math.random() - 0.5) * 220, PRESETS[1].genome, 0, Math.random() * Math.PI * 2, 1.4, 1);
    }
    for (let i = 0; i < 3; i++) {
      wasmEng.spawnCell((Math.random() - 0.5) * 260, (Math.random() - 0.5) * 260, PRESETS[2].genome, 0, Math.random() * Math.PI * 2, 1.4, 1);
    }
  } else {
    for (let i = 0; i < 120; i++) spawnFood(mainWorld);
    for (let i = 0; i < 4; i++) {
      spawnCell(mainWorld, (Math.random() - 0.5) * 220, (Math.random() - 0.5) * 220, PRESETS[1].genome, 0, Math.random() * Math.PI * 2, 1.4, 1);
    }
    for (let i = 0; i < 3; i++) {
      spawnCell(mainWorld, (Math.random() - 0.5) * 260, (Math.random() - 0.5) * 260, PRESETS[2].genome, 0, Math.random() * Math.PI * 2, 1.4, 1);
    }
  }
}

async function boot() {
  mainCam.zoom = Math.min(window.innerWidth, window.innerHeight - 46) / (mainWorld.radius * 2.15);
  wasmEng = await tryLoadWasmEngine();
  const engEl = document.getElementById('stEngine');
  if (engEl) {
    engEl.innerHTML = wasmEng ? ico('bolt', 13) + ' Zig WASM' : 'JS';
    engEl.style.color = wasmEng ? '#ffa000' : '#94a3b8';
  }
  seedInitialDish();
  switchTab('campaign');
  loop();
}
boot();

window.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  keysDown.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); window.__spaceDown = true; }
  if (e.code === 'KeyR' && activeTab === 'dish') document.getElementById('btnResetView')?.click();
  if (e.code === 'Equal' || e.code === 'NumpadAdd') mainCam.zoom = Math.min(3.5, mainCam.zoom * 1.18);
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') mainCam.zoom = Math.max(0.06, mainCam.zoom * 0.85);
  const toolMap = { Digit1: 'pan', Digit2: 'spawn', Digit3: 'inspect', Digit4: 'feed', Digit5: 'mutagen', Digit6: 'zap' };
  if (toolMap[e.code]) { currentTool = toolMap[e.code]; updateToolBtns(); closeDrawer(); }
});
window.addEventListener('keyup', e => {
  keysDown.delete(e.code);
  if (e.code === 'Space') {
    window.__spaceDown = false;
    if (!mPanning && activeTab === 'dish') document.getElementById('btnPause')?.click();
  }
});

// Cell Lab header/tab shortcuts
const openSubstrate = () => {
  if (activeTab !== 'dish') switchTab('dish');
  openEnv();
};
document.getElementById('tabSubBtn')?.addEventListener('click', openSubstrate);
document.getElementById('btnQuickEnv')?.addEventListener('click', openSubstrate);
document.getElementById('btnQuickEnvG')?.addEventListener('click', openSubstrate);

