/* Plastic Products Godown Stock Manager
 * All data persists in LocalStorage to keep the app offline-first.
 */

const STORAGE_KEYS = {
  products: 'godown_products_v1',
  history: 'godown_history_v1'
};

const defaultProducts = [
  { id: crypto.randomUUID(), name: 'NARMADHA', price: 50, incoming: 0, outgoing: 0 },
  { id: crypto.randomUUID(), name: 'MASS', price: 80, incoming: 0, outgoing: 0 },
  { id: crypto.randomUUID(), name: 'WHITE BUCKET', price: 20, incoming: 0, outgoing: 0 },
  { id: crypto.randomUUID(), name: 'RICE BUCKET', price: 60, incoming: 0, outgoing: 0 }
];

let products = [];
let history = [];

// DOM elements
const dashboardCardsEl = document.getElementById('dashboardCards');
const incomingForm = document.getElementById('incomingForm');
const outgoingForm = document.getElementById('outgoingForm');
const productForm = document.getElementById('productForm');
const incomingSelect = document.getElementById('incomingProduct');
const outgoingSelect = document.getElementById('outgoingProduct');
const incomingQty = document.getElementById('incomingQty');
const incomingPrice = document.getElementById('incomingPrice');
const outgoingQty = document.getElementById('outgoingQty');
const outgoingPrice = document.getElementById('outgoingPrice');
const outgoingTotalHint = document.getElementById('outgoingTotalHint');
const productNameInput = document.getElementById('productName');
const productPriceInput = document.getElementById('productPrice');
const productTableBody = document.getElementById('productTableBody');
const historyTableBody = document.getElementById('historyTableBody');
const todayTableBody = document.getElementById('todayTableBody');
const todayTotalCell = document.getElementById('todayTotalCell');
const downloadCsvBtn = document.getElementById('downloadCsvBtn');
const downloadPdfBtn = document.getElementById('downloadPdfBtn');

const todayKey = new Date().toISOString().split('T')[0];

init();

function init() {
  loadState();
  renderAll();
  attachEvents();
}

function loadState() {
  const savedProducts = localStorage.getItem(STORAGE_KEYS.products);
  const savedHistory = localStorage.getItem(STORAGE_KEYS.history);
  products = savedProducts ? JSON.parse(savedProducts) : defaultProducts;
  history = savedHistory ? JSON.parse(savedHistory) : [];
  // guarantee IDs for older data
  products = products.map(prod => ({ ...prod, id: prod.id || crypto.randomUUID() }));
}

function persistState() {
  localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
}

function attachEvents() {
  incomingForm.addEventListener('submit', handleIncomingSubmit);
  outgoingForm.addEventListener('submit', handleOutgoingSubmit);
  outgoingQty.addEventListener('input', updateOutgoingHint);
  outgoingPrice.addEventListener('input', updateOutgoingHint);
  outgoingSelect.addEventListener('change', syncOutgoingPrice);
  incomingSelect.addEventListener('change', syncIncomingPrice);
  productForm.addEventListener('submit', handleProductSave);
  productTableBody.addEventListener('input', handleInlinePriceEdit);
  downloadCsvBtn.addEventListener('click', downloadTodayCsv);
  downloadPdfBtn.addEventListener('click', downloadTodayPdf);
}

function renderAll() {
  updateProductOptions();
  renderDashboard();
  renderProductTable();
  renderHistoryTable();
  renderTodaySummary();
  updateOutgoingHint();
  syncIncomingPrice();
  syncOutgoingPrice();
}

function updateProductOptions() {
  [incomingSelect, outgoingSelect].forEach(select => {
    select.innerHTML = products
      .map(prod => `<option value="${prod.id}">${prod.name}</option>`)
      .join('');
  });
}

