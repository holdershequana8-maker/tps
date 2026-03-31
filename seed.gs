/**
 * TPS — Seed Script
 * ─────────────────────────────────────────────────────────────────────────
 * HOW TO USE:
 *  1. Open your Apps Script project (the one with apps-script.gs)
 *  2. Click the "+" next to "Files" → add a new script file → name it "seed"
 *  3. Paste the entire contents of this file into it
 *  4. Select the function "seedTransactions" from the function dropdown
 *  5. Click Run — it will ask for permissions the first time
 *  6. Check your sheet — 1000 transactions will be there
 *
 * To wipe seed data and start fresh:
 *  - Select "clearSeedData" from the dropdown and click Run
 * ─────────────────────────────────────────────────────────────────────────
 */

// ── CONFIG ────────────────────────────────────────────────────────────────
var TOTAL_TRANSACTIONS = 1000;
var DAYS_BACK          = 7;       // spread over the last 7 days
var STORE              = 'STR-001';
var TAX                = 0.08875;

var PRODUCTS = [
  { id: 'PROD-001', description: 'Fresh Red Apple (ea)',    price: 1.50  },
  { id: 'PROD-002', description: 'Ripe Banana (ea)',         price: 0.75  },
  { id: 'PROD-003', description: 'Roma Tomatoes (lb)',       price: 2.29  },
  { id: 'PROD-004', description: 'Whole Milk 1 Gal',        price: 3.99  },
  { id: 'PROD-005', description: 'Large Eggs (Dozen)',       price: 4.99  },
  { id: 'PROD-006', description: 'Salted Butter 1 lb',      price: 5.99  },
  { id: 'PROD-007', description: 'Cheddar Cheese 8 oz',     price: 6.49  },
  { id: 'PROD-008', description: 'White Sandwich Bread',    price: 2.49  },
  { id: 'PROD-009', description: 'Plain Bagels (6-pack)',   price: 3.79  },
  { id: 'PROD-010', description: 'Chicken Breast (lb)',     price: 8.99  },
  { id: 'PROD-011', description: 'Ground Beef 80/20 (lb)', price: 6.99  },
  { id: 'PROD-012', description: 'Orange Juice 64 oz',     price: 3.49  },
  { id: 'PROD-013', description: 'Ground Coffee 12 oz',    price: 12.99 },
  { id: 'PROD-014', description: 'Cola 2-Liter',            price: 1.99  },
  { id: 'PROD-015', description: 'Penne Pasta 1 lb',        price: 1.99  },
  { id: 'PROD-016', description: 'Marinara Sauce 24 oz',   price: 2.99  },
];

var CASHIERS        = ['EMP-001', 'EMP-002', 'EMP-003', 'EMP-004', 'EMP-005'];
var PAYMENT_METHODS = ['CASH', 'CREDIT', 'DEBIT', 'MOBILE', 'CHECK'];
// Weighted payment distribution (realistic)
var PAYMENT_WEIGHTS = [30, 35, 25, 8, 2]; // % roughly

// ── HELPERS ───────────────────────────────────────────────────────────────
function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randItem(arr) {
  return arr[rand(0, arr.length - 1)];
}

function weightedPayment() {
  var r = Math.random() * 100;
  var cumulative = 0;
  for (var i = 0; i < PAYMENT_METHODS.length; i++) {
    cumulative += PAYMENT_WEIGHTS[i];
    if (r < cumulative) return PAYMENT_METHODS[i];
  }
  return 'CASH';
}

function pad(n) { return String(n).padStart(2, '0'); }

// Returns a random timestamp within a given day (business hours weighted)
function randomTimeOnDay(baseDate) {
  var d = new Date(baseDate.getTime());
  // Weighted toward peak hours: 11am-1pm and 5pm-8pm
  var hour;
  var r = Math.random();
  if      (r < 0.15) hour = rand(8, 10);   // morning slow
  else if (r < 0.40) hour = rand(11, 13);  // lunch rush
  else if (r < 0.55) hour = rand(14, 16);  // afternoon slow
  else if (r < 0.85) hour = rand(17, 20);  // evening rush
  else                hour = rand(20, 22);  // late
  d.setHours(hour, rand(0, 59), rand(0, 59), 0);
  return d;
}

function formatDate(d) {
  return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear();
}

function formatTime(d) {
  var h = d.getHours();
  var ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return h + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + ' ' + ampm;
}

