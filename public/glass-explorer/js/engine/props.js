/**
 * props.js — published glass property models (JS port).
 *
 * Ported 1:1 from the audited Python implementation
 * (the production property-model source), which is
 * data-driven: every surface + covariance block ships in the manifest
 * (exported verbatim from the engine's ewg/data/ewg30 tables and
 * cov_<model>.json files). Every model evaluates on its OWN basis:
 *
 *   VFT η / EC   : mass fraction (lanthanides folded), B components,
 *                  log10(p) = A + B/(T−T0), B = Σ Bᵢ·gᵢ  [Pa·s / S·m⁻¹]
 *   PCT ln[NCAve]: FULL mole conversion, linear terms + Others lump +
 *                  quadratic Al/Al·B + quartic Al terms, ln(NCAve g/L)
 *   ln[kneck]    : mole basis, q_i = x_i/(1−xCl) renorm, kS1200 intercept
 *                  + cross terms  [bubbled reference, Stat 1200 term = 0]
 *   wSO3 3TS     : mass basis, SO3-free renorm (gso3_renorm = BR SO3),
 *                  MT = 3TS − 0.33 wt%
 *   TCLP ln rB   : full mole, linear + Others + 2 cross terms
 *   NP distance  : pseudo-ternary mole geometric form
 *                  P = √3·C/(2S) − a − b(2B+C)/(2S) − c(2B+C)²/(4S²)
 *                  (RESOLUTIONS.md-corrected sign form)
 *   TL-P/TL-Zr/C950 : PQM mass-basis surfaces with the 0.01 / 0.027 gates
 *
 * Upred prediction-uncertainty margins use the engine's covariance blocks
 * and the Table 3.7-calibrated quantile conventions:
 *   η/ε : f = [1, gᵢ/(T−T0)…, B/(T−T0)²], U = t_cl·sd  (two-sided t for
 *         viscosity/EC; one-sided for the processing models)
 *   PCT/TCLP : SUCI √(p·F_{1−2α,(p,n−p)}) · sd  (ln units)
 *   kneck/so3/pqm : t_cl · sd on their own term bases (so3 on the BR glass)
 *
 * Inputs: g = {oxide: mass fraction} — sums to 1, 'Others' key ignored.
 * Browser: window.GlassProps; Node: module.exports.
 */
'use strict';

