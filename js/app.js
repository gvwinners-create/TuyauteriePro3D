/**
 * Contrôleur principal Tuyauterie Pro 3D (PWA mobile & desktop)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'tuyauterie_pro_state_v1';

  const defaultState = {
    module: 'piquage', // 'piquage' | 'bayonnette' | 'abaque'
    mobileView: 'params', // 'params' | '3d' | '2d'
    piquage: {
      headerDn: 150,
      headerSeries: 'epStd',
      branchDn: 80,
      branchSeries: 'epStd',
      angleDeg: 90,
      eccentricity: 0,
      numGen: 12,
      branchFiber: 'inner',
      headerSurface: 'outer',
      sub2d: 'branch'
    },
    bayonnette: {
      dn: 80,
      series: 'epStd',
      elbowType: '3D',
      customRadius: 114,
      mode: 'angle',
      offsetY: 350,
      offsetZ: 0,
      angleDeg: 45,
      advanceX: 400,
      weldGap: 2,
      butt90Order: 'cutH_90V',
      butt90Side: 1,
      butt90Vert: 1,
      butt90Twist: 90,
      butt90Target: 'elbowAngle',
      exitAngleDeg: 45
    }
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...defaultState,
        ...parsed,
        piquage: { ...defaultState.piquage, ...(parsed.piquage || {}) },
        bayonnette: { ...defaultState.bayonnette, ...(parsed.bayonnette || {}) }
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch { /* ignore quota errors */ }
  }

  const state = loadState();
  let viewer3d = null;
  let lastPiquageRes = null;
  let lastBayonnetteRes = null;
  let deferredInstallPrompt = null;

  // --- DOM Helpers ---
  const $ = (id) => document.getElementById(id);

  function populateDnSelect(selectEl, selectedDn) {
    selectEl.innerHTML = AbaqueEN.EN_PIPES.map(p =>
      `<option value="${p.dn}" ${p.dn === Number(selectedDn) ? 'selected' : ''}>DN ${p.dn} (Ø ${p.od} mm)</option>`
    ).join('');
  }

  function populateSeriesSelect(selectEl, selectedKey) {
    selectEl.innerHTML = Object.values(AbaqueEN.EN_WALL_SERIES).map(s =>
      `<option value="${s.id}" ${s.id === selectedKey ? 'selected' : ''}>${s.label}</option>`
    ).join('');
  }

  function initSelects() {
    populateDnSelect($('piq-header-dn'), state.piquage.headerDn);
    populateSeriesSelect($('piq-header-series'), state.piquage.headerSeries);
    populateDnSelect($('piq-branch-dn'), state.piquage.branchDn);
    populateSeriesSelect($('piq-branch-series'), state.piquage.branchSeries);

    populateDnSelect($('bay-dn'), state.bayonnette.dn);
    populateSeriesSelect($('bay-series'), state.bayonnette.series);
  }

  function syncInputsFromState() {
    const p = state.piquage;
    $('piq-header-dn').value = p.headerDn;
    $('piq-header-series').value = p.headerSeries;
    $('piq-branch-dn').value = p.branchDn;
    $('piq-branch-series').value = p.branchSeries;
    $('piq-angle').value = p.angleDeg;
    $('piq-angle-range').value = p.angleDeg;
    $('piq-ecc').value = p.eccentricity;
    $('piq-numgen').value = p.numGen;
    $('piq-fiber').value = p.branchFiber;
    $('piq-surface').value = p.headerSurface;
    document.querySelectorAll('[data-piq-2d]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-piq-2d') === p.sub2d);
    });

    const b = state.bayonnette;
    $('bay-dn').value = b.dn;
    $('bay-series').value = b.series;
    $('bay-elbow-type').value = b.elbowType;
    $('bay-mode').value = b.mode;
    $('bay-offset-y').value = b.offsetY;
    $('bay-offset-z').value = b.offsetZ;
    $('bay-angle').value = b.angleDeg;
    $('bay-advance').value = b.advanceX;
    $('bay-gap').value = b.weldGap;
    if (b.butt90Order !== 'cutH_90V' && b.butt90Order !== '90V_cut') {
      b.butt90Order = 'cutH_90V';
    }
    $('bay-butt90-order').value = b.butt90Order;
    $('bay-butt90-side').value = String(b.butt90Side === -1 ? -1 : 1);
    $('bay-butt90-vert').value = String(b.butt90Vert === -1 ? -1 : 1);
    $('bay-butt90-twist').value = Number.isFinite(Number(b.butt90Twist)) ? b.butt90Twist : 90;
    $('bay-butt90-exit').value = b.exitAngleDeg ?? 45;

    const bayPipe = AbaqueEN.getByDn(b.dn);
    const radius = b.elbowType === 'custom'
      ? b.customRadius
      : AbaqueEN.getElbowRadius(bayPipe, b.elbowType);
    $('bay-radius').value = radius;
    $('bay-radius').disabled = b.elbowType !== 'custom';

    updateBayonnetteControlVisibility();
  }

  function switchModule(mod, autoFrame = true) {
    state.module = mod;
    saveState();

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.module === mod);
    });

    const isAbaque = mod === 'abaque';
    $('workspace-grid').classList.toggle('hidden', isAbaque);
    $('mobile-sub-nav').classList.toggle('hidden', isAbaque);
    $('panel-abaque').classList.toggle('hidden', !isAbaque);

    if (!isAbaque) {
      $('panel-piquage').classList.toggle('hidden', mod !== 'piquage');
      $('panel-bayonnette').classList.toggle('hidden', mod !== 'bayonnette');
      $('piq-2d-actions').classList.toggle('hidden', mod !== 'piquage');
      $('pattern-2d-title').textContent = mod === 'piquage'
        ? 'Développé 2D à plat (Gabarit)'
        : 'Schéma coté de la baïonnette';
      updateCalculation(autoFrame);
      setTimeout(() => viewer3d && viewer3d.resize(), 40);
    } else {
      renderAbaqueTable();
    }
  }

  function switchMobileView(view) {
    state.mobileView = view;
    saveState();
    $('workspace-grid').dataset.mobileView = view;
    document.querySelectorAll('.sub-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sub === view);
    });
    if (view === '3d' && viewer3d) {
      setTimeout(() => viewer3d.resize(), 30);
    }
  }

  function updatePiquage(autoFrame = false) {
    const p = state.piquage;
    const hMetrics = AbaqueEN.computePipeMetrics(AbaqueEN.getByDn(p.headerDn), p.headerSeries);
    const bMetrics = AbaqueEN.computePipeMetrics(AbaqueEN.getByDn(p.branchDn), p.branchSeries);

    $('piq-header-summary').textContent =
      `Ø ext ${hMetrics.od} mm • Ép ${hMetrics.ep} mm • Ø int ${hMetrics.id.toFixed(1)} mm • Circ ${hMetrics.circ.toFixed(1)} mm`;
    $('piq-branch-summary').textContent =
      `Ø ext ${bMetrics.od} mm • Ép ${bMetrics.ep} mm • Ø int ${bMetrics.id.toFixed(1)} mm • Circ ${bMetrics.circ.toFixed(1)} mm`;

    const res = PipingMath.computePiquage({
      headerOd: hMetrics.od,
      headerEp: hMetrics.ep,
      branchOd: bMetrics.od,
      branchEp: bMetrics.ep,
      angleDeg: p.angleDeg,
      eccentricity: p.eccentricity,
      branchFiber: p.branchFiber,
      headerSurface: p.headerSurface,
      numGen: p.numGen
    });
    lastPiquageRes = res;

    const warnEl = $('piq-warn');
    if (res.overhang) {
      warnEl.textContent = `Débordement géométrique : |d| + r_b > R_c. Excentrement max possible = ±${res.maxEcc.toFixed(1)} mm.`;
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }

    $('piq-kpis').innerHTML = `
      <div class="kpi-box highlight">
        <div class="kpi-label">Gueule de loup (hauteur)</div>
        <div class="kpi-val">${res.saddleHeight.toFixed(1)} mm</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Circonférence piquage</div>
        <div class="kpi-val">${res.circumference.toFixed(1)} mm</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Perçage collecteur X</div>
        <div class="kpi-val">${res.holeLengthX.toFixed(1)} mm</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Perçage collecteur Arc Y</div>
        <div class="kpi-val">${res.holeArcWidthY.toFixed(1)} mm</div>
      </div>
    `;

    $('piq-gen-tbody').innerHTML = res.generatrices.map(g => `
      <tr>
        <td><strong>${Math.round(g.thetaDeg)}°</strong> <span style="color:#64748b">${g.label}</span></td>
        <td>${g.wrapX.toFixed(1)}</td>
        <td style="color:#f59e0b;font-weight:700">${g.cutFromEnd.toFixed(1)}</td>
        <td>${g.heightFromLow.toFixed(1)}</td>
      </tr>
    `).join('');

    Pattern2D.renderPiquage2D($('pattern2d-container'), res, p.sub2d);
    if (viewer3d) {
      viewer3d.renderPiquage(res, autoFrame);
    }
  }

  function updateBayonnetteControlVisibility() {
    const b = state.bayonnette;
    const isButt90 = b.mode === 'butt90';
    const order = b.butt90Order || 'cutH_90V';
    const targetSel = $('bay-butt90-target');

    if (isButt90) {
      const options = order === 'cutH_90V'
        ? [
            { val: 'elbowAngle', label: 'Angle du coude coupé β (°)' },
            { val: 'offsetY', label: 'Déport latéral ΔY (mm)' }
          ]
        : [
            { val: 'elbowAngle', label: 'Angle du coude coupé β (°)' },
            { val: 'exitSlope', label: 'Pente de sortie / horizontale (°)' },
            { val: 'heightZ', label: 'Hauteur verticale finale ΔZ (mm)' }
          ];
      const allowed = options.map(o => o.val);
      if (!allowed.includes(b.butt90Target)) {
        b.butt90Target = 'elbowAngle';
      }
      targetSel.innerHTML = options.map(o =>
        `<option value="${o.val}" ${o.val === b.butt90Target ? 'selected' : ''}>${o.label}</option>`
      ).join('');
      targetSel.value = b.butt90Target;
    }

    const target = b.butt90Target || 'elbowAngle';
    $('bay-butt90-wrap').classList.toggle('hidden', !isButt90);
    $('bay-advance-wrap').classList.toggle('hidden', b.mode !== 'advance');

    const showAngle = b.mode === 'angle' || (isButt90 && target === 'elbowAngle');
    $('bay-angle-wrap').classList.toggle('hidden', !showAngle);

    if (isButt90) {
      const isCutFirst = order === 'cutH_90V';
      $('bay-butt90-side-wrap').classList.toggle('hidden', !isCutFirst);
      $('bay-butt90-vert-wrap').classList.toggle('hidden', !isCutFirst);
      $('bay-butt90-twist-wrap').classList.toggle('hidden', isCutFirst);
      $('bay-butt90-exit-wrap').classList.toggle('hidden', isCutFirst || target !== 'exitSlope');
      $('bay-offset-y-wrap').classList.toggle('hidden', !(isCutFirst && target === 'offsetY'));
      $('bay-offset-z-wrap').classList.toggle('hidden', isCutFirst || target !== 'heightZ');
    } else {
      $('bay-offset-y-wrap').classList.remove('hidden');
      $('bay-offset-z-wrap').classList.remove('hidden');
    }
  }

  function updateBayonnette(autoFrame = false) {
    const b = state.bayonnette;
    const pipe = AbaqueEN.getByDn(b.dn);
    const metrics = AbaqueEN.computePipeMetrics(pipe, b.series);
    const radius = b.elbowType === 'custom'
      ? Math.max(10, Number(b.customRadius) || 100)
      : AbaqueEN.getElbowRadius(pipe, b.elbowType);

    $('bay-pipe-summary').textContent =
      `DN ${metrics.dn} • Ø ext ${metrics.od} mm • Ép ${metrics.ep} mm • Coudes EN 10253 : 2D=${pipe.r2d || '-'} / 3D=${pipe.r3d} / 5D=${pipe.r5d} mm`;

    const res = PipingMath.computeBayonnette({
      pipeOd: metrics.od,
      pipeEp: metrics.ep,
      elbowRadius: radius,
      mode: b.mode,
      offsetY: b.offsetY,
      offsetZ: b.offsetZ,
      angleDeg: b.angleDeg,
      advanceX: b.advanceX,
      weldGap: b.weldGap,
      butt90Order: b.butt90Order,
      butt90Side: b.butt90Side,
      butt90Vert: b.butt90Vert,
      butt90Twist: b.butt90Twist,
      butt90Target: b.butt90Target,
      exitAngleDeg: b.exitAngleDeg
    });
    lastBayonnetteRes = res;

    const warnEl = $('bay-warn');
    if (!res.feasible) {
      warnEl.textContent = res.warnMsg || `Configuration irréalisable.`;
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }

    if (b.mode === 'butt2') {
      $('bay-kpis').innerHTML = `
        <div class="kpi-box highlight">
          <div class="kpi-label">Angle à couper (× 2 coudes)</div>
          <div class="kpi-val">${res.angleDeg.toFixed(1)}°</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Manchette (1 seule soudure)</div>
          <div class="kpi-val">0.0 mm (aucune)</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Avancement total (A)</div>
          <div class="kpi-val">${res.totalEnvelopeX.toFixed(1)} mm</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Encombrement 1 coude (k)</div>
          <div class="kpi-val">${res.elbowTakeout.toFixed(1)} mm</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Déport vrai (D) / Roulis</div>
          <div class="kpi-val">${res.totalOffset.toFixed(1)} mm (${res.rollAngleDeg.toFixed(1)}°)</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Déport max sans tube (≤90°)</div>
          <div class="kpi-val">${res.maxOffset.toFixed(1)} mm</div>
        </div>
      `;
    } else if (b.mode === 'butt90') {
      if (res.butt90Order === 'cutH_90V') {
        $('bay-kpis').innerHTML = `
          <div class="kpi-box highlight">
            <div class="kpi-label">Coude horiz. à + Coude 90° vert.</div>
            <div class="kpi-val">${res.angleDeg.toFixed(1)}°</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Sortie verticale</div>
            <div class="kpi-val">90.0° (${res.vertSign > 0 ? 'haut +Z' : 'bas -Z'})</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Déport latéral (ΔY)</div>
            <div class="kpi-val">${res.finY.toFixed(1)} mm</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Avancement X / Hauteur Z</div>
            <div class="kpi-val">${res.finX.toFixed(1)} / ${res.finZ.toFixed(1)} mm</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Encombrement coude coupé (k)</div>
            <div class="kpi-val">${res.elbowTakeout.toFixed(1)} mm</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Longueur développée</div>
            <div class="kpi-val">${res.totalPipeDev.toFixed(1)} mm</div>
          </div>
        `;
      } else {
        $('bay-kpis').innerHTML = `
          <div class="kpi-box highlight">
            <div class="kpi-label">Coude 90° vertical + Coude à</div>
            <div class="kpi-val">${res.angleDeg.toFixed(1)}°</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Pente sortie / horizontale</div>
            <div class="kpi-val">${res.exitAngleDeg.toFixed(1)}° (roulis ${res.twistDeg.toFixed(0)}°)</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Hauteur finale (ΔZ)</div>
            <div class="kpi-val">${res.finZ.toFixed(1)} mm</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Avancement X / Latéral Y</div>
            <div class="kpi-val">${res.finX.toFixed(1)} / ${res.finY.toFixed(1)} mm</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Encombrement coude coupé (k)</div>
            <div class="kpi-val">${res.elbowTakeout.toFixed(1)} mm</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Longueur développée</div>
            <div class="kpi-val">${res.totalPipeDev.toFixed(1)} mm</div>
          </div>
        `;
      }
    } else {
      $('bay-kpis').innerHTML = `
        <div class="kpi-box highlight">
          <div class="kpi-label">Manchette à couper</div>
          <div class="kpi-val">${res.manchetteCut.toFixed(1)} mm</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Encombrement coude (k)</div>
          <div class="kpi-val">${res.elbowTakeout.toFixed(1)} mm</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Entraxe incliné (E)</div>
          <div class="kpi-val">${res.centerToCenter.toFixed(1)} mm</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">${b.mode === 'angle' ? 'Avancement (A)' : 'Angle calculé (β)'}</div>
          <div class="kpi-val">${b.mode === 'angle' ? res.advanceX.toFixed(1) + ' mm' : res.angleDeg.toFixed(2) + '°'}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Déport vrai (D) / Roulis</div>
          <div class="kpi-val">${res.totalOffset.toFixed(1)} mm (${res.rollAngleDeg.toFixed(1)}°)</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Longueur développée</div>
          <div class="kpi-val">${res.totalPipeDev.toFixed(1)} mm</div>
        </div>
      `;
    }

    // Traçage pour couper un coude 90° du commerce à l'angle β
    const showCutArcs = res.cutArcs && res.angleDeg > 0.2 && res.angleDeg < 89.9;
    $('bay-cut-card').classList.toggle('hidden', !showCutArcs);
    if (showCutArcs) {
      $('bay-cut-title').textContent = `Traçage coupe coude 90° → ${res.angleDeg.toFixed(1)}° (${b.mode === 'butt2' ? '×2 coudes' : '1 coude'})`;
      $('bay-cut-kpis').innerHTML = `
        <div class="kpi-box highlight">
          <div class="kpi-label">Arc Extrados (dos)</div>
          <div class="kpi-val">${res.cutArcs.arcExt.toFixed(1)} mm</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Arc Axe neutre</div>
          <div class="kpi-val">${res.cutArcs.arcAxis.toFixed(1)} mm</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Arc Intrados (ventre)</div>
          <div class="kpi-val">${res.cutArcs.arcInt.toFixed(1)} mm</div>
        </div>
      `;
    }

    Pattern2D.renderBayonnette2D($('pattern2d-container'), res);
    if (viewer3d) {
      viewer3d.renderBayonnette(res, autoFrame);
    }
  }

  function updateCalculation(autoFrame = false) {
    if (state.module === 'piquage') {
      updatePiquage(autoFrame);
    } else if (state.module === 'bayonnette') {
      updateBayonnette(autoFrame);
    }
  }

  function renderAbaqueTable() {
    const query = ($('abaque-search').value || '').trim().toLowerCase();
    const rows = AbaqueEN.EN_PIPES.filter(p => {
      if (!query) return true;
      return (`dn ${p.dn} ${p.od} ${p.eqPouce}`).toLowerCase().includes(query);
    });

    $('abaque-tbody').innerHTML = rows.map(p => {
      const m = AbaqueEN.computePipeMetrics(p, 'epStd');
      return `
        <tr>
          <td><strong>DN ${p.dn}</strong></td>
          <td>${p.eqPouce}</td>
          <td style="color:#38bdf8;font-weight:700">${p.od.toFixed(1)}</td>
          <td>${p.epFine.toFixed(1)}</td>
          <td>${p.epStd.toFixed(1)}</td>
          <td>${p.epForte.toFixed(1)}</td>
          <td>${m.id.toFixed(1)}</td>
          <td>${m.circ.toFixed(1)}</td>
          <td>${m.weightKgM.toFixed(2)}</td>
          <td>${p.r2d ?? '-'}</td>
          <td style="color:#f59e0b">${p.r3d}</td>
          <td>${p.r5d}</td>
          <td>
            <div class="chip-row" style="justify-content:flex-end;">
              <button class="chip-btn" data-use-dn="${p.dn}" data-target="header" type="button">→ Coll.</button>
              <button class="chip-btn" data-use-dn="${p.dn}" data-target="branch" type="button">→ Piq.</button>
              <button class="chip-btn" data-use-dn="${p.dn}" data-target="bayonnette" type="button">→ Baïon.</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function bindEvents() {
    // Module switcher
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => switchModule(btn.dataset.module, true));
    });

    // Mobile sub-tabs
    document.querySelectorAll('.sub-btn').forEach(btn => {
      btn.addEventListener('click', () => switchMobileView(btn.dataset.sub));
    });

    // Shortcuts to Abaque
    $('btn-open-abaque-piq').addEventListener('click', () => switchModule('abaque'));
    $('btn-open-abaque-bay').addEventListener('click', () => switchModule('abaque'));

    // Piquage listeners
    const onPiqChange = () => {
      state.piquage.headerDn = Number($('piq-header-dn').value);
      state.piquage.headerSeries = $('piq-header-series').value;
      state.piquage.branchDn = Number($('piq-branch-dn').value);
      state.piquage.branchSeries = $('piq-branch-series').value;
      state.piquage.angleDeg = Math.min(90, Math.max(15, Number($('piq-angle').value) || 90));
      state.piquage.eccentricity = Number($('piq-ecc').value) || 0;
      state.piquage.numGen = Number($('piq-numgen').value) || 12;
      state.piquage.branchFiber = $('piq-fiber').value;
      state.piquage.headerSurface = $('piq-surface').value;
      $('piq-angle-range').value = state.piquage.angleDeg;
      saveState();
      updatePiquage(false);
    };

    ['piq-header-dn', 'piq-header-series', 'piq-branch-dn', 'piq-branch-series',
      'piq-angle', 'piq-ecc', 'piq-numgen', 'piq-fiber', 'piq-surface'].forEach(id => {
      $(id).addEventListener('input', onPiqChange);
      $(id).addEventListener('change', onPiqChange);
    });

    $('piq-angle-range').addEventListener('input', () => {
      $('piq-angle').value = $('piq-angle-range').value;
      onPiqChange();
    });

    document.querySelectorAll('[data-piq-angle]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('piq-angle').value = btn.dataset.piqAngle;
        onPiqChange();
      });
    });

    $('btn-piq-center').addEventListener('click', () => {
      $('piq-ecc').value = 0;
      onPiqChange();
    });

    document.querySelectorAll('[data-piq-2d]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.piquage.sub2d = btn.getAttribute('data-piq-2d');
        document.querySelectorAll('[data-piq-2d]').forEach(b => b.classList.toggle('active', b === btn));
        saveState();
        if (lastPiquageRes) Pattern2D.renderPiquage2D($('pattern2d-container'), lastPiquageRes, state.piquage.sub2d);
      });
    });

    // Export & Print SVG 1:1
    $('btn-export-svg').addEventListener('click', () => {
      if (!lastPiquageRes) return;
      const svgText = PipingMath.buildPiquageSvg1to1(lastPiquageRes, state.piquage.sub2d);
      const fileName = `gabarit-${state.piquage.sub2d}-DN${state.piquage.branchDn}-sur-DN${state.piquage.headerDn}.svg`;
      if (window.AndroidBridge && typeof window.AndroidBridge.shareSvg === 'function') {
        window.AndroidBridge.shareSvg(fileName, svgText);
        return;
      }
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    });

    $('btn-print-1to1').addEventListener('click', () => {
      if (!lastPiquageRes) return;
      const printArea = $('print-area');
      printArea.innerHTML = PipingMath.buildPiquageSvg1to1(lastPiquageRes, state.piquage.sub2d);
      printArea.classList.remove('hidden');
      if (window.AndroidBridge && typeof window.AndroidBridge.printPage === 'function') {
        window.AndroidBridge.printPage(`Gabarit_DN${state.piquage.branchDn}_sur_DN${state.piquage.headerDn}`);
      } else {
        window.print();
      }
      setTimeout(() => printArea.classList.add('hidden'), 800);
    });

    // Bayonnette listeners
    const onBayChange = (radiusEdited = false) => {
      state.bayonnette.dn = Number($('bay-dn').value);
      state.bayonnette.series = $('bay-series').value;
      state.bayonnette.elbowType = $('bay-elbow-type').value;
      state.bayonnette.mode = $('bay-mode').value;
      state.bayonnette.offsetY = Number($('bay-offset-y').value) || 0;
      state.bayonnette.offsetZ = Number($('bay-offset-z').value) || 0;
      state.bayonnette.angleDeg = Math.min(90, Math.max(5, Number($('bay-angle').value) || 45));
      state.bayonnette.advanceX = Math.max(1, Number($('bay-advance').value) || 300);
      state.bayonnette.weldGap = Math.max(0, Number($('bay-gap').value) || 0);
      state.bayonnette.butt90Order = $('bay-butt90-order').value;
      state.bayonnette.butt90Side = Number($('bay-butt90-side').value) === -1 ? -1 : 1;
      state.bayonnette.butt90Vert = Number($('bay-butt90-vert').value) === -1 ? -1 : 1;
      state.bayonnette.butt90Twist = Number($('bay-butt90-twist').value) || 0;
      state.bayonnette.butt90Target = $('bay-butt90-target').value;
      state.bayonnette.exitAngleDeg = Number($('bay-butt90-exit').value);

      if (radiusEdited && state.bayonnette.elbowType === 'custom') {
        state.bayonnette.customRadius = Math.max(10, Number($('bay-radius').value) || 100);
      } else if (state.bayonnette.elbowType !== 'custom') {
        const p = AbaqueEN.getByDn(state.bayonnette.dn);
        $('bay-radius').value = AbaqueEN.getElbowRadius(p, state.bayonnette.elbowType);
      }
      $('bay-radius').disabled = state.bayonnette.elbowType !== 'custom';
      updateBayonnetteControlVisibility();

      saveState();
      updateBayonnette(false);
    };

    ['bay-dn', 'bay-series', 'bay-elbow-type', 'bay-mode',
      'bay-offset-y', 'bay-offset-z', 'bay-angle', 'bay-advance', 'bay-gap',
      'bay-butt90-order', 'bay-butt90-side', 'bay-butt90-vert',
      'bay-butt90-twist', 'bay-butt90-target', 'bay-butt90-exit'].forEach(id => {
      $(id).addEventListener('input', () => onBayChange(false));
      $(id).addEventListener('change', () => onBayChange(false));
    });
    $('bay-radius').addEventListener('input', () => onBayChange(true));

    document.querySelectorAll('[data-bay-angle]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('bay-angle').value = btn.dataset.bayAngle;
        onBayChange(false);
      });
    });

    document.querySelectorAll('[data-bay-twist]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('bay-butt90-twist').value = btn.dataset.bayTwist;
        onBayChange(false);
      });
    });

    document.querySelectorAll('[data-bay-exit]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('bay-butt90-exit').value = btn.dataset.bayExit;
        $('bay-butt90-target').value = 'exitSlope';
        onBayChange(false);
      });
    });

    $('btn-bay-2d-reset').addEventListener('click', () => {
      $('bay-offset-z').value = 0;
      onBayChange(false);
    });

    // 3D Viewer Toolbar
    document.querySelectorAll('[data-cam]').forEach(btn => {
      btn.addEventListener('click', () => viewer3d && viewer3d.setCameraPreset(btn.dataset.cam));
    });

    $('btn-toggle-xray').addEventListener('click', (e) => {
      if (!viewer3d) return;
      const next = !viewer3d.xrayMode;
      viewer3d.setOptions({ xray: next });
      e.target.classList.toggle('active', next);
      updateCalculation(false);
    });

    $('btn-toggle-wire').addEventListener('click', (e) => {
      if (!viewer3d) return;
      const next = !viewer3d.wireframeMode;
      viewer3d.setOptions({ wireframe: next });
      e.target.classList.toggle('active', next);
      updateCalculation(false);
    });

    $('btn-toggle-axes').addEventListener('click', (e) => {
      if (!viewer3d) return;
      const next = !viewer3d.showAxes;
      viewer3d.setOptions({ showAxes: next });
      e.target.classList.toggle('active', next);
    });

    // Abaque search & quick send
    $('abaque-search').addEventListener('input', renderAbaqueTable);
    $('abaque-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-use-dn]');
      if (!btn) return;
      const dn = Number(btn.dataset.useDn);
      const target = btn.dataset.target;
      if (target === 'header') {
        state.piquage.headerDn = dn;
        syncInputsFromState();
        switchModule('piquage', true);
      } else if (target === 'branch') {
        state.piquage.branchDn = dn;
        syncInputsFromState();
        switchModule('piquage', true);
      } else if (target === 'bayonnette') {
        state.bayonnette.dn = dn;
        syncInputsFromState();
        switchModule('bayonnette', true);
      }
      switchMobileView('params');
    });

    // Offline indicator
    const updateOnlineStatus = () => {
      const el = $('offline-badge');
      if (navigator.onLine) {
        el.textContent = 'Hors-ligne prêt';
        el.classList.remove('is-offline');
      } else {
        el.textContent = 'Mode hors-ligne';
        el.classList.add('is-offline');
      }
    };
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    updateOnlineStatus();

    // PWA Install Prompt (Android Chrome)
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      $('btn-install-pwa').classList.remove('hidden');
    });

    $('btn-install-pwa').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('btn-install-pwa').classList.add('hidden');
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // Boot
  document.addEventListener('DOMContentLoaded', () => {
    initSelects();
    syncInputsFromState();
    viewer3d = new PipingViewer3D($('viewer3d-container'));
    bindEvents();
    switchMobileView(state.mobileView);
    switchModule(state.module, true);
    registerServiceWorker();
  });
})();
