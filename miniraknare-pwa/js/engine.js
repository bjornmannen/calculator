/* ==========================================================================
   RÄKNEMOTOR + FORMATERING
   --------------------------------------------------------------------------
   - MR.Format   : svensk talformatering (decimalkomma)
   - MR.Engine   : säker uttrycksberäkning (ingen eval), + − × ÷ och parenteser
   - MR.Calculator : tillståndsmaskin för läge M (vanlig miniräknare)
   ========================================================================== */
(function (root) {
  'use strict';
  var MR = root.MR = root.MR || {};

  /* ------------------------------------------------------------------ */
  /* Format                                                              */
  /* ------------------------------------------------------------------ */
  var NNBSP = ' '; // smalt hårt mellanslag som tusentalsavgränsare

  function groupInt(i) {
    if (i.length < 5) return i; // svensk praxis: gruppera från 10 000
    return i.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
  }

  /** '1234.5' → '1234,5' ; '-12345.6' → '−12 345,6' */
  function plainToSv(s) {
    var neg = s.charAt(0) === '-';
    if (neg) s = s.slice(1);
    var parts = s.split('.');
    var out = groupInt(parts[0]) + (parts.length > 1 ? ',' + parts[1] : '');
    return (neg ? '−' : '') + out;
  }

  function smartDecimals(v) {
    var a = Math.abs(v);
    if (a === 0) return 0;
    if (a >= 1000) return 0;
    if (a >= 100) return 1;
    if (a >= 10) return 2;
    if (a >= 1) return 3;
    return Math.min(8, 3 - Math.floor(Math.log10(a)));
  }

  var Format = {
    /** Resultatformat. dec = antal decimaler (valfritt, annars "smart"). */
    num: function (v, dec) {
      if (typeof v !== 'number' || !isFinite(v)) return '—';
      var d = (dec === undefined || dec === null) ? smartDecimals(v) : dec;
      var s = v.toFixed(d);
      if (d > 0) s = s.replace(/\.?0+$/, '');
      if (/^-0(\.0*)?$/.test(s)) s = '0';
      return plainToSv(s);
    },
    /** Format för miniräknarläget, upp till 12 signifikanta siffror. */
    calc: function (v) {
      if (typeof v !== 'number' || !isFinite(v)) return 'Fel';
      if (v === 0) return '0';
      var a = Math.abs(v);
      if (a >= 1e12 || a < 1e-6) {
        var e = v.toExponential(7).split('e');
        var m = e[0].replace(/\.?0+$/, '');
        return plainToSv(m) + 'e' + e[1].replace('+', '');
      }
      return plainToSv(String(Number(v.toPrecision(12))));
    },
    /** Inmatningsbuffert till visning: punkt → komma, minus → minustecken */
    input: function (buf) {
      return String(buf).replace(/\./g, ',').replace(/-/g, '−');
    },
    /** Tal → sträng som kan läggas i en inmatningsbuffert */
    toInput: function (v) {
      var s = String(Number(v.toPrecision(12)));
      return s.indexOf('e') >= 0 ? v.toFixed(10).replace(/\.?0+$/, '') : s;
    },
    plainToSv: plainToSv
  };

  /* ------------------------------------------------------------------ */
  /* Engine                                                              */
  /* ------------------------------------------------------------------ */
  function CalcError(msg) { this.message = msg; this.name = 'CalcError'; }
  CalcError.prototype = Object.create(Error.prototype);

  var OPS = {
    '+': { p: 1, f: function (a, b) { return a + b; } },
    '−': { p: 1, f: function (a, b) { return a - b; } },
    '×': { p: 2, f: function (a, b) { return a * b; } },
    '÷': { p: 2, f: function (a, b) {
      if (b === 0) throw new CalcError('Division med noll är inte tillåten.');
      return a / b;
    } }
  };

  function parseNum(s) {
    if (s === '' || s === '-' || s === '.' || s === '-.') throw new CalcError('Ofullständigt tal.');
    var x = Number(s);
    if (!isFinite(x)) throw new CalcError('Ogiltigt tal.');
    return x;
  }

  function clean(x) { return Number(x.toPrecision(15)); }

  function applyOp(out, o) {
    var b = out.pop(), a = out.pop();
    var r = OPS[o].f(a, b);
    if (!isFinite(r)) throw new CalcError('Resultatet är för stort.');
    out.push(r);
  }

  /** tokens: {t:'num',v:'12.5'} | {t:'op',v:'+'} | {t:'('} | {t:')'} */
  function evaluateTokens(tokens) {
    var out = [], st = [], expectOperand = true;
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (tk.t === 'num') {
        if (!expectOperand) throw new CalcError('Ogiltigt uttryck.');
        out.push(parseNum(tk.v));
        expectOperand = false;
      } else if (tk.t === 'op') {
        if (expectOperand) throw new CalcError('Ofullständigt uttryck.');
        while (st.length && st[st.length - 1] !== '(' && OPS[st[st.length - 1]].p >= OPS[tk.v].p) applyOp(out, st.pop());
        st.push(tk.v);
        expectOperand = true;
      } else if (tk.t === '(') {
        if (!expectOperand) throw new CalcError('Ogiltigt uttryck.');
        st.push('(');
      } else if (tk.t === ')') {
        if (expectOperand) throw new CalcError('Ofullständigt uttryck.');
        while (st.length && st[st.length - 1] !== '(') applyOp(out, st.pop());
        if (!st.length) throw new CalcError('Parenteserna stämmer inte.');
        st.pop();
      }
    }
    if (expectOperand) throw new CalcError('Ofullständigt uttryck.');
    while (st.length) {
      var o = st.pop();
      if (o === '(') throw new CalcError('Parenteserna stämmer inte.');
      applyOp(out, o);
    }
    var r = out[0];
    if (typeof r !== 'number' || !isFinite(r)) throw new CalcError('Resultatet är för stort.');
    return clean(r);
  }

  /** Sträng som "80+2×3" eller "12,5÷2" → tokens */
  function tokenize(str) {
    var s = String(str).replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/,/g, '.');
    var tokens = [], i = 0;
    while (i < s.length) {
      var c = s.charAt(i);
      var last = tokens[tokens.length - 1];
      var unary = c === '−' && (!last || last.t === 'op' || last.t === '(');
      if (/[0-9.]/.test(c) || unary) {
        var j = i + 1;
        while (j < s.length && /[0-9.]/.test(s.charAt(j))) j++;
        var num = s.slice(i, j).replace('−', '-');
        if ((num.match(/\./g) || []).length > 1) throw new CalcError('Ogiltigt tal.');
        tokens.push({ t: 'num', v: num });
        i = j;
      } else if ('+−×÷'.indexOf(c) >= 0) {
        tokens.push({ t: 'op', v: c }); i++;
      } else if (c === '(' || c === ')') {
        tokens.push({ t: c }); i++;
      } else if (c === ' ') {
        i++;
      } else {
        throw new CalcError('Ogiltigt tecken.');
      }
    }
    return tokens;
  }

  function evaluateString(str) {
    if (String(str).trim() === '') throw new CalcError('Inget värde angivet.');
    return evaluateTokens(tokenize(str));
  }

  MR.Engine = {
    CalcError: CalcError,
    evaluateTokens: evaluateTokens,
    evaluateString: evaluateString,
    tokenize: tokenize,
    parseNum: parseNum,
    clean: clean
  };

  /* ------------------------------------------------------------------ */
  /* Calculator (läge M)                                                 */
  /* ------------------------------------------------------------------ */
  var UNARY = {
    sqrt: { f: function (x) {
      if (x < 0) throw new CalcError('Roten ur ett negativt tal är inte definierad.');
      return Math.sqrt(x);
    }, show: function (s) { return '√(' + s + ')'; } },
    sqr: { f: function (x) {
      var r = x * x;
      if (!isFinite(r)) throw new CalcError('Resultatet är för stort.');
      return r;
    }, show: function (s) { return '(' + s + ')²'; } },
    inv: { f: function (x) {
      if (x === 0) throw new CalcError('Division med noll är inte tillåten.');
      return 1 / x;
    }, show: function (s) { return '1/(' + s + ')'; } },
    pct: { f: function (x) { return x / 100; }, show: function (s) { return s + ' %'; } }
  };

  function numTok(v, label) {
    return { t: 'num', v: Format.toInput(clean(v)), fixed: true, label: label || null };
  }

  function Calculator() { this.memory = 0; this.clearAll(); }
  var C = Calculator.prototype;

  C.clearAll = function () {
    this.tokens = []; this.result = null; this.done = false; this.lastExpr = ''; this.error = null;
  };
  C._last = function () { return this.tokens[this.tokens.length - 1]; };
  C._startFresh = function () {
    if (this.done) { this.tokens = []; this.done = false; this.result = null; this.lastExpr = ''; }
    this.error = null;
  };
  C._continueFromResult = function () {
    if (this.done) {
      this.tokens = this.result === null ? [] : [numTok(this.result)];
      this.done = false; this.result = null; this.lastExpr = '';
    }
    this.error = null;
  };
  C._open = function () {
    var c = 0;
    this.tokens.forEach(function (t) { if (t.t === '(') c++; else if (t.t === ')') c--; });
    return c;
  };
  C._matchOpen = function (closeIdx) {
    var depth = 0;
    for (var i = closeIdx; i >= 0; i--) {
      if (this.tokens[i].t === ')') depth++;
      else if (this.tokens[i].t === '(') { depth--; if (depth === 0) return i; }
    }
    return 0;
  };
  C._closedTokens = function () {
    var t = this.tokens.slice();
    while (t.length) {
      var l = t[t.length - 1];
      if (l.t === 'op' || l.t === '(' || (l.t === 'num' && (l.v === '-' || l.v === ''))) t.pop(); else break;
    }
    var open = 0;
    t.forEach(function (x) { if (x.t === '(') open++; else if (x.t === ')') open--; });
    while (open-- > 0) t.push({ t: ')' });
    return t;
  };

  C.digit = function (d) {
    this._startFresh();
    var l = this._last();
    if (l && l.t === 'num' && !l.fixed) {
      if (l.v.replace(/[-.]/g, '').length >= 15) return;
      if (l.v === '0') l.v = d;
      else if (l.v === '-0') l.v = '-' + d;
      else l.v += d;
    } else if (l && l.t === 'num' && l.fixed) {
      this.tokens[this.tokens.length - 1] = { t: 'num', v: d };
    } else {
      if (l && l.t === ')') this.tokens.push({ t: 'op', v: '×' });
      this.tokens.push({ t: 'num', v: d });
    }
  };

  C.dot = function () {
    this._startFresh();
    var l = this._last();
    if (l && l.t === 'num' && !l.fixed) {
      if (l.v.indexOf('.') >= 0) return;
      l.v += (l.v === '' || l.v === '-') ? '0.' : '.';
    } else if (l && l.t === 'num' && l.fixed) {
      this.tokens[this.tokens.length - 1] = { t: 'num', v: '0.' };
    } else {
      if (l && l.t === ')') this.tokens.push({ t: 'op', v: '×' });
      this.tokens.push({ t: 'num', v: '0.' });
    }
  };

  C.op = function (o) {
    this._continueFromResult();
    var l = this._last();
    if (!l) {
      if (o === '−') { this.tokens.push({ t: 'num', v: '-' }); return; }
      this.tokens.push({ t: 'num', v: '0' }); this.tokens.push({ t: 'op', v: o }); return;
    }
    if (l.t === 'op') { l.v = o; return; }
    if (l.t === '(') { if (o === '−') this.tokens.push({ t: 'num', v: '-' }); return; }
    if (l.t === 'num' && l.v === '-') return;
    this.tokens.push({ t: 'op', v: o });
  };

  C.lparen = function () {
    this._startFresh();
    var l = this._last();
    if (l && l.t === 'num' && l.v === '-') { l.v = '-1'; this.tokens.push({ t: 'op', v: '×' }); }
    else if (l && (l.t === 'num' || l.t === ')')) this.tokens.push({ t: 'op', v: '×' });
    this.tokens.push({ t: '(' });
  };

  C.rparen = function () {
    if (this.done) return;
    this.error = null;
    var l = this._last();
    if (this._open() <= 0) { this.error = 'Ingen öppen parentes att stänga.'; return; }
    if (!l || l.t === 'op' || l.t === '(' || (l.t === 'num' && l.v === '-')) { this.error = 'Ange ett tal före ).'; return; }
    this.tokens.push({ t: ')' });
  };

  C.equals = function () {
    if (this.done || !this.tokens.length) return;
    var t = this._closedTokens();
    if (!t.length) return;
    this.lastExpr = prettyTokens(t) + ' =';
    try {
      this.result = evaluateTokens(t); this.error = null;
    } catch (e) {
      this.result = null; this.error = e.message;
    }
    this.done = true;
  };

  C.unary = function (kind) {
    var fn = UNARY[kind];
    this.error = null;
    try {
      if (this.done) {
        if (this.result === null) { this.error = 'Ange ett tal först.'; return; }
        var v0 = clean(fn.f(this.result));
        this.lastExpr = fn.show(Format.calc(this.result)) + ' =';
        this.result = v0;
        return;
      }
      var l = this._last();
      if (l && l.t === 'num' && l.v !== '-') {
        this.tokens[this.tokens.length - 1] = numTok(fn.f(parseNum(l.v)));
        return;
      }
      if (l && l.t === ')') {
        var start = this._matchOpen(this.tokens.length - 1);
        var sub = this.tokens.slice(start);
        var v = fn.f(evaluateTokens(sub));
        this.tokens.splice(start, sub.length, numTok(v));
        return;
      }
      this.error = 'Ange ett tal först.';
    } catch (e) {
      this.error = e.message;
    }
  };

  C._insertConst = function (v, label) {
    this._startFresh();
    var l = this._last();
    if (l && l.t === 'num') {
      var neg = l.v === '-';
      this.tokens[this.tokens.length - 1] = neg ? numTok(-v, label ? '−' + label : null) : numTok(v, label);
    } else {
      if (l && l.t === ')') this.tokens.push({ t: 'op', v: '×' });
      this.tokens.push(numTok(v, label));
    }
  };
  C.pi = function () { this._insertConst(Math.PI, 'π'); };
  C.memRecall = function () { this._insertConst(this.memory, null); };

  C.negate = function () {
    this.error = null;
    if (this.done) {
      if (this.result !== null) this.result = clean(-this.result);
      return;
    }
    var l = this._last();
    if (l && l.t === 'num') {
      if (l.v.charAt(0) === '-') l.v = l.v.slice(1); else l.v = '-' + l.v;
      if (l.label) l.label = l.label.charAt(0) === '−' ? l.label.slice(1) : '−' + l.label;
      if (l.v === '') this.tokens.pop();
      return;
    }
    if (l && l.t === ')') {
      try {
        var start = this._matchOpen(this.tokens.length - 1);
        var sub = this.tokens.slice(start);
        this.tokens.splice(start, sub.length, numTok(-evaluateTokens(sub)));
      } catch (e) { this.error = e.message; }
      return;
    }
    this.tokens.push({ t: 'num', v: '-' });
  };

  C.currentValue = function () {
    if (this.done) return this.result;
    if (!this.tokens.length) return null;
    try { return evaluateTokens(this._closedTokens()); } catch (e) { return null; }
  };

  C.memAdd = function () {
    var v = this.currentValue();
    if (v === null) { this.error = 'Inget värde att lägga i minnet.'; return false; }
    this.memory = clean(this.memory + v);
    this.error = null;
    return true;
  };
  C.memClear = function () { this.memory = 0; };

  C.backspace = function () {
    this.error = null;
    if (this.done) return;
    var l = this._last();
    if (!l) return;
    if (l.t === 'num' && !l.fixed) {
      l.v = l.v.slice(0, -1);
      if (l.v === '') this.tokens.pop();
    } else {
      this.tokens.pop();
    }
  };

  C.clearEntry = function () {
    this.error = null;
    if (this.done) { this.clearAll(); return; }
    var l = this._last();
    if (l && l.t === 'num') this.tokens.pop();
  };

  function tokDisplay(t) {
    if (t.label) return t.label;
    if (t.fixed) return Format.calc(Number(t.v));
    return Format.input(t.v);
  }

  function prettyTokens(tokens) {
    return tokens.map(function (t) {
      if (t.t === 'num') return tokDisplay(t);
      if (t.t === 'op') return ' ' + t.v + ' ';
      return t.t;
    }).join('').replace(/\s+/g, ' ').trim();
  }

  C.view = function () {
    var main;
    if (this.done) {
      main = this.result === null ? 'Fel' : Format.calc(this.result);
    } else {
      var l = this._last();
      if (l && l.t === 'num') main = tokDisplay(l) || '0';
      else if (!this.tokens.length) main = '0';
      else {
        var v = this.currentValue();
        main = v === null ? '0' : Format.calc(v);
      }
    }
    return {
      expr: this.done ? this.lastExpr : prettyTokens(this.tokens),
      main: main,
      memory: this.memory !== 0,
      memoryValue: this.memory,
      open: this._open(),
      error: this.error,
      done: this.done
    };
  };

  MR.Format = Format;
  MR.Calculator = Calculator;
})(typeof window !== 'undefined' ? window : globalThis);
