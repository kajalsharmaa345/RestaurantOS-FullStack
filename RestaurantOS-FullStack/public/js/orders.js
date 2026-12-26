// RestaurantOS - Orders Management Module
import { getState, Icons, OrderStatusConfig, OrderTypeConfig, TAX_RATE, escapeHtml, formatCurrency, getTimeAgo } from './config.js';
import { getOrders, createOrder, updateOrderStatus, deleteOrder, getMenuItems, getTables } from './api.js';
import { showToast } from './toast.js';

let allOrders = [];
let allMenuItems = [];
let allTables = [];
let currentFilter = 'all';
let searchQuery = '';

export async function renderOrdersPage(container) {
    container.innerHTML = `
        <div class="page-header animate-slideUp">
            <div>
                <h1>${Icons.orders} Orders</h1>
                <p id="orders-subtitle">Track kitchen tickets and customer orders in real time</p>
            </div>
            <button class="btn btn-primary" id="new-order-btn">${Icons.plus} New Order</button>
        </div>

        <div class="filter-bar animate-slideUp">
            <div class="filter-search">
                <span>${Icons.search}</span>
                <input type="text" id="orders-search" placeholder="Search customer or order ID..." value="${escapeHtml(searchQuery)}">
            </div>
            <div id="status-filters" style="display: flex; gap: 0.45rem; flex-wrap: wrap;"></div>
        </div>

        <div id="orders-grid" class="orders-grid">
            <div class="loading-container" style="grid-column: 1 / -1;">
                <div class="loading-spinner"></div>
                <p>Loading orders...</p>
            </div>
        </div>
    `;

    document.getElementById('orders-search')?.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase();
        renderOrdersGrid();
    });

    document.getElementById('new-order-btn')?.addEventListener('click', () => openNewOrderModal());

    await loadOrdersData();
}

async function loadOrdersData() {
    try {
        const isStaff = ['admin', 'staff'].includes(getState().user?.role);
        const [orders, items, tables] = await Promise.all([
            getOrders(),
            getMenuItems(),
            isStaff ? getTables() : Promise.resolve([])
        ]);

        allOrders = orders || [];
        allMenuItems = items || [];
        allTables = tables || [];

        const subtitle = document.getElementById('orders-subtitle');
        if (subtitle) {
            const activeCount = allOrders.filter((o) => !['completed', 'cancelled'].includes(o.status)).length;
            subtitle.textContent = `${allOrders.length} total orders • ${activeCount} active`;
        }

        const filtersEl = document.getElementById('status-filters');
        if (filtersEl) {
            const statuses = ['all', 'pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
            filtersEl.innerHTML = statuses.map((status) => {
                const count = status === 'all' ? allOrders.length : allOrders.filter((o) => o.status === status).length;
                const label = status === 'all' ? 'All' : (OrderStatusConfig[status]?.label || status);
                return `
                    <button class="filter-btn ${currentFilter === status ? 'active' : ''}" data-status="${status}">
                        ${label} <span style="opacity: 0.72;">(${count})</span>
                    </button>
                `;
            }).join('');

            filtersEl.querySelectorAll('.filter-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                    currentFilter = btn.dataset.status;
                    filtersEl.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
                    btn.classList.add('active');
                    renderOrdersGrid();
                });
            });
        }

        renderOrdersGrid();
    } catch (error) {
        const grid = document.getElementById('orders-grid');
        if (grid) {
            grid.innerHTML = `<div class="loading-container" style="grid-column:1/-1;color:var(--danger);">${escapeHtml(error.message)}</div>`;
        }
    }
}

