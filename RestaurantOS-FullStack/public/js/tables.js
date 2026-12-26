// RestaurantOS - Tables Management Module
import { Icons, TableLocationConfig, escapeHtml } from './config.js';
import { getTables, createTable, updateTable, deleteTable } from './api.js';
import { showToast } from './toast.js';

let allTables = [];

export async function renderTablesPage(container) {
    container.innerHTML = `
        <div class="page-header animate-slideUp">
            <div>
                <h1>${Icons.tables} Tables</h1>
                <p id="tables-count">Loading floor tables...</p>
            </div>
            <button class="btn btn-primary" id="add-table-btn">${Icons.plus} Add Table</button>
        </div>

        <div class="stats-grid animate-slideUp" id="tables-stats"></div>

        <div id="tables-grid" class="tables-grid">
            <div class="loading-container" style="grid-column: 1 / -1;">
                <div class="loading-spinner"></div>
                <p>Loading tables...</p>
            </div>
        </div>
    `;

    document.getElementById('add-table-btn')?.addEventListener('click', () => openTableModal());
    await loadTablesData();
}

async function loadTablesData() {
    try {
        allTables = (await getTables()) || [];
        renderStatsAndGrid();
    } catch (error) {
        const grid = document.getElementById('tables-grid');
        if (grid) grid.innerHTML = `<div class="loading-container" style="grid-column:1/-1;color:var(--danger);">${escapeHtml(error.message)}</div>`;
    }
}

function renderStatsAndGrid() {
    const countEl = document.getElementById('tables-count');
    if (countEl) countEl.textContent = `${allTables.length} tables configured`;

    const available = allTables.filter((t) => t.is_available).length;
    const occupied = allTables.length - available;
    const seats = allTables.reduce((sum, t) => sum + Number(t.capacity || 0), 0);

    const statsEl = document.getElementById('tables-stats');
    if (statsEl) {
        statsEl.innerHTML = `
            <div class="stat-card"><div class="stat-value">${allTables.length}</div><div class="stat-label">Total Tables</div></div>
            <div class="stat-card"><div class="stat-value" style="color: var(--success);">${available}</div><div class="stat-label">Available</div></div>
            <div class="stat-card"><div class="stat-value" style="color: var(--danger);">${occupied}</div><div class="stat-label">Occupied</div></div>
            <div class="stat-card"><div class="stat-value">${seats}</div><div class="stat-label">Total Seats</div></div>
        `;
    }

    const grid = document.getElementById('tables-grid');
    if (!grid) return;

    if (allTables.length === 0) {
        grid.innerHTML = `<div class="loading-container" style="grid-column:1/-1;"><p>No tables added yet.</p></div>`;
        return;
    }

    grid.innerHTML = allTables.map((table) => {
        const locCfg = TableLocationConfig[table.location] || TableLocationConfig.indoor;
        return `
            <div class="table-card ${table.is_available ? '' : 'occupied'} animate-scaleIn">
                <div class="table-header">
                    <span class="badge badge-primary">${locCfg.icon} ${locCfg.label}</span>
                    <button class="table-status ${table.is_available ? 'available' : 'occupied'}"
                            data-toggle-id="${escapeHtml(table.id)}" data-next="${!table.is_available}"
                            title="${table.is_available ? 'Mark occupied' : 'Mark available'}">
                        ${table.is_available ? Icons.check : Icons.close}
                    </button>
                </div>
                <div class="table-number">T${table.table_number}</div>
                <div class="table-capacity">${Icons.users} ${table.capacity} seats • ${table.is_available ? 'Available' : 'Occupied'}</div>
                <div class="table-notes">${escapeHtml(table.notes || '')}</div>
                <div class="table-actions">
                    <button class="btn btn-secondary btn-sm" style="flex:1;" data-edit-id="${escapeHtml(table.id)}">${Icons.edit} Edit</button>
                    <button class="btn btn-danger btn-sm" data-delete-id="${escapeHtml(table.id)}">${Icons.delete}</button>
                </div>
            </div>
        `;
    }).join('');

    grid.querySelectorAll('[data-toggle-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.toggleId;
            const is_available = btn.dataset.next === 'true';
            try {
                await updateTable(id, { is_available });
                const target = allTables.find((t) => t.id === id);
                if (target) target.is_available = is_available;
                showToast(is_available ? 'Table marked available' : 'Table marked occupied', 'success');
                renderStatsAndGrid();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });

    grid.querySelectorAll('[data-edit-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const table = allTables.find((t) => t.id === btn.dataset.editId);
            if (table) openTableModal(table);
        });
    });

    grid.querySelectorAll('[data-delete-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('Delete this table?')) return;
            try {
                await deleteTable(btn.dataset.deleteId);
                showToast('Table deleted', 'success');
                await loadTablesData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });
}

function openTableModal(table = null) {
    const isEditing = Boolean(table);
    const maxNum = allTables.length > 0 ? Math.max(...allTables.map((t) => Number(t.table_number))) : 0;
    let selectedLocation = table?.location || 'indoor';

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal">
            <div class="modal-header">
                <h3 class="modal-title">${isEditing ? `Edit Table ${table.table_number}` : 'Add Table'}</h3>
                <button class="modal-close" type="button" data-close>${Icons.close}</button>
            </div>
            <form class="modal-body" id="table-form">
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-label">Table Number *</label>
                        <input type="number" min="1" class="form-input" id="table-number" value="${table?.table_number ?? maxNum + 1}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Capacity (Seats) *</label>
                        <input type="number" min="1" max="30" class="form-input" id="table-capacity" value="${table?.capacity ?? 4}" required>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Location</label>
                    <div class="option-picker option-picker-4" id="table-location-picker">
                        ${Object.entries(TableLocationConfig).map(([key, cfg]) => `
                            <button type="button" class="option-chip ${selectedLocation === key ? 'active' : ''}" data-loc="${key}">
                                <div style="font-size:1.15rem;">${cfg.icon}</div>
                                <div>${cfg.label}</div>
                            </button>
                        `).join('')}
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Notes</label>
                    <textarea class="form-input" id="table-notes" rows="2" placeholder="Window booth, near patio...">${escapeHtml(table?.notes || '')}</textarea>
                </div>
                <label class="form-checkbox">
                    <input type="checkbox" id="table-available" ${table?.is_available !== false ? 'checked' : ''}> Available for seating
                </label>
            </form>
            <div class="modal-footer">
                <button class="btn btn-secondary btn-block" type="button" data-close>Cancel</button>
                <button class="btn btn-primary btn-block" type="submit" form="table-form">${isEditing ? 'Update Table' : 'Add Table'}</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-close]')) overlay.remove();
    });

    overlay.querySelectorAll('#table-location-picker .option-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedLocation = btn.dataset.loc;
            overlay.querySelectorAll('#table-location-picker .option-chip').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    overlay.querySelector('#table-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            table_number: parseInt(overlay.querySelector('#table-number').value, 10),
            capacity: parseInt(overlay.querySelector('#table-capacity').value, 10),
            location: selectedLocation,
            notes: overlay.querySelector('#table-notes').value.trim() || null,
            is_available: overlay.querySelector('#table-available').checked
        };

        try {
            if (isEditing) {
                await updateTable(table.id, payload);
                showToast('Table updated', 'success');
            } else {
                await createTable(payload);
                showToast('Table created', 'success');
            }
            overlay.remove();
            await loadTablesData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}
