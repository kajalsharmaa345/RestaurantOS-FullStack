// RestaurantOS - Reservations Management Module
import { getState, Icons, ReservationStatusConfig, escapeHtml } from './config.js';
import { getReservations, createReservation, updateReservation, deleteReservation, getTables } from './api.js';
import { showToast } from './toast.js';

let allReservations = [];
let allTables = [];
let currentFilter = 'all';
let searchQuery = '';
let selectedDate = getLocalToday();

function getLocalToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftDate(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTime(timeStr) {
    const [hRaw, min] = String(timeStr || '19:00').split(':');
    const h = parseInt(hRaw, 10);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const displayH = h > 12 ? h - 12 : (h === 0 ? 12 : h);
    return `${displayH}:${min} ${ampm}`;
}

export async function renderReservationsPage(container) {
    container.innerHTML = `
        <div class="page-header animate-slideUp">
            <div>
                <h1>${Icons.reservations} Reservations</h1>
                <p>Manage table bookings and guest schedules</p>
            </div>
            <button class="btn btn-primary" id="new-reservation-btn">${Icons.plus} New Reservation</button>
        </div>

        <div class="filter-bar animate-slideUp">
            <div class="filter-search">
                <span>${Icons.search}</span>
                <input type="text" id="res-search" placeholder="Search name, phone, or email..." value="${escapeHtml(searchQuery)}">
            </div>
            <div id="res-status-filters" style="display: flex; gap: 0.45rem; flex-wrap: wrap;"></div>
        </div>

        <div class="date-navigator animate-slideUp">
            <button class="btn btn-secondary btn-sm" id="prev-day-btn">${Icons.arrowLeft} Prev Day</button>
            <div style="display:flex;align-items:center;gap:0.5rem;">
                <span>${Icons.calendar}</span>
                <input type="date" id="date-picker" class="date-picker-input" value="${selectedDate}">
            </div>
            <button class="btn btn-secondary btn-sm" id="next-day-btn">Next Day ${Icons.arrowRight}</button>
            <button class="btn btn-info btn-sm" id="today-btn">Today</button>
        </div>

        <div id="reservations-list">
            <div class="loading-container">
                <div class="loading-spinner"></div>
                <p>Loading reservations...</p>
            </div>
        </div>
    `;

    const datePicker = document.getElementById('date-picker');

    document.getElementById('res-search')?.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase();
        renderReservationsList();
    });

    datePicker?.addEventListener('change', (e) => {
        selectedDate = e.target.value || getLocalToday();
        renderStatusFilters();
        renderReservationsList();
    });

    document.getElementById('prev-day-btn')?.addEventListener('click', () => {
        selectedDate = shiftDate(selectedDate, -1);
        datePicker.value = selectedDate;
        renderStatusFilters();
        renderReservationsList();
    });

    document.getElementById('next-day-btn')?.addEventListener('click', () => {
        selectedDate = shiftDate(selectedDate, 1);
        datePicker.value = selectedDate;
        renderStatusFilters();
        renderReservationsList();
    });

    document.getElementById('today-btn')?.addEventListener('click', () => {
        selectedDate = getLocalToday();
        datePicker.value = selectedDate;
        renderStatusFilters();
        renderReservationsList();
    });

    document.getElementById('new-reservation-btn')?.addEventListener('click', () => openReservationModal());

    await loadReservationsData();
}

async function loadReservationsData() {
    try {
        const isStaff = ['admin', 'staff'].includes(getState().user?.role);
        const [reservations, tables] = await Promise.all([
            getReservations(),
            isStaff ? getTables() : Promise.resolve([])
        ]);
        allReservations = reservations || [];
        allTables = tables || [];
        renderStatusFilters();
        renderReservationsList();
    } catch (error) {
        const list = document.getElementById('reservations-list');
        if (list) list.innerHTML = `<div class="loading-container" style="color:var(--danger);">${escapeHtml(error.message)}</div>`;
    }
}

function renderStatusFilters() {
    const el = document.getElementById('res-status-filters');
    if (!el) return;
    const dayItems = allReservations.filter((r) => r.reservation_date === selectedDate);
    const statuses = ['all', 'pending', 'confirmed', 'completed', 'cancelled'];
    el.innerHTML = statuses.map((status) => {
        const count = status === 'all' ? dayItems.length : dayItems.filter((r) => r.status === status).length;
        const label = status === 'all' ? 'All' : (ReservationStatusConfig[status]?.label || status);
        return `
            <button class="filter-btn ${currentFilter === status ? 'active' : ''}" data-status="${status}">
                ${label} <span style="opacity:0.72;">(${count})</span>
            </button>
        `;
    }).join('');

    el.querySelectorAll('.filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            currentFilter = btn.dataset.status;
            renderStatusFilters();
            renderReservationsList();
        });
    });
}

