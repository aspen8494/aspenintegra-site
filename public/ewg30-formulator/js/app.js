// EWG3.0 Formulator — Pyodide-hosted client-side runtime.
// Engine: byte-identical vendored copy of ewg30lite/ewg (repo EWG30_Lite, engine commit a4e8c71 — simplex re-base + retention basis fix).
// All assets vendored locally; same-origin fetches only, no third-party CDN.
const APP_VERSION = "1.1.0"; // batch sizing: kg outputs scale to the waste-mass input
const INDEX_URL = "pyodide/";
const ENGINE_PREFIX = "engine/ewg/";
const ENGINE_ROOT = "engine/"; // ewg30-fetch-fixed
const ENGINE_VER = "?v=4"; // cache-bust against host CGI mishandling during rollout
const ENGINE_FILES = ["__init__.py", "gfc.py", "optimize.py", "properties.py", "tensor_backend.py"];

const statusEl = id => document.getElementById(id);
const fmt = (v, d = 4) => Number(v).toFixed(d);

async function main() {
  const basis = statusEl('basis-line');
  try {
    const { loadPyodide } = window.pyodideModule;
    basis.textContent = "Booting Python (WASM ~35 MB, cached after first load)…";
    const py = await loadPyodide({ indexURL: INDEX_URL });
    basis.textContent = "Loading numpy + scipy…";
    await py.loadPackage(["numpy", "scipy"]);
    basis.textContent = "Fetching EWG3.0 engine…";

    py.runPython("import os\nos.makedirs('/engine/ewg/data/ewg30', exist_ok=True)");
    for (const f of ENGINE_FILES) {
      const txt = await (await fetch(ENGINE_PREFIX + f + ENGINE_VER)).text();
      py.FS.writeFile(`/engine/ewg/${f}`, txt);
    }
    const manifest = await (await fetch(ENGINE_PREFIX + "data_manifest.json")).json();
    for (const f of manifest) {
      const txt = await (await fetch(ENGINE_PREFIX.replace('engine/ewg/', 'engine/') + f)).text();
      py.FS.writeFile(`/engine/${f}`, txt);
    }

    basis.textContent = "Importing engine…";
    await py.runPythonAsync(`
import sys, json
sys.path.insert(0, '/engine')
sys.modules.pop('ewg', None)
import ewg.optimize as _opt
import ewg.gfc as _gfc
FORMULATE = _opt.formulate
FULL_OXIDES = list(_opt.FULL_OXIDES)
EXAMPLE_WASTES = _gfc.EXAMPLE_WASTES
`);

        window.PRESETS = JSON.parse(py.runPython("json.dumps(EXAMPLE_WASTES)"));
    window.FULL_OXIDES = JSON.parse(py.runPython("json.dumps(FULL_OXIDES)"));

    window.EWG_RUN = (waste, conf, mass) =>
      JSON.parse(py.runPython(buildRunner(JSON.stringify(waste), conf, mass)));

    basis.textContent =
      `Engine loaded — vendored byte-identical EWG3.0 stack · solves in your browser, data never leaves this page · v${APP_VERSION}`;
    statusEl('foot').textContent =
      `Engine: EWG30_Lite ewg30lite/ewg (byte-identical vendored copy, engine commit a4e8c71: simplex re-base + retention basis fix) · WASM runtime: Pyodide 0.27.3 · all computation client-side`;
    // populate the preset dropdown (was missing options → box looked empty)
    const sel = statusEl('preset');
    sel.innerHTML = Object.keys(window.PRESETS)
      .map(n => `<option value="${n}">${n}</option>`).join('');
    buildWasteTable('High Al2O3');
    statusEl('run').disabled = false;
  } catch (e) {
    console.error(e);
    basis.textContent = "Engine failed to load: " + (e.message || e);
  }
}