function renderDashboard() {
  const totalIncoming = products.reduce((sum, p) => sum + p.incoming, 0);
  const totalOutgoing = products.reduce((sum, p) => sum + p.outgoing, 0);
  const totalPending = totalIncoming - totalOutgoing;
  const todaysValue = getTodaysOutgoing().reduce((sum, tx) => sum + tx.totalValue, 0);
  const cards = [
    { label: 'Incoming Units', value: totalIncoming.toLocaleString() },
    { label: 'Outgoing Units', value: totalOutgoing.toLocaleString() },
    { label: 'Pending Units', value: totalPending.toLocaleString() },
    { label: 'Today’s Dispatch Value', value: `₹${todaysValue.toFixed(2)}` }
  ];
  dashboardCardsEl.innerHTML = cards
    .map(
      card => `
      <article class="card">
        <p class="stat-label">${card.label}</p>
        <p class="stat-value">${card.value}</p>
      </article>`
    )
    .join('');
}

function renderProductTable() {
  productTableBody.innerHTML = products
    .map(
      product => `
      <tr data-id="${product.id}">
        <td>${product.name}</td>
        <td>
          <input class="editable-input" type="number" min="0" step="0.01" value="${product.price}">
        </td>
        <td>${product.incoming}</td>
        <td>${product.outgoing}</td>
        <td>${product.incoming - product.outgoing}</td>
      </tr>`
    )
    .join('');
}

function renderHistoryTable() {
  const sortedHistory = [...history].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  historyTableBody.innerHTML = sortedHistory
    .map(
      entry => `
      <tr>
        <td>${formatDate(entry.date)}</td>
        <td>${entry.productName}</td>
        <td>${entry.type === 'incoming' ? 'Incoming' : 'Outgoing'}</td>
        <td>${entry.quantity}</td>
        <td>₹${entry.price.toFixed(2)}</td>
        <td>₹${entry.totalValue.toFixed(2)}</td>
      </tr>`
    )
    .join('');
}

function renderTodaySummary() {
  const todays = getTodaysOutgoing();
  todayTableBody.innerHTML = todays
    .map(
      tx => `
      <tr>
        <td>${tx.productName}</td>
        <td>${tx.quantity}</td>
        <td>₹${tx.price.toFixed(2)}</td>
        <td>₹${tx.totalValue.toFixed(2)}</td>
        <td>${new Date(tx.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
      </tr>`
    )
    .join('');
  const total = todays.reduce((sum, tx) => sum + tx.totalValue, 0);
  todayTotalCell.textContent = `₹${total.toFixed(2)}`;
}

function handleIncomingSubmit(event) {
  event.preventDefault();
  const productId = incomingSelect.value;
  const qty = Number(incomingQty.value);
  const price = Number(incomingPrice.value);
  if (!qty || qty <= 0) return alert('Quantity must be greater than zero.');

  const product = getProduct(productId);
  product.incoming += qty;
  product.price = price;

  history.push(createHistoryEntry(product, 'incoming', qty, price));
  persistAndRefresh();
  incomingForm.reset();
}

function handleOutgoingSubmit(event) {
  event.preventDefault();
  const productId = outgoingSelect.value;
  const qty = Number(outgoingQty.value);
  const price = Number(outgoingPrice.value);
  if (!qty || qty <= 0) return alert('Quantity must be greater than zero.');

  const product = getProduct(productId);
  const pending = product.incoming - product.outgoing;
  if (qty > pending) return alert('Not enough pending stock for this product.');

  product.outgoing += qty;
  product.price = price;

  history.push(createHistoryEntry(product, 'outgoing', qty, price));
  persistAndRefresh();
  outgoingForm.reset();
  updateOutgoingHint();
}

function handleProductSave(event) {
  event.preventDefault();
  const name = productNameInput.value.trim();
  const price = Number(productPriceInput.value);
  if (!name) return alert('Product name required.');

  const existing = products.find(
    p => p.name.toLowerCase() === name.toLowerCase()
  );
  if (existing) {
    existing.price = price;
    alert('Existing product price updated.');
  } else {
    products.push({
      id: crypto.randomUUID(),
      name,
      price,
      incoming: 0,
      outgoing: 0
    });
    alert('New product added.');
  }
  persistAndRefresh();
  productForm.reset();
}