function renderOrdersGrid() {
    const grid = document.getElementById('orders-grid');
    if (!grid) return;

    const filtered = allOrders.filter((order) => {
        const matchesStatus = currentFilter === 'all' || order.status === currentFilter;
        const matchesSearch = !searchQuery ||
            order.customer_name.toLowerCase().includes(searchQuery) ||
            order.id.toLowerCase().includes(searchQuery);
        return matchesStatus && matchesSearch;
    });

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="loading-container" style="grid-column: 1 / -1;">
                <span style="font-size: 2.5rem; opacity: 0.4;">${Icons.orders}</span>
                <p>No orders found for this filter.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = filtered.map((order) => {
        const typeCfg = OrderTypeConfig[order.order_type] || OrderTypeConfig['dine-in'];
        const statusCfg = OrderStatusConfig[order.status] || OrderStatusConfig.pending;
        const items = order.order_items || [];
        return `
            <div class="order-card animate-slideUp" data-order-id="${escapeHtml(order.id)}">
                <div class="order-header">
                    <div class="order-info">
                        <div class="order-type-icon" style="background: ${typeCfg.bg};">${typeCfg.icon}</div>
                        <div>
                            <p class="order-id">#${escapeHtml(order.id.slice(0, 8))} • ${typeCfg.label}</p>
                            <h3 style="font-size: 1rem; font-weight: 700;">${escapeHtml(order.customer_name)}</h3>
                            ${order.table ? `<p class="order-table">Table ${order.table.table_number}</p>` : ''}
                        </div>
                    </div>
                    <span class="badge" style="background: ${statusCfg.bgColor}; color: ${statusCfg.color};">
                        ${statusCfg.icon} ${statusCfg.label}
                    </span>
                </div>

                <div class="order-items-preview">
                    ${items.slice(0, 3).map((item) => `
                        <div class="order-item-preview">
                            <span class="order-item-name">${item.quantity}x ${escapeHtml(item.menu_item?.name || 'Item')}</span>
                            <span class="order-item-price">${formatCurrency(Number(item.unit_price) * item.quantity)}</span>
                        </div>
                    `).join('')}
                    ${items.length > 3 ? `<p style="font-size: 0.74rem; color: var(--text-muted); margin-top: 0.25rem;">+${items.length - 3} more item(s)</p>` : ''}
                </div>

                <div class="order-footer">
                    <div class="order-time">
                        ${Icons.clock} ${getTimeAgo(order.created_at)}
                        <span class="badge badge-purple">${items.reduce((s, i) => s + i.quantity, 0)} qty</span>
                    </div>
                    <span class="order-total">${formatCurrency(order.total_amount)}</span>
                </div>
            </div>
        `;
    }).join('');

    grid.querySelectorAll('[data-order-id]').forEach((card) => {
        card.addEventListener('click', () => openOrderDetailsModal(card.dataset.orderId));
    });
}

