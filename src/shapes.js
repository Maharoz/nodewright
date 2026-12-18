'use strict';
/* Shape library, text layout, connector geometry and SVG rendering. Pure functions: no editor state. */

const FONT = 'Segoe UI, Helvetica, Arial, sans-serif';
const LH = 1.3; // line height factor
const _mctx = document.createElement('canvas').getContext('2d');
const f2 = v => Math.round(v * 100) / 100;

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function measureText(t, size, bold, italic) {
  _mctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${FONT}`;
  return _mctx.measureText(t).width;
}

function wrapText(text, maxW, size, bold, italic, nowrap) {
  const out = [];
  for (const para of String(text == null ? '' : text).split('\n')) {
    if (nowrap || !para) { out.push(para); continue; }
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (!line || measureText(test, size, bold, italic) <= maxW) line = test;
      else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}

/* Multi-line text inside box {x,y,w,h}. o: align, valign, bold, underline, nowrap */
function textSVG(text, box, s, o = {}) {
  if (text == null || text === '') return '';
  const size = s.fontSize, lh = size * LH;
  const bold = o.bold != null ? o.bold : s.bold, italic = s.italic;
  const lines = wrapText(text, Math.max(8, box.w), size, bold, italic, o.nowrap);
  const total = lines.length * lh;
  const va = o.valign || 'middle';
  const y0 = va === 'top' ? box.y : va === 'bottom' ? box.y + box.h - total : box.y + (box.h - total) / 2;
  const al = o.align || s.textAlign || 'center';
  const x = al === 'left' ? box.x : al === 'right' ? box.x + box.w : box.x + box.w / 2;
  const anchor = al === 'left' ? 'start' : al === 'right' ? 'end' : 'middle';
  const underline = o.underline != null ? o.underline : s.underline;
  let t = `<text font-family="${FONT}" font-size="${size}" fill="${s.fontColor}" text-anchor="${anchor}"` +
    `${bold ? ' font-weight="bold"' : ''}${italic ? ' font-style="italic"' : ''}${underline ? ' text-decoration="underline"' : ''}>`;
  lines.forEach((l, i) => { t += `<tspan x="${f2(x)}" y="${f2(y0 + i * lh + lh * 0.75)}">${esc(l)}</tspan>`; });
  return t + '</text>';
}

/* ---------- styles ---------- */

const DEFAULT_STYLE = {
  fill: '#ffffff', stroke: '#334155', strokeWidth: 1.5, dash: 'solid',
  fontSize: 14, fontColor: '#0f172a', bold: false, italic: false, underline: false,
  textAlign: 'center', shadow: false,
};

const EDGE_DEFAULT = {
  stroke: '#475569', strokeWidth: 1.5, dash: 'solid', routing: 'orthogonal',
  startArrow: 'none', endArrow: 'arrow', fontSize: 12, fontColor: '#334155',
};

const PRESETS = [
  { fill: '#ffffff', stroke: '#334155', fontColor: '#0f172a' },
  { fill: '#dbeafe', stroke: '#2563eb', fontColor: '#1e3a8a' },
  { fill: '#dcfce7', stroke: '#16a34a', fontColor: '#14532d' },
  { fill: '#fef3c7', stroke: '#d97706', fontColor: '#78350f' },
  { fill: '#fee2e2', stroke: '#dc2626', fontColor: '#7f1d1d' },
  { fill: '#f3e8ff', stroke: '#9333ea', fontColor: '#581c87' },
  { fill: '#cffafe', stroke: '#0891b2', fontColor: '#164e63' },
  { fill: '#f1f5f9', stroke: '#64748b', fontColor: '#334155' },
  { fill: '#1e293b', stroke: '#0f172a', fontColor: '#f8fafc' },
];

const DASHES = [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']];

const ARROWS = [
  ['none', 'None'], ['arrow', 'Arrow'], ['open', 'Open arrow'], ['triangle', 'Hollow triangle (inherit)'],
  ['diamond', 'Filled diamond (compose)'], ['odiamond', 'Hollow diamond (aggregate)'],
  ['circle', 'Filled circle'], ['ocircle', 'Hollow circle'],
  ['one', 'ER: one'], ['onlyone', 'ER: one and only one'], ['zeroone', 'ER: zero or one'],
  ['many', 'ER: many'], ['onemany', 'ER: one or many'], ['zeromany', 'ER: zero or many'],
];

function dashAttr(dash, sw) {
  if (dash === 'dashed') return ` stroke-dasharray="${f2(sw * 4)} ${f2(sw * 3)}"`;
  if (dash === 'dotted') return ` stroke-dasharray="${f2(sw * 0.1)} ${f2(sw * 2.5)}" stroke-linecap="round"`;
  return '';
}

function attrs(s, o = {}) {
  const fill = o.fill !== undefined ? o.fill : s.fill;
  const stroke = o.stroke !== undefined ? o.stroke : s.stroke;
  const sw = o.sw !== undefined ? o.sw : s.strokeWidth;
  const dash = o.dash !== undefined ? o.dash : s.dash;
  return `fill="${fill}" stroke="${stroke}" stroke-width="${f2(sw)}" stroke-linejoin="round"${dashAttr(dash, sw)}`;
}

const ptList = pts => pts.map(p => `${f2(p[0])},${f2(p[1])}`).join(' ');
const poly = (pts, s, o) => `<polygon points="${ptList(pts)}" ${attrs(s, o)}/>`;
const pathEl = (d, s, o) => `<path d="${d}" ${attrs(s, o)}/>`;
const rectEl = (x, y, w, h, s, o = {}, rx = 0) =>
  `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(Math.max(0, w))}" height="${f2(Math.max(0, h))}"${rx ? ` rx="${f2(rx)}"` : ''} ${attrs(s, o)}/>`;
const ellEl = (cx, cy, rx, ry, s, o) =>
  `<ellipse cx="${f2(cx)}" cy="${f2(cy)}" rx="${f2(Math.max(0, rx))}" ry="${f2(Math.max(0, ry))}" ${attrs(s, o)}/>`;

/* Icon drawn in a 60x60 box and scaled to the node; stroke width compensated for the scale. */
function icon(inner) {
  return (w, h, s) => {
    const k = Math.sqrt(Math.max(0.0001, (w / 60) * (h / 60)));
    const a = (o = {}) => attrs(s, Object.assign({ sw: s.strokeWidth / k }, o));
    return `<g transform="scale(${f2(w / 60)} ${f2(h / 60)})">${inner(a, s)}</g>`;
  };
}

/* ---------- drawers ---------- */

