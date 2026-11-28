/* ==========================================================================
   FORMLER FÖR SKÄRANDE BEARBETNING
   --------------------------------------------------------------------------
   Rena funktioner utan UI. Enheter anges för varje funktion.
   Validering av indata görs i modes.js (validateInput) innan anrop.
   ========================================================================== */
(function (root) {
  'use strict';
  var MR = root.MR = root.MR || {};
  var PI = Math.PI;
  var DEG = PI / 180;

  MR.Formulas = {
    /* ---------- Gemensamt ---------- */

    /** Vc [m/min] = π · D[mm] · n[rpm] / 1000 */
    cuttingSpeed: function (D, n) { return PI * D * n / 1000; },

    /** n [rpm] = Vc[m/min] · 1000 / (π · D[mm]) */
    spindleSpeed: function (Vc, D) { return Vc * 1000 / (PI * D); },

    /** D [mm] = Vc[m/min] · 1000 / (π · n[rpm]) */
    diameter: function (Vc, n) { return Vc * 1000 / (PI * n); },

    /** vf [mm/min] = fn[mm/varv] · n[rpm] */
    feedRate: function (fn, n) { return fn * n; },

    /** fn [mm/varv] = vf[mm/min] / n[rpm] */
    feedPerRev: function (vf, n) { return vf / n; },

    /** Tc [min] = L[mm] / vf[mm/min] */
    machiningTime: function (L, vf) { return L / vf; },

    /** Mc [Nm] = Pc[kW] · 30·10³ / (π · n[rpm])   (≈ 9549 · Pc / n) */
    torque: function (Pc, n) { return Pc * 30000 / (PI * n); },

    /* ---------- Svarvning ---------- */

    /** Q [cm³/min] = Vc[m/min] · ap[mm] · fn[mm/varv]
     *  (m/min·1000 = mm/min → mm³/min, /1000 → cm³/min: faktorerna tar ut varandra) */
    turningQ: function (Vc, ap, fn) { return Vc * ap * fn; },

    /** Pc [kW] = Vc · ap · fn · kc / (60 · 10³)
     *  F = kc·ap·fn [N], v = Vc/60 [m/s], P = F·v [W], /1000 → kW */
    turningPower: function (Vc, ap, fn, kc) { return Vc * ap * fn * kc / 60000; },

    /** Teoretisk profildjup Rt [µm] = fn² / (8 · rε) · 1000 */
    roughnessRt: function (fn, re) { return fn * fn / (8 * re) * 1000; },

    /** Teoretisk Ra [µm] ≈ 0,0321 · fn² / rε · 1000 */
    roughnessRa: function (fn, re) { return 0.0321 * fn * fn / re * 1000; },

    /** fn [mm/varv] = √(Ra[µm] · rε[mm] / 32,1) – invers av roughnessRa */
    feedFromRa: function (Ra, re) { return Math.sqrt(Ra * re / 32.1); },

    /* ---------- Fräsning ---------- */

    /** vf [mm/min] = fz[mm/tand] · z · n[rpm] */
    millingFeed: function (fz, z, n) { return fz * z * n; },

    /** fz [mm/tand] = vf / (z · n) */
    feedPerTooth: function (vf, z, n) { return vf / (z * n); },

    /** fn [mm/varv] = fz · z */
    millingFeedPerRev: function (fz, z) { return fz * z; },

    /** Q [cm³/min] = ap[mm] · ae[mm] · vf[mm/min] / 1000 */
    millingQ: function (ap, ae, vf) { return ap * ae * vf / 1000; },

    /** Pc [kW] = ap · ae · vf · kc / (60 · 10⁶)
     *  mm³/min · N/mm² = N·mm/min; /60 → N·mm/s = mW; /10⁶ → kW */
    millingPower: function (ap, ae, vf, kc) { return ap * ae * vf * kc / 60e6; },

    /* ---------- Borrning ---------- */

    /** Q [cm³/min] = Vc · D · fn / 4 */
    drillingQ: function (Vc, D, fn) { return Vc * D * fn / 4; },

    /** Pc [kW] = fn · Vc · D · kc / (240 · 10³) */
    drillingPower: function (fn, Vc, D, kc) { return fn * Vc * D * kc / 240000; },

    /** Spetslängd [mm] = D / (2 · tan(σ/2)), σ = spetsvinkel i grader */
    drillPointLength: function (D, angleDeg) { return D / (2 * Math.tan(angleDeg / 2 * DEG)); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