function generateTxnId(d, seq) {
  return 'TXN-' + d.getFullYear() + pad(d.getMonth()+1) + pad(d.getDate())
       + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds())
       + '-' + pad(seq % 100);
}

// ── MAIN SEED FUNCTION ────────────────────────────────────────────────────
function seedTransactions() {
  var sheet = getOrCreateSheet_();

  // Ensure headers
  if (sheet.getLastRow() === 0) {
    var headers = [
      'Transaction ID','Date','Time','Store ID','Cashier ID',
      'Line #','Item Code','Description','Quantity',
      'Unit Price ($)','Line Total ($)','Payment Method',
      'Subtotal ($)','Tax ($)','Transaction Total ($)','Notes'
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
         .setFontWeight('bold')
         .setBackground('#1a3300')
         .setFontColor('#00ff44');
    sheet.setFrozenRows(1);
  }

  // Build all rows in memory then write in one batch (fast)
  var allRows = [];
  var today   = new Date();
  today.setHours(23, 59, 59, 0);

  for (var t = 0; t < TOTAL_TRANSACTIONS; t++) {
    // Pick a random day within the window
    var daysAgo  = rand(0, DAYS_BACK - 1);
    var txnDate  = new Date(today.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    txnDate      = randomTimeOnDay(txnDate);

    var txnId    = generateTxnId(txnDate, t);
    var cashier  = randItem(CASHIERS);
    var payment  = weightedPayment();

    // 1–5 items per transaction (weighted toward 2–3)
    var numItems = rand(1, 5);
    if (Math.random() < 0.5) numItems = rand(1, 3); // skew smaller

    // Pick distinct products for this transaction
    var shuffled = PRODUCTS.slice().sort(function() { return Math.random() - 0.5; });
    var chosen   = shuffled.slice(0, numItems);

    var subtotal = 0;
    var itemRows = [];

    chosen.forEach(function(product, idx) {
      var qty       = rand(1, 4);
      var lineTotal = Math.round(qty * product.price * 100) / 100;
      subtotal     += lineTotal;
      itemRows.push({
        lineNum:     idx + 1,
        itemCode:    product.id,
        description: product.description,
        qty:         qty,
        unitPrice:   product.price,
        lineTotal:   lineTotal,
      });
    });

    subtotal           = Math.round(subtotal * 100) / 100;
    var tax            = Math.round(subtotal * TAX * 100) / 100;
    var transactionTotal = Math.round((subtotal + tax) * 100) / 100;

    itemRows.forEach(function(item) {
      allRows.push([
        txnId,
        formatDate(txnDate),
        formatTime(txnDate),
        STORE,
        cashier,
        item.lineNum,
        item.itemCode,
        item.description,
        item.qty,
        item.unitPrice.toFixed(2),
        item.lineTotal.toFixed(2),
        payment,
        item.lineNum === 1 ? subtotal.toFixed(2)            : '',
        item.lineNum === 1 ? tax.toFixed(2)                 : '',
        item.lineNum === 1 ? transactionTotal.toFixed(2)    : '',
        '',  // notes
      ]);
    });
  }

  // Write all rows in a single call — much faster than appendRow in a loop
  var startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, allRows.length, 16).setValues(allRows);

  Logger.log('Done! Wrote ' + TOTAL_TRANSACTIONS + ' transactions (' + allRows.length + ' rows).');
  SpreadsheetApp.getUi().alert(
    'Seed complete!\n\n'
    + TOTAL_TRANSACTIONS + ' transactions written\n'
    + allRows.length + ' total rows added'
  );
}

// ── CLEAR SEED DATA ───────────────────────────────────────────────────────
// Deletes all rows except the header. Use to reset and re-seed.
function clearSeedData() {
  var sheet   = getOrCreateSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    SpreadsheetApp.getUi().alert('Nothing to clear.');
    return;
  }
  sheet.deleteRows(2, lastRow - 1);
  SpreadsheetApp.getUi().alert('Cleared ' + (lastRow - 1) + ' data rows. Header kept.');
}

// ── INTERNAL HELPER (mirrors apps-script.gs logic) ───────────────────────
function getOrCreateSheet_() {
  var ss;
  var files = DriveApp.getFilesByName('TPS Transaction Log');
  if (files.hasNext()) {
    ss = SpreadsheetApp.open(files.next());
  } else {
    ss = SpreadsheetApp.create('TPS Transaction Log');
  }
  var sheet = ss.getSheetByName('TPS Transactions');
  if (!sheet) sheet = ss.insertSheet('TPS Transactions');
  return sheet;
}
