'use strict';
/* Editor: state, rendering, interaction, panels, files. Depends on shapes.js and templates.js globals. */

const bridge = window.api;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const svg = $('#canvas'), sceneEl = $('#scene'), overlayEl = $('#overlay'), viewportEl = $('#viewport');
const editor = $('#text-editor'), props = $('#props'), ctxMenu = $('#ctx');

const state = {
  doc: { nodes: [], edges: [] },
  sel: new Set(),
  view: { x: 60, y: 60, z: 1 },
  grid: true, snap: true, gridSize: 10, defaultRouting: 'orthogonal',
  filePath: null, dirty: false,
  hover: null, cursor: { x: 0, y: 0 }, drag: null, editing: null, spaceDown: false,
};
const hist = { stack: [], idx: -1 };
let geoms = new Map(), nodeMap = new Map(), edgeMap = new Map();
let clip = null, pasteN = 0, addN = 0;

const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clone = o => JSON.parse(JSON.stringify(o));
const snapV = v => state.snap ? Math.round(v / state.gridSize) * state.gridSize : v;
const r1 = v => Math.round(v * 10) / 10;
const rectOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
const ptIn = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const containsRect = (outer, b) => b.x >= outer.x && b.y >= outer.y && b.x + b.w <= outer.x + outer.w && b.y + b.h <= outer.y + outer.h;
const selNodes = () => state.doc.nodes.filter(n => state.sel.has(n.id));
const selEdges = () => state.doc.edges.filter(e => state.sel.has(e.id));
function singleSelectedNode() { if (state.sel.size !== 1) return null; return nodeMap.get([...state.sel][0]) || null; }
function isTyping(el) {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable) return true;
  return el.tagName === 'INPUT' && ['text', 'number', 'search'].includes(el.type);
}
const baseName = () => state.filePath ? state.filePath.split(/[\\/]/).pop().replace(/\.[^.]+$/, '') : 'diagram';

/* ---------- icons ---------- */
const ICONS = {
  new: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M12 18v-6 M9 15h6',
  open: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z M17 21v-8H7v8 M7 3v5h8',
  undo: 'M3 7v6h6 M21 17a9 9 0 0 0-15-6.7L3 13',
  redo: 'M21 7v6h-6 M3 17a9 9 0 0 1 15-6.7L21 13',
  duplicate: 'M9 9h11v11H9z M5 15H4V4h11v1',
  trash: 'M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6 M10 11v6 M14 11v6',
  front: 'M8 8h12v12H8z M4 16V4h12',
  back: 'M4 4h12v12H4z M20 8v12H8',
  alignLeft: 'M4 2v20 M8 6h12v4H8z M8 14h7v4H8z',
  alignCenter: 'M12 2v20 M5 6h14v4H5z M8 14h8v4H8z',
  alignRight: 'M20 2v20 M4 6h12v4H4z M9 14h7v4H9z',
  alignTop: 'M2 4h20 M6 8h4v12H6z M14 8h4v7h-4z',
  alignMiddle: 'M2 12h20 M6 5h4v14H6z M14 8h4v8h-4z',
  alignBottom: 'M2 20h20 M6 4h4v12H6z M14 9h4v7h-4z',
  distH: 'M4 2v20 M20 2v20 M10 7h4v10h-4z',
  distV: 'M2 4h20 M2 20h20 M7 10h10v4H7z',
  zoomIn: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14z M21 21l-5-5 M11 8v6 M8 11h6',
  zoomOut: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14z M21 21l-5-5 M8 11h6',
  fit: 'M3 8V3h5 M21 8V3h-5 M3 16v5h5 M21 16v5h-5',
  grid: 'M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18',
  magnet: 'M6 3v8a6 6 0 0 0 12 0V3 M6 7h4 M14 7h4',
  image: 'M3 3h18v18H3z M10 9a1.5 1.5 0 1 0-3 0a1.5 1.5 0 1 0 3 0z M21 15l-5-5L5 21',
  code: 'M16 18l6-6-6-6 M8 6l-6 6 6 6',
  chevron: 'M6 9l6 6 6-6',
};
const iconSVG = name => `<svg viewBox="0 0 24 24"><path d="${ICONS[name]}"/></svg>`;

/* ---------- history ---------- */
function snapshot() { return JSON.stringify(state.doc); }
function resetHistory() { hist.stack = [snapshot()]; hist.idx = 0; }
function commit() {
  const s = snapshot();
  if (hist.stack[hist.idx] === s) return;
  hist.stack = hist.stack.slice(0, hist.idx + 1);
  hist.stack.push(s);
  if (hist.stack.length > 200) hist.stack.shift();
  hist.idx = hist.stack.length - 1;
  setDirty(true);
}
function restore(i) {
  hist.idx = i;
  state.doc = JSON.parse(hist.stack[i]);
  const ids = new Set([...state.doc.nodes, ...state.doc.edges].map(o => o.id));
  state.sel = new Set([...state.sel].filter(id => ids.has(id)));
  setDirty(true); render(); updatePanel();
}
function undo() { if (hist.idx > 0) restore(hist.idx - 1); }
function redo() { if (hist.idx < hist.stack.length - 1) restore(hist.idx + 1); }

function setDirty(v) { state.dirty = v; updateTitle(); scheduleAutosave(); }
function updateTitle() {
  const name = state.filePath ? state.filePath.split(/[\\/]/).pop() : 'Untitled';
  document.title = `${name}${state.dirty ? ' •' : ''} — Nodewright`;
  $('#st-file').textContent = state.filePath || 'Untitled (not saved)';
  bridge.setDirty(state.dirty);
}
let autosaveTimer = null;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try { localStorage.setItem('tds-autosave', JSON.stringify({ doc: state.doc, filePath: state.filePath, dirty: state.dirty })); } catch { /* storage full */ }
  }, 400);
}
function savePrefs() {
  localStorage.setItem('tds-prefs', JSON.stringify({ grid: state.grid, snap: state.snap, gridSize: state.gridSize, defaultRouting: state.defaultRouting }));
  syncToolbar();
}
function loadPrefs() {
  try { Object.assign(state, JSON.parse(localStorage.getItem('tds-prefs') || '{}')); } catch { /* ignore */ }
}

/* ---------- rendering ---------- */
function render() {
  const r = renderScene(state.doc, { hideTextId: state.editing && state.editing.id });
  sceneEl.innerHTML = r.svg;
  geoms = r.geoms; nodeMap = r.nm;
  edgeMap = new Map(state.doc.edges.map(e => [e.id, e]));
  $('#empty-hint').hidden = state.doc.nodes.length > 0;
  applyView();
}

