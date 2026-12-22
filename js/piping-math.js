/**
 * Moteur de calcul géométrique pour tuyauterie industrielle :
 * 1. Piquage sur cylindre (droit, oblique, excentré)
 * 2. Baïonnette 2D / 3D (avec manchette ou coudes bout à bout 1 soudure)
 */
(function (global) {
  'use strict';

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  /**
   * Calcule le développement complet d'un piquage sur collecteur cylindrique.
   */
  function computePiquage(params) {
    const headerOd = Math.max(10, Number(params.headerOd) || 168.3);
    const headerEp = Math.max(0.5, Number(params.headerEp) || 4.5);
    const branchOd = Math.max(6, Number(params.branchOd) || 88.9);
    const branchEp = Math.max(0.5, Number(params.branchEp) || 3.2);
    const angleDeg = Math.min(90, Math.max(15, Number(params.angleDeg) || 90));
    const eccentricity = Number(params.eccentricity) || 0;
    const branchFiber = params.branchFiber || 'inner'; // 'inner' | 'neutral' | 'outer'
    const headerSurface = params.headerSurface || 'outer'; // 'outer' | 'inner'
    const numGen = Math.max(4, Number(params.numGen) || 12);
    const refHeight = Math.max(50, Number(params.refHeight) || Math.round(headerOd + 150));

    const alpha = angleDeg * DEG2RAD;
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);

    const Rc = headerSurface === 'inner'
      ? Math.max(2, (headerOd - 2 * headerEp) / 2)
      : headerOd / 2;

    let rb;
    if (branchFiber === 'inner') {
      rb = Math.max(1, (branchOd - 2 * branchEp) / 2);
    } else if (branchFiber === 'neutral') {
      rb = Math.max(1, (branchOd - branchEp) / 2);
    } else {
      rb = branchOd / 2;
    }

    const rOuterBranch = branchOd / 2;
    const rOuterHeader = headerOd / 2;

    const overhang = (Math.abs(eccentricity) + rb) > (Rc + 1e-6);
    const maxEcc = Math.max(0, Rc - rb);

    function evalAtTheta(theta) {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const y = eccentricity + rb * sinT;
      const radArg = Rc * Rc - y * y;
      const z = Math.sqrt(Math.max(0, radArg));
      const s = (z + rb * cosT * cosA) / sinA;
      const x = rb * cosT * sinA + s * cosA;
      const phiHeader = Math.atan2(y, z);
      return {
        theta,
        thetaDeg: theta * RAD2DEG,
        x,
        y,
        z,
        s,
        wrapX: rOuterBranch * theta,
        headerAxialX: x,
        headerArcY: rOuterHeader * phiHeader,
        phiHeaderDeg: phiHeader * RAD2DEG,
        valid: radArg >= -1e-6
      };
    }

    const highResN = 180;
    const curve = [];
    let sMin = Infinity;
    let sMax = -Infinity;
    let xMin = Infinity;
    let xMax = -Infinity;
    let hArcMin = Infinity;
    let hArcMax = -Infinity;

    for (let i = 0; i <= highResN; i++) {
      const theta = (2 * Math.PI * i) / highResN;
      const pt = evalAtTheta(theta);
      curve.push(pt);
      if (pt.s < sMin) sMin = pt.s;
      if (pt.s > sMax) sMax = pt.s;
      if (pt.headerAxialX < xMin) xMin = pt.headerAxialX;
      if (pt.headerAxialX > xMax) xMax = pt.headerAxialX;
      if (pt.headerArcY < hArcMin) hArcMin = pt.headerArcY;
      if (pt.headerArcY > hArcMax) hArcMax = pt.headerArcY;
    }

    for (const pt of curve) {
      pt.cutFromEnd = sMax - pt.s;
      pt.heightFromLow = pt.s - sMin;
      pt.lenFromRef = Math.max(0, refHeight - pt.s);
    }

    const generatrices = [];
    for (let i = 0; i < numGen; i++) {
      const theta = (2 * Math.PI * i) / numGen;
      const pt = evalAtTheta(theta);
      pt.index = i;
      pt.cutFromEnd = sMax - pt.s;
      pt.heightFromLow = pt.s - sMin;
      pt.lenFromRef = Math.max(0, refHeight - pt.s);
      pt.label = i === 0 ? 'Talon (+X)' :
                 (i * 360 / numGen === 90 ? 'Flanc (+Y)' :
                 (i * 360 / numGen === 180 ? 'Dos (-X)' :
                 (i * 360 / numGen === 270 ? 'Flanc (-Y)' : `G${i + 1}`)));
      generatrices.push(pt);
    }

    const circumference = Math.PI * branchOd;
    const saddleHeight = sMax - sMin;

    return {
      params: {
        headerOd, headerEp, branchOd, branchEp,
        angleDeg, eccentricity, branchFiber, headerSurface,
        numGen, refHeight
      },
      Rc,
      rb,
      overhang,
      maxEcc,
      circumference,
      sMin,
      sMax,
      saddleHeight,
      holeLengthX: xMax - xMin,
      holeArcWidthY: hArcMax - hArcMin,
      xMin, xMax, hArcMin, hArcMax,
      curve,
      generatrices
    };
  }

  /**
   * Calcule les longueurs d'arc de traçage pour couper un coude 90° du commerce à l'angle betaRad.
   */
  function computeElbowCutArcs(elbowRadius, pipeOd, betaRad) {
    const rHalf = pipeOd / 2;
    const rExt = elbowRadius + rHalf;
    const rInt = Math.max(0, elbowRadius - rHalf);
    return {
      angleDeg: betaRad * RAD2DEG,
      arcExt: rExt * betaRad,
      arcAxis: elbowRadius * betaRad,
      arcInt: rInt * betaRad
    };
  }

  /**
   * Résout 2*R*(1 - cos(beta)) + g*sin(beta) = D sur [0, pi/2] par dichotomie.
   */
  function solveButt2Angle(R, g, targetD) {
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) * 0.5;
      const val = 2 * R * (1 - Math.cos(mid)) + g * Math.sin(mid);
      if (val < targetD) lo = mid;
      else hi = mid;
    }
    return (lo + hi) * 0.5;
  }

  /**
   * Résout R*(1 - cos(beta)) + (R + g)*sin(beta) = targetY sur [0, pi/2] par dichotomie.
   */
  function solveCutH90VAngle(R, g, targetY) {
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) * 0.5;
      const val = R * (1 - Math.cos(mid)) + (R + g) * Math.sin(mid);
      if (val < targetY) lo = mid;
      else hi = mid;
    }
    return (lo + hi) * 0.5;
  }

  /**
   * Calcule une baïonnette 2D/3D (avec manchette ou coudes bout à bout 1 soudure).
   * Modes supportés :
   * - 'angle'   : baïonnette avec angle β imposé + manchette
   * - 'advance' : baïonnette avec avancement A imposé + manchette
   * - 'butt2'   : 2 coudes identiques bout à bout (1 seule soudure, sans manchette)
   * - 'butt90'  : 1 coude 90° + 1 coude coupé à β bout à bout (1 seule soudure, changement de direction)
   */
  function computeBayonnette(params) {
    const pipeOd = Math.max(10, Number(params.pipeOd) || 88.9);
    const pipeEp = Math.max(0.5, Number(params.pipeEp) || 3.2);
    const elbowRadius = Math.max(5, Number(params.elbowRadius) || 114);
    const mode = params.mode || 'angle';
    const offsetY = Number(params.offsetY) || 0;
    const offsetZ = Number(params.offsetZ) || 0;
    const weldGap = Math.max(0, Number(params.weldGap) ?? 2);

    const totalOffset = Math.sqrt(offsetY * offsetY + offsetZ * offsetZ);
    const rollAngleRad = Math.atan2(offsetZ, offsetY);
    const rollAngleDeg = rollAngleRad * RAD2DEG;

    // --- Mode 4 : Coude coupé + Coude 90° vertical (1 seule soudure) ---
    if (mode === 'butt90') {
      const order = params.butt90Order || 'cutH_90V'; // 'cutH_90V' (coude β horizontal + 90° vertical) | '90V_cut' (90° vertical + coude β pivoté)
      const targetMode = params.butt90Target || 'elbowAngle';

      if (order === 'cutH_90V') {
        const sideSign = (Number(params.butt90Side) === -1) ? -1 : 1; // +1 gauche/droite (+Y), -1 (-Y)
        const vertSign = (Number(params.butt90Vert) === -1) ? -1 : 1; // +1 haut (+Z), -1 bas (-Z)
        let betaRad;
        let feasible = true;
        let warnMsg = '';

        if (targetMode === 'offsetY') {
          const reqY = Math.abs(Number(params.offsetY) || 0);
          const maxY = 2 * elbowRadius + weldGap;
          if (reqY > maxY + 0.05) {
            feasible = false;
            warnMsg = `Déport latéral ΔY trop grand sans tube horizontal intercalé (max = ${maxY.toFixed(1)} mm pour R=${elbowRadius} mm).`;
            betaRad = Math.PI / 2;
          } else {
            betaRad = solveCutH90VAngle(elbowRadius, weldGap, reqY);
          }
        } else {
          const reqBeta = Number.isFinite(Number(params.angleDeg)) ? Number(params.angleDeg) : 45;
          betaRad = Math.min(90, Math.max(1, reqBeta)) * DEG2RAD;
        }

        const finX = elbowRadius * Math.sin(betaRad) + (elbowRadius + weldGap) * Math.cos(betaRad);
        const finY = sideSign * (elbowRadius * (1 - Math.cos(betaRad)) + (elbowRadius + weldGap) * Math.sin(betaRad));
        const finZ = vertSign * elbowRadius;

        const cutArcs = computeElbowCutArcs(elbowRadius, pipeOd, betaRad);
        const elbow90Arc = elbowRadius * (Math.PI / 2);
        const totalPipeDev = cutArcs.arcAxis + elbow90Arc;

        return {
          params: {
            pipeOd, pipeEp, elbowRadius, mode, offsetY: finY, offsetZ: finZ, weldGap,
            butt90Order: order, butt90Side: sideSign, butt90Vert: vertSign, butt90Target: targetMode
          },
          isButtJoint: true,
          butt90Order: order,
          sideSign,
          vertSign,
          totalOffset: Math.abs(finY),
          finX,
          finY,
          finZ,
          twistDeg: sideSign > 0 ? 90 : -90,
          twistRad: (sideSign > 0 ? 90 : -90) * DEG2RAD,
          rollAngleRad: 0,
          rollAngleDeg: 0,
          angleDeg: betaRad * RAD2DEG,
          angleRad: betaRad,
          exitAngleDeg: 90,
          advanceX: finX,
          centerToCenter: Math.sqrt(finX * finX + finY * finY + finZ * finZ),
          elbowTakeout: elbowRadius * Math.tan(betaRad / 2),
          elbow90Takeout: elbowRadius,
          manchetteRaw: weldGap,
          manchetteCut: 0,
          minOffset: 0,
          maxOffset: 2 * elbowRadius + weldGap,
          feasible,
          warnMsg,
          singleElbowArc: cutArcs.arcAxis,
          totalPipeDev,
          totalEnvelopeX: finX,
          cutArcs
        };
      }

      // Variante '90V_cut' : Coude 90° vertical + coude coupé à β avec rotation 3D φ
      const twistDeg = Number.isFinite(Number(params.butt90Twist)) ? Number(params.butt90Twist) : 90;
      const twistRad = twistDeg * DEG2RAD;
      let betaRad;
      let feasible = true;
      let warnMsg = '';

      if (targetMode === 'heightZ') {
        const reqZ = Number(params.offsetZ);
        const minZ = elbowRadius + weldGap;
        const maxZ = 2 * elbowRadius + weldGap;
        if (!Number.isFinite(reqZ) || reqZ < minZ - 0.05) {
          feasible = false;
          warnMsg = `Hauteur ΔZ trop faible pour coude 90° vertical + coude coupé (min = ${minZ.toFixed(1)} mm).`;
          betaRad = 0;
        } else if (reqZ > maxZ + 0.05) {
          feasible = false;
          warnMsg = `Hauteur ΔZ trop grande sans tube vertical intercalé (max = ${maxZ.toFixed(1)} mm pour R=${elbowRadius} mm).`;
          betaRad = Math.PI / 2;
        } else {
          const sinB = Math.min(1, Math.max(0, (reqZ - elbowRadius - weldGap) / elbowRadius));
          betaRad = Math.asin(sinB);
        }
      } else if (targetMode === 'exitSlope') {
        const slopeDeg = Math.min(89, Math.max(0, Number.isFinite(Number(params.exitAngleDeg)) ? Number(params.exitAngleDeg) : 45));
        betaRad = (90 - slopeDeg) * DEG2RAD;
      } else {
        const reqBeta = Number.isFinite(Number(params.angleDeg)) ? Number(params.angleDeg) : 45;
        betaRad = Math.min(90, Math.max(1, reqBeta)) * DEG2RAD;
      }

      const cosT = Math.cos(twistRad);
      const sinT = Math.sin(twistRad);
      const finX = elbowRadius + elbowRadius * (1 - Math.cos(betaRad)) * cosT;
      const finY = elbowRadius * (1 - Math.cos(betaRad)) * sinT;
      const finZ = elbowRadius + weldGap + elbowRadius * Math.sin(betaRad);
      const exitSlopeDeg = 90 - betaRad * RAD2DEG;

      const cutArcs = computeElbowCutArcs(elbowRadius, pipeOd, betaRad);
      const elbow90Arc = elbowRadius * (Math.PI / 2);
      const totalPipeDev = elbow90Arc + cutArcs.arcAxis;

      return {
        params: {
          pipeOd, pipeEp, elbowRadius, mode, offsetY: finY, offsetZ: finZ, weldGap,
          butt90Order: order, butt90Twist: twistDeg, butt90Target: targetMode, exitAngleDeg: exitSlopeDeg
        },
        isButtJoint: true,
        butt90Order: order,
        totalOffset: Math.sqrt(finY * finY + finZ * finZ),
        finX,
        finY,
        finZ,
        twistDeg,
        twistRad,
        rollAngleRad: twistRad,
        rollAngleDeg: twistDeg,
        angleDeg: betaRad * RAD2DEG,
        angleRad: betaRad,
        exitAngleDeg: exitSlopeDeg,
        advanceX: finX,
        centerToCenter: Math.sqrt(finX * finX + finY * finY + finZ * finZ),
        elbowTakeout: elbowRadius * Math.tan(betaRad / 2),
        elbow90Takeout: elbowRadius,
        manchetteRaw: weldGap,
        manchetteCut: 0,
        minOffset: elbowRadius + weldGap,
        maxOffset: 2 * elbowRadius + weldGap,
        feasible,
        warnMsg,
        singleElbowArc: cutArcs.arcAxis,
        totalPipeDev,
        totalEnvelopeX: finX,
        cutArcs
      };
    }

    // --- Mode 3 : 2 coudes identiques bout à bout parallèles (1 seule soudure, sans manchette) ---
    if (mode === 'butt2') {
      const maxD = 2 * elbowRadius + weldGap;
      let feasible = true;
      let warnMsg = '';
      let angleRad = 0;

      if (totalOffset > maxD + 0.05) {
        feasible = false;
        angleRad = Math.PI / 2;
        warnMsg = `Déport (${totalOffset.toFixed(1)} mm) > max réalisable avec 2 coudes bout à bout sans tube (${maxD.toFixed(1)} mm). Passez en mode Angle/Avancement pour intercaler une manchette.`;
      } else if (totalOffset > 0.01) {
        angleRad = solveButt2Angle(elbowRadius, weldGap, totalOffset);
      }

      const angleDeg = angleRad * RAD2DEG;
      const elbowTakeout = elbowRadius * Math.tan(angleRad / 2);
      const advanceX = totalOffset < 0.01 ? weldGap : (2 * elbowRadius * Math.sin(angleRad) + weldGap * Math.cos(angleRad));
      const axisAdvance = angleDeg > 0.05 ? totalOffset / Math.tan(angleRad) : weldGap;
      const centerToCenter = 2 * elbowTakeout + weldGap;
      const cutArcs = computeElbowCutArcs(elbowRadius, pipeOd, angleRad);
      const totalPipeDev = 2 * cutArcs.arcAxis;

      return {
        params: {
          pipeOd, pipeEp, elbowRadius, mode, offsetY, offsetZ, weldGap
        },
        isButtJoint: true,
        totalOffset,
        rollAngleRad,
        rollAngleDeg,
        angleDeg,
        angleRad,
        advanceX: axisAdvance,
        totalTangentLength: advanceX,
        centerToCenter,
        elbowTakeout,
        manchetteRaw: weldGap,
        manchetteCut: 0,
        minOffset: 0,
        maxOffset: maxD,
        feasible,
        warnMsg,
        singleElbowArc: cutArcs.arcAxis,
        totalPipeDev,
        totalEnvelopeX: advanceX,
        cutArcs
      };
    }

    // --- Modes 1 & 2 : Baïonnette classique avec manchette droite ---
    let angleRad;
    let angleDeg;
    let advanceX;
    let centerToCenter;

    if (mode === 'advance') {
      advanceX = Math.max(1, Number(params.advanceX) || 300);
      if (totalOffset < 0.01) {
        angleRad = 0;
        angleDeg = 0;
        centerToCenter = advanceX;
      } else {
        angleRad = Math.atan2(totalOffset, advanceX);
        angleDeg = angleRad * RAD2DEG;
        centerToCenter = Math.sqrt(totalOffset * totalOffset + advanceX * advanceX);
      }
    } else {
      angleDeg = Math.min(90, Math.max(5, Number(params.angleDeg) || 45));
      angleRad = angleDeg * DEG2RAD;
      const sinB = Math.sin(angleRad);
      const tanB = Math.tan(angleRad);
      centerToCenter = totalOffset / sinB;
      advanceX = angleDeg === 90 ? 0 : totalOffset / tanB;
    }

    const elbowTakeout = elbowRadius * Math.tan(angleRad / 2);
    const manchetteRaw = centerToCenter - 2 * elbowTakeout;
    const manchetteCut = manchetteRaw - 2 * weldGap;

    const minOffset = 2 * elbowRadius * (1 - Math.cos(angleRad)) + 2 * weldGap * Math.sin(angleRad);
    const feasible = totalOffset < 0.01 ? true : manchetteCut >= -0.05;
    const warnMsg = feasible
      ? ''
      : `Manchette négative (${manchetteCut.toFixed(1)} mm) : déport insuffisant pour ces coudes. Déport minimal requis = ${minOffset.toFixed(1)} mm (ou utilisez le mode « 2 coudes bout à bout »).`;

    const cutArcs = computeElbowCutArcs(elbowRadius, pipeOd, angleRad);
    const totalPipeDev = 2 * cutArcs.arcAxis + Math.max(0, manchetteCut);
    const totalEnvelopeX = advanceX + 2 * elbowTakeout;

    return {
      params: {
        pipeOd, pipeEp, elbowRadius, mode, offsetY, offsetZ, weldGap
      },
      isButtJoint: false,
      totalOffset,
      rollAngleRad,
      rollAngleDeg,
      angleDeg,
      angleRad,
      advanceX,
      centerToCenter,
      elbowTakeout,
      manchetteRaw,
      manchetteCut,
      minOffset,
      feasible,
      warnMsg,
      singleElbowArc: cutArcs.arcAxis,
      totalPipeDev,
      totalEnvelopeX,
      cutArcs
    };
  }

  /**
   * Génère un fichier SVG exact à l'échelle 1:1 (en millimètres) pour impression du gabarit.
   */
  function buildPiquageSvg1to1(res, viewMode = 'branch') {
    const pad = 18;
    if (viewMode === 'header') {
      const w = Math.max(40, res.holeLengthX) + pad * 2;
      const h = Math.max(40, res.holeArcWidthY) + pad * 2 + 22;
      const ox = pad - res.xMin;
      const oy = pad + 14 - res.hArcMin;

      const pts = res.curve.map(pt =>
        `${(ox + pt.headerAxialX).toFixed(2)},${(oy + pt.headerArcY).toFixed(2)}`
      ).join(' ');

      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}mm" height="${h.toFixed(1)}mm" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}">
  <rect x="0" y="0" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="#ffffff"/>
  <text x="${pad}" y="9" font-family="monospace" font-size="4.5" fill="#0f172a">DECOUPE COLLECTEUR DN (De=${res.params.headerOd}mm) / Piquage De=${res.params.branchOd}mm | Angle=${res.params.angleDeg}deg | Excentr.=${res.params.eccentricity}mm | Echelle 1:1</text>
  <line x1="${pad}" y1="${(oy).toFixed(2)}" x2="${(w - pad).toFixed(2)}" y2="${(oy).toFixed(2)}" stroke="#94a3b8" stroke-width="0.3" stroke-dasharray="3,2"/>
  <line x1="${ox.toFixed(2)}" y1="${pad + 10}" x2="${ox.toFixed(2)}" y2="${(h - 10).toFixed(2)}" stroke="#94a3b8" stroke-width="0.3" stroke-dasharray="3,2"/>
  <polygon points="${pts}" fill="none" stroke="#d97706" stroke-width="0.6"/>
  <line x1="${pad}" y1="${(h - 6).toFixed(2)}" x2="${(pad + 50).toFixed(2)}" y2="${(h - 6).toFixed(2)}" stroke="#0f172a" stroke-width="0.6"/>
  <text x="${pad + 52}" y="${(h - 4.8).toFixed(2)}" font-family="monospace" font-size="3.5" fill="#0f172a">Témoin 50 mm</text>
</svg>`;
    }

    const W = res.circumference;
    const H = Math.max(25, res.saddleHeight + 25);
    const svgW = W + pad * 2;
    const svgH = H + pad * 2 + 20;
    const topY = pad + 14;
    const curvePts = res.curve.map(pt => {
      const px = pad + pt.wrapX;
      const py = topY + 25 + pt.cutFromEnd;
      return `${px.toFixed(2)},${py.toFixed(2)}`;
    });

    const pathD = [
      `M ${pad.toFixed(2)},${topY.toFixed(2)}`,
      `L ${(pad + W).toFixed(2)},${topY.toFixed(2)}`,
      ...curvePts.slice().reverse().map(p => `L ${p}`),
      'Z'
    ].join(' ');

    const genLines = res.generatrices.map(g => {
      const gx = pad + g.wrapX;
      const gy = topY + 25 + g.cutFromEnd;
      return `<line x1="${gx.toFixed(2)}" y1="${topY.toFixed(2)}" x2="${gx.toFixed(2)}" y2="${gy.toFixed(2)}" stroke="#cbd5e1" stroke-width="0.25"/>
      <text x="${gx.toFixed(2)}" y="${(topY - 1.5).toFixed(2)}" font-family="monospace" font-size="3" text-anchor="middle" fill="#334155">${Math.round(g.thetaDeg)}°</text>`;
    }).join('\n  ');

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${svgW.toFixed(1)}mm" height="${svgH.toFixed(1)}mm" viewBox="0 0 ${svgW.toFixed(2)} ${svgH.toFixed(2)}">
  <rect x="0" y="0" width="${svgW.toFixed(2)}" height="${svgH.toFixed(2)}" fill="#ffffff"/>
  <text x="${pad}" y="8.5" font-family="monospace" font-size="4.2" fill="#0f172a">GABARIT PIQUAGE 1:1 | Coll De=${res.params.headerOd} | Piq De=${res.params.branchOd} (C=${W.toFixed(1)}mm) | Angle=${res.params.angleDeg}° | Exc=${res.params.eccentricity}mm</text>
  ${genLines}
  <line x1="${pad}" y1="${(topY + 25).toFixed(2)}" x2="${(pad + W).toFixed(2)}" y2="${(topY + 25).toFixed(2)}" stroke="#38bdf8" stroke-width="0.3" stroke-dasharray="2,2"/>
  <path d="${pathD}" fill="rgba(245,158,11,0.08)" stroke="#0f172a" stroke-width="0.55"/>
  <line x1="${pad}" y1="${(svgH - 5).toFixed(2)}" x2="${(pad + 100).toFixed(2)}" y2="${(svgH - 5).toFixed(2)}" stroke="#0f172a" stroke-width="0.7"/>
  <text x="${pad + 102}" y="${(svgH - 3.8).toFixed(2)}" font-family="monospace" font-size="3.5" fill="#0f172a">Règle témoin = 100 mm</text>
</svg>`;
  }

  global.PipingMath = {
    computePiquage,
    computeBayonnette,
    computeElbowCutArcs,
    buildPiquageSvg1to1
  };
})(window);
