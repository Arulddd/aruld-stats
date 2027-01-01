// Stat Fiend usage list, access keys, teams and public profiles. Lives in a Google Sheet: Extensions > Apps Script.
// Run setup once: it makes the admin key and shows it in the log. The key is never in this code.
const MAX_USERS = 2000;

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET')) props.setProperty('SHEET', SpreadsheetApp.getActiveSpreadsheet().getId());
  if (!props.getProperty('KEY')) props.setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  users();
  console.log('Your admin key: ' + props.getProperty('KEY'));
}

function tab(name, headings) {
  const book = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET'));
  let sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    sheet.getRange('A:M').setNumberFormat('@');
    sheet.getRange(1, 1, 1, headings.length).setValues([headings]);
  }
  if (sheet.getLastRow() >= sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 500);
  return sheet;
}
const users = () => tab('Users', ['ID', 'Name', 'Version', 'First seen', 'Last seen', 'Check-ins']);
const keys = () => tab('Keys', ['Short key', 'For', 'Made', 'ID', 'Full key']);
const teams = () => tab('Teams', ['Team', 'Player', 'Change', 'Updated', 'Scrambled matches']);
const profiles = () => tab('Profiles', ['ID', 'Name', 'Search name', 'Updated', 'Stats']);
const clean = s => String(s || '').replace(/[\u0000-\u001f]/g, '').replace(/^[=+\-@\s']+/, '').slice(0, 40);
const allowed = given => { const key = PropertiesService.getScriptProperties().getProperty('KEY'); return !!key && given === key; };

// Someone typed a short key: give back the full one it stands for. The list itself is never given out.
function findKey(code) {
  const row = /^[A-Z0-9]{12}$/.test(code) && keys().getDataRange().getValues().slice(1).find(r => r[0] === code);
  return reply(row ? { key: row[4] } : { error: 'unknown key' });
}

// The Admin tab adds or removes a key. Needs the admin key.
function changeKeys(d) {
  if (!allowed(d.admin)) return reply({ error: 'not allowed' });
  const sheet = keys(), rows = sheet.getDataRange().getValues();
  if (d.remove) {
    const at = rows.findIndex((r, i) => i > 0 && r[3] === d.remove);
    if (at > 0) sheet.deleteRow(at + 1);
  } else {
    const k = d.add || {};
    if (!/^[A-Z0-9]{12}$/.test(k.code) || !/^FIEND-[\w-]+\.[\w-]+$/.test(k.key) || !/^[0-9a-f]{8}$/.test(k.id)) return reply({ error: 'bad key' });
    if (rows.some(r => r[0] === k.code)) return reply({ error: 'That short key is taken. Try again.' });
    sheet.getRange(rows.length + 1, 1, 1, 5).setValues([[k.code, clean(k.name), clean(k.made), k.id, k.key]]);
  }
  SpreadsheetApp.flush();
  return reply({ ok: true });
}

// Team sync. One row for each player in a team. Their matches arrive scrambled with the team code, which is never sent here, so this sheet can't be used to read them.
const MAX_TEAM = 8, MAX_TEAM_ROWS = 4000, CELL = 45000, CELLS = 8;
function syncTeam(t) {
  const room = String(t.room || ''), me = String(t.member || ''), have = t.have || {};
  if (!/^[0-9a-f]{64}$/.test(room) || !/^[0-9a-f]{16}$/.test(me)) return reply({ error: 'bad team' });
  const sheet = teams(), last = sheet.getLastRow();
  let rows = last > 1 ? sheet.getRange(2, 1, last - 1, 4).getValues().map((r, i) => ({ at: i + 2, room: r[0], id: r[1], rev: r[2], updated: r[3] })) : [];
  const total = rows.length;
  rows = rows.filter(r => r.room === room);
  const mine = rows.find(r => r.id === me);
  if (t.leave) {
    if (mine) sheet.deleteRow(mine.at);
    SpreadsheetApp.flush();
    return reply({ ok: true, members: [] });
  }
  if (t.put) {
    const data = String(t.put.data || ''), rev = String(t.put.rev || '');
    if (!/^z[\w-]+$/.test(data) || data.length > CELL * CELLS || !/^[0-9a-f]{16}$/.test(rev)) return reply({ error: 'bad team' });
    if (!mine && !rows.length && !t.create) return reply({ error: 'no team' });
    if (!mine && rows.length >= MAX_TEAM) return reply({ error: 'team full' });
    if (!mine && total >= MAX_TEAM_ROWS) return reply({ error: 'full' });
    const now = new Date().toISOString(), cells = Array.from({ length: CELLS }, (_, i) => data.slice(i * CELL, (i + 1) * CELL));
    // Later cells could start with a sign that Sheets treats as a sum, so each one gets a letter in front.
    const row = [room, me, rev, now].concat(cells.map(c => c && 'z' + c)), at = mine ? mine.at : last + 1;
    sheet.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    SpreadsheetApp.flush();
    if (mine) { mine.rev = rev; mine.updated = now; } else rows.push({ at: at, id: me, rev: rev, updated: now });
  }
  return reply({ ok: true, members: rows.map(r => {
    const out = { id: r.id, rev: r.rev, updated: r.updated };
    if (r.id !== me && have[r.id] !== r.rev) out.data = sheet.getRange(r.at, 5, 1, CELLS).getValues()[0].map(c => String(c).slice(1)).join('');
    return out;
  }) });
}

// Public profiles. Only players who chose to be public are here, and going private deletes their row. To take one down yourself, delete its row.
const MAX_PROFILES = 5000, ROLES = ['Does it all', 'Support', 'Slayer', 'Objective', 'All-rounder'], MODES = ['hardpoint', 'snd', 'hijack'];
const STATS = ['maps', 'w', 'l', 'd', 'kills', 'kd', 'score', 'obj_time', 'plants', 'defuses', 'captures', 'data_uploaded'];
function numbers(o) {
  const out = {};
  STATS.forEach(k => { if (o && typeof o[k] === 'number' && isFinite(o[k]) && o[k] >= 0 && o[k] < 1e7) out[k] = o[k]; });
  return out;
}
function profile(p) {
  const sheet = profiles(), isId = s => /^[0-9a-f]{32}$/.test(s);
  if (p.find !== undefined) {
    const q = String(p.find).trim().toLowerCase().slice(0, 40), last = sheet.getLastRow();
    if (q.length < 2 || last < 2) return reply({ ok: true, found: [] });
    const rank = r => (r[2] === q ? 0 : r[2].indexOf(q) === 0 ? 1 : 2);
    const found = sheet.getRange(2, 1, last - 1, 5).getValues().filter(r => r[0] && r[0] !== p.me && String(r[2]).indexOf(q) >= 0).sort((a, b) => rank(a) - rank(b)).slice(0, 8);
    return reply({ ok: true, found: found.map(r => ({ name: r[1], updated: r[3], stats: JSON.parse(r[4]) })) });
  }
  const rows = sheet.getDataRange().getValues(), id = String(p.remove || (p.put || {}).id || '');
  if (!isId(id)) return reply({ error: 'bad profile' });
  const at = rows.findIndex((r, i) => i > 0 && r[0] === id);
  if (p.remove) {
    if (at > 0) sheet.deleteRow(at + 1);
  } else {
    const name = clean(p.put.name), s = p.put.stats || {}, stats = numbers(s);
    if (!name || !stats.maps) return reply({ error: 'bad profile' });
    if (at < 0 && rows.length > MAX_PROFILES) return reply({ error: 'full' });
    stats.role = ROLES.indexOf(s.role) >= 0 ? s.role : null;
    stats.modes = {};
    MODES.forEach(m => { if (s.modes && s.modes[m]) stats.modes[m] = numbers(s.modes[m]); });
    sheet.getRange(at < 0 ? rows.length + 1 : at + 1, 1, 1, 5).setValues([[id, name, name.toLowerCase(), new Date().toISOString(), JSON.stringify(stats)]]);
  }
  SpreadsheetApp.flush();
  return reply({ ok: true });
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// The app says "I'm using Stat Fiend", or asks about an access key.
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.code) return findKey(String(d.code));
    if (d.team) { lock.waitLock(20000); return syncTeam(d.team); }
    if (d.profile) { if (d.profile.find === undefined) lock.waitLock(20000); return profile(d.profile); }
    if (d.admin) { lock.waitLock(15000); return changeKeys(d); }
    const id = String(d.id || ''), version = String(d.version || '');
    const name = clean(d.name);
    if (!/^[0-9a-f-]{36}$/.test(id) || !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version) || !name) return reply({ error: 'bad check-in' });
    lock.waitLock(15000);
    const sheet = users(), rows = sheet.getDataRange().getValues(), now = new Date().toISOString();
    const at = rows.findIndex((r, i) => i > 0 && r[0] === id);
    if (at < 0 && rows.length > MAX_USERS) return reply({ error: 'full' });
    const row = at < 0 ? [id, name, version, now, now, '1'] : [id, name, version, rows[at][3], now, String(Number(rows[at][5]) + 1)];
    sheet.getRange(at < 0 ? rows.length + 1 : at + 1, 1, 1, 6).setValues([row]);
    SpreadsheetApp.flush();
    return reply({ ok: true });
  } catch (err) {
    return reply({ error: 'bad check-in' });
  } finally {
    lock.releaseLock();
  }
}

// The Admin tab asks for the list. No key, no list.
function doGet(e) {
  if (!e || !e.parameter || !allowed(e.parameter.key)) return reply({ error: 'not allowed' });
  const list = users().getDataRange().getValues().slice(1).filter(r => r[0]);
  return reply({ users: list.map(r => ({ id: r[0], name: r[1], version: r[2], firstSeen: r[3], lastSeen: r[4], checkins: Number(r[5]) })) });
}
