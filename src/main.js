const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createStructure } = require('./create.js');
const starters = require('./starters.js');

const stateFile = () => path.join(app.getPath('userData'), 'state.json');
let win;
let lastCreated;

function loadState() {
  const fresh = { templates: starters, active: 0, location: '', theme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light' };
  if (!fs.existsSync(stateFile())) return fresh;
  try {
    return { ...fresh, ...JSON.parse(fs.readFileSync(stateFile(), 'utf8')) };
  } catch {
    // Keep the unreadable file so the user's templates can still be recovered by hand.
    fs.renameSync(stateFile(), `${stateFile()}.damaged`);
    return fresh;
  }
}

// Write to a second file first, so a crash mid-write can't damage the saved templates.
function saveState(state) {
  fs.writeFileSync(`${stateFile()}.tmp`, JSON.stringify(state, null, 2));
  fs.renameSync(`${stateFile()}.tmp`, stateFile());
}

ipcMain.on('load', (event) => {
  const state = loadState();
  nativeTheme.themeSource = state.theme;
  event.returnValue = state;
});

ipcMain.handle('save', (_event, state) => {
  nativeTheme.themeSource = state.theme;
  saveState(state);
});

ipcMain.handle('choose-location', async (_event, current) => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Choose where to create the folders',
    defaultPath: current || app.getPath('documents'),
    properties: ['openDirectory', 'createDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('create', async (_event, job) => {
  try {
    const result = await createStructure(job, (target) => shell.trashItem(target));
    if (result.path) lastCreated = result.path;
    return result;
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('open-created', () => shell.openPath(lastCreated));

function createWindow() {
  win = new BrowserWindow({
    width: 1040,
    height: 750,
    minWidth: 760,
    minHeight: 520,
    show: false,
    title: `${app.getName()} ${app.getVersion()}`,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.on('page-title-updated', (event) => event.preventDefault()); // keep the version in the title bar
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'index.html'));
}

// macOS needs its menu for copy and paste; on Windows it would only be clutter.
if (process.platform !== 'darwin') Menu.setApplicationMenu(null);

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
