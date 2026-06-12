

// Global state
let transactions = [];
let currentFilter = "all";
let searchTerm = "";
let ratioChart = null;
let trendChart = null;

// INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
    loadTransactions();
    setupEventListeners();
    setupDateDefault();
});

// Setup default date to today
function setupDateDefault() {
    const dateInput = document.getElementById('txnDate');
    if (dateInput && !dateInput.value) {
        const today = new Date().toISOString().split('T')[0];
        dateInput.value = today;
    }
}

// STORAGE MANAGEMENT 
function loadTransactions() {
    const stored = localStorage.getItem("marketflow_pro_ledger");
    if (stored) {
        try {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
                transactions = parsed.filter(t => 
                    t && t.id && t.itemName && 
                    (t.type === 'sale' || t.type === 'purchase') && 
                    typeof t.amount === 'number'
                );
                // Sanitize missing fields
                transactions.forEach(t => {
                    if (!t.date) t.date = new Date(t.timestamp || Date.now()).toISOString().split('T')[0];
                    if (!t.notes) t.notes = '';
                    if (!t.timestamp) t.timestamp = Date.now();
                });
            } else {
                transactions = [];
            }
        } catch(e) {
            console.error("Failed to parse stored data:", e);
            transactions = [];
        }
    } else {
        // Load default demo data for first-time users
        loadDemoData();
    }
    renderAll();
}

function persistTransactions() {
    localStorage.setItem("marketflow_pro_ledger", JSON.stringify(transactions));
}

// RENDER FUNCTIONS 
function renderAll() {
    renderFilteredList();
    updateStatistics();
    updateCharts();
}

function getFilteredTransactions() {
    let filtered = [...transactions];
    
    // Apply type filter
    if (currentFilter !== "all") {
        filtered = filtered.filter(t => t.type === currentFilter);
    }
    
    // Apply search filter
    if (searchTerm.trim() !== "") {
        const term = searchTerm.toLowerCase();
        filtered = filtered.filter(t => 
            t.itemName.toLowerCase().includes(term) || 
            t.notes.toLowerCase().includes(term)
        );
    }
    
    // Sort by timestamp (newest first)
    return filtered.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

function renderFilteredList() {
    const filtered = getFilteredTransactions();
    const container = document.getElementById('transactionListContainer');
    
    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-inbox"></i>
                <p>No transactions found.<br>Add a new transaction to get started.</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    filtered.forEach(t => {
        const typeClass = t.type === 'sale' ? 'sale' : 'purchase';
        const typeIcon = t.type === 'sale' ? '📈' : '📉';
        const formattedAmount = `KES ${t.amount.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        const dateStr = t.date;
        const amountColor = t.type === 'sale' ? '#2e7d64' : '#c96f0e';
        
        html += `
            <div class="txn-item txn-type ${typeClass}" data-id="${t.id}">
                <div class="txn-info">
                    <div class="txn-title">
                        <i class="fas fa-${t.type === 'sale' ? 'hand-holding-usd' : 'truck'}"></i>
                        ${escapeHtml(t.itemName)}
                        <span style="font-size:0.75rem; opacity:0.7;">${typeIcon} ${t.type.toUpperCase()}</span>
                    </div>
                    <div class="txn-meta">
                        <span><i class="far fa-calendar-alt"></i> ${escapeHtml(dateStr)}</span>
                        <span><i class="fas fa-user"></i> ${escapeHtml(t.notes || '—')}</span>
                    </div>
                    <span class="profit-badge">${t.type === 'sale' ? '+ Income' : '- Expense'}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 12px;">
                    <div class="txn-amount" style="color: ${amountColor};">${formattedAmount}</div>
                    <button class="delete-btn" data-id="${t.id}" title="Delete transaction">
                        <i class="fas fa-trash-can"></i>
                    </button>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
    
    // Attach delete event listeners
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-id');
            if (id) deleteTransactionById(id);
        });
    });
}

