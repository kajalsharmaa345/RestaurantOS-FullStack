// RestaurantOS - Admin Panel Module
import { getState, Icons, escapeHtml, formatCurrency } from './config.js';
import { getAnalytics, getStaff, updateStaffRole, getCategories, createCategory, updateCategory, deleteCategory } from './api.js';
import { showToast } from './toast.js';

let activeTab = 'analytics';
let allCategories = [];

export async function renderAdminPage(container) {
    if (getState().user?.role !== 'admin') {
        container.innerHTML = `
            <div class="card loading-container">
                <span style="font-size: 2.5rem;">🔒</span>
                <h2>Access Denied</h2>
                <p>Admin privileges are required to view this panel.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="page-header animate-slideUp">
            <div>
                <h1>${Icons.admin} Admin Panel</h1>
                <p>Revenue analytics, staff roles, and menu categories</p>
            </div>
            <button class="btn btn-secondary" id="refresh-admin-btn">↻ Refresh</button>
        </div>

        <div id="admin-tabs" style="display:flex;gap:0.5rem;margin-bottom:1.35rem;flex-wrap:wrap;">
            <button class="filter-btn ${activeTab === 'analytics' ? 'active' : ''}" data-tab="analytics">${Icons.chart} Analytics</button>
            <button class="filter-btn ${activeTab === 'staff' ? 'active' : ''}" data-tab="staff">${Icons.users} Staff &amp; Roles</button>
            <button class="filter-btn ${activeTab === 'categories' ? 'active' : ''}" data-tab="categories">${Icons.settings} Categories</button>
        </div>

        <div id="admin-content"></div>
    `;

    container.querySelectorAll('#admin-tabs .filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            activeTab = btn.dataset.tab;
            container.querySelectorAll('#admin-tabs .filter-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            loadTabContent();
        });
    });

    document.getElementById('refresh-admin-btn')?.addEventListener('click', loadTabContent);
    await loadTabContent();
}

async function loadTabContent() {
    const content = document.getElementById('admin-content');
    if (!content) return;
    content.innerHTML = `<div class="loading-container"><div class="loading-spinner"></div></div>`;

    if (activeTab === 'analytics') return loadAnalyticsTab(content);
    if (activeTab === 'staff') return loadStaffTab(content);
    return loadCategoriesTab(content);
}

