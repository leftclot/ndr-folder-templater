// Template rules, shared by the window (script tag), the main process and the tests.
// A template's folders are a flat outline: [{ name, depth }], where a row's
// parent is the nearest row above it with a smaller depth.

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

// Names must work on both Windows and macOS, so templates and folders can move between them.
function nameProblem(name) {
  if (!name.trim()) return 'Give this folder a name.';
  const bad = name.match(/[<>:"/\\|?*\x00-\x1f]/);
  if (bad) return `Folder names can't contain ${bad[0] < ' ' ? 'line breaks or tabs' : bad[0]}`;
  if (/^\s|[\s.]$/.test(name)) return "Folder names can't start with a space, or end with a space or full stop.";
  if (RESERVED.test(name)) return `Windows reserves the name ${name}. Use another.`;
  if (name.length > 200) return 'Shorten this name to 200 characters or fewer.';
  return null;
}

// Index just past the last descendant of row i.
function subtreeEnd(rows, i) {
  let end = i + 1;
  while (end < rows.length && rows[end].depth > rows[i].depth) end++;
  return end;
}

// Each row as an array of names from the top level down.
function toPaths(rows) {
  const trail = [];
  return rows.map(({ name, depth }) => {
    trail.length = depth;
    trail.push(name);
    return [...trail];
  });
}

// Returns { rowIndex: message } for every row that can't be created.
function findProblems(rows) {
  const problems = {};
  const seen = new Set();
  toPaths(rows).forEach((path, i) => {
    const key = path.join('/').normalize('NFC').toLowerCase();
    const problem = nameProblem(rows[i].name);
    if (problem) problems[i] = problem;
    else if (seen.has(key)) problems[i] = `There is already a folder called ${rows[i].name} here.`;
    seen.add(key);
  });
  return problems;
}

if (typeof module !== 'undefined') module.exports = { nameProblem, subtreeEnd, toPaths, findProblems };
