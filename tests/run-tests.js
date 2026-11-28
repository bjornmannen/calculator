/* Testsvit.  Kör:  node tests/run-tests.js
   Del 1 (formler, enheter, motor) kräver bara Node.
   Del 2 (UI – alla knappar) kräver jsdom:  npm i jsdom   */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) pass++;
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + extra : '')); }
}
function near(a, b, tol, name) { ok(Math.abs(a - b) <= (tol || 1e-9) * Math.max(1, Math.abs(b)), name, a + ' ≠ ' + b); }

/* ===================== DEL 1: logik ===================== */
const ctx = { console };
ctx.globalThis = ctx;
vm.createContext(ctx);
['threads', 'formulas', 'engine', 'modes'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' }));
const MR = ctx.MR, F = MR.Formulas, E = MR.Engine, Fmt = MR.Format;

console.log('Del 1: formler, enheter, motor');

// --- Formler med exempelvärden ---
near(F.cuttingSpeed(80, 1200), 301.5928947, 1e-8, 'Vc(80,1200)');
ok(Fmt.num(F.cuttingSpeed(80, 1200)) === '301,6', 'Vc visas 301,6', Fmt.num(F.cuttingSpeed(80, 1200)));
near(F.spindleSpeed(301.5928947, 80), 1200, 1e-8, 'n(Vc,D)');
near(F.diameter(301.5928947, 1200), 80, 1e-8, 'D(Vc,n)');
near(F.turningQ(200, 2, 0.2), 80, 1e-12, 'Q svarv');
near(F.machiningTime(100, F.feedRate(0.2, 1000)), 0.5, 1e-12, 'Tc svarv 0,5 min');
near(F.turningPower(200, 2, 0.2, 2000), 2.6666667, 1e-7, 'Pc svarv');
near(F.torque(10, 1000), 95.4929659, 1e-8, 'Mc');
near(F.roughnessRt(0.2, 0.8), 6.25, 1e-12, 'Rt');
near(F.roughnessRa(0.2, 0.8), 1.605, 1e-12, 'Ra');
near(F.feedFromRa(F.roughnessRa(0.2, 0.8), 0.8), 0.2, 1e-3, 'fn från Ra (invers)');
near(F.millingFeed(0.1, 4, 2000), 800, 1e-12, 'vf fräs');
near(F.feedPerTooth(800, 4, 2000), 0.1, 1e-12, 'fz');
near(F.millingFeedPerRev(0.1, 4), 0.4, 1e-12, 'fn fräs');
near(F.millingQ(2, 20, 800), 32, 1e-12, 'Q fräs');
near(F.millingPower(2, 20, 800, 1800), 0.96, 1e-12, 'Pc fräs');
near(F.drillingQ(100, 10, 0.2), 50, 1e-12, 'Q borr');
near(F.drillingPower(0.2, 100, 10, 2000), 1.6666667, 1e-7, 'Pc borr');
near(F.drillPointLength(10, 140), 1.8198512, 1e-7, 'Spetslängd 140°');
near(F.drillPointLength(10, 118), 10 / (2 * Math.tan(59 * Math.PI / 180)), 1e-12, 'Spetslängd 118°');
near(F.drillPointLength(10, 118), 3.0043031, 1e-7, 'Spetslängd 118° = 3,004');
near(F.feedPerRev(636.6, 3183), 0.2, 1e-4, 'fn borr');

// --- Dimensionsanalys: korskontroll i SI-enheter ---
(function () {
  // Svarvning: F = kc·ap·fn [N], v [m/s], P = F·v [W]
  const kc = 2000e6 /*Pa*/, ap = 2e-3, fn = 0.2e-3, v = 200 / 60;
  near(F.turningPower(200, 2, 0.2, 2000), kc * ap * fn * v / 1000, 1e-9, 'SI: Pc svarv');
  // Q svarv: v·ap·fn [m³/s] → cm³/min
  near(F.turningQ(200, 2, 0.2), v * ap * fn * 1e6 * 60, 1e-9, 'SI: Q svarv');
  // Fräsning: P = Q[m³/s]·kc[Pa]
  const Qm = 2e-3 * 20e-3 * (800e-3 / 60);
  near(F.millingPower(2, 20, 800, 1800), Qm * 1800e6 / 1000, 1e-9, 'SI: Pc fräs');
  near(F.millingQ(2, 20, 800), Qm * 1e6 * 60, 1e-9, 'SI: Q fräs');
  // Borrning: Q = π D²/4 · fn · n
  const D = 10e-3, n = 100 * 1000 / (Math.PI * 10) / 60 /*varv/s*/;
  const Qd = Math.PI * D * D / 4 * 0.2e-3 * n;
  near(F.drillingQ(100, 10, 0.2), Qd * 1e6 * 60, 1e-9, 'SI: Q borr');
  near(F.drillingPower(0.2, 100, 10, 2000), Qd * 2000e6 / 1000, 1e-9, 'SI: Pc borr');
  // Moment: P = ω·M  → M = P/(2πn/60)
  near(F.torque(10, 1000), 10000 / (2 * Math.PI * 1000 / 60), 1e-12, 'SI: Mc');
  // Vc: π·D[m]·n[varv/min] = m/min
  near(F.cuttingSpeed(80, 1200), Math.PI * 0.08 * 1200, 1e-12, 'SI: Vc');
})();

// --- Gängdata ---
const T = MR.Threads;
const Mlist = T.systems.M.threads.map(t => t.label);
['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'M14', 'M16', 'M18', 'M20', 'M24'].forEach(l =>
  ok(Mlist.indexOf(l) >= 0, 'Gänga finns: ' + l));
T.systems.M.threads.concat(T.systems.MF.threads).forEach(t => {
  const theo = T.theoreticalDrill(t.d, t.p), d1 = T.basicMinor(t.d, t.p);
  ok(t.drill > d1 && t.drill < t.d, t.name + ': borr mellan D1 och D', t.drill);
  ok(Math.abs(t.drill - theo) <= 0.06, t.name + ': borr ≈ D−P', t.drill + ' vs ' + theo);
});
const m10 = T.get('M', 'M10x1.5');
ok(m10 && m10.d === 10 && m10.p === 1.5 && m10.drill === 8.5, 'M10 × 1,5 → 8,5');
near(T.theoreticalDrill(10, 1.5), 8.5, 1e-12, 'M10 teoretisk 8,5');


// --- Presstapp (Walter-tabell) – separat från skärande tapp ---
const WALTER = { 'M2':1.82,'M2.5':2.30,'M3':2.80,'M4':3.70,'M5':4.65,'M6':5.55,'M8':7.40,'M10':9.30,'M12':11.20,'M14':13.10,'M16':15.10,'M18':16.90,'M20':18.90,'M22':20.90,'M24':22.70 };
Object.keys(WALTER).forEach(l => {
  const t = T.systems.M.threads.find(x => x.label === l);
  ok(t && t.formingDrill === WALTER[l], l + ': presstapp ' + WALTER[l], t && t.formingDrill);
  ok(t && t.formingDrill !== t.drill && t.formingDrill > t.drill, l + ': presstapp skild från skärande');
  ok(t && t.formingTol === (t.p <= 0.30 ? 0.01 : t.p < 0.5 ? 0.02 : t.p < 1 ? 0.03 : 0.05), l + ': tolerans');
});
const cutOld = { 'M2':1.6,'M6':5.0,'M10':8.5,'M12':10.2,'M24':21.0 };
Object.keys(cutOld).forEach(l => ok(T.systems.M.threads.find(x => x.label === l).drill === cutOld[l], l + ': skärande oförändrad'));
['M1.6','M3.5','M27','M48'].forEach(l => ok(T.systems.M.threads.find(x => x.label === l).formingDrill === null, l + ': ingen påhittad presstapp'));
ok(T.systems.MF.threads.every(x => x.formingDrill === null), 'MF: inga presstappvärden');

// --- Motor ---
near(E.evaluateString('2+3×4'), 14, 0, 'prioritet');
near(E.evaluateString('(2+3)×4'), 20, 0, 'parenteser');
near(E.evaluateString('−5+2'), -3, 0, 'unärt minus');
near(E.evaluateString('0.1+0.2'), 0.3, 0, 'flyttalsstädning');
near(E.evaluateString('80+2'), 82, 0, 'uttryck i inmatning');
['5÷0', '5+', '', '1..2', '(2+3'].forEach(s => {
  let threw = false; try { E.evaluateString(s); } catch (e) { threw = e instanceof E.CalcError || /./.test(e.message); }
  ok(threw, 'fel kastas för "' + s + '"');
});

// --- Formatering ---
ok(Fmt.num(4774.648) === '4775', 'format 4775', Fmt.num(4774.648));
ok(Fmt.num(12500) === '12 500', 'format 12 500', Fmt.num(12500));
ok(Fmt.num(0.125) === '0,125', 'format 0,125', Fmt.num(0.125));
ok(Fmt.num(NaN) === '—' && Fmt.num(Infinity) === '—', 'format NaN/Inf skyddat');
ok(Fmt.calc(1e15) === '1e15', 'exponent', Fmt.calc(1e15));

// --- Validering ---
const V = MR.Vars, val = MR.validateInput;
ok(val(V.D, 0) !== null, 'D=0 blockeras');
ok(val(V.n, -100) !== null, 'n<0 blockeras');
ok(val(V.z, 0) !== null, 'z=0 blockeras');
ok(val(V.z, 2.5) !== null, 'z=2,5 blockeras');
ok(val(V.z, 4) === null, 'z=4 ok');
ok(val(V.ang, 180) !== null, 'vinkel 180 blockeras');
ok(val(V.D, NaN) !== null, 'NaN blockeras');

// --- Alla beräkningar: compute ger ändliga värden + rätt enheter ---
const sample = { D: 80, n: 1200, Vc: 200, ap: 2, ae: 20, fn: 0.2, fz: 0.1, z: 4, vf: 800, L: 100, kc: 2000, Pc: 10, re: 0.8, Ra: 1.6, ang: 140, P: 1.5 };
const expectedUnits = {
  S_Vc: 'm/min', S_n: 'rpm', S_Q: 'cm³/min', S_Tc: 's', S_Pc: 'kW', S_D: 'mm', S_vf: 'mm/min', S_Ra: 'µm', S_fnRa: 'mm/varv', S_Mc: 'Nm',
  F_Vc: 'm/min', F_n: 'rpm', F_vf: 'mm/min', F_fz: 'mm/tand', F_Pc: 'kW', F_D: 'mm', F_Q: 'cm³/min', F_Tc: 's', F_fn: 'mm/varv', F_Mc: 'Nm',
  B_Vc: 'm/min', B_n: 'rpm', B_vf: 'mm/min', B_fn: 'mm/varv', B_Tc: 's', B_D: 'mm', B_Q: 'cm³/min', B_Pc: 'kW', B_Lsp: 'mm', B_Mc: 'Nm',
  G_CUSTOM: 'mm'
};
Object.keys(MR.Calcs).forEach(id => {
  const c = MR.Calcs[id], v = {};
  c.inputs.forEach(f => v[f.key] = sample[f.key]);
  const out = c.compute(v);
  ok(out.results.every(r => isFinite(r.value)), id + ': ändligt resultat');
  ok(out.results[0].unit === expectedUnits[id], id + ': enhet ' + expectedUnits[id], out.results[0].unit);
  ok(c.formula && c.formula.length > 0, id + ': formel finns');
});
// Tc: sekunder = minuter × 60
(function () { const o = MR.Calcs.S_Tc.compute({ L: 100, n: 1000, fn: 0.2 }); near(o.results[0].value, 30, 1e-12, 'Tc 30 s'); near(o.results[1].value, 0.5, 1e-12, 'Tc 0,5 min'); })();
ok(MR.Calcs.G_CUSTOM.check({ D: 2, P: 3 }) !== null, 'EGEN: P ≥ D blockeras');

// --- Tangentkonfiguration ---
const labels = (m, ms) => MR.keysFor(m, ms || { store: {}, wizard: null }).map(k => k.label);
ok(labels('S').slice(0, 5).join('|') === 'Vc|n|Q|Tc|Pc', 'S rad 1', labels('S').slice(0, 5).join('|'));
ok(labels('F').slice(0, 5).join('|') === 'Vc|n|vf|fz|Pc', 'F rad 1', labels('F').slice(0, 5).join('|'));
ok(labels('F')[9] === 'Mc', 'F rad 2 längst till höger = Mc');
ok(labels('B').slice(0, 5).join('|') === 'Vc|n|vf|fn|Tc', 'B rad 1', labels('B').slice(0, 5).join('|'));
['M', 'S', 'F', 'B'].forEach(m => ok(MR.keysFor(m, { store: {}, wizard: null }).length === 12, m + ': 12 tangenter'));
ok(MR.threadKeys({ system: 'M', page: 0, view: 'intro' }).keys.length === 12, 'G: 12 tangenter');

console.log('  Del 1: ' + pass + ' ok, ' + fail + ' fel');

/* ===================== DEL 2: UI ===================== */
let JSDOM;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { console.log('Del 2 hoppas över (jsdom saknas: npm i jsdom)'); finish(); return; }
console.log('Del 2: UI – alla knappar');
const p1 = pass, f1 = fail;

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'file:///app/index.html' });
const w = dom.window;
const jsErrors = [];
w.addEventListener('error', e => jsErrors.push(e.message));
['threads', 'formulas', 'engine', 'modes', 'app'].forEach(f => w.eval(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')));
const doc = w.document;
const lcd = () => doc.getElementById('lcd').textContent.replace(/\s+/g, ' ');
const title = () => doc.getElementById('modeTitle').textContent;
let badSeen = 0;
function tapEl(el) {
  if (!el) throw new Error('saknad knapp');
  const ev = new w.MouseEvent('pointerdown', { bubbles: true, cancelable: true });
  el.dispatchEvent(ev);
  el.dispatchEvent(new w.MouseEvent('pointerup', { bubbles: true }));
  if (/NaN|Infinity|undefined/.test(lcd())) { badSeen++; if (badSeen < 4) console.log('  ! ogiltig text: ' + lcd()); }
}
const mode = m => tapEl(doc.querySelector('[data-mode="' + m + '"]'));
const fn = i => tapEl(doc.querySelector('[data-fn="' + i + '"]'));
const k = (kind, v) => tapEl(doc.querySelector('[data-k="' + kind + '"]' + (v !== undefined ? '[data-v="' + v + '"]' : '')));
function type(str) {
  for (const ch of String(str)) {
    if (/[0-9]/.test(ch)) k('digit', ch);
    else if (ch === '.' || ch === ',') k('dot');
    else if ('+−×÷'.includes(ch)) k('op', ch);
    else if (ch === '=') k('enter');
  }
}
const fnLabels = () => Array.from(doc.querySelectorAll('[data-fn]')).map(b => (b.querySelector('.kl') || { textContent: '' }).textContent);
const fnIndex = lbl => fnLabels().indexOf(lbl);
const has = (s, name) => ok(lcd().includes(s), name, lcd());

// --- Lägen ---
ok(title() === 'MINIRÄKNARE', 'start = MINIRÄKNARE');
const titles = { M: 'MINIRÄKNARE', S: 'SVARVNING', F: 'FRÄSNING', B: 'BORRNING', G: 'GÄNGNING' };
Object.keys(titles).forEach(m => {
  mode(m);
  ok(title() === titles[m], 'rubrik ' + m, title());
  ok(doc.querySelector('[data-mode="' + m + '"]').classList.contains('on'), m + ' markerad');
  ok(doc.querySelectorAll('.mkey.on').length === 1, m + ': endast en markerad');
});
mode('S'); const sL = fnLabels().join('|');
mode('F'); const fL = fnLabels().join('|');
ok(sL !== fL, 'grå tangenter byter funktion S→F');

// --- M: miniräknare ---
mode('M');
const main = () => doc.querySelector('.c-main').textContent;
k('c'); type('12+3×4='); ok(main() === '24', '12+3×4=24', main());
k('c'); type('7÷0='); has('Division med noll', '7÷0 blockeras');
k('c'); type('2,5×2='); ok(main() === '5', '2,5×2=5', main());
k('c'); type('1,5'); ok(main() === '1,5', 'decimal visas med komma', main());
k('c'); type('10−4='); ok(main() === '6', '10−4=6');
k('c'); type('9÷4='); ok(main() === '2,25', '9÷4=2,25');
type('+1='); ok(main() === '3,25', 'fortsätt på resultat', main());
k('c'); type('123'); k('ce'); type('7='); ok(main() === '7', 'CE rensar post', main());
k('c'); type('123'); fn(fnIndex('⌫')); ok(main() === '12', '⌫ backspace', main());
k('c'); type('81'); fn(fnIndex('√')); ok(main() === '9', '√81=9', main());
k('c'); type('12'); fn(fnIndex('x²')); type('='); ok(main() === '144', 'x²', main());
k('c'); type('4'); fn(fnIndex('1/x')); type('='); ok(main() === '0,25', '1/x', main());
k('c'); type('50'); fn(fnIndex('%')); type('='); ok(main() === '0,5', '%', main());
k('c'); type('2×'); fn(fnIndex('π')); type('='); ok(main() === '6,28318530718', '2×π', main());
k('c'); type('2×'); fn(fnIndex('(')); type('3+4'); fn(fnIndex(')')); type('='); ok(main() === '14', '2×(3+4)=14', main());
k('c'); type('5'); fn(fnIndex('±')); type('+2='); ok(main() === '−3', '±', main());
k('c'); type('0'); fn(fnIndex('1/x')); has('Division med noll', '1/0 blockeras');
k('c'); type('4'); fn(fnIndex('±')); fn(fnIndex('√')); has('negativt', '√ negativt blockeras');
k('c'); fn(fnIndex('MC')); type('42'); fn(fnIndex('M+')); k('c'); type('1+'); fn(fnIndex('MR')); type('='); ok(main() === '43', 'M+ / MR', main());
fn(fnIndex('MC')); k('c'); fn(fnIndex('MR')); type('='); ok(main() === '0', 'MC nollställer', main());
k('c'); type('5'); k('c'); ok(main() === '0', 'C rensar allt');

// --- Hjälpfunktion för en guidad beräkning ---
function runCalc(m, label, inputs, expect, nth) {
  mode(m);
  const idx = nth !== undefined ? nth : fnIndex(label);
  fn(idx);
  k('c'); // rensa tidigare värden
  fn(idx);
  inputs.forEach(v => { type(String(v)); k('enter'); });
  const r = doc.querySelector('.l-r.main');
  const txt = r ? r.textContent.replace(/\s+/g, ' ').trim() : '(inget resultat) ' + lcd();
  ok(txt === expect, m + ' ' + label + ': ' + expect, txt);
  ok(doc.querySelector('.l-formula') !== null, m + ' ' + label + ': formel visas');
}
// Svarvning
runCalc('S', 'Vc', [80, 1200], 'Vc = 301,6 m/min');
has('Vc = (π × 80 × 1200) / 1000', 'S Vc insatt formel');
runCalc('S', 'n', [301.6, 80], 'n = 1200 rpm');
runCalc('S', 'Q', [200, 2, '0,2'], 'Q = 80 cm³/min');
runCalc('S', 'Tc', [100, 1000, '0,2'], 'Tc = 30 s'); has('0,5 min', 'S Tc minuter'); has('200 mm/min', 'S Tc vf');
runCalc('S', 'Pc', [200, 2, '0,2', 2000], 'Pc = 2,667 kW');
runCalc('S', 'D', [301.6, 1200], 'D = 80 mm');
runCalc('S', 'vf', ['0,2', 1000], 'vf = 200 mm/min');
runCalc('S', 'Ra', ['0,2', '0,8'], 'Ra = 1,605 µm'); has('6,25 µm', 'S Rt');
runCalc('S', '', ['1,6', '0,8'], 'fn = 0,1997 mm/varv', 8);
runCalc('S', 'Mc', [10, 1000], 'Mc = 95,49 Nm');
// Fräsning
runCalc('F', 'Vc', [50, 3000], 'Vc = 471,2 m/min');
runCalc('F', 'n', [200, 10], 'n = 6366 rpm');
runCalc('F', 'vf', ['0,1', 4, 2000], 'vf = 800 mm/min');
runCalc('F', 'fz', [800, 4, 2000], 'fz = 0,1 mm/tand');
runCalc('F', 'Pc', [2, 20, 800, 1800], 'Pc = 0,96 kW');
runCalc('F', 'D', [200, 6366], 'D = 10 mm');
runCalc('F', 'Q', [2, 20, 800], 'Q = 32 cm³/min');
runCalc('F', 'Tc', [400, 800], 'Tc = 30 s');
runCalc('F', 'fn', ['0,1', 4], 'fn = 0,4 mm/varv');
runCalc('F', 'Mc', [5, 3000], 'Mc = 15,92 Nm');
// Borrning
runCalc('B', 'Vc', [10, 3183], 'Vc = 100 m/min');
runCalc('B', 'n', [100, 10], 'n = 3183 rpm');
runCalc('B', 'vf', ['0,2', 3183], 'vf = 636,6 mm/min');
runCalc('B', 'fn', [636.6, 3183], 'fn = 0,2 mm/varv');
runCalc('B', 'Tc', [30, 600], 'Tc = 3 s'); has('0,05 min', 'B Tc minuter');
runCalc('B', 'D', [100, 3183], 'D = 10 mm');
runCalc('B', 'Q', [100, 10, '0,2'], 'Q = 50 cm³/min');
runCalc('B', 'Pc', ['0,2', 100, 10, 2000], 'Pc = 1,667 kW');
runCalc('B', 'Lsp', [10, 140], 'Lsp = 1,82 mm');
runCalc('B', 'Mc', [2, 3183], 'Mc = 6 Nm');

// --- Felkontroll i guidad inmatning ---
mode('S'); fn(fnIndex('Vc')); k('c'); fn(fnIndex('Vc'));
k('enter'); has('Ange diameter D', 'tomt värde → meddelande');
type('0'); k('enter'); has('måste vara större än 0', 'D=0 blockeras');
k('ce'); type('−5'); k('enter'); has('måste vara större än 0', 'negativt blockeras');
k('ce'); type('80+2'); k('enter'); type('1000'); k('enter'); has('Vc = 257,6 m/min', 'räkneuttryck i fält (80+2)');
mode('F'); fn(fnIndex('vf')); k('c'); fn(fnIndex('vf'));
type('0,1'); k('enter'); type('0'); k('enter'); has('heltal, minst 1', 'z=0 blockeras');
k('ce'); type('2,5'); k('enter'); has('heltal, minst 1', 'z=2,5 blockeras');
k('ce'); type('4'); k('enter'); type('5÷0'); k('enter'); has('Division med noll', 'division med 0 i fält');
// ⌫ och ▲ i bearbetningsläge
mode('S'); fn(fnIndex('n')); k('c'); fn(fnIndex('n'));
type('2005'); fn(fnIndex('⌫')); k('enter'); type('40'); fn(fnIndex('▲'));
ok(doc.querySelector('.l-row.active').getAttribute('data-field') === '0', '▲ går till förra fältet');
k('enter'); k('enter'); has('n = 1592 rpm', '⌫ + ▲ + förifyllt värde');
// Delade värden mellan beräkningar (n från förra beräkningen)
fn(fnIndex('vf')); has('1592', 'n förifyllt från föregående resultat');
// Tryck på fält i displayen
const row1 = doc.querySelector('.l-row[data-field="1"]');
row1.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 5 }));
row1.dispatchEvent(new w.MouseEvent('pointerup', { bubbles: true, clientX: 5, clientY: 5 }));
ok(doc.querySelector('.l-row.active').getAttribute('data-field') === '1', 'tryck på fält väljer fält');
// Siffror innan beräkning valts
mode('B'); w.MR.App.state.m.B.wizard = null; w.MR.App.render(); type('5'); has('Välj först en beräkning', 'siffra utan vald beräkning → hjälptext');