function openOrderDetailsModal(orderId) {
    const order = allOrders.find((o) => o.id === orderId);
    if (!order) return;

    const canManage = ['admin', 'staff'].includes(getState().user?.role);
    const typeCfg = OrderTypeConfig[order.order_type] || OrderTypeConfig['dine-in'];
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal">
            <div class="modal-header">
                <div>
                    <h3 class="modal-title">${typeCfg.icon} ${escapeHtml(order.customer_name)}</h3>
                    <p style="font-size: 0.78rem; color: var(--text-muted);">
                        #${escapeHtml(order.id.slice(0, 8))} • ${typeCfg.label}${order.table ? ` • Table ${order.table.table_number}` : ''}
                    </p>
                </div>
                <button class="modal-close" type="button" data-close>${Icons.close}</button>
            </div>
            <div class="modal-body">
                ${canManage ? `
                    <div style="margin-bottom: 1.25rem;">
                        <p class="form-label">Update Status</p>
                        <div style="display: flex; flex-wrap: wrap; gap: 0.45rem;">
                            ${Object.entries(OrderStatusConfig).map(([key, cfg]) => `
                                <button type="button" class="btn btn-sm" data-set-status="${key}"
                                    style="${order.status === key
                                        ? `background: ${cfg.bgColor}; color: ${cfg.color}; border: 1.5px solid ${cfg.color};`
                                        : 'background: var(--bg-input); color: var(--text-secondary); border: 1px solid var(--border);'}">
                                    ${cfg.icon} ${cfg.label}
                                </button>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                ${order.customer_phone ? `<p style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 0.5rem;">${Icons.phone} ${escapeHtml(order.customer_phone)}</p>` : ''}
                ${order.notes ? `<div style="padding: 0.65rem 0.85rem; background: var(--bg-input); border-radius: var(--radius-md); font-size: 0.84rem; margin-bottom: 1rem;"><strong>Notes:</strong> ${escapeHtml(order.notes)}</div>` : ''}

                <p class="form-label">Items</p>
                <div style="margin-bottom: 1.15rem;">
                    ${(order.order_items || []).map((item) => `
                        <div class="list-row">
                            <div>
                                <p style="font-weight: 600; font-size: 0.9rem;">${escapeHtml(item.menu_item?.name || 'Item')}</p>
                                <p style="font-size: 0.75rem; color: var(--text-muted);">${item.quantity} × ${formatCurrency(item.unit_price)}</p>
                            </div>
                            <span style="font-weight: 700;">${formatCurrency(Number(item.unit_price) * item.quantity)}</span>
                        </div>
                    `).join('')}
                </div>

                <div style="border-top: 1px solid var(--border); padding-top: 0.85rem; font-size: 0.9rem;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 0.4rem;">
                        <span style="color: var(--text-muted);">Subtotal</span>
                        <span>${formatCurrency(order.subtotal)}</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 0.4rem;">
                        <span style="color: var(--text-muted);">GST / Tax (10%)</span>
                        <span>${formatCurrency(order.tax_amount)}</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; font-size: 1.12rem; font-weight: 800; border-top: 1px dashed var(--border); padding-top: 0.6rem; margin-top: 0.4rem;">
                        <span>Grand Total</span>
                        <span style="color: var(--primary-dark);">${formatCurrency(order.total_amount)}</span>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                ${canManage ? `<button class="btn btn-danger" type="button" id="delete-order-btn">${Icons.delete} Delete</button>` : ''}
                <button class="btn btn-secondary" style="margin-left: auto;" type="button" data-close>Close</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-close]')) overlay.remove();
    });

    overlay.querySelectorAll('[data-set-status]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            try {
                await updateOrderStatus(order.id, btn.dataset.setStatus);
                showToast(`Order marked ${btn.dataset.setStatus}`, 'success');
                overlay.remove();
                await loadOrdersData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });

    overlay.querySelector('#delete-order-btn')?.addEventListener('click', async () => {
        if (!confirm('Permanently delete this order?')) return;
        try {
            await deleteOrder(order.id);
            showToast('Order deleted', 'success');
            overlay.remove();
            await loadOrdersData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

function openNewOrderModal() {
    const availableItems = allMenuItems.filter((m) => m.is_available);
    if (availableItems.length === 0) {
        showToast('No available menu items to order.', 'error');
        return;
    }

    const user = getState().user;
    const isStaff = ['admin', 'staff'].includes(user?.role);
    const lineItems = [{ menu_item_id: availableItems[0].id, quantity: 1 }];
    let selectedType = 'dine-in';

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal">
            <div class="modal-header">
                <h3 class="modal-title">Create New Order</h3>
                <button class="modal-close" type="button" data-close>${Icons.close}</button>
            </div>
            <form class="modal-body" id="new-order-form">
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-label">Customer Name *</label>
                        <input type="text" class="form-input" id="new-customer-name" value="${escapeHtml(isStaff ? '' : (user?.full_name || ''))}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Phone</label>
                        <input type="tel" class="form-input" id="new-customer-phone" placeholder="+91 ...">
                    </div>
                </div>

                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-label">Order Type</label>
                        <div class="option-picker option-picker-3" id="order-type-picker">
                            ${Object.entries(OrderTypeConfig).map(([key, cfg]) => `
                                <button type="button" class="option-chip ${key === 'dine-in' ? 'active' : ''}" data-type="${key}">
                                    <div style="font-size:1.15rem;">${cfg.icon}</div>
                                    <div>${cfg.label}</div>
                                </button>
                            `).join('')}
                        </div>
                    </div>
                    ${isStaff ? `
                        <div class="form-group">
                            <label class="form-label">Assign Table (Dine-In)</label>
                            <select class="form-select" id="new-table-id">
                                <option value="">No Table</option>
                                ${allTables.map((t) => `
                                    <option value="${escapeHtml(t.id)}">Table ${t.table_number} (${t.capacity} seats • ${t.is_available ? 'Free' : 'Occupied'})</option>
                                `).join('')}
                            </select>
                        </div>
                    ` : '<div></div>'}
                </div>

                <div class="form-group">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.45rem;">
                        <label class="form-label" style="margin:0;">Order Items *</label>
                        <button type="button" class="btn btn-sm btn-secondary" id="add-order-line-btn">+ Add Dish</button>
                    </div>
                    <div id="new-order-lines"></div>
                </div>

                <div class="form-group">
                    <label class="form-label">Kitchen Notes</label>
                    <input type="text" class="form-input" id="new-order-notes" placeholder="Spice level, allergies, etc.">
                </div>

                <div style="border-top: 1px solid var(--border); padding-top: 0.85rem; font-size: 0.9rem;">
                    <div style="display:flex;justify-content:space-between;margin-bottom:0.25rem;">
                        <span style="color:var(--text-muted);">Subtotal</span>
                        <span id="order-calc-subtotal">₹0.00</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;margin-bottom:0.35rem;">
                        <span style="color:var(--text-muted);">GST / Tax (10%)</span>
                        <span id="order-calc-tax">₹0.00</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:1.12rem;font-weight:800;">
                        <span>Total</span>
                        <span style="color:var(--primary-dark);" id="order-calc-total">₹0.00</span>
                    </div>
                </div>
            </form>
            <div class="modal-footer">
                <button class="btn btn-secondary btn-block" type="button" data-close>Cancel</button>
                <button class="btn btn-primary btn-block" type="submit" form="new-order-form">Place Order</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-close]')) overlay.remove();
    });

    overlay.querySelectorAll('#order-type-picker .option-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedType = btn.dataset.type;
            overlay.querySelectorAll('#order-type-picker .option-chip').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    const linesContainer = overlay.querySelector('#new-order-lines');

    function updateTotals() {
        const subtotal = lineItems.reduce((sum, li) => {
            const item = availableItems.find((m) => m.id === li.menu_item_id);
            return sum + (item ? Number(item.price) * li.quantity : 0);
        }, 0);
        const tax = subtotal * TAX_RATE;
        overlay.querySelector('#order-calc-subtotal').textContent = formatCurrency(subtotal);
        overlay.querySelector('#order-calc-tax').textContent = formatCurrency(tax);
        overlay.querySelector('#order-calc-total').textContent = formatCurrency(subtotal + tax);
    }

    function renderLines() {
        linesContainer.innerHTML = lineItems.map((li, idx) => `
            <div style="display:flex;gap:0.5rem;align-items:center;margin-bottom:0.5rem;">
                <select class="form-select" data-line-select="${idx}" style="flex:1;">
                    ${availableItems.map((m) => `
                        <option value="${escapeHtml(m.id)}" ${m.id === li.menu_item_id ? 'selected' : ''}>
                            ${escapeHtml(m.name)} — ${formatCurrency(m.price)}
                        </option>
                    `).join('')}
                </select>
                <input type="number" min="1" max="99" value="${li.quantity}" class="form-input" data-line-qty="${idx}" style="width:74px;text-align:center;">
                <button type="button" class="btn btn-danger btn-sm" data-line-remove="${idx}" ${lineItems.length === 1 ? 'disabled' : ''}>${Icons.close}</button>
            </div>
        `).join('');

        linesContainer.querySelectorAll('[data-line-select]').forEach((sel) => {
            sel.addEventListener('change', () => {
                lineItems[Number(sel.dataset.lineSelect)].menu_item_id = sel.value;
                updateTotals();
            });
        });

        linesContainer.querySelectorAll('[data-line-qty]').forEach((inp) => {
            inp.addEventListener('input', () => {
                lineItems[Number(inp.dataset.lineQty)].quantity = Math.max(1, parseInt(inp.value, 10) || 1);
                updateTotals();
            });
        });

        linesContainer.querySelectorAll('[data-line-remove]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (lineItems.length > 1) {
                    lineItems.splice(Number(btn.dataset.lineRemove), 1);
                    renderLines();
                }
            });
        });

        updateTotals();
    }

    overlay.querySelector('#add-order-line-btn').addEventListener('click', () => {
        lineItems.push({ menu_item_id: availableItems[0].id, quantity: 1 });
        renderLines();
    });

    renderLines();

    overlay.querySelector('#new-order-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const tableSelect = overlay.querySelector('#new-table-id');
        const payload = {
            customer_name: overlay.querySelector('#new-customer-name').value.trim(),
            customer_phone: overlay.querySelector('#new-customer-phone').value.trim() || null,
            order_type: selectedType,
            table_id: selectedType === 'dine-in' && tableSelect?.value ? tableSelect.value : null,
            notes: overlay.querySelector('#new-order-notes').value.trim() || null,
            items: lineItems
        };

        try {
            await createOrder(payload);
            showToast('Order placed successfully!', 'success');
            overlay.remove();
            await loadOrdersData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}