function applyView() {
  const v = state.view;
  viewportEl.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.z})`);
  updateGrid(); renderOverlay(); updateStatus();
}

function updateGrid() {
  const bg = $('#grid-bg');
  bg.style.display = state.grid ? '' : 'none';
  if (!state.grid) return;
  const v = state.view;
  let g = state.gridSize * v.z;
  while (g < 14) g *= 2;
  const pat = $('#grid-pattern');
  pat.setAttribute('width', g); pat.setAttribute('height', g);
  pat.setAttribute('x', v.x % g); pat.setAttribute('y', v.y % g);
}

function updateStatus() {
  const z = Math.round(state.view.z * 100) + '%';
  $('#st-zoom').textContent = z;
  $('#zoom-label').textContent = z;
  $('#st-pos').textContent = `x ${Math.round(state.cursor.x)}  y ${Math.round(state.cursor.y)}`;
  $('#st-sel').textContent = state.sel.size ? `${state.sel.size} selected` : '';
  $('#st-count').textContent = `${state.doc.nodes.length} shapes · ${state.doc.edges.length} connectors`;
}

const BLUE = '#2563eb';
const HANDLE_CURSORS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };

function handlesOf(n) {
  const { x, y, w, h } = n;
  return [
    { k: 'nw', x, y }, { k: 'n', x: x + w / 2, y }, { k: 'ne', x: x + w, y },
    { k: 'e', x: x + w, y: y + h / 2 }, { k: 'se', x: x + w, y: y + h },
    { k: 's', x: x + w / 2, y: y + h }, { k: 'sw', x, y: y + h }, { k: 'w', x, y: y + h / 2 },
  ];
}
function handleAt(n, p) {
  const u = 1 / state.view.z;
  const h = handlesOf(n).find(q => Math.abs(q.x - p.x) <= 6 * u && Math.abs(q.y - p.y) <= 6 * u);
  return h ? h.k : null;
}

function portsOf(n) {
  const off = 14 / state.view.z;
  return ['top', 'right', 'bottom', 'left'].map(side => {
    const a = sidePoint(n, side), d = DIRS[side];
    return { side, anchor: a, pos: { x: a.x + d.x * off, y: a.y + d.y * off } };
  });
}
function freePort(n, p) {
  const def = SHAPES[n.type], u = 1 / state.view.z;
  const cx = n.x + n.w / 2;
  if (Math.abs(p.x - cx) > 10 * u) return null;
  const y = snapV(p.y), top = def.headerH || 0;
  if (y < n.y + top + 5 || y > n.y + n.h - 5) return null;
  return { side: null, dy: y - n.y, anchor: { x: cx, y }, pos: { x: cx, y } };
}
function portAt(n, p) {
  if (!n) return null;
  const u = 1 / state.view.z;
  if (SHAPES[n.type].freeSource) return freePort(n, p);
  return portsOf(n).find(q => dist(q.pos, p) < 8 * u) || null;
}

function renderOverlay() {
  const z = state.view.z, u = 1 / z, d = state.drag;
  let o = '';
  for (const id of state.sel) {
    const n = nodeMap.get(id);
    if (n) {
      const b = nodeBounds(n);
      o += `<rect x="${b.x - 3 * u}" y="${b.y - 3 * u}" width="${b.w + 6 * u}" height="${b.h + 6 * u}" fill="none" stroke="${BLUE}" stroke-width="${u}" stroke-dasharray="${4 * u} ${3 * u}"/>`;
      continue;
    }
    const g = geoms.get(id), e = edgeMap.get(id);
    if (g && e) {
      o += `<path d="${g.d}" fill="none" stroke="${BLUE}" stroke-opacity="0.3" stroke-width="${e.style.strokeWidth + 6 * u}" stroke-linecap="round" stroke-linejoin="round"/>`;
      for (const q of [g.start, g.end]) o += `<circle cx="${q.x}" cy="${q.y}" r="${5 * u}" fill="#fff" stroke="${BLUE}" stroke-width="${1.5 * u}"/>`;
    }
  }
  const one = singleSelectedNode();
  if (one && !state.editing && (!d || d.mode === 'resize')) {
    for (const h of handlesOf(one)) o += `<rect x="${h.x - 4 * u}" y="${h.y - 4 * u}" width="${8 * u}" height="${8 * u}" rx="${1.5 * u}" fill="#fff" stroke="${BLUE}" stroke-width="${1.5 * u}"/>`;
  }
  if (!d && state.hover && !state.editing) {
    const n = nodeMap.get(state.hover);
    if (n) {
      if (SHAPES[n.type].freeSource) {
        const fp = freePort(n, state.cursor);
        if (fp) o += `<circle cx="${fp.pos.x}" cy="${fp.pos.y}" r="${5 * u}" fill="${BLUE}" stroke="#fff" stroke-width="${1.5 * u}"/>`;
      } else {
        for (const p of portsOf(n)) {
          const hot = dist(p.pos, state.cursor) < 8 * u;
          o += `<circle cx="${p.pos.x}" cy="${p.pos.y}" r="${(hot ? 6 : 4.5) * u}" fill="${BLUE}" fill-opacity="${hot ? 1 : 0.65}" stroke="#fff" stroke-width="${1.5 * u}"/>`;
        }
      }
    }
  }
  if (d && (d.mode === 'connect' || d.mode === 'reconnect')) {
    let from, to = d.p;
    if (d.mode === 'connect') from = d.start;
    else { const g = geoms.get(d.id); from = d.end === 'from' ? g.end : g.start; }
    if (d.target) {
      const tn = nodeMap.get(d.target.id), b = nodeBounds(tn);
      o += `<rect x="${b.x - 4 * u}" y="${b.y - 4 * u}" width="${b.w + 8 * u}" height="${b.h + 8 * u}" rx="${4 * u}" fill="#16a34a" fill-opacity="0.06" stroke="#16a34a" stroke-width="${2 * u}"/>`;
      if (d.target.dy != null) to = freePoint(tn, from.x >= tn.x + tn.w / 2 ? 'right' : 'left', d.target.dy);
      else {
        for (const side of ['top', 'right', 'bottom', 'left']) {
          const a = sidePoint(tn, side), hot = side === d.target.side;
          o += `<circle cx="${a.x}" cy="${a.y}" r="${(hot ? 6 : 4) * u}" fill="${hot ? '#16a34a' : '#fff'}" stroke="#16a34a" stroke-width="${1.5 * u}"/>`;
        }
        if (d.target.side) to = sidePoint(tn, d.target.side);
      }
    }
    o += `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${BLUE}" stroke-width="${1.5 * u}" stroke-dasharray="${5 * u} ${4 * u}"/>`;
    o += `<circle cx="${to.x}" cy="${to.y}" r="${3.5 * u}" fill="${BLUE}"/>`;
  }
  if (d && d.mode === 'marquee') {
    const r = rectOf(d.start, d.p);
    o += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${BLUE}" fill-opacity="0.07" stroke="${BLUE}" stroke-width="${u}"/>`;
  }
  overlayEl.innerHTML = o;
}

/* ---------- hit testing ---------- */
function hitNode(p, excludeId) {
  const u = 1 / state.view.z, ns = state.doc.nodes;
  for (let i = ns.length - 1; i >= 0; i--) {
    const n = ns[i];
    if (n.id !== excludeId && nodeHit(n, p, u)) return n;
  }
  return null;
}
function hitEdge(p) {
  const u = 1 / state.view.z, es = state.doc.edges;
  for (let i = es.length - 1; i >= 0; i--) {
    const e = es[i], g = geoms.get(e.id);
    if (!g) continue;
    if (g.labelBox && ptIn(g.labelBox, p)) return e;
    if (distToPolyline(p, g.pts) <= Math.max(6 * u, e.style.strokeWidth / 2 + 3 * u)) return e;
  }
  return null;
}
function connectTarget(p, excludeId) {
  const u = 1 / state.view.z;
  let n = hitNode(p, excludeId);
  if (!n) {
    const ns = state.doc.nodes;
    for (let i = ns.length - 1; i >= 0 && !n; i--) {
      const m = ns[i], b = nodeBounds(m), pad = 12 * u;
      if (m.id !== excludeId && ptIn({ x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }, p)) n = m;
    }
  }
  if (!n) return null;
  const def = SHAPES[n.type];
  if (def.freeAnchor) {
    const dy = clamp(snapV(p.y) - n.y, def.headerH ? def.headerH + 5 : 0, n.h);
    return { id: n.id, side: null, dy };
  }
  let side = null, best = 22 * u;
  for (const s of ['top', 'right', 'bottom', 'left']) {
    const dd = dist(sidePoint(n, s), p);
    if (dd < best) { best = dd; side = s; }
  }
  return { id: n.id, side, dy: undefined };
}

/* ---------- selection ---------- */
function setSelection(ids) { state.sel = new Set(ids); renderOverlay(); updatePanel(); updateStatus(); }
function toggleSel(id) {
  if (state.sel.has(id)) state.sel.delete(id); else state.sel.add(id);
  renderOverlay(); updatePanel(); updateStatus();
}

/* ---------- coordinates & view ---------- */
function screenToWorld(sx, sy) { const v = state.view; return { x: (sx - v.x) / v.z, y: (sy - v.y) / v.z }; }
function toWorld(e) { const r = svg.getBoundingClientRect(); return screenToWorld(e.clientX - r.left, e.clientY - r.top); }
function zoomAt(z, sx, sy) {
  z = clamp(z, 0.1, 4);
  const v = state.view, wx = (sx - v.x) / v.z, wy = (sy - v.y) / v.z;
  v.z = z; v.x = sx - wx * z; v.y = sy - wy * z;
  applyView();
}
function zoomCenter(f) { const r = svg.getBoundingClientRect(); zoomAt(state.view.z * f, r.width / 2, r.height / 2); }
function zoomReset() { const r = svg.getBoundingClientRect(); zoomAt(1, r.width / 2, r.height / 2); }