const CLOUD_PATH = 'M26,58 C11,58 3,48 7,38 C1,29 9,16 22,19 C24,7 41,1 51,10 C58,1 77,3 79,16 C93,14 101,28 94,38 C101,48 92,59 79,58 Z';
const cylRy = (w, h) => Math.min(h * 0.15, w * 0.25, 14);

const D = {
  rect: (w, h, s) => rectEl(0, 0, w, h, s),
  rounded: (w, h, s) => rectEl(0, 0, w, h, s, {}, Math.min(10, w / 4, h / 4)),
  state: (w, h, s) => rectEl(0, 0, w, h, s, {}, Math.min(16, w / 2, h / 2)),
  ellipse: (w, h, s) => ellEl(w / 2, h / 2, w / 2, h / 2, s),
  diamond: (w, h, s) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], s),
  triangle: (w, h, s) => poly([[w / 2, 0], [w, h], [0, h]], s),
  hexagon: (w, h, s) => { const k = Math.min(w * 0.25, h * 0.5); return poly([[k, 0], [w - k, 0], [w, h / 2], [w - k, h], [k, h], [0, h / 2]], s); },
  parallelogram: (w, h, s) => { const k = Math.min(w * 0.2, h * 0.6); return poly([[k, 0], [w, 0], [w - k, h], [0, h]], s); },
  cylinder: (w, h, s) => {
    const ry = cylRy(w, h), rx = w / 2;
    return pathEl(`M0,${f2(ry)} A${f2(rx)},${f2(ry)} 0 0 1 ${f2(w)},${f2(ry)} V${f2(h - ry)} A${f2(rx)},${f2(ry)} 0 0 1 0,${f2(h - ry)} Z`, s) +
      pathEl(`M0,${f2(ry)} A${f2(rx)},${f2(ry)} 0 0 0 ${f2(w)},${f2(ry)}`, s, { fill: 'none' });
  },
  document: (w, h, s) => pathEl(`M0,0 H${f2(w)} V${f2(h * 0.85)} Q${f2(w * 0.75)},${f2(h * 0.7)} ${f2(w * 0.5)},${f2(h * 0.85)} T0,${f2(h * 0.85)} Z`, s),
  terminator: (w, h, s) => rectEl(0, 0, w, h, s, {}, Math.min(h / 2, w / 2)),
  predefined: (w, h, s) => { const k = Math.min(12, w * 0.1); return rectEl(0, 0, w, h, s) + pathEl(`M${f2(k)},0 V${f2(h)} M${f2(w - k)},0 V${f2(h)}`, s, { fill: 'none' }); },
  manual: (w, h, s) => poly([[0, h * 0.3], [w, 0], [w, h], [0, h]], s),
  delay: (w, h, s) => { const r = Math.min(h / 2, w / 2); return pathEl(`M0,0 H${f2(w - r)} A${f2(r)},${f2(h / 2)} 0 0 1 ${f2(w - r)},${f2(h)} H0 Z`, s); },
  offpage: (w, h, s) => poly([[0, 0], [w, 0], [w, h * 0.65], [w / 2, h], [0, h * 0.65]], s),
  note: (w, h, s) => {
    const k = Math.min(16, w / 3, h / 3);
    return pathEl(`M0,0 H${f2(w - k)} L${f2(w)},${f2(k)} V${f2(h)} H0 Z`, s) + pathEl(`M${f2(w - k)},0 V${f2(k)} H${f2(w)}`, s, { fill: 'none' });
  },
  cloud: (w, h, s) => {
    const k = Math.sqrt(Math.max(0.0001, (w / 100) * (h / 64)));
    return `<g transform="scale(${f2(w / 100)} ${f2(h / 64)})">${pathEl(CLOUD_PATH, s, { sw: s.strokeWidth / k })}</g>`;
  },
  actor: (w, h, s) => {
    const r = Math.min(w * 0.22, h * 0.13), cx = w / 2, hy = r + 1, hip = h * 0.62, arm = h * 0.36;
    return ellEl(cx, hy, r, r, s) +
      pathEl(`M${f2(cx)},${f2(hy + r)} V${f2(hip)} M0,${f2(arm)} H${f2(w)} M${f2(cx)},${f2(hip)} L${f2(w * 0.1)},${f2(h)} M${f2(cx)},${f2(hip)} L${f2(w * 0.9)},${f2(h)}`, s, { fill: 'none' });
  },
  package: (w, h, s) => { const tw = Math.min(w * 0.4, 80), th = Math.min(16, h * 0.25); return rectEl(0, 0, tw, th, s) + rectEl(0, th, w, h - th, s); },
  component: (w, h, s) => rectEl(0, 0, w, h, s) + rectEl(w - 22, 8, 14, 18, s) + rectEl(w - 26, 11, 8, 4, s) + rectEl(w - 26, 19, 8, 4, s),
  node3d: (w, h, s) => {
    const k = Math.min(12, w / 4, h / 4);
    return poly([[0, k], [k, 0], [w, 0], [w - k, k]], s) + poly([[w - k, k], [w, 0], [w, h - k], [w - k, h]], s) + rectEl(0, k, w - k, h - k, s);
  },
  finalState: (w, h, s) => ellEl(w / 2, h / 2, w / 2, h / 2, s, { fill: '#ffffff' }) + ellEl(w / 2, h / 2, w / 2 - 5, h / 2 - 5, s, { fill: s.stroke, stroke: 'none' }),
  doubleRect: (w, h, s) => rectEl(0, 0, w, h, s) + rectEl(4, 4, w - 8, h - 8, s, { fill: 'none' }),
  doubleEllipse: (w, h, s) => ellEl(w / 2, h / 2, w / 2, h / 2, s) + ellEl(w / 2, h / 2, w / 2 - 4, h / 2 - 4, s, { fill: 'none' }),
  doubleDiamond: (w, h, s) => D.diamond(w, h, s) + poly([[w / 2, 7], [w - 12, h / 2], [w / 2, h - 7], [12, h / 2]], s, { fill: 'none' }),
  group: (w, h, s) => rectEl(0, 0, w, h, s, {}, 8),
  swimlane: (w, h, s) => {
    const hh = Math.min(32, h), sw = s.strokeWidth;
    return rectEl(0, 0, w, h, s) +
      `<rect x="${f2(sw / 2)}" y="${f2(sw / 2)}" width="${f2(Math.max(0, w - sw))}" height="${f2(Math.max(0, hh - sw / 2))}" fill="${s.stroke === 'none' ? '#64748b' : s.stroke}" fill-opacity="0.12"/>` +
      pathEl(`M0,${f2(hh)} H${f2(w)}`, s, { fill: 'none' });
  },
  lifeline: (w, h, s) => {
    const hh = Math.min(40, h);
    return pathEl(`M${f2(w / 2)},${f2(hh)} V${f2(h)}`, s, { fill: 'none', dash: 'dashed' }) + rectEl(0, 0, w, hh, s, {}, 4);
  },
  frame: (w, h, s, n) => {
    const lines = String(n.text || '').split('\n');
    const label = lines[0] || '', guard = lines.slice(1).join('\n');
    const { tw, th } = frameTag(n);
    return rectEl(0, 0, w, h, s, { fill: 'none' }) +
      pathEl(`M0,0 H${f2(tw)} V${f2(th - 7)} L${f2(tw - 8)},${f2(th)} H0 Z`, s, { fill: s.fill === 'none' ? '#ffffff' : s.fill }) +
      textSVG(label, { x: 8, y: 0, w: tw - 16, h: th }, s, { align: 'left', bold: true, nowrap: true }) +
      textSVG(guard, { x: tw + 8, y: 4, w: Math.max(20, w - tw - 16), h: th }, s, { align: 'left', valign: 'top' });
  },
};