function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function updateStatistics() {
    let totalSales = 0;
    let totalPurchases = 0;
    
    transactions.forEach(t => {
        if (t.type === 'sale') {
            totalSales += t.amount;
        } else {
            totalPurchases += t.amount;
        }
    });
    
    const netProfit = totalSales - totalPurchases;
    const txnCount = transactions.length;
    
    // Animate number updates
    animateNumber('totalSalesAmount', totalSales, true);
    animateNumber('totalPurchaseAmount', totalPurchases, true);
    animateNumber('netProfit', netProfit, true);
    animateNumber('txnCount', txnCount, false);
    
    // Color coding for profit
    const profitEl = document.getElementById('netProfit');
    if (profitEl) {
        if (netProfit < 0) {
            profitEl.style.color = '#d9534f';
        } else {
            profitEl.style.color = '#1a3a2a';
        }
    }
}

function animateNumber(elementId, targetValue, isCurrency = true) {
    const el = document.getElementById(elementId);
    if (!el) return;
    
    const currentText = el.innerText;
    let currentVal = parseFloat(currentText.replace(/[^0-9.-]/g, '')) || 0;
    const target = typeof targetValue === 'number' ? targetValue : 0;
    
    if (Math.abs(currentVal - target) < 0.01) {
        el.innerText = formatValue(target, isCurrency);
        return;
    }
    
    const duration = 400;
    const startTime = performance.now();
    const startVal = currentVal;
    const diff = target - startVal;
    
    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(1, elapsed / duration);
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const newVal = startVal + (diff * easeOut);
        el.innerText = formatValue(newVal, isCurrency);
        
        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            el.innerText = formatValue(target, isCurrency);
        }
    }
    
    requestAnimationFrame(update);
}