function handleInlinePriceEdit(event) {
  if (event.target.matches('.editable-input')) {
    const tr = event.target.closest('tr');
    const product = getProduct(tr.dataset.id);
    const newPrice = Number(event.target.value);
    if (Number.isFinite(newPrice)) {
      product.price = newPrice;
      persistState();
      syncIncomingPrice();
      syncOutgoingPrice();
    }
  }
}

function updateOutgoingHint() {
  const qty = Number(outgoingQty.value) || 0;
  const price = Number(outgoingPrice.value) || 0;
  const total = qty * price;
  outgoingTotalHint.textContent = `Total value: ₹${total.toFixed(2)}`;
}

function syncIncomingPrice() {
  const product = getProduct(incomingSelect.value);
  if (product) incomingPrice.value = product.price;
}

function syncOutgoingPrice() {
  const product = getProduct(outgoingSelect.value);
  if (product) outgoingPrice.value = product.price;
  updateOutgoingHint();
}

function createHistoryEntry(product, type, quantity, price) {
  return {
    id: crypto.randomUUID(),
    productId: product.id,
    productName: product.name,
    type,
    quantity,
    price,
    totalValue: price * quantity,
    date: new Date().toISOString()
  };
}

function persistAndRefresh() {
  persistState();
  renderAll();
}

function getProduct(id) {
  return products.find(p => p.id === id);
}

function getTodaysOutgoing() {
  return history.filter(
    entry => entry.type === 'outgoing' && entry.date.startsWith(todayKey)
  );
}

function formatDate(iso) {
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function downloadTodayCsv() {
  const todays = getTodaysOutgoing();
  if (!todays.length) return alert('No outgoing records for today.');
  const header = ['Product', 'Quantity', 'Unit Price', 'Total', 'Time'];
  const rows = todays.map(tx => [
    tx.productName,
    tx.quantity,
    tx.price.toFixed(2),
    tx.totalValue.toFixed(2),
    new Date(tx.date).toLocaleTimeString()
  ]);
  const csvContent = [header, ...rows]
    .map(row => row.map(cell => `"${cell}"`).join(','))
    .join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `godown-summary-${todayKey}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function downloadTodayPdf() {
  const todays = getTodaysOutgoing();
  if (!todays.length) return alert('No outgoing records for today.');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.text('Plastic Products Godown — Today’s Outgoing Summary', 14, 20);
  doc.setFontSize(11);
  let y = 32;
  doc.text(`Date: ${todayKey}`, 14, y);
  y += 8;
  doc.text('Product', 14, y);
  doc.text('Qty', 80, y);
  doc.text('Unit Price', 100, y);
  doc.text('Total', 140, y);
  doc.text('Time', 180, y);
  y += 4;
  doc.line(14, y, 260, y);
  y += 8;
  todays.forEach(tx => {
    doc.text(tx.productName, 14, y);
    doc.text(String(tx.quantity), 80, y);
    doc.text(`₹${tx.price.toFixed(2)}`, 100, y);
    doc.text(`₹${tx.totalValue.toFixed(2)}`, 140, y);
    doc.text(new Date(tx.date).toLocaleTimeString(), 180, y);
    y += 8;
    if (y > 180) {
      doc.addPage();
      y = 20;
    }
  });
  const total = todays.reduce((sum, tx) => sum + tx.totalValue, 0);
  if (y > 180) {
    doc.addPage();
    y = 20;
  }
  doc.line(14, y, 260, y);
  y += 10;
  doc.setFontSize(14);
  doc.text(`Total Value: ₹${total.toFixed(2)}`, 14, y);
  doc.save(`godown-summary-${todayKey}.pdf`);
}

