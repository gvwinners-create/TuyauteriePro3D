/**
 * Rendu 2D interactif (SVG responsive) pour :
 * - Le développé à plat du piquage (Gabarit tube piquage + Découpe collecteur)
 * - Le schéma coté de la baïonnette dans le plan de déport
 */
(function (global) {
  'use strict';

  function renderPiquage2D(container, res, subMode = 'branch') {
    if (!container || !res) return;

    if (subMode === 'header') {
      const spanX = Math.max(60, res.holeLengthX);
      const spanY = Math.max(60, res.holeArcWidthY);
      const padX = Math.max(50, spanX * 0.45);
      const padY = Math.max(36, spanY * 0.35);
      const vw = spanX + padX * 2;
      const vh = spanY + padY * 2;
      const ox = padX - res.xMin;
      const oy = padY - res.hArcMin;
      const fSize = Math.max(5.5, Math.min(11, vw / 42));

      const pts = res.curve.map(pt =>
        `${(ox + pt.headerAxialX).toFixed(2)},${(oy + pt.headerArcY).toFixed(2)}`
      ).join(' ');

      container.innerHTML = `
        <svg class="svg-pattern" viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="xMidYMid meet">
          <defs>
            <pattern id="gridHeader" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" stroke-width="0.8"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="#0b1120"/>
          <rect x="${padX - 10}" y="${padY - 10}" width="${(spanX + 20).toFixed(1)}" height="${(spanY + 20).toFixed(1)}" fill="url(#gridHeader)"/>
          <line x1="${padX - 12}" y1="${oy.toFixed(1)}" x2="${(vw - padX + 12).toFixed(1)}" y2="${oy.toFixed(1)}" stroke="#38bdf8" stroke-width="1" stroke-dasharray="4,3"/>
          <line x1="${ox.toFixed(1)}" y1="${padY - 12}" x2="${ox.toFixed(1)}" y2="${(vh - padY + 12).toFixed(1)}" stroke="#38bdf8" stroke-width="1" stroke-dasharray="4,3"/>
          <polygon points="${pts}" fill="rgba(245, 158, 11, 0.14)" stroke="#f59e0b" stroke-width="${Math.max(1.2, vw / 120).toFixed(2)}"/>
          <text x="${(vw / 2).toFixed(1)}" y="${(padY * 0.5).toFixed(1)}" fill="#cbd5e1" font-size="${fSize.toFixed(1)}" font-family="monospace" text-anchor="middle">
            Ouverture : X = ${res.holeLengthX.toFixed(1)} mm × Arc Y = ${res.holeArcWidthY.toFixed(1)} mm
          </text>
          <text x="${(vw / 2).toFixed(1)}" y="${(vh - padY * 0.25).toFixed(1)}" fill="#64748b" font-size="${(fSize * 0.9).toFixed(1)}" font-family="monospace" text-anchor="middle">
            Axe Collecteur (X) — Sommet (+Z)
          </text>
        </svg>`;
      return;
    }

    // Mode développé du tube piquage
    const W = res.circumference;
    const band = Math.max(22, res.saddleHeight * 0.25);
    const H = Math.max(30, res.saddleHeight + band);
    const padX = Math.max(34, W * 0.1);
    const padY = Math.max(28, H * 0.22);
    const vw = W + padX * 2;
    const vh = H + padY * 2;
    const topY = padY;
    const cutStartY = topY + band;

    const curvePts = res.curve.map(pt => {
      const px = padX + pt.wrapX;
      const py = cutStartY + pt.cutFromEnd;
      return `${px.toFixed(2)},${py.toFixed(2)}`;
    });

    const areaPath = [
      `M ${padX.toFixed(2)},${topY.toFixed(2)}`,
      `L ${(padX + W).toFixed(2)},${topY.toFixed(2)}`,
      ...curvePts.slice().reverse().map(p => `L ${p}`),
      'Z'
    ].join(' ');

    const curveLine = `M ${curvePts.join(' L ')}`;

    const genMarkup = res.generatrices.map(g => {
      const gx = padX + g.wrapX;
      const gy = cutStartY + g.cutFromEnd;
      const showLabel = res.generatrices.length <= 16 || g.index % 2 === 0;
      const fSize = Math.max(7.5, Math.min(11, W / 30));
      return `
        <line x1="${gx.toFixed(1)}" y1="${topY.toFixed(1)}" x2="${gx.toFixed(1)}" y2="${gy.toFixed(1)}" stroke="#334155" stroke-width="0.9"/>
        <circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="${Math.max(1.8, W / 130).toFixed(1)}" fill="#f59e0b"/>
        ${showLabel ? `<text x="${gx.toFixed(1)}" y="${(topY - 5).toFixed(1)}" fill="#94a3b8" font-size="${fSize.toFixed(1)}" font-family="monospace" text-anchor="middle">${Math.round(g.thetaDeg)}°</text>` : ''}
      `;
    }).join('');

    const titleSize = Math.max(9, Math.min(13, vw / 34));

    container.innerHTML = `
      <svg class="svg-pattern" viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="xMidYMid meet">
        <rect width="100%" height="100%" fill="#0b1120"/>
        <path d="${areaPath}" fill="rgba(56, 189, 248, 0.12)" stroke="#38bdf8" stroke-width="${Math.max(1.2, vw / 240).toFixed(2)}"/>
        <line x1="${padX.toFixed(1)}" y1="${cutStartY.toFixed(1)}" x2="${(padX + W).toFixed(1)}" y2="${cutStartY.toFixed(1)}" stroke="#475569" stroke-width="${Math.max(0.8, vw / 320).toFixed(2)}" stroke-dasharray="4,3"/>
        ${genMarkup}
        <path d="${curveLine}" fill="none" stroke="#f59e0b" stroke-width="${Math.max(1.8, vw / 150).toFixed(2)}" stroke-linecap="round"/>
        <text x="${(vw / 2).toFixed(1)}" y="${(vh - 6).toFixed(1)}" fill="#cbd5e1" font-size="${titleSize.toFixed(1)}" font-family="monospace" text-anchor="middle">
          Circonférence C = ${W.toFixed(1)} mm | Profondeur max = ${res.saddleHeight.toFixed(1)} mm
        </text>
      </svg>`;
  }

  /**
   * Construit le panneau SVG du coude 90° à couper à l'angle β avec cotes Extrados, Neutre et Intrados.
   */
  function buildElbowCutInset(insetX, vh, insetW, res, fs) {
    if (!res.cutArcs || res.angleDeg <= 0.2 || res.angleDeg >= 89.9) return '';

    const R = Math.max(10, res.params.elbowRadius);
    const od = Math.max(6, res.params.pipeOd);
    const ratio = Math.min(0.42, Math.max(0.14, (od / 2) / R));
    const beta = res.angleRad;

    // Zone dessin du coude en haut du panneau, cotes légendées en bas
    const legendH = fs * 5.2;
    const availH = Math.max(80, vh - fs * 3.0 - legendH);
    const availW = Math.max(80, insetW - fs * 2.4);
    const rMax = Math.min(availW, availH) * 0.72;
    const rMid = rMax / (1 + ratio);
    const rExt = rMid * (1 + ratio);
    const rInt = Math.max(4, rMid * (1 - ratio));

    // Centre C en bas à droite de la zone de dessin : t=0 à gauche (vertical), t=90° en haut (horizontal)
    const cx = insetX + insetW * 0.5 + rMax * 0.42;
    const cy = fs * 2.4 + availH * 0.5 + rMax * 0.42;

    const ptAt = (r, t) => `${(cx - r * Math.cos(t)).toFixed(1)},${(cy - r * Math.sin(t)).toFixed(1)}`;
    const arcCmd = (r, t0, t1, sweep = 1) => {
      const large = Math.abs(t1 - t0) > Math.PI ? 1 : 0;
      return `A ${r.toFixed(1)},${r.toFixed(1)} 0 ${large},${sweep} ${ptAt(r, t1)}`;
    };

    // Chute coupée (de beta à 90°)
    const wastePath = `M ${ptAt(rInt, beta)} L ${ptAt(rExt, beta)} ${arcCmd(rExt, beta, Math.PI / 2, 1)} L ${ptAt(rInt, Math.PI / 2)} ${arcCmd(rInt, Math.PI / 2, beta, 0)} Z`;
    // Partie conservée (de 0 à beta)
    const keptPath = `M ${ptAt(rInt, 0)} L ${ptAt(rExt, 0)} ${arcCmd(rExt, 0, beta, 1)} L ${ptAt(rInt, beta)} ${arcCmd(rInt, beta, 0, 0)} Z`;

    const extArc = `M ${ptAt(rExt, 0)} ${arcCmd(rExt, 0, beta, 1)}`;
    const midArc = `M ${ptAt(rMid, 0)} ${arcCmd(rMid, 0, beta, 1)}`;
    const intArc = `M ${ptAt(rInt, 0)} ${arcCmd(rInt, 0, beta, 1)}`;

    // Points de repère au milieu des arcs conservés
    const tMid = beta * 0.5;
    const pExtMid = { x: cx - rExt * Math.cos(tMid), y: cy - rExt * Math.sin(tMid) };
    const pMidMid = { x: cx - rMid * Math.cos(tMid), y: cy - rMid * Math.sin(tMid) };
    const pIntMid = { x: cx - rInt * Math.cos(tMid), y: cy - rInt * Math.sin(tMid) };

    const legX = insetX + fs * 1.4;
    const legY0 = vh - legendH + fs * 0.5;
    const lineStep = fs * 1.45;
    const swArc = Math.max(1.8, fs * 0.22);

    return `
      <line x1="${insetX.toFixed(1)}" y1="${(fs * 0.8).toFixed(1)}" x2="${insetX.toFixed(1)}" y2="${(vh - fs * 0.8).toFixed(1)}" stroke="#334155" stroke-width="1.3" stroke-dasharray="5,4"/>
      <text x="${(insetX + insetW * 0.5).toFixed(1)}" y="${(fs * 1.6).toFixed(1)}" fill="#f59e0b" font-size="${fs.toFixed(1)}" font-weight="bold" font-family="monospace" text-anchor="middle">
        Coude 90° à couper → ${res.angleDeg.toFixed(1)}°
      </text>

      <!-- Chute (90° - β) -->
      <path d="${wastePath}" fill="rgba(71, 85, 105, 0.16)" stroke="#475569" stroke-width="${(swArc * 0.65).toFixed(1)}" stroke-dasharray="4,3"/>
      <!-- Partie conservée (0 .. β) -->
      <path d="${keptPath}" fill="rgba(245, 158, 11, 0.12)" stroke="none"/>
      <line x1="${(cx - rExt).toFixed(1)}" y1="${cy.toFixed(1)}" x2="${(cx - rInt).toFixed(1)}" y2="${cy.toFixed(1)}" stroke="#94a3b8" stroke-width="${(swArc * 0.7).toFixed(1)}"/>

      <!-- 3 arcs cotés -->
      <path d="${extArc}" fill="none" stroke="#f59e0b" stroke-width="${(swArc * 1.3).toFixed(1)}" stroke-linecap="round"/>
      <path d="${midArc}" fill="none" stroke="#38bdf8" stroke-width="${swArc.toFixed(1)}" stroke-dasharray="4,3"/>
      <path d="${intArc}" fill="none" stroke="#22c55e" stroke-width="${(swArc * 1.3).toFixed(1)}" stroke-linecap="round"/>

      <!-- Trait de coupe -->
      <line x1="${(cx - rInt * Math.cos(beta)).toFixed(1)}" y1="${(cy - rInt * Math.sin(beta)).toFixed(1)}" x2="${(cx - rExt * Math.cos(beta)).toFixed(1)}" y2="${(cy - rExt * Math.sin(beta)).toFixed(1)}" stroke="#f8fafc" stroke-width="${(swArc * 1.1).toFixed(1)}"/>

      <!-- Pastilles sur les 3 fibres -->
      <circle cx="${pExtMid.x.toFixed(1)}" cy="${pExtMid.y.toFixed(1)}" r="${(swArc * 1.1).toFixed(1)}" fill="#f59e0b"/>
      <circle cx="${pMidMid.x.toFixed(1)}" cy="${pMidMid.y.toFixed(1)}" r="${(swArc * 1.0).toFixed(1)}" fill="#38bdf8"/>
      <circle cx="${pIntMid.x.toFixed(1)}" cy="${pIntMid.y.toFixed(1)}" r="${(swArc * 1.1).toFixed(1)}" fill="#22c55e"/>

      <!-- Cotes Extrados / Neutre / Intrados -->
      <circle cx="${legX.toFixed(1)}" cy="${(legY0 - fs * 0.32).toFixed(1)}" r="${(fs * 0.32).toFixed(1)}" fill="#f59e0b"/>
      <text x="${(legX + fs * 0.7).toFixed(1)}" y="${legY0.toFixed(1)}" fill="#f59e0b" font-size="${fs.toFixed(1)}" font-weight="bold" font-family="monospace">Extrados : ${res.cutArcs.arcExt.toFixed(1)} mm</text>

      <circle cx="${legX.toFixed(1)}" cy="${(legY0 + lineStep - fs * 0.32).toFixed(1)}" r="${(fs * 0.32).toFixed(1)}" fill="#38bdf8"/>
      <text x="${(legX + fs * 0.7).toFixed(1)}" y="${(legY0 + lineStep).toFixed(1)}" fill="#38bdf8" font-size="${fs.toFixed(1)}" font-weight="bold" font-family="monospace">Neutre   : ${res.cutArcs.arcAxis.toFixed(1)} mm</text>

      <circle cx="${legX.toFixed(1)}" cy="${(legY0 + lineStep * 2 - fs * 0.32).toFixed(1)}" r="${(fs * 0.32).toFixed(1)}" fill="#22c55e"/>
      <text x="${(legX + fs * 0.7).toFixed(1)}" y="${(legY0 + lineStep * 2).toFixed(1)}" fill="#22c55e" font-size="${fs.toFixed(1)}" font-weight="bold" font-family="monospace">Intrados : ${res.cutArcs.arcInt.toFixed(1)} mm</text>
    `;
  }

  function renderBayonnette2D(container, res) {
    if (!container || !res) return;

    const R = res.params.elbowRadius;
    const od = res.params.pipeOd;
    const sw = Math.max(4, Math.min(20, od * 0.22));
    const hasCutInset = !!(res.cutArcs && res.angleDeg > 0.2 && res.angleDeg < 89.9);

    // --- Mode Coude coupé + Coude 90° vertical (1 soudure) ---
    if (res.params.mode === 'butt90') {
      const beta = res.angleRad;
      const g = res.params.weldGap || 0;
      const stub = Math.max(45, od * 0.65);
      const isCutFirst = res.butt90Order === 'cutH_90V';

      const pStart = { x: -stub, y: 0, z: 0 };
      let pts1 = [];
      let pts2 = [];
      let p1End, p2Start, p2End, pFinish, weldPt, col1, col2, footerText;

      if (isCutFirst) {
        const sY = res.sideSign || 1;
        const sZ = res.vertSign || 1;
        for (let i = 0; i <= 24; i++) {
          const t = beta * (i / 24);
          pts1.push({ x: R * Math.sin(t), y: sY * R * (1 - Math.cos(t)), z: 0 });
        }
        p1End = pts1[pts1.length - 1];
        const tx = Math.cos(beta);
        const ty = sY * Math.sin(beta);
        p2Start = { x: p1End.x + g * tx, y: p1End.y + g * ty, z: 0 };
        for (let i = 0; i <= 24; i++) {
          const t = (Math.PI / 2) * (i / 24);
          pts2.push({
            x: p2Start.x + R * Math.sin(t) * tx,
            y: p2Start.y + R * Math.sin(t) * ty,
            z: sZ * R * (1 - Math.cos(t))
          });
        }
        p2End = pts2[pts2.length - 1];
        pFinish = { x: p2End.x, y: p2End.y, z: p2End.z + sZ * stub };
        weldPt = { x: p1End.x + g * 0.5 * tx, y: p1End.y + g * 0.5 * ty, z: 0 };
        col1 = '#f59e0b';
        col2 = '#38bdf8';
        footerText = `Coude ${res.angleDeg.toFixed(1)}° horiz. + Coude 90° vert. | ΔX=${res.finX.toFixed(1)} ΔY=${res.finY.toFixed(1)} ΔZ=${res.finZ.toFixed(1)} mm`;
      } else {
        const twistRad = res.twistRad || 0;
        const cosT = Math.cos(twistRad);
        const sinT = Math.sin(twistRad);
        for (let i = 0; i <= 24; i++) {
          const t = (Math.PI / 2) * (i / 24);
          pts1.push({ x: R * Math.sin(t), y: 0, z: R - R * Math.cos(t) });
        }
        p1End = pts1[pts1.length - 1];
        p2Start = { x: R, y: 0, z: R + g };
        for (let i = 0; i <= 24; i++) {
          const t = beta * (i / 24);
          pts2.push({
            x: R + R * (1 - Math.cos(t)) * cosT,
            y: R * (1 - Math.cos(t)) * sinT,
            z: R + g + R * Math.sin(t)
          });
        }
        p2End = pts2[pts2.length - 1];
        pFinish = {
          x: p2End.x + stub * Math.sin(beta) * cosT,
          y: p2End.y + stub * Math.sin(beta) * sinT,
          z: p2End.z + stub * Math.cos(beta)
        };
        weldPt = { x: p1End.x, y: 0, z: p1End.z + g * 0.5 };
        col1 = '#38bdf8';
        col2 = '#f59e0b';
        footerText = `Coude 90° vertical + Coude ${res.angleDeg.toFixed(1)}° | Pente=${res.exitAngleDeg.toFixed(1)}° | ΔX=${res.finX.toFixed(1)} ΔY=${res.finY.toFixed(1)} mm`;
      }

      const allPts = [pStart, ...pts1, p2Start, ...pts2, pFinish];

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of allPts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }

      const wX = Math.max(150, maxX - minX);
      const hZ = Math.max(120, maxZ - minZ);
      const hY = Math.max(120, maxY - minY);
      const maxH = Math.max(hZ, hY);
      const gapPane = 80;
      const padX = 48;
      const padY = 50;
      const baseW = wX * 2 + gapPane + padX * 2;
      const vh = Math.max(240, maxH + padY * 2);
      const fs = Math.max(9.5, Math.min(13.5, Math.min(baseW, vh * 2.2) / 50));
      const insetW = hasCutInset ? Math.max(230, vh * 0.95) : 0;
      const vw = baseW + insetW;
      const rightOffX = padX + wX + gapPane;

      const toElev = (p) => `${(padX + p.x - minX).toFixed(1)},${(vh - padY - (p.z - minZ) - (vh - padY * 2 - hZ) * 0.5).toFixed(1)}`;
      const toPlan = (p) => `${(rightOffX + p.x - minX).toFixed(1)},${(vh - padY - (p.y - minY) - (vh - padY * 2 - hY) * 0.5).toFixed(1)}`;

      const elev0 = `M ${toElev(pStart)} L ${toElev({ x: 0, y: 0, z: 0 })}`;
      const elev1 = `M ${toElev({ x: 0, y: 0, z: 0 })} ` + pts1.map(p => `L ${toElev(p)}`).join(' ');
      const elev2 = `M ${toElev(p2Start)} ` + pts2.map(p => `L ${toElev(p)}`).join(' ') + ` L ${toElev(pFinish)}`;
      const plan0 = `M ${toPlan(pStart)} L ${toPlan({ x: 0, y: 0, z: 0 })}`;
      const plan1 = `M ${toPlan({ x: 0, y: 0, z: 0 })} ` + pts1.map(p => `L ${toPlan(p)}`).join(' ');
      const plan2 = `M ${toPlan(p2Start)} ` + pts2.map(p => `L ${toPlan(p)}`).join(' ') + ` L ${toPlan(pFinish)}`;
      const weldElev = toElev(weldPt).split(',');
      const weldPlan = toPlan(weldPt).split(',');
      const cutInsetMarkup = hasCutInset ? buildElbowCutInset(baseW, vh, insetW, res, fs) : '';

      container.innerHTML = `
        <svg class="svg-pattern" viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="xMidYMid meet">
          <rect width="100%" height="100%" fill="#0b1120"/>
          <line x1="${(padX + wX + gapPane * 0.5).toFixed(1)}" y1="${(padY * 0.7).toFixed(1)}" x2="${(padX + wX + gapPane * 0.5).toFixed(1)}" y2="${(vh - padY * 0.5).toFixed(1)}" stroke="#1e293b" stroke-width="1.5" stroke-dasharray="6,4"/>

          <!-- Vue Élévation (X / Z) -->
          <path d="${elev0}" fill="none" stroke="#38bdf8" stroke-width="${sw.toFixed(1)}" stroke-linecap="butt"/>
          <path d="${elev1}" fill="none" stroke="${col1}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"/>
          <path d="${elev2}" fill="none" stroke="${col2}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"/>
          <circle cx="${weldElev[0]}" cy="${weldElev[1]}" r="${(sw * 0.5).toFixed(1)}" fill="#fef08a"/>
          <text x="${(padX + wX * 0.5).toFixed(1)}" y="${(fs * 1.6).toFixed(1)}" fill="#38bdf8" font-size="${fs.toFixed(1)}" font-family="monospace" text-anchor="middle">
            Face (X/Z) • ΔZ=${res.finZ.toFixed(1)} mm
          </text>

          <!-- Vue de dessus (X / Y) -->
          <path d="${plan0}" fill="none" stroke="#38bdf8" stroke-width="${sw.toFixed(1)}" stroke-linecap="butt"/>
          <path d="${plan1}" fill="none" stroke="${col1}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"/>
          <path d="${plan2}" fill="none" stroke="${col2}" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"/>
          <circle cx="${weldPlan[0]}" cy="${weldPlan[1]}" r="${(sw * 0.5).toFixed(1)}" fill="#fef08a"/>
          <text x="${(rightOffX + wX * 0.5).toFixed(1)}" y="${(fs * 1.6).toFixed(1)}" fill="#22c55e" font-size="${fs.toFixed(1)}" font-family="monospace" text-anchor="middle">
            ${isCutFirst ? `Dessus (X/Y) • ΔY=${res.finY.toFixed(1)} mm` : `Dessus (X/Y) • Roulis ${res.twistDeg.toFixed(0)}°`}
          </text>

          <text x="${(baseW / 2).toFixed(1)}" y="${(vh - fs * 0.7).toFixed(1)}" fill="#f59e0b" font-size="${fs.toFixed(1)}" font-family="monospace" text-anchor="middle">
            ${footerText}
          </text>
          ${cutInsetMarkup}
        </svg>`;
      return;
    }

    const A = Math.max(40, res.advanceX);
    const D = Math.max(20, res.totalOffset);
    const k = res.elbowTakeout;
    const stub = Math.max(45, od * 0.7);
    const totalW = stub * 2 + A + k * 2;
    const totalH = D + od * 1.4;
    const padX = Math.max(45, totalW * 0.14);
    const padY = Math.max(48, totalH * 0.25);

    const baseW = Math.max(320, totalW + padX * 2);
    const vh = Math.max(230, totalH + padY * 2);
    const fs = Math.max(10, Math.min(15, baseW / 34));
    const insetW = hasCutInset ? Math.max(230, vh * 0.98) : 0;
    const vw = baseW + insetW;

    const extraX = (baseW - (totalW + padX * 2)) * 0.5;
    const x0 = padX + extraX;
    const y0 = vh * 0.5 + D * 0.5;
    const x1 = x0 + stub; // tangent entrée coude 1
    const ix1 = x1 + k;   // intersection coude 1
    const iy1 = y0;
    const ix2 = ix1 + A;  // intersection coude 2
    const iy2 = y0 - D;
    const x2 = ix2 + k;   // tangent sortie coude 2
    const xEnd = x2 + stub;

    // Points tangent manchette / soudure
    const ux = res.centerToCenter > 0 ? A / res.centerToCenter : 1;
    const uy = res.centerToCenter > 0 ? -D / res.centerToCenter : 0;
    const w1x = ix1 + k * ux;
    const w1y = iy1 + k * uy;
    const w2x = ix2 - k * ux;
    const w2y = iy2 - k * uy;

    const isButt2 = res.params.mode === 'butt2';
    const midWx = (w1x + w2x) / 2;
    const midWy = (w1y + w2y) / 2;

    const middleMarkup = isButt2
      ? `<circle cx="${midWx.toFixed(1)}" cy="${midWy.toFixed(1)}" r="${(sw * 0.5).toFixed(1)}" fill="#fef08a"/>
         <text x="${(midWx - fs * 0.6).toFixed(1)}" y="${(midWy - fs * 0.8).toFixed(1)}" fill="#f59e0b" font-size="${(fs * 1.05).toFixed(1)}" font-weight="bold" font-family="monospace" text-anchor="end">2 coudes à ${res.angleDeg.toFixed(1)}° (1 soudure)</text>`
      : `<line x1="${w1x.toFixed(1)}" y1="${w1y.toFixed(1)}" x2="${w2x.toFixed(1)}" y2="${w2y.toFixed(1)}" stroke="#f59e0b" stroke-width="${sw.toFixed(1)}"/>
         <circle cx="${w1x.toFixed(1)}" cy="${w1y.toFixed(1)}" r="${(sw * 0.42).toFixed(1)}" fill="#fef08a"/>
         <circle cx="${w2x.toFixed(1)}" cy="${w2y.toFixed(1)}" r="${(sw * 0.42).toFixed(1)}" fill="#fef08a"/>
         <text x="${(midWx - fs * 0.6).toFixed(1)}" y="${(midWy - fs * 0.8).toFixed(1)}" fill="#f59e0b" font-size="${(fs * 1.05).toFixed(1)}" font-weight="bold" font-family="monospace" text-anchor="end">Manchette = ${res.manchetteCut.toFixed(1)} mm</text>`;

    const cutInsetMarkup = hasCutInset ? buildElbowCutInset(baseW, vh, insetW, res, fs * 0.92) : '';

    container.innerHTML = `
      <svg class="svg-pattern" viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}" preserveAspectRatio="xMidYMid meet">
        <rect width="100%" height="100%" fill="#0b1120"/>
        <!-- Lignes de construction axe à axe -->
        <line x1="${ix1.toFixed(1)}" y1="${iy1.toFixed(1)}" x2="${ix2.toFixed(1)}" y2="${iy1.toFixed(1)}" stroke="#334155" stroke-width="1.2" stroke-dasharray="5,4"/>
        <line x1="${ix2.toFixed(1)}" y1="${iy1.toFixed(1)}" x2="${ix2.toFixed(1)}" y2="${iy2.toFixed(1)}" stroke="#334155" stroke-width="1.2" stroke-dasharray="5,4"/>
        <line x1="${ix1.toFixed(1)}" y1="${iy1.toFixed(1)}" x2="${ix2.toFixed(1)}" y2="${iy2.toFixed(1)}" stroke="#475569" stroke-width="1" stroke-dasharray="3,3"/>

        <!-- Tuyau amont + coude 1 + coude 2 + aval -->
        <path d="M ${x0.toFixed(1)},${y0.toFixed(1)} L ${x1.toFixed(1)},${y0.toFixed(1)} Q ${ix1.toFixed(1)},${iy1.toFixed(1)} ${w1x.toFixed(1)},${w1y.toFixed(1)}" fill="none" stroke="#38bdf8" stroke-width="${sw.toFixed(1)}" stroke-linecap="butt"/>
        <path d="M ${w2x.toFixed(1)},${w2y.toFixed(1)} Q ${ix2.toFixed(1)},${iy2.toFixed(1)} ${x2.toFixed(1)},${iy2.toFixed(1)} L ${xEnd.toFixed(1)},${iy2.toFixed(1)}" fill="none" stroke="${isButt2 ? '#f59e0b' : '#38bdf8'}" stroke-width="${sw.toFixed(1)}" stroke-linecap="butt"/>
        ${middleMarkup}

        <!-- Cotes principales -->
        <text x="${((ix1 + ix2) / 2).toFixed(1)}" y="${(iy1 + fs * 1.4).toFixed(1)}" fill="#38bdf8" font-size="${fs.toFixed(1)}" font-family="monospace" text-anchor="middle">${isButt2 ? 'A axe' : 'A'} = ${res.advanceX.toFixed(1)} mm</text>
        <text x="${(ix2 + fs * 0.6).toFixed(1)}" y="${((iy1 + iy2) / 2).toFixed(1)}" fill="#38bdf8" font-size="${fs.toFixed(1)}" font-family="monospace" text-anchor="start">D = ${res.totalOffset.toFixed(1)} mm</text>
        <text x="${(baseW / 2).toFixed(1)}" y="${(fs * 1.5).toFixed(1)}" fill="#cbd5e1" font-size="${fs.toFixed(1)}" font-family="monospace" text-anchor="middle">
          β = ${res.angleDeg.toFixed(1)}° | k = ${res.elbowTakeout.toFixed(1)} mm | E = ${res.centerToCenter.toFixed(1)} mm
        </text>
        ${cutInsetMarkup}
      </svg>`;
  }

  global.Pattern2D = {
    renderPiquage2D,
    renderBayonnette2D
  };
})(window);