function frameTag(n) {
  const s = n.style, label = String(n.text || '').split('\n')[0] || '';
  return { tw: Math.min(n.w, Math.max(50, measureText(label, s.fontSize, true) + 28)), th: s.fontSize * LH + 8 };
}

/* Class / table: compartments separated by lines containing only "--". */
function compartLayout(n, s) {
  const secs = [[]];
  for (const line of String(n.text || '').split('\n')) {
    if (/^\s*-{2,}\s*$/.test(line)) secs.push([]);
    else secs[secs.length - 1].push(line);
  }
  const lh = s.fontSize * LH, pad = 6;
  return { secs, lh, pad, heights: secs.map(l => Math.max(1, l.length) * lh + pad * 2) };
}
function compartHeight(n) { return compartLayout(n, n.style).heights.reduce((a, b) => a + b, 0); }

D.compart = header => (w, h, s, n) => {
  const L = compartLayout(n, s);
  let out = rectEl(0, 0, w, h, s), y = 0;
  L.secs.forEach((lines, i) => {
    const last = i === L.secs.length - 1;
    const hh = last ? Math.max(L.heights[i], h - y) : L.heights[i];
    if (i === 0 && header) {
      const sw = s.strokeWidth;
      out += `<rect x="${f2(sw / 2)}" y="${f2(sw / 2)}" width="${f2(Math.max(0, w - sw))}" height="${f2(Math.max(0, Math.min(hh, h) - sw / 2))}" fill="${s.stroke === 'none' ? '#64748b' : s.stroke}" fill-opacity="0.14"/>`;
    }
    out += textSVG(lines.join('\n'), { x: 8, y: y + L.pad, w: w - 16, h: hh - 2 * L.pad }, s,
      { valign: 'top', align: i === 0 ? 'center' : 'left', bold: i === 0 ? true : s.bold, nowrap: true });
    y += hh;
    if (!last && y < h) out += `<line x1="0" y1="${f2(y)}" x2="${f2(w)}" y2="${f2(y)}" stroke="${s.stroke}" stroke-width="${s.strokeWidth}"/>`;
  });
  return out;
};

/* ---------- hit tests for shapes that are mostly empty ---------- */

function hitLifeline(n, p, u) {
  const inX = p.x >= n.x && p.x <= n.x + n.w;
  if (inX && p.y >= n.y && p.y <= n.y + Math.min(40, n.h)) return true;
  return Math.abs(p.x - (n.x + n.w / 2)) <= 8 * u && p.y >= n.y && p.y <= n.y + n.h;
}

function hitFrame(n, p, u) {
  const m = 4 * u;
  if (p.x < n.x - m || p.x > n.x + n.w + m || p.y < n.y - m || p.y > n.y + n.h + m) return false;
  const t = 6 * u;
  if (p.x - n.x < t || n.x + n.w - p.x < t || p.y - n.y < t || n.y + n.h - p.y < t) return true;
  const { tw, th } = frameTag(n);
  return p.x < n.x + tw && p.y < n.y + th;
}

/* ---------- registry ---------- */

const SHAPES = {};
const CATEGORIES = [];

function reg(cat, type, label, o) {
  SHAPES[type] = Object.assign({ type, label, w: 120, h: 60, text: '', style: {} }, o);
  if (o.hidden) return;
  let c = CATEGORIES.find(x => x.name === cat);
  if (!c) CATEGORIES.push(c = { name: cat, items: [] });
  c.items.push(type);
}

const inset = (fx, fy) => (w, h) => ({ x: w * fx, y: h * fy, w: w * (1 - 2 * fx), h: h * (1 - 2 * fy) });
const cylBox = (w, h) => { const ry = cylRy(w, h); return { x: 6, y: ry * 2, w: w - 12, h: h - ry * 3 }; };
const NOTE_STYLE = { fill: '#fef9c3', stroke: '#ca8a04', fontColor: '#713f12' };

// General
reg('General', 'rect', 'Rectangle', { draw: D.rect });
reg('General', 'rounded', 'Rounded rectangle', { draw: D.rounded });
reg('General', 'ellipse', 'Ellipse', { draw: D.ellipse, w: 110, h: 70, textBox: inset(0.12, 0.12) });
reg('General', 'circle', 'Circle', { draw: D.ellipse, w: 70, h: 70, textBox: inset(0.12, 0.12) });
reg('General', 'diamond', 'Diamond', { draw: D.diamond, w: 110, h: 80, textBox: inset(0.2, 0.2) });
reg('General', 'triangle', 'Triangle', { draw: D.triangle, w: 90, h: 80, textBox: (w, h) => ({ x: w * 0.22, y: h * 0.4, w: w * 0.56, h: h * 0.56 }) });
reg('General', 'hexagon', 'Hexagon', { draw: D.hexagon, textBox: inset(0.18, 0.08) });
reg('General', 'parallelogram', 'Parallelogram', { draw: D.parallelogram, textBox: inset(0.16, 0.08) });
reg('General', 'cylinder', 'Cylinder', { draw: D.cylinder, w: 90, h: 80, textBox: cylBox });
reg('General', 'cloud', 'Cloud', { draw: D.cloud, w: 130, h: 80, textBox: inset(0.16, 0.24) });
reg('General', 'note', 'Sticky note', { draw: D.note, w: 130, h: 80, text: 'Note', style: NOTE_STYLE, textBox: (w, h) => ({ x: 8, y: 6, w: w - 22, h: h - 12 }) });
reg('General', 'text', 'Text', { draw: D.rect, w: 100, h: 30, text: 'Text', style: { fill: 'none', stroke: 'none' } });

