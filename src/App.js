import { useState, useEffect } from 'react';
import './App.css';

// ── CONFIG ─────────────────────────────────────────────────────────────────
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzTByCj4hbBCub6jsrMXFuzeRorDzMtTO2j1G_54uDFN8ZBtt4awvS-LXrecNysGyN-vQ/exec';

const STORE_ID   = 'STR-001';
const STORE_NAME = 'HOLDERS SHOPPING COMPLEX';
const TAX_RATE   = 0.08875; // 8.875%

// ── PRODUCT CATALOG ────────────────────────────────────────────────────────
const PRODUCTS = [
  { id: 'PROD-001', name: 'Apple',       description: 'Fresh Red Apple (ea)',    price: 1.50,  category: 'Produce'   },
  { id: 'PROD-002', name: 'Banana',      description: 'Ripe Banana (ea)',         price: 0.75,  category: 'Produce'   },
  { id: 'PROD-003', name: 'Tomatoes',    description: 'Roma Tomatoes (lb)',       price: 2.29,  category: 'Produce'   },
  { id: 'PROD-004', name: 'Milk',        description: 'Whole Milk 1 Gal',        price: 3.99,  category: 'Dairy'     },
  { id: 'PROD-005', name: 'Eggs',        description: 'Large Eggs (Dozen)',       price: 4.99,  category: 'Dairy'     },
  { id: 'PROD-006', name: 'Butter',      description: 'Salted Butter 1 lb',      price: 5.99,  category: 'Dairy'     },
  { id: 'PROD-007', name: 'Cheddar',     description: 'Cheddar Cheese 8 oz',     price: 6.49,  category: 'Dairy'     },
  { id: 'PROD-008', name: 'Bread',       description: 'White Sandwich Bread',    price: 2.49,  category: 'Bakery'    },
  { id: 'PROD-009', name: 'Bagels',      description: 'Plain Bagels (6-pack)',   price: 3.79,  category: 'Bakery'    },
  { id: 'PROD-010', name: 'Chicken',     description: 'Chicken Breast (lb)',     price: 8.99,  category: 'Meat'      },
  { id: 'PROD-011', name: 'Ground Beef', description: 'Ground Beef 80/20 (lb)', price: 6.99,  category: 'Meat'      },
  { id: 'PROD-012', name: 'Orange Juice',description: 'Orange Juice 64 oz',     price: 3.49,  category: 'Beverages' },
  { id: 'PROD-013', name: 'Coffee',      description: 'Ground Coffee 12 oz',    price: 12.99, category: 'Beverages' },
  { id: 'PROD-014', name: 'Soda',        description: 'Cola 2-Liter',            price: 1.99,  category: 'Beverages' },
  { id: 'PROD-015', name: 'Pasta',       description: 'Penne Pasta 1 lb',        price: 1.99,  category: 'Pantry'    },
  { id: 'PROD-016', name: 'Tomato Sauce',description: 'Marinara Sauce 24 oz',   price: 2.99,  category: 'Pantry'    },
];

const CATEGORIES = ['All', ...new Set(PRODUCTS.map(p => p.category))];

