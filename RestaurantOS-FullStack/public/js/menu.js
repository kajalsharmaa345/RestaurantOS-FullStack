// RestaurantOS - Menu Management Module
import { getState, Icons, escapeHtml, formatCurrency, FALLBACK_FOOD_IMG } from './config.js';
import { getMenuItems, getCategories, createMenuItem, updateMenuItem, deleteMenuItem } from './api.js';
import { showToast } from './toast.js';

let currentCategory = 'all';
let searchQuery = '';
let allMenuItems = [];
let allCategories = [];
let editingItem = null;

export async function renderMenuPage(container) {
    const canManage = ['admin', 'staff'].includes(getState().user?.role);

    container.innerHTML = `
        <div class="page-header animate-slideUp">
            <div>
                <h1>${Icons.menu} Menu</h1>
                <p id="menu-count">Loading menu items...</p>
            </div>
            ${canManage ? `<button class="btn btn-primary" id="add-menu-item-btn">${Icons.plus} Add Item</button>` : ''}
        </div>

        <div class="filter-bar animate-slideUp">
            <div class="filter-search">
                <span>${Icons.search}</span>
                <input type="text" id="menu-search" placeholder="Search dishes or descriptions..." value="${escapeHtml(searchQuery)}">
            </div>
            <div id="category-filters" style="display: flex; gap: 0.45rem; flex-wrap: wrap;"></div>
        </div>

        <div id="menu-grid" class="menu-grid">
            <div class="loading-container" style="grid-column: 1 / -1;">
                <div class="loading-spinner"></div>
                <p>Loading menu...</p>
            </div>
        </div>
    `;

    document.getElementById('menu-search')?.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase();
        renderMenuGrid();
    });

    document.getElementById('add-menu-item-btn')?.addEventListener('click', () => openMenuItemModal());

    await loadMenuData();
}

async function loadMenuData() {
    try {
        const [items, categories] = await Promise.all([getMenuItems(), getCategories()]);
        allMenuItems = items || [];
        allCategories = categories || [];

        const countEl = document.getElementById('menu-count');
        if (countEl) countEl.textContent = `${allMenuItems.length} dishes across ${allCategories.length} categories`;

        const filtersEl = document.getElementById('category-filters');
        if (filtersEl) {
            filtersEl.innerHTML = `
                <button class="filter-btn ${currentCategory === 'all' ? 'active' : ''}" data-category="all">All</button>
                ${allCategories.map((cat) => `
                    <button class="filter-btn ${currentCategory === cat.id ? 'active' : ''}" data-category="${escapeHtml(cat.id)}">${escapeHtml(cat.name)}</button>
                `).join('')}
            `;
            filtersEl.querySelectorAll('.filter-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                    currentCategory = btn.dataset.category;
                    filtersEl.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
                    btn.classList.add('active');
                    renderMenuGrid();
                });
            });
        }

        renderMenuGrid();
    } catch (error) {
        const grid = document.getElementById('menu-grid');
        if (grid) {
            grid.innerHTML = `<div class="loading-container" style="grid-column:1/-1;color:var(--danger);">${escapeHtml(error.message)}</div>`;
        }
    }
}

