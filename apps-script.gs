/**
 * TPS — Google Apps Script
 * ─────────────────────────────────────────────────────────────────────────
 * HOW TO USE:
 *  1. Go to script.google.com → New project
 *  2. Paste this entire file into the editor (replace any existing code)
 *  3. Click Deploy → New deployment → Web app
 *       Execute as:  Me
 *       Who has access:  Anyone
 *  4. Click Deploy → copy the Web App URL
 *  5. Paste that URL into APPS_SCRIPT_URL in src/App.js
 *
 * IMPORTANT — after editing this script you must create a NEW deployment
 * (Deploy → New deployment) to pick up the changes. Redeploying to an
 * existing deployment does NOT update the live code.
 * ─────────────────────────────────────────────────────────────────────────
 */

// ── CONFIG ──────────────────────────────────────────────────────────────
// Leave blank to auto-create a new sheet called "TPS Transactions",
// or paste your own Spreadsheet ID here:
var SPREADSHEET_ID = '';

var SHEET_NAME = 'TPS Transactions';

// Column headers written on first run
var HEADERS = [
  'Transaction ID',
  'Date',
  'Time',
  'Store ID',
  'Cashier ID',
  'Line #',
  'Item Code',
  'Description',
  'Quantity',
  'Unit Price ($)',
  'Line Total ($)',
  'Payment Method',
  'Subtotal ($)',
  'Tax ($)',
  'Transaction Total ($)',
  'Notes',
];

// ── GET: read all transactions back to the React app ─────────────────────
function doGet(e) {
  try {
    var sheet = getOrCreateSheet();
    var lastRow = sheet.getLastRow();

    if (lastRow < 2) {
      // No data yet (only header or empty)
      return ContentService
        .createTextOutput(JSON.stringify({ success: true, rows: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var range = sheet.getRange(2, 1, lastRow - 1, HEADERS.length);
    var rows  = range.getValues();

    return ContentService
      .createTextOutput(JSON.stringify({ success: true, rows: rows }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// ── POST: write a new transaction ─────────────────────────────────────────
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var sheet = getOrCreateSheet();

    // Write headers if the sheet is empty
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.getRange(1, 1, 1, HEADERS.length)
           .setFontWeight('bold')
           .setBackground('#1a3300')
           .setFontColor('#00ff44');
      sheet.setFrozenRows(1);
    }

    // One row per line item
    data.items.forEach(function(item) {
      sheet.appendRow([
        data.transactionId,
        data.date,
        data.time,
        data.storeId,
        data.cashierId,
        item.lineNumber,
        item.itemCode,
        item.description,
        item.quantity,
        item.unitPrice,
        item.lineTotal,
        data.paymentMethod,
        item.lineNumber === 1 ? data.subtotal         : '',
        item.lineNumber === 1 ? data.tax              : '',
        item.lineNumber === 1 ? data.transactionTotal : '',
        item.lineNumber === 1 ? data.notes            : '',
      ]);
    });

    return ContentService
      .createTextOutput(JSON.stringify({ success: true, transactionId: data.transactionId }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// ── HELPERS ──────────────────────────────────────────────────────────────
function getOrCreateSheet() {
  var ss;

  if (SPREADSHEET_ID) {
    ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  } else {
    // Try to find an existing spreadsheet we already created
    var files = DriveApp.getFilesByName('TPS Transaction Log');
    if (files.hasNext()) {
      ss = SpreadsheetApp.open(files.next());
    } else {
      ss = SpreadsheetApp.create('TPS Transaction Log');
    }
  }

  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  return sheet;
}

// ── TEST (run manually in the editor to verify) ──────────────────────────
function testPost() {
  var fakeEvent = {
    postData: {
      contents: JSON.stringify({
        transactionId: 'TXN-TEST-001',
        date:  '3/30/2026',
        time:  '10:00:00 AM',
        storeId: 'STR-001',
        cashierId: 'EMP-001',
        paymentMethod: 'CASH',
        subtotal: '5.24',
        tax: '0.46',
        transactionTotal: '5.70',
        notes: 'Test transaction',
        items: [
          { lineNumber: 1, itemCode: 'PROD-001', description: 'Fresh Red Apple (ea)', quantity: 2, unitPrice: '1.50', lineTotal: '3.00' },
          { lineNumber: 2, itemCode: 'PROD-004', description: 'Whole Milk 1 Gal',     quantity: 1, unitPrice: '2.24', lineTotal: '2.24' },
        ],
      }),
    },
  };
  var result = doPost(fakeEvent);
  Logger.log(result.getContent());
}