function renderReservationsList() {
    const canManage = ['admin', 'staff'].includes(getState().user?.role);
    const list = document.getElementById('reservations-list');
    if (!list) return;

    const filtered = allReservations.filter((r) => {
        const matchesDate = r.reservation_date === selectedDate;
        const matchesStatus = currentFilter === 'all' || r.status === currentFilter;
        const matchesSearch = !searchQuery ||
            (r.customer_name || '').toLowerCase().includes(searchQuery) ||
            (r.customer_phone || '').toLowerCase().includes(searchQuery) ||
            (r.customer_email || '').toLowerCase().includes(searchQuery);
        return matchesDate && matchesStatus && matchesSearch;
    });

    if (filtered.length === 0) {
        list.innerHTML = `
            <div class="card loading-container">
                <span style="font-size: 2.5rem; opacity: 0.4;">${Icons.calendar}</span>
                <p>No reservations for ${escapeHtml(formatDate(selectedDate))}.</p>
            </div>
        `;
        return;
    }

    list.innerHTML = filtered.map((res) => {
        const statusCfg = ReservationStatusConfig[res.status] || ReservationStatusConfig.pending;
        return `
            <div class="reservation-card animate-slideUp" data-res-id="${escapeHtml(res.id)}">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:1rem;">
                    <div style="display:flex;gap:1rem;align-items:flex-start;">
                        <div style="padding:0.9rem;border-radius:1rem;background:${statusCfg.bgColor};font-size:1.35rem;">
                            ${statusCfg.icon}
                        </div>
                        <div>
                            <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                                <h3 style="font-size:1.05rem;font-weight:700;">${escapeHtml(res.customer_name)}</h3>
                                <span class="badge" style="background:${statusCfg.bgColor};color:${statusCfg.color};">${statusCfg.label}</span>
                            </div>
                            <div style="display:flex;flex-wrap:wrap;gap:0.85rem;font-size:0.86rem;color:var(--text-secondary);">
                                <span style="font-weight:700;color:var(--primary-dark);">${Icons.clock} ${formatTime(res.reservation_time)}</span>
                                <span>${Icons.users} ${res.party_size} guests</span>
                                ${res.table ? `<span class="badge badge-purple">Table ${res.table.table_number}</span>` : ''}
                            </div>
                            <div style="display:flex;flex-wrap:wrap;gap:0.85rem;font-size:0.78rem;color:var(--text-muted);margin-top:0.35rem;">
                                ${res.customer_phone ? `<span>${Icons.phone} ${escapeHtml(res.customer_phone)}</span>` : ''}
                                ${res.customer_email ? `<span>${Icons.email} ${escapeHtml(res.customer_email)}</span>` : ''}
                            </div>
                        </div>
                    </div>

                    ${canManage ? `
                        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;" data-stop-prop>
                            ${res.status === 'pending' ? `
                                <button class="btn btn-info btn-sm" data-status-id="${escapeHtml(res.id)}" data-status="confirmed">${Icons.check} Confirm</button>
                                <button class="btn btn-danger btn-sm" data-status-id="${escapeHtml(res.id)}" data-status="cancelled">Cancel</button>
                            ` : res.status === 'confirmed' ? `
                                <button class="btn btn-success btn-sm" data-status-id="${escapeHtml(res.id)}" data-status="completed">${Icons.check} Complete</button>
                            ` : ''}
                            <button class="btn btn-secondary btn-sm" data-edit-id="${escapeHtml(res.id)}">${Icons.edit}</button>
                            <button class="btn btn-danger btn-sm" data-delete-id="${escapeHtml(res.id)}">${Icons.delete}</button>
                        </div>
                    ` : ''}
                </div>
                ${res.notes ? `<div style="margin-top:0.85rem;padding:0.65rem 0.85rem;background:var(--bg-input);border-radius:0.75rem;font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(res.notes)}</div>` : ''}
            </div>
        `;
    }).join('');

    list.querySelectorAll('[data-stop-prop]').forEach((el) => {
        el.addEventListener('click', (e) => e.stopPropagation());
    });

    list.querySelectorAll('[data-status-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            try {
                await updateReservation(btn.dataset.statusId, { status: btn.dataset.status });
                showToast(`Reservation marked ${btn.dataset.status}`, 'success');
                await loadReservationsData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });

    list.querySelectorAll('[data-edit-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const res = allReservations.find((r) => r.id === btn.dataset.editId);
            if (res) openReservationModal(res);
        });
    });

    list.querySelectorAll('[data-delete-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('Delete this reservation?')) return;
            try {
                await deleteReservation(btn.dataset.deleteId);
                showToast('Reservation deleted', 'success');
                await loadReservationsData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });

    if (canManage) {
        list.querySelectorAll('[data-res-id]').forEach((card) => {
            card.addEventListener('click', () => {
                const res = allReservations.find((r) => r.id === card.dataset.resId);
                if (res) openReservationModal(res);
            });
        });
    }
}

function openReservationModal(reservation = null) {
    const isEditing = Boolean(reservation);
    const user = getState().user;
    const isStaff = ['admin', 'staff'].includes(user?.role);
    let selectedStatus = reservation?.status || 'pending';

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal">
            <div class="modal-header">
                <h3 class="modal-title">${isEditing ? 'Edit Reservation' : 'New Reservation'}</h3>
                <button class="modal-close" type="button" data-close>${Icons.close}</button>
            </div>
            <form class="modal-body" id="reservation-form">
                <div class="form-group">
                    <label class="form-label">Guest Name *</label>
                    <input type="text" class="form-input" id="res-name" value="${escapeHtml(reservation?.customer_name || (isStaff ? '' : (user?.full_name || '')))}" required>
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-label">Phone *</label>
                        <input type="tel" class="form-input" id="res-phone" value="${escapeHtml(reservation?.customer_phone || '')}" placeholder="+91 ..." required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Email</label>
                        <input type="email" class="form-input" id="res-email" value="${escapeHtml(reservation?.customer_email || (isStaff ? '' : (user?.email || '')))}">
                    </div>
                </div>
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Date *</label>
                        <input type="date" class="form-input" id="res-date" value="${escapeHtml(reservation?.reservation_date || selectedDate)}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Time *</label>
                        <input type="time" class="form-input" id="res-time" value="${escapeHtml(reservation?.reservation_time || '19:00')}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Guests *</label>
                        <input type="number" min="1" max="30" class="form-input" id="res-guests" value="${reservation?.party_size ?? 2}" required>
                    </div>
                </div>
                ${isStaff ? `
                    <div class="form-group">
                        <label class="form-label">Assign Table</label>
                        <select class="form-select" id="res-table">
                            <option value="">No Table Assigned</option>
                            ${allTables.map((t) => `
                                <option value="${escapeHtml(t.id)}" ${reservation?.table_id === t.id ? 'selected' : ''}>
                                    Table ${t.table_number} (${t.capacity} seats • ${t.location})
                                </option>
                            `).join('')}
                        </select>
                    </div>
                ` : ''}
                ${isEditing && isStaff ? `
                    <div class="form-group">
                        <label class="form-label">Status</label>
                        <div style="display:flex;flex-wrap:wrap;gap:0.45rem;" id="res-status-picker">
                            ${Object.entries(ReservationStatusConfig).map(([key, cfg]) => `
                                <button type="button" class="btn btn-sm" data-res-status="${key}"
                                    style="${selectedStatus === key
                                        ? `background:${cfg.bgColor};color:${cfg.color};border:1.5px solid ${cfg.color};`
                                        : 'background:var(--bg-input);color:var(--text-secondary);border:1px solid var(--border);'}">
                                    ${cfg.icon} ${cfg.label}
                                </button>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
                <div class="form-group">
                    <label class="form-label">Special Requests</label>
                    <textarea class="form-input" id="res-notes" rows="2" placeholder="Birthday, high chair, window seat...">${escapeHtml(reservation?.notes || '')}</textarea>
                </div>
            </form>
            <div class="modal-footer">
                <button class="btn btn-secondary btn-block" type="button" data-close>Cancel</button>
                <button class="btn btn-primary btn-block" type="submit" form="reservation-form">${isEditing ? 'Update' : 'Book Table'}</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-close]')) overlay.remove();
    });

    overlay.querySelectorAll('#res-status-picker [data-res-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedStatus = btn.dataset.resStatus;
            overlay.querySelectorAll('#res-status-picker [data-res-status]').forEach((b) => {
                const k = b.dataset.resStatus;
                const c = ReservationStatusConfig[k];
                if (k === selectedStatus) {
                    b.style.background = c.bgColor;
                    b.style.color = c.color;
                    b.style.border = `1.5px solid ${c.color}`;
                } else {
                    b.style.background = 'var(--bg-input)';
                    b.style.color = 'var(--text-secondary)';
                    b.style.border = '1px solid var(--border)';
                }
            });
        });
    });

    overlay.querySelector('#reservation-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const tableSelect = overlay.querySelector('#res-table');
        const payload = {
            customer_name: overlay.querySelector('#res-name').value.trim(),
            customer_phone: overlay.querySelector('#res-phone').value.trim(),
            customer_email: overlay.querySelector('#res-email').value.trim() || null,
            reservation_date: overlay.querySelector('#res-date').value,
            reservation_time: overlay.querySelector('#res-time').value,
            party_size: parseInt(overlay.querySelector('#res-guests').value, 10),
            table_id: tableSelect?.value || null,
            notes: overlay.querySelector('#res-notes').value.trim() || null,
            status: selectedStatus
        };

        try {
            if (isEditing) {
                await updateReservation(reservation.id, payload);
                showToast('Reservation updated', 'success');
            } else {
                await createReservation(payload);
                selectedDate = payload.reservation_date;
                const datePicker = document.getElementById('date-picker');
                if (datePicker) datePicker.value = selectedDate;
                showToast('Reservation created!', 'success');
            }
            overlay.remove();
            await loadReservationsData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}