function docBounds() {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  const add = (x, y, w = 0, h = 0) => { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x + w); y2 = Math.max(y2, y + h); };
  for (const n of state.doc.nodes) {
    const b = nodeBounds(n);
    if (SHAPES[n.type].labelBelow && n.text) add(b.x - 40, b.y, b.w + 80, b.h); else add(b.x, b.y, b.w, b.h);
  }
  for (const g of geoms.values()) {
    for (const p of g.pts) add(p.x, p.y);
    if (g.labelBox) add(g.labelBox.x, g.labelBox.y, g.labelBox.w, g.labelBox.h);
  }
  return x1 === Infinity ? null : { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
function fit() {
  const b = docBounds(), r = svg.getBoundingClientRect();
  if (!b) { state.view = { x: 60, y: 60, z: 1 }; applyView(); return; }
  const pad = 60;
  const z = clamp(Math.min((r.width - pad * 2) / Math.max(b.w, 1), (r.height - pad * 2) / Math.max(b.h, 1)), 0.1, 1.5);
  state.view = { z, x: r.width / 2 - (b.x + b.w / 2) * z, y: r.height / 2 - (b.y + b.h / 2) * z };
  applyView();
}

/* ---------- creating ---------- */
function createNode(type, cx, cy) {
  const d = SHAPES[type];
  const n = {
    id: uid(), type, x: snapV(cx - d.w / 2), y: snapV(cy - d.h / 2), w: d.w, h: d.h,
    text: d.text, style: Object.assign({}, DEFAULT_STYLE, d.style),
  };
  if (d.autoHeight) n.h = Math.max(n.h, Math.ceil(compartHeight(n)));
  return n;
}
function addShape(type, cx, cy) {
  const n = createNode(type, cx, cy);
  if (SHAPES[type].container) state.doc.nodes.unshift(n); else state.doc.nodes.push(n);
  render(); setSelection([n.id]); commit();
}
function addAtCenter(type) {
  const r = svg.getBoundingClientRect();
  const c = screenToWorld(r.width / 2, r.height / 2), k = (addN++ % 6) * 20;
  addShape(type, c.x + k, c.y + k);
}

function addEdge(from, to, selectNodeId) {
  const free = from.dy != null || to.dy != null;
  const e = {
    id: uid(),
    from: { id: from.id, side: from.side || null, dy: from.dy },
    to: { id: to.id, side: to.side || null, dy: to.dy },
    text: '',
    style: Object.assign({}, EDGE_DEFAULT, { routing: free ? 'straight' : state.defaultRouting }),
  };
  state.doc.edges.push(e);
  render();
  setSelection([selectNodeId || e.id]);
  commit();
  if (selectNodeId) startEdit(selectNodeId);
}

function finishConnect(d) {
  const src = nodeMap.get(d.from.id);
  if (!src) return;
  if (d.target) { addEdge(d.from, d.target); return; }
  const u = 1 / state.view.z;
  if (d.from.dy != null || dist(d.start, d.p) < 30 * u || SHAPES[src.type].container) return;
  // Dropped on empty canvas: create a matching shape there and connect to it.
  const nn = { id: uid(), type: src.type, w: src.w, h: src.h, x: snapV(d.p.x - src.w / 2), y: snapV(d.p.y - src.h / 2), text: '', style: clone(src.style) };
  if (src.icon) nn.icon = src.icon;
  state.doc.nodes.push(nn);
  addEdge(d.from, { id: nn.id, side: null }, nn.id);
}

function finishReconnect(d) {
  const e = edgeMap.get(d.id);
  if (!e || !d.target) return;
  const other = d.end === 'from' ? e.to.id : e.from.id;
  if (d.target.id === other) return;
  e[d.end] = { id: d.target.id, side: d.target.side || null, dy: d.target.dy };
  commit();
}

function startMove(p, leadId) {
  const ids = new Set(selNodes().map(n => n.id));
  for (const n of selNodes()) {
    if (!SHAPES[n.type].container) continue;
    const b = nodeBounds(n);
    for (const m of state.doc.nodes) if (m !== n && containsRect(b, nodeBounds(m))) ids.add(m.id);
  }
  const orig = new Map([...ids].map(id => { const n = nodeMap.get(id); return [id, { x: n.x, y: n.y }]; }));
  state.drag = { mode: 'move', start: p, orig, lead: leadId, moved: false };
}

function resizeNode(d, p, ev) {
  const n = nodeMap.get(d.id), o = d.orig, k = d.handle, MIN = 16;
  if (!n) return;
  const sx = ev.altKey ? p.x : snapV(p.x), sy = ev.altKey ? p.y : snapV(p.y);
  let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
  if (k.includes('w')) x1 = Math.min(sx, x2 - MIN);
  if (k.includes('e')) x2 = Math.max(sx, x1 + MIN);
  if (k.includes('n')) y1 = Math.min(sy, y2 - MIN);
  if (k.includes('s')) y2 = Math.max(sy, y1 + MIN);
  if (ev.shiftKey && k.length === 2) {
    const ratio = o.w / o.h, w = x2 - x1, h = y2 - y1;
    if (w / h > ratio) { const nw = h * ratio; if (k.includes('w')) x1 = x2 - nw; else x2 = x1 + nw; }
    else { const nh = w / ratio; if (k.includes('n')) y1 = y2 - nh; else y2 = y1 + nh; }
  }
  n.x = x1; n.y = y1; n.w = x2 - x1; n.h = y2 - y1;
}

/* ---------- pointer interaction ---------- */
function updateHover(p) {
  let n = hitNode(p);
  const cur = state.hover && nodeMap.get(state.hover);
  if (cur && cur !== n && portAt(cur, p)) n = cur;
  if (!n) {
    // Ports sit just outside the shape: let the cursor find them when approaching from outside.
    const pad = 24 / state.view.z, ns = state.doc.nodes;
    for (let i = ns.length - 1; i >= 0 && !n; i--) {
      const b = nodeBounds(ns[i]);
      if (ptIn({ x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }, p) && portAt(ns[i], p)) n = ns[i];
    }
  }
  state.hover = n ? n.id : null;
  let c = '';
  if (state.spaceDown) c = 'grab';
  else {
    const one = singleSelectedNode(), h = one && handleAt(one, p);
    if (h) c = HANDLE_CURSORS[h];
    else if (n && portAt(n, p)) c = 'crosshair';
    else if (n) c = 'move';
    else if (hitEdge(p)) c = 'pointer';
  }
  svg.style.cursor = c;
  renderOverlay();
}

svg.addEventListener('pointerdown', e => {
  hideCtx();
  if (state.editing) commitEdit();
  const ae = document.activeElement;
  if (ae && ae !== document.body && ae.blur) ae.blur();
  const p = toWorld(e);
  state.cursor = p;
  if (e.button === 1 || (e.button === 0 && state.spaceDown)) {
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    state.drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: state.view.x, vy: state.view.y };
    svg.style.cursor = 'grabbing';
    return;
  }
  if (e.button !== 0) return;
  svg.setPointerCapture(e.pointerId);
  const u = 1 / state.view.z;

  const one = singleSelectedNode();
  if (one) {
    const h = handleAt(one, p);
    if (h) { state.drag = { mode: 'resize', id: one.id, handle: h, orig: { x: one.x, y: one.y, w: one.w, h: one.h } }; return; }
  }
  for (const id of state.sel) {
    const g = geoms.get(id);
    if (!g) continue;
    if (dist(g.start, p) < 7 * u) { state.drag = { mode: 'reconnect', id, end: 'from', p }; return; }
    if (dist(g.end, p) < 7 * u) { state.drag = { mode: 'reconnect', id, end: 'to', p }; return; }
  }
  const hn = state.hover && nodeMap.get(state.hover);
  const port = hn && portAt(hn, p);
  if (port) {
    state.drag = { mode: 'connect', from: { id: hn.id, side: port.side, dy: port.dy }, start: port.anchor, p, target: null };
    renderOverlay();
    return;
  }
  const n = hitNode(p), ed = hitEdge(p);
  const preferEdge = ed && n && (SHAPES[n.type].container || SHAPES[n.type].hit);
  if (n && !preferEdge) {
    if (e.shiftKey || e.ctrlKey) { toggleSel(n.id); if (!state.sel.has(n.id)) return; }
    else if (!state.sel.has(n.id)) setSelection([n.id]);
    startMove(p, n.id);
    return;
  }
  if (ed) { if (e.shiftKey || e.ctrlKey) toggleSel(ed.id); else setSelection([ed.id]); return; }
  if (!e.shiftKey && !e.ctrlKey) setSelection([]);
  state.drag = { mode: 'marquee', start: p, p, base: new Set(state.sel) };
});

