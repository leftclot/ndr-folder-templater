// Drives the packaged app like a user would. Run after `npm run dist`.
// Uses temporary folders, so it never touches your own templates.
const { _electron } = require('playwright-core');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const executablePath = path.join(__dirname, '../dist', process.platform === 'darwin'
  ? 'mac-universal/ndr Folder Templater.app/Contents/MacOS/ndr Folder Templater'
  : 'win-unpacked/ndr Folder Templater.exe');

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'folder-templater-'));
  const out = path.join(temp, 'out');
  fs.mkdirSync(out);
  const launch = () => _electron.launch({ executablePath, args: [`--user-data-dir=${path.join(temp, 'data')}`] });

  let app = await launch();
  let win = await app.firstWindow();
  const title = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
  assert.equal(title, `ndr Folder Templater ${require('../package.json').version}`);
  const errors = [];
  win.on('pageerror', (e) => errors.push(String(e)));
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, out);
  const status = (text) => win.locator('#status', { hasText: text }).waitFor({ timeout: 5000 });
  const rows = win.locator('#rows input');

  // Create
  await win.click('#create');
  await status('Name the new folder');
  await win.fill('#job-name', 'Smith wedding');
  await win.click('#create');
  await status('Choose a location');
  await win.fill('#location', `"${out}"`); // pasted from "Copy as path"
  await win.fill('#job-name', 'Pasted');
  await win.click('#create');
  await status('Created Pasted');
  await win.fill('#location', path.join(out, 'missing'));
  await win.click('#create');
  await status("isn't available");
  await win.click('#choose-location');
  await win.waitForFunction((dir) => document.getElementById('location').value === dir, out);
  await win.fill('#job-name', 'Smith wedding');
  await win.click('#create');
  await status('Created Smith wedding.');
  assert(fs.existsSync(path.join(out, 'Smith wedding/01 Footage/Drone')));

  // The same name again: Cancel, then extension, then overwrite
  const popup = win.locator('#exists');
  const marker = path.join(out, 'Smith wedding/mine.txt');
  fs.writeFileSync(marker, 'x');
  await win.click('#create');
  await popup.getByRole('button', { name: 'Cancel' }).click();
  await popup.waitFor({ state: 'hidden' });
  assert(!fs.existsSync(path.join(out, 'Smith wedding_1')));
  await win.click('#create');
  await popup.getByRole('button', { name: 'extension' }).click();
  await status('Created Smith wedding_1.');
  assert(fs.existsSync(marker));
  if (!process.env.CI) {
    // Only build machines use the real Recycle Bin or Trash
    await app.evaluate(({ shell }, bin) => {
      shell.trashItem = async (target) => process.getBuiltinModule('node:fs').renameSync(target, bin);
    }, path.join(temp, 'bin'));
  }
  await win.click('#create');
  await popup.getByRole('button', { name: 'Overwrite' }).click();
  await status('Replaced folders are in the');
  assert(!fs.existsSync(marker));
  assert(fs.existsSync(path.join(out, 'Smith wedding/01 Footage/Drone')));

  // The heading follows the folder name; the tab keeps the template name
  assert.equal(await win.innerText('#preview-name'), 'Smith wedding');
  assert.equal(await win.getByRole('tab', { selected: true }).innerText(), 'Video project');
  await win.fill('#job-name', '');
  assert.equal(await win.innerText('#preview-name'), 'Video project');

  // Subfolders only, with no folder name, straight into the location
  await win.click('#create-subfolders');
  await status('Created 13 folders.');
  assert(fs.existsSync(path.join(out, '01 Footage/Drone')));
  await win.click('#create-subfolders');
  await win.locator('#exists-title', { hasText: '5 folders already exist' }).waitFor();
  await popup.getByRole('button', { name: 'extension' }).click();
  await status('Created 13 folders.');
  assert(fs.existsSync(path.join(out, '05 Exports_1/Final')));

  // Edit rows by keyboard
  await rows.nth(3).focus();
  await win.keyboard.press('Enter');
  await win.keyboard.type('Gimbal');
  await win.keyboard.press('Tab');
  assert.equal(await win.locator('.row').nth(4).locator('.guide').count(), 2);
  await win.keyboard.press('Enter');
  await win.keyboard.type('a:b');
  await win.fill('#job-name', 'Second job');
  await win.click('#create');
  await status('Fix the marked');
  await rows.nth(5).fill('');
  await win.keyboard.press('Backspace');
  assert.equal(await rows.count(), 14);

  // Remove and undo
  await win.locator('.row').first().hover();
  await win.locator('.row').first().getByText('Remove').click();
  await status('Removed 01 Footage and 4 folders inside it');
  await win.click('text=Undo');
  assert.equal(await rows.count(), 14);

  // A duplicate can be changed without changing the original
  await win.click('#duplicate-template');
  await win.keyboard.press('Escape');
  assert.equal(await win.getByRole('tab', { selected: true }).innerText(), 'Video project copy');
  await rows.first().fill('Changed');
  await win.getByRole('tab', { name: 'Video project', exact: true }).click();
  assert.equal(await rows.first().inputValue(), '01 Footage');
  assert.equal(await rows.count(), 14);

  // Templates and theme survive a restart
  await win.click('#new-template');
  await win.keyboard.type('Podcast');
  await win.keyboard.press('Enter');
  const theme = await win.getAttribute('html', 'data-theme');
  await win.click('#theme');
  assert.notEqual(await win.getAttribute('html', 'data-theme'), theme);
  assert.deepEqual(errors, []);
  await app.close();

  app = await launch();
  win = await app.firstWindow();
  assert.equal(await win.getByRole('tab', { selected: true }).innerText(), 'Podcast');
  assert.notEqual(await win.getAttribute('html', 'data-theme'), theme);
  await app.close();

  fs.rmSync(temp, { recursive: true });
  console.log('App check passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
