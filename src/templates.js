'use strict';
/* Starter diagrams. Depend on shapes.js globals. */

const TEMPLATES = [
  ['flowchart', 'Flowchart'],
  ['architecture', 'Cloud architecture'],
  ['aws', 'AWS web app'],
  ['azure', 'Azure web app'],
  ['llm', 'LLM app (Claude + ChatGPT)'],
  ['sequence', 'Sequence diagram'],
  ['er', 'Database schema'],
  ['uml', 'UML class diagram'],
];

function buildTemplate(name) {
  const nodes = [], edges = [];
  let c = 0;
  const id = p => p + (++c) + Math.random().toString(36).slice(2, 7);
  const N = (type, x, y, text, o = {}) => {
    const d = SHAPES[type];
    const n = {
      id: id('n'), type, x, y, w: o.w || d.w, h: o.h || d.h,
      text: text != null ? text : d.text,
      style: Object.assign({}, DEFAULT_STYLE, d.style, o.preset != null ? PRESETS[o.preset] : {}, o.style || {}),
    };
    if (o.icon) n.icon = o.icon;
    nodes.push(n);
    return n.id;
  };
  const I = (icon, x, y, label) => N('icon', x, y, label, { icon: 'icons/' + icon + '.svg' });
  const AWS = 'aws/services/', AZ = 'azure/';
  const E = (a, b, text = '', o = {}) => {
    edges.push({
      id: id('e'),
      from: Object.assign({ id: a, side: null }, o.from),
      to: Object.assign({ id: b, side: null }, o.to),
      text,
      style: Object.assign({}, EDGE_DEFAULT, o.style || {}),
    });
  };

  switch (name) {
    case 'flowchart': {
      const s = N('fc-terminator', 240, 40, 'Start', { preset: 2 });
      const i = N('fc-data', 225, 130, 'Receive order', { w: 150 });
      const d = N('fc-decision', 240, 230, 'In stock?', { preset: 3 });
      const p = N('fc-process', 230, 360, 'Charge payment', { preset: 1, w: 140 });
      const db = N('fc-database', 255, 460, 'Orders DB');
      const e = N('fc-terminator', 240, 590, 'End', { preset: 2 });
      const r = N('fc-process', 440, 240, 'Notify customer', { preset: 4, w: 140 });
      E(s, i); E(i, d); E(d, p, 'Yes'); E(d, r, 'No'); E(p, db); E(db, e);
      E(r, e, '', { from: { side: 'bottom' }, to: { side: 'right' } });
      break;
    }
    case 'architecture': {
      N('region', 200, 40, 'VPC · production', { w: 560, h: 420 });
      const u = N('net-user', 60, 200, 'Users');
      const lb = N('net-lb', 260, 200, 'Load balancer');
      const a1 = N('net-server', 430, 100, 'API server 1');
      const a2 = N('net-server', 430, 300, 'API server 2');
      const db = N('net-database', 640, 100, 'PostgreSQL');
      const ca = N('net-cache', 640, 300, 'Redis cache');
      E(u, lb, 'HTTPS'); E(lb, a1); E(lb, a2); E(a1, db); E(a2, db);
      E(a1, ca, '', { style: { dash: 'dashed' } }); E(a2, ca, '', { style: { dash: 'dashed' } });
      break;
    }
    case 'aws': {
      N('aws-cloud', 40, 20, 'AWS Cloud', { w: 900, h: 480 });
      N('aws-region', 200, 60, 'Region · us-east-1', { w: 720, h: 420 });
      N('aws-vpc', 230, 110, 'VPC', { w: 660, h: 350 });
      N('aws-public-subnet', 260, 160, 'Public subnet', { w: 220, h: 270 });
      N('aws-private-subnet', 510, 160, 'Private subnet', { w: 350, h: 270 });
      const u = N('net-user', -110, 250, 'Users');
      const cf = I(AWS + 'networking-content-delivery/amazon-cloudfront', 90, 250, 'CloudFront');
      const s3 = I(AWS + 'storage/amazon-simple-storage-service', 90, 390, 'S3 assets');
      const alb = I(AWS + 'networking-content-delivery/elastic-load-balancing', 342, 260, 'Load balancer');
      const ecs = I(AWS + 'containers/amazon-elastic-container-service', 570, 260, 'ECS service');
      const rds = I(AWS + 'databases/amazon-rds', 760, 260, 'RDS');
      E(u, cf, 'HTTPS'); E(cf, alb); E(cf, s3, 'static', { style: { dash: 'dashed' } }); E(alb, ecs); E(ecs, rds, 'SQL');
      break;
    }
    case 'azure': {
      N('az-subscription', 40, 20, 'Subscription · Production', { w: 860, h: 440 });
      N('az-resource-group', 70, 70, 'rg-webapp-prod', { w: 800, h: 360 });
      N('az-vnet', 300, 110, 'vnet-webapp', { w: 540, h: 290 });
      const u = N('net-user', -110, 220, 'Users');
      const fd = I(AZ + 'networking/front-door-and-cdn-profiles', 140, 220, 'Front Door');
      const app = I(AZ + 'app-services/app-services', 380, 180, 'App Service');
      const fn = I(AZ + 'compute/function-apps', 380, 310, 'Function App');
      const sql = I(AZ + 'databases/sql-database', 580, 180, 'Azure SQL');
      const st = I(AZ + 'storage/storage-accounts', 580, 310, 'Storage');
      const kv = I(AZ + 'security/key-vaults', 750, 240, 'Key Vault');
      E(u, fd, 'HTTPS'); E(fd, app); E(app, sql); E(app, fn, 'queue', { style: { dash: 'dashed' } }); E(fn, st);
      E(app, kv, '', { style: { dash: 'dotted', endArrow: 'open' } });
      break;
    }
    case 'llm': {
      N('group', 740, 40, 'LLM providers', { w: 200, h: 360 });
      const u = N('net-user', 20, 188, 'User');
      const ui = N('rounded', 140, 190, 'Chat UI', { preset: 1, w: 130, h: 56 });
      const api = N('rounded', 340, 190, 'API / orchestrator', { preset: 5, w: 150, h: 56 });
      const rt = N('fc-decision', 560, 178, 'Model router', { preset: 3, w: 120, h: 80 });
      const cl = I('ai/claude', 812, 90, 'Claude');
      const gpt = I('ai/chatgpt-openai', 812, 270, 'ChatGPT');
      const vdb = N('cylinder', 370, 330, 'Vector DB (RAG)', { preset: 6, w: 90, h: 80 });
      const lc = I('ai/langchain', 387, 50, 'LangChain');
      E(u, ui); E(ui, api, 'prompt'); E(api, rt); E(rt, cl, 'Anthropic API'); E(rt, gpt, 'OpenAI API');
      E(api, vdb, 'retrieve', { style: { startArrow: 'arrow' } }); E(lc, api, '', { style: { dash: 'dashed', endArrow: 'none' } });
      break;
    }
    case 'sequence': {
      const cl = N('uml-lifeline', 60, 40, ':Client', { h: 400, preset: 1 });
      const ap = N('uml-lifeline', 280, 40, ':API', { h: 400, preset: 1 });
      const db = N('uml-lifeline', 500, 40, ':Database', { h: 400, preset: 1 });
      const msg = (a, b, dy, text, reply) => E(a, b, text, {
        from: { dy }, to: { dy },
        style: { routing: 'straight', dash: reply ? 'dashed' : 'solid', endArrow: reply ? 'open' : 'arrow' },
      });
      msg(cl, ap, 100, 'POST /login'); msg(ap, db, 140, 'SELECT user'); msg(db, ap, 180, 'user row', true); msg(ap, cl, 220, '200 OK + token', true);
      N('uml-frame', 30, 290, 'opt\n[token expired]', { w: 360, h: 130 });
      msg(cl, ap, 300, 'POST /refresh'); msg(ap, cl, 340, 'new token', true);
      break;
    }
    case 'er': {
      const u = N('er-table', 40, 60, 'users\n--\nPK  id: int\nemail: varchar(255)\nname: varchar(100)\ncreated_at: timestamp');
      const o = N('er-table', 340, 60, 'orders\n--\nPK  id: int\nFK  user_id: int\nstatus: varchar(20)\ntotal: decimal(10,2)');
      const i = N('er-table', 340, 300, 'order_items\n--\nPK  id: int\nFK  order_id: int\nFK  product_id: int\nquantity: int');
      const p = N('er-table', 640, 300, 'products\n--\nPK  id: int\nsku: varchar(32)\nname: varchar(100)\nprice: decimal(10,2)');
      E(u, o, 'places', { style: { startArrow: 'onlyone', endArrow: 'zeromany' } });
      E(o, i, 'contains', { style: { startArrow: 'onlyone', endArrow: 'onemany' } });
      E(p, i, '', { style: { startArrow: 'onlyone', endArrow: 'zeromany' } });
      break;
    }
    case 'uml': {
      const an = N('uml-class', 260, 40, '«abstract»\nAnimal\n--\n# name: string\n# age: int\n--\n+ speak(): string\n+ move(): void', { w: 200 });
      const dog = N('uml-class', 120, 320, 'Dog\n--\n- breed: string\n--\n+ speak(): string\n+ fetch(): void', { w: 180 });
      const cat = N('uml-class', 400, 320, 'Cat\n--\n- indoor: bool\n--\n+ speak(): string', { w: 180 });
      const ow = N('uml-class', 640, 57, 'Owner\n--\n- name: string\n--\n+ adopt(a: Animal): void', { w: 210 });
      const note = N('uml-note', 655, 300, 'An animal has at most one owner.', { w: 180, h: 70 });
      E(dog, an, '', { style: { endArrow: 'triangle' } });
      E(cat, an, '', { style: { endArrow: 'triangle' } });
      E(ow, an, 'owns  0..*', { style: { startArrow: 'odiamond', endArrow: 'open' } });
      E(note, ow, '', { style: { dash: 'dashed', endArrow: 'none' } });
      break;
    }
    default: break;
  }
  for (const n of nodes) if (SHAPES[n.type].autoHeight) n.h = Math.max(n.h, Math.ceil(compartHeight(n)));
  return { nodes, edges };
}
