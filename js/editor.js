import { isTypeUnlocked, getUnlockChallengeForType, getLockedTypesInGenome } from './challenges.js?v=1795817314';
import { MODE_COUNT, CELL_TYPES, SIGNAL_NAMES, env, makeMode, padModes, genGenomeId, cloneGenome } from './config.js?v=1795817314';
import { createWorld, spawnCell, spawnFood, buildSchematic, buildSchematicAnimated } from './genetics.js?v=1795817314';

export function createEditor(getGenome) {
  const pvWorld = createWorld(260, 120, 160, true);
  const schemeWorld = createWorld(240, 64, 0, true);
  const pvCam = { x: 0, y: 0, zoom: 1.55 };

  let editingModeIdx = 0;
  let pvMode = 'physics';
  let pvStep = 2.0;
  let pvSchemePlaying = false;
  let showSavedList = false;
  const STORAGE_KEY = 'cell_lab_saved_genomes_v1';

  function loadSavedGenomes() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
  }
  function saveGenomesList(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch {}
  }
  function createDefaultGenome() {
    return {
      id: genGenomeId(),
      name: 'Новый вид',
      modes: padModes([
        makeMode('phagocyte', 145, 1.45, 0, 0, 0, false, { keepAdhesin1: false, keepAdhesin2: false })
      ])
    };
  }
  let pvPaused = false;
  let pvSpeed = 3;
  let pvCond = 'real';
  let pvShowLabels = true;
  let pvFollow = true;
  let pvAutoFeed = false;

  function getPreviewEnv() {
    if (pvCond === 'broth') return { foodRate: 0.85, viscosity: env.viscosity, lightBase: 1.25, dayNight: false, mutationRate: 0, gravity: 0, time: 0 };
    if (pvCond === 'scarce') return { foodRate: 0.14, viscosity: env.viscosity, lightBase: 0.85, dayNight: true, mutationRate: 0, gravity: env.gravity, time: pvWorld.ticks * 0.005 };
    return { ...env, mutationRate: 0 };
  }

  function rebuildScheme() {
    buildSchematicAnimated(schemeWorld, getGenome(), pvStep);
    pvCam.x = 0; pvCam.y = 0;
    const lbl = document.getElementById('pvStepLabel');
    if (lbl) lbl.textContent = 't=' + pvStep.toFixed(1);
    const sl = document.getElementById('pvTimeSlider');
    if (sl && pvSchemePlaying) sl.value = pvStep.toFixed(2);
  }

  function resetPreview() {
    pvWorld.cells = []; pvWorld.links = []; pvWorld.foods = [];
    pvWorld.particles = []; pvWorld.chems = []; pvWorld.ticks = 0; pvWorld.nextCellId = 1;
    const initFood = pvCond === 'broth' ? 75 : (pvCond === 'scarce' ? 14 : 38);
    for (let i = 0; i < initFood; i++) spawnFood(pvWorld);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spawnFood(pvWorld, Math.cos(a) * 28, Math.sin(a) * 28, 0.6);
    }
    spawnCell(pvWorld, 0, 0, getGenome(), 0, -Math.PI / 2, 1.35, 1);
    pvCam.x = 0; pvCam.y = 0;
    rebuildScheme();
  }

  function sigOptions(sel) {
    return SIGNAL_NAMES.map((n, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${n}</option>`).join('');
  }

  function renderSpecialCard(m) {
    if (m.type === 'flagellocyte') {
      const ch2 = m.sigIn2 ?? m.sigIn ?? 0;
      return `
        <div class="card">
          <div class="card-title">Механика: Жгутоцит (раздельные каналы)</div>
          <div class="field">
            <label>Базовая тяга <span id="vSwim">${m.swimForce.toFixed(2)}</span></label>
            <input type="range" id="edSwim" min="0" max="0.55" step="0.02" value="${m.swimForce}">
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал тяги</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Реакция тяги <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал поворота</label><select id="edSigIn2">${sigOptions(ch2)}</select></div>
            <div class="field"><label>Поворот (руль) <span id="vSigM2">${(m.sigMult2 || 0).toFixed(1)}</span></label>
              <input type="range" id="edSigM2" min="-2" max="2" step="0.1" value="${m.sigMult2 || 0}"></div>
          </div>
        </div>`;
    }
    if (m.type === 'stereocyte' || m.type === 'senseocyte') {
      return `
        <div class="card">
          <div class="card-title">Механика: ${m.type === 'stereocyte' ? 'Стереоцит (Л/П)' : 'Сенсоцит'}</div>
          <div class="grid-2">
            <div class="field">
              <label>Что ищет</label>
              <select id="edTarget">
                <option value="food" ${m.senseTarget === 'food' ? 'selected' : ''}>Еда / Феромон</option>
                <option value="cell" ${m.senseTarget === 'cell' ? 'selected' : ''}>Чужие клетки</option>
                <option value="light" ${m.senseTarget === 'light' ? 'selected' : ''}>Свет</option>
              </select>
            </div>
            <div class="field"><label>Выходной сигнал</label><select id="edSigOut">${sigOptions(m.sigOut)}</select></div>
          </div>
        </div>`;
    }
    if (m.type === 'myocyte') {
      const chC = m.sigInContract ?? m.sigIn ?? 0, chT = m.sigInTurn ?? m.sigIn ?? 0, chL = m.sigInLift ?? m.sigIn ?? 0;
      return `
        <div class="card">
          <div class="card-title">Механика: Миоцит (независимые каналы)</div>
          <div class="grid-2">
            <div class="field"><label>Канал изгиба</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Изгиб (Л / П) <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал сжатия</label><select id="edSigInContract">${sigOptions(chC)}</select></div>
            <div class="field"><label>Сжатие / Вытяг. <span id="vMyoC">${(m.myoContract || 0).toFixed(1)}</span></label>
              <input type="range" id="edMyoC" min="-2" max="2" step="0.1" value="${m.myoContract || 0}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал поворота</label><select id="edSigInTurn">${sigOptions(chT)}</select></div>
            <div class="field"><label>Поворот (руль) <span id="vMyoT">${(m.myoTurn || 0).toFixed(1)}</span></label>
              <input type="range" id="edMyoT" min="-2" max="2" step="0.1" value="${m.myoTurn || 0}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал якоря</label><select id="edSigInLift">${sigOptions(chL)}</select></div>
            <div class="field"><label>Прилипание (якорь) <span id="vMyoL">${(m.myoLift || 0).toFixed(1)}</span></label>
              <input type="range" id="edMyoL" min="-2" max="2" step="0.1" value="${m.myoLift || 0}"></div>
          </div>
        </div>`;
    }
    if (m.type === 'neurocyte') {
      const nm = m.neuroMode || 'osc', inN = SIGNAL_NAMES[m.sigIn || 0], outN = SIGNAL_NAMES[m.sigOut || 0], chF = m.sigInFreq ?? m.sigIn ?? 0;
      const hint = nm === 'osc' ? `${outN} = sin(t·${m.oscFreq.toFixed(1)})${Math.abs(m.sigMult) >= 0.05 ? ` × (${inN}·${m.sigMult.toFixed(1)} + ${(m.sigBias||0).toFixed(2)})` : ''}`
        : nm === 'amp' ? `${outN} = tanh(${inN} × ${m.sigMult.toFixed(1)} + ${(m.sigBias||0).toFixed(2)})`
        : nm === 'thresh' ? `Если (${inN} × ${m.sigMult.toFixed(1)} + ${(m.sigBias||0).toFixed(2)}) ≥ 0.45 → ${outN} = ±1`
        : `${outN} = память(${inN} × ${m.sigMult.toFixed(1)} + ${(m.sigBias||0).toFixed(2)})`;
      return `
        <div class="card">
          <div class="card-title">Механика: Нейроцит (Био-процессор)</div>
          <div class="field"><label>Режим нейрона</label>
            <select id="edNeuroMode">
              <option value="osc" ${nm === 'osc' ? 'selected' : ''}>〰️ Осциллятор (Ритм)</option>
              <option value="amp" ${nm === 'amp' ? 'selected' : ''}>🔀 Процессор / Инвертор (a·x + b)</option>
              <option value="thresh" ${nm === 'thresh' ? 'selected' : ''}>⚡ Рефлекс (Порог ±1)</option>
              <option value="memory" ${nm === 'memory' ? 'selected' : ''}>🧠 Память (Интегратор)</option>
            </select></div>
          <div class="grid-2">
            <div class="field"><label>Вход (S_in)</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Выход (S_out)</label><select id="edSigOut">${sigOptions(m.sigOut)}</select></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Множитель (a) <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-3" max="3" step="0.1" value="${m.sigMult}"></div>
            <div class="field"><label>Смещение (b) <span id="vSigB">${(m.sigBias || 0).toFixed(2)}</span></label>
              <input type="range" id="edSigBias" min="-1" max="1" step="0.05" value="${m.sigBias || 0}"></div>
          </div>
          ${nm === 'osc' ? `<div class="field" style="margin-top:8px;"><label>Базовая частота <span id="vOsc">${m.oscFreq.toFixed(1)}</span></label>
            <input type="range" id="edOsc" min="0.2" max="3.0" step="0.1" value="${m.oscFreq}"></div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал частоты</label><select id="edSigInFreq">${sigOptions(chF)}</select></div>
            <div class="field"><label>Влияние на частоту <span id="vFreqM">${(m.freqMult || 0).toFixed(1)}</span></label>
              <input type="range" id="edFreqM" min="-2" max="2" step="0.1" value="${m.freqMult || 0}"></div>
          </div>` : ''}
          <div style="font-size:11px; color:var(--accent); margin-top:6px; font-family:monospace;">${hint}</div>
        </div>`;
    }
    if (m.type === 'secrocyte') {
      const ch2 = m.sigIn2 ?? m.sigIn ?? 0;
      return `
        <div class="card">
          <div class="card-title">Механика: Секроцит (2 канала)</div>
          <div class="field"><label>Основное вещество (Канал 1)</label>
            <select id="edSec"><option value="toxin" ${m.secType === 'toxin' ? 'selected' : ''}>Цианид (Яд)</option>
              <option value="smell" ${m.secType === 'smell' ? 'selected' : ''}>Феромон</option></select></div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал 1 (основной)</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Реакция 1 (0 = всегда) <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал 2 (альт. вещ.)</label><select id="edSigIn2">${sigOptions(ch2)}</select></div>
            <div class="field"><label>Реакция 2 (0 = выкл) <span id="vSigM2">${(m.sigMult2 || 0).toFixed(1)}</span></label>
              <input type="range" id="edSigM2" min="-2" max="2" step="0.1" value="${m.sigMult2 || 0}"></div>
          </div>
        </div>`;
    }
    if (m.type === 'ciliocyte') {
      const ch2 = m.sigIn2 ?? m.sigIn ?? 0;
      return `
        <div class="card">
          <div class="card-title">Механика: Цилиоцит (Насос + Вихрь)</div>
          <div class="grid-2">
            <div class="field"><label>Канал всасывания</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Тяга (0 = всасывать) <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал вихря</label><select id="edSigIn2">${sigOptions(ch2)}</select></div>
            <div class="field"><label>Закручивание <span id="vSigM2">${(m.sigMult2 || 0).toFixed(1)}</span></label>
              <input type="range" id="edSigM2" min="-2" max="2" step="0.1" value="${m.sigMult2 || 0}"></div>
          </div>
        </div>`;
    }
    if (m.type === 'sporocyte') {
      const ch2 = m.sigIn2 ?? m.sigIn ?? 0;
      return `
        <div class="card">
          <div class="card-title">Механика: Спороцит (Спячка / Пробуждение)</div>
          <div class="grid-2">
            <div class="field"><label>Канал спячки</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Реакция спячки <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал пробуждения</label><select id="edSigIn2">${sigOptions(ch2)}</select></div>
            <div class="field"><label>Реакция пробужд. <span id="vSigM2">${(m.sigMult2 || 0).toFixed(1)}</span></label>
              <input type="range" id="edSigM2" min="-2" max="2" step="0.1" value="${m.sigMult2 || 0}"></div>
          </div>
        </div>`;
    }
    if (m.type === 'electrocyte') {
      return `<div class="card"><div class="card-title">Механика: Электроцит</div>
        <div class="grid-2"><div class="field"><label>Канал разряда</label><select id="edSigIn">${sigOpts(m.sigIn)}</select></div>
        <div class="field"><label>Порог (0=авто) <span id="vSigM">${(m.sigMult ?? 0).toFixed(1)}</span></label><input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult ?? 0}"></div></div></div>`;
    }
    if (m.type === 'barocyte') {
      return `<div class="card"><div class="card-title">Механика: Бароцит (касание → S)</div>
        <div class="field"><label>Выходной канал</label><select id="edSigOut">${sigOpts(m.sigOut)}</select></div></div>`;
    }
    if (m.type === 'buoyocyte') {
      return `
        <div class="card">
          <div class="card-title">Механика: Буйоцит</div>
          <div class="field"><label>Базовая плавучесть <span id="vBuoy">${m.buoyancy.toFixed(1)}</span></label>
            <input type="range" id="edBuoy" min="-1" max="1" step="0.1" value="${m.buoyancy}"></div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал управления</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Реакция на сигнал <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult}"></div>
          </div>
        </div>`;
    }
    if (m.type === 'stemocyte') {
      const ch2 = m.sigIn2 ?? m.sigIn ?? 0;
      return `
        <div class="card">
          <div class="card-title">Механика: Стемоцит (Превращение в Д1 / Д2)</div>
          <div class="grid-2">
            <div class="field"><label>Канал → Д1</label><select id="edSigIn">${sigOptions(m.sigIn)}</select></div>
            <div class="field"><label>Реакция → Д1 <span id="vSigM">${m.sigMult.toFixed(1)}</span></label>
              <input type="range" id="edSigM" min="-2" max="2" step="0.1" value="${m.sigMult}"></div>
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Канал → Д2</label><select id="edSigIn2">${sigOptions(ch2)}</select></div>
            <div class="field"><label>Реакция → Д2 <span id="vSigM2">${(m.sigMult2 || 0).toFixed(1)}</span></label>
              <input type="range" id="edSigM2" min="-2" max="2" step="0.1" value="${m.sigMult2 || 0}"></div>
          </div>
        </div>`;
    }
    return '';
  }

  function renderUI() {
    const g = getGenome();
    const m = g.modes[editingModeIdx];
    const container = document.getElementById('editorContent');
    const modeOpts = (sel) => Array.from({ length: MODE_COUNT }, (_, i) =>
      `<option value="${i}" ${sel === i ? 'selected' : ''}>M${i + 1} (${CELL_TYPES[g.modes[i].type].short})</option>`
    ).join('');

    container.innerHTML = `
      <div class="cl-top-bar">
        <div class="cl-btn-group">
          <button class="btn" id="edSaveBp">Сохранить</button>
          <button class="btn ${showSavedList ? 'active' : ''}" id="edToggleSaved">Загрузить (${loadSavedGenomes().length})</button>
          <button class="btn" id="edNewScratch">С нуля</button>
        </div>
        <div class="cl-inline-spinner">
          <span class="cl-lbl">Режим:</span>
          <select id="edModeSelect">
            ${Array.from({ length: MODE_COUNT }, (_, i) => `<option value="${i}" ${i === editingModeIdx ? 'selected' : ''}>M${i + 1}</option>`).join('')}
          </select>
        </div>
      </div>

      ${showSavedList ? `
        <div class="saved-list">
          ${loadSavedGenomes().length === 0
            ? '<div style="font-size:11px;color:var(--muted);text-align:center;padding:6px;">Пока нет сохранённых геномов</div>'
            : loadSavedGenomes().map((sg, idx) => {
              const lk = getLockedTypesInGenome(sg), isLk = lk.length > 0;
              return `<div class="saved-item" style="${isLk ? 'opacity:0.55' : ''}">
                <span class="saved-item-name">${isLk ? '🔒 ' : ''}${sg.name}${isLk ? ' (' + lk.map(t => CELL_TYPES[t]?.short || t).join(', ') + ')' : ''}</span>
                <button class="btn" data-load-bp="${idx}" ${isLk ? 'disabled' : ''} style="padding:3px 8px;font-size:12px;">${isLk ? 'Закрыто' : 'Открыть'}</button>
                <button class="btn danger" data-del-bp="${idx}" style="padding:3px 8px;font-size:12px;">✕</button>
              </div>`;
            }).join('')}
        </div>` : ''}

      <div class="cl-name-row">
        <span class="cl-lbl">Вид:</span>
        <input type="text" id="edName" value="${g.name}" placeholder="Название вида">
        <button class="btn" id="edCopyMode">→M${((editingModeIdx + 1) % MODE_COUNT) + 1}</button>
      </div>

      <div class="mode-tabs">
        ${Array.from({ length: MODE_COUNT }, (_, i) => {
          const md = g.modes[i];
          const used = i === 0 || g.modes.some(x => x.child1 === i || x.child2 === i);
          return `
            <button class="mode-tab ${i === editingModeIdx ? 'active' : ''}" data-mi="${i}" style="${used ? '' : 'opacity:0.42'}">
              <span class="mode-dot" style="background:hsl(${md.hue},85%,58%)"></span>
              <span>M${i + 1}</span>
              <span style="font-size:9px;font-weight:400;">${CELL_TYPES[md.type].short}</span>
            </button>`;
        }).join('')}
      </div>

      <hr class="cl-hr">

      <div class="cl-prop-grid">
        <div class="cl-check-cell">
          <span class="cl-lbl">Склеивать (Adhesin):</span>
          <input type="checkbox" id="edAdh" ${m.adhesin ? 'checked' : ''}>
        </div>
        <div class="cl-spin-cell">
          <span class="cl-lbl">Тип клетки:</span>
          <select id="edType">
            ${Object.entries(CELL_TYPES).map(([k, v]) => {
              const ban = (window.__activeBannedTypes || []).includes(k), ok = isTypeUnlocked(k) && !ban, uc = ok ? null : getUnlockChallengeForType(k), nm = v.name.split(' (')[0];
              return `<option value="${k}" ${m.type === k ? 'selected' : ''} ${ok ? '' : 'disabled'}>${ok ? nm : (ban ? ('🚫 ' + nm + ' (запрещён)') : ('🔒 ' + nm + (uc ? ' (Ур.' + uc.id + ')' : '')))}</option>`;
            }).join('')}
          </select>
        </div>
        <div class="cl-check-cell">
          <span class="cl-lbl">Не делиться:</span>
          <input type="checkbox" id="edNoSplit" ${m.neverSplit ? 'checked' : ''}>
        </div>
        <div class="cl-check-cell" style="justify-content:flex-start; gap:10px;">
          <span class="cl-lbl">Цвет клетки:</span>
          <span class="cl-color-dot" id="edHueDot" style="background:hsl(${m.hue},85%,56%)"></span>
          <span class="cl-val" id="vHue" style="text-align:left;">${Math.round(m.hue)}°</span>
        </div>
      </div>

      <hr class="cl-hr">

      <div class="cl-section-title">Дочка 1:</div>
      <div class="cl-child-row">
        <div class="cl-child-mode">
          <span class="cl-lbl">Режим:</span>
          <select id="edC1">${modeOpts(m.child1)}</select>
        </div>
        <div class="cl-child-chk">
          <span class="cl-lbl">Хранить связи:</span>
          <input type="checkbox" id="edKeep1" ${m.keepAdhesin1 !== false ? 'checked' : ''}>
        </div>
      </div>
      <div class="cl-slider-row">
        <span class="cl-lbl">Поворот Д1:</span>
        <input type="range" id="edC1A" min="-180" max="180" step="15" value="${m.c1Angle}">
        <span class="cl-val" id="vC1A">${Math.round(m.c1Angle)}°</span>
      </div>

      <div class="cl-section-title" style="margin-top:8px;">Дочка 2:</div>
      <div class="cl-child-row">
        <div class="cl-child-mode">
          <span class="cl-lbl">Режим:</span>
          <select id="edC2">${modeOpts(m.child2)}</select>
        </div>
        <div class="cl-child-chk">
          <span class="cl-lbl">Хранить связи:</span>
          <input type="checkbox" id="edKeep2" ${m.keepAdhesin2 !== false ? 'checked' : ''}>
        </div>
      </div>
      <div class="cl-slider-row">
        <span class="cl-lbl">Поворот Д2:</span>
        <input type="range" id="edC2A" min="-180" max="180" step="15" value="${m.c2Angle}">
        <span class="cl-val" id="vC2A">${Math.round(m.c2Angle)}°</span>
      </div>

      <hr class="cl-hr">

      <div class="cl-slider-row">
        <span class="cl-lbl">Масса деления:</span>
        <input type="range" id="edMass" min="0.80" max="2.8" step="0.05" value="${m.splitMass}">
        <span class="cl-val" id="vMass">${m.splitMass.toFixed(2)}</span>
      </div>
      <div class="cl-slider-row">
        <span class="cl-lbl">Приоритет пит.:</span>
        <input type="range" id="edPrio" min="0.1" max="5.0" step="0.1" value="${m.nutrientPriority}">
        <span class="cl-val" id="vPrio">${m.nutrientPriority.toFixed(2)}</span>
      </div>
      <div class="cl-slider-row">
        <span class="cl-lbl">Угол деления:</span>
        <input type="range" id="edAng" min="-180" max="180" step="5" value="${m.splitAngle}">
        <span class="cl-val" id="vAng">${Math.round(m.splitAngle)}°</span>
      </div>
      <div class="cl-slider-row">
        <span class="cl-lbl">Макс. связей:</span>
        <input type="range" id="edMaxC" min="0" max="8" step="1" value="${m.maxConnections ?? 4}">
        <span class="cl-val" id="vMaxC">${m.maxConnections ?? 4}</span>
      </div>
      <div class="cl-slider-row">
        <span class="cl-lbl">Оттенок (Hue):</span>
        <input type="range" id="edHue" min="0" max="360" step="5" value="${m.hue}">
        <span class="cl-val" id="vHue2">${Math.round(m.hue)}°</span>
      </div>

      ${renderSpecialCard(m)}
    `;

    container.querySelectorAll('.mode-tab').forEach(b => {
      b.onclick = () => { editingModeIdx = +b.dataset.mi; renderUI(); };
    });
    const modeSel = document.getElementById('edModeSelect');
    if (modeSel) modeSel.onchange = e => { editingModeIdx = +e.target.value; renderUI(); };

    document.getElementById('edName').oninput = e => g.name = e.target.value || 'Вид';
    document.getElementById('edNewScratch').onclick = () => {
      const def = createDefaultGenome();
      g.id = def.id; g.name = def.name; g.modes = def.modes;
      editingModeIdx = 0; pvStep = 1.0;
      renderUI(); resetPreview();
    };
    document.getElementById('edSaveBp').onclick = () => {
      const list = loadSavedGenomes();
      const copy = cloneGenome(g, false);
      const exist = list.findIndex(x => x.name === copy.name);
      if (exist >= 0) list[exist] = copy; else list.unshift(copy);
      saveGenomesList(list);
      showSavedList = true;
      renderUI();
    };
    document.getElementById('edToggleSaved').onclick = () => {
      showSavedList = !showSavedList;
      renderUI();
    };
    container.querySelectorAll('[data-load-bp]').forEach(btn => {
      btn.onclick = () => {
        const list = loadSavedGenomes();
        const sg = list[+btn.dataset.loadBp];
        if (!sg || getLockedTypesInGenome(sg).length) return;
        const copy = cloneGenome(sg, true);
        g.id = copy.id; g.name = copy.name; g.modes = copy.modes;
        editingModeIdx = 0;
        showSavedList = false;
        renderUI(); resetPreview();
      };
    });
    container.querySelectorAll('[data-del-bp]').forEach(btn => {
      btn.onclick = () => {
        const list = loadSavedGenomes();
        list.splice(+btn.dataset.delBp, 1);
        saveGenomesList(list);
        renderUI();
      };
    });
    document.getElementById('edCopyMode').onclick = () => {
      const next = (editingModeIdx + 1) % MODE_COUNT;
      g.modes[next] = { ...m };
      editingModeIdx = next;
      renderUI(); resetPreview();
    };
    document.getElementById('edType').onchange = e => {
      m.type = e.target.value; m.hue = CELL_TYPES[m.type].hue;
      renderUI(); resetPreview();
    };
    const bindRange = (id, vid, key, suffix = '', digits = 2, rebuild = true) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.oninput = e => {
        m[key] = +e.target.value;
        const txt = (digits ? m[key].toFixed(digits) : Math.round(m[key])) + suffix;
        const vEl = document.getElementById(vid);
        if (vEl) vEl.textContent = txt;
        if (key === 'hue') {
          const v2 = document.getElementById('vHue2');
          if (v2) v2.textContent = txt;
          const dot = document.getElementById('edHueDot');
          if (dot) dot.style.background = `hsl(${m.hue},85%,56%)`;
        }
      };
      if (rebuild) el.onchange = resetPreview;
    };
    bindRange('edHue', 'vHue', 'hue', '°', 0);
    bindRange('edPrio', 'vPrio', 'nutrientPriority', '', 2);
    bindRange('edMass', 'vMass', 'splitMass', '', 2);
    bindRange('edAng', 'vAng', 'splitAngle', '°', 0);
    bindRange('edMaxC', 'vMaxC', 'maxConnections', '', 0);
    bindRange('edC1A', 'vC1A', 'c1Angle', '°', 0);
    bindRange('edC2A', 'vC2A', 'c2Angle', '°', 0);
    bindRange('edSwim', 'vSwim', 'swimForce', '', 2);
    bindRange('edSigM', 'vSigM', 'sigMult', '', 1);
    bindRange('edSigM2', 'vSigM2', 'sigMult2', '', 1);
    bindRange('edSigBias', 'vSigB', 'sigBias', '', 2);
    bindRange('edMyoC', 'vMyoC', 'myoContract', '', 1);
    bindRange('edMyoT', 'vMyoT', 'myoTurn', '', 1);
    bindRange('edMyoL', 'vMyoL', 'myoLift', '', 1);
    bindRange('edFreqM', 'vFreqM', 'freqMult', '', 1);
    bindRange('edOsc', 'vOsc', 'oscFreq', '', 1);
    bindRange('edBuoy', 'vBuoy', 'buoyancy', '', 1);

    document.getElementById('edNoSplit').onchange = e => { m.neverSplit = e.target.checked; resetPreview(); };
    document.getElementById('edAdh').onchange = e => { m.adhesin = e.target.checked; resetPreview(); };
    document.getElementById('edKeep1').onchange = e => { m.keepAdhesin1 = e.target.checked; resetPreview(); };
    document.getElementById('edKeep2').onchange = e => { m.keepAdhesin2 = e.target.checked; resetPreview(); };
    document.getElementById('edC1').onchange = e => { m.child1 = +e.target.value; renderUI(); resetPreview(); };
    document.getElementById('edC2').onchange = e => { m.child2 = +e.target.value; renderUI(); resetPreview(); };

    const bindSel = (id, key, isNum = false) => {
      const el = document.getElementById(id);
      if (el) el.onchange = e => { m[key] = isNum ? +e.target.value : e.target.value; resetPreview(); };
    };
    bindSel('edSigIn', 'sigIn', true);
    bindSel('edSigInContract', 'sigInContract', true);
    bindSel('edSigInTurn', 'sigInTurn', true);
    bindSel('edSigInLift', 'sigInLift', true);
    bindSel('edSigIn2', 'sigIn2', true);
    bindSel('edSigInFreq', 'sigInFreq', true);
    bindSel('edSigOut', 'sigOut', true);
    bindSel('edTarget', 'senseTarget', false);
    bindSel('edSec', 'secType', false);
    const nmEl = document.getElementById('edNeuroMode');
    if (nmEl) nmEl.onchange = e => { m.neuroMode = e.target.value; if (m.neuroMode !== 'osc' && Math.abs(m.sigMult) < 0.05) m.sigMult = 1.0; renderUI(); resetPreview(); };
  }

  // Контролы панели предпросмотра
  document.getElementById('pvRestart').onclick = resetPreview;
  document.getElementById('pvPause').onclick = e => { pvPaused = !pvPaused; e.target.textContent = pvPaused ? '▶' : '⏸'; };
  document.getElementById('pvSpeed').onclick = e => { const sp = [1, 3, 8, 16, 64, 250]; pvSpeed = sp[(sp.indexOf(pvSpeed) + 1) % sp.length]; e.target.textContent = pvSpeed >= 250 ? 'MAX' : (pvSpeed + 'x'); };
  document.querySelectorAll('#pvCondBar .mini-btn').forEach(b => {
    b.onclick = () => {
      pvCond = b.dataset.cond;
      document.querySelectorAll('#pvCondBar .mini-btn').forEach(x => x.classList.toggle('active', x === b));
      resetPreview();
    };
  });
  document.getElementById('pvToggleLabels').onclick = e => { pvShowLabels = !pvShowLabels; e.target.classList.toggle('active', pvShowLabels); };
  document.getElementById('pvToggleFollow').onclick = e => { pvFollow = !pvFollow; e.target.classList.toggle('active', pvFollow); };
  document.getElementById('pvAutoFeed').onclick = e => { pvAutoFeed = !pvAutoFeed; e.target.classList.toggle('active', pvAutoFeed); };
  document.querySelectorAll('#pvModeBar .mini-btn').forEach(b => {
    b.onclick = () => {
      pvMode = b.dataset.pvmode;
      document.querySelectorAll('#pvModeBar .mini-btn').forEach(x => x.classList.toggle('active', x === b));
      document.getElementById('pvPhysCtrls').style.display = pvMode === 'physics' ? 'flex' : 'none';
      document.getElementById('pvSchemeCtrls').style.display = pvMode === 'scheme' ? 'flex' : 'none';
      document.getElementById('pvCondBar').style.display = pvMode === 'physics' ? 'flex' : 'none';
      if (pvMode === 'scheme') rebuildScheme(); else resetPreview();
    };
  });
  const timeSl = document.getElementById('pvTimeSlider');
  if (timeSl) timeSl.oninput = e => {
    pvSchemePlaying = false;
    const pb = document.getElementById('pvTimePlay');
    if (pb) pb.textContent = '▶';
    pvStep = +e.target.value;
    rebuildScheme();
  };
  const timePlay = document.getElementById('pvTimePlay');
  if (timePlay) timePlay.onclick = () => {
    pvSchemePlaying = !pvSchemePlaying;
    if (pvSchemePlaying && pvStep >= 5.95) pvStep = 0;
    timePlay.textContent = pvSchemePlaying ? '⏸' : '▶';
  };

  // Тач и зум на канвасе предпросмотра
  const pvCanvas = document.getElementById('previewCanvas');
  let pvPtrs = new Map(), pvPinch = null, pvMid = null, pvPanning = false, pvPanLast = null;
  pvCanvas.addEventListener('contextmenu', e => e.preventDefault());
  pvCanvas.addEventListener('pointerdown', e => {
    pvCanvas.setPointerCapture(e.pointerId);
    pvPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pvPtrs.size === 1 && (e.button === 1 || e.button === 2 || window.__spaceDown)) {
      pvPanning = true; pvPanLast = { x: e.clientX, y: e.clientY };
      pvFollow = false; document.getElementById('pvToggleFollow')?.classList.remove('active');
      return;
    }
    if (pvPtrs.size === 1 && pvMode === 'scheme') {
      const rect = pvCanvas.getBoundingClientRect();
      const wx = (e.clientX - rect.left - rect.width / 2) / pvCam.zoom + pvCam.x;
      const wy = (e.clientY - rect.top - rect.height / 2) / pvCam.zoom + pvCam.y;
      let hit = null, best = 28 * 28;
      for (const c of schemeWorld.cells) {
        const d2 = (c.x - wx) ** 2 + (c.y - wy) ** 2;
        if (d2 < Math.max(best, (c.r + 8) ** 2)) { best = d2; hit = c; }
      }
      if (hit) { editingModeIdx = hit.modeIdx; renderUI(); }
    } else if (pvPtrs.size === 1 && pvMode === 'physics') {
      const rect = pvCanvas.getBoundingClientRect();
      const wx = (e.clientX - rect.left - rect.width / 2) / pvCam.zoom + pvCam.x;
      const wy = (e.clientY - rect.top - rect.height / 2) / pvCam.zoom + pvCam.y;
      if (Math.hypot(wx, wy) < pvWorld.radius) {
        for (let i = 0; i < 4; i++) spawnFood(pvWorld, wx + (Math.random() - 0.5) * 18, wy + (Math.random() - 0.5) * 18, 0.65);
      }
    } else if (pvPtrs.size === 2) {
      pvPanning = false;
      const pts = [...pvPtrs.values()];
      pvPinch = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pvMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    }
  });
  pvCanvas.addEventListener('pointermove', e => {
    if (!pvPtrs.has(e.pointerId)) return;
    pvPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pvPanning && pvPanLast && pvPtrs.size === 1) {
      pvCam.x -= (e.clientX - pvPanLast.x) / pvCam.zoom;
      pvCam.y -= (e.clientY - pvPanLast.y) / pvCam.zoom;
      pvPanLast = { x: e.clientX, y: e.clientY };
    } else if (pvPtrs.size === 2 && pvPinch && pvMid) {
      const pts = [...pvPtrs.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      pvCam.zoom = Math.max(0.35, Math.min(4.0, pvCam.zoom * (dist / pvPinch)));
      pvFollow = false; document.getElementById('pvToggleFollow')?.classList.remove('active');
      pvCam.x -= (mid.x - pvMid.x) / pvCam.zoom;
      pvCam.y -= (mid.y - pvMid.y) / pvCam.zoom;
      pvPinch = dist; pvMid = mid;
    }
  });
  pvCanvas.addEventListener('pointerup', e => {
    pvPtrs.delete(e.pointerId);
    if (pvPtrs.size < 2) { pvPinch = null; pvMid = null; }
    if (pvPtrs.size === 0) { pvPanning = false; pvPanLast = null; }
  });
  pvCanvas.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = pvCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left - rect.width / 2, sy = e.clientY - rect.top - rect.height / 2;
    const wx = sx / pvCam.zoom + pvCam.x, wy = sy / pvCam.zoom + pvCam.y;
    pvCam.zoom = Math.max(0.35, Math.min(4.0, pvCam.zoom * (e.deltaY < 0 ? 1.15 : 0.87)));
    pvCam.x = wx - sx / pvCam.zoom; pvCam.y = wy - sy / pvCam.zoom;
  }, { passive: false });

  return {
    pvWorld, schemeWorld, pvCam,
    getState: () => ({ editingModeIdx, pvMode, pvStep, pvPaused, pvSpeed, pvShowLabels, pvFollow, pvAutoFeed }),
    setEditingMode: idx => { editingModeIdx = idx; },
    getPreviewEnv, resetPreview, renderUI,
    tickSchemeAnim: () => {
      if (!pvSchemePlaying) return;
      pvStep += 0.015;
      if (pvStep >= 6.0) {
        pvStep = 6.0;
        pvSchemePlaying = false;
        const pb = document.getElementById('pvTimePlay');
        if (pb) pb.textContent = '▶';
      }
      rebuildScheme();
    }
  };
}