// Flowchart
reg('Flowchart', 'fc-terminator', 'Start / End', { draw: D.terminator, w: 120, h: 50, text: 'Start', textBox: inset(0.1, 0.1) });
reg('Flowchart', 'fc-process', 'Process', { draw: D.rect, text: 'Process' });
reg('Flowchart', 'fc-decision', 'Decision', { draw: D.diamond, w: 120, h: 80, text: 'Decision?', textBox: inset(0.2, 0.2) });
reg('Flowchart', 'fc-data', 'Input / Output', { draw: D.parallelogram, w: 130, text: 'Data', textBox: inset(0.16, 0.08) });
reg('Flowchart', 'fc-document', 'Document', { draw: D.document, text: 'Document', textBox: (w, h) => ({ x: 6, y: 4, w: w - 12, h: h * 0.8 - 6 }) });
reg('Flowchart', 'fc-predefined', 'Subroutine', { draw: D.predefined, w: 130, text: 'Subroutine', textBox: inset(0.12, 0.08) });
reg('Flowchart', 'fc-database', 'Stored data', { draw: D.cylinder, w: 90, h: 80, text: 'Database', textBox: cylBox });
reg('Flowchart', 'fc-preparation', 'Preparation', { draw: D.hexagon, text: 'Prepare', textBox: inset(0.18, 0.08) });
reg('Flowchart', 'fc-manual', 'Manual input', { draw: D.manual, text: 'Input', textBox: (w, h) => ({ x: 6, y: h * 0.3, w: w - 12, h: h * 0.66 }) });
reg('Flowchart', 'fc-delay', 'Delay', { draw: D.delay, text: 'Wait', textBox: (w, h) => ({ x: 6, y: 4, w: w - h / 2 - 6, h: h - 8 }) });
reg('Flowchart', 'fc-connector', 'On-page connector', { draw: D.ellipse, w: 44, h: 44, text: 'A' });
reg('Flowchart', 'fc-offpage', 'Off-page connector', { draw: D.offpage, w: 60, h: 60, text: '1', textBox: (w, h) => ({ x: 4, y: 4, w: w - 8, h: h * 0.6 }) });

// UML
reg('UML', 'uml-class', 'Class', { draw: D.compart(false), w: 180, h: 110, customText: true, autoHeight: true, text: 'ClassName\n--\n+ id: int\n+ name: string\n--\n+ save(): void' });
reg('UML', 'uml-interface', 'Interface', { draw: D.compart(false), w: 180, h: 90, customText: true, autoHeight: true, text: '«interface»\nRepository\n--\n+ find(id): Entity\n+ save(e): void' });
reg('UML', 'uml-actor', 'Actor', { draw: D.actor, w: 40, h: 72, text: 'Actor', labelBelow: true });
reg('UML', 'uml-usecase', 'Use case', { draw: D.ellipse, w: 140, h: 64, text: 'Use case', textBox: inset(0.12, 0.12) });
reg('UML', 'uml-package', 'Package', { draw: D.package, w: 160, h: 100, text: 'package', textBox: (w, h) => { const th = Math.min(16, h * 0.25); return { x: 8, y: th + 4, w: w - 16, h: h - th - 8 }; } });
reg('UML', 'uml-component', 'Component', { draw: D.component, w: 150, h: 70, text: 'Component', textBox: (w, h) => ({ x: 8, y: 4, w: w - 38, h: h - 8 }) });
reg('UML', 'uml-node', 'Deployment node', { draw: D.node3d, w: 150, h: 90, text: 'Server', textBox: (w, h) => { const k = Math.min(12, w / 4, h / 4); return { x: 6, y: k + 4, w: w - k - 12, h: h - k - 8 }; } });
reg('UML', 'uml-note', 'Note', { draw: D.note, w: 140, h: 70, text: 'Note', style: NOTE_STYLE, textBox: (w, h) => ({ x: 8, y: 6, w: w - 22, h: h - 12 }) });
reg('UML', 'uml-lollipop', 'Provided interface', { draw: D.ellipse, w: 22, h: 22, text: 'IService', labelBelow: true });
reg('UML', 'uml-lifeline', 'Lifeline (sequence)', { draw: D.lifeline, w: 120, h: 320, text: ':Object', headerH: 40, textBox: w => ({ x: 4, y: 0, w: w - 8, h: 40 }), freeAnchor: true, freeSource: true, anchorCenter: true, hit: hitLifeline, preview: { w: 80, h: 150 } });
reg('UML', 'uml-activation', 'Activation bar', { draw: D.rect, w: 16, h: 80, freeAnchor: true });
reg('UML', 'uml-frame', 'Fragment (loop / alt / opt)', { draw: D.frame, w: 300, h: 160, customText: true, text: 'loop\n[for each item]', style: { fill: 'none' }, hit: hitFrame });
reg('UML', 'uml-state', 'State', { draw: D.state, w: 130, h: 56, text: 'State' });
reg('UML', 'uml-start', 'Initial state', { draw: D.ellipse, w: 28, h: 28, style: { fill: '#0f172a', stroke: '#0f172a' } });
reg('UML', 'uml-end', 'Final state', { draw: D.finalState, w: 30, h: 30 });

