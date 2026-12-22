/**
 * Abaque européen des tuyauteries EN 10220 / ISO 4200 / EN 10253 (Tubes & Coudes à souder)
 * Toutes dimensions en millimètres (mm), poids linéique acier en kg/m.
 */
(function (global) {
  'use strict';

  // Table de référence EN 10220 (Série 1 ISO) & EN 10253 (rayons de coudes 2D, 3D, 5D)
  const EN_PIPES = [
    { dn: 10,  od: 17.2,  epStd: 1.8,  epFine: 1.6,  epForte: 2.3,  r2d: null, r3d: 25,   r5d: 43,    eqPouce: '3/8"' },
    { dn: 15,  od: 21.3,  epStd: 2.0,  epFine: 1.6,  epForte: 2.6,  r2d: null, r3d: 28,   r5d: 53,    eqPouce: '1/2"' },
    { dn: 20,  od: 26.9,  epStd: 2.3,  epFine: 1.6,  epForte: 2.9,  r2d: 25,   r3d: 29,   r5d: 67,    eqPouce: '3/4"' },
    { dn: 25,  od: 33.7,  epStd: 2.6,  epFine: 2.0,  epForte: 3.2,  r2d: 25,   r3d: 38,   r5d: 84,    eqPouce: '1"' },
    { dn: 32,  od: 42.4,  epStd: 2.6,  epFine: 2.0,  epForte: 3.6,  r2d: 32,   r3d: 48,   r5d: 106,   eqPouce: '1"1/4' },
    { dn: 40,  od: 48.3,  epStd: 2.6,  epFine: 2.0,  epForte: 3.6,  r2d: 38,   r3d: 57,   r5d: 121,   eqPouce: '1"1/2' },
    { dn: 50,  od: 60.3,  epStd: 2.9,  epFine: 2.0,  epForte: 4.0,  r2d: 51,   r3d: 76,   r5d: 151,   eqPouce: '2"' },
    { dn: 65,  od: 76.1,  epStd: 2.9,  epFine: 2.0,  epForte: 4.5,  r2d: 63,   r3d: 95,   r5d: 190,   eqPouce: '2"1/2' },
    { dn: 80,  od: 88.9,  epStd: 3.2,  epFine: 2.0,  epForte: 5.0,  r2d: 76,   r3d: 114,  r5d: 222,   eqPouce: '3"' },
    { dn: 100, od: 114.3, epStd: 3.6,  epFine: 2.0,  epForte: 5.6,  r2d: 102,  r3d: 152,  r5d: 286,   eqPouce: '4"' },
    { dn: 125, od: 139.7, epStd: 4.0,  epFine: 2.0,  epForte: 6.3,  r2d: 127,  r3d: 190,  r5d: 349,   eqPouce: '5"' },
    { dn: 150, od: 168.3, epStd: 4.5,  epFine: 2.6,  epForte: 7.1,  r2d: 152,  r3d: 229,  r5d: 421,   eqPouce: '6"' },
    { dn: 200, od: 219.1, epStd: 6.3,  epFine: 2.9,  epForte: 8.0,  r2d: 203,  r3d: 305,  r5d: 548,   eqPouce: '8"' },
    { dn: 250, od: 273.0, epStd: 6.3,  epFine: 3.2,  epForte: 10.0, r2d: 254,  r3d: 381,  r5d: 683,   eqPouce: '10"' },
    { dn: 300, od: 323.9, epStd: 7.1,  epFine: 3.6,  epForte: 10.0, r2d: 305,  r3d: 457,  r5d: 810,   eqPouce: '12"' },
    { dn: 350, od: 355.6, epStd: 8.0,  epFine: 4.0,  epForte: 11.0, r2d: 356,  r3d: 533,  r5d: 889,   eqPouce: '14"' },
    { dn: 400, od: 406.4, epStd: 8.8,  epFine: 4.5,  epForte: 12.5, r2d: 406,  r3d: 610,  r5d: 1016,  eqPouce: '16"' },
    { dn: 450, od: 457.0, epStd: 10.0, epFine: 4.5,  epForte: 12.5, r2d: 457,  r3d: 686,  r5d: 1143,  eqPouce: '18"' },
    { dn: 500, od: 508.0, epStd: 11.0, epFine: 5.0,  epForte: 14.2, r2d: 508,  r3d: 762,  r5d: 1270,  eqPouce: '20"' },
    { dn: 600, od: 610.0, epStd: 12.5, epFine: 5.6,  epForte: 16.0, r2d: 610,  r3d: 914,  r5d: 1524,  eqPouce: '24"' },
    { dn: 700, od: 711.0, epStd: 14.2, epFine: 6.3,  epForte: 17.5, r2d: 711,  r3d: 1067, r5d: 1778,  eqPouce: '28"' },
    { dn: 800, od: 813.0, epStd: 14.2, epFine: 7.1,  epForte: 20.0, r2d: 813,  r3d: 1219, r5d: 2033,  eqPouce: '32"' },
    { dn: 900, od: 914.0, epStd: 16.0, epFine: 8.0,  epForte: 22.2, r2d: 914,  r3d: 1372, r5d: 2285,  eqPouce: '36"' },
    { dn: 1000,od: 1016.0,epStd: 16.0, epFine: 8.8,  epForte: 25.0, r2d: 1016, r3d: 1524, r5d: 2540,  eqPouce: '40"' }
  ];

  // Série d'épaisseurs standards EN 10220 disponibles en menu déroulant
  const EN_WALL_SERIES = {
    epFine: { id: 'epFine', label: 'Série fine (Inox / ISO 1127)' },
    epStd:  { id: 'epStd',  label: 'Série standard (EN 10220 courant)' },
    epForte:{ id: 'epForte',label: 'Série forte (Renforcée)' }
  };

  function getByDn(dn) {
    return EN_PIPES.find(p => p.dn === Number(dn)) || EN_PIPES[9]; // fallback DN100
  }

  function computePipeMetrics(pipe, seriesKey = 'epStd') {
    const ep = pipe[seriesKey] || pipe.epStd;
    const id = Math.max(0.5, pipe.od - 2 * ep);
    const circ = Math.PI * pipe.od;
    const areaCm2 = (Math.PI * Math.pow(id / 2, 2)) / 100;
    // Masse linéique acier (masse volumique 7.85 kg/dm3) = 0.0246615 * e * (De - e)
    const weightKgM = 0.0246615 * ep * (pipe.od - ep);
    return {
      dn: pipe.dn,
      od: pipe.od,
      ep: ep,
      id: id,
      circ: circ,
      areaCm2: areaCm2,
      weightKgM: weightKgM,
      r2d: pipe.r2d,
      r3d: pipe.r3d,
      r5d: pipe.r5d,
      eqPouce: pipe.eqPouce
    };
  }

  function getElbowRadius(pipe, elbowType) {
    if (!pipe) return 152;
    if (elbowType === '2D') return pipe.r2d || Math.round(pipe.od * 1.0);
    if (elbowType === '5D') return pipe.r5d || Math.round(pipe.od * 2.5);
    return pipe.r3d || Math.round(pipe.od * 1.5);
  }

  global.AbaqueEN = {
    EN_PIPES,
    EN_WALL_SERIES,
    getByDn,
    computePipeMetrics,
    getElbowRadius
  };
})(window);
