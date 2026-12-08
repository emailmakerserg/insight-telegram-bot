/**
 * Google Apps Script for the client's spreadsheet — a thin adapter between the bot and Google Sheets.
 * The script knows nothing about the bot's scenario: which sheets to create and which headers and rows
 * to write are sent by the bot. New texts and columns therefore require no edits to this file.
 *
 * One-time setup:
 * 1. Spreadsheet → Extensions → Apps Script. Paste this entire file replacing existing code, then save.
 * 2. Select the `setup` function → Run, and grant permissions. The secret will appear in the Execution log.
 * 3. Deploy → New deployment → type "Web app":
 *    "Execute as: Me", "Who has access: Anyone". Copy the Web App URL.
 * 4. In the bot's .env: GOOGLE_SCRIPT_WEBAPP_URL=<URL>, WEBHOOK_SECRET=<secret from step 2>. Restart the bot —
 *    it will automatically create and populate the "Texts", "Buttons", "Portfolio", "Settings", and "Estimates" sheets.
 */

var SECRET_PROPERTY = 'WEBHOOK_SECRET';
var LOCK_TIMEOUT_MS = 20000;

// Creates the shared secret used by the bot to sign requests and prints it to the execution log
function setup() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty(SECRET_PROPERTY);
  if (!secret) {
    secret = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty(SECRET_PROPERTY, secret);
  }
  Logger.log('WEBHOOK_SECRET for bot .env: ' + secret);
}

// All bot requests are POST with JSON: { secret, action, ... }
function doPost(e) {
  try {
    var request = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty(SECRET_PROPERTY);
    if (!secret || request.secret !== secret) {
      return reply({ ok: false, code: 'FORBIDDEN', detail: 'invalid WEBHOOK_SECRET' });
    }
    switch (request.action) {
      case 'read':
        return reply({ ok: true, value: readTables(request.sheets) });
      case 'seed':
        return reply({ ok: true, value: withLock(function () { return seed(request.tables); }) });
      case 'append':
        return reply({ ok: true, value: withLock(function () { return appendUnique(request); }) });
      default:
        return reply({ ok: false, code: 'UNKNOWN_ACTION', detail: String(request.action) });
    }
  } catch (error) {
    return reply({ ok: false, code: 'SCRIPT_ERROR', detail: String((error && error.message) || error) });
  }
}

// Browser health check for the deployment: returns no data
function doGet() {
  return reply({ ok: true, value: 'ping' });
}

// Reads sheets as displayed to a human; empty rows are preserved so row numbers in bot diagnostics match
function readTables(names) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var tables = {};
  names.forEach(function (name) {
    var sheet = book.getSheetByName(name);
    if (!sheet || sheet.getLastRow() === 0) return;
    var values = sheet.getRange(1, 1, sheet.getLastRow(), Math.max(sheet.getLastColumn(), 1)).getDisplayValues();
    tables[name] = { headers: values[0], rows: values.slice(1) };
  });
  return tables;
}

function seed(tables) {
  var appended = {};
  tables.forEach(function (table) {
    var sheet = ensureSheet(table.name, table.headers, table.protectColumns, table.choices);
    appended[table.name] = appendRows(sheet, table.headers, table.rows);
  });
  return appended;
}

// A row whose key already exists in uniqueColumn is not written a second time
function appendUnique(request) {
  var sheet = ensureSheet(request.sheet, request.headers, 0, null);
  var keyColumn = headerIndex(sheet)[request.uniqueColumn];
  var key = request.row[request.headers.indexOf(request.uniqueColumn)];
  if (keyColumn !== undefined && key && sheet.getLastRow() > 1) {
    var found = sheet
      .getRange(2, keyColumn + 1, sheet.getLastRow() - 1, 1)
      .createTextFinder(key)
      .matchEntireCell(true)
      .findNext();
    if (found) return { duplicate: true };
  }
  appendRows(sheet, request.headers, [request.row]);
  return { duplicate: false };
}

function ensureSheet(name, headers, protectColumns, choices) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.setColumnWidths(1, headers.length, 240);
    sheet
      .getRange(1, 1, sheet.getMaxRows(), headers.length)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setVerticalAlignment('top');
    if (protectColumns > 0) {
      sheet
        .getRange(1, 1, sheet.getMaxRows(), protectColumns)
        .protect()
        .setDescription('IDs — used by the bot to locate texts. Edit columns to the right.')
        .setWarningOnly(true);
    }
    if (choices) {
      var column = headers.indexOf(choices.column) + 1;
      if (column > 0) {
        var rule = SpreadsheetApp.newDataValidation().requireValueInList(choices.values, true).setAllowInvalid(false).build();
        sheet.getRange(2, column, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
      }
    }
    return sheet;
  }
  // Sheet already exists: append any missing headers to the end without disturbing the user's column order
  var existing = headerIndex(sheet);
  var missing = headers.filter(function (h) { return existing[h] === undefined; });
  if (missing.length > 0) {
    sheet.getRange(1, sheet.getLastColumn() + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  }
  return sheet;
}

function headerIndex(sheet) {
  var index = {};
  var lastColumn = sheet.getLastColumn();
  if (lastColumn === 0) return index;
  sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0].forEach(function (header, i) {
    var name = String(header).trim();
    if (name !== '') index[name] = i;
  });
  return index;
}

// Maps values to columns by header name
function appendRows(sheet, headers, rows) {
  if (rows.length === 0) return 0;
  var columns = headerIndex(sheet);
  var width = sheet.getLastColumn();
  var values = rows.map(function (row) {
    var line = new Array(width).fill('');
    headers.forEach(function (header, i) {
      var column = columns[header];
      if (column !== undefined) line[column] = row[i] === undefined ? '' : row[i];
    });
    return line;
  });
  var first = sheet.getLastRow() + 1;
  var needed = first + values.length - 1;
  if (needed > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), needed - sheet.getMaxRows());
  sheet.getRange(first, 1, values.length, width).setValues(values);
  return values.length;
}

function withLock(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(LOCK_TIMEOUT_MS);
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
