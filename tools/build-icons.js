#!/usr/bin/env node
/*
 * Copies icon packs into src/icons and writes src/icons/manifest.js.
 *
 * Usage: node tools/build-icons.js <aws-dir> <azure-dir> <lobehub-icons-dir>
 *   aws-dir      extracted AWS "Icon package" zip (https://aws.amazon.com/architecture/icons/)
 *   azure-dir    extracted Azure_Public_Service_Icons zip (https://learn.microsoft.com/azure/architecture/icons/)
 *   lobehub-dir  package/icons folder of the npm package @lobehub/icons-static-svg (MIT)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const [awsDir, azureDir, lobeDir] = process.argv.slice(2);
if (!awsDir || !azureDir || !lobeDir) { console.error('usage: build-icons.js <aws-dir> <azure-dir> <lobehub-icons-dir>'); process.exit(1); }

const OUT = path.join(__dirname, '..', 'src', 'icons');
fs.rmSync(OUT, { recursive: true, force: true });

const slug = s => s.toLowerCase().replace(/\(|\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const words = s => s.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
const findDir = (root, re) => fs.readdirSync(root).map(n => path.join(root, n)).find(p => re.test(path.basename(p)) && fs.statSync(p).isDirectory());
function walk(dir, out = []) {
  for (const n of fs.readdirSync(dir)) {
    if (n === '__MACOSX' || n.startsWith('.')) continue;
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function copy(src, rel, transform) {
  const dest = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let svg = fs.readFileSync(src, 'utf8');
  if (/<script|foreignObject/i.test(svg)) throw new Error('unexpected active content in ' + src);
  if (transform) svg = transform(svg);
  fs.writeFileSync(dest, svg);
  return rel.split(path.sep).join('/');
}

const library = [];
const total = () => library.reduce((s, p) => s + p.categories.reduce((a, c) => a + c.icons.length, 0), 0);

/* ---------- AWS ---------- */
function awsPack(packName, rootRe, prefixRe, fileRe, sub) {
  const root = findDir(awsDir, rootRe);
  const cats = [];
  for (const catDir of fs.readdirSync(root).sort()) {
    const full = path.join(root, catDir);
    if (!fs.statSync(full).isDirectory()) continue;
    const name = words(catDir.replace(prefixRe, ''));
    const icons = [], seen = new Set();
    for (const f of walk(full).filter(p => fileRe.test(path.basename(p))).sort()) {
      const label = words(path.basename(f).replace(/^(Arch|Res)_/, '').replace(/_(16|32|48|64)(_Light)?\.svg$/, ''));
      if (seen.has(label)) continue;
      seen.add(label);
      icons.push([copy(f, path.join('aws', sub, slug(name), slug(label) + '.svg')), label]);
    }
    if (icons.length) cats.push({ name, icons });
  }
  library.push({ pack: packName, categories: cats });
}
awsPack('AWS', /^Architecture-Service-Icons/, /^Arch_/, /_64\.svg$/, 'services');
awsPack('AWS resources', /^Resource-Icons/, /^Res_/, /_48(_Light)?\.svg$/, 'resources');

// AWS group frames (used by container shapes in shapes.js)
const groupRoot = findDir(awsDir, /^Architecture-Group-Icons/);
for (const f of walk(groupRoot).filter(p => /_32\.svg$/.test(p))) {
  copy(f, path.join('aws', 'groups', slug(path.basename(f).replace(/_32\.svg$/, '')) + '.svg'));
}

/* ---------- Azure ---------- */
{
  const root = path.join(azureDir, 'Icons');
  const byFile = new Map();
  const dirs = fs.readdirSync(root).filter(d => fs.statSync(path.join(root, d)).isDirectory())
    .sort((a, b) => (a === 'new icons') - (b === 'new icons') || a.localeCompare(b)); // "new icons" last so dupes resolve to real categories
  const cats = [];
  for (const d of dirs) {
    const icons = [];
    for (const f of fs.readdirSync(path.join(root, d)).filter(n => n.endsWith('.svg')).sort()) {
      const label = words(f.replace(/^\d+-icon-service-/, '').replace(/\.svg$/, ''));
      if (byFile.has(label)) continue;
      byFile.set(label, true);
      icons.push([copy(path.join(root, d, f), path.join('azure', slug(d), slug(label) + '.svg')), label]);
    }
    const FIX = { 'Ai & Machine Learning': 'AI & Machine Learning', Iot: 'IoT', Devops: 'DevOps' };
    let name = d.replace(/\b[a-z]/g, c => c.toUpperCase()).replace(' + ', ' & ');
    name = FIX[name] || name;
    if (icons.length) cats.push({ name, icons });
  }
  library.push({ pack: 'Azure', categories: cats });
}

/* ---------- AI & LLM brands ---------- */
{
  const AI = [
    ['claude-color', 'Claude'], ['anthropic', 'Anthropic'], ['openai', 'ChatGPT / OpenAI'],
    ['gemini-color', 'Gemini'], ['copilot-color', 'Copilot'], ['mistral-color', 'Mistral AI'],
    ['meta-color', 'Llama / Meta'], ['deepseek-color', 'DeepSeek'], ['perplexity-color', 'Perplexity'],
    ['grok', 'Grok'], ['huggingface-color', 'Hugging Face'], ['langchain-color', 'LangChain'], ['ollama', 'Ollama'],
  ];
  // These files size themselves with "1em" and inline styles; give them a fixed intrinsic size instead.
  const fix = svg => svg.replace(/\s(height|width)="1em"/g, ' $1="64"').replace(/\sstyle="[^"]*"/, '');
  const icons = AI.map(([file, label]) => [copy(path.join(lobeDir, file + '.svg'), path.join('ai', slug(label) + '.svg'), fix), label]);
  library.push({ pack: 'AI & LLM', categories: [{ name: 'Models & platforms', icons }] });
}

const js = `'use strict';\n/* Generated by tools/build-icons.js — do not edit by hand. */\nconst ICON_LIBRARY = ${JSON.stringify(library)};\n`;
fs.writeFileSync(path.join(OUT, 'manifest.js'), js);
console.log(`wrote ${total()} icons in ${library.length} packs`);