function buildRunner(wasteJson, conf, massKg) {
  return `
import json, numpy as np
_res = FORMULATE(json.loads('${wasteJson}'), confidence=${conf})
_ev = _res['evaluation']
_massJson = ${massJson}
def _t(o):
    if isinstance(o, np.ndarray): return o.tolist()
    try: return float(o)
    except Exception: return str(o)
_cons = {}
for k, row in _ev.constraints.items():
    d = row.__dict__ if hasattr(row, '__dict__') else row
    if hasattr(d, 'get'):
        _cons[k] = {'value': float(d['value']), 'ok': bool(d['pass'])}
    else:
        _cons[k] = {'value': float(row[0]), 'ok': bool(row[1])}
_out = {
  'success': bool(_res['success']), 'message': str(_res['message']),
  'waste_loading': float(_res['waste_loading']), 'wl_physical': float(_res['wl_physical']),
  'glass_input_total': float(_res['glass_input_total']),
  'x': {k: _t(v) for k, v in _res['x'].items()},
  'gfc_raw': ({k: float(v) for k, v in _res['gfc_raw_mass_fraction'].items()}
              if isinstance(_res['gfc_raw_mass_fraction'], dict) else {}),
  'glass': ({k: _t(v) for k, v in _ev.g.items()} if isinstance(_ev.g, dict)
            else {k: _t(v) for k, v in zip(FULL_OXIDES, _ev.g)}),
  'props': {'eta1150': _t(_ev.eta1150), 'eta1100': _t(_ev.eta1100), 'ec1100': _t(_ev.ec1100),
            'ec1200': _t(_ev.ec1200), 'nca_g_l': _t(_ev.nca_g_l), 'np_p': _t(_ev.np_p),
            'c950': _t(_ev.c950), 'NNaLi': _t(_ev.NNaLi), 'NALK': _t(_ev.NALK),
            'NSiAl': _t(_ev.NSiAl), 'NSiBi': _t(_ev.NSiBi)},
  'constraints': _cons, 'all_pass': bool(_ev.all_pass),
  'degenerate_basis': bool(_res.get('degenerate_basis', False)),
}
# ---- batch sizing: identical to EWG30_Lite io_excel.recipe_basis + batch_size ----
from ewg.gfc import GFCS as _GFCS, GFC_NAMES as _GFC_NAMES
_names = ['Waste'] + list(_GFC_NAMES)
_xn = {k: float(v) for k, v in _res.get('x', {}).items()}
_tot = sum(_xn.get(n, 0.0) for n in _names)
_batch = {'glass_kg': None, 'gfc_kg': None, 'feed_kg': None, 'wl_attr': None, 'pct': {}}
if _tot > 1e-9:
    _xn = {k: v / _tot for k, v in _xn.items()}
    _w = json.loads('${wasteJson}')
    try:
        from ewg.optimize import _rows as _rows_f
        _mass = np.asarray(_rows_f({k: float(v) for k, v in _w.items()}))
        _xv = np.asarray([_xn.get(n, 0.0) for n in _names])
        _gt = float((_xv @ _mass).sum())
        if _gt > 1e-12 and _gt == _gt:
            _wl = float(_xv[0] * _mass[0].sum() / _gt)
            _batch['wl_attr'] = _wl
            _batch['pct'] = {n: 100.0 * float(_xv[j2] * _mass[j2].sum()) / _gt for j2, n in enumerate(_names)}
            _mass_kg = ${massJson}
            if _mass_kg and 0.0 < _wl < 1.0:
                _glass_kg = _mass_kg / _wl
                _batch['glass_kg'] = _glass_kg
                _gfc_kg = {}
                for _nm in _GFC_NAMES:
                    _y = sum(_GFCS[_nm].values())
                    _xk = _xn.get(_nm, 0.0)
                    if _xk > 1e-12 and _y > 1e-12:
                        _gfc_kg[_nm] = (_xk / _y / _gt) * _glass_kg
                _batch['gfc_kg'] = _gfc_kg
                _batch['feed_kg'] = _mass_kg + sum(_gfc_kg.values())
    except Exception as _e:
        _batch['sizing_error'] = str(_e)[:120]
_out['batch'] = _batch
json.dumps(_out)
`;
}

function buildWasteTable(name) {
  const key = window.PRESETS[name] ? name : Object.keys(window.PRESETS)[0];
  const w = window.PRESETS[key];
  statusEl('preset').value = key;
  const rows = [];
  for (const [oxide, val] of Object.entries(w))
    rows.push(trOxide(oxide, val, true));
  for (const oxide of window.FULL_OXIDES)
    if (!(oxide in w))
      rows.push(trOxide(oxide, 0, false));
  statusEl('tbody-waste').innerHTML = rows.join('');
  statusEl('waste-sum').textContent = `Σ = ${fmt(Object.values(w).reduce((a, b) => a + b, 0), 6)}`;
}
function trOxide(oxide, val, fromPreset) {
  return `<tr><td>${oxide}</td>` +
    `<td class="num"><input data-oxide="${oxide}" type="number" step="0.0001" min="0" value="${val}"/></td></tr>`;
}

function readWaste() {
  const out = {};
  document.querySelectorAll('#waste input[data-oxide]').forEach(inp => {
    const v = parseFloat(inp.value);
    if (v > 0) out[inp.dataset.oxide] = v;
  });
  return out;
}