// Network & Cloud (icons, label below)
const NET_STYLE = { fill: '#eff6ff', stroke: '#1d4ed8', fontSize: 13 };
const NET = {
  'net-user': ['User', a => `<circle cx="30" cy="17" r="11" ${a()}/><path d="M8,56 C8,34 52,34 52,56 Z" ${a()}/>`],
  'net-desktop': ['Desktop', a => `<rect x="4" y="6" width="52" height="36" rx="3" ${a()}/><path d="M24,42 L22,52 H38 L36,42" ${a()}/><path d="M16,54 H44" ${a({ fill: 'none' })}/>`],
  'net-laptop': ['Laptop', a => `<rect x="10" y="10" width="40" height="28" rx="2" ${a()}/><path d="M4,42 H56 L52,50 H8 Z" ${a()}/>`],
  'net-mobile': ['Mobile', a => `<rect x="18" y="4" width="24" height="52" rx="4" ${a()}/><path d="M26,49 H34" ${a({ fill: 'none' })}/>`],
  'net-server': ['Server', (a, s) => [0, 1, 2].map(i =>
    `<rect x="8" y="${4 + i * 18}" width="44" height="15" rx="2" ${a()}/><circle cx="15" cy="${11.5 + i * 18}" r="1.8" ${a({ fill: s.stroke })}/><path d="M22,${11.5 + i * 18} H44" ${a({ fill: 'none' })}/>`).join('')],
  'net-database': ['Database', a => `<path d="M8,12 V48 A22,7 0 0 0 52,48 V12" ${a()}/><ellipse cx="30" cy="12" rx="22" ry="7" ${a()}/><path d="M8,24 A22,7 0 0 0 52,24 M8,36 A22,7 0 0 0 52,36" ${a({ fill: 'none' })}/>`],
  'net-lb': ['Load balancer', (a, s) => `<circle cx="30" cy="30" r="24" ${a()}/><path d="M16,30 L44,18 M16,30 H44 M16,30 L44,42" ${a({ fill: 'none' })}/><circle cx="16" cy="30" r="3" ${a({ fill: s.stroke })}/>`],
  'net-api': ['API gateway', a => `<path d="M16,6 H44 L58,30 L44,54 H16 L2,30 Z" ${a()}/><path d="M24,22 L17,30 L24,38 M36,22 L43,30 L36,38" ${a({ fill: 'none' })}/>`],
  'net-function': ['Function', a => `<rect x="6" y="6" width="48" height="48" rx="8" ${a()}/><path d="M20,16 H25 L40,46 M31,29 L21,46" ${a({ fill: 'none' })}/>`],
  'net-cache': ['Cache', (a, s) => `<rect x="6" y="6" width="48" height="48" rx="8" ${a()}/><path d="M33,12 L20,33 H30 L27,48 L40,26 H30 Z" ${a({ fill: s.stroke })}/>`],
  'net-queue': ['Message queue', a => `<rect x="2" y="16" width="56" height="28" rx="4" ${a()}/><path d="M16,16 V44 M28,16 V44 M40,16 V44" ${a({ fill: 'none' })}/>`],
  'net-bucket': ['Object storage', a => `<path d="M8,12 L14,54 H46 L52,12" ${a()}/><ellipse cx="30" cy="12" rx="22" ry="6" ${a()}/>`],
  'net-container': ['Container', a => `<path d="M30,6 L54,18 V44 L30,56 L6,44 V18 Z" ${a()}/><path d="M6,18 L30,30 L54,18 M30,30 V56" ${a({ fill: 'none' })}/>`],
  'net-firewall': ['Firewall', a => `<rect x="4" y="8" width="52" height="44" ${a()}/><path d="M4,19 H56 M4,30 H56 M4,41 H56 M17,8 V19 M43,8 V19 M30,19 V30 M17,30 V41 M43,30 V41 M30,41 V52" ${a({ fill: 'none' })}/>`],
  'net-router': ['Router', a => `<circle cx="30" cy="30" r="24" ${a()}/><path d="M30,12 V48 M12,30 H48 M25,17 L30,12 L35,17 M25,43 L30,48 L35,43 M17,25 L12,30 L17,35 M43,25 L48,30 L43,35" ${a({ fill: 'none' })}/>`],
  'net-switch': ['Switch', a => `<rect x="4" y="16" width="52" height="28" rx="4" ${a()}/><path d="M14,25 H44 M40,21 L44,25 L40,29 M46,35 H16 M20,31 L16,35 L20,39" ${a({ fill: 'none' })}/>`],
  'net-internet': ['Internet', a => `<circle cx="30" cy="30" r="24" ${a()}/><ellipse cx="30" cy="30" rx="10" ry="24" ${a({ fill: 'none' })}/><path d="M6,30 H54 M10,18 H50 M10,42 H50" ${a({ fill: 'none' })}/>`],
};
for (const [type, [label, inner]] of Object.entries(NET)) {
  reg('Network & Cloud', type, label, { draw: icon(inner), w: 60, h: 60, text: label, labelBelow: true, style: NET_STYLE });
}
reg('Network & Cloud', 'net-cloud', 'Cloud provider', { draw: D.cloud, w: 80, h: 52, text: 'Cloud', labelBelow: true, style: NET_STYLE });

// Entity relationship
const TABLE_STYLE = { stroke: '#0f766e', fontColor: '#134e4a' };
reg('Entity Relationship', 'er-table', 'Table', { draw: D.compart(true), w: 190, h: 120, customText: true, autoHeight: true, style: TABLE_STYLE, text: 'users\n--\nPK  id: int\nemail: varchar(255)\nname: varchar(100)' });
reg('Entity Relationship', 'er-entity', 'Entity', { draw: D.rect, w: 130, h: 50, text: 'Entity' });
reg('Entity Relationship', 'er-weak', 'Weak entity', { draw: D.doubleRect, w: 130, h: 50, text: 'Weak entity', textBox: inset(0.08, 0.12) });
reg('Entity Relationship', 'er-attr', 'Attribute', { draw: D.ellipse, w: 110, h: 44, text: 'attribute', textBox: inset(0.1, 0.1) });
reg('Entity Relationship', 'er-key', 'Key attribute', { draw: D.ellipse, w: 110, h: 44, text: 'id', style: { underline: true }, textBox: inset(0.1, 0.1) });
reg('Entity Relationship', 'er-multi', 'Multivalued attribute', { draw: D.doubleEllipse, w: 110, h: 44, text: 'phones', textBox: inset(0.12, 0.12) });
reg('Entity Relationship', 'er-derived', 'Derived attribute', { draw: D.ellipse, w: 110, h: 44, text: 'age', style: { dash: 'dashed' }, textBox: inset(0.1, 0.1) });
reg('Entity Relationship', 'er-rel', 'Relationship', { draw: D.diamond, w: 120, h: 70, text: 'has', textBox: inset(0.2, 0.2) });
reg('Entity Relationship', 'er-idrel', 'Identifying relationship', { draw: D.doubleDiamond, w: 120, h: 70, text: 'owns', textBox: inset(0.22, 0.22) });

// Containers
reg('Containers', 'group', 'Group', { draw: D.group, w: 320, h: 220, text: 'Group', container: true, align: 'left', valign: 'top', textBox: w => ({ x: 10, y: 6, w: w - 20, h: 20 }), style: { fill: '#f8fafc', stroke: '#94a3b8', dash: 'dashed', fontColor: '#475569', fontSize: 13 } });
reg('Containers', 'region', 'Region / zone', { draw: D.group, w: 360, h: 240, text: 'Region', container: true, align: 'left', valign: 'top', boldText: true, textBox: w => ({ x: 10, y: 6, w: w - 20, h: 20 }), style: { fill: '#f0fdf4', stroke: '#16a34a', dash: 'dashed', fontColor: '#166534', fontSize: 13 } });
reg('Containers', 'swimlane', 'Swimlane', { draw: D.swimlane, w: 360, h: 220, text: 'Lane', container: true, boldText: true, textBox: w => ({ x: 8, y: 0, w: w - 16, h: 32 }), style: { stroke: '#64748b' } });

/* ---------- icons (AWS, Azure, AI brands, user-imported images) ---------- */

