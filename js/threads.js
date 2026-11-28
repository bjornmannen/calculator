/* ==========================================================================
   GÄNGDATA
   --------------------------------------------------------------------------
   Lägg till fler gängor genom att lägga till rader i respektive system.
   Fält per gänga:
     id     unikt id
     label  text på tangenten (kort)
     name   fullständig beteckning
     d      nominell diameter [mm]
     p      stigning [mm]
     drill  rekommenderad standardborrdiameter för skärande gängtapp [mm]
   Ett system med implemented:false visas som "kommer" och kan inte väljas.
   ========================================================================== */
(function (root) {
  'use strict';
  var MR = root.MR = root.MR || {};

  /* Förborrningstolerans för presstapp (formande gängtapp), enligt stigning */
  function formingTolerance(p) {
    if (p <= 0.30) return 0.01;
    if (p < 0.50) return 0.02;
    if (p < 1.00) return 0.03;
    return 0.05;
  }

  /* drill        = borr för SKÄRANDE gängtapp (befintliga värden)
     formingDrill = borr för PRESSTAPP / formande gängtapp (Walter-tabell),
                    separat datapost – null om tabellvärde saknas.
     formingTol   = förborrningstolerans för presstapp [± mm]          */
  function t(d, p, drill, formingDrill) {
    var dStr = String(d);
    var hasForming = typeof formingDrill === 'number';
    return {
      id: 'M' + dStr + 'x' + p,
      label: 'M' + dStr,
      name: 'M' + dStr + ' × ' + String(p),
      d: d, p: p, drill: drill,
      formingDrill: hasForming ? formingDrill : null,
      formingTol: hasForming ? formingTolerance(p) : null
    };
  }

  var SYSTEMS = {
    /* Metrisk ISO grovgänga – ISO 261 / ISO 262. Borr enligt ISO 2306 (6H). */
    M: {
      id: 'M',
      short: 'M',
      name: 'Metrisk ISO grovgänga',
      implemented: true,
      source: 'ISO 261/262, borr enligt ISO 2306 (6H)',
      threads: [
        /*  D    P     skärande  presstapp (Walter) */
        t(1.6, 0.35, 1.25),
        t(2,   0.4,  1.6,      1.82),
        t(2.5, 0.45, 2.05,     2.30),
        t(3,   0.5,  2.5,      2.80),
        t(3.5, 0.6,  2.9),
        t(4,   0.7,  3.3,      3.70),
        t(5,   0.8,  4.2,      4.65),
        t(6,   1,    5.0,      5.55),
        t(8,   1.25, 6.8,      7.40),
        t(10,  1.5,  8.5,      9.30),
        t(12,  1.75, 10.2,     11.20),
        t(14,  2,    12.0,     13.10),
        t(16,  2,    14.0,     15.10),
        t(18,  2.5,  15.5,     16.90),
        t(20,  2.5,  17.5,     18.90),
        t(22,  2.5,  19.5,     20.90),
        t(24,  3,    21.0,     22.70),
        t(27,  3,    24.0),
        t(30,  3.5,  26.5),
        t(33,  3.5,  29.5),
        t(36,  4,    32.0),
        t(39,  4,    35.0),
        t(42,  4.5,  37.5),
        t(45,  4.5,  40.5),
        t(48,  5,    43.0)
      ]
    },

    /* Metrisk ISO fingänga – urval av vanliga dimensioner. */
    MF: {
      id: 'MF',
      short: 'MF',
      name: 'Metrisk ISO fingänga',
      implemented: true,
      source: 'ISO 261/262, borr enligt ISO 2306 (6H)',
      threads: [
        t(6,  0.75, 5.25),
        t(8,  1,    7.0),
        t(10, 1,    9.0),
        t(10, 1.25, 8.8),
        t(12, 1.25, 10.8),
        t(12, 1.5,  10.5),
        t(14, 1.5,  12.5),
        t(16, 1.5,  14.5),
        t(18, 1.5,  16.5),
        t(20, 1.5,  18.5),
        t(22, 1.5,  20.5),
        t(24, 1.5,  22.5),
        t(24, 2,    22.0)
      ]
    },

    /* ---- Förberedda system (fylls på i senare version) ---- */
    UNC: { id: 'UNC', short: 'UNC', name: 'Unified grov (UNC)',        implemented: false, threads: [] },
    UNF: { id: 'UNF', short: 'UNF', name: 'Unified fin (UNF)',         implemented: false, threads: [] },
    G:   { id: 'G',   short: 'G',   name: 'Rörgänga G/BSP (ISO 228)',  implemented: false, threads: [] },
    NPT: { id: 'NPT', short: 'NPT', name: 'Konisk rörgänga NPT',       implemented: false, threads: [] },
    STI: { id: 'STI', short: 'STI', name: 'STI / Helicoil-insats',     implemented: false, threads: [] }
  };

  var ORDER = ['M', 'MF', 'UNC', 'UNF', 'G', 'NPT', 'STI'];

  MR.Threads = {
    systems: SYSTEMS,
    order: ORDER,
    implementedOrder: function () {
      return ORDER.filter(function (k) { return SYSTEMS[k].implemented; });
    },
    pending: function () {
      return ORDER.filter(function (k) { return !SYSTEMS[k].implemented; })
        .map(function (k) { return SYSTEMS[k].short; });
    },
    get: function (systemId, threadId) {
      var s = SYSTEMS[systemId];
      if (!s) return null;
      for (var i = 0; i < s.threads.length; i++) if (s.threads[i].id === threadId) return s.threads[i];
      return null;
    },
    /** Alla gängor i systemet med given nominell diameter. */
    findByDiameter: function (systemId, d) {
      var s = SYSTEMS[systemId];
      if (!s) return [];
      return s.threads.filter(function (x) { return Math.abs(x.d - d) < 1e-9; });
    },
    formingTolerance: formingTolerance,
    /** Teoretisk borrdiameter för skärande gängtapp: D − P */
    theoreticalDrill: function (d, p) { return d - p; },
    /** Grundprofilens kärndiameter för invändig gänga, D1 = D − 1,082532·P (ISO 724) */
    basicMinor: function (d, p) { return d - 1.0825317547 * p; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
