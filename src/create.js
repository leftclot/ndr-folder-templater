const fs = require('node:fs');
const path = require('node:path');
const { toPaths, findProblems } = require('./template.js');

// Creates the template's folders inside location/name, or straight into location if name is null.
// If any top-level folder already exists, nothing changes unless ifExists says what to do:
// 'overwrite' passes the existing ones to moveToBin first, 'extend' adds _1 to the new ones' names.
// Returns { path, name }, or { exists: [names] } when the user has to choose.
async function createStructure({ location, name, rows, ifExists }, moveToBin) {
  const tree = name === null
    ? rows.map((row) => ({ ...row }))
    : [{ name, depth: 0 }, ...rows.map((row) => ({ ...row, depth: row.depth + 1 }))];
  const problem = Object.values(findProblems(tree))[0];
  if (problem) throw new Error(problem);
  if (!path.isAbsolute(location) || !fs.statSync(location, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error("That location isn't available. Check the path, or click Location to choose a folder.");
  }

  const topLevel = tree.filter((row) => row.depth === 0);
  const existing = topLevel.filter((row) => fs.existsSync(path.join(location, row.name)));
  if (existing.length && !ifExists) return { exists: existing.map((row) => row.name) };

  if (ifExists === 'extend') {
    const used = new Set(topLevel.map((row) => row.name.toLowerCase()));
    const taken = (n) => used.has(n.toLowerCase()) || fs.existsSync(path.join(location, n));
    for (const row of existing) {
      let n = 1;
      while (taken(`${row.name}_${n}`)) n++;
      row.name = `${row.name}_${n}`;
      used.add(row.name.toLowerCase());
    }
  } else {
    for (const [i, row] of existing.entries()) {
      try {
        await moveToBin(path.join(location, row.name));
      } catch {
        const moved = i ? ` ${i} of the others already moved to the Recycle Bin or Trash.` : '';
        throw new Error(`Couldn't replace ${row.name}, so nothing new was created.${moved} Close any files that are open in it and try again. Some network and USB drives don't allow this.`);
      }
    }
  }

  try {
    for (const parts of toPaths(tree)) fs.mkdirSync(path.join(location, ...parts));
  } catch (err) {
    if (err.code === 'EACCES' || err.code === 'EPERM') {
      throw new Error("You don't have permission to create folders there. Choose another location.");
    }
    throw new Error(`Couldn't finish creating the folders: ${err.message}`);
  }
  return name === null ? { path: location } : { path: path.join(location, tree[0].name), name: tree[0].name };
}

module.exports = { createStructure };