// --- Gängning ---
mode('G');
ok(fnLabels().slice(0, 10).join(' ') === 'M1.6 M2 M2.5 M3 M3.5 M4 M5 M6 M8 M10', 'G sida 1', fnLabels().join(' '));
fn(fnIndex('M10'));
has('M10 × 1,5', 'M10 rubrik'); has('Nominell diameter D10 mm', 'M10 D'); has('Stigning P1,5 mm', 'M10 P');
has('10 − 1,5 = 8,5 mm', 'M10 teoretisk'); has('TEORETISK', 'märkt teoretisk'); has('REKOMMENDERAD STANDARDBORR', 'märkt rekommenderad'); has('Ø 8,5 mm', 'M10 rek. borr');
ok(doc.querySelector('[data-fn="9"]').classList.contains('on'), 'M10-tangent markerad');
fn(fnIndex('SID ▶'));
ok(fnLabels().slice(0, 7).join(' ') === 'M12 M14 M16 M18 M20 M22 M24', 'G sida 2', fnLabels().join(' '));
fn(fnIndex('M24')); has('M24 × 3', 'M24'); has('Ø 21,0 mm', 'M24 borr 21,0'); has('Ø 22,70 mm', 'M24 presstapp 22,70');
fn(fnIndex('M12')); has('Ø 10,2 mm', 'M12 borr 10,2'); has('12 − 1,75 = 10,25 mm', 'M12 teoretisk 10,25');
fn(fnIndex('SID ▶')); ok(fnLabels().includes('EGEN'), 'sida 3 har EGEN');
ok(Array.from(doc.querySelectorAll('[data-fn]')).some(b => b.disabled), 'tomma platser inaktiverade');
fn(fnIndex('SID ▶')); ok(fnLabels()[0] === 'M1.6', 'sidbläddring går runt');
type('8'); k('enter'); has('M8 × 1,25', 'snabbsök 8 → M8'); has('Ø 6,8 mm', 'M8 borr 6,8');
type('7'); k('enter'); has('Ingen gänga', 'snabbsök okänd diameter');
type('2'); k('dot'); type('5'); k('enter'); has('M2.5 × 0,45', 'snabbsök 2,5');
k('op', '+'); has('Skriv nominell diameter', 'operator i G → hjälptext');
type('99'); k('ce'); ok(!/Sök Ø 99/.test(lcd()), 'CE rensar sökning');
k('c'); has('METRISK ISO GROVGÄNGA', 'C → startvy');
fn(11); has('Metrisk ISO fingänga', 'byt system till MF');
ok(fnLabels()[0] === 'M6', 'MF första tangent M6', fnLabels()[0]);
fn(fnIndex('M8')); has('M8 × 1', 'MF M8×1'); has('Ø 7,0 mm', 'MF M8 borr 7,0'); has('Tabellvärde saknas', 'MF: presstapp saknas (ej påhittat)');
type('12'); k('enter'); has('Fler stigningar', 'MF flera stigningar för 12');
fn(11); has('Metrisk ISO grovgänga', 'tillbaka till M');
// EGEN
fn(10); fn(10); fn(fnIndex('EGEN'));
type('10'); k('enter'); type('1,5'); k('enter'); has('Dteor = 8,5 mm', 'EGEN 10/1,5 → 8,5'); has('TEORETISK', 'EGEN märkt teoretisk');
k('c'); type('3'); k('enter'); type('4'); k('enter'); has('Stigningen P måste vara mindre', 'EGEN P ≥ D blockeras');
k('c'); k('c'); has('METRISK ISO', 'C i tom EGEN → tillbaka');


