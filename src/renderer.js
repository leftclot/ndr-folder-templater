const $ = (id) => document.getElementById(id);
const FOLDER_ICON = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M1 14V2.5Q1 1 2.5 1H7l2 2.5h8.5Q19 3.5 19 5v9q0 1-1 1H2q-1 0-1-1Z"/></svg>';

const state = api.load();
let showBlankNames = false; // blank rows only count as mistakes once the user tries to create

const template = () => state.templates[state.active];
const count = (n) => `${n} folder${n === 1 ? '' : 's'}`;

function save() {
  api.save(state).catch(() => setStatus("Couldn't save your templates. Check that your disk isn't full."));
}

// Any later change makes an old Undo unsafe, so it also clears the status message.
function changed() {
  setStatus('');
  save();
}

function setStatus(message, actionLabel, action) {
  $('status').replaceChildren();
  if (!message) return;
  const p = document.createElement('p');
  p.textContent = message;
  $('status').append(p);
  if (action) $('status').append(plainButton(actionLabel, action));
}

function plainButton(label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plain';
  button.textContent = label;
  button.onclick = onClick;
  return button;
}

function removeWithUndo(message, remove) {
  const before = JSON.stringify({ templates: state.templates, active: state.active });
  remove();
  save();
  render();
  setStatus(message, 'Undo', () => {
    Object.assign(state, JSON.parse(before));
    changed();
    render();
  });
}

function render() {
  document.documentElement.dataset.theme = state.theme;
  $('theme').textContent = state.theme === 'dark' ? 'Light mode' : 'Dark mode';
  $('delete-template').hidden = state.templates.length === 1;
  $('location').value = state.location;
  renderTabs();
  renderRows();
  renderPreviewName();
}

function makeTab(i) {
  const tab = document.createElement('button');
  const selected = i === state.active;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-selected', selected);
  tab.setAttribute('aria-controls', 'sheet');
  tab.tabIndex = selected ? 0 : -1;
  tab.textContent = state.templates[i].name || 'Untitled';
  tab.onclick = () => selectTemplate(i);
  return tab;
}

function renderTabs() {
  $('tabs').replaceChildren(...state.templates.map((_, i) => makeTab(i)));
  showActiveTab();
}

function showActiveTab() {
  $('tabs').children[state.active].scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function selectTemplate(i) {
  state.active = i;
  showBlankNames = false;
  changed();
  render();
}

function renderRows() {
  $('rows').replaceChildren(...template().rows.map((row, i) => {
    const el = document.createElement('div');
    el.className = 'row';
    for (let d = 0; d < row.depth; d++) {
      const guide = document.createElement('span');
      guide.className = 'guide';
      el.append(guide);
    }
    el.insertAdjacentHTML('beforeend', FOLDER_ICON);

    const input = document.createElement('input');
    input.value = row.name;
    input.spellcheck = false;
    input.setAttribute('aria-label', `Folder name, level ${row.depth + 1}`);
    input.oninput = () => {
      row.name = input.value;
      changed();
      renderProblems();
    };
    input.onkeydown = (e) => rowKey(e, i);

    const wrap = document.createElement('div');
    el.append(input,
      plainButton('Add inside', () => insertRow(i + 1, row.depth + 1)),
      plainButton('Remove', () => removeRow(i)));
    wrap.append(el);
    return wrap;
  }));
  renderProblems();
}

function renderProblems() {
  const { rows } = template();
  const problems = findProblems(rows);
  [...$('rows').children].forEach((wrap, i) => {
    wrap.querySelector('.problem')?.remove();
    const message = rows[i].name.trim() || showBlankNames ? problems[i] : null;
    wrap.querySelector('input').setAttribute('aria-invalid', Boolean(message));
    if (!message) return;
    const p = document.createElement('p');
    p.className = 'problem';
    p.textContent = message;
    p.style.marginLeft = `${rows[i].depth * 26 + 30}px`; // lines up with the name above
    wrap.append(p);
  });
  return problems;
}

// The heading shows the project folder being named, or the template until one is typed.
function renderPreviewName() {
  $('preview-name').textContent = $('job-name').value.trim() || template().name || 'Untitled';
}

// Turns the active tab into a text box. Enter or clicking away keeps the name, Esc drops it.
function renameTemplate() {
  const i = state.active;
  const input = document.createElement('input');
  input.value = state.templates[i].name;
  input.maxLength = 60;
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Template name');
  input.setAttribute('aria-selected', true); // styled like the tab it replaces
  input.onkeydown = (e) => {
    e.stopPropagation(); // arrow keys move the caret here, not between tabs
    if (e.isComposing) return;
    if (e.key === 'Escape') input.value = '';
    if (e.key === 'Enter' || e.key === 'Escape') input.blur();
  };
  input.onblur = () => {
    const name = input.value.trim();
    if (name && name !== state.templates[i].name) {
      state.templates[i].name = name;
      changed();
    }
    input.replaceWith(makeTab(i));
    renderPreviewName();
  };
  $('tabs').children[i].replaceWith(input);
  input.select();
  showActiveTab();
}

const rowInput = (i) => $('rows').children[i]?.querySelector('input');

function insertRow(i, depth) {
  template().rows.splice(i, 0, { name: '', depth });
  changed();
  renderRows();
  rowInput(i).focus();
}

function removeRow(i) {
  const { rows } = template();
  const size = subtreeEnd(rows, i) - i;
  const name = rows[i].name || 'the blank folder';
  const message = size === 1 ? `Removed ${name}.` : `Removed ${name} and ${count(size - 1)} inside it.`;
  removeWithUndo(message, () => rows.splice(i, size));
  (rowInput(Math.max(0, i - 1)) || $('add-row')).focus();
}

function shiftRow(i, by) {
  const { rows } = template();
  const deepest = i === 0 ? 0 : rows[i - 1].depth + 1;
  const depth = rows[i].depth + by;
  if (depth < 0 || depth > deepest) return;
  const end = subtreeEnd(rows, i);
  for (let r = i; r < end; r++) rows[r].depth += by;
  const caret = rowInput(i).selectionStart;
  changed();
  renderRows();
  rowInput(i).focus();
  rowInput(i).setSelectionRange(caret, caret);
}

function rowKey(e, i) {
  if (e.isComposing) return; // Enter is confirming Korean, Japanese or Chinese input
  const { rows } = template();
  const leaf = subtreeEnd(rows, i) === i + 1;
  if (e.key === 'Enter') {
    // Below an open parent the new row becomes its first child, as in any outliner.
    insertRow(i + 1, leaf ? rows[i].depth : rows[i].depth + 1);
  } else if (e.key === 'Tab') {
    shiftRow(i, e.shiftKey ? -1 : 1);
  } else if (e.key === 'Backspace' && !rows[i].name && leaf) {
    rows.splice(i, 1);
    changed();
    renderRows();
    (rowInput(Math.max(0, i - 1)) || $('add-row')).focus();
  } else if (e.key === 'ArrowUp') {
    rowInput(i - 1)?.focus();
  } else if (e.key === 'ArrowDown') {
    rowInput(i + 1)?.focus();
  } else if (e.key === 'Escape') {
    $('job-name').focus();
  } else {
    return;
  }
  e.preventDefault();
}

$('tabs').onkeydown = (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step) return;
  selectTemplate((state.active + step + state.templates.length) % state.templates.length);
  $('tabs').children[state.active].focus();
};