// Icons are referenced by path relative to index.html (or are data: URIs when imported).
// For export the editor fills ICON_CACHE with data: URIs so the SVG/PNG is self-contained.
const ICON_CACHE = new Map();
const iconHref = p => (p && ICON_CACHE.get(p)) || p || '';
const imageEl = (href, x, y, w, h) =>
  `<image href="${esc(iconHref(href))}" x="${f2(x)}" y="${f2(y)}" width="${f2(Math.max(0, w))}" height="${f2(Math.max(0, h))}" preserveAspectRatio="xMidYMid meet"/>`;

D.icon = (w, h, s, n) => {
  const frame = s.fill !== 'none' || s.stroke !== 'none';
  const pad = frame ? Math.min(w, h) * 0.12 : 0;
  return (frame ? rectEl(0, 0, w, h, s, {}, Math.min(8, w / 4, h / 4)) : '') + imageEl(n.icon, pad, pad, w - pad * 2, h - pad * 2);
};

reg('Hidden', 'icon', 'Icon', { draw: D.icon, w: 56, h: 56, labelBelow: true, hidden: true, style: { fill: 'none', stroke: 'none', fontSize: 12, fontColor: '#1e293b' } });

/* Cloud group frames: a coloured border with the group icon in the top-left corner (AWS / Azure guidelines). */
D.cloudGroup = icon => (w, h, s) => rectEl(0, 0, w, h, s) + (icon ? imageEl(icon, 0, 0, 32, 32) : '');
function regGroup(cat, type, label, icon, style, w = 420, h = 260) {
  reg(cat, type, label, {
    draw: D.cloudGroup(icon), icon, w, h, text: label, container: true, align: 'left', valign: 'middle', boldText: false,
    textBox: gw => ({ x: icon ? 40 : 10, y: 0, w: gw - (icon ? 48 : 18), h: 32 }),
    style: Object.assign({ fill: 'none', strokeWidth: 1.5, fontSize: 13 }, style),
  });
}
const AG = 'icons/aws/groups/';
regGroup('AWS groups', 'aws-cloud', 'AWS Cloud', AG + 'aws-cloud-logo.svg', { stroke: '#232F3E', fontColor: '#232F3E' }, 520, 340);
regGroup('AWS groups', 'aws-region', 'Region', AG + 'region.svg', { stroke: '#00A4A6', fontColor: '#00A4A6', dash: 'dashed' }, 460, 300);
regGroup('AWS groups', 'aws-az', 'Availability Zone', null, { stroke: '#00A4A6', fontColor: '#00A4A6', dash: 'dashed' }, 300, 220);
regGroup('AWS groups', 'aws-vpc', 'VPC', AG + 'virtual-private-cloud-vpc.svg', { stroke: '#8C4FFF', fontColor: '#8C4FFF' });
regGroup('AWS groups', 'aws-public-subnet', 'Public subnet', AG + 'public-subnet.svg', { stroke: '#7AA116', fill: '#F2F6E8', fontColor: '#248814' }, 300, 200);
regGroup('AWS groups', 'aws-private-subnet', 'Private subnet', AG + 'private-subnet.svg', { stroke: '#00A4A6', fill: '#E6F6F7', fontColor: '#147EBA' }, 300, 200);
regGroup('AWS groups', 'aws-security-group', 'Security group', null, { stroke: '#DD344C', fontColor: '#DD344C' }, 260, 180);
regGroup('AWS groups', 'aws-asg', 'Auto Scaling group', AG + 'auto-scaling-group.svg', { stroke: '#ED7100', fontColor: '#ED7100', dash: 'dashed' }, 300, 200);
regGroup('AWS groups', 'aws-account', 'AWS account', AG + 'aws-account.svg', { stroke: '#E7157B', fontColor: '#E7157B' });
regGroup('AWS groups', 'aws-datacenter', 'Corporate data center', AG + 'corporate-data-center.svg', { stroke: '#7D8998', fontColor: '#5A6B86' });
regGroup('AWS groups', 'aws-ec2-contents', 'EC2 instance contents', AG + 'ec2-instance-contents.svg', { stroke: '#ED7100', fontColor: '#ED7100' }, 260, 180);

regGroup('Azure groups', 'az-mgmt-group', 'Management group', 'icons/azure/general/management-groups.svg', { stroke: '#0078D4', fontColor: '#0078D4' }, 520, 340);
regGroup('Azure groups', 'az-subscription', 'Subscription', 'icons/azure/general/subscriptions.svg', { stroke: '#0078D4', fontColor: '#0078D4' }, 480, 320);
regGroup('Azure groups', 'az-resource-group', 'Resource group', 'icons/azure/general/resource-groups.svg', { stroke: '#7A7A7A', fontColor: '#505050', dash: 'dashed' }, 420, 260);
regGroup('Azure groups', 'az-vnet', 'Virtual network', 'icons/azure/networking/virtual-networks.svg', { stroke: '#2B88D8', fill: '#F3F9FD', fontColor: '#1B5E9A' });
regGroup('Azure groups', 'az-subnet', 'Subnet', 'icons/azure/networking/subnet.svg', { stroke: '#5EA0EF', fontColor: '#1B5E9A', dash: 'dashed' }, 300, 200);

/* ---------- geometry ---------- */

const DIRS = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };
const _lhCache = new Map();

function labelH(n) {
  const d = SHAPES[n.type];
  if (!d || !d.labelBelow || !n.text) return 0;
  const s = n.style, key = `${n.text}|${n.w}|${s.fontSize}|${s.bold}|${s.italic}`;
  let v = _lhCache.get(key);
  if (v === undefined) {
    v = wrapText(n.text, n.w + 80, s.fontSize, s.bold, s.italic).length * s.fontSize * LH + 6;
    if (_lhCache.size > 4000) _lhCache.clear();
    _lhCache.set(key, v);
  }
  return v;
}

function nodeBounds(n) { return { x: n.x, y: n.y, w: n.w, h: n.h + labelH(n) }; }
function nodeCenter(n) { return { x: n.x + n.w / 2, y: n.y + (n.h + labelH(n)) / 2 }; }