function renderResult(r, tSec) {
  statusEl('panel-out').hidden = false;
  statusEl('panel-busy').hidden = true;
  statusEl('meta').textContent = `solved in ${tSec.toFixed(2)} s` + (r.degenerate_basis ? ' · basis re-scaled (non-simplex solver point; glass unchanged)' : '');
  statusEl('verdict').className = r.all_pass ? 'pass' : 'fail';
  statusEl('verdict').textContent = r.all_pass ? 'ALL LIMITS PASS' : 'CONSTRAINT FAILURES';
  const kpiCard = (label, val, cls = '') =>
    `<div class="card"><div class="muted">${label}</div><div class="v ${cls}">${val}</div></div>`;
  const b = r.batch || {};
  statusEl('kpi').innerHTML =
    kpiCard('Waste loading', fmt((b.wl_attr != null ? b.wl_attr : r.waste_loading) * 100, 2) + ' %') +
    kpiCard('Glass from waste input', b.glass_kg != null ? fmt(b.glass_kg, 1) + ' kg' : '—') +
    kpiCard('GFC as-fired', b.gfc_kg ? fmt(Object.values(b.gfc_kg).reduce((a, c) => a + c, 0), 1) + ' kg' : '—') +
    kpiCard('Verifier', r.all_pass ? 'PASS' : 'FAIL', r.all_pass ? 'pass' : 'fail');
  if (b.glass_kg != null) {
    statusEl('wl').innerHTML =
      `Batch basis: <b>${fmt(statusEl('mass').value, 1)} kg` +
      ` of waste</b> → <b>${fmt(b.glass_kg, 1)} kg of glass</b> at ` +
      `${fmt((b.wl_attr != null ? b.wl_attr : r.waste_loading) * 100, 2)} % loading; ` +
      `${fmt((b.gfc_kg ? Object.values(b.gfc_kg).reduce((a, c) => a + c, 0) : 0), 1)} kg of glass-forming chemicals as-fired ` +
      `(${fmt(b.feed_kg, 1)} kg total melt feed). Glass composition and property tables below are per kg of glass — independent of batch size.`;
  } else {
    statusEl('wl').innerHTML = '';
  }

  statusEl('wl').innerHTML =
    `For this run: <b>${fmt(r.waste_loading * 100, 2)} %</b> of the glass (by waste-oxide mass) ` +
    `comes from the waste; on an as-fired-feed basis, waste oxides are ` +
    `<b>${fmt(r.wl_physical * 100, 2)} %</b> of everything entering the feed system, because the ` +
    `${fmt(r.glass_input_total, 2)} kg of raw input per kg of glass includes GFC raw masses that ` +
    `shed water and CO₂ during calcining (calcining + volatile fraction).`;

  const gfcEntries = Object.entries(r.gfc_raw).filter(([k, v]) => v > 1e-9)
    .map(([k, v]) => [k, v, b.gfc_kg ? (b.gfc_kg[k] || 0) : null]);
  fillTable('gfc', gfcEntries,
    ['Glass-forming chemical', 'As-fired fraction (per glass kg)', 'As-fired kg (batch)'],
    ([k, v, kgv]) => [k, fmt(v, 4), kgv != null ? fmt(kgv, 1) : '—']);
  fillTable('glass', Object.entries(r.glass).filter(([k, v]) => Number(v) > 1e-7),
    ['Oxide', 'Mass fraction'],
    ([k, v]) => [k, fmt(v, 6)]);
  fillTable('props', Object.entries(r.props), ['Property model output', 'Value'],
    ([k, v]) => [k, fmt(v, 4)]);
  fillTable('cons', Object.entries(r.constraints), ['Constraint', 'Value', 'Verdict'],
    ([k, c]) => {
      const cls = c.ok ? 'pass' : 'fail';
      return [k, fmt(c.value, 4), `<span class="${cls}">${c.ok ? 'PASS' : 'FAIL'}</span>`];
    });
}

function fillTable(id, entries, heads, mapper) {
  const tbl = statusEl(id);
  let thead = tbl.querySelector('thead');
  if (!thead) { thead = document.createElement('thead'); tbl.appendChild(thead); }
  let tbody = tbl.querySelector('tbody');
  if (!tbody) { tbody = document.createElement('tbody'); tbl.appendChild(tbody); }
  thead.innerHTML = '<tr>' + heads.map(h => `<th>${h}</th>`).join('') + '</tr>';
  tbody.innerHTML =
    entries.map(([k, v]) =>
      '<tr>' + mapper([k, v]).map((c, i) => `<td class="${i > 0 ? 'num' : ''}">${c}</td>`).join('') + '</tr>'
    ).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  main();
  statusEl('preset').addEventListener('change', e => {
    if (window.PRESETS) buildWasteTable(e.target.value);
  });
  statusEl('run').addEventListener('click', () => {
    const btn = statusEl('run');
    if (btn.disabled || !window.EWG_RUN) return;
    btn.disabled = true;
    statusEl('panel-out').hidden = true;
    statusEl('panel-busy').hidden = false;
    statusEl('busy-msg').textContent =
      'Solving… (a run in this browser typically takes 1–5 s; heel-heavy vectors longer)';
    setTimeout(() => {
      const t0 = performance.now();
      try {
        const r = window.EWG_RUN(readWaste(), parseFloat(statusEl('conf').value) || 0.90, Math.max(parseFloat(statusEl('mass').value) || 0, 0));
        btn.disabled = false;
        renderResult(r, (performance.now() - t0) / 1000);
      } catch (e) {
        console.error(e);
        btn.disabled = false;
        statusEl('busy-msg').textContent = 'Solver error: ' + String(e).slice(0, 300);
      }
    }, 30);
  });
});
