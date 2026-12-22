// Stat Fiend usage list. Lives in a Google Sheet: Extensions > Apps Script.
// Run setup once: it makes the admin key and shows it in the log. The key is never in this code.
const MAX_USERS = 2000;

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET')) props.setProperty('SHEET', SpreadsheetApp.getActiveSpreadsheet().getId());
  if (!props.getProperty('KEY')) props.setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  users();
  console.log('Your admin key: ' + props.getProperty('KEY'));
}

function users() {
  const book = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET'));
  let sheet = book.getSheetByName('Users');
  if (!sheet) {
    sheet = book.insertSheet('Users');
    sheet.getRange('A:F').setNumberFormat('@');
    sheet.getRange(1, 1, 1, 6).setValues([['ID', 'Name', 'Version', 'First seen', 'Last seen', 'Check-ins']]);
  }
  return sheet;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// The app says "I'm using Stat Fiend".
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    const id = String(d.id || ''), version = String(d.version || '');
    const name = String(d.name || '').replace(/[\u0000-\u001f]/g, '').replace(/^[=+\-@\s']+/, '').slice(0, 40);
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
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || !e || !e.parameter || e.parameter.key !== key) return reply({ error: 'not allowed' });
  const list = users().getDataRange().getValues().slice(1).filter(r => r[0]);
  return reply({ users: list.map(r => ({ id: r[0], name: r[1], version: r[2], firstSeen: r[3], lastSeen: r[4], checkins: Number(r[5]) })) });
}