async function loadAnalyticsTab(container) {
    try {
        const analytics = await getAnalytics();
        const colors = ['#10b981', '#3b82f6', '#f59e0b'];
        container.innerHTML = `
            <div class="stats-grid animate-slideUp">
                <div class="stat-card">
                    <div class="stat-header"><div class="stat-icon success">${Icons.money}</div></div>
                    <div class="stat-value">${formatCurrency(analytics.totalRevenue)}</div>
                    <div class="stat-label">Total Revenue (30 days)</div>
                </div>
                <div class="stat-card">
                    <div class="stat-header"><div class="stat-icon primary">${Icons.orders}</div></div>
                    <div class="stat-value">${analytics.totalOrders}</div>
                    <div class="stat-label">Completed &amp; Active Orders</div>
                </div>
                <div class="stat-card">
                    <div class="stat-header"><div class="stat-icon info">${Icons.chart}</div></div>
                    <div class="stat-value">${formatCurrency(analytics.avgOrderValue)}</div>
                    <div class="stat-label">Average Order Value</div>
                </div>
            </div>

            <div class="two-col-grid animate-slideUp">
                <div class="card">
                    <div class="card-header">
                        <div>
                            <h3 class="card-title">Order Types</h3>
                            <p class="card-subtitle">Distribution across channels</p>
                        </div>
                    </div>
                    ${analytics.orderTypeBreakdown.map((t, i) => `
                        <div style="margin-bottom:1.1rem;">
                            <div style="display:flex;justify-content:space-between;margin-bottom:0.4rem;font-size:0.88rem;">
                                <span>${escapeHtml(t.type)}</span>
                                <strong>${t.count} (${t.percent.toFixed(1)}%)</strong>
                            </div>
                            <div style="height:10px;background:var(--bg-input);border-radius:999px;overflow:hidden;">
                                <div style="height:100%;width:${t.percent}%;background:${colors[i]};border-radius:999px;"></div>
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="card">
                    <div class="card-header">
                        <div>
                            <h3 class="card-title">Top Selling Dishes</h3>
                            <p class="card-subtitle">Ranked by units sold</p>
                        </div>
                    </div>
                    ${analytics.topItems.length > 0 ? analytics.topItems.map((item, i) => `
                        <div class="list-row">
                            <div style="display:flex;align-items:center;gap:0.75rem;">
                                <span class="rank-pill ${i === 0 ? 'top' : ''}">#${i + 1}</span>
                                <div>
                                    <p style="font-weight:600;font-size:0.9rem;">${escapeHtml(item.name)}</p>
                                    <p style="font-size:0.75rem;color:var(--text-muted);">${item.count} sold</p>
                                </div>
                            </div>
                            <span style="color:#059669;font-weight:700;">${formatCurrency(item.revenue)}</span>
                        </div>
                    `).join('') : '<p style="color:var(--text-muted);text-align:center;padding:1rem;">No item data yet.</p>'}
                </div>
            </div>
        `;
    } catch (err) {
        container.innerHTML = `<div class="card" style="color:var(--danger);">${escapeHtml(err.message)}</div>`;
    }
}

async function loadStaffTab(container) {
    try {
        const staff = (await getStaff()) || [];
        container.innerHTML = `
            <div class="card animate-slideUp">
                <div class="card-header">
                    <div>
                        <h3 class="card-title">Registered Accounts</h3>
                        <p class="card-subtitle">${staff.length} users in SQLite database</p>
                    </div>
                </div>
                <div>
                    ${staff.map((person) => `
                        <div class="list-row" style="padding:0.95rem 1rem;flex-wrap:wrap;">
                            <div style="display:flex;align-items:center;gap:0.85rem;">
                                <div class="user-avatar" style="${person.role === 'admin' ? '' : 'background:linear-gradient(135deg,#64748b,#475569);'}">
                                    ${escapeHtml((person.full_name || 'U').charAt(0).toUpperCase())}
                                </div>
                                <div>
                                    <p style="font-weight:700;font-size:0.95rem;">
                                        ${escapeHtml(person.full_name)} ${person.role === 'admin' ? '👑' : ''}
                                    </p>
                                    <p style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(person.email)}</p>
                                </div>
                            </div>
                            <select class="form-select" style="width:140px;" data-role-user="${escapeHtml(person.id)}">
                                <option value="admin" ${person.role === 'admin' ? 'selected' : ''}>Admin</option>
                                <option value="staff" ${person.role === 'staff' ? 'selected' : ''}>Staff</option>
                                <option value="customer" ${person.role === 'customer' ? 'selected' : ''}>Customer</option>
                            </select>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;

        container.querySelectorAll('[data-role-user]').forEach((select) => {
            select.addEventListener('change', async () => {
                try {
                    await updateStaffRole(select.dataset.roleUser, select.value);
                    showToast(`Updated role to ${select.value}`, 'success');
                    await loadStaffTab(container);
                } catch (err) {
                    showToast(err.message, 'error');
                    await loadStaffTab(container);
                }
            });
        });
    } catch (err) {
        container.innerHTML = `<div class="card" style="color:var(--danger);">${escapeHtml(err.message)}</div>`;
    }
}

async function loadCategoriesTab(container) {
    try {
        allCategories = (await getCategories()) || [];
        container.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.15rem;flex-wrap:wrap;gap:0.75rem;">
                <div>
                    <h3 style="font-size:1.05rem;font-weight:700;">Menu Categories</h3>
                    <p style="font-size:0.84rem;color:var(--text-muted);">${allCategories.length} categories configured</p>
                </div>
                <button class="btn btn-primary" id="add-category-btn">${Icons.plus} Add Category</button>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:1rem;">
                ${allCategories.map((cat) => `
                    <div class="card animate-scaleIn">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:0.8rem;">
                            <div class="stat-icon purple">${Icons.settings}</div>
                            <div style="display:flex;gap:0.4rem;">
                                <button class="btn btn-secondary btn-sm" data-edit-cat="${escapeHtml(cat.id)}">${Icons.edit}</button>
                                <button class="btn btn-danger btn-sm" data-del-cat="${escapeHtml(cat.id)}">${Icons.delete}</button>
                            </div>
                        </div>
                        <h4 style="font-size:1.05rem;font-weight:700;margin-bottom:0.25rem;">${escapeHtml(cat.name)}</h4>
                        <p style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:0.85rem;">${escapeHtml(cat.description || 'No description')}</p>
                        <div style="display:flex;align-items:center;gap:0.5rem;">
                            <span class="badge ${cat.is_active ? 'badge-success' : 'badge-danger'}">${cat.is_active ? 'Active' : 'Inactive'}</span>
                            <span style="font-size:0.75rem;color:var(--text-muted);">Order: ${cat.sort_order}</span>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

        container.querySelector('#add-category-btn')?.addEventListener('click', () => openCategoryModal(null, container));
        container.querySelectorAll('[data-edit-cat]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cat = allCategories.find((c) => c.id === btn.dataset.editCat);
                if (cat) openCategoryModal(cat, container);
            });
        });
        container.querySelectorAll('[data-del-cat]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (!confirm('Delete this category? Dishes inside will become uncategorized.')) return;
                try {
                    await deleteCategory(btn.dataset.delCat);
                    showToast('Category deleted', 'success');
                    await loadCategoriesTab(container);
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    } catch (err) {
        container.innerHTML = `<div class="card" style="color:var(--danger);">${escapeHtml(err.message)}</div>`;
    }
}

function openCategoryModal(cat, parentContainer) {
    const isEditing = Boolean(cat);
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
        <div class="modal">
            <div class="modal-header">
                <h3 class="modal-title">${isEditing ? 'Edit Category' : 'Add Category'}</h3>
                <button class="modal-close" type="button" data-close>${Icons.close}</button>
            </div>
            <form class="modal-body" id="category-form">
                <div class="form-group">
                    <label class="form-label">Category Name *</label>
                    <input type="text" class="form-input" id="cat-name" value="${escapeHtml(cat?.name || '')}" required>
                </div>
                <div class="form-group">
                    <label class="form-label">Description</label>
                    <textarea class="form-input" id="cat-desc" rows="2">${escapeHtml(cat?.description || '')}</textarea>
                </div>
                <div class="form-grid-2">
                    <div class="form-group">
                        <label class="form-label">Sort Order</label>
                        <input type="number" min="1" class="form-input" id="cat-sort" value="${cat?.sort_order ?? allCategories.length + 1}">
                    </div>
                    <div class="form-group" style="display:flex;align-items:flex-end;padding-bottom:0.65rem;">
                        <label class="form-checkbox">
                            <input type="checkbox" id="cat-active" ${cat?.is_active !== false ? 'checked' : ''}> Active
                        </label>
                    </div>
                </div>
            </form>
            <div class="modal-footer">
                <button class="btn btn-secondary btn-block" type="button" data-close>Cancel</button>
                <button class="btn btn-primary btn-block" type="submit" form="category-form">${isEditing ? 'Save Changes' : 'Create Category'}</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-close]')) overlay.remove();
    });

    overlay.querySelector('#category-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            name: overlay.querySelector('#cat-name').value.trim(),
            description: overlay.querySelector('#cat-desc').value.trim() || null,
            sort_order: parseInt(overlay.querySelector('#cat-sort').value, 10) || 1,
            is_active: overlay.querySelector('#cat-active').checked
        };
        try {
            if (isEditing) {
                await updateCategory(cat.id, payload);
                showToast('Category updated', 'success');
            } else {
                await createCategory(payload);
                showToast('Category created', 'success');
            }
            overlay.remove();
            await loadCategoriesTab(parentContainer);
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}