function nodeHit(n, p, u) {
  const d = SHAPES[n.type];
  if (d && d.hit) return d.hit(n, p, u);
  const b = nodeBounds(n);
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

function sidePoint(n, side) {
  switch (side) {
    case 'top': return { x: n.x + n.w / 2, y: n.y };
    case 'bottom': return { x: n.x + n.w / 2, y: n.y + n.h + labelH(n) };
    case 'left': return { x: n.x, y: n.y + n.h / 2 };
    default: return { x: n.x + n.w, y: n.y + n.h / 2 };
  }
}

function freePoint(n, side, dy) {
  const d = SHAPES[n.type], y = n.y + Math.max(0, Math.min(n.h, dy));
  if (d.anchorCenter) return { x: n.x + n.w / 2, y };
  return { x: side === 'left' ? n.x : n.x + n.w, y };
}

const isFree = (n, end) => end.dy != null && SHAPES[n.type] && SHAPES[n.type].freeAnchor;

function autoSides(A, B) {
  const ca = nodeCenter(A), cb = nodeCenter(B);
  const ba = nodeBounds(A), bb = nodeBounds(B);
  const hGap = Math.max(bb.x - (ba.x + ba.w), ba.x - (bb.x + bb.w));
  const vGap = Math.max(bb.y - (ba.y + ba.h), ba.y - (bb.y + bb.h));
  const horiz = (hGap > 0 || vGap > 0) ? hGap >= vGap : Math.abs(cb.x - ca.x) >= Math.abs(cb.y - ca.y);
  if (horiz) return cb.x >= ca.x ? ['right', 'left'] : ['left', 'right'];
  return cb.y >= ca.y ? ['bottom', 'top'] : ['top', 'bottom'];
}

const vsub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const vmove = (p, d, k) => ({ x: p.x + d.x * k, y: p.y + d.y * k });
function vunit(v, fb) { const l = Math.hypot(v.x, v.y); return l < 1e-6 ? fb : { x: v.x / l, y: v.y / l }; }

function simplify(pts) {
  const out = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.5 && Math.abs(last.y - p.y) < 0.5) continue;
    out.push(p);
  }
  for (let i = out.length - 2; i >= 1; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
    if (Math.abs(cross) < 0.5 && dot > 0) out.splice(i, 1);
  }
  return out.length >= 2 ? out : [pts[0], pts[pts.length - 1]];
}

function orthoRoute(p1, d1, p2, d2) {
  const S = 20;
  const a = vmove(p1, d1, S), b = vmove(p2, d2, S);
  const h1 = d1.x !== 0, h2 = d2.x !== 0;
  let mid;
  if (h1 && h2) { const mx = (a.x + b.x) / 2; mid = [{ x: mx, y: a.y }, { x: mx, y: b.y }]; }
  else if (!h1 && !h2) { const my = (a.y + b.y) / 2; mid = [{ x: a.x, y: my }, { x: b.x, y: my }]; }
  else if (h1) mid = [{ x: b.x, y: a.y }];
  else mid = [{ x: a.x, y: b.y }];
  return simplify([p1, a, ...mid, b, p2]);
}

function sampleBezier(c, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, m = 1 - t;
    pts.push({
      x: m * m * m * c[0].x + 3 * m * m * t * c[1].x + 3 * m * t * t * c[2].x + t * t * t * c[3].x,
      y: m * m * m * c[0].y + 3 * m * m * t * c[1].y + 3 * m * t * t * c[2].y + t * t * t * c[3].y,
    });
  }
  return pts;
}

function midAlong(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let half = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (half <= l && l > 0) { const t = half / l; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; }
    half -= l;
  }
  return pts[0];
}

function roundedPath(pts, r) {
  const P = p => `${f2(p.x)},${f2(p.y)}`;
  if (pts.length < 3) return 'M' + pts.map(P).join(' L');
  let d = 'M' + P(pts[0]);
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1], p = pts[i], p1 = pts[i + 1];
    const l0 = Math.hypot(p.x - p0.x, p.y - p0.y), l1 = Math.hypot(p1.x - p.x, p1.y - p.y);
    const rr = Math.min(r, l0 / 2, l1 / 2);
    if (rr < 0.5 || l0 === 0 || l1 === 0) { d += ' L' + P(p); continue; }
    const a = { x: p.x + (p0.x - p.x) / l0 * rr, y: p.y + (p0.y - p.y) / l0 * rr };
    const b = { x: p.x + (p1.x - p.x) / l1 * rr, y: p.y + (p1.y - p.y) / l1 * rr };
    d += ` L${P(a)} Q${P(p)} ${P(b)}`;
  }
  return d + ' L' + P(pts[pts.length - 1]);
}

function distToSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function distToPolyline(p, pts) {
  let m = Infinity;
  for (let i = 1; i < pts.length; i++) m = Math.min(m, distToSeg(p, pts[i - 1], pts[i]));
  return m;
}

const arrowSize = sw => 9 + sw * 2;
function shortenFor(type, sw) {
  const s = arrowSize(sw);
  switch (type) {
    case 'arrow': return sw;
    case 'triangle': return s * 1.2;
    case 'diamond': case 'odiamond': return s * 1.4;
    case 'circle': case 'ocircle': return s * 0.8;
    default: return 0;
  }
}

function edgeGeom(e, nm) {
  const A = nm.get(e.from.id), B = nm.get(e.to.id);
  if (!A || !B) return null;
  const st = e.style;
  const fa = isFree(A, e.from), fb = isFree(B, e.to);
  let [sa, sb] = autoSides(A, B);
  if (e.from.side && !fa) sa = e.from.side;
  if (e.to.side && !fb) sb = e.to.side;
  const ca = nodeCenter(A), cb = nodeCenter(B);
  let p1, p2;
  if (fa) {
    const tx = fb ? cb.x : sidePoint(B, sb).x;
    sa = tx >= ca.x ? 'right' : 'left';
    p1 = freePoint(A, sa, e.from.dy);
  } else p1 = sidePoint(A, sa);
  if (fb) { sb = p1.x >= cb.x ? 'right' : 'left'; p2 = freePoint(B, sb, e.to.dy); }
  else p2 = sidePoint(B, sb);

  const d1 = DIRS[sa], d2 = DIRS[sb];
  let pts, curve = null;
  if (st.routing === 'curved') {
    const k = Math.max(30, Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2.5);
    curve = [p1, vmove(p1, d1, k), vmove(p2, d2, k), p2];
    pts = sampleBezier(curve, 24);
  } else if (st.routing === 'straight') pts = [p1, p2];
  else pts = orthoRoute(p1, d1, p2, d2);

  const n = pts.length;
  const endDir = vunit(vsub(pts[n - 1], pts[n - 2]), { x: -d2.x, y: -d2.y });
  const startDir = vunit(vsub(pts[0], pts[1]), { x: -d1.x, y: -d1.y });
  const se = shortenFor(st.endArrow, st.strokeWidth), ss = shortenFor(st.startArrow, st.strokeWidth);
  let d;
  if (curve) {
    const c = curve.map(p => ({ ...p }));
    c[3] = vmove(c[3], endDir, -se);
    c[0] = vmove(c[0], startDir, -ss);
    d = `M${f2(c[0].x)},${f2(c[0].y)} C${f2(c[1].x)},${f2(c[1].y)} ${f2(c[2].x)},${f2(c[2].y)} ${f2(c[3].x)},${f2(c[3].y)}`;
  } else {
    const draw = pts.map(p => ({ ...p }));
    draw[n - 1] = vmove(draw[n - 1], endDir, -se);
    draw[0] = vmove(draw[0], startDir, -ss);
    d = roundedPath(draw, 8);
  }
  return { pts, d, start: pts[0], end: pts[n - 1], startDir, endDir, mid: midAlong(pts) };
}