(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.GlassProps = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  function create(PM, covRaw) {
    // PM = manifest.prop_models, covRaw = manifest.covariance
    const MODELS = PM.models;                 // raw model surfaces (PNNL-38953)
    const MW = PM.mw;                         // g/mol per oxide
    const LANTHANIDES = PM.lanthanides;       // folded into LN2O3
    const RETENTION = PM.retention;           // AR -> BR factors
    const N_POINTS = PM.n_points;
    const TWO_SIDED = PM.two_sided || ['viscosity', 'ec'];
    const SO3_OFFSET = PM.so3_mt_offset;
    const TL_P_GATE = PM.tl_p_gate, TL_ZR_GATE = PM.tl_zr_gate;
    const CL = PM.confidence_default === undefined ? 0.90 : PM.confidence_default;

    // LN2O3 filler retention factor mirrors properties.py's RET30 injection
    if (RETENTION.LN2O3 === undefined) RETENTION.LN2O3 = 0.99721;

    // ---------------- covariance blocks ----------------
    const cov = {};
    for (const name of Object.keys(covRaw || {})) {
      const b = covRaw[name];
      const terms = b.terms;
      const n = terms.length;
      const src = b.matrix || b.M;
      const M = new Array(n);
      for (let i = 0; i < n; i++) {
        M[i] = new Array(n);
        for (let j = 0; j < n; j++) {
          const vi = typeof src[i][j] === 'number' ? src[i][j] : parseFloat(src[i][j]);
          const vj = typeof src[j][i] === 'number' ? src[j][i] : parseFloat(src[j][i]);
          M[i][j] = 0.5 * (vi + vj);   // symmetrize like Python (0.5*(M+M.T))
        }
      }
      cov[name] = {
        terms, idx: new Map(terms.map((t, i) => [t, i])), M,
        n_dim: b.n === undefined ? n : b.n,
      };
    }

    // sd = sqrt(f Σ f) restricted to terms present in the matrix (missing = 0)
    function covSd(model, termPairs) {
      const c = cov[model];
      if (!c) return 0;
      const vals = [], cols = [];
      for (const [k, v] of termPairs) {
        const i = c.idx.get(k);
        if (i !== undefined) { vals.push(v); cols.push(i); }
      }
      const n = cols.length;
      if (!n) return 0;
      let tot = 0;
      for (let a = 0; a < n; a++) {
        let rowSum = 0;
        const r = c.M[cols[a]];
        for (let b = 0; b < n; b++) rowSum += r[cols[b]] * vals[b];
        tot += vals[a] * rowSum;
      }
      return tot > 0 ? Math.sqrt(tot) : 0;
    }

    // ------------- special functions (scipy-faithful, dependency-free) ----
    // Regularized incomplete beta via continued fractions (NR); t & F
    // quantiles by bisection — reproduce scipy.stats to <1e-9 relative.
    const LG_C = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    function lgamma(x) {
      if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
      x -= 1;
      let a = LG_C[0];
      const t = x + 7.5;
      for (let i = 1; i < 9; i++) a += LG_C[i] / (x + i);
      return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
    }
    function betacf(a, b, x) {
      const MAXIT = 300, EPS = 3e-14, FPMIN = 1e-300;
      const qab = a + b, qap = a + 1, qam = a - 1;
      let c = 1, d = 1 - qab * x / qap;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      d = 1 / d;
      let h = d;
      for (let m = 1; m <= MAXIT; m++) {
        const m2 = 2 * m;
        let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
        d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
        c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
        d = 1 / d; h *= d * c;
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
        d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
        c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < EPS) break;
      }
      return h;
    }
    function betai(a, b, x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      const bt = Math.exp(
        lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
      return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a
        : 1 - bt * betacf(b, a, 1 - x) / b;
    }
    function t_cdf(x, dof) {
      const p = 0.5 * betai(0.5 * dof, 0.5, dof / (dof + x * x));
      return x > 0 ? 1 - p : p;
    }
    function t_ppf(pOneSided, dof) {
      let lo = -40, hi = 40;
      for (let i = 0; i < 200; i++) {
        const mid = 0.5 * (lo + hi);
        if (t_cdf(mid, dof) < pOneSided) lo = mid; else hi = mid;
      }
      return 0.5 * (lo + hi);
    }
    function f_cdf(x, d1, d2) {
      if (x <= 0) return 0;
      return betai(0.5 * d1, 0.5 * d2, (d1 * x) / (d1 * x + d2));
    }
    function f_ppf(p, d1, d2) {
      let lo = 0, hi = 1;
      while (hi < 1e12 && f_cdf(hi, d1, d2) < p) {
        if (f_cdf(hi * 2, d1, d2) < p) { hi *= 2; } else { hi *= 1.5; }
      }
      for (let i = 0; i < 200; i++) {
        const mid = 0.5 * (lo + hi);
        if (f_cdf(mid, d1, d2) < p) lo = mid; else hi = mid;
      }
      return 0.5 * (lo + hi);
    }

    // ---------------- Upred multipliers (memoized) ------------------------
    const clMemo = new Map(), sucniMemo = new Map();
    function dofOf(model) {
      const c = cov[model];
      const p = c ? c.n_dim : 0;
      const d = (N_POINTS[model] === undefined ? p : N_POINTS[model]) - p;
      return d <= 0 ? 1e6 : d;
    }
    function clFactor(model, confidence) {
      const key = model + '@' + confidence;
      let v = clMemo.get(key);
      if (v === undefined) {
        const a = 1 - confidence;
        v = TWO_SIDED.indexOf(model) >= 0
          ? t_ppf(1 - a / 2, dofOf(model))
          : t_ppf(1 - a, dofOf(model));
        clMemo.set(key, v);
      }
      return v;
    }
    function sucniFactor(model, confidence) {
      const key = model + '@' + confidence;
      let v = sucniMemo.get(key);
      if (v === undefined) {
        const c = cov[model];
        const p = c ? c.n_dim : 0;
        v = p <= 0 ? 0 : Math.sqrt(p * f_ppf(1 - 2 * (1 - confidence), p, dofOf(model)));
        sucniMemo.set(key, v);
      }
      return v;
    }

    // ---------------- composition bases (mirror properties.py) ------------
    function foldLanthanides(g) {
      const gg = {};
      let ln = 0;
      for (const [k, v] of Object.entries(g)) {
        if (LANTHANIDES.indexOf(k) >= 0) ln += v;
        else gg[k] = v;
      }
      if (ln > 0) gg.LN2O3 = (gg.LN2O3 || 0) + ln;
      return gg;
    }

    // AR glass -> BR (divide each key by its retention factor; species with
    // zero retention drop out; lanthanides and 'Others' excluded)
    function toBr(g) {
      const out = {};
      for (const [k, v] of Object.entries(g)) {
        if (k === 'Others') continue;
        if (v <= 1e-12) continue;
        if (LANTHANIDES.indexOf(k) >= 0) continue;
        const r = RETENTION[k] === undefined ? 0.99721 : RETENTION[k];
        if (r <= 0) continue;
        out[k] = v / r;
      }
      return out;
    }

    // full mole conversion of EVERY oxide, normalized over all
    function basisMole(g, named) {
      const gg = foldLanthanides(g);
      let tot = 0;
      const num = {};
      for (const [k, v] of Object.entries(gg)) {
        if (v > 0) {
          num[k] = v / (MW[k] === undefined ? 60.084 : MW[k]);
          tot += num[k];
        }
      }
      const xn = {};
      if (tot > 0) for (const [k, v] of Object.entries(num)) xn[k] = v / tot;
      const out = {};
      let s = 0;
      for (const k of named) {
        if (k === 'Others') continue;
        out[k] = xn[k] === undefined ? 0 : xn[k];
        s += out[k];
      }
      if (named.indexOf('Others') >= 0) out.Others = Math.max(1 - s, 0);
      return out;
    }

    // mass fractions of named components; residual into 'Others'/'Other'
    function basisMass(g, named) {
      const gg = foldLanthanides(g);
      const out = {};
      let s = 0;
      for (const k of named) {
        if (k === 'Others' || k === 'Other') continue;
        out[k] = gg[k] === undefined ? 0 : gg[k];
        s += out[k];
      }
      const residual = Math.max(1 - s, 0);
      if (named.indexOf('Others') >= 0) out.Others = residual;
      if (named.indexOf('Other') >= 0) out.Other = residual;
      return out;
    }

    function linTermsOf(modelKey) {   // keys without '*'
      return Object.keys(MODELS[modelKey].terms)
        .filter((k) => k.indexOf('*') < 0);
    }
    function crossKeys(modelKey) {
      return Object.keys(MODELS[modelKey].terms).filter((k) => k.indexOf('*') >= 0);
    }

    // ---------------- VFT family ----------------
    function vftB(modelKey, g) {
      const terms = MODELS[modelKey].terms;
      const names = Object.keys(terms).filter((k) => k.indexOf('B_') === 0)
        .map((k) => k.slice(2));
      const gv = basisMass(g, names);
      let B = 0;
      for (const k of names) B += terms['B_' + k] * gv[k];
      return B;
    }
    function etaAt(g, T_C) {
      const t = MODELS.viscosity.terms;
      return Math.pow(10, t.A + vftB('viscosity', g) / (T_C + 273.15 - t.T0));
    }
    function ecAt(g, T_C) {
      const t = MODELS.ec.terms;
      return Math.pow(10, t.A + vftB('ec', g) / (T_C + 273.15 - t.T0));
    }
    function upredVft(modelName, g, T_C, confidence) {
      const terms = MODELS[modelName].terms;
      const c = cov[modelName];
      const gv = basisMass(g, c.terms.filter((k) => k.indexOf('B_') === 0)
        .map((k) => k.slice(2)));
      const Tk = T_C + 273.15;
      const T0 = terms.T0;
      let B = 0;
      for (const k of Object.keys(gv)) {
        const bc = terms['B_' + k];
        if (bc !== undefined) B += bc * gv[k];
      }
      const tx = [['A', 1]];
      for (const t of c.terms) {
        if (t.indexOf('B_') === 0) tx.push([t, (gv[t.slice(2)] || 0) / (Tk - T0)]);
      }
      tx.push(['T0', B / ((Tk - T0) * (Tk - T0))]);
      return clFactor(modelName, confidence) * covSd(modelName, tx);
    }

    // ---------------- PCT (ln NCAve, g/L) ----------------
    function lnNca(g) {
      const terms = MODELS.pct.terms;
      const pk = linTermsOf('pct');
      const xn = basisMole(g, pk);
      const a = xn.Al2O3, b = xn.B2O3;
      let v = 0;
      for (const k of pk) v += terms[k] * xn[k];
      v += terms['Al2O3*Al2O3'] * a * a + terms['Al2O3*B2O3'] * a * b
        + terms['B2O3*B2O3'] * b * b
        + terms['Al2O3*Al2O3*Al2O3'] * Math.pow(a, 3)
        + terms['Al2O3*Al2O3*Al2O3*Al2O3'] * Math.pow(a, 4);
      return v;
    }
    function upredPct(g, confidence) {
      const c = cov.pct;
      const pk = linTermsOf('pct');
      const xn = basisMole(g, pk);
      const a = xn.Al2O3, b = xn.B2O3;
      const xm = {
        'Al2O3*Al2O3': a * a, 'Al2O3*B2O3': a * b, 'B2O3*B2O3': b * b,
        '(Al2O3)^3': Math.pow(a, 3), '(Al2O3)^4': Math.pow(a, 4),
      };
      const tx = [];
      for (const t of c.terms) {
        tx.push([t, xn[t] === undefined ? (xm[t] === undefined ? 0 : xm[t]) : xn[t]]);
      }
      return sucniFactor('pct', confidence) * covSd('pct', tx);
    }

    // ---------------- TCLP ----------------
    function lnTclp(g) {
      const terms = MODELS.tclp.terms;
      const tk = linTermsOf('tclp');
      const xn = basisMole(g, tk);
      let v = 0;
      for (const k of tk) v += terms[k] * xn[k];
      v += terms['Li2O*SiO2'] * xn.Li2O * xn.SiO2
        + terms['MgO*Na2O'] * xn.MgO * xn.Na2O;
      return v;
    }
    function upredTclp(g, confidence) {
      const c = cov.tclp;
      const tk = linTermsOf('tclp');
      const xn = basisMole(g, tk);
      const xm = { 'Li2O*SiO2': xn.Li2O * xn.SiO2, 'MgO*Na2O': xn.MgO * xn.Na2O };
      const tx = [];
      for (const t of c.terms) {
        tx.push([t, xn[t] === undefined ? (xm[t] === undefined ? 0 : xm[t]) : xn[t]]);
      }
      return sucniFactor('tclp', confidence) * covSd('tclp', tx);
    }
    function tclpElements(g) {
      const fe = {
        Cd: (g.CdO || 0) * 112.414 / 128.413,
        Cr: (g.Cr2O3 || 0) * 103.992 / 151.989,
        V: (g.V2O5 || 0) * 101.88 / 181.88,
      };
      const rB = Math.exp(lnTclp(g));
      const lim = { Cd: 0.48, Cr: 4.95, V: 16.9 };
      const out = {};
      for (const el in lim) out[el] = Math.min(fe[el] * rB, lim[el]);
      return out;
    }

    // ---------------- kneck (K-3, bubbled reference) ----------------------
    function kneckQ(g) {
      const terms = MODELS.k3.terms;
      const mk = Object.keys(terms).filter(
        (k) => k.indexOf('*') < 0 && k !== 'kS1200');
      const xn = basisMole(g, mk.concat(['Cl']));
      const xCl = xn.Cl || 0;
      const q = {};
      for (const k of mk) q[k] = (xn[k] === undefined ? 0 : xn[k]) / (1 - xCl);
      return q;
    }
    function lnKneck(g) {
      const terms = MODELS.k3.terms;
      const q = kneckQ(g);
      let v = 0;
      for (const k of Object.keys(q)) v += terms[k] * q[k];
      for (const k of crossKeys('k3')) {
        const p = k.split('*');
        v += terms[k] * (q[p[0]] || 0) * (q[p[1]] || 0);
      }
      return v;
    }
    function upredKneck(g, confidence) {
      const c = cov.k3;
      const q = kneckQ(g);
      const tx = [];
      for (const t of c.terms) {
        if (t === 'Stat, 1200') tx.push([t, 0]);
        else if (t.indexOf('*') >= 0) {
          const p = t.split('*');
          tx.push([t, (q[p[0]] || 0) * (q[p[1]] || 0)]);
        } else tx.push([t, q[t] === undefined ? 0 : q[t]]);
      }
      return clFactor('k3', confidence) * covSd('k3', tx);
    }

    // ---------------- sulfate ----------------
    function so3Basis(g, gso3Renorm) {
      const sk = linTermsOf('so3');
      const gs = basisMass(g, sk);
      const denom = 1 - (gso3Renorm === undefined ? (g.SO3 || 0) : gso3Renorm);
      const x = {};
      for (const k of sk) x[k] = denom > 0 ? gs[k] / denom : 0;
      return x;
    }
    function wso3_3ts(g, gso3Renorm) {
      const terms = MODELS.so3.terms;
      const x = so3Basis(g, gso3Renorm);
      let v = 0;
      for (const k of linTermsOf('so3')) v += terms[k] * x[k];
      for (const k of crossKeys('so3')) {
        const p = k.split('*');
        v += terms[k] * (x[p[0]] || 0) * (x[p[1]] || 0);
      }
      return v;
    }
    function upredWso3(g, confidence, gso3Renorm) {
      const c = cov.so3;
      const x = so3Basis(g, gso3Renorm);
      const tx = [];
      for (const t of c.terms) {
        if (t.indexOf('*') >= 0) {
          const p = t.split('*');
          tx.push([t, (x[p[0]] || 0) * (x[p[1]] || 0)]);
        } else tx.push([t, x[t] === undefined ? 0 : x[t]]);
      }
      return clFactor('so3', confidence) * covSd('so3', tx);
    }

    // ---------------- PQM surfaces (tl_p / tl_zr / c950) ------------------
    function pqmBasis(modelKey, g) {
      const nk = linTermsOf(modelKey).filter((k) => k !== 'kS1200');
      return basisMass(g, nk);
    }
    function pqmRaw(modelKey, g) {
      const terms = MODELS[modelKey].terms;
      const gm = pqmBasis(modelKey, g);
      let v = 0;
      for (const k of linTermsOf(modelKey)) {
        if (k !== 'kS1200') v += terms[k] * gm[k];
      }
      for (const k of crossKeys(modelKey)) {
        const p = k.split('*');
        v += terms[k] * (gm[p[0]] || 0) * (gm[p[1]] || 0);
      }
      return v;
    }
    function upredPqm(modelKey, g, confidence) {
      const c = cov[modelKey];
      const gm = pqmBasis(modelKey, g);
      const tx = [];
      for (const t of c.terms) {
        if (t.indexOf('*') >= 0) {
          const p = t.split('*');
          tx.push([t, (gm[p[0]] || 0) * (gm[p[1]] || 0)]);
        } else tx.push([t, gm[t] === undefined ? 0 : gm[t]]);
      }
      return clFactor(modelKey, confidence) * covSd(modelKey, tx);
    }

    // ---------------- nepheline pseudo-ternary distance -------------------
    function nephP(g) {
      const c = MODELS.neph.terms;
      const a = c['Poly a (Const)'], b = c['Poly b (X)'], cc = c['Poly c (X2)'];
      const xn = basisMole(g, ['Na2O', 'CaO', 'MgO', 'Li2O', 'K2O', 'Al2O3',
        'Fe2O3', 'SiO2', 'P2O5', 'B2O3']);
      const A = (xn.Na2O || 0) + 0.3 * (xn.CaO || 0) + 0.4 * (xn.Li2O || 0);
      const B = xn.Al2O3 || 0;
      const C = (xn.SiO2 || 0) + 1.5 * (xn.P2O5 || 0) + 2.0 * (xn.B2O3 || 0);
      const S = A + B + C;
      return Math.sqrt(3) * C / (2 * S) - a - b * (2 * B + C) / (2 * S)
        - cc * Math.pow(2 * B + C, 2) / (4 * S * S);
    }

    function nNaLi(g) {
      const gNa = g.Na2O || 0, gLi = g.Li2O || 0;
      const num = gNa + 2.07 * gLi;
      const den = num + (g.B2O3 || 0) + (g.SiO2 || 0);
      return den > 0 ? num / den : 0;
    }
    function nAlk(g) { return (g.Na2O || 0) + 0.66 * (g.K2O || 0) + 2.07 * (g.Li2O || 0); }
    function nSiAl(g) { return (g.SiO2 || 0) + 1.697 * (g.Al2O3 || 0); }

    // ---------------- full evaluation (Table 3.7 conventions) -------------
    // confidence: 0.90 (recommended CL, default) or 0.99 (Table 3.7 battery)
    function evaluate(gIn, confidence) {
      const CLc = confidence === undefined ? CL : confidence;
      let g = gIn;
      const tot = Object.values(gIn).reduce((s, v) => s + v, 0);
      if (Math.abs(tot - 1) > 1e-3) {
        g = {};
        for (const [k, v] of Object.entries(gIn)) g[k] = v / tot;
      }

      const ave_ln_nl = lnNca(g);
      const nca = Math.exp(ave_ln_nl);

      // sulfate on the BR composition with the BR SO3 renorm denominator
      const gbr = toBr(g);
      const gso3Br = gbr.SO3 || 0;
      const w3ts = wso3_3ts(g, gso3Br);

      const eta1150 = etaAt(g, 1150), eta1100 = etaAt(g, 1100);
      const ec1100 = ecAt(g, 1100), ec1200 = ecAt(g, 1200);
      const lnk = lnKneck(g);
      const npp = nephP(g);
      const lnTclpV = lnTclp(g);
      const tlP = (g.P2O5 || 0) >= TL_P_GATE ? pqmRaw('tl_p', g) : 0;
      const tlZr = (g.ZrO2 || 0) >= TL_ZR_GATE ? pqmRaw('tl_zr', g) : 0;
      const c950v = pqmRaw('c950', g);

      const u_pct = upredPct(g, CLc);
      const u_tclp = upredTclp(g, CLc);
      const u_v15 = upredVft('viscosity', g, 1150, CLc);
      const u_v11 = upredVft('viscosity', g, 1100, CLc);
      const u_v12 = upredVft('viscosity', g, 1200, CLc);
      const u_e11 = upredVft('ec', g, 1100, CLc);
      const u_e12 = upredVft('ec', g, 1200, CLc);
      const u_k3 = upredKneck(g, CLc);
      const u_s3 = upredWso3(gbr, CLc, gso3Br);   // BR basis (Table 3.7 calibrated)
      const u_tlp = upredPqm('tl_p', g, CLc);
      const u_tlz = upredPqm('tl_zr', g, CLc);
      const u_c95 = upredPqm('c950', g, CLc);
      const upred = {
        pct: u_pct, tclp: u_tclp,
        eta1150_ln: u_v15, eta1100_ln: u_v11, eta1200_ln: u_v12,
        ec1100_ln: u_e11, ec1200_ln: u_e12,
        k1208_ln: u_k3, wso3: u_s3, tl_p: u_tlp, tl_zr: u_tlz, c950: u_c95,
        // legacy alias keys (property-unit Upred, as the app/parity tests use)
        eta1150: u_v15 * Math.LN10 * eta1150,
        eta1100: u_v11 * Math.LN10 * eta1100,
        ec1100: u_e11 * Math.LN10 * ec1100,
        ec1200: u_e12 * Math.LN10 * ec1200,
        k1208: u_k3,
        phos: 0,
      };

      return {
        ave_ln_nl, ln_nca: ave_ln_nl, nca_g_l: nca, NCAve: nca,
        eta1150, eta1100, ec1100, ec1200,
        wso3_3ts: w3ts, wso3_mt: w3ts - SO3_OFFSET,
        k1208: Math.exp(lnk), ln_k1208: lnk, ln_kneck: lnk,
        p_phos: npp,            // legacy alias p_phos = NP P
        np_p: npp,              // nepheline pseudo-ternary distance
        NNaLi: nNaLi(g), NALK: nAlk(g), NSiAl: nSiAl(g),
        ln_tclp_rB: lnTclpV, tclp_rB: Math.exp(lnTclpV),
        tclp_elements: tclpElements(g),
        tl_p: tlP, tl_zr: tlZr, c950: c950v,
        gF_br: gbr.F || 0, gSO3_br: gso3Br,
        confidence: CLc, upred,
      };
    }

    return {
      evaluate,
      etaAt, ecAt, lnNca, upredPct, lnKneck, lnTclp, nephP, wso3_3ts,
      upredVft, upredWso3, upredKneck, upredTclp, upredPqm,
      toBr, basisMole, basisMass, clFactor, sucniFactor, t_ppf, f_ppf,
      betai,
    };
  }

  return { create };
});
