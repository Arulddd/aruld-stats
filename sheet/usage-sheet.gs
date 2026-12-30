// Stat Fiend usage list and access keys. Lives in a Google Sheet: Extensions > Apps Script.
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
    sheet.getRange('A:F').setNumberFormat('@');
    sheet.getRange(1, 1, 1, headings.length).setValues([headings]);
  }
  return sheet;
}
const users = () => tab('Users', ['ID', 'Name', 'Version', 'First seen', 'Last seen', 'Check-ins']);
const keys = () => tab('Keys', ['Short key', 'For', 'Made', 'ID', 'Full key']);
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

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// The app says "I'm using Stat Fiend", or asks about an access key.
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.code) return findKey(String(d.code));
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