function formatValue(value, isCurrency) {
    if (isCurrency) {
        return `KES ${value.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    }
    return Math.floor(value).toLocaleString();
}

// CHART FUNCTIONS 
function updateCharts() {
    updateRatioChart();
    updateTrendChart();
}

function updateRatioChart() {
    let salesTotal = 0;
    let purchasesTotal = 0;
    
    transactions.forEach(t => {
        if (t.type === 'sale') salesTotal += t.amount;
        else purchasesTotal += t.amount;
    });
    
    const ctx = document.getElementById('ratioChart');
    if (!ctx) return;
    
    if (ratioChart) ratioChart.destroy();
    
    ratioChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Total Sales', 'Total Purchases'],
            datasets: [{
                data: [salesTotal, purchasesTotal],
                backgroundColor: ['#2a9d8f', '#f4a261'],
                borderWidth: 0,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { font: { size: 11 } }
                },
                tooltip: {
                    callbacks: {
                        label: (context) => {
                            const value = context.raw;
                            return `${context.label}: KES ${value.toLocaleString(undefined, {minimumFractionDigits: 2})}`;
                        }
                    }
                }
            }
        }
    });
}

function updateTrendChart() {
    // Get last 7 days
    const last7Days = [];
    const dailyProfit = new Map();
    
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().split('T')[0];
        last7Days.push(key);
        dailyProfit.set(key, 0);
    }
    
    // Calculate daily profit
    transactions.forEach(t => {
        if (t.date && dailyProfit.has(t.date)) {
            let val = dailyProfit.get(t.date);
            val += (t.type === 'sale' ? t.amount : -t.amount);
            dailyProfit.set(t.date, val);
        }
    });
    
    const profits = last7Days.map(d => dailyProfit.get(d) || 0);
    const labels = last7Days.map(d => d.slice(5)); // Show MM-DD
    
    const ctx = document.getElementById('trendChart');
    if (!ctx) return;
    
    if (trendChart) trendChart.destroy();
    
    trendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Net Profit (KES)',
                data: profits,
                borderColor: '#2c7840',
                backgroundColor: 'rgba(44, 120, 64, 0.1)',
                tension: 0.3,
                fill: true,
                pointBackgroundColor: '#ffb347',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                tooltip: {
                    callbacks: {
                        label: (context) => `KES ${context.raw.toFixed(2)}`
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: (value) => `KES ${value}`
                    }
                }
            }
        }
    });
}

//  TRANSACTION CRUD
function addTransaction(itemName, type, amount, date, notes) {
    // Validation
    if (!itemName || itemName.trim() === "") {
        showToast("❌ Item name is required", "#d9534f");
        return false;
    }
    
    if (isNaN(amount) || amount <= 0) {
        showToast("❌ Amount must be a positive number", "#d9534f");
        return false;
    }
    
    if (type !== 'sale' && type !== 'purchase') {
        showToast("❌ Invalid transaction type", "#d9534f");
        return false;
    }
    
    // Create transaction
    const finalDate = date || new Date().toISOString().split('T')[0];
    const newTransaction = {
        id: Date.now() + '-' + Math.random().toString(36).substr(2, 10),
        itemName: itemName.trim(),
        type: type,
        amount: parseFloat(amount),
        date: finalDate,
        notes: notes ? notes.trim() : '',
        timestamp: Date.now()
    };
    
    transactions.unshift(newTransaction);
    persistTransactions();
    renderAll();
    
    showToast(`✅ ${type === 'sale' ? 'Sale' : 'Purchase'} recorded successfully!`, "#2c7840");
    return true;
}

function deleteTransactionById(id) {
    const transaction = transactions.find(t => t.id === id);
    if (!transaction) return;
    
    transactions = transactions.filter(t => t.id !== id);
    persistTransactions();
    renderAll();
    showToast(`🗑️ Deleted: ${transaction.itemName}`, "#c96f0e");
}

function clearAllTransactions() {
    if (transactions.length === 0) {
        showToast("No transactions to clear", "#f0ad4e");
        return;
    }
    
    if (confirm("⚠️ PERMANENT ACTION: This will delete ALL transactions. This cannot be undone. Are you sure?")) {
        transactions = [];
        persistTransactions();
        renderAll();
        showToast("All transactions cleared", "#a96f3a");
    }
}

// DATA MANAGEMENT
function loadDemoData() {
    if (transactions.length > 0) {
        if (!confirm("Demo data will be ADDED to your existing transactions. Continue?")) {
            return;
        }
    }
    
    const demoSamples = [
        { itemName: "Fresh Tomatoes (crate)", type: "sale", amount: 3400, notes: "Sold to Mama Sara", date: getDateOffset(-1) },
        { itemName: "Onions (50kg bag)", type: "purchase", amount: 2200, notes: "Wakulima Market", date: getDateOffset(-2) },
        { itemName: "Spinach (bunch x 50)", type: "sale", amount: 1250, notes: "High demand day", date: getDateOffset(0) },
        { itemName: "Transport & Logistics", type: "purchase", amount: 600, notes: "Delivery to market", date: getDateOffset(-3) },
        { itemName: "Charcoal (bag)", type: "sale", amount: 1850, notes: "Evening sale", date: getDateOffset(-1) },
        { itemName: "Cooking Oil (20L)", type: "purchase", amount: 3100, notes: "Wholesale supplier", date: getDateOffset(-4) },
        { itemName: "Maize Flour (10kg)", type: "sale", amount: 950, notes: "Customer repeat", date: getDateOffset(-2) },
        { itemName: "Market stall fee", type: "purchase", amount: 350, notes: "Daily levy", date: getDateOffset(0) }
    ];
    
    for (const sample of demoSamples) {
        transactions.push({
            id: Date.now() + '-' + Math.random().toString(36).substr(2, 10) + sample.itemName,
            itemName: sample.itemName,
            type: sample.type,
            amount: sample.amount,
            date: sample.date,
            notes: sample.notes,
            timestamp: Date.now() - Math.floor(Math.random() * 10 * 24 * 60 * 60 * 1000)
        });
    }
    
    persistTransactions();
    renderAll();
    showToast(`📊 Added ${demoSamples.length} demo transactions`, "#2c7840");
}

function getDateOffset(daysOffset) {
    const date = new Date();
    date.setDate(date.getDate() + daysOffset);
    return date.toISOString().split('T')[0];
}

function exportToCSV() {
    if (transactions.length === 0) {
        showToast("No data to export", "#f0ad4e");
        return;
    }
    
    // CSV headers
    let csv = "ID,Item Name,Type,Amount (KES),Date,Notes,Timestamp\n";
    
    for (const t of transactions) {
        const row = [
            `"${t.id}"`,
            `"${t.itemName.replace(/"/g, '""')}"`,
            t.type,
            t.amount.toFixed(2),
            t.date,
            `"${(t.notes || '').replace(/"/g, '""')}"`,
            t.timestamp
        ].join(',');
        csv += row + "\n";
    }
    
    // Download
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `marketflow_export_${new Date().toISOString().slice(0,19)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    showToast(`📁 Exported ${transactions.length} transactions`, "#2c7840");
}

function importFromCSV(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        const content = e.target.result;
        const lines = content.split('\n');
        const headers = lines[0].split(',');
        
        let importedCount = 0;
        
        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            
            const values = parseCSVLine(lines[i]);
            if (values.length < 5) continue;
            
            // Try to map columns
            let itemName = values[1] ? values[1].replace(/^"|"$/g, '') : '';
            let type = values[2] ? values[2].toLowerCase().replace(/^"|"$/g, '') : '';
            let amount = parseFloat(values[3]);
            let date = values[4] ? values[4].replace(/^"|"$/g, '') : '';
            let notes = values[5] ? values[5].replace(/^"|"$/g, '') : '';
            
            if (itemName && (type === 'sale' || type === 'purchase') && !isNaN(amount) && amount > 0) {
                const newId = Date.now() + '-' + Math.random().toString(36).substr(2, 10) + i;
                transactions.push({
                    id: newId,
                    itemName: itemName,
                    type: type,
                    amount: amount,
                    date: date || new Date().toISOString().split('T')[0],
                    notes: notes || '',
                    timestamp: Date.now() - importedCount * 1000
                });
                importedCount++;
            }
        }
        
        if (importedCount > 0) {
            persistTransactions();
            renderAll();
            showToast(`✅ Imported ${importedCount} transactions`, "#2c7840");
        } else {
            showToast("No valid transactions found in file", "#f0ad4e");
        }
    };
    
    reader.readAsText(file);
}

function parseCSVLine(line) {
    const result = [];
    let inQuotes = false;
    let current = '';
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            result.push(current);
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current);
    return result;
}

// TOAST NOTIFICATION 
function showToast(message, bgColor) {
    const toast = document.createElement('div');
    toast.innerText = message;
    toast.style.cssText = `
        position: fixed;
        bottom: 30px;
        right: 30px;
        background: ${bgColor};
        color: white;
        padding: 14px 28px;
        border-radius: 60px;
        z-index: 9999;
        font-weight: 600;
        font-size: 0.9rem;
        box-shadow: 0 8px 20px rgba(0,0,0,0.2);
        animation: toastFade 2.5s ease forwards;
        pointer-events: none;
    `;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        if (toast && toast.remove) toast.remove();
    }, 2500);
}

//  EVENT LISTENERS
function setupEventListeners() {
    // Form submission
    const form = document.getElementById('transactionForm');
    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const itemName = document.getElementById('itemName').value;
            const type = document.getElementById('txnType').value;
            const amount = parseFloat(document.getElementById('amount').value);
            const date = document.getElementById('txnDate').value;
            const notes = document.getElementById('notes').value;
            
            if (addTransaction(itemName, type, amount, date, notes)) {
                form.reset();
                setupDateDefault();
                document.getElementById('itemName').focus();
            }
        });
    }
    
    // Clear all button
    const clearBtn = document.getElementById('clearAllBtn');
    if (clearBtn) clearBtn.addEventListener('click', clearAllTransactions);
    
    // Demo data button
    const demoBtn = document.getElementById('demoDataBtn');
    if (demoBtn) demoBtn.addEventListener('click', loadDemoData);
    
    // Export button
    const exportBtn = document.getElementById('exportDataBtn');
    if (exportBtn) exportBtn.addEventListener('click', exportToCSV);
    
    // Import button
    const importBtn = document.getElementById('importDataBtn');
    const importFile = document.getElementById('importFileInput');
    if (importBtn && importFile) {
        importBtn.addEventListener('click', () => importFile.click());
        importFile.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                importFromCSV(e.target.files[0]);
                importFile.value = '';
            }
        });
    }
    
    // Search input
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            searchTerm = e.target.value;
            renderFilteredList();
        });
    }
    
    // Filter buttons
    const filterBtns = document.querySelectorAll('.filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.getAttribute('data-filter');
            renderFilteredList();
        });
    });
    
    // Auto-refresh charts periodically
    setInterval(() => {
        if (ratioChart || trendChart) updateCharts();
    }, 5000);
}