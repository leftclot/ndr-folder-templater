const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { nameProblem, subtreeEnd, findProblems } = require('../src/template.js');
const { createStructure } = require('../src/create.js');
const starters = require('../src/starters.js');

const noBin = () => assert.fail('must not touch the bin');
const create = (location, name, rows, ifExists, bin = noBin) => createStructure({ location, name, rows, ifExists }, bin);
const row = (name, depth = 0) => ({ name, depth });
const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'folder-templater-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  return dir;
};

test('creates nested folders', async (t) => {
  const dir = tmp(t);
  const { path: root } = await create(dir, 'Job', [row('A'), row('B', 1), row('C', 2), row('D', 1), row('E')]);
  assert.deepEqual(fs.readdirSync(root, { recursive: true }).sort(),
    ['A', 'A/B', 'A/B/C', 'A/D', 'E'].map(path.normalize).sort());
});

test('every starter template can be created', async (t) => {
  const dir = tmp(t);
  for (const s of starters) {
    const { path: root } = await create(dir, s.name, s.rows);
    assert.equal(fs.readdirSync(root, { recursive: true }).length, s.rows.length);
  }
});

test('asks before touching an existing folder', async (t) => {
  const dir = tmp(t);
  fs.mkdirSync(path.join(dir, 'Job'));
  assert.deepEqual(await create(dir, 'Job', [row('A')]), { exists: ['Job'] });
  assert.deepEqual(fs.readdirSync(path.join(dir, 'Job')), []);
});

test('extend leaves existing folders alone and uses the next free number', async (t) => {
  const dir = tmp(t);
  fs.mkdirSync(path.join(dir, 'Job'));
  fs.writeFileSync(path.join(dir, 'Job', 'keep.txt'), 'x');
  assert.equal((await create(dir, 'Job', [row('A')], 'extend')).name, 'Job_1');
  assert.equal((await create(dir, 'Job', [row('A')], 'extend')).name, 'Job_2');
  assert.deepEqual(fs.readdirSync(path.join(dir, 'Job')), ['keep.txt']);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'Job_2')), ['A']);
});

test('overwrite moves the old folder to the bin, then creates a new one', async (t) => {
  const dir = tmp(t);
  const bin = path.join(tmp(t), 'binned');
  fs.mkdirSync(path.join(dir, 'Job'));
  fs.writeFileSync(path.join(dir, 'Job', 'old.txt'), 'x');
  await create(dir, 'Job', [row('A')], 'overwrite', async (target) => fs.renameSync(target, bin));
  assert.deepEqual(fs.readdirSync(path.join(dir, 'Job')), ['A']);
  assert.deepEqual(fs.readdirSync(bin), ['old.txt']);
});

test('overwrite changes nothing if the bin refuses or a name is invalid', async (t) => {
  const dir = tmp(t);
  fs.mkdirSync(path.join(dir, 'Job'));
  fs.writeFileSync(path.join(dir, 'Job', 'old.txt'), 'x');
  await assert.rejects(create(dir, 'Job', [row('A')], 'overwrite', async () => { throw new Error('in use'); }), /nothing new was created/);
  await assert.rejects(create(dir, 'Job', [row('a:b')], 'overwrite'));
  assert.deepEqual(fs.readdirSync(path.join(dir, 'Job')), ['old.txt']);
});

test('subfolders only: each clashing folder gets its own extension', async (t) => {
  const dir = tmp(t);
  fs.mkdirSync(path.join(dir, 'A'));
  fs.writeFileSync(path.join(dir, 'A', 'keep.txt'), 'x');
  const rows = [row('A'), row('x', 1), row('A_1'), row('B')];
  assert.deepEqual(await create(dir, null, rows), { exists: ['A'] });
  assert.deepEqual(await create(dir, null, rows, 'extend'), { path: dir });
  assert.deepEqual(fs.readdirSync(dir).sort(), ['A', 'A_1', 'A_2', 'B']);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'A')), ['keep.txt']);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'A_2')), ['x']);
});

test('subfolders only: overwrite bins the clashing folders and nothing else', async (t) => {
  const dir = tmp(t);
  for (const n of ['A', 'B', 'Other']) fs.mkdirSync(path.join(dir, n));
  const binned = [];
  await create(dir, null, [row('A'), row('x', 1), row('B'), row('C')], 'overwrite', async (target) => {
    binned.push(path.basename(target));
    fs.rmdirSync(target);
  });
  assert.deepEqual(binned, ['A', 'B']);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['A', 'B', 'C', 'Other']);
});

test('creates nothing when any name is invalid or escapes the location', async (t) => {
  const dir = tmp(t);
  for (const bad of ['..', '../x', 'a/b', 'a\\b', '']) {
    await assert.rejects(create(dir, bad, []));
    await assert.rejects(create(dir, 'Job', [row('ok'), row(bad)]));
  }
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('reports a missing location', async (t) => {
  await assert.rejects(create(path.join(tmp(t), 'gone'), 'Job', []), /isn't available/);
  await assert.rejects(create(__filename, 'Job', []), /isn't available/);
  await assert.rejects(create('relative', 'Job', []), /isn't available/);
});

test('name rules cover Windows and macOS', () => {
  for (const bad of ['a:b', 'what?', 'CON', 'nul.txt', 'end.', 'end ', ' start', 'x'.repeat(201)]) assert.ok(nameProblem(bad), bad);
  for (const good of ['01 Footage', 'Café', '한국어', 'v1.2', '.config', 'Console']) assert.equal(nameProblem(good), null, good);
});

test('duplicates are per parent and ignore case', () => {
  assert.deepEqual(Object.keys(findProblems([row('A'), row('x', 1), row('B'), row('x', 1), row('X', 1)])), ['4']);
});

test('subtreeEnd covers all descendants', () => {
  const rows = [row('A'), row('B', 1), row('C', 2), row('D')];
  assert.equal(subtreeEnd(rows, 0), 3);
  assert.equal(subtreeEnd(rows, 3), 4);
});