function arrowSVG(type, tip, dir, st) {
  if (!type || type === 'none') return '';
  const sw = st.strokeWidth, s = arrowSize(sw), col = st.stroke, bg = '#ffffff';
  const nrm = { x: -dir.y, y: dir.x };
  const P = (back, side) => ({ x: tip.x - dir.x * back + nrm.x * side, y: tip.y - dir.y * back + nrm.y * side });
  const pt = p => `${f2(p.x)},${f2(p.y)}`;
  const line = d => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const shape = (pts, fill) => `<polygon points="${pts.map(pt).join(' ')}" fill="${fill}" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  const circ = (c, r, fill) => `<circle cx="${f2(c.x)}" cy="${f2(c.y)}" r="${f2(r)}" fill="${fill}" stroke="${col}" stroke-width="${sw}"/>`;
  const u = 7 + sw;
  const bar = back => line(`M${pt(P(back, -u))} L${pt(P(back, u))}`);
  const crow = () => line(`M${pt(P(0, u))} L${pt(P(u * 1.6, 0))} L${pt(P(0, -u))}`);
  switch (type) {
    case 'arrow': return shape([tip, P(s, s * 0.4), P(s, -s * 0.4)], col);
    case 'open': return line(`M${pt(P(s, s * 0.45))} L${pt(tip)} L${pt(P(s, -s * 0.45))}`);
    case 'triangle': return shape([tip, P(s * 1.2, s * 0.55), P(s * 1.2, -s * 0.55)], bg);
    case 'diamond': return shape([tip, P(s * 0.7, s * 0.4), P(s * 1.4, 0), P(s * 0.7, -s * 0.4)], col);
    case 'odiamond': return shape([tip, P(s * 0.7, s * 0.4), P(s * 1.4, 0), P(s * 0.7, -s * 0.4)], bg);
    case 'circle': return circ(P(s * 0.4, 0), s * 0.4, col);
    case 'ocircle': return circ(P(s * 0.4, 0), s * 0.4, bg);
    case 'one': return bar(u);
    case 'onlyone': return bar(u) + bar(u * 1.7);
    case 'zeroone': return bar(u) + circ(P(u * 2.4, 0), u * 0.6, bg);
    case 'many': return crow();
    case 'onemany': return crow() + bar(u * 2);
    case 'zeromany': return crow() + circ(P(u * 2.4, 0), u * 0.6, bg);
    default: return '';
  }
}

function edgeLabelBox(e, g) {
  const st = e.style;
  const lines = wrapText(e.text, 180, st.fontSize);
  const w = Math.max(4, ...lines.map(l => measureText(l, st.fontSize))) + 10;
  const h = lines.length * st.fontSize * LH + 4;
  return { x: g.mid.x - w / 2, y: g.mid.y - h / 2, w, h };
}

function edgeSVG(e, g, hideText) {
  const st = e.style;
  let o = `<path d="${g.d}" fill="none" stroke="${st.stroke}" stroke-width="${st.strokeWidth}" stroke-linejoin="round"${dashAttr(st.dash, st.strokeWidth)}/>`;
  o += arrowSVG(st.endArrow, g.end, g.endDir, st) + arrowSVG(st.startArrow, g.start, g.startDir, st);
  if (e.text && !hideText) {
    const b = g.labelBox;
    o += `<rect x="${f2(b.x)}" y="${f2(b.y)}" width="${f2(b.w)}" height="${f2(b.h)}" rx="3" fill="#ffffff" fill-opacity="0.92"/>`;
    o += textSVG(e.text, { x: g.mid.x - 90, y: b.y + 2, w: 180, h: b.h - 4 }, { fontSize: st.fontSize, fontColor: st.fontColor, textAlign: 'center' }, { valign: 'top' });
  }
  return o;
}

function nodeSVG(n, hideText) {
  const d = SHAPES[n.type] || SHAPES.rect, s = n.style;
  let body = d.draw(n.w, n.h, s, hideText && d.customText ? Object.assign({}, n, { text: '' }) : n);
  if (!d.customText && n.text && !hideText) {
    if (d.labelBelow) body += textSVG(n.text, { x: -40, y: n.h + 4, w: n.w + 80, h: 0 }, s, { valign: 'top' });
    else {
      const box = d.textBox ? d.textBox(n.w, n.h) : { x: 6, y: 4, w: n.w - 12, h: n.h - 8 };
      body += textSVG(n.text, box, s, { align: d.align, valign: d.valign, bold: d.boldText });
    }
  }
  return `<g transform="translate(${f2(n.x)} ${f2(n.y)})"${s.shadow ? ' filter="url(#td-shadow)"' : ''}>${body}</g>`;
}

function renderScene(doc, opts = {}) {
  const nm = new Map(doc.nodes.map(n => [n.id, n]));
  const geoms = new Map();
  let out = '<defs><filter id="td-shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="1.5" dy="3" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.18"/></filter></defs>';
  for (const n of doc.nodes) out += nodeSVG(n, opts.hideTextId === n.id);
  for (const e of doc.edges) {
    const g = edgeGeom(e, nm);
    if (!g) continue;
    g.labelBox = e.text ? edgeLabelBox(e, g) : null;
    geoms.set(e.id, g);
    out += edgeSVG(e, g, opts.hideTextId === e.id);
  }
  return { svg: out, geoms, nm };
}

function previewSVG(type) {
  const d = SHAPES[type];
  if (type === 'text') {
    return `<svg viewBox="0 0 40 40"><text x="20" y="29" text-anchor="middle" font-family="${FONT}" font-size="26" font-weight="bold" fill="#334155">T</text></svg>`;
  }
  const size = d.preview || { w: d.w, h: d.h };
  const w = size.w, h = size.h, m = Math.max(w, h);
  const s = Object.assign({}, DEFAULT_STYLE, d.style, { shadow: false });
  s.strokeWidth = Math.max(1.5, m / 45);
  const n = { type, x: 0, y: 0, w, h, text: d.customText ? d.text : '', style: s };
  const pad = s.strokeWidth * 2 + 2, side = m + pad * 2;
  return `<svg viewBox="${f2(-(side - w) / 2)} ${f2(-(side - h) / 2)} ${f2(side)} ${f2(side)}">${d.draw(w, h, s, n)}</svg>`;
}
