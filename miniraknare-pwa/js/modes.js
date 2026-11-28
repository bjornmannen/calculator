/* ==========================================================================
   LÄGESKONFIGURATION
   --------------------------------------------------------------------------
   MR.Vars   : gemensamma indatafält (etikett, symbol, enhet, valideringsregel)
   MR.Calcs  : alla beräkningar (formel, indata, compute)
   MR.Modes  : de fem lägena och deras 12 dynamiska tangenter

   LÄGGA TILL EN NY BERÄKNING
   1. Lägg till en formel i formulas.js (om den behövs).
   2. Lägg till en post i CALCS nedan: id, sym, title, short, formula, inputs, compute.
   3. Lägg in id:t i keys-listan för önskat läge (plats 0–11).
   ========================================================================== */
(function (root) {
  'use strict';
  var MR = root.MR = root.MR || {};
  var F = MR.Formulas;

  /* ------------------------------------------------------------------ */
  /* Indatafält                                                          */
  /* rule: 'pos' (> 0) | 'int1' (heltal ≥ 1) | 'angle' (0 < x < 180)     */
  /* ------------------------------------------------------------------ */
  var VARS = {
    D:   { key: 'D',   sym: 'D',  label: 'Diameter',            unit: 'mm',       rule: 'pos' },
    n:   { key: 'n',   sym: 'n',  label: 'Varvtal',             unit: 'rpm',      rule: 'pos' },
    Vc:  { key: 'Vc',  sym: 'Vc', label: 'Skärhastighet',       unit: 'm/min',    rule: 'pos' },
    ap:  { key: 'ap',  sym: 'ap', label: 'Skärdjup',            unit: 'mm',       rule: 'pos' },
    ae:  { key: 'ae',  sym: 'ae', label: 'Arbetsingrepp',       unit: 'mm',       rule: 'pos' },
    fn:  { key: 'fn',  sym: 'fn', label: 'Matning per varv',    unit: 'mm/varv',  rule: 'pos' },
    fz:  { key: 'fz',  sym: 'fz', label: 'Matning per tand',    unit: 'mm/tand',  rule: 'pos' },
    z:   { key: 'z',   sym: 'z',  label: 'Antal tänder',        unit: 'st',       rule: 'int1' },
    vf:  { key: 'vf',  sym: 'vf', label: 'Matningshastighet',   unit: 'mm/min',   rule: 'pos' },
    L:   { key: 'L',   sym: 'L',  label: 'Bearbetningslängd',   unit: 'mm',       rule: 'pos' },
    kc:  { key: 'kc',  sym: 'kc', label: 'Specifik skärkraft',  unit: 'N/mm²',    rule: 'pos' },
    Pc:  { key: 'Pc',  sym: 'Pc', label: 'Effekt',              unit: 'kW',       rule: 'pos' },
    re:  { key: 're',  sym: 'rε', label: 'Nosradie',            unit: 'mm',       rule: 'pos' },
    Ra:  { key: 'Ra',  sym: 'Ra', label: 'Ytjämnhet',           unit: 'µm',       rule: 'pos' },
    ang: { key: 'ang', sym: 'σ',  label: 'Spetsvinkel',         unit: '°',        rule: 'angle' },
    P:   { key: 'P',   sym: 'P',  label: 'Stigning',            unit: 'mm',       rule: 'pos' }
  };

  function inp(key, over) {
    var o = {}, k;
    for (k in VARS[key]) o[k] = VARS[key][k];
    if (over) for (k in over) o[k] = over[k];
    return o;
  }

  function res(sym, label, value, unit, dec) {
    return { sym: sym, label: label, value: value, unit: unit, dec: dec };
  }

  /** Validering av ett inmatat värde. Returnerar felmeddelande eller null. */
  function validateInput(f, v) {
    var nm = f.label + ' ' + f.sym;
    if (typeof v !== 'number' || !isFinite(v)) return 'Ogiltigt värde för ' + nm + '.';
    switch (f.rule) {
      case 'pos':
        if (v <= 0) return nm + ' måste vara större än 0.';
        break;
      case 'int1':
        if (!Number.isInteger(v) || v < 1) return nm + ' måste vara ett heltal, minst 1.';
        break;
      case 'angle':
        if (v <= 0 || v >= 180) return nm + ' måste vara mellan 0 och 180°.';
        break;
    }
    if (Math.abs(v) > 1e9) return nm + ' är orimligt stort.';
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Gemensamma beräkningsmallar                                         */
  /* ------------------------------------------------------------------ */
  function vcCalc(dLabel) {
    return {
      sym: 'Vc', title: 'SKÄRHASTIGHET', short: 'skärhast.',
      formula: ['Vc = (π × D × n) / 1000'],
      inputs: [inp('D', { label: dLabel }), inp('n')],
      compute: function (v) {
        var Vc = F.cuttingSpeed(v.D, v.n);
        return { results: [res('Vc', 'Skärhastighet', Vc, 'm/min')], store: { Vc: Vc } };
      }
    };
  }
  function nCalc(dLabel) {
    return {
      sym: 'n', title: 'VARVTAL', short: 'varvtal',
      formula: ['n = (Vc × 1000) / (π × D)'],
      inputs: [inp('Vc'), inp('D', { label: dLabel })],
      compute: function (v) {
        var n = F.spindleSpeed(v.Vc, v.D);
        return { results: [res('n', 'Varvtal', n, 'rpm', 0)], store: { n: n } };
      }
    };
  }
  function dCalc(dLabel) {
    return {
      sym: 'D', title: dLabel.toUpperCase(), short: 'diameter',
      formula: ['D = (Vc × 1000) / (π × n)'],
      inputs: [inp('Vc'), inp('n')],
      compute: function (v) {
        var D = F.diameter(v.Vc, v.n);
        return { results: [res('D', dLabel, D, 'mm')], store: { D: D } };
      }
    };
  }
  function mcCalc() {
    return {
      sym: 'Mc', title: 'MOMENT', short: 'moment',
      formula: ['Mc = (Pc × 30 × 10³) / (π × n)'],
      inputs: [inp('Pc'), inp('n')],
      notes: ['Pc i kW och n i rpm ger Mc i Nm (≈ 9549 × Pc / n).'],
      compute: function (v) {
        var Mc = F.torque(v.Pc, v.n);
        return { results: [res('Mc', 'Moment', Mc, 'Nm')], store: { Mc: Mc } };
      }
    };
  }
  function timeCalc(lLabel, title, notes) {
    return {
      sym: 'Tc', title: title, short: lLabel === 'Borrdjup' ? 'borrtid' : 'tid',
      formula: ['Tc = L / vf'],
      inputs: [inp('L', { label: lLabel }), inp('vf')],
      notes: notes,
      compute: function (v) {
        var Tc = F.machiningTime(v.L, v.vf);
        return { results: [res('Tc', 'Tid', Tc * 60, 's', 1), res('Tc', 'Tid', Tc, 'min')] };
      }
    };
  }

  var NOTE_KC = 'kc matas in av användaren (materialberoende, se verktygskatalog).';
  var NOTE_ETA = 'Nettoeffekt vid skäret – maskinens verkningsgrad η ingår ej.';

  /* ------------------------------------------------------------------ */
  /* Alla beräkningar                                                    */
  /* ------------------------------------------------------------------ */
  var CALCS = {
    /* ===================== SVARVNING ===================== */
    S_Vc: vcCalc('Diameter'),
    S_n: nCalc('Diameter'),
    S_Q: {
      sym: 'Q', title: 'MATERIALAVVERKNING', short: 'avverkning',
      formula: ['Q = Vc × ap × fn'],
      inputs: [inp('Vc'), inp('ap'), inp('fn')],
      notes: ['Enheter: m/min × mm × mm/varv = cm³/min.'],
      compute: function (v) {
        var Q = F.turningQ(v.Vc, v.ap, v.fn);
        return { results: [res('Q', 'Avverkning', Q, 'cm³/min')], store: { Q: Q } };
      }
    },
    S_Tc: {
      sym: 'Tc', title: 'BEARBETNINGSTID', short: 'tid',
      formula: ['vf = n × fn', 'Tc = L / vf'],
      inputs: [inp('L'), inp('n'), inp('fn')],
      notes: ['Konstant varvtal. In-/utkörning ska ingå i L.'],
      compute: function (v) {
        var vf = F.feedRate(v.fn, v.n);
        var Tc = F.machiningTime(v.L, vf);
        return {
          results: [res('Tc', 'Tid', Tc * 60, 's', 1), res('Tc', 'Tid', Tc, 'min'), res('vf', 'Matningshastighet', vf, 'mm/min')],
          store: { vf: vf }
        };
      }
    },
    S_Pc: {
      sym: 'Pc', title: 'SKÄREFFEKT', short: 'effekt',
      formula: ['Pc = (Vc × ap × fn × kc) / (60 × 10³)'],
      inputs: [inp('Vc'), inp('ap'), inp('fn'), inp('kc')],
      notes: [NOTE_KC, NOTE_ETA],
      compute: function (v) {
        var Pc = F.turningPower(v.Vc, v.ap, v.fn, v.kc);
        var Q = F.turningQ(v.Vc, v.ap, v.fn);
        return { results: [res('Pc', 'Skäreffekt', Pc, 'kW'), res('Q', 'Avverkning', Q, 'cm³/min')], store: { Pc: Pc, Q: Q } };
      }
    },
    S_D: dCalc('Diameter'),
    S_vf: {
      sym: 'vf', title: 'MATNINGSHASTIGHET', short: 'matn.hast.',
      formula: ['vf = fn × n'],
      inputs: [inp('fn'), inp('n')],
      compute: function (v) {
        var vf = F.feedRate(v.fn, v.n);
        return { results: [res('vf', 'Matningshastighet', vf, 'mm/min')], store: { vf: vf } };
      }
    },
    S_Ra: {
      sym: 'Ra', title: 'YTJÄMNHET (TEORETISK)', short: 'ytjämnhet',
      formula: ['Ra ≈ 0,0321 × fn² / rε × 1000', 'Rt = fn² / (8 × rε) × 1000'],
      inputs: [inp('fn'), inp('re')],
      notes: ['Teoretiska värden från nosradie och matning.'],
      compute: function (v) {
        var Ra = F.roughnessRa(v.fn, v.re), Rt = F.roughnessRt(v.fn, v.re);
        return { results: [res('Ra', 'Ytjämnhet', Ra, 'µm'), res('Rt', 'Profildjup', Rt, 'µm')], store: { Ra: Ra } };
      }
    },
    S_fnRa: {
      sym: 'fn', keyLabel: 'fn', short: 'från Ra', title: 'MATNING FRÅN Ra',
      formula: ['fn = √(Ra × rε / 32,1)'],
      inputs: [inp('Ra'), inp('re')],
      notes: ['Teoretisk matning för önskad Ra (Ra i µm, rε i mm).'],
      compute: function (v) {
        var fn = F.feedFromRa(v.Ra, v.re);
        return { results: [res('fn', 'Matning per varv', fn, 'mm/varv')], store: { fn: fn } };
      }
    },
    S_Mc: mcCalc(),

    /* ===================== FRÄSNING ===================== */
    F_Vc: vcCalc('Fräsdiameter'),
    F_n: nCalc('Fräsdiameter'),
    F_vf: {
      sym: 'vf', title: 'BORDSMATNING', short: 'bordsmatn.',
      formula: ['vf = fz × z × n'],
      inputs: [inp('fz'), inp('z'), inp('n')],
      compute: function (v) {
        var vf = F.millingFeed(v.fz, v.z, v.n);
        return { results: [res('vf', 'Bordsmatning', vf, 'mm/min')], store: { vf: vf } };
      }
    },
    F_fz: {
      sym: 'fz', title: 'MATNING PER TAND', short: 'matn./tand',
      formula: ['fz = vf / (z × n)'],
      inputs: [inp('vf'), inp('z'), inp('n')],
      compute: function (v) {
        var fz = F.feedPerTooth(v.vf, v.z, v.n);
        return { results: [res('fz', 'Matning per tand', fz, 'mm/tand')], store: { fz: fz } };
      }
    },
    F_Pc: {
      sym: 'Pc', title: 'SKÄREFFEKT', short: 'effekt',
      formula: ['Pc = (ap × ae × vf × kc) / (60 × 10⁶)'],
      inputs: [inp('ap'), inp('ae'), inp('vf'), inp('kc')],
      notes: [NOTE_KC + ' Använd kc för aktuell medelspåntjocklek hm.', NOTE_ETA],
      compute: function (v) {
        var Pc = F.millingPower(v.ap, v.ae, v.vf, v.kc);
        var Q = F.millingQ(v.ap, v.ae, v.vf);
        return { results: [res('Pc', 'Skäreffekt', Pc, 'kW'), res('Q', 'Avverkning', Q, 'cm³/min')], store: { Pc: Pc, Q: Q } };
      }
    },
    F_D: dCalc('Fräsdiameter'),
    F_Q: {
      sym: 'Q', title: 'MATERIALAVVERKNING', short: 'avverkning',
      formula: ['Q = (ap × ae × vf) / 1000'],
      inputs: [inp('ap'), inp('ae'), inp('vf')],
      notes: ['mm × mm × mm/min = mm³/min; / 1000 → cm³/min.'],
      compute: function (v) {
        var Q = F.millingQ(v.ap, v.ae, v.vf);
        return { results: [res('Q', 'Avverkning', Q, 'cm³/min')], store: { Q: Q } };
      }
    },
    F_Tc: timeCalc('Bearbetningslängd', 'BEARBETNINGSTID', ['In-/utkörning ska ingå i L.']),
    F_fn: {
      sym: 'fn', title: 'MATNING PER VARV', short: 'matn./varv',
      formula: ['fn = fz × z'],
      inputs: [inp('fz'), inp('z')],
      compute: function (v) {
        var fn = F.millingFeedPerRev(v.fz, v.z);
        return { results: [res('fn', 'Matning per varv', fn, 'mm/varv')], store: { fn: fn } };
      }
    },
    F_Mc: mcCalc(),

    /* ===================== BORRNING ===================== */
    B_Vc: vcCalc('Borrdiameter'),
    B_n: nCalc('Borrdiameter'),
    B_vf: {
      sym: 'vf', title: 'MATNINGSHASTIGHET', short: 'matn.hast.',
      formula: ['vf = fn × n'],
      inputs: [inp('fn'), inp('n')],
      compute: function (v) {
        var vf = F.feedRate(v.fn, v.n);
        return { results: [res('vf', 'Matningshastighet', vf, 'mm/min')], store: { vf: vf } };
      }
    },
    B_fn: {
      sym: 'fn', title: 'MATNING PER VARV', short: 'matn./varv',
      formula: ['fn = vf / n'],
      inputs: [inp('vf'), inp('n')],
      compute: function (v) {
        var fn = F.feedPerRev(v.vf, v.n);
        return { results: [res('fn', 'Matning per varv', fn, 'mm/varv')], store: { fn: fn } };
      }
    },
    B_Tc: timeCalc('Borrdjup', 'BORRNINGSTID', ['Spetslängd ingår ej – lägg till Lsp i borrdjupet vid behov.']),
    B_D: dCalc('Borrdiameter'),
    B_Q: {
      sym: 'Q', title: 'MATERIALAVVERKNING', short: 'avverkning',
      formula: ['Q = (Vc × D × fn) / 4'],
      inputs: [inp('Vc'), inp('D', { label: 'Borrdiameter' }), inp('fn')],
      compute: function (v) {
        var Q = F.drillingQ(v.Vc, v.D, v.fn);
        return { results: [res('Q', 'Avverkning', Q, 'cm³/min')], store: { Q: Q } };
      }
    },
    B_Pc: {
      sym: 'Pc', title: 'SKÄREFFEKT', short: 'effekt',
      formula: ['Pc = (fn × Vc × D × kc) / (240 × 10³)'],
      inputs: [inp('fn'), inp('Vc'), inp('D', { label: 'Borrdiameter' }), inp('kc')],
      notes: [NOTE_KC, NOTE_ETA],
      compute: function (v) {
        var Pc = F.drillingPower(v.fn, v.Vc, v.D, v.kc);
        var Q = F.drillingQ(v.Vc, v.D, v.fn);
        return { results: [res('Pc', 'Skäreffekt', Pc, 'kW'), res('Q', 'Avverkning', Q, 'cm³/min')], store: { Pc: Pc, Q: Q } };
      }
    },
    B_Lsp: {
      sym: 'Lsp', title: 'SPETSLÄNGD', short: 'spetslängd',
      formula: ['Lsp = D / (2 × tan(σ / 2))'],
      inputs: [inp('D', { label: 'Borrdiameter' }), inp('ang')],
      notes: ['Vanliga spetsvinklar: 118° (HSS), 140° (hårdmetall).'],
      compute: function (v) {
        var Lsp = F.drillPointLength(v.D, v.ang);
        return { results: [res('Lsp', 'Spetslängd', Lsp, 'mm')], store: { Lsp: Lsp } };
      }
    },
    B_Mc: mcCalc(),

    /* ===================== GÄNGNING ===================== */
    G_CUSTOM: {
      sym: 'EGEN', keyLabel: 'EGEN', short: 'D och P', title: 'EGEN GÄNGA',
      formula: ['Dteor = D − P', 'D1 = D − 1,0825 × P'],
      inputs: [inp('D', { label: 'Nominell diameter' }), inp('P')],
      notes: ['TEORETISK borrdiameter för skärande gängtapp. Välj standardborr enligt tabell/katalog.'],
      check: function (v) {
        if (v.P >= v.D) return 'Stigningen P måste vara mindre än diametern D.';
        return null;
      },
      compute: function (v) {
        var Dt = MR.Threads.theoreticalDrill(v.D, v.P);
        var D1 = MR.Threads.basicMinor(v.D, v.P);
        return { results: [res('Dteor', 'Teoretisk borr', Dt, 'mm', 3), res('D1', 'Kärndiameter (bas)', D1, 'mm', 3)] };
      }
    }
  };

  Object.keys(CALCS).forEach(function (id) {
    CALCS[id].id = id;
    CALCS[id].mode = id.split('_')[0];
  });

  /* ------------------------------------------------------------------ */
  /* Lägen och de 12 dynamiska tangenterna                               */
  /* Plats 0–4 = rad 1, 5–9 = rad 2, 10 = vänster om 7, 11 = vänster om 4 */
  /* Strängar = beräknings-id; objekt = åtgärd.                          */
  /* ------------------------------------------------------------------ */
  var KEY_BACK = { type: 'action', action: 'back', label: '⌫', sub: 'radera' };
  var KEY_PREV = { type: 'action', action: 'prev', label: '▲', sub: 'förra fält' };

  var MODES = {
    order: ['M', 'S', 'F', 'B', 'G'],
    M: {
      id: 'M', title: 'MINIRÄKNARE', kind: 'calculator',
      keys: [
        { type: 'action', action: 'sqrt', label: '√',  sub: 'roten ur' },
        { type: 'action', action: 'sqr',  label: 'x²', sub: 'kvadrat' },
        { type: 'action', action: 'inv',  label: '1/x', sub: 'invers' },
        { type: 'action', action: 'pct',  label: '%',  sub: 'procent' },
        { type: 'action', action: 'pi',   label: 'π',  sub: 'pi' },
        { type: 'action', action: 'lp',   label: '(',  sub: 'parentes' },
        { type: 'action', action: 'rp',   label: ')',  sub: 'parentes' },
        { type: 'action', action: 'neg',  label: '±',  sub: 'byt tecken' },
        { type: 'action', action: 'madd', label: 'M+', sub: 'minne +' },
        { type: 'action', action: 'mr',   label: 'MR', sub: 'hämta M' },
        KEY_BACK,
        { type: 'action', action: 'mc',   label: 'MC', sub: 'nollst. M' }
      ]
    },
    S: {
      id: 'S', title: 'SVARVNING', kind: 'machining',
      keys: ['S_Vc', 'S_n', 'S_Q', 'S_Tc', 'S_Pc',
             'S_D', 'S_vf', 'S_Ra', 'S_fnRa', 'S_Mc',
             KEY_BACK, KEY_PREV]
    },
    F: {
      id: 'F', title: 'FRÄSNING', kind: 'machining',
      keys: ['F_Vc', 'F_n', 'F_vf', 'F_fz', 'F_Pc',
             'F_D', 'F_Q', 'F_Tc', 'F_fn', 'F_Mc',
             KEY_BACK, KEY_PREV]
    },
    B: {
      id: 'B', title: 'BORRNING', kind: 'machining',
      keys: ['B_Vc', 'B_n', 'B_vf', 'B_fn', 'B_Tc',
             'B_D', 'B_Q', 'B_Pc', 'B_Lsp', 'B_Mc',
             KEY_BACK, KEY_PREV]
    },
    G: {
      id: 'G', title: 'GÄNGNING', kind: 'thread',
      perPage: 10
    }
  };

  /** Bygger de 12 tangenterna för läge G utifrån valt gängsystem och sida. */
  function threadKeys(gs) {
    var sys = MR.Threads.systems[gs.system];
    var items = sys.threads.map(function (t) {
      return { type: 'thread', id: t.id, label: t.label, sub: '× ' + MR.Format.num(t.p, 2), active: gs.view === 'thread' && gs.thread === t.id };
    });
    items.push({ type: 'calc', id: 'G_CUSTOM', label: 'EGEN', sub: 'D och P', active: gs.view === 'wizard' });
    var per = MODES.G.perPage;
    var pages = Math.max(1, Math.ceil(items.length / per));
    var page = ((gs.page % pages) + pages) % pages;
    var keys = [];
    for (var i = 0; i < per; i++) {
      keys.push(items[page * per + i] || { type: 'none', label: '', disabled: true });
    }
    keys.push({ type: 'action', action: 'page', label: 'SID ▶', sub: (page + 1) + ' / ' + pages });
    var impl = MR.Threads.implementedOrder();
    var next = impl[(impl.indexOf(gs.system) + 1) % impl.length];
    keys.push({ type: 'action', action: 'system', label: sys.short + '→' + next, sub: 'byt system' });
    return { keys: keys, pages: pages, page: page };
  }

  /** De 12 tangenterna för valfritt läge. state = lägets tillstånd. */
  function keysFor(modeId, ms) {
    var m = MODES[modeId];
    if (m.kind === 'thread') return threadKeys(ms).keys;
    return m.keys.map(function (k) {
      if (typeof k === 'string') {
        var c = CALCS[k];
        return { type: 'calc', id: k, label: c.keyLabel || c.sym, sub: c.short, active: !!(ms && ms.wizard && ms.wizard.def.id === k) };
      }
      return k;
    });
  }

  MR.Vars = VARS;
  MR.Calcs = CALCS;
  MR.Modes = MODES;
  MR.validateInput = validateInput;
  MR.keysFor = keysFor;
  MR.threadKeys = threadKeys;
})(typeof window !== 'undefined' ? window : globalThis);