svg.addEventListener('pointermove', e => {
  const p = toWorld(e);
  state.cursor = p;
  const d = state.drag;
  if (!d) { updateHover(p); updateStatus(); return; }
  switch (d.mode) {
    case 'pan':
      state.view.x = d.vx + e.clientX - d.sx;
      state.view.y = d.vy + e.clientY - d.sy;
      applyView();
      break;
    case 'move': {
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      if (!d.moved && Math.hypot(dx, dy) * state.view.z < 3) return;
      d.moved = true;
      const lead = d.orig.get(d.lead);
      if (state.snap && !e.altKey && lead) { dx = snapV(lead.x + dx) - lead.x; dy = snapV(lead.y + dy) - lead.y; }
      for (const [id, o] of d.orig) { const n = nodeMap.get(id); if (n) { n.x = o.x + dx; n.y = o.y + dy; } }
      render();
      break;
    }
    case 'resize': resizeNode(d, p, e); render(); break;
    case 'connect': d.p = p; d.target = connectTarget(p, d.from.id); renderOverlay(); break;
    case 'reconnect': {
      d.p = p;
      const ed = edgeMap.get(d.id);
      d.target = connectTarget(p, d.end === 'from' ? ed.to.id : ed.from.id);
      renderOverlay();
      break;
    }
    case 'marquee': {
      d.p = p;
      const r = rectOf(d.start, p), s = new Set(d.base);
      for (const n of state.doc.nodes) if (containsRect(r, nodeBounds(n))) s.add(n.id);
      for (const ed of state.doc.edges) { const g = geoms.get(ed.id); if (g && g.pts.every(q => ptIn(r, q))) s.add(ed.id); }
      state.sel = s;
      renderOverlay(); updateStatus();
      break;
    }
    default: break;
  }
});

function endDrag(e, cancelled) {
  const d = state.drag;
  state.drag = null;
  if (e && svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
  if (!d) return;
  if (!cancelled) {
    switch (d.mode) {
      case 'pan': svg.style.cursor = state.spaceDown ? 'grab' : ''; break;
      case 'move': if (d.moved) { commit(); updatePanel(); } break;
      case 'resize': commit(); updatePanel(); break;
      case 'connect': finishConnect(d); break;
      case 'reconnect': finishReconnect(d); break;
      case 'marquee': updatePanel(); break;
      default: break;
    }
  }
  render();
}
svg.addEventListener('pointerup', e => endDrag(e, false));
svg.addEventListener('pointercancel', e => endDrag(e, true));
svg.addEventListener('pointerleave', () => { if (!state.drag && state.hover) { state.hover = null; renderOverlay(); } });

svg.addEventListener('wheel', e => {
  e.preventDefault();
  if (state.editing) commitEdit();
  hideCtx();
  const r = svg.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey) zoomAt(state.view.z * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  else {
    state.view.x -= e.shiftKey ? e.deltaY : e.deltaX;
    state.view.y -= e.shiftKey ? 0 : e.deltaY;
    applyView();
  }
}, { passive: false });

svg.addEventListener('dblclick', e => {
  const p = toWorld(e);
  const n = hitNode(p), ed = hitEdge(p);
  if (ed && (!n || SHAPES[n.type].container || SHAPES[n.type].hit)) return startEdit(ed.id);
  if (n) return startEdit(n.id);
  const t = createNode('text', p.x, p.y);
  state.doc.nodes.push(t);
  render(); setSelection([t.id]); commit();
  startEdit(t.id);
});

/* ---------- text editing ---------- */
function editBox(n) {
  const d = SHAPES[n.type];
  if (d.labelBelow) return { x: n.x - 40, y: n.y + n.h + 2, w: n.w + 80, h: Math.max(labelH(n), 30) };
  if (d.customText) return { x: n.x, y: n.y, w: Math.max(n.w, 180), h: Math.max(n.h, 90) };
  const b = d.textBox ? d.textBox(n.w, n.h) : { x: 6, y: 4, w: n.w - 12, h: n.h - 8 };
  const w = Math.max(b.w, 80), h = Math.max(b.h, 28);
  return { x: n.x + b.x + (b.w - w) / 2, y: n.y + b.y + (b.h - h) / 2, w, h };
}

function startEdit(id) {
  const n = nodeMap.get(id), e = edgeMap.get(id);
  if (!n && !e) return;
  let box, st, text, bg = '#ffffff';
  if (n) {
    box = editBox(n); st = n.style; text = n.text;
    const d = SHAPES[n.type];
    if (st.fill !== 'none' && !d.labelBelow && !d.customText) bg = st.fill;
    if (d.customText) st = Object.assign({}, st, { textAlign: 'left' });
  } else {
    const g = geoms.get(id);
    if (!g) return;
    box = { x: g.mid.x - 90, y: g.mid.y - 16, w: 180, h: 32 };
    st = Object.assign({}, e.style, { textAlign: 'center', bold: false, italic: false });
    text = e.text;
  }
  state.sel = new Set([id]);
  state.editing = { id };
  render(); updatePanel();
  const v = state.view, z = v.z;
  Object.assign(editor.style, {
    left: `${v.x + box.x * z}px`, top: `${v.y + box.y * z}px`,
    width: `${Math.max(60, box.w * z)}px`, height: `${Math.max(28, box.h * z)}px`,
    fontSize: `${st.fontSize * z}px`, color: st.fontColor, background: bg,
    textAlign: st.textAlign || 'center', fontWeight: st.bold ? 'bold' : 'normal', fontStyle: st.italic ? 'italic' : 'normal',
  });
  editor.value = text || '';
  editor.hidden = false;
  editor.focus();
  editor.select();
}

function commitEdit() {
  const ed = state.editing;
  if (!ed) return;
  state.editing = null;
  const val = editor.value;
  editor.hidden = true;
  const n = nodeMap.get(ed.id), e = edgeMap.get(ed.id);
  if (n) {
    n.text = val;
    if (SHAPES[n.type].autoHeight) n.h = Math.max(n.h, Math.ceil(compartHeight(n)));
    if (n.type === 'text' && !val.trim()) {
      state.doc.nodes = state.doc.nodes.filter(m => m !== n);
      state.doc.edges = state.doc.edges.filter(x => x.from.id !== n.id && x.to.id !== n.id);
      state.sel.delete(n.id);
    }
  } else if (e) e.text = val;
  render(); commit(); updatePanel();
}

editor.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); commitEdit(); }
});
editor.addEventListener('blur', () => commitEdit());

/* ---------- edit operations ---------- */
function deleteSel() {
  const ids = state.sel;
  if (!ids.size) return;
  state.doc.nodes = state.doc.nodes.filter(n => !ids.has(n.id));
  const alive = new Set(state.doc.nodes.map(n => n.id));
  state.doc.edges = state.doc.edges.filter(e => !ids.has(e.id) && alive.has(e.from.id) && alive.has(e.to.id));
  state.sel = new Set();
  render(); commit(); updatePanel();
}

