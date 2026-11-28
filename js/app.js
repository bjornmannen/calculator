/* ==========================================================================
   UI – kopplar tangenter, tillstånd och display
   ========================================================================== */
(function () {
  'use strict';
  var MR = window.MR;
  var Fmt = MR.Format, Engine = MR.Engine, Calcs = MR.Calcs, Modes = MR.Modes, Threads = MR.Threads;

  /* ------------------------------------------------------------------ */
  /* Tillstånd                                                           */
  /* ------------------------------------------------------------------ */
  function machiningState() { return { store: {}, wizard: null }; }

  var state = {
    mode: 'M',
    calc: new MR.Calculator(),
    m: {
      M: {},
      S: machiningState(),
      F: machiningState(),
      B: machiningState(),
      G: { store: {}, wizard: null, system: 'M', page: 0, thread: null, buffer: '', view: 'intro' }
    },
    flash: null,      // tillfälligt meddelande {text, err}
    keyDefs: []       // aktuella 12 tangentdefinitioner
  };

  /* ------------------------------------------------------------------ */
  /* DOM                                                                 */
  /* ------------------------------------------------------------------ */
  var lcd = document.getElementById('lcd');
  var titleEl = document.getElementById('modeTitle');
  var fnKeys = Array.prototype.slice.call(document.querySelectorAll('[data-fn]'));
  var modeKeys = Array.prototype.slice.call(document.querySelectorAll('[data-mode]'));

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function flash(text, err) { state.flash = { text: text, err: !!err }; }
  function ms() { return state.m[state.mode]; }

  /* ------------------------------------------------------------------ */
  /* Guidad inmatning (wizard) – används av S, F, B och G/EGEN           */
  /* ------------------------------------------------------------------ */
  function openCalc(id) {
    var def = Calcs[id], s = ms(), values = {};
    def.inputs.forEach(function (f) { if (s.store[f.key] !== undefined) values[f.key] = s.store[f.key]; });
    s.wizard = { def: def, idx: 0, buf: '', values: values, result: null, error: null, done: false };
    if (state.mode === 'G') s.view = 'wizard';
  }

  function fieldName(f) { return f.label.toLowerCase() + ' ' + f.sym; }

  /** Försöker spara bufferten i aktuellt fält. */
  function commit(w, store, requireValue) {
    var f = w.def.inputs[w.idx], v;
    if (w.buf !== '') {
      try { v = Engine.evaluateString(w.buf); }
      catch (e) { w.error = e.message; return false; }
    } else if (w.values[f.key] !== undefined) {
      v = w.values[f.key];
    } else {
      if (requireValue) { w.error = 'Ange ' + fieldName(f) + '.'; return false; }
      return true;
    }
    var err = MR.validateInput(f, v);
    if (err) { w.error = err; return false; }
    v = Number(v.toPrecision(12));
    w.values[f.key] = v; store[f.key] = v;
    w.buf = ''; w.error = null;
    return true;
  }

  function reopen(w) { if (w.done) { w.done = false; w.result = null; } }

  function wDigit(w, ch) {
    if (w.done) { w.done = false; w.result = null; w.idx = 0; w.buf = ''; }
    w.error = null;
    if (w.buf.length >= 16) { flash('Max 16 tecken.', true); return; }
    if (ch === '.') {
      var seg = w.buf.split(/[+−×÷]/).pop().replace('−', '');
      if (seg.indexOf('.') >= 0) return;
      if (seg === '') ch = '0.';
    }
    w.buf += ch;
  }

  function wOp(w, o) {
    var f;
    if (w.done) { w.done = false; w.result = null; w.idx = 0; w.buf = ''; }
    w.error = null;
    f = w.def.inputs[w.idx];
    if (w.buf === '') {
      if (w.values[f.key] !== undefined) { w.buf = Fmt.toInput(w.values[f.key]) + o; return; }
      if (o === '−') { w.buf = '−'; return; }
      flash('Ange ett tal först.', true); return;
    }
    var last = w.buf.slice(-1);
    if ('+−×÷'.indexOf(last) >= 0) {
      if (w.buf.length === 1) return; // ensamt minustecken
      w.buf = w.buf.slice(0, -1) + o; return;
    }
    if (w.buf.length >= 16) { flash('Max 16 tecken.', true); return; }
    w.buf += o;
  }

  function wEnter(w, store) {
    var inputs = w.def.inputs;
    if (w.done) { w.done = false; w.result = null; w.idx = 0; flash('Ändra värden och tryck ENTER.'); return; }
    if (!commit(w, store, true)) return;
    if (w.idx < inputs.length - 1) { w.idx++; return; }
    for (var i = 0; i < inputs.length; i++) {
      var f = inputs[i], val = w.values[f.key];
      if (val === undefined) { w.idx = i; w.error = 'Ange ' + fieldName(f) + '.'; return; }
      var e = MR.validateInput(f, val);
      if (e) { w.idx = i; w.error = e; return; }
    }
    compute(w, store);
  }

  function compute(w, store) {
    var out;
    try {
      if (w.def.check) { var ce = w.def.check(w.values); if (ce) { w.error = ce; return; } }
      out = w.def.compute(w.values);
    } catch (e) {
      w.error = 'Beräkningen misslyckades. Kontrollera indata.'; return;
    }
    var ok = out && out.results && out.results.every(function (r) { return typeof r.value === 'number' && isFinite(r.value); });
    if (!ok) { w.error = 'Beräkningen gav inget giltigt resultat. Kontrollera indata.'; return; }
    w.result = out; w.done = true; w.error = null;
    if (out.store) Object.keys(out.store).forEach(function (k) {
      if (isFinite(out.store[k])) store[k] = Number(out.store[k].toPrecision(12));
    });
  }

  function wBack(w) {
    reopen(w); w.error = null;
    var f = w.def.inputs[w.idx];
    if (w.buf !== '') { w.buf = w.buf.slice(0, -1); return; }
    if (w.values[f.key] !== undefined) {
      w.buf = Fmt.toInput(w.values[f.key]).slice(0, -1);
      delete w.values[f.key];
    }
  }

  function wCE(w, store) {
    reopen(w); w.error = null;
    var f = w.def.inputs[w.idx];
    if (w.buf !== '') { w.buf = ''; return; }
    delete w.values[f.key]; delete store[f.key];
    flash(f.label + ' ' + f.sym + ' rensat.');
  }

  function wC(w, s) {
    w.values = {}; w.buf = ''; w.idx = 0; w.result = null; w.done = false; w.error = null;
    s.store = {};
    flash('Alla värden rensade.');
  }

  function wGoto(w, store, i) {
    if (!w.done && w.buf !== '' && !commit(w, store, false)) return;
    reopen(w); w.buf = ''; w.error = null;
    var n = w.def.inputs.length;
    w.idx = ((i % n) + n) % n;
  }

  /* ------------------------------------------------------------------ */
  /* Lägen                                                               */
  /* ------------------------------------------------------------------ */
  function setMode(id) {
    if (!Modes[id]) return;
    state.mode = id;
  }

  /** Gemensam ingång för alla tangenter */
  function press(kind, val) {
    state.flash = null;
    var mode = state.mode;
    if (kind === 'mode') { setMode(val); render(); return; }
    if (kind === 'fn') { fnPress(Number(val)); render(); return; }

    if (mode === 'M') calcInput(kind, val);
    else if (mode === 'G') threadInput(kind, val);
    else machiningInput(kind, val);
    render();
  }

  /* ---- M ---- */
  function calcInput(kind, val) {
    var c = state.calc;
    switch (kind) {
      case 'digit': c.digit(val); break;
      case 'dot': c.dot(); break;
      case 'op': c.op(val); break;
      case 'enter': c.equals(); break;
      case 'ce': c.clearEntry(); break;
      case 'c': c.clearAll(); break;
      case 'back': c.backspace(); break;
      case 'lp': c.lparen(); break;
      case 'rp': c.rparen(); break;
    }
  }

  function calcAction(a) {
    var c = state.calc;
    switch (a) {
      case 'sqrt': case 'sqr': case 'inv': case 'pct': c.unary(a); break;
      case 'pi': c.pi(); break;
      case 'lp': c.lparen(); break;
      case 'rp': c.rparen(); break;
      case 'neg': c.negate(); break;
      case 'madd': if (c.memAdd()) flash('Minne M = ' + Fmt.calc(c.memory)); break;
      case 'mr': c.memRecall(); break;
      case 'mc': c.memClear(); flash('Minnet nollställt.'); break;
      case 'back': c.backspace(); break;
    }
  }

  /* ---- S / F / B ---- */
  function machiningInput(kind, val) {
    var s = ms(), w = s.wizard;
    if (!w) {
      if (kind === 'c' || kind === 'ce') { s.store = kind === 'c' ? {} : s.store; flash(kind === 'c' ? 'Alla värden rensade.' : 'Välj en beräkning med de grå tangenterna.'); return; }
      flash('Välj först en beräkning med de grå tangenterna.', true);
      return;
    }
    wizardInput(w, s, kind, val);
  }

  function wizardInput(w, s, kind, val) {
    switch (kind) {
      case 'digit': wDigit(w, val); break;
      case 'dot': wDigit(w, '.'); break;
      case 'op': wOp(w, val); break;
      case 'enter': wEnter(w, s.store); break;
      case 'ce': wCE(w, s.store); break;
      case 'c': wC(w, s); break;
      case 'back': wBack(w); break;
      case 'prev': wGoto(w, s.store, w.idx - 1); break;
    }
  }

  /* ---- G ---- */
  function threadInput(kind, val) {
    var g = state.m.G;
    if (g.view === 'wizard' && g.wizard) {
      // C på en redan tom EGEN-beräkning = tillbaka till gänglistan
      if (kind === 'c' && g.wizard.buf === '' && !Object.keys(g.wizard.values).length) {
        g.view = 'intro'; g.wizard = null; return;
      }
      wizardInput(g.wizard, g, kind, val); return;
    }
    switch (kind) {
      case 'digit':
        if (g.buffer.length < 8) g.buffer += val; break;
      case 'dot':
        if (g.buffer.indexOf('.') < 0) g.buffer += g.buffer === '' ? '0.' : '.'; break;
      case 'op':
        flash('Skriv nominell diameter (t.ex. 10) och tryck ENTER.', true); break;
      case 'back':
        g.buffer = g.buffer.slice(0, -1); break;
      case 'ce':
        if (g.buffer) g.buffer = '';
        else if (g.view === 'thread') { g.view = 'intro'; g.thread = null; }
        break;
      case 'c':
        g.buffer = ''; g.thread = null; g.view = 'intro'; break;
      case 'enter':
        threadSearch(g); break;
    }
  }

  function threadSearch(g) {
    if (g.buffer === '') { flash('Skriv nominell diameter eller välj gänga med de grå tangenterna.', true); return; }
    var d;
    try { d = Engine.evaluateString(g.buffer); } catch (e) { flash(e.message, true); return; }
    var sys = Threads.systems[g.system];
    var found = Threads.findByDiameter(g.system, d);
    g.buffer = '';
    if (!found.length) { flash('Ingen gänga med Ø ' + Fmt.num(d) + ' mm i ' + sys.name.toLowerCase() + '.', true); return; }
    selectThread(g, found[0].id);
    if (found.length > 1) flash('Fler stigningar: ' + found.slice(1).map(function (t) { return '× ' + Fmt.num(t.p); }).join(', '));
  }

  function selectThread(g, id) {
    g.thread = id; g.view = 'thread'; g.buffer = '';
    // Hoppa till sidan där gängan finns så att tangenten markeras
    var sys = Threads.systems[g.system];
    for (var i = 0; i < sys.threads.length; i++) if (sys.threads[i].id === id) { g.page = Math.floor(i / Modes.G.perPage); break; }
  }

  /* ---- dynamiska tangenter ---- */
  function fnPress(i) {
    var k = state.keyDefs[i];
    if (!k || k.disabled || k.type === 'none') return;
    var mode = state.mode, s = ms();
    if (k.type === 'calc') { openCalc(k.id); return; }
    if (k.type === 'thread') { selectThread(s, k.id); return; }
    if (k.type !== 'action') return;

    if (mode === 'M') { calcAction(k.action); return; }
    if (mode === 'G') {
      if (k.action === 'page') { s.page = (s.page + 1) % MR.threadKeys(s).pages; return; }
      if (k.action === 'system') {
        var impl = Threads.implementedOrder();
        s.system = impl[(impl.indexOf(s.system) + 1) % impl.length];
        s.page = 0;
        if (s.view === 'thread') { s.view = 'intro'; s.thread = null; }
        flash('Gängsystem: ' + Threads.systems[s.system].name);
        return;
      }
    }
    // S/F/B: ⌫ och ▲
    if (!s.wizard) { flash('Välj först en beräkning med de grå tangenterna.', true); return; }
    wizardInput(s.wizard, s, k.action, null);
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */
  function render() {
    var m = Modes[state.mode];
    titleEl.textContent = m.title;
    document.title = m.title.charAt(0) + m.title.slice(1).toLowerCase() + ' – Miniräknare';
    modeKeys.forEach(function (el) {
      var on = el.getAttribute('data-mode') === state.mode;
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderKeys();
    var html;
    if (state.mode === 'M') html = renderCalc();
    else if (state.mode === 'G') html = renderThread();
    else html = ms().wizard ? renderWizard(ms().wizard, m.title) : renderIntro(m);
    lcd.innerHTML = html;
    lcd.classList.toggle('mode-m', state.mode === 'M');
    var wz = state.mode === 'M' ? null : ms().wizard;
    var wzShown = wz && (state.mode !== 'G' || ms().view === 'wizard');
    lcd.classList.toggle('done', !!(wzShown && wz.done));
    // Scrolla aktivt fält / resultat i bild om displayen är för liten
    var target = lcd.querySelector('.l-result') || lcd.querySelector('.l-row.active');
    if (target && target.scrollIntoView) {
      var lr = lcd.getBoundingClientRect(), tr = target.getBoundingClientRect();
      if (tr.bottom > lr.bottom || tr.top < lr.top) target.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderKeys() {
    var defs = MR.keysFor(state.mode, ms());
    state.keyDefs = defs;
    fnKeys.forEach(function (el, i) {
      var k = defs[i] || { type: 'none', label: '', disabled: true };
      el.innerHTML = k.label
        ? '<span class="kl">' + esc(k.label) + '</span>' + (k.sub ? '<span class="ks">' + esc(k.sub) + '</span>' : '')
        : '';
      el.disabled = !!k.disabled;
      el.classList.toggle('on', !!k.active);
      el.classList.toggle('long', (k.label || '').length > 3);
      el.setAttribute('aria-label', k.label ? (k.label + (k.sub ? ' – ' + k.sub : '')) : 'Ingen funktion');
    });
  }

  function head(left, right) {
    return '<div class="l-head"><span>' + esc(left) + '</span><span class="l-ind">' + (right || '') + '</span></div>';
  }

  function msgLine(text, err) {
    return '<div class="l-msg' + (err ? ' err' : '') + '">' + (err ? '⚠ ' : '') + esc(text) + '</div>';
  }

  function renderCalc() {
    var v = state.calc.view();
    var ind = (v.memory ? '<b>M</b>' : '') + (v.open > 0 ? ' <b>(' + v.open + '</b>' : '');
    var mainLen = v.main.length;
    var size = mainLen > 16 ? 's3' : mainLen > 12 ? 's2' : mainLen > 9 ? 's1' : '';
    var h = head('MINIRÄKNARE', ind);
    h += '<div class="c-expr">' + (esc(v.expr) || '&nbsp;') + '</div>';
    h += '<div class="c-main ' + size + (v.error ? ' err' : '') + '">' + esc(v.error ? 'Fel' : v.main) + '</div>';
    if (v.error) h += msgLine(v.error, true);
    else if (state.flash) h += msgLine(state.flash.text, state.flash.err);
    else h += '<div class="l-msg dim">' + (v.memory ? 'M = ' + esc(Fmt.calc(v.memoryValue)) : '&nbsp;') + '</div>';
    return h;
  }

  function renderIntro(m) {
    var defs = MR.keysFor(m.id, ms()).filter(function (k) { return k.type === 'calc'; });
    var h = head(m.title, '');
    h += '<div class="l-title">VÄLJ BERÄKNING</div>';
    h += '<div class="l-list">' + defs.map(function (k) {
      var c = Calcs[k.id];
      return '<div><b>' + esc(c.keyLabel || c.sym) + '</b> ' + esc(c.title.charAt(0) + c.title.slice(1).toLowerCase()) + '</div>';
    }).join('') + '</div>';
    h += state.flash ? msgLine(state.flash.text, state.flash.err) : msgLine('Tryck på en grå tangent för att börja.');
    return h;
  }

  /** Ersätter symboler i formelns högerled med inmatade värden */
  function substitute(line, def, values) {
    var m = line.match(/^(.*?)(=|≈)(.*)$/);
    if (!m) return line;
    var bySym = {};
    def.inputs.forEach(function (f) { bySym[f.sym] = Fmt.num(values[f.key]); });
    var rhs = m[3].replace(/[A-Za-zεσ][A-Za-z0-9εσ]*/g, function (tok) { return bySym[tok] !== undefined ? bySym[tok] : tok; });
    return m[1] + m[2] + rhs;
  }

  function renderWizard(w, modeTitle) {
    var d = w.def;
    var h = head(modeTitle, '');
    h += '<div class="l-title">' + esc(d.title) + ' <b>' + esc(d.keyLabel && d.keyLabel !== d.sym ? d.keyLabel : d.sym) + '</b></div>';
    h += '<div class="l-formula"><span class="l-cap">Formel</span>' + d.formula.map(function (f) { return '<div>' + esc(f) + '</div>'; }).join('') + '</div>';
    h += '<div class="l-inputs">' + d.inputs.map(function (f, i) {
      var active = !w.done && i === w.idx, val = '';
      if (active && w.buf !== '') val = esc(Fmt.input(w.buf));
      else if (w.values[f.key] !== undefined) val = esc(Fmt.num(w.values[f.key]));
      var shown = val || '<span class="ph">___</span>';
      return '<div class="l-row' + (active ? ' active' : '') + (active && w.error ? ' bad' : '') + '" data-field="' + i + '">' +
        '<span class="l-lbl">' + esc(f.label) + ' <i>' + esc(f.sym) + '</i></span>' +
        '<span class="l-val">' + shown + (active ? '<span class="cur"></span>' : '') + '</span>' +
        '<span class="l-unit">' + esc(f.unit) + '</span></div>';
    }).join('') + '</div>';

    if (w.done && w.result) {
      h += '<div class="l-result"><div class="l-subst">' +
        d.formula.map(function (f) { return '<div>' + esc(substitute(f, d, w.values)) + '</div>'; }).join('') + '</div>';
      h += '<span class="l-cap">Resultat</span>';
      h += w.result.results.map(function (r, i) {
        return '<div class="l-r' + (i === 0 ? ' main' : '') + '"><span class="l-rs">' + esc(r.sym) + ' =</span> <b>' +
          esc(Fmt.num(r.value, r.dec)) + '</b> <span class="l-ru">' + esc(r.unit) + '</span></div>';
      }).join('');
      if (d.notes) h += d.notes.map(function (n) { return '<div class="l-note">' + esc(n) + '</div>'; }).join('');
      h += '</div>';
    }

    if (w.error) h += msgLine(w.error, true);
    else if (state.flash) h += msgLine(state.flash.text, state.flash.err);
    else if (w.done) h += msgLine('ENTER = ändra värden · tryck på ett fält för att ändra det');
    else {
      var f = d.inputs[w.idx];
      h += msgLine('Ange ' + fieldName(f) + ' [' + f.unit + '] → ENTER');
    }
    return h;
  }

  function renderThread() {
    var g = state.m.G;
    if (g.view === 'wizard' && g.wizard) return renderWizard(g.wizard, 'GÄNGNING');
    var sys = Threads.systems[g.system];
    var tk = MR.threadKeys(g);
    var h = head('GÄNGNING', esc(sys.short) + ' · sid ' + (tk.page + 1) + '/' + tk.pages);

    if (g.view === 'thread' && g.thread) {
      var t = Threads.get(g.system, g.thread);
      var theo = Threads.theoreticalDrill(t.d, t.p), d1 = Threads.basicMinor(t.d, t.p);
      h += '<div class="l-title big">' + esc(t.label) + ' × ' + esc(Fmt.num(t.p, 2)) + '</div>';
      h += '<div class="l-sub">' + esc(sys.name) + '</div>';
      h += '<div class="t-grid">' +
        '<span>Nominell diameter D</span><b>' + Fmt.num(t.d, 2) + ' mm</b>' +
        '<span>Stigning P</span><b>' + Fmt.num(t.p, 2) + ' mm</b>' +
        '</div>';
      // Skärande tapp: befintligt tabellvärde (t.drill), minst en decimal (5 → 5,0)
      var cutTxt = Fmt.num(t.drill, 2);
      if (cutTxt.indexOf(',') < 0) cutTxt += ',0';
      h += '<div class="t-box rec"><span class="tag">SKÄRANDE TAPP · REKOMMENDERAD STANDARDBORR</span>' +
        '<div class="t-drill">Borr: Ø ' + cutTxt + ' mm</div></div>';
      // Presstapp / formande gängtapp: separat Walter-tabellvärde (t.formingDrill), räknas inte fram
      if (typeof t.formingDrill === 'number') {
        h += '<div class="t-box rec"><span class="tag">PRESSTAPP (FORMANDE) · TOL ±' + t.formingTol.toFixed(2).replace('.', ',') + ' MM</span>' +
          '<div class="t-drill">Borr: Ø ' + t.formingDrill.toFixed(2).replace('.', ',') + ' mm</div></div>';
      } else {
        h += '<div class="t-box theo"><span class="tag">PRESSTAPP (FORMANDE)</span><div>Tabellvärde saknas för denna gänga.</div></div>';
      }
      h += '<div class="t-box theo"><span class="tag">TEORETISK · SKÄRANDE TAPP</span>' +
        '<div>Borrdiameter = D − P</div>' +
        '<div>= ' + Fmt.num(t.d, 2) + ' − ' + Fmt.num(t.p, 2) + ' = <b>' + Fmt.num(theo, 3) + ' mm</b></div></div>';
      h += '<div class="l-note">Kärndiameter D1 (bas) = ' + Fmt.num(d1, 3) + ' mm. Presstapp: Walter-tabellvärde. ' + esc(sys.source) + '.</div>';
    } else {
      h += '<div class="l-title">' + esc(sys.name.toUpperCase()) + '</div>';
      h += '<div class="l-list one">' +
        '<div>Välj gängstorlek med de grå tangenterna.</div>' +
        '<div><b>SID ▶</b> nästa sida · <b>' + esc(sys.short) + '→</b> byt gängsystem</div>' +
        '<div><b>EGEN</b> valfri diameter och stigning</div>' +
        '<div class="dim">Förberett: ' + esc(Threads.pending().join(', ')) + '</div>' +
        '</div>';
    }
    // Sökraden visas alltid i startvyn, i gängvyn bara när man börjat skriva
    if (g.view !== 'thread' || g.buffer) {
      h += '<div class="l-row search' + (g.buffer ? ' active' : '') + '"><span class="l-lbl">Sök Ø</span><span class="l-val">' +
        (g.buffer ? esc(Fmt.input(g.buffer)) : '<span class="ph">___</span>') + '<span class="cur"></span></span><span class="l-unit">mm</span></div>';
    }
    if (state.flash) h += msgLine(state.flash.text, state.flash.err);
    else if (g.view !== 'thread') h += msgLine('Skriv diameter + ENTER för snabbsök.');
    return h;
  }

  /* ------------------------------------------------------------------ */
  /* Touch / pekare                                                      */
  /* ------------------------------------------------------------------ */
  function keyAction(el) {
    if (el.hasAttribute('data-mode')) return ['mode', el.getAttribute('data-mode')];
    if (el.hasAttribute('data-fn')) return ['fn', el.getAttribute('data-fn')];
    return [el.getAttribute('data-k'), el.getAttribute('data-v')];
  }

  function haptic() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* iOS saknar stöd */ } }

  Array.prototype.forEach.call(document.querySelectorAll('.key'), function (el) {
    var downAt = 0;
    function release() {
      var wait = Math.max(0, 90 - (Date.now() - downAt));
      setTimeout(function () { el.classList.remove('pressed'); }, wait);
    }
    el.addEventListener('pointerdown', function (e) {
      if (el.disabled) return;
      if (e.button !== undefined && e.button > 0) return;
      e.preventDefault();
      downAt = Date.now();
      el.classList.add('pressed');
      haptic();
      var a = keyAction(el);
      press(a[0], a[1]);
    });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
    // Tangentbordsaktivering (Enter/Space på fokuserad knapp)
    el.addEventListener('click', function (e) {
      if (e.detail !== 0) return;
      var a = keyAction(el);
      press(a[0], a[1]);
    });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });

  /* Display: tryck på fält = välj fält, svep i sidled = radera */
  var sx = 0, sy = 0;
  lcd.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; });
  lcd.addEventListener('pointerup', function (e) {
    var dx = e.clientX - sx, dy = e.clientY - sy;
    state.flash = null;
    if (Math.abs(dx) > 40 && Math.abs(dy) < 30) {
      if (state.mode === 'M') calcInput('back');
      else if (state.mode === 'G') threadInput('back');
      else machiningInput('back');
      render(); return;
    }
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      var row = e.target.closest && e.target.closest('.l-row[data-field]');
      var s = ms();
      if (row && s.wizard) { wGoto(s.wizard, s.store, Number(row.getAttribute('data-field'))); render(); }
    }
  });

  /* Förhindra zoom, scroll och textmarkering */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('touchmove', function (e) {
    var el = e.target.closest && e.target.closest('.lcd');
    if (!el || el.scrollHeight <= el.clientHeight) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('selectstart', function (e) { e.preventDefault(); });

  /* Fysiskt tangentbord (dator) */
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key, map = null;
    if (/^[0-9]$/.test(k)) map = ['digit', k];
    else if (k === '.' || k === ',') map = ['dot'];
    else if (k === '+') map = ['op', '+'];
    else if (k === '-') map = ['op', '−'];
    else if (k === '*' || k === 'x') map = ['op', '×'];
    else if (k === '/') map = ['op', '÷'];
    else if (k === 'Enter' || k === '=') map = ['enter'];
    else if (k === 'Backspace') map = ['back'];
    else if (k === 'Escape') map = ['c'];
    else if (k === 'Delete') map = ['ce'];
    else if (k === '(' && state.mode === 'M') map = ['lp'];
    else if (k === ')' && state.mode === 'M') map = ['rp'];
    else if (/^[msfbg]$/i.test(k)) map = ['mode', k.toUpperCase()];
    else if (k === 'ArrowUp' && state.mode !== 'M') map = ['prev'];
    if (!map) return;
    e.preventDefault();
    if (map[0] === 'prev') {
      state.flash = null;
      var s = ms(); var w = state.mode === 'G' ? (s.view === 'wizard' ? s.wizard : null) : s.wizard;
      if (w) wizardInput(w, s, 'prev'); render(); return;
    }
    press(map[0], map[1]);
  });

  /* Exponera för test */
  window.MR.App = { state: state, press: press, render: render };

  render();

  /* Service worker (kräver http/https) */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline-stöd ej tillgängligt */ });
    });
  }
})();