// Presstapp i displayen
mode('G'); k('c'); type('6'); k('enter');
has('M6 × 1', 'M6 rubrik'); has('SKÄRANDE TAPP', 'M6 skärande rubrik'); has('Borr: Ø 5,0 mm', 'M6 skärande 5,0');
has('PRESSTAPP', 'M6 presstapp rubrik'); has('Borr: Ø 5,55 mm', 'M6 presstapp 5,55'); has('±0,05', 'M6 tolerans');
type('10'); k('enter'); has('Borr: Ø 8,5 mm', 'M10 skärande 8,5'); has('Borr: Ø 9,30 mm', 'M10 presstapp 9,30');
type('3'); k('enter'); has('Borr: Ø 2,80 mm', 'M3 presstapp 2,80'); has('±0,03', 'M3 tolerans 0,03');
type('2'); k('enter'); has('±0,02', 'M2 tolerans 0,02');
type('1'); k('dot'); type('6'); k('enter'); has('Tabellvärde saknas', 'M1.6 utan presstappdata');
k('c');

// --- Byte mellan lägen behåller tillstånd ---
mode('S'); fn(fnIndex('Vc')); k('c'); fn(fnIndex('Vc')); type('80'); k('enter'); type('1200'); k('enter');
mode('M'); k('c'); type('1+1='); mode('S'); has('Vc = 301,6 m/min', 'S behåller resultat efter lägesbyte');
mode('M'); ok(main() === '2', 'M behåller resultat efter lägesbyte');

// --- Slumpmässig tangenttortyr: alla knappar i alla lägen ---
const allKeys = Array.from(doc.querySelectorAll('.key'));
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let i = 0; i < 6000; i++) tapEl(allKeys[Math.floor(rnd() * allKeys.length)]);
ok(badSeen === 0, 'aldrig NaN/Infinity/undefined på displayen', badSeen);
ok(jsErrors.length === 0, 'inga JavaScript-fel', jsErrors.slice(0, 3).join(' | '));
ok(allKeys.length === 35, '35 knappar (5 läge + 12 grå + 18 fasta)', allKeys.length);

console.log('  Del 2: ' + (pass - p1) + ' ok, ' + (fail - f1) + ' fel');
finish();

function finish() {
  console.log('\nTOTALT: ' + pass + ' ok, ' + fail + ' fel');
  process.exitCode = fail ? 1 : 0;
}