function renderMenuGrid() {
    const canManage = ['admin', 'staff'].includes(getState().user?.role);
    const grid = document.getElementById('menu-grid');
    if (!grid) return;

    const filtered = allMenuItems.filter((item) => {
        const matchesCat = currentCategory === 'all' || item.category_id === currentCategory;
        const matchesSearch = !searchQuery ||
            item.name.toLowerCase().includes(searchQuery) ||
            (item.description && item.description.toLowerCase().includes(searchQuery));
        return matchesCat && matchesSearch;
    });

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="loading-container" style="grid-column: 1 / -1;">
                <span style="font-size: 2.5rem; opacity: 0.4;">${Icons.menu}</span>
                <p>No menu items match your filter.</p>
            </div>
        `;
        return;
    }

    grid.innerHTML = filtered.map((item) => {
        const category = allCategories.find((c) => c.id === item.category_id);
        return `
            <div class="menu-item-card animate-slideUp">
                <div class="menu-item-image">
                    <img src="${escapeHtml(item.image_url || FALLBACK_FOOD_IMG)}" alt="${escapeHtml(item.name)}"
                         onerror="this.onerror=null;this.src='${FALLBACK_FOOD_IMG}'">
                    ${canManage ? `
                        <div class="menu-item-availability">
                            <button class="availability-toggle ${item.is_available ? 'available' : 'unavailable'}"
                                    data-toggle-id="${escapeHtml(item.id)}" data-next="${!item.is_available}"
                                    title="${item.is_available ? 'Mark unavailable' : 'Mark available'}">
                                ${item.is_available ? Icons.check : Icons.x}
                            </button>
                        </div>
                    ` : !item.is_available ? `
                        <div class="menu-item-availability"><span class="badge badge-danger">Sold Out</span></div>
                    ` : ''}
                    <div class="menu-item-badges">
                        ${item.is_vegetarian ? `<span class="diet-badge" title="Vegetarian">${Icons.vegetarian}</span>` : ''}
                        ${item.is_vegan ? `<span class="diet-badge" title="Vegan">${Icons.vegan}</span>` : ''}
                        ${item.is_gluten_free ? `<span class="diet-badge" title="Gluten Free">${Icons.glutenFree}</span>` : ''}
                    </div>
                </div>
                <div class="menu-item-content">
                    <div class="menu-item-header">
                        <div>
                            <h3 class="menu-item-name">${escapeHtml(item.name)}</h3>
                            <p class="menu-item-category">${escapeHtml(category?.name || 'Uncategorized')}</p>
                        </div>
                        <span class="menu-item-price">${formatCurrency(item.price)}</span>
                    </div>
                    ${item.description ? `<p class="menu-item-description line-clamp-2">${escapeHtml(item.description)}</p>` : ''}
                    <div class="menu-item-meta">
                        <span>${Icons.clock} ${item.preparation_time || 15} min</span>
                        ${item.calories ? `<span>🔥 ${item.calories} cal</span>` : ''}
                        <span class="badge ${item.is_available ? 'badge-success' : 'badge-danger'}" style="margin-left:auto;">
                            ${item.is_available ? 'Available' : 'Unavailable'}
                        </span>
                    </div>
                    ${canManage ? `
                        <div class="menu-item-actions">
                            <button class="btn btn-info btn-sm" style="flex:1;" data-edit-id="${escapeHtml(item.id)}">${Icons.edit} Edit</button>
                            <button class="btn btn-danger btn-sm" style="flex:1;" data-delete-id="${escapeHtml(item.id)}">${Icons.delete} Delete</button>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');

    grid.querySelectorAll('[data-toggle-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.toggleId;
            const is_available = btn.dataset.next === 'true';
            try {
                await updateMenuItem(id, { is_available });
                const target = allMenuItems.find((i) => i.id === id);
                if (target) target.is_available = is_available;
                showToast(is_available ? 'Item marked available' : 'Item marked unavailable', 'success');
                renderMenuGrid();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });

    grid.querySelectorAll('[data-edit-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const item = allMenuItems.find((i) => i.id === btn.dataset.editId);
            if (item) openMenuItemModal(item);
        });
    });

    grid.querySelectorAll('[data-delete-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('Delete this menu item?')) return;
            try {
                await deleteMenuItem(btn.dataset.deleteId);
                showToast('Menu item deleted', 'success');
                await loadMenuData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });
}

function openMenuItemModal(item = null) {
    editingItem = item;
    const isEditing = Boolean(item);

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'menu-modal';
    overlay.innerHTML = `
        <div class="modal">
            <div class="modal-header">
                <h3 class="modal-title">${isEditing ? 'Edit Menu Item' : 'Add Menu Item'}</h3>
                <button class="modal-close" type="button" data-close>${Icons.close}</button>
            </div>
            <form class="modal-body" id="menu-item-form">
                <div class="form-group">
                    <label class="form-label">Dish Name *</label>
                    <input type="text" class="form-input" id="item-name" value="${escapeHtml(item?.name || '')}" required>
                </div>
                <div class="form-group">
                    <label class="form-label">Description</label>
                    <textarea class="form-input" id="item-description" rows="2">${escapeHtml(item?.description || '')}</textarea>
                </div>
                <div class="form-grid-3">
                    <div class="form-group">
                        <label class="form-label">Price (₹) *</label>
                        <input type="number" step="0.01" min="0" class="form-input" id="item-price" value="${item?.price ?? ''}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Prep Time (min)</label>
                        <input type="number" min="1" class="form-input" id="item-prep-time" value="${item?.preparation_time ?? 15}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Calories</label>
                        <input type="number" min="0" class="form-input" id="item-calories" value="${item?.calories ?? ''}">
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Category</label>
                    <select class="form-select" id="item-category">
                        <option value="">No Category</option>
                        ${allCategories.map((cat) => `
                            <option value="${escapeHtml(cat.id)}" ${item?.category_id === cat.id ? 'selected' : ''}>${escapeHtml(cat.name)}</option>
                        `).join('')}
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label">Image URL</label>
                    <input type="url" class="form-input" id="item-image" value="${escapeHtml(item?.image_url || '')}" placeholder="https://...">
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 1rem;">
                    <label class="form-checkbox"><input type="checkbox" id="item-available" ${item?.is_available !== false ? 'checked' : ''}> Available</label>
                    <label class="form-checkbox"><input type="checkbox" id="item-vegetarian" ${item?.is_vegetarian ? 'checked' : ''}> ${Icons.vegetarian} Veg</label>
                    <label class="form-checkbox"><input type="checkbox" id="item-vegan" ${item?.is_vegan ? 'checked' : ''}> ${Icons.vegan} Vegan</label>
                    <label class="form-checkbox"><input type="checkbox" id="item-gluten-free" ${item?.is_gluten_free ? 'checked' : ''}> ${Icons.glutenFree} GF</label>
                </div>
            </form>
            <div class="modal-footer">
                <button class="btn btn-secondary btn-block" type="button" data-close>Cancel</button>
                <button class="btn btn-primary btn-block" type="submit" form="menu-item-form">${isEditing ? 'Save Changes' : 'Add Dish'}</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-close]')) overlay.remove();
    });

    overlay.querySelector('#menu-item-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            name: document.getElementById('item-name').value.trim(),
            description: document.getElementById('item-description').value.trim() || null,
            price: parseFloat(document.getElementById('item-price').value),
            preparation_time: parseInt(document.getElementById('item-prep-time').value, 10) || 15,
            calories: document.getElementById('item-calories').value ? parseInt(document.getElementById('item-calories').value, 10) : null,
            category_id: document.getElementById('item-category').value || null,
            image_url: document.getElementById('item-image').value.trim() || null,
            is_available: document.getElementById('item-available').checked,
            is_vegetarian: document.getElementById('item-vegetarian').checked,
            is_vegan: document.getElementById('item-vegan').checked,
            is_gluten_free: document.getElementById('item-gluten-free').checked
        };

        try {
            if (editingItem) {
                await updateMenuItem(editingItem.id, payload);
                showToast('Menu item updated', 'success');
            } else {
                await createMenuItem(payload);
                showToast('Menu item added', 'success');
            }
            overlay.remove();
            await loadMenuData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}