function collectSel() {
  const ns = selNodes(), ids = new Set(ns.map(n => n.id));
  const es = state.doc.edges.filter(e => ids.has(e.from.id) && ids.has(e.to.id));
  return { nodes: clone(ns), edges: clone(es) };
}
function copySel() { const c = collectSel(); if (!c.nodes.length) return; clip = c; pasteN = 0; }
function insertClones(data, off) {
  const map = new Map();
  const nodes = data.nodes.map(n => { const c = clone(n); c.id = uid(); map.set(n.id, c.id); c.x += off; c.y += off; return c; });
  const edges = data.edges.map(e => { const c = clone(e); c.id = uid(); c.from.id = map.get(e.from.id); c.to.id = map.get(e.to.id); return c; });
  state.doc.nodes.push(...nodes);
  state.doc.edges.push(...edges);
  render();
  setSelection([...nodes.map(n => n.id), ...edges.map(e => e.id)]);
  commit();
}
function paste() { if (!clip) return; pasteN++; insertClones(clip, 20 * pasteN); }
function duplicate() { const c = collectSel(); if (c.nodes.length) insertClones(c, 20); }

function reorder(front) {
  if (!state.sel.size) return;
  const part = arr => {
    const a = arr.filter(o => state.sel.has(o.id)), b = arr.filter(o => !state.sel.has(o.id));
    return front ? [...b, ...a] : [...a, ...b];
  };
  state.doc.nodes = part(state.doc.nodes);
  state.doc.edges = part(state.doc.edges);
  render(); commit();
}

function align(mode) {
  const ns = selNodes();
  if (ns.length < 2) { toast('Select two or more shapes to align'); return; }
  const minX = Math.min(...ns.map(n => n.x)), maxX = Math.max(...ns.map(n => n.x + n.w));
  const minY = Math.min(...ns.map(n => n.y)), maxY = Math.max(...ns.map(n => n.y + n.h));
  for (const n of ns) {
    if (mode === 'left') n.x = minX;
    else if (mode === 'center') n.x = (minX + maxX) / 2 - n.w / 2;
    else if (mode === 'right') n.x = maxX - n.w;
    else if (mode === 'top') n.y = minY;
    else if (mode === 'middle') n.y = (minY + maxY) / 2 - n.h / 2;
    else if (mode === 'bottom') n.y = maxY - n.h;
  }
  render(); commit(); updatePanel();
}

function distribute(axis) {
  const ns = selNodes();
  if (ns.length < 3) { toast('Select three or more shapes to distribute'); return; }
  const size = axis === 'x' ? 'w' : 'h';
  ns.sort((a, b) => a[axis] - b[axis]);
  const first = ns[0], last = ns[ns.length - 1];
  const span = last[axis] + last[size] - first[axis];
  const total = ns.reduce((s, n) => s + n[size], 0);
  const gap = (span - total) / (ns.length - 1);
  let pos = first[axis];
  for (const n of ns) { n[axis] = pos; pos += n[size] + gap; }
  render(); commit(); updatePanel();
}

function reverseEdges() {
  const es = selEdges();
  if (!es.length) return;
  for (const e of es) [e.from, e.to] = [e.to, e.from];
  render(); commit();
}

function nudge(dx, dy) {
  const ns = selNodes();
  if (!ns.length) return;
  for (const n of ns) { n.x += dx; n.y += dy; }
  render(); commit(); updatePanel();
}

