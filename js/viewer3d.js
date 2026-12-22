/**
 * Moteur de visualisation 3D interactif (Three.js + OrbitControls locaux)
 * Supporte : Piquage sur cylindre (droit, oblique, excentré) & Baïonnette 2D/3D.
 */
(function (global) {
  'use strict';

  function mathToThree(x, y, z) {
    // Repère tuyauterie : X = axe flux, Y = déport horizontal, Z = haut
    // Repère Three.js : X = X, Y = Z (haut), Z = -Y
    return new THREE.Vector3(x, z, -y);
  }

  class PipingViewer3D {
    constructor(containerEl) {
      this.container = containerEl;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x0b1120);

      const w = Math.max(200, containerEl.clientWidth || 400);
      const h = Math.max(200, containerEl.clientHeight || 360);

      this.camera = new THREE.PerspectiveCamera(42, w / h, 1, 20000);
      this.camera.position.set(320, 260, 360);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
      this.container.appendChild(this.renderer.domElement);

      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.screenSpacePanning = true;
      this.controls.minDistance = 40;
      this.controls.maxDistance = 6000;

      this._setupLights();
      this._setupHelpers();

      this.modelGroup = new THREE.Group();
      this.axesOverlayGroup = new THREE.Group();
      this.scene.add(this.modelGroup);
      this.scene.add(this.axesOverlayGroup);

      this.xrayMode = false;
      this.showAxes = true;
      this.wireframeMode = false;
      this.lastBoundsRadius = 250;
      this.lastCenter = new THREE.Vector3(0, 0, 0);

      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.container);

      this._animate = this._animate.bind(this);
      this._animate();
    }

    _setupLights() {
      const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.85);
      this.scene.add(hemi);

      const dir1 = new THREE.DirectionalLight(0xffffff, 0.9);
      dir1.position.set(400, 600, 450);
      this.scene.add(dir1);

      const dir2 = new THREE.DirectionalLight(0x93c5fd, 0.45);
      dir2.position.set(-450, 250, -350);
      this.scene.add(dir2);
    }

    _setupHelpers() {
      this.gridHelper = new THREE.GridHelper(1200, 24, 0x334155, 0x1e293b);
      this.gridHelper.position.y = -200;
      this.scene.add(this.gridHelper);
    }

    resize() {
      if (!this.container) return;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      if (w < 10 || h < 10) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }

    _animate() {
      requestAnimationFrame(this._animate);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    }

    _clearGroup(grp) {
      while (grp.children.length > 0) {
        const obj = grp.children[0];
        grp.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else obj.material.dispose();
        }
      }
    }

    setOptions({ xray, showAxes, wireframe }) {
      if (typeof xray === 'boolean') this.xrayMode = xray;
      if (typeof showAxes === 'boolean') {
        this.showAxes = showAxes;
        this.axesOverlayGroup.visible = showAxes;
      }
      if (typeof wireframe === 'boolean') this.wireframeMode = wireframe;
    }

    setCameraPreset(preset) {
      const r = this.lastBoundsRadius * 2.4;
      const c = this.lastCenter;
      this.controls.target.copy(c);
      if (preset === 'iso') {
        this.camera.position.set(c.x + r * 0.65, c.y + r * 0.55, c.z + r * 0.72);
      } else if (preset === 'front') {
        this.camera.position.set(c.x, c.y + r * 0.05, c.z + r);
      } else if (preset === 'top') {
        this.camera.position.set(c.x, c.y + r * 1.1, c.z + 0.01);
      } else if (preset === 'side') {
        this.camera.position.set(c.x + r, c.y + r * 0.05, c.z);
      }
      this.camera.lookAt(c);
      this.controls.update();
    }

    /**
     * Crée un cylindre creux (paroi extérieure + paroi intérieure + anneaux d'extrémité) le long de Y puis orienté.
     */
    _createHollowCylinder(rOut, rIn, length, segs, material) {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, Math.max(0.5, rIn), 0, Math.PI * 2, true);
      shape.holes.push(hole);

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: length,
        bevelEnabled: false,
        curveSegments: segs,
        steps: 1
      });
      geom.translate(0, 0, -length / 2);
      return new THREE.Mesh(geom, material);
    }

    /**
     * Construit le piquage 3D coupé exactement selon la courbe de gueule de loup.
     */
    renderPiquage(res, autoFrame = false) {
      this._clearGroup(this.modelGroup);
      this._clearGroup(this.axesOverlayGroup);

      const { headerOd, headerEp, branchOd, branchEp, angleDeg, eccentricity, refHeight } = res.params;
      const RcOut = headerOd / 2;
      const RcIn = Math.max(1, RcOut - headerEp);
      const rbOut = branchOd / 2;
      const rbIn = Math.max(1, rbOut - branchEp);

      const alpha = angleDeg * Math.PI / 180;
      const sinA = Math.sin(alpha);
      const cosA = Math.cos(alpha);
      const uVec = new THREE.Vector3(cosA, 0, sinA);
      const e1 = new THREE.Vector3(sinA, 0, -cosA);
      const e2 = new THREE.Vector3(0, 1, 0);

      // Longueur visuelle du collecteur pour bien encadrer le piquage
      const headerHalfLen = Math.max(headerOd * 1.4, Math.abs(res.xMax) + branchOd, Math.abs(res.xMin) + branchOd, 160);
      const headerCenterX = (res.xMin + res.xMax) / 2;
      const headerLen = headerHalfLen * 2;

      const matHeader = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.45,
        roughness: 0.38,
        transparent: this.xrayMode,
        opacity: this.xrayMode ? 0.35 : 1.0,
        wireframe: this.wireframeMode,
        side: THREE.DoubleSide
      });

      const matBranch = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.55,
        roughness: 0.3,
        transparent: this.xrayMode,
        opacity: this.xrayMode ? 0.65 : 1.0,
        wireframe: this.wireframeMode,
        side: THREE.DoubleSide
      });

      // Collecteur orienté le long de X (ExtrudeGeometry est selon Z -> rotation Y de +90°)
      const headerMesh = this._createHollowCylinder(RcOut, RcIn, headerLen, 56, matHeader);
      headerMesh.rotation.y = Math.PI / 2;
      headerMesh.position.set(headerCenterX, 0, 0);
      this.modelGroup.add(headerMesh);

      // Géométrie paramétrique exacte du tube piquage coupé en gueule de loup
      const N = 128;
      const sTop = Math.max(res.sMax + 35, refHeight);
      const RcSurf = res.Rc;
      const rbRef = res.rb;

      function calcS(theta) {
        const y = eccentricity + rbRef * Math.sin(theta);
        const z = Math.sqrt(Math.max(0, RcSurf * RcSurf - y * y));
        return (z + rbRef * Math.cos(theta) * cosA) / sinA;
      }

      const positions = [];
      const indices = [];

      // Anneaux : 0 = bas ext, 1 = haut ext, 2 = bas int, 3 = haut int
      for (let i = 0; i <= N; i++) {
        const theta = (2 * Math.PI * i) / N;
        const cT = Math.cos(theta);
        const sT = Math.sin(theta);
        const sBot = calcS(theta);

        const radialDir = new THREE.Vector3()
          .addScaledVector(e1, cT)
          .addScaledVector(e2, sT);

        const axisBot = new THREE.Vector3(0, eccentricity, 0).addScaledVector(uVec, sBot);
        const axisTop = new THREE.Vector3(0, eccentricity, 0).addScaledVector(uVec, sTop);

        const pBotOut = axisBot.clone().addScaledVector(radialDir, rbOut);
        const pTopOut = axisTop.clone().addScaledVector(radialDir, rbOut);
        const pBotIn  = axisBot.clone().addScaledVector(radialDir, rbIn);
        const pTopIn  = axisTop.clone().addScaledVector(radialDir, rbIn);

        [pBotOut, pTopOut, pBotIn, pTopIn].forEach(p => {
          const v = mathToThree(p.x, p.y, p.z);
          positions.push(v.x, v.y, v.z);
        });
      }

      for (let i = 0; i < N; i++) {
        const a = i * 4;
        const b = (i + 1) * 4;
        // Paroi extérieure
        indices.push(a + 0, b + 0, a + 1, b + 0, b + 1, a + 1);
        // Paroi intérieure
        indices.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
        // Face supérieure (bout droit du tube)
        indices.push(a + 1, b + 1, a + 3, b + 1, b + 3, a + 3);
        // Face inférieure (chanfrein / coupe gueule de loup)
        indices.push(a + 0, a + 2, b + 0, b + 0, a + 2, b + 2);
      }

      const branchGeom = new THREE.BufferGeometry();
      branchGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      branchGeom.setIndex(indices);
      branchGeom.computeVertexNormals();

      const branchMesh = new THREE.Mesh(branchGeom, matBranch);
      this.modelGroup.add(branchMesh);

      // Ligne lumineuse de la soudure / gueule de loup
      const seamPts = res.curve.map(pt => mathToThree(pt.x, pt.y, pt.z));
      const seamGeom = new THREE.BufferGeometry().setFromPoints(seamPts);
      const seamMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2 });
      this.modelGroup.add(new THREE.Line(seamGeom, seamMat));

      // Génératrices principales (0° Talon, 90° Flanc, 180° Dos, 270° Flanc)
      [0, 90, 180, 270].forEach(deg => {
        const theta = deg * Math.PI / 180;
        const sBot = calcS(theta);
        const radial = new THREE.Vector3()
          .addScaledVector(e1, Math.cos(theta))
          .addScaledVector(e2, Math.sin(theta));
        const p1 = new THREE.Vector3(0, eccentricity, 0).addScaledVector(uVec, sBot).addScaledVector(radial, rbOut + 0.6);
        const p2 = new THREE.Vector3(0, eccentricity, 0).addScaledVector(uVec, sTop).addScaledVector(radial, rbOut + 0.6);
        const gGeom = new THREE.BufferGeometry().setFromPoints([
          mathToThree(p1.x, p1.y, p1.z),
          mathToThree(p2.x, p2.y, p2.z)
        ]);
        const col = deg === 0 ? 0xf59e0b : 0x64748b;
        this.axesOverlayGroup.add(new THREE.Line(gGeom, new THREE.LineBasicMaterial({ color: col })));
      });

      // Axes centraux
      const hAxisPts = [
        mathToThree(headerCenterX - headerHalfLen - 25, 0, 0),
        mathToThree(headerCenterX + headerHalfLen + 25, 0, 0)
      ];
      this.axesOverlayGroup.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(hAxisPts),
        new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 10, gapSize: 6 })
      ));

      const bAxisStart = mathToThree(0, eccentricity, 0);
      const bAxisEnd = new THREE.Vector3(0, eccentricity, 0).addScaledVector(uVec, sTop + 30);
      const bAxisLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([bAxisStart, mathToThree(bAxisEnd.x, bAxisEnd.y, bAxisEnd.z)]),
        new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 10, gapSize: 6 })
      );
      bAxisLine.computeLineDistances();
      this.axesOverlayGroup.add(bAxisLine);

      // Mettre à jour la grille et le cadrage
      this.gridHelper.position.y = -RcOut - 20;
      const box = new THREE.Box3().setFromObject(this.modelGroup);
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);
      this.lastCenter.copy(sphere.center);
      this.lastBoundsRadius = Math.max(80, sphere.radius);

      if (autoFrame) {
        this.setCameraPreset('iso');
      }
    }

    /**
     * Construit la baïonnette 3D avec deux coudes cintrés, manchette, joints soudés et cotes.
     */
    renderBayonnette(res, autoFrame = false) {
      this._clearGroup(this.modelGroup);
      this._clearGroup(this.axesOverlayGroup);

      const { pipeOd, pipeEp, elbowRadius, offsetY, offsetZ, mode, weldGap } = res.params;
      const rOut = pipeOd / 2;
      const beta = res.angleRad;
      const gamma = res.rollAngleRad;
      const k = res.elbowTakeout;
      const R = elbowRadius;
      const stub = Math.max(80, pipeOd * 1.4);

      const eX = new THREE.Vector3(1, 0, 0);
      const eD = new THREE.Vector3(0, Math.cos(gamma), Math.sin(gamma));

      const matMain = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.5,
        roughness: 0.34,
        transparent: this.xrayMode,
        opacity: this.xrayMode ? 0.5 : 1.0,
        wireframe: this.wireframeMode
      });

      const matManchette = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.45,
        roughness: 0.35,
        transparent: this.xrayMode,
        opacity: this.xrayMode ? 0.7 : 1.0,
        wireframe: this.wireframeMode
      });

      const weldMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.3, roughness: 0.4 });

      const buildTubeFromPts = (pts, mat, tubularSegs = 32) => {
        const threePts = pts.map(p => mathToThree(p.x, p.y, p.z));
        const curve = new THREE.CatmullRomCurve3(threePts, false, 'centripetal', 0.1);
        const geom = new THREE.TubeGeometry(curve, tubularSegs, rOut, 32, false);
        return new THREE.Mesh(geom, mat);
      };

      const buildCylinderBetween = (pA, pB, mat) => {
        const vA = mathToThree(pA.x, pA.y, pA.z);
        const vB = mathToThree(pB.x, pB.y, pB.z);
        const dir = new THREE.Vector3().subVectors(vB, vA);
        const len = dir.length();
        if (len < 0.5) return null;
        const geom = new THREE.CylinderGeometry(rOut, rOut, len, 32, 1, false);
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.copy(vA).addScaledVector(dir, 0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        return mesh;
      };

      const addWeldRing = (posMath, dirMath) => {
        const ringGeom = new THREE.TorusGeometry(rOut * 1.02, Math.max(1.5, pipeEp * 0.45), 10, 32);
        const ring = new THREE.Mesh(ringGeom, weldMat);
        ring.position.copy(mathToThree(posMath.x, posMath.y, posMath.z));
        const tanThree = mathToThree(dirMath.x, dirMath.y, dirMath.z).normalize();
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tanThree);
        this.modelGroup.add(ring);
      };

      const guideMat = new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 8, gapSize: 5 });
      const addGuide = (a, b, col) => {
        const l = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([mathToThree(a.x, a.y, a.z), mathToThree(b.x, b.y, b.z)]),
          col ? new THREE.LineBasicMaterial({ color: col }) : guideMat
        );
        if (!col) l.computeLineDistances();
        this.axesOverlayGroup.add(l);
      };

      // --- Mode Coude coupé + Coude 90° vertical (1 seule soudure) ---
      if (mode === 'butt90') {
        const g = weldGap || 0;

        if (res.butt90Order === 'cutH_90V') {
          const eY = new THREE.Vector3(0, res.sideSign || 1, 0);
          const eZ = new THREE.Vector3(0, 0, res.vertSign || 1);
          const P0 = new THREE.Vector3(0, 0, 0);
          const Pstart = P0.clone().addScaledVector(eX, -stub);
          const C1 = P0.clone().addScaledVector(eY, R);

          // Coude 1 : angle β à l'horizontale (plan X-Y)
          const arc1Pts = [];
          for (let i = 0; i <= 24; i++) {
            const t = beta * (i / 24);
            arc1Pts.push(C1.clone().addScaledVector(eX, R * Math.sin(t)).addScaledVector(eY, -R * Math.cos(t)));
          }
          const P1End = arc1Pts[arc1Pts.length - 1];
          const t1 = new THREE.Vector3()
            .addScaledVector(eX, Math.cos(beta))
            .addScaledVector(eY, Math.sin(beta));
          const P2Start = P1End.clone().addScaledVector(t1, g);
          const C2 = P2Start.clone().addScaledVector(eZ, R);

          // Coude 2 : 90° à la verticale (de t1 vers ±Z)
          const arc2Pts = [];
          for (let i = 0; i <= 24; i++) {
            const t = (Math.PI / 2) * (i / 24);
            arc2Pts.push(C2.clone().addScaledVector(t1, R * Math.sin(t)).addScaledVector(eZ, -R * Math.cos(t)));
          }
          const P2End = arc2Pts[arc2Pts.length - 1];
          const Pfinish = P2End.clone().addScaledVector(eZ, stub);

          const mStub1 = buildCylinderBetween(Pstart, P0, matMain);
          if (mStub1) this.modelGroup.add(mStub1);
          if (beta > 0.01) this.modelGroup.add(buildTubeFromPts(arc1Pts, matManchette, 28));
          this.modelGroup.add(buildTubeFromPts(arc2Pts, matMain, 28));
          const mStub2 = buildCylinderBetween(P2End, Pfinish, matMain);
          if (mStub2) this.modelGroup.add(mStub2);

          addWeldRing(P0, eX);
          addWeldRing(P1End.clone().addScaledVector(t1, g * 0.5), t1);
          addWeldRing(P2End, eZ);

          const Px = new THREE.Vector3(P2End.x, 0, 0);
          const Pxy = new THREE.Vector3(P2End.x, P2End.y, 0);
          addGuide(P0, Px, 0x38bdf8);
          addGuide(Px, Pxy, 0x22c55e);
          addGuide(Pxy, P2End, 0xf43f5e);

          const box = new THREE.Box3().setFromObject(this.modelGroup);
          const sphere = new THREE.Sphere();
          box.getBoundingSphere(sphere);
          this.gridHelper.position.y = box.min.y - 30;
          this.lastCenter.copy(sphere.center);
          this.lastBoundsRadius = Math.max(100, sphere.radius);
          if (autoFrame) this.setCameraPreset('iso');
          return;
        }

        const twistRad = res.twistRad || 0;
        const eZ = new THREE.Vector3(0, 0, 1); // verticale montante
        const hVec = new THREE.Vector3(Math.cos(twistRad), Math.sin(twistRad), 0); // direction horizontale après roulis φ

        const P0 = new THREE.Vector3(0, 0, 0);
        const Pstart = P0.clone().addScaledVector(eX, -stub);
        const C1 = P0.clone().addScaledVector(eZ, R);

        // Coude 1 : 90° à la verticale (de +X vers +Z)
        const arc1Pts = [];
        for (let i = 0; i <= 24; i++) {
          const t = (Math.PI / 2) * (i / 24);
          arc1Pts.push(C1.clone().addScaledVector(eX, R * Math.sin(t)).addScaledVector(eZ, -R * Math.cos(t)));
        }
        const P1End = arc1Pts[arc1Pts.length - 1]; // (R, 0, R)
        const P2Start = P1End.clone().addScaledVector(eZ, g);
        const C2 = P2Start.clone().addScaledVector(hVec, R);

        // Coude 2 : angle β depuis +Z vers hVec(φ)
        const arc2Pts = [];
        for (let i = 0; i <= 24; i++) {
          const t = beta * (i / 24);
          arc2Pts.push(
            C2.clone()
              .addScaledVector(hVec, -R * Math.cos(t))
              .addScaledVector(eZ, R * Math.sin(t))
          );
        }
        const P2End = arc2Pts[arc2Pts.length - 1];
        const exitDir = new THREE.Vector3()
          .addScaledVector(hVec, Math.sin(beta))
          .addScaledVector(eZ, Math.cos(beta));
        const Pfinish = P2End.clone().addScaledVector(exitDir, stub);

        const mStub1 = buildCylinderBetween(Pstart, P0, matMain);
        if (mStub1) this.modelGroup.add(mStub1);
        this.modelGroup.add(buildTubeFromPts(arc1Pts, matMain, 28));
        if (beta > 0.01) this.modelGroup.add(buildTubeFromPts(arc2Pts, matManchette, 28));
        const mStub2 = buildCylinderBetween(P2End, Pfinish, matMain);
        if (mStub2) this.modelGroup.add(mStub2);

        // Bagues de soudure (entrée, soudure horizontale unique en haut du 90°, sortie)
        addWeldRing(P0, eX);
        addWeldRing(P1End.clone().addScaledVector(eZ, g * 0.5), eZ);
        addWeldRing(P2End, exitDir);

        // Guides 3D : ΔX (bleu), ΔY (vert), ΔZ (rouge)
        const Px = new THREE.Vector3(P2End.x, 0, 0);
        const Pxy = new THREE.Vector3(P2End.x, P2End.y, 0);
        addGuide(P0, Px, 0x38bdf8);
        addGuide(Px, Pxy, 0x22c55e);
        addGuide(Pxy, P2End, 0xf43f5e);

        const box = new THREE.Box3().setFromObject(this.modelGroup);
        const sphere = new THREE.Sphere();
        box.getBoundingSphere(sphere);
        this.gridHelper.position.y = box.min.y - 30;
        this.lastCenter.copy(sphere.center);
        this.lastBoundsRadius = Math.max(100, sphere.radius);
        if (autoFrame) this.setCameraPreset('iso');
        return;
      }

      // Points clés en repère mathématique (angle, advance, butt2)
      const P0 = new THREE.Vector3(0, 0, 0); // Entrée tangente coude 1
      const I1 = new THREE.Vector3(k, 0, 0); // Intersection tangentes coude 1
      const I2 = new THREE.Vector3(k + res.advanceX, offsetY, offsetZ); // Intersection tangentes coude 2
      const Pstart = P0.clone().addScaledVector(eX, -stub);
      const Pend = I2.clone().addScaledVector(eX, k);
      const Pfinish = Pend.clone().addScaledVector(eX, stub);

      const C1 = P0.clone().addScaledVector(eD, R);
      const C2 = Pend.clone().addScaledVector(eD, -R);

      // Échantillonnage des segments
      const arcSegs = 24;
      const arc1Pts = [];
      for (let i = 0; i <= arcSegs; i++) {
        const t = (beta * i) / arcSegs;
        const pt = C1.clone()
          .addScaledVector(eX, R * Math.sin(t))
          .addScaledVector(eD, -R * Math.cos(t));
        arc1Pts.push(pt);
      }

      const arc2Pts = [];
      for (let i = 0; i <= arcSegs; i++) {
        const t = (beta * i) / arcSegs;
        const pt = C2.clone()
          .addScaledVector(eX, -R * Math.sin(beta - t))
          .addScaledVector(eD, R * Math.cos(beta - t));
        arc2Pts.push(pt);
      }

      const w1 = arc1Pts[arc1Pts.length - 1];
      const w2 = arc2Pts[0];

      // Tuyau amont + coude 1
      const mStub1 = buildCylinderBetween(Pstart, P0, matMain);
      if (mStub1) this.modelGroup.add(mStub1);
      if (beta > 0.01) this.modelGroup.add(buildTubeFromPts(arc1Pts, matMain, 28));

      // Manchette intermédiaire (absente en mode butt2)
      if (mode !== 'butt2' && res.feasible && w1.distanceTo(w2) > 1) {
        const mManchette = buildCylinderBetween(w1, w2, matManchette);
        if (mManchette) this.modelGroup.add(mManchette);
      }

      // Coude 2 (ambré en butt2 pour distinguer la soudure unique) + tuyau aval
      if (beta > 0.01) this.modelGroup.add(buildTubeFromPts(arc2Pts, mode === 'butt2' ? matManchette : matMain, 28));
      const mStub2 = buildCylinderBetween(Pend, Pfinish, matMain);
      if (mStub2) this.modelGroup.add(mStub2);

      // Bagues de soudure
      const dirDiag = new THREE.Vector3().subVectors(I2, I1);
      if (dirDiag.length() > 0.5) {
        dirDiag.normalize();
        addWeldRing(P0, eX);
        if (mode === 'butt2') {
          addWeldRing(w1.clone().add(w2).multiplyScalar(0.5), dirDiag);
        } else {
          addWeldRing(w1, dirDiag);
          addWeldRing(w2, dirDiag);
        }
        addWeldRing(Pend, eX);
      }

      const Ix = new THREE.Vector3(I2.x, 0, 0);
      const Ixy = new THREE.Vector3(I2.x, offsetY, 0);
      addGuide(I1, Ix, 0x38bdf8);
      addGuide(Ix, Ixy, 0x22c55e);
      addGuide(Ixy, I2, 0xf43f5e);
      addGuide(I1, I2, null);

      const box = new THREE.Box3().setFromObject(this.modelGroup);
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);
      this.gridHelper.position.y = box.min.y - 30;
      this.lastCenter.copy(sphere.center);
      this.lastBoundsRadius = Math.max(100, sphere.radius);

      if (autoFrame) {
        this.setCameraPreset('iso');
      }
    }
  }

  global.PipingViewer3D = PipingViewer3D;
})(window);
