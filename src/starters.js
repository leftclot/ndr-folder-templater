// Templates a new user starts with. Indent with two spaces per level.
const outline = (text) =>
  text.trim().split('\n').map((line) => ({
    name: line.trim(),
    depth: line.search(/\S/) / 2,
  }));

module.exports = [
  { name: 'Video project', rows: outline(`
01 Footage
  A-cam
  B-cam
  Drone
02 Audio
  Music
  Sound effects
  Voiceover
03 Graphics
04 Project files
05 Exports
  Drafts
  Final
`) },
  { name: 'Photo shoot', rows: outline(`
01 RAW
02 Selects
03 Edits
04 Delivery
  Print
  Web
`) },
  { name: 'Client job', rows: outline(`
01 Brief
02 Contracts and invoices
03 Working files
04 Feedback
05 Delivered
`) },
];