/* ---------- files ---------- */
// Bundled icon path, or an embedded image (never a remote URL).
const validIcon = v => typeof v === 'string' &&
  (/^icons\/[a-z0-9\-/]+\.svg$/.test(v) || /^data:image\/(svg\+xml|png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(v));

function normalizeDoc(d) {
  const nodes = (Array.isArray(d && d.nodes) ? d.nodes : []).filter(n => n && typeof n === 'object').map(n => {
    const type = SHAPES[n.type] ? n.type : 'rect';
    const def = SHAPES[type];
    return {
      id: String(n.id || uid()), type,
      x: +n.x || 0, y: +n.y || 0, w: +n.w || def.w, h: +n.h || def.h,
      text: n.text == null ? '' : String(n.text),
      style: Object.assign({}, DEFAULT_STYLE, def.style, n.style || {}),
      ...(validIcon(n.icon) ? { icon: n.icon } : {}),
    };
  });
  const ids = new Set(nodes.map(n => n.id));
  const edges = (Array.isArray(d && d.edges) ? d.edges : [])
    .filter(e => e && e.from && e.to && ids.has(e.from.id) && ids.has(e.to.id))
    .map(e => ({
      id: String(e.id || uid()),
      from: { id: e.from.id, side: e.from.side || null, dy: e.from.dy },
      to: { id: e.to.id, side: e.to.side || null, dy: e.to.dy },
      text: e.text == null ? '' : String(e.text),
      style: Object.assign({}, EDGE_DEFAULT, e.style || {}),
    }));
  return { nodes, edges };
}

function confirmDiscard() { return !state.dirty || window.confirm('You have unsaved changes. Discard them?'); }

function loadDoc(doc, filePath, dirty) {
  if (state.editing) { state.editing = null; editor.hidden = true; }
  state.doc = doc;
  state.filePath = filePath;
  state.sel = new Set();
  resetHistory();
  render();
  if (doc.nodes.length) fit(); else { state.view = { x: 60, y: 60, z: 1 }; applyView(); }
  setDirty(dirty);
  updatePanel();
}

function loadContent(text, filePath) {
  let data;
  try { data = JSON.parse(text); } catch { window.alert('This file is not a valid diagram (invalid JSON).'); return false; }
  if (!data || !Array.isArray(data.nodes)) { window.alert('This file does not contain a diagram.'); return false; }
  loadDoc(normalizeDoc(data), filePath, false);
  return true;
}

function newDoc(template) {
  if (!confirmDiscard()) return;
  loadDoc(template ? buildTemplate(template) : { nodes: [], edges: [] }, null, !!template);
}

async function openDoc() {
  if (!confirmDiscard()) return;
  const r = await bridge.openDialog();
  if (r && loadContent(r.content, r.filePath)) toast('Opened ' + r.filePath.split(/[\\/]/).pop());
}

async function save(as) {
  const content = JSON.stringify({ format: 'nodewright', version: 1, nodes: state.doc.nodes, edges: state.doc.edges }, null, 2);
  try {
    const fp = await bridge.save({ filePath: as ? null : state.filePath, content, defaultName: baseName() + '.tdiag' });
    if (!fp) return false;
    state.filePath = fp;
    setDirty(false);
    toast('Saved');
    return true;
  } catch (err) {
    window.alert('Could not save the file:\n' + err.message);
    return false;
  }
}

function buildExportSvg() {
  const b = docBounds();
  if (!b) { toast('Nothing to export yet'); return null; }
  const pad = 24;
  const x = Math.floor(b.x - pad), y = Math.floor(b.y - pad), w = Math.ceil(b.w + pad * 2), h = Math.ceil(b.h + pad * 2);
  const r = renderScene(state.doc);
  return {
    w, h,
    svg: `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">` +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>${r.svg}</svg>`,
  };
}

async function exportSvg() {
  await cacheIcons();
  const ex = buildExportSvg();
  if (!ex) return;
  const fp = await bridge.exportFile({ defaultName: baseName() + '.svg', filters: [{ name: 'SVG Image', extensions: ['svg'] }], data: ex.svg });
  if (fp) toast('Exported SVG');
}

async function exportPng() {
  await cacheIcons();
  const ex = buildExportSvg();
  if (!ex) return;
  const scale = Math.min(2, 16000 / Math.max(ex.w, ex.h));
  const url = URL.createObjectURL(new Blob([ex.svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const c = document.createElement('canvas');
    c.width = Math.round(ex.w * scale); c.height = Math.round(ex.h * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, ex.w, ex.h);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const data = new Uint8Array(await blob.arrayBuffer());
    const fp = await bridge.exportFile({ defaultName: baseName() + '.png', filters: [{ name: 'PNG Image', extensions: ['png'] }], data });
    if (fp) toast('Exported PNG');
  } catch (err) {
    window.alert('PNG export failed: ' + (err && err.message ? err.message : err));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------- properties panel ---------- */
const toHex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff');
const inColor = (t, k, v) => `<input type="color" data-t="${t}" data-k="${k}" value="${toHex(v)}">`;
const inNum = (t, k, v, min = 0, max = 9999, step = 1) => `<input type="number" data-t="${t}" data-k="${k}" value="${r1(v)}" min="${min}" max="${max}" step="${step}">`;
const inSel = (t, k, v, opts) => `<select data-t="${t}" data-k="${k}">${opts.map(([val, lab]) => `<option value="${val}"${val === v ? ' selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
const inChk = (t, k, v, label) => `<label class="chk"><input type="checkbox" data-t="${t}" data-k="${k}"${v ? ' checked' : ''}>${label}</label>`;
const inTog = (t, k, v, label, title) => `<label class="tog${v ? ' on' : ''}" title="${title}"><input type="checkbox" data-t="${t}" data-k="${k}"${v ? ' checked' : ''}>${label}</label>`;
const field = (label, inner) => `<div class="field"><span>${label}</span><div class="ctl">${inner}</div></div>`;
const ROUTINGS = [['orthogonal', 'Orthogonal'], ['straight', 'Straight'], ['curved', 'Curved']];

function nodePanel(ns) {
  const n = ns[0], s = n.style, one = ns.length === 1, def = SHAPES[n.type];
  let h = `<div class="section"><h3>${one ? esc(def.label) : ns.length + ' shapes'}</h3>`;
  if (one) {
    h += `<textarea data-t="node" data-k="text" rows="${def.customText ? 6 : 3}" placeholder="Label…" spellcheck="false">${esc(n.text)}</textarea>`;
    if (def.autoHeight) h += '<p class="hint">First block is the title. Put <b>--</b> on its own line to start a new compartment.</p>';
    else if (n.type === 'uml-frame') h += '<p class="hint">First line is the operator (loop, alt, opt…); next lines are the guard.</p>';
  }
  h += `<div class="swatches">${PRESETS.map((p, i) => `<button class="swatch" data-preset="${i}" title="Apply colour style" style="background:${p.fill};border-color:${p.stroke}"></button>`).join('')}</div>`;
  h += field('Fill', inColor('node', 'fill', s.fill) + inChk('node', 'fillNone', s.fill === 'none', 'None'));
  h += field('Line', inColor('node', 'stroke', s.stroke) + inNum('node', 'strokeWidth', s.strokeWidth, 0, 20, 0.5) + inChk('node', 'strokeNone', s.stroke === 'none', 'None'));
  h += field('Line style', inSel('node', 'dash', s.dash, DASHES));
  h += field('Shadow', inChk('node', 'shadow', s.shadow, 'Drop shadow'));
  h += '</div><div class="section"><h3>Text</h3>';
  h += field('Font', inNum('node', 'fontSize', s.fontSize, 6, 96) + inColor('node', 'fontColor', s.fontColor));
  h += field('Style', inTog('node', 'bold', s.bold, '<b>B</b>', 'Bold') + inTog('node', 'italic', s.italic, '<i>I</i>', 'Italic') + inTog('node', 'underline', s.underline, '<u>U</u>', 'Underline'));
  h += field('Align', inSel('node', 'textAlign', s.textAlign, [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]));
  h += '</div>';
  if (one) {
    h += `<div class="section"><h3>Position &amp; size</h3><div class="grid2">${['x', 'y', 'w', 'h'].map(k => `<label>${k.toUpperCase()} ${inNum('node', k, n[k], -99999, 99999)}</label>`).join('')}</div></div>`;
  }
  h += `<div class="section"><div class="actions">
    ${one ? '<button class="btn" data-action="editText">Edit text</button>' : ''}
    <button class="btn" data-action="duplicate">Duplicate</button>
    <button class="btn" data-action="front">To front</button>
    <button class="btn" data-action="back">To back</button>
    <button class="btn danger" data-action="delete">Delete</button></div></div>`;
  return h;
}

function edgePanel(es) {
  const e = es[0], s = e.style, one = es.length === 1;
  let h = `<div class="section"><h3>${one ? 'Connector' : es.length + ' connectors'}</h3>`;
  if (one) h += `<textarea data-t="edge" data-k="text" rows="2" placeholder="Label…" spellcheck="false">${esc(e.text)}</textarea>`;
  h += field('Line', inColor('edge', 'stroke', s.stroke) + inNum('edge', 'strokeWidth', s.strokeWidth, 0.5, 20, 0.5));
  h += field('Line style', inSel('edge', 'dash', s.dash, DASHES));
  h += field('Routing', inSel('edge', 'routing', s.routing, ROUTINGS));
  h += field('Start', inSel('edge', 'startArrow', s.startArrow, ARROWS));
  h += field('End', inSel('edge', 'endArrow', s.endArrow, ARROWS));
  h += field('Label', inNum('edge', 'fontSize', s.fontSize, 6, 72) + inColor('edge', 'fontColor', s.fontColor));
  h += `</div><div class="section"><div class="actions">
    <button class="btn" data-action="reverse">Reverse direction</button>
    <button class="btn danger" data-action="delete">Delete</button></div></div>`;
  return h;
}

function canvasPanel() {
  return `<div class="section"><h3>Diagram</h3>
    ${field('Grid', inChk('canvas', 'grid', state.grid, 'Show grid'))}
    ${field('Snap', inChk('canvas', 'snap', state.snap, 'Snap to grid'))}
    ${field('Grid size', inNum('canvas', 'gridSize', state.gridSize, 2, 200))}
    ${field('Connectors', inSel('canvas', 'defaultRouting', state.defaultRouting, ROUTINGS))}
    <div class="stats">${state.doc.nodes.length} shapes · ${state.doc.edges.length} connectors</div></div>
    <div class="section"><h3>Templates</h3><div class="actions">
    ${TEMPLATES.map(([k, l]) => `<button class="btn" data-action="template:${k}">${l}</button>`).join('')}</div></div>
    <div class="section"><h3>How to</h3><ul class="tips">
      <li>Drag shapes from the left panel or click one to add it.</li>
      <li>Hover a shape and drag one of its <b style="color:${BLUE}">blue dots</b> to connect it. Drop on empty space to create a new connected shape.</li>
      <li>On sequence lifelines, drag from the dashed line to send a message.</li>
      <li>Double-click to edit text; double-click empty canvas to add text.</li>
      <li><kbd>Space</kbd>+drag or middle mouse to pan, <kbd>Ctrl</kbd>+wheel to zoom.</li>
      <li>Hold <kbd>Alt</kbd> while dragging to ignore the grid, <kbd>Shift</kbd> while resizing to keep proportions.</li>
    </ul><div class="actions" style="margin-top:8px"><button class="btn" data-action="shortcuts">All keyboard shortcuts</button></div></div>`;
}

function updatePanel() {
  const ns = selNodes(), es = selEdges();
  let h = '';
  if (ns.length) h += nodePanel(ns);
  if (es.length) h += edgePanel(es);
  if (!ns.length && !es.length) h = canvasPanel();
  props.innerHTML = h;
}

function applyProp(el, final) {
  const t = el.dataset.t, k = el.dataset.k;
  let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? parseFloat(el.value) : el.value;
  if (el.type === 'number' && !Number.isFinite(v)) return;
  const tog = el.closest('.tog');
  if (tog) tog.classList.toggle('on', el.checked);
  if (t === 'canvas') {
    if (k === 'gridSize') v = clamp(v, 2, 200);
    state[k] = v;
    savePrefs(); render();
    return;
  }
  if (t === 'node') {
    for (const n of selNodes()) {
      if (k === 'text') n.text = v;
      else if (k === 'x' || k === 'y') n[k] = v;
      else if (k === 'w' || k === 'h') n[k] = Math.max(8, v);
      else if (k === 'fillNone') n.style.fill = v ? 'none' : props.querySelector('[data-t="node"][data-k="fill"]').value;
      else if (k === 'strokeNone') n.style.stroke = v ? 'none' : props.querySelector('[data-t="node"][data-k="stroke"]').value;
      else n.style[k] = v;
    }
    if (k === 'fill' || k === 'stroke') {
      const box = props.querySelector(`[data-t="node"][data-k="${k}None"]`);
      if (box) box.checked = false;
    }
  }
  if (t === 'edge') for (const e of selEdges()) { if (k === 'text') e.text = v; else e.style[k] = v; }
  render();
  if (final) commit();
}

props.addEventListener('input', e => { if (e.target.dataset.k) applyProp(e.target, false); });
props.addEventListener('change', e => { if (e.target.dataset.k) applyProp(e.target, true); });
props.addEventListener('click', e => {
  const b = e.target.closest('[data-preset]');
  if (!b) return;
  for (const n of selNodes()) Object.assign(n.style, PRESETS[+b.dataset.preset]);
  render(); commit(); updatePanel();
});

/* ---------- context menu, modal, toast ---------- */
function showCtx(x, y, items) {
  ctxMenu.innerHTML = items.map(it => it === '-' ? '<div class="sep"></div>'
    : `<button data-action="${it[0]}"><span>${it[1]}</span><span>${it[2] || ''}</span></button>`).join('');
  ctxMenu.hidden = false;
  const r = ctxMenu.getBoundingClientRect();
  ctxMenu.style.left = Math.min(x, window.innerWidth - r.width - 4) + 'px';
  ctxMenu.style.top = Math.min(y, window.innerHeight - r.height - 4) + 'px';
}
function hideCtx() { ctxMenu.hidden = true; }

svg.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (state.editing) commitEdit();
  const p = toWorld(e);
  const n = hitNode(p), ed = hitEdge(p);
  const target = (ed && (!n || SHAPES[n.type].container || SHAPES[n.type].hit)) ? ed : n;
  if (target && !state.sel.has(target.id)) setSelection([target.id]);
  if (target) {
    const items = [['editText', 'Edit text', 'F2'], '-'];
    if (selNodes().length) items.push(['cut', 'Cut', 'Ctrl+X'], ['copy', 'Copy', 'Ctrl+C'], ['duplicate', 'Duplicate', 'Ctrl+D'], '-', ['front', 'Bring to front', 'Ctrl+]'], ['back', 'Send to back', 'Ctrl+['], '-');
    if (selEdges().length) items.push(['reverse', 'Reverse direction'], '-');
    items.push(['delete', 'Delete', 'Del']);
    showCtx(e.clientX, e.clientY, items);
  } else {
    showCtx(e.clientX, e.clientY, [['paste', 'Paste', 'Ctrl+V'], ['selectAll', 'Select all', 'Ctrl+A'], '-', ['fit', 'Fit to window', 'Shift+1'], ['zoomReset', 'Actual size', 'Ctrl+0']]);
  }
});

function showShortcuts() {
  const rows = [
    ['New / Open / Save', 'Ctrl+N / Ctrl+O / Ctrl+S'], ['Save as', 'Ctrl+Shift+S'], ['Export PNG / SVG', 'Ctrl+E / Ctrl+Shift+E'],
    ['Undo / Redo', 'Ctrl+Z / Ctrl+Y'], ['Cut / Copy / Paste', 'Ctrl+X / Ctrl+C / Ctrl+V'], ['Duplicate', 'Ctrl+D'],
    ['Delete', 'Del / Backspace'], ['Select all', 'Ctrl+A'], ['Edit text', 'F2 / Enter / double-click'],
    ['Finish editing text', 'Esc / Ctrl+Enter / click outside'], ['Move selection', 'Arrow keys (Shift = ×5)'],
    ['Bring to front / Send to back', 'Ctrl+] / Ctrl+['], ['Zoom in / out / 100%', 'Ctrl+= / Ctrl+- / Ctrl+0'],
    ['Fit to window', 'Shift+1'], ['Pan', 'Space+drag / middle mouse / wheel'], ['Zoom at cursor', 'Ctrl+wheel'],
    ['Add to selection', 'Shift+click / drag a box'], ['Ignore grid while dragging', 'Alt'], ['Keep proportions while resizing', 'Shift'],
  ];
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card"><h2>Keyboard shortcuts</h2><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b.split(' / ').map(k => `<kbd>${esc(k)}</kbd>`).join(' / ')}</td></tr>`).join('')}</table>
    <div class="actions"><button class="btn primary" data-close>Close</button></div></div>`;
  m.hidden = false;
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) $('#modal').hidden = true; });

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1600);
}

/* ---------- actions ---------- */
const TEXT_ACTIONS = { undo: 'undo', redo: 'redo', cut: 'cut', copy: 'copy', paste: 'paste', selectAll: 'selectAll', delete: 'delete' };

async function act(a) {
  hideCtx();
  if (a.startsWith('template:')) return newDoc(a.slice(9));
  if (TEXT_ACTIONS[a] && isTyping(document.activeElement)) { document.execCommand(TEXT_ACTIONS[a]); return; }
  if (state.editing && a !== 'save-and-close') commitEdit();
  switch (a) {
    case 'new': return newDoc(null);
    case 'open': return openDoc();
    case 'save': return save(false);
    case 'saveAs': return save(true);
    case 'save-and-close': if (state.editing) commitEdit(); if (await save(false)) bridge.closeApp(); return;
    case 'exportPng': return exportPng();
    case 'exportSvg': return exportSvg();
    case 'undo': return undo();
    case 'redo': return redo();
    case 'cut': copySel(); return deleteSel();
    case 'copy': copySel(); return toast(clip ? 'Copied' : 'Nothing to copy');
    case 'paste': return paste();
    case 'duplicate': return duplicate();
    case 'delete': return deleteSel();
    case 'selectAll': return setSelection([...state.doc.nodes.map(n => n.id), ...state.doc.edges.map(e => e.id)]);
    case 'editText': if (state.sel.size === 1) startEdit([...state.sel][0]); return;
    case 'front': return reorder(true);
    case 'back': return reorder(false);
    case 'alignLeft': return align('left');
    case 'alignCenter': return align('center');
    case 'alignRight': return align('right');
    case 'alignTop': return align('top');
    case 'alignMiddle': return align('middle');
    case 'alignBottom': return align('bottom');
    case 'distH': return distribute('x');
    case 'distV': return distribute('y');
    case 'reverse': return reverseEdges();
    case 'zoomIn': return zoomCenter(1.2);
    case 'zoomOut': return zoomCenter(1 / 1.2);
    case 'zoomReset': return zoomReset();
    case 'fit': return fit();
    case 'toggleGrid': state.grid = !state.grid; savePrefs(); render(); return updatePanel();
    case 'toggleSnap': state.snap = !state.snap; savePrefs(); toast(state.snap ? 'Snap to grid on' : 'Snap to grid off'); return updatePanel();
    case 'shortcuts': return showShortcuts();
    case 'importIcon': return importIcons();
    default: return undefined;
  }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  if (b.tagName === 'BUTTON') b.blur();
  act(b.dataset.action);
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#ctx')) hideCtx(); });

window.addEventListener('keydown', e => {
  if (!$('#modal').hidden) { if (e.key === 'Escape') $('#modal').hidden = true; return; }
  if (isTyping(e.target)) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (e.code === 'Space') {
    if (!state.spaceDown) { state.spaceDown = true; svg.style.cursor = 'grab'; }
    e.preventDefault();
    return;
  }
  const step = state.snap ? state.gridSize : 1, big = e.shiftKey ? 5 : 1;
  if (ctrl && k === 'z' && !e.shiftKey) act('undo');
  else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) act('redo');
  else if (ctrl && k === 'x') act('cut');
  else if (ctrl && k === 'c') act('copy');
  else if (ctrl && k === 'v') act('paste');
  else if (ctrl && k === 'd') act('duplicate');
  else if (ctrl && k === 'a') act('selectAll');
  else if (ctrl && (k === '=' || k === '+')) act('zoomIn');
  else if (ctrl && k === '-') act('zoomOut');
  else if (ctrl && k === '0') act('zoomReset');
  else if (ctrl && k === ']') act('front');
  else if (ctrl && k === '[') act('back');
  else if (ctrl) return;
  else if (k === 'delete' || k === 'backspace') act('delete');
  else if (k === 'f2' || k === 'enter') act('editText');
  else if (k === 'escape') { hideCtx(); setSelection([]); }
  else if (e.shiftKey && e.code === 'Digit1') act('fit');
  else if (k === 'arrowleft') nudge(-step * big, 0);
  else if (k === 'arrowright') nudge(step * big, 0);
  else if (k === 'arrowup') nudge(0, -step * big);
  else if (k === 'arrowdown') nudge(0, step * big);
  else return;
  e.preventDefault();
});
window.addEventListener('keyup', e => {
  if (e.code === 'Space') { state.spaceDown = false; if (!state.drag) svg.style.cursor = ''; }
});
window.addEventListener('blur', () => { state.spaceDown = false; });

/* ---------- palette & drag-drop ---------- */
function catHTML(name, tiles, collapsed) {
  return `<div class="cat${collapsed ? ' collapsed' : ''}" data-cat="${esc(name)}">
    <div class="cat-h"><span>${esc(name)}</span>${iconSVG('chevron')}</div>
    <div class="cat-grid">${tiles.join('')}</div></div>`;
}
const searchKey = (...parts) => esc(parts.join(' ').toLowerCase());

function buildPalette() {
  const list = $('#palette-list');
  let html = CATEGORIES.map(c => catHTML(c.name, c.items.map(t => {
    const label = SHAPES[t].label;
    return `<div class="tile" draggable="true" data-type="${t}" data-s="${searchKey(label, c.name)}" title="${esc(label)}">${previewSVG(t)}</div>`;
  }), false)).join('');
  for (const p of ICON_LIBRARY) {
    const count = p.categories.reduce((s, c) => s + c.icons.length, 0);
    const single = p.categories.length === 1;
    const cats = p.categories.map(c => catHTML(c.name, c.icons.map(([file, label]) =>
      `<div class="tile icon-tile" draggable="true" data-ic="icons/${esc(file)}" data-label="${esc(label)}" data-s="${searchKey(label, c.name, p.pack)}" title="${esc(label)}">` +
      `<img src="icons/${esc(file)}" alt="" draggable="false"></div>`), !single)).join('');
    html += `<div class="pack${single ? '' : ' collapsed'}" data-pack="${esc(p.pack)}">
      <div class="pack-h"><span>${esc(p.pack)}</span><span class="pack-n">${count}</span>${iconSVG('chevron')}</div>
      <div class="pack-body">${cats}</div></div>`;
  }
  list.innerHTML = html;

  list.addEventListener('click', e => {
    const ph = e.target.closest('.pack-h');
    if (ph) { ph.parentElement.classList.toggle('collapsed'); return; }
    const h = e.target.closest('.cat-h');
    if (h) { h.parentElement.classList.toggle('collapsed'); return; }
    const t = e.target.closest('.tile');
    if (!t) return;
    if (t.dataset.ic) { const c = viewCenter(); addIcon(t.dataset.ic, t.dataset.label, c.x, c.y); }
    else addAtCenter(t.dataset.type);
  });
  list.addEventListener('dragstart', e => {
    const t = e.target.closest('.tile');
    if (!t) return;
    if (t.dataset.ic) e.dataTransfer.setData('application/x-td-icon', JSON.stringify({ icon: t.dataset.ic, label: t.dataset.label }));
    else e.dataTransfer.setData('application/x-td-shape', t.dataset.type);
    e.dataTransfer.effectAllowed = 'copy';
  });
  $('#shape-search').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    list.classList.toggle('searching', !!q);
    for (const t of list.querySelectorAll('.tile')) t.hidden = !!q && !t.dataset.s.includes(q);
    for (const c of list.querySelectorAll('.cat, .pack')) c.hidden = !!q && !c.querySelector('.tile:not([hidden])');
  });
}

/* ---------- icons ---------- */
function viewCenter() {
  const r = svg.getBoundingClientRect(), c = screenToWorld(r.width / 2, r.height / 2), k = (addN++ % 6) * 20;
  return { x: c.x + k, y: c.y + k };
}
function addIcon(icon, label, cx, cy) {
  const n = createNode('icon', cx, cy);
  n.icon = icon;
  n.text = label || '';
  state.doc.nodes.push(n);
  render(); setSelection([n.id]); commit();
  return n;
}
async function importIcons() {
  const files = await bridge.importIcons();
  if (!files || !files.length) return;
  const c = viewCenter();
  const ids = files.map((f, i) => addIcon(f.dataUrl, f.name, c.x + i * 90, c.y).id);
  setSelection(ids);
  toast(`Imported ${files.length} icon${files.length > 1 ? 's' : ''}`);
}
// Exports must not depend on files next to the app, so embed every bundled icon as a data: URI first.
async function cacheIcons() {
  const paths = new Set();
  for (const n of state.doc.nodes) {
    if (n.icon && !n.icon.startsWith('data:')) paths.add(n.icon);
    const d = SHAPES[n.type];
    if (d && d.icon) paths.add(d.icon);
  }
  await Promise.all([...paths].filter(p => !ICON_CACHE.has(p)).map(async p => {
    const url = await bridge.readIcon(p);
    if (url) ICON_CACHE.set(p, url);
  }));
}
const readAsDataURL = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });

const wrapEl = $('#canvas-wrap');
wrapEl.addEventListener('dragover', e => {
  const t = e.dataTransfer.types;
  if (t.includes('application/x-td-shape') || t.includes('application/x-td-icon')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
});
wrapEl.addEventListener('drop', e => {
  const type = e.dataTransfer.getData('application/x-td-shape');
  const icon = e.dataTransfer.getData('application/x-td-icon');
  if (!(type && SHAPES[type]) && !icon) return;
  e.preventDefault();
  e.stopPropagation();
  const p = toWorld(e);
  if (icon) { const o = JSON.parse(icon); addIcon(o.icon, o.label, p.x, p.y); }
  else addShape(type, p.x, p.y);
});
// Dropping a diagram file anywhere opens it; dropping images onto the canvas adds them as icons.
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', async e => {
  e.preventDefault();
  const files = [...(e.dataTransfer.files || [])];
  if (!files.length) return;
  const images = files.filter(f => /\.(svg|png|jpe?g|gif|webp)$/i.test(f.name) && f.size <= 4 * 1024 * 1024);
  if (images.length && e.target.closest && e.target.closest('#canvas-wrap')) {
    const p = toWorld(e);
    for (const [i, f] of images.entries()) addIcon(await readAsDataURL(f), f.name.replace(/\.[^.]+$/, ''), p.x + i * 90, p.y);
    return;
  }
  const f = files[0];
  if (!/\.(tdiag|json)$/i.test(f.name) || !confirmDiscard()) return;
  if (loadContent(await f.text(), bridge.pathForFile(f))) toast('Opened ' + f.name);
});

/* ---------- toolbar ---------- */
function syncToolbar() {
  $('#btn-grid').classList.toggle('active', state.grid);
  $('#btn-snap').classList.toggle('active', state.snap);
  $('#routing-select').value = state.defaultRouting;
}
function initToolbar() {
  for (const el of $$('#toolbar [data-icon]')) el.innerHTML = iconSVG(el.dataset.icon);
  $('#routing-select').addEventListener('change', e => {
    state.defaultRouting = e.target.value;
    savePrefs();
    const es = selEdges();
    if (es.length) { for (const ed of es) ed.style.routing = e.target.value; render(); commit(); updatePanel(); }
    e.target.blur();
  });
  $('#eh-tpls').innerHTML = TEMPLATES.map(([k, l]) => `<button class="btn" data-action="template:${k}">${l}</button>`).join('');
}

/* ---------- startup ---------- */
async function init() {
  loadPrefs();
  buildPalette();
  initToolbar();
  syncToolbar();
  bridge.onMenu(a => act(a));
  window.addEventListener('resize', () => applyView());

  let loaded = false;
  try {
    const fp = await bridge.initialFile();
    if (fp) {
      const content = await bridge.readFile(fp);
      if (content != null) loaded = loadContent(content, fp);
    }
  } catch { /* fall through */ }
  if (!loaded) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('tds-autosave') || 'null'); } catch { saved = null; }
    if (saved && saved.doc) loadDoc(normalizeDoc(saved.doc), saved.filePath || null, !!saved.dirty);
    else loadDoc({ nodes: [], edges: [] }, null, false);
  }
}

window.__tds = { state, act, render }; // handy for debugging from DevTools
init();