// ── HELPERS ────────────────────────────────────────────────────────────────
function newTransactionId() {
  const d   = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `TXN-${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function fmt(n) { return Number(n).toFixed(2); }

// Sheets returns dates as ISO strings (e.g. "2026-04-03T05:00:00.000Z").
// Convert those to the same "M/D/YYYY" format used when submitting.
function normalizeDate(raw) {
  const s = String(raw);
  if (s.includes('T')) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d.toLocaleDateString('en-US');
  }
  return s;
}

// Sheets returns time-only values anchored to 1899-12-30 (its internal epoch),
// e.g. "1899-12-30T14:22:17.000Z". Extract the UTC time components directly.
function normalizeTime(raw) {
  const s = String(raw);
  if (s.includes('T')) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const h   = d.getUTCHours();
      const m   = String(d.getUTCMinutes()).padStart(2, '0');
      const sec = String(d.getUTCSeconds()).padStart(2, '0');
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12  = h % 12 || 12;
      return `${h12}:${m}:${sec} ${ampm}`;
    }
  }
  return s;
}

// ── PARSE SHEET ROWS → transaction objects ─────────────────────────────────
// Sheet columns: 0=TxnID 1=Date 2=Time 3=StoreID 4=CashierID 5=Line#
//                6=ItemCode 7=Desc 8=Qty 9=UnitPrice 10=LineTotal
//                11=PayMethod 12=Subtotal 13=Tax 14=TxnTotal 15=Notes
function parseSheetRows(rows) {
  const txnMap = {};
  rows.forEach(row => {
    const txnId = String(row[0]).trim();
    if (!txnId) return;
    if (!txnMap[txnId]) {
      txnMap[txnId] = {
        transactionId:    txnId,
        date:             normalizeDate(row[1]),
        time:             normalizeTime(row[2]),
        storeId:          String(row[3]),
        cashierId:        String(row[4]),
        paymentMethod:    String(row[11]),
        subtotal:         String(row[12] || '0'),
        tax:              String(row[13] || '0'),
        transactionTotal: String(row[14] || '0'),
        notes:            String(row[15] || ''),
        items:            [],
      };
    }
    txnMap[txnId].items.push({
      lineNumber:  Number(row[5]),
      itemCode:    String(row[6]),
      description: String(row[7]),
      quantity:    Number(row[8]),
      unitPrice:   String(row[9]),
      lineTotal:   String(row[10]),
    });
  });
  return Object.values(txnMap);
}

// ── DAILY REPORT ───────────────────────────────────────────────────────────
function DailyReport({ sessionTxns, appsScriptUrl }) {
  const todayStr = new Date().toLocaleDateString('en-US');

  const [historicalTxns, setHistoricalTxns] = useState([]);
  const [loading, setLoading]               = useState(false);
  const [fetchError, setFetchError]         = useState(null);
  const [selectedDate, setSelectedDate]     = useState(todayStr);

  // Fetch history from Google Sheets on mount (and on manual refresh)
  const fetchHistory = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res  = await fetch(appsScriptUrl);
      const json = await res.json();
      if (json.success) {
        setHistoricalTxns(parseSheetRows(json.rows));
      } else {
        setFetchError(json.error || 'Unknown error from sheet.');
      }
    } catch (err) {
      setFetchError(`Could not reach Google Sheets: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchHistory(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Merge session + historical, deduplicate by transaction ID
  const sessionIds = new Set(sessionTxns.map(t => t.transactionId));
  const allTxns    = [
    ...sessionTxns,
    ...historicalTxns.filter(t => !sessionIds.has(t.transactionId)),
  ];

  // All unique dates in the data, sorted newest first
  const allDates = [...new Set(allTxns.map(t => t.date))].sort((a, b) => {
    return new Date(b) - new Date(a);
  });

  // Transactions for the selected date
  const transactions = allTxns.filter(t => t.date === selectedDate);

  if (loading) {
    return <div className="report-empty"><div className="report-empty-icon">LOADING...</div><div>Fetching data from Google Sheets</div></div>;
  }

  // ── Aggregate totals
  const totalTxns    = transactions.length;
  const grossSales   = transactions.reduce((s, t) => s + parseFloat(t.subtotal), 0);
  const taxCollected = transactions.reduce((s, t) => s + parseFloat(t.tax), 0);
  const totalRev     = transactions.reduce((s, t) => s + parseFloat(t.transactionTotal), 0);

  // ── Items sold (aggregate across all transactions)
  const itemMap = {};
  transactions.forEach(txn => {
    txn.items.forEach(item => {
      if (!itemMap[item.itemCode]) {
        itemMap[item.itemCode] = { itemCode: item.itemCode, description: item.description, units: 0, revenue: 0 };
      }
      itemMap[item.itemCode].units   += item.quantity;
      itemMap[item.itemCode].revenue += parseFloat(item.lineTotal);
    });
  });
  const itemRows = Object.values(itemMap).sort((a, b) => b.revenue - a.revenue);

  // ── Revenue by category
  const catMap = {};
  transactions.forEach(txn => {
    txn.items.forEach(item => {
      const product = PRODUCTS.find(p => p.id === item.itemCode);
      const cat = product ? product.category : 'Other';
      catMap[cat] = (catMap[cat] || 0) + parseFloat(item.lineTotal);
    });
  });
  const catRows = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

  // ── Payment method breakdown
  const pmMap = {};
  transactions.forEach(txn => {
    pmMap[txn.paymentMethod] = (pmMap[txn.paymentMethod] || { count: 0, total: 0 });
    pmMap[txn.paymentMethod].count++;
    pmMap[txn.paymentMethod].total += parseFloat(txn.transactionTotal);
  });

  const noData = transactions.length === 0;

  return (
    <div className="report">

      {/* Header row: title + refresh */}
      <div className="report-header-row">
        <div className="report-header">DAILY PRODUCTIVITY REPORT</div>
        <button className="refresh-btn" onClick={fetchHistory} disabled={loading}>
          {loading ? 'LOADING...' : '⟳ REFRESH'}
        </button>
      </div>

      {/* Fetch error banner */}
      {fetchError && (
        <div className="status-msg error">{fetchError}</div>
      )}

      {/* Date filter */}
      {allDates.length > 0 && (
        <div className="date-filter">
          <span className="date-filter-label">DATE:</span>
          {allDates.map(d => (
            <button
              key={d}
              className={`date-tab ${d === selectedDate ? 'active' : ''}`}
              onClick={() => setSelectedDate(d)}
            >
              {d}{d === todayStr ? ' (today)' : ''}
            </button>
          ))}
        </div>
      )}

      {/* Empty state */}
      {noData && (
        <div className="report-empty">
          <div className="report-empty-icon">[ NO DATA ]</div>
          <div>No transactions found for {selectedDate}.</div>
        </div>
      )}

      {!noData && <>


      {/* Summary cards */}
      <div className="report-cards">
        <div className="r-card">
          <div className="r-card-label">TRANSACTIONS</div>
          <div className="r-card-value">{totalTxns}</div>
        </div>
        <div className="r-card">
          <div className="r-card-label">GROSS SALES</div>
          <div className="r-card-value">${fmt(grossSales)}</div>
        </div>
        <div className="r-card">
          <div className="r-card-label">TAX COLLECTED</div>
          <div className="r-card-value">${fmt(taxCollected)}</div>
        </div>
        <div className="r-card highlight">
          <div className="r-card-label">TOTAL REVENUE</div>
          <div className="r-card-value">${fmt(totalRev)}</div>
        </div>
      </div>

      <div className="report-columns">

        {/* Items sold */}
        <div className="report-section">
          <div className="report-section-title">ITEMS SOLD</div>
          <table className="r-table">
            <thead>
              <tr>
                <th>ITEM CODE</th>
                <th>DESCRIPTION</th>
                <th className="num">UNITS</th>
                <th className="num">REVENUE</th>
              </tr>
            </thead>
            <tbody>
              {itemRows.map(row => (
                <tr key={row.itemCode}>
                  <td className="code">{row.itemCode}</td>
                  <td>{row.description}</td>
                  <td className="num">{row.units}</td>
                  <td className="num">${fmt(row.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="report-right-col">

          {/* Category breakdown */}
          <div className="report-section">
            <div className="report-section-title">REVENUE BY CATEGORY</div>
            <table className="r-table">
              <thead>
                <tr><th>CATEGORY</th><th className="num">REVENUE</th><th className="num">SHARE</th></tr>
              </thead>
              <tbody>
                {catRows.map(([cat, rev]) => (
                  <tr key={cat}>
                    <td>{cat}</td>
                    <td className="num">${fmt(rev)}</td>
                    <td className="num">{fmt((rev / grossSales) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Payment methods */}
          <div className="report-section">
            <div className="report-section-title">PAYMENT METHODS</div>
            <table className="r-table">
              <thead>
                <tr><th>METHOD</th><th className="num">TXNS</th><th className="num">TOTAL</th></tr>
              </thead>
              <tbody>
                {Object.entries(pmMap).map(([method, data]) => (
                  <tr key={method}>
                    <td>{method}</td>
                    <td className="num">{data.count}</td>
                    <td className="num">${fmt(data.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </div>
      </div>

      {/* Transaction log */}
      <div className="report-section">
        <div className="report-section-title">TRANSACTION LOG</div>
        <table className="r-table">
          <thead>
            <tr>
              <th>TRANSACTION ID</th>
              <th>TIME</th>
              <th className="num">ITEMS</th>
              <th>CASHIER</th>
              <th>PAYMENT</th>
              <th className="num">SUBTOTAL</th>
              <th className="num">TAX</th>
              <th className="num">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {[...transactions].reverse().map(txn => (
              <tr key={txn.transactionId}>
                <td className="code">{txn.transactionId}</td>
                <td>{txn.time}</td>
                <td className="num">{txn.items.reduce((s, i) => s + i.quantity, 0)}</td>
                <td>{txn.cashierId}</td>
                <td>{txn.paymentMethod}</td>
                <td className="num">${txn.subtotal}</td>
                <td className="num">${txn.tax}</td>
                <td className="num highlight-cell">${txn.transactionTotal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      </>}
    </div>
  );
}

// ── APP ────────────────────────────────────────────────────────────────────
export default function App() {
  const [activeTab, setActiveTab]            = useState('pos');
  const [transactionId, setTransactionId]    = useState(newTransactionId);
  const [now, setNow]                        = useState(new Date());
  const [category, setCategory]              = useState('All');
  const [cartItems, setCartItems]            = useState([]);
  const [cashierId, setCashierId]            = useState('');
  const [paymentMethod, setPaymentMethod]    = useState('CASH');
  const [notes, setNotes]                    = useState('');
  const [status, setStatus]                  = useState(null);
  const [submitting, setSubmitting]          = useState(false);
  const [completedTxns, setCompletedTxns]    = useState([]);

  // Live clock
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // ── Cart logic ──────────────────────────────────────────────────────────
  function addToCart(product) {
    setCartItems(prev => {
      const exists = prev.find(i => i.itemCode === product.id);
      if (exists) {
        return prev.map(i => i.itemCode === product.id
          ? { ...i, quantity: i.quantity + 1, lineTotal: fmt((i.quantity + 1) * i.unitPrice) }
          : i
        );
      }
      return [...prev, {
        itemCode:    product.id,
        description: product.description,
        unitPrice:   product.price,
        quantity:    1,
        lineTotal:   fmt(product.price),
      }];
    });
  }

  function setQuantity(itemCode, raw) {
    const qty = parseInt(raw, 10);
    if (isNaN(qty) || qty < 0) return;
    if (qty === 0) {
      setCartItems(prev => prev.filter(i => i.itemCode !== itemCode));
    } else {
      setCartItems(prev => prev.map(i => i.itemCode === itemCode
        ? { ...i, quantity: qty, lineTotal: fmt(qty * i.unitPrice) }
        : i
      ));
    }
  }

  function removeItem(itemCode) {
    setCartItems(prev => prev.filter(i => i.itemCode !== itemCode));
  }

  function resetForm() {
    setCartItems([]);
    setCashierId('');
    setNotes('');
    setPaymentMethod('CASH');
    setTransactionId(newTransactionId());
    setStatus(null);
  }

  // ── Totals ──────────────────────────────────────────────────────────────
  const subtotal = cartItems.reduce((s, i) => s + parseFloat(i.lineTotal), 0);
  const tax      = subtotal * TAX_RATE;
  const total    = subtotal + tax;

  // ── Submit ──────────────────────────────────────────────────────────────
  async function handleSubmit() {
    if (cartItems.length === 0) { setStatus({ type: 'error', message: 'Add at least one item.' }); return; }
    if (!cashierId.trim())      { setStatus({ type: 'error', message: 'Cashier ID is required.' }); return; }

    setSubmitting(true);
    setStatus(null);

    const txnData = {
      transactionId,
      date:             now.toLocaleDateString('en-US'),
      time:             now.toLocaleTimeString('en-US'),
      storeId:          STORE_ID,
      cashierId:        cashierId.trim(),
      paymentMethod,
      subtotal:         fmt(subtotal),
      tax:              fmt(tax),
      transactionTotal: fmt(total),
      notes:            notes.trim(),
      items: cartItems.map((item, idx) => ({
        lineNumber:  idx + 1,
        itemCode:    item.itemCode,
        description: item.description,
        quantity:    item.quantity,
        unitPrice:   fmt(item.unitPrice),
        lineTotal:   item.lineTotal,
      })),
    };

    try {
      await fetch(APPS_SCRIPT_URL, {
        method:  'POST',
        mode:    'no-cors',
        headers: { 'Content-Type': 'text/plain' },
        body:    JSON.stringify(txnData),
      });

      // Record locally for the daily report
      setCompletedTxns(prev => [...prev, txnData]);
      setStatus({ type: 'success', message: `✔  Transaction ${transactionId} committed to Google Sheets.` });

      // Reset form after a moment so the cashier can start the next sale
      setTimeout(resetForm, 1800);
    } catch (err) {
      setStatus({ type: 'error', message: `Submit failed: ${err.message}` });
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────
  const filtered = category === 'All' ? PRODUCTS : PRODUCTS.filter(p => p.category === category);

  return (
    <div className="tps">

      {/* ── HEADER ── */}
      <header className="tps-header">
        <div className="hd-left">
          <span className="store-name">{STORE_NAME}</span>
          <span className="store-id">{STORE_ID}</span>
        </div>
        <div className="hd-center">TRANSACTION PROCESSING SYSTEM</div>
        <div className="hd-right">
          <span>{now.toLocaleDateString('en-US', { weekday:'short', year:'numeric', month:'short', day:'numeric' })}</span>
          <span className="clock">{now.toLocaleTimeString('en-US')}</span>
        </div>
      </header>

      {/* ── TAB BAR ── */}
      <div className="tab-bar">
        <button className={`tab ${activeTab === 'pos' ? 'active' : ''}`} onClick={() => setActiveTab('pos')}>
          POS ENTRY
        </button>
        <button className={`tab ${activeTab === 'report' ? 'active' : ''}`} onClick={() => setActiveTab('report')}>
          DAILY REPORT
          {completedTxns.length > 0 && <span className="tab-badge">{completedTxns.length}</span>}
        </button>
      </div>

      {/* ── POS VIEW ── */}
      {activeTab === 'pos' && (
        <div className="tps-body">

          {/* LEFT: Product catalog */}
          <section className="catalog">
            <div className="panel-title">PRODUCT CATALOG</div>
            <div className="cat-tabs">
              {CATEGORIES.map(c => (
                <button key={c} className={`cat-tab ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
                  {c}
                </button>
              ))}
            </div>
            <div className="product-grid">
              {filtered.map(p => (
                <button key={p.id} className="product-tile" onClick={() => addToCart(p)}>
                  <span className="pt-code">{p.id}</span>
                  <span className="pt-name">{p.name}</span>
                  <span className="pt-price">${fmt(p.price)}</span>
                </button>
              ))}
            </div>
          </section>

          {/* RIGHT: Transaction */}
          <section className="transaction">
            <div className="panel-title">
              TXN ID: <span className="txn-id">{transactionId}</span>
            </div>

            <div className="line-items">
              <div className="li-head">
                <span className="c-num">#</span>
                <span className="c-code">ITEM CODE</span>
                <span className="c-desc">DESCRIPTION</span>
                <span className="c-qty">QTY</span>
                <span className="c-unit">UNIT $</span>
                <span className="c-total">TOTAL</span>
                <span className="c-del"></span>
              </div>
              <div className="li-body">
                {cartItems.length === 0
                  ? <div className="empty-msg">— Select items from the catalog —</div>
                  : cartItems.map((item, idx) => (
                    <div key={item.itemCode} className="li-row">
                      <span className="c-num">{idx + 1}</span>
                      <span className="c-code">{item.itemCode}</span>
                      <span className="c-desc">{item.description}</span>
                      <span className="c-qty">
                        <input
                          type="number" min="0" value={item.quantity}
                          onChange={e => setQuantity(item.itemCode, e.target.value)}
                          className="qty-input"
                        />
                      </span>
                      <span className="c-unit">${fmt(item.unitPrice)}</span>
                      <span className="c-total">${item.lineTotal}</span>
                      <span className="c-del">
                        <button className="del-btn" onClick={() => removeItem(item.itemCode)} title="Remove">✕</button>
                      </span>
                    </div>
                  ))
                }
              </div>
            </div>

            <div className="totals">
              <div className="total-row"><span>SUBTOTAL</span><span>${fmt(subtotal)}</span></div>
              <div className="total-row"><span>TAX ({(TAX_RATE * 100).toFixed(3)}%)</span><span>${fmt(tax)}</span></div>
              <div className="total-row grand"><span>TOTAL DUE</span><span>${fmt(total)}</span></div>
            </div>

            <div className="txn-meta">
              <div className="meta-row">
                <label>CASHIER ID</label>
                <input type="text" value={cashierId} onChange={e => setCashierId(e.target.value)}
                  placeholder="e.g. EMP-042" className="meta-input" />
              </div>
              <div className="meta-row">
                <label>PAYMENT</label>
                <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} className="meta-select">
                  <option value="CASH">CASH</option>
                  <option value="CREDIT">CREDIT CARD</option>
                  <option value="DEBIT">DEBIT CARD</option>
                  <option value="MOBILE">MOBILE PAY</option>
                  <option value="CHECK">CHECK</option>
                </select>
              </div>
              <div className="meta-row">
                <label>NOTES</label>
                <input type="text" value={notes} onChange={e => setNotes(e.target.value)}
                  placeholder="Optional" className="meta-input" />
              </div>
            </div>

            {status && <div className={`status-msg ${status.type}`}>{status.message}</div>}

            <button className="submit-btn" onClick={handleSubmit} disabled={submitting || cartItems.length === 0}>
              {submitting ? 'PROCESSING...' : `SUBMIT  —  $${fmt(total)}`}
            </button>
          </section>

        </div>
      )}

      {/* ── REPORT VIEW ── */}
      {activeTab === 'report' && (
        <div className="report-view">
          <DailyReport sessionTxns={completedTxns} appsScriptUrl={APPS_SCRIPT_URL} />
        </div>
      )}

    </div>
  );
}