$('new-template').onclick = () => {
  state.templates.push({ name: 'New template', rows: [{ name: '', depth: 0 }] });
  selectTemplate(state.templates.length - 1);
  renameTemplate();
};

$('duplicate-template').onclick = () => {
  const copy = structuredClone(template());
  copy.name = `${copy.name || 'Untitled'} copy`;
  state.templates.splice(state.active + 1, 0, copy);
  selectTemplate(state.active + 1);
  renameTemplate();
};

$('delete-template').onclick = () => {
  removeWithUndo(`Deleted the template ${template().name}.`, () => {
    state.templates.splice(state.active, 1);
    state.active = Math.max(0, state.active - 1);
  });
};

$('rename-template').onclick = renameTemplate;

$('add-row').onclick = () => insertRow(template().rows.length, 0);

$('theme').onclick = () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  save();
  document.documentElement.dataset.theme = state.theme;
  $('theme').textContent = state.theme === 'dark' ? 'Light mode' : 'Dark mode';
};

$('job-name').oninput = () => {
  setStatus('');
  renderPreviewName();
};

$('location').oninput = (e) => {
  // Windows' "Copy as path" wraps the path in quotes
  state.location = e.target.value.trim().replace(/^"(.*)"$/, '$1');
  changed();
};

$('choose-location').onclick = async () => {
  const chosen = await api.chooseLocation(state.location);
  if (!chosen) return;
  state.location = chosen;
  $('location').value = chosen;
  changed();
};

$('job').onsubmit = (e) => {
  e.preventDefault();
  create($('job-name').value.trim());
};
$('create-subfolders').onclick = () => create(null);

// name is the project folder, or null to create only the template's folders.
async function create(name) {
  const { rows } = template();

  const problem = name !== null && nameProblem(name);
  if (problem) {
    setStatus(name ? problem : 'Name the new folder first.');
    return $('job-name').focus();
  }
  if (name === null && !rows.length) return setStatus('Add a folder to the template first.');
  if (!state.location) {
    setStatus('Choose a location first.');
    return $('choose-location').focus();
  }
  showBlankNames = true;
  const [firstBad] = Object.keys(renderProblems());
  if (firstBad) {
    setStatus('Fix the marked folder names in the template first.');
    return rowInput(firstBad).focus();
  }

  const job = { location: state.location, name, rows };
  let result = await api.create(job);
  let note = '';
  if (result.exists) {
    setStatus('');
    const ifExists = await askAboutExisting(result.exists);
    if (!ifExists) return name !== null && $('job-name').select();
    if (ifExists === 'overwrite') note = ` Replaced folders are in the ${api.binName}.`;
    result = await api.create({ ...job, ifExists });
  }
  if (result.error) return setStatus(result.error);
  setStatus(`Created ${result.name || count(rows.length)}.${note}`, 'Open folder', () => api.openCreated());
}

// Resolves to 'overwrite', 'extend', or '' for Cancel and Esc.
function askAboutExisting(names) {
  const dialog = $('exists');
  $('exists-title').textContent = names.length === 1
    ? `${names[0]} already exists`
    : `${count(names.length)} already exist`;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
  });
}

window.onresize = showActiveTab;

render();
$('job-name').focus();
