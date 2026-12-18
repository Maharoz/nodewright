'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fss = require('fs');

let win = null;
let dirty = false;
let forceClose = false;

const DIAGRAM_FILTERS = [
  { name: 'Nodewright Diagram', extensions: ['tdiag'] },
  { name: 'JSON', extensions: ['json'] },
];

function initialFileArg(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  return args.find(a => /\.(tdiag|json)$/i.test(a) && fss.existsSync(a)) || null;
}

function send(action) {
  if (win && !win.isDestroyed()) win.webContents.send('menu', action);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: '#f1f5f9',
    title: 'Nodewright',
    icon: path.join(__dirname, 'src', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  // Never navigate away from the editor (e.g. when a file is dropped on the window).
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.on('close', async e => {
    if (!dirty || forceClose) return;
    e.preventDefault();
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      message: 'Do you want to save changes to your diagram?',
      detail: "Your changes will be lost if you don't save them.",
    });
    if (response === 0) send('save-and-close');
    else if (response === 1) { forceClose = true; win.close(); }
  });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  const noReg = { registerAccelerator: false }; // shortcut handled in the renderer so text fields keep native behaviour
  const m = (label, action, accelerator, extra = {}) => ({ label, accelerator, click: () => send(action), ...extra });
  const sep = { type: 'separator' };
  const template = [
    {
      label: 'File',
      submenu: [
        m('New', 'new', 'CmdOrCtrl+N'),
        {
          label: 'New from Template',
          submenu: [
            m('Flowchart', 'template:flowchart'),
            m('Cloud Architecture', 'template:architecture'),
            m('AWS Web App', 'template:aws'),
            m('Azure Web App', 'template:azure'),
            m('LLM App (Claude + ChatGPT)', 'template:llm'),
            m('Sequence Diagram', 'template:sequence'),
            m('Database Schema (ER)', 'template:er'),
            m('UML Class Diagram', 'template:uml'),
          ],
        },
        sep,
        m('Open…', 'open', 'CmdOrCtrl+O'),
        m('Save', 'save', 'CmdOrCtrl+S'),
        m('Save As…', 'saveAs', 'CmdOrCtrl+Shift+S'),
        sep,
        m('Export as PNG…', 'exportPng', 'CmdOrCtrl+E'),
        m('Export as SVG…', 'exportSvg', 'CmdOrCtrl+Shift+E'),
        sep,
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        m('Undo', 'undo', 'CmdOrCtrl+Z', noReg),
        m('Redo', 'redo', 'CmdOrCtrl+Y', noReg),
        sep,
        m('Cut', 'cut', 'CmdOrCtrl+X', noReg),
        m('Copy', 'copy', 'CmdOrCtrl+C', noReg),
        m('Paste', 'paste', 'CmdOrCtrl+V', noReg),
        m('Duplicate', 'duplicate', 'CmdOrCtrl+D', noReg),
        m('Delete', 'delete', 'Delete', noReg),
        sep,
        m('Select All', 'selectAll', 'CmdOrCtrl+A', noReg),
        m('Edit Text', 'editText', 'F2', noReg),
      ],
    },
    {
      label: 'Arrange',
      submenu: [
        m('Bring to Front', 'front', 'CmdOrCtrl+]', noReg),
        m('Send to Back', 'back', 'CmdOrCtrl+[', noReg),
        sep,
        m('Align Left', 'alignLeft'),
        m('Align Center', 'alignCenter'),
        m('Align Right', 'alignRight'),
        m('Align Top', 'alignTop'),
        m('Align Middle', 'alignMiddle'),
        m('Align Bottom', 'alignBottom'),
        sep,
        m('Distribute Horizontally', 'distH'),
        m('Distribute Vertically', 'distV'),
        sep,
        m('Reverse Connector Direction', 'reverse'),
      ],
    },
    {
      label: 'View',
      submenu: [
        m('Zoom In', 'zoomIn', 'CmdOrCtrl+=', noReg),
        m('Zoom Out', 'zoomOut', 'CmdOrCtrl+-', noReg),
        m('Actual Size', 'zoomReset', 'CmdOrCtrl+0', noReg),
        m('Fit to Window', 'fit', 'Shift+1', noReg),
        sep,
        m('Toggle Grid', 'toggleGrid'),
        m('Toggle Snap to Grid', 'toggleSnap'),
        sep,
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        m('Keyboard Shortcuts', 'shortcuts', 'F1'),
        {
          label: 'About',
          click: () => dialog.showMessageBox(win, {
            title: 'About',
            message: 'Nodewright',
            detail: `Version ${app.getVersion()}\nCraft flowcharts, UML, architecture, ER and sequence diagrams.`,
          }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle('dialog:open', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: DIAGRAM_FILTERS });
  if (r.canceled || !r.filePaths.length) return null;
  const filePath = r.filePaths[0];
  return { filePath, content: await fs.readFile(filePath, 'utf8') };
});

ipcMain.handle('file:read', async (_e, filePath) => {
  try { return await fs.readFile(filePath, 'utf8'); } catch { return null; }
});

ipcMain.handle('file:save', async (_e, { filePath, content, defaultName }) => {
  let target = filePath;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { defaultPath: defaultName || 'diagram.tdiag', filters: DIAGRAM_FILTERS });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  await fs.writeFile(target, content, 'utf8');
  return target;
});

ipcMain.handle('file:export', async (_e, { defaultName, filters, data }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: defaultName, filters });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, typeof data === 'string' ? data : Buffer.from(data));
  return r.filePath;
});

const ICONS_DIR = path.join(__dirname, 'src', 'icons');
const IMAGE_TYPES = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

// Bundled icon as a data: URI, so exported SVG/PNG files are self-contained.
ipcMain.handle('icon:read', async (_e, rel) => {
  const full = path.resolve(ICONS_DIR, String(rel).replace(/^icons[\\/]/, ''));
  if (!full.startsWith(ICONS_DIR + path.sep) || !/\.svg$/i.test(full)) return null;
  try { return 'data:image/svg+xml;base64,' + (await fs.readFile(full)).toString('base64'); } catch { return null; }
});

// User picks their own icon image(s); returned as data: URIs stored inside the diagram.
ipcMain.handle('icon:import', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Import icons',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Images', extensions: ['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp'] }],
  });
  if (r.canceled) return [];
  const out = [];
  for (const p of r.filePaths) {
    const type = IMAGE_TYPES[path.extname(p).toLowerCase()];
    const buf = await fs.readFile(p);
    if (!type || buf.length > 4 * 1024 * 1024) continue;
    out.push({ name: path.basename(p, path.extname(p)), dataUrl: `data:${type};base64,${buf.toString('base64')}` });
  }
  return out;
});

ipcMain.handle('app:initial-file', () => initialFileArg(process.argv));
ipcMain.on('app:dirty', (_e, value) => { dirty = !!value; });
ipcMain.on('app:close', () => { forceClose = true; if (win) win.close(); });

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
