'use strict';

const http = require('node:http');
const path = require('node:path');
const { URL } = require('node:url');
const { openDatabase, uuid } = require('./db');
const {
    hashPassword,
    verifyPassword,
    signToken,
    verifyToken,
    getTokenFromRequest,
    sanitizeUser
} = require('./auth');
const {
    sendJson,
    sendError,
    readJsonBody,
    serveStaticFile,
    toBool,
    cleanString,
    parsePositiveNumber,
    parsePositiveInt,
    isValidEmail
} = require('./utils');

const PORT = parseInt(process.env.PORT || '3000', 10);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const TAX_RATE = 0.10;

const VALID_ROLES = new Set(['admin', 'staff', 'customer']);
const VALID_ORDER_TYPES = new Set(['dine-in', 'takeaway', 'delivery']);
const VALID_ORDER_STATUSES = new Set(['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled']);
const VALID_TABLE_LOCATIONS = new Set(['indoor', 'outdoor', 'patio', 'private']);
const VALID_RESERVATION_STATUSES = new Set(['pending', 'confirmed', 'completed', 'cancelled', 'no-show']);

const db = openDatabase({ reset: process.argv.includes('--reset-db') });

function formatMenuItem(row) {
    if (!row) return null;
    return {
        ...row,
        price: Number(row.price),
        is_available: Boolean(row.is_available),
        is_vegetarian: Boolean(row.is_vegetarian),
        is_vegan: Boolean(row.is_vegan),
        is_gluten_free: Boolean(row.is_gluten_free)
    };
}

function formatCategory(row) {
    if (!row) return null;
    return {
        ...row,
        is_active: Boolean(row.is_active)
    };
}

function formatTable(row) {
    if (!row) return null;
    return {
        ...row,
        is_available: Boolean(row.is_available)
    };
}

function getOrderWithDetails(orderId) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return null;

    const items = db.prepare(`
        SELECT oi.*, mi.image_url, mi.name AS current_menu_name
        FROM order_items oi
        LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
        WHERE oi.order_id = ?
    `).all(orderId).map((item) => ({
        id: item.id,
        order_id: item.order_id,
        menu_item_id: item.menu_item_id,
        quantity: item.quantity,
        unit_price: Number(item.unit_price),
        menu_item: {
            id: item.menu_item_id,
            name: item.item_name || item.current_menu_name || 'Item',
            image_url: item.image_url || null
        }
    }));

    const table = order.table_id
        ? formatTable(db.prepare('SELECT * FROM restaurant_tables WHERE id = ?').get(order.table_id))
        : null;

    return {
        ...order,
        subtotal: Number(order.subtotal),
        tax_amount: Number(order.tax_amount),
        total_amount: Number(order.total_amount),
        order_items: items,
        table
    };
}

function listOrdersForUser(user) {
    const rows = user.role === 'customer'
        ? db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY datetime(created_at) DESC').all(user.id)
        : db.prepare('SELECT * FROM orders ORDER BY datetime(created_at) DESC').all();

    return rows.map((row) => getOrderWithDetails(row.id));
}

function listReservationsForUser(user) {
    const baseSql = `
        SELECT r.*,
               t.table_number, t.capacity AS table_capacity, t.location AS table_location, t.is_available AS table_is_available
        FROM reservations r
        LEFT JOIN restaurant_tables t ON t.id = r.table_id
    `;
    const rows = user.role === 'customer'
        ? db.prepare(`${baseSql} WHERE r.user_id = ? ORDER BY r.reservation_date ASC, r.reservation_time ASC`).all(user.id)
        : db.prepare(`${baseSql} ORDER BY r.reservation_date ASC, r.reservation_time ASC`).all();

    return rows.map((r) => ({
        id: r.id,
        user_id: r.user_id,
        customer_name: r.customer_name,
        customer_phone: r.customer_phone,
        customer_email: r.customer_email,
        reservation_date: r.reservation_date,
        reservation_time: r.reservation_time,
        party_size: r.party_size,
        table_id: r.table_id,
        status: r.status,
        notes: r.notes,
        created_at: r.created_at,
        table: r.table_id ? {
            id: r.table_id,
            table_number: r.table_number,
            capacity: r.table_capacity,
            location: r.table_location,
            is_available: Boolean(r.table_is_available)
        } : null
    }));
}

function computeAnalytics() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const orders = db.prepare(`
        SELECT * FROM orders
        WHERE datetime(created_at) >= datetime(?) AND status != 'cancelled'
        ORDER BY datetime(created_at) DESC
    `).all(thirtyDaysAgo);

    const totalRevenue = Number(orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0).toFixed(2));
    const totalOrders = orders.length;
    const avgOrderValue = totalOrders > 0 ? Number((totalRevenue / totalOrders).toFixed(2)) : 0;

    const todayStr = new Date().toDateString();
    const todayOrders = orders.filter((o) => new Date(o.created_at).toDateString() === todayStr);
    const todayRevenue = Number(todayOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0).toFixed(2));

    // Top selling items (last 30 days, excluding cancelled orders)
    const topItemsRows = db.prepare(`
        SELECT oi.item_name AS name,
               SUM(oi.quantity) AS count,
               ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE datetime(o.created_at) >= datetime(?) AND o.status != 'cancelled'
        GROUP BY oi.item_name
        ORDER BY count DESC, revenue DESC
        LIMIT 5
    `).all(thirtyDaysAgo);

    const topItems = topItemsRows.map((row) => ({
        name: row.name,
        count: Number(row.count),
        revenue: Number(row.revenue)
    }));

    // Order type breakdown
    const dineIn = orders.filter((o) => o.order_type === 'dine-in').length;
    const takeaway = orders.filter((o) => o.order_type === 'takeaway').length;
    const delivery = orders.filter((o) => o.order_type === 'delivery').length;
    const safeTotal = totalOrders || 1;

    const orderTypeBreakdown = [
        { type: 'Dine-In', count: dineIn, percent: totalOrders ? (dineIn / safeTotal) * 100 : 0 },
        { type: 'Takeaway', count: takeaway, percent: totalOrders ? (takeaway / safeTotal) * 100 : 0 },
        { type: 'Delivery', count: delivery, percent: totalOrders ? (delivery / safeTotal) * 100 : 0 }
    ];

    // Hourly orders across all active orders (bucketed by local hour 10..22)
    const hourBuckets = {};
    for (let h = 11; h <= 21; h++) {
        hourBuckets[h] = { hour: String(h).padStart(2, '0'), orders: 0, revenue: 0 };
    }
    for (const o of orders) {
        const h = new Date(o.created_at).getHours();
        const clamped = Math.min(21, Math.max(11, h));
        hourBuckets[clamped].orders += 1;
        hourBuckets[clamped].revenue = Number((hourBuckets[clamped].revenue + Number(o.total_amount)).toFixed(2));
    }

    const activeTables = db.prepare('SELECT COUNT(*) AS count FROM restaurant_tables WHERE is_available = 0').get().count;
    const totalTables = db.prepare('SELECT COUNT(*) AS count FROM restaurant_tables').get().count;
    const pendingReservations = db.prepare("SELECT COUNT(*) AS count FROM reservations WHERE status = 'pending'").get().count;

    return {
        totalRevenue,
        totalOrders,
        avgOrderValue,
        todayRevenue,
        todayOrders: todayOrders.length,
        activeTables,
        totalTables,
        pendingReservations,
        topItems,
        orderTypeBreakdown,
        hourlyOrders: Object.values(hourBuckets)
    };
}

function getAuthenticatedUser(req) {
    const token = getTokenFromRequest(req);
    if (!token) return null;
    const payload = verifyToken(token);
    if (!payload?.sub) return null;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    return user || null;
}

function requireAuth(req, res, allowedRoles = null) {
    const user = getAuthenticatedUser(req);
    if (!user) {
        sendError(res, 401, 'Authentication required. Please sign in.');
        return null;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
        sendError(res, 403, 'You do not have permission to perform this action.');
        return null;
    }
    return user;
}

function handleApiError(res, error) {
    const status = error.statusCode || 500;
    const msg = error.message || 'Internal server error';
    if (msg.includes('UNIQUE constraint failed')) {
        sendError(res, 409, 'A record with that value already exists.');
        return;
    }
    if (msg.includes('FOREIGN KEY constraint failed')) {
        sendError(res, 400, 'Referenced record does not exist.');
        return;
    }
    if (status === 500) {
        console.error('[API ERROR]', error);
    }
    sendError(res, status, status === 500 ? 'Internal server error' : msg);
}

async function handleApiRequest(req, res, pathname, url) {
    const method = req.method.toUpperCase();

    // CORS headers for optional external frontend dev server
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

    if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    try {
        // Health check
        if (method === 'GET' && pathname === '/api/health') {
            return sendJson(res, 200, { status: 'ok', database: 'sqlite', timestamp: new Date().toISOString() });
        }

        // ---- AUTH ----
        if (method === 'POST' && pathname === '/api/auth/register') {
            const body = await readJsonBody(req);
            const fullName = cleanString(body.full_name, 120);
            const email = cleanString(body.email, 180)?.toLowerCase();
            const password = String(body.password || '');

            if (!fullName || fullName.length < 2) return sendError(res, 400, 'Full name is required (at least 2 characters).');
            if (!isValidEmail(email)) return sendError(res, 400, 'Please enter a valid email address.');
            if (password.length < 6) return sendError(res, 400, 'Password must be at least 6 characters long.');

            const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
            if (existing) return sendError(res, 409, 'An account with this email already exists.');

            const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
            const role = userCount === 0 ? 'admin' : 'staff';
            const id = uuid();

            db.prepare(`
                INSERT INTO users (id, full_name, email, password_hash, role)
                VALUES (?, ?, ?, ?, ?)
            `).run(id, fullName, email, hashPassword(password), role);

            const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
            const token = signToken({ sub: user.id, role: user.role, email: user.email });
            return sendJson(res, 201, { token, user: sanitizeUser(user) });
        }

        if (method === 'POST' && pathname === '/api/auth/login') {
            const body = await readJsonBody(req);
            const email = cleanString(body.email, 180)?.toLowerCase();
            const password = String(body.password || '');

            if (!email || !password) return sendError(res, 400, 'Email and password are required.');

            const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
            if (!user || !verifyPassword(password, user.password_hash)) {
                return sendError(res, 401, 'Invalid email or password.');
            }

            const token = signToken({ sub: user.id, role: user.role, email: user.email });
            return sendJson(res, 200, { token, user: sanitizeUser(user) });
        }

        if (method === 'GET' && pathname === '/api/auth/me') {
            const user = requireAuth(req, res);
            if (!user) return;
            return sendJson(res, 200, { user: sanitizeUser(user) });
        }

        if (method === 'POST' && pathname === '/api/auth/logout') {
            return sendJson(res, 200, { ok: true });
        }

        // ---- CATEGORIES ----
        if (method === 'GET' && pathname === '/api/categories') {
            const rows = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, name ASC').all();
            return sendJson(res, 200, rows.map(formatCategory));
        }

        if (method === 'POST' && pathname === '/api/categories') {
            const user = requireAuth(req, res, ['admin']);
            if (!user) return;
            const body = await readJsonBody(req);
            const name = cleanString(body.name, 80);
            if (!name) return sendError(res, 400, 'Category name is required.');
            const description = cleanString(body.description, 300);
            const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM categories').get().max_sort;
            const sortOrder = parsePositiveInt(body.sort_order, maxSort + 1);
            const isActive = body.is_active === undefined ? 1 : (toBool(body.is_active) ? 1 : 0);

            const id = uuid();
            db.prepare(`
                INSERT INTO categories (id, name, description, sort_order, is_active)
                VALUES (?, ?, ?, ?, ?)
            `).run(id, name, description, sortOrder, isActive);

            const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
            return sendJson(res, 201, formatCategory(created));
        }

        const catMatch = pathname.match(/^\/api\/categories\/([^/]+)$/);
        if (catMatch) {
            const id = catMatch[1];
            if (method === 'PUT' || method === 'PATCH') {
                const user = requireAuth(req, res, ['admin']);
                if (!user) return;
                const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
                if (!existing) return sendError(res, 404, 'Category not found.');
                const body = await readJsonBody(req);

                const name = body.name !== undefined ? cleanString(body.name, 80) : existing.name;
                if (!name) return sendError(res, 400, 'Category name cannot be empty.');
                const description = body.description !== undefined ? cleanString(body.description, 300) : existing.description;
                const sortOrder = body.sort_order !== undefined ? parsePositiveInt(body.sort_order, existing.sort_order) : existing.sort_order;
                const isActive = body.is_active !== undefined ? (toBool(body.is_active) ? 1 : 0) : existing.is_active;

                db.prepare(`
                    UPDATE categories SET name = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?
                `).run(name, description, sortOrder, isActive, id);

                return sendJson(res, 200, formatCategory(db.prepare('SELECT * FROM categories WHERE id = ?').get(id)));
            }
            if (method === 'DELETE') {
                const user = requireAuth(req, res, ['admin']);
                if (!user) return;
                const info = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
                if (info.changes === 0) return sendError(res, 404, 'Category not found.');
                return sendJson(res, 200, { deleted: true, id });
            }
        }

        // ---- MENU ITEMS ----
        if (method === 'GET' && pathname === '/api/menu-items') {
            const rows = db.prepare('SELECT * FROM menu_items ORDER BY name ASC').all();
            return sendJson(res, 200, rows.map(formatMenuItem));
        }

        if (method === 'POST' && pathname === '/api/menu-items') {
            const user = requireAuth(req, res, ['admin', 'staff']);
            if (!user) return;
            const body = await readJsonBody(req);
            const name = cleanString(body.name, 120);
            const price = parsePositiveNumber(body.price, null);
            if (!name) return sendError(res, 400, 'Menu item name is required.');
            if (price === null) return sendError(res, 400, 'Valid non-negative price is required.');

            const id = uuid();
            db.prepare(`
                INSERT INTO menu_items (
                    id, category_id, name, description, price, image_url,
                    preparation_time, calories, is_available, is_vegetarian, is_vegan, is_gluten_free
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
                id,
                cleanString(body.category_id, 80),
                name,
                cleanString(body.description, 500),
                Number(price.toFixed(2)),
                cleanString(body.image_url, 1000),
                parsePositiveInt(body.preparation_time, 15),
                body.calories ? parsePositiveInt(body.calories, null) : null,
                body.is_available === undefined ? 1 : (toBool(body.is_available) ? 1 : 0),
                toBool(body.is_vegetarian) ? 1 : 0,
                toBool(body.is_vegan) ? 1 : 0,
                toBool(body.is_gluten_free) ? 1 : 0
            );

            return sendJson(res, 201, formatMenuItem(db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id)));
        }

        const menuMatch = pathname.match(/^\/api\/menu-items\/([^/]+)$/);
        if (menuMatch) {
            const id = menuMatch[1];
            if (method === 'PUT' || method === 'PATCH') {
                const user = requireAuth(req, res, ['admin', 'staff']);
                if (!user) return;
                const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
                if (!existing) return sendError(res, 404, 'Menu item not found.');
                const body = await readJsonBody(req);

                const name = body.name !== undefined ? cleanString(body.name, 120) : existing.name;
                if (!name) return sendError(res, 400, 'Menu item name cannot be empty.');
                const price = body.price !== undefined ? parsePositiveNumber(body.price, null) : Number(existing.price);
                if (price === null) return sendError(res, 400, 'Valid non-negative price is required.');

                db.prepare(`
                    UPDATE menu_items SET
                        category_id = ?, name = ?, description = ?, price = ?, image_url = ?,
                        preparation_time = ?, calories = ?, is_available = ?,
                        is_vegetarian = ?, is_vegan = ?, is_gluten_free = ?
                    WHERE id = ?
                `).run(
                    body.category_id !== undefined ? cleanString(body.category_id, 80) : existing.category_id,
                    name,
                    body.description !== undefined ? cleanString(body.description, 500) : existing.description,
                    Number(price.toFixed(2)),
                    body.image_url !== undefined ? cleanString(body.image_url, 1000) : existing.image_url,
                    body.preparation_time !== undefined ? parsePositiveInt(body.preparation_time, 15) : existing.preparation_time,
                    body.calories !== undefined ? (body.calories ? parsePositiveInt(body.calories, null) : null) : existing.calories,
                    body.is_available !== undefined ? (toBool(body.is_available) ? 1 : 0) : existing.is_available,
                    body.is_vegetarian !== undefined ? (toBool(body.is_vegetarian) ? 1 : 0) : existing.is_vegetarian,
                    body.is_vegan !== undefined ? (toBool(body.is_vegan) ? 1 : 0) : existing.is_vegan,
                    body.is_gluten_free !== undefined ? (toBool(body.is_gluten_free) ? 1 : 0) : existing.is_gluten_free,
                    id
                );

                return sendJson(res, 200, formatMenuItem(db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id)));
            }
            if (method === 'DELETE') {
                const user = requireAuth(req, res, ['admin', 'staff']);
                if (!user) return;
                const info = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
                if (info.changes === 0) return sendError(res, 404, 'Menu item not found.');
                return sendJson(res, 200, { deleted: true, id });
            }
        }

        // ---- TABLES ----
        if (method === 'GET' && pathname === '/api/tables') {
            const user = requireAuth(req, res);
            if (!user) return;
            const rows = db.prepare('SELECT * FROM restaurant_tables ORDER BY table_number ASC').all();
            return sendJson(res, 200, rows.map(formatTable));
        }

        if (method === 'POST' && pathname === '/api/tables') {
            const user = requireAuth(req, res, ['admin', 'staff']);
            if (!user) return;
            const body = await readJsonBody(req);
            const tableNumber = parsePositiveInt(body.table_number, null);
            const capacity = parsePositiveInt(body.capacity, null);
            const location = VALID_TABLE_LOCATIONS.has(body.location) ? body.location : 'indoor';

            if (!tableNumber) return sendError(res, 400, 'Valid table number is required.');
            if (!capacity || capacity > 30) return sendError(res, 400, 'Capacity must be between 1 and 30.');

            const id = uuid();
            db.prepare(`
                INSERT INTO restaurant_tables (id, table_number, capacity, location, notes, is_available)
                VALUES (?, ?, ?, ?, ?, ?)
            `).run(
                id, tableNumber, capacity, location,
                cleanString(body.notes, 300),
                body.is_available === undefined ? 1 : (toBool(body.is_available) ? 1 : 0)
            );

            return sendJson(res, 201, formatTable(db.prepare('SELECT * FROM restaurant_tables WHERE id = ?').get(id)));
        }

        const tableMatch = pathname.match(/^\/api\/tables\/([^/]+)$/);
        if (tableMatch) {
            const id = tableMatch[1];
            if (method === 'PUT' || method === 'PATCH') {
                const user = requireAuth(req, res, ['admin', 'staff']);
                if (!user) return;
                const existing = db.prepare('SELECT * FROM restaurant_tables WHERE id = ?').get(id);
                if (!existing) return sendError(res, 404, 'Table not found.');
                const body = await readJsonBody(req);

                const tableNumber = body.table_number !== undefined ? parsePositiveInt(body.table_number, existing.table_number) : existing.table_number;
                const capacity = body.capacity !== undefined ? parsePositiveInt(body.capacity, existing.capacity) : existing.capacity;
                const location = body.location !== undefined && VALID_TABLE_LOCATIONS.has(body.location) ? body.location : existing.location;
                const notes = body.notes !== undefined ? cleanString(body.notes, 300) : existing.notes;
                const isAvailable = body.is_available !== undefined ? (toBool(body.is_available) ? 1 : 0) : existing.is_available;

                db.prepare(`
                    UPDATE restaurant_tables SET table_number = ?, capacity = ?, location = ?, notes = ?, is_available = ? WHERE id = ?
                `).run(tableNumber, capacity, location, notes, isAvailable, id);

                return sendJson(res, 200, formatTable(db.prepare('SELECT * FROM restaurant_tables WHERE id = ?').get(id)));
            }
            if (method === 'DELETE') {
                const user = requireAuth(req, res, ['admin', 'staff']);
                if (!user) return;
                const info = db.prepare('DELETE FROM restaurant_tables WHERE id = ?').run(id);
                if (info.changes === 0) return sendError(res, 404, 'Table not found.');
                return sendJson(res, 200, { deleted: true, id });
            }
        }

        // ---- ORDERS ----
        if (method === 'GET' && pathname === '/api/orders') {
            const user = requireAuth(req, res);
            if (!user) return;
            return sendJson(res, 200, listOrdersForUser(user));
        }

        if (method === 'POST' && pathname === '/api/orders') {
            const user = requireAuth(req, res);
            if (!user) return;
            const body = await readJsonBody(req);

            const customerName = cleanString(body.customer_name, 120) || user.full_name;
            const customerPhone = cleanString(body.customer_phone, 40);
            const orderType = VALID_ORDER_TYPES.has(body.order_type) ? body.order_type : 'dine-in';
            const tableId = cleanString(body.table_id, 80);
            const notes = cleanString(body.notes, 500);
            const rawItems = Array.isArray(body.items) ? body.items : [];

            if (!customerName) return sendError(res, 400, 'Customer name is required.');
            if (rawItems.length === 0) return sendError(res, 400, 'Order must contain at least one item.');

            // Compute prices strictly from authoritative menu_items table
            const resolvedItems = [];
            let subtotal = 0;
            for (const entry of rawItems) {
                const menuItem = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(String(entry.menu_item_id || ''));
                if (!menuItem) return sendError(res, 400, 'One or more selected menu items no longer exist.');
                const qty = parsePositiveInt(entry.quantity, null);
                if (!qty || qty > 99) return sendError(res, 400, 'Item quantity must be between 1 and 99.');
                const unitPrice = Number(menuItem.price);
                subtotal += unitPrice * qty;
                resolvedItems.push({ menuItem, qty, unitPrice });
            }

            subtotal = Number(subtotal.toFixed(2));
            const taxAmount = Number((subtotal * TAX_RATE).toFixed(2));
            const totalAmount = Number((subtotal + taxAmount).toFixed(2));
            const orderId = uuid();
            const nowIso = new Date().toISOString();

            db.prepare(`
                INSERT INTO orders (
                    id, user_id, customer_name, customer_phone, order_type, table_id,
                    status, subtotal, tax_amount, total_amount, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)
            `).run(orderId, user.id, customerName, customerPhone, orderType, tableId, subtotal, taxAmount, totalAmount, notes, nowIso, nowIso);

            const insertItem = db.prepare(`
                INSERT INTO order_items (id, order_id, menu_item_id, item_name, quantity, unit_price)
                VALUES (?, ?, ?, ?, ?, ?)
            `);
            for (const item of resolvedItems) {
                insertItem.run(uuid(), orderId, item.menuItem.id, item.menuItem.name, item.qty, item.unitPrice);
            }

            // Mark dine-in table occupied when creating an order
            if (orderType === 'dine-in' && tableId) {
                db.prepare('UPDATE restaurant_tables SET is_available = 0 WHERE id = ?').run(tableId);
            }

            return sendJson(res, 201, getOrderWithDetails(orderId));
        }

        const orderStatusMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
        if (orderStatusMatch && (method === 'PATCH' || method === 'PUT')) {
            const user = requireAuth(req, res, ['admin', 'staff']);
            if (!user) return;
            const id = orderStatusMatch[1];
            const body = await readJsonBody(req);
            if (!VALID_ORDER_STATUSES.has(body.status)) {
                return sendError(res, 400, 'Invalid order status.');
            }
            const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
            if (!existing) return sendError(res, 404, 'Order not found.');

            db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
                .run(body.status, new Date().toISOString(), id);

            // Free dine-in table automatically when completed or cancelled
            if (existing.table_id && (body.status === 'completed' || body.status === 'cancelled')) {
                const otherOpen = db.prepare(`
                    SELECT COUNT(*) AS count FROM orders
                    WHERE table_id = ? AND id != ? AND status NOT IN ('completed', 'cancelled')
                `).get(existing.table_id, id).count;
                if (otherOpen === 0) {
                    db.prepare('UPDATE restaurant_tables SET is_available = 1 WHERE id = ?').run(existing.table_id);
                }
            }

            return sendJson(res, 200, getOrderWithDetails(id));
        }

        const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
        if (orderMatch) {
            const id = orderMatch[1];
            if (method === 'GET') {
                const user = requireAuth(req, res);
                if (!user) return;
                const order = getOrderWithDetails(id);
                if (!order) return sendError(res, 404, 'Order not found.');
                if (user.role === 'customer' && order.user_id !== user.id) {
                    return sendError(res, 403, 'Forbidden.');
                }
                return sendJson(res, 200, order);
            }
            if (method === 'DELETE') {
                const user = requireAuth(req, res, ['admin', 'staff']);
                if (!user) return;
                const info = db.prepare('DELETE FROM orders WHERE id = ?').run(id);
                if (info.changes === 0) return sendError(res, 404, 'Order not found.');
                return sendJson(res, 200, { deleted: true, id });
            }
        }

        // ---- RESERVATIONS ----
        if (method === 'GET' && pathname === '/api/reservations') {
            const user = requireAuth(req, res);
            if (!user) return;
            return sendJson(res, 200, listReservationsForUser(user));
        }

        if (method === 'POST' && pathname === '/api/reservations') {
            const user = requireAuth(req, res);
            if (!user) return;
            const body = await readJsonBody(req);

            const customerName = cleanString(body.customer_name, 120);
            const customerPhone = cleanString(body.customer_phone, 40);
            const customerEmail = cleanString(body.customer_email, 180);
            const resDate = cleanString(body.reservation_date, 20);
            const resTime = cleanString(body.reservation_time, 10);
            const partySize = parsePositiveInt(body.party_size, null);
            const tableId = cleanString(body.table_id, 80);
            const notes = cleanString(body.notes, 500);

            if (!customerName) return sendError(res, 400, 'Customer name is required.');
            if (!customerPhone) return sendError(res, 400, 'Customer phone is required.');
            if (!resDate || !/^\d{4}-\d{2}-\d{2}$/.test(resDate)) return sendError(res, 400, 'Valid date (YYYY-MM-DD) is required.');
            if (!resTime || !/^\d{2}:\d{2}/.test(resTime)) return sendError(res, 400, 'Valid time (HH:MM) is required.');
            if (!partySize || partySize > 30) return sendError(res, 400, 'Party size must be between 1 and 30.');

            const id = uuid();
            db.prepare(`
                INSERT INTO reservations (
                    id, user_id, customer_name, customer_phone, customer_email,
                    reservation_date, reservation_time, party_size, table_id, status, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            `).run(id, user.id, customerName, customerPhone, customerEmail, resDate, resTime.slice(0, 5), partySize, tableId, notes);

            const created = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id);
            return sendJson(res, 201, created);
        }

        const resMatch = pathname.match(/^\/api\/reservations\/([^/]+)$/);
        if (resMatch) {
            const id = resMatch[1];
            if (method === 'PUT' || method === 'PATCH') {
                const user = requireAuth(req, res, ['admin', 'staff']);
                if (!user) return;
                const existing = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id);
                if (!existing) return sendError(res, 404, 'Reservation not found.');
                const body = await readJsonBody(req);

                const status = body.status !== undefined && VALID_RESERVATION_STATUSES.has(body.status)
                    ? body.status
                    : existing.status;

                db.prepare(`
                    UPDATE reservations SET
                        customer_name = ?, customer_phone = ?, customer_email = ?,
                        reservation_date = ?, reservation_time = ?, party_size = ?,
                        table_id = ?, status = ?, notes = ?
                    WHERE id = ?
                `).run(
                    body.customer_name !== undefined ? cleanString(body.customer_name, 120) : existing.customer_name,
                    body.customer_phone !== undefined ? cleanString(body.customer_phone, 40) : existing.customer_phone,
                    body.customer_email !== undefined ? cleanString(body.customer_email, 180) : existing.customer_email,
                    body.reservation_date !== undefined ? cleanString(body.reservation_date, 20) : existing.reservation_date,
                    body.reservation_time !== undefined ? cleanString(body.reservation_time, 10)?.slice(0, 5) : existing.reservation_time,
                    body.party_size !== undefined ? parsePositiveInt(body.party_size, existing.party_size) : existing.party_size,
                    body.table_id !== undefined ? cleanString(body.table_id, 80) : existing.table_id,
                    status,
                    body.notes !== undefined ? cleanString(body.notes, 500) : existing.notes,
                    id
                );

                return sendJson(res, 200, db.prepare('SELECT * FROM reservations WHERE id = ?').get(id));
            }
            if (method === 'DELETE') {
                const user = requireAuth(req, res, ['admin', 'staff']);
                if (!user) return;
                const info = db.prepare('DELETE FROM reservations WHERE id = ?').run(id);
                if (info.changes === 0) return sendError(res, 404, 'Reservation not found.');
                return sendJson(res, 200, { deleted: true, id });
            }
        }

        // ---- STAFF / PROFILES ----
        if (method === 'GET' && pathname === '/api/staff') {
            const user = requireAuth(req, res, ['admin']);
            if (!user) return;
            const rows = db.prepare('SELECT id, full_name, email, role, created_at FROM users ORDER BY datetime(created_at) ASC').all();
            return sendJson(res, 200, rows);
        }

        const staffRoleMatch = pathname.match(/^\/api\/staff\/([^/]+)\/role$/);
        if (staffRoleMatch && (method === 'PATCH' || method === 'PUT')) {
            const user = requireAuth(req, res, ['admin']);
            if (!user) return;
            const targetId = staffRoleMatch[1];
            const body = await readJsonBody(req);
            if (!VALID_ROLES.has(body.role)) {
                return sendError(res, 400, 'Role must be admin, staff, or customer.');
            }
            const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
            if (!target) return sendError(res, 404, 'User not found.');

            // Prevent accidentally removing the last admin account
            if (target.role === 'admin' && body.role !== 'admin') {
                const adminCount = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count;
                if (adminCount <= 1) {
                    return sendError(res, 400, 'Cannot demote the only remaining admin account.');
                }
            }

            db.prepare('UPDATE users SET role = ? WHERE id = ?').run(body.role, targetId);
            return sendJson(res, 200, sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(targetId)));
        }

        // ---- ANALYTICS ----
        if (method === 'GET' && pathname === '/api/analytics') {
            const user = requireAuth(req, res, ['admin', 'staff']);
            if (!user) return;
            return sendJson(res, 200, computeAnalytics());
        }

        // Unmatched API route
        sendError(res, 404, `API endpoint not found: ${method} ${pathname}`);
    } catch (error) {
        handleApiError(res, error);
    }
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) {
        await handleApiRequest(req, res, pathname, url);
        return;
    }

    serveStaticFile(req, res, PUBLIC_DIR, pathname);
});

server.listen(PORT, () => {
    console.log('');
    console.log('====================================================');
    console.log('  RestaurantOS Full-Stack Server is Running!');
    console.log(`  URL: http://localhost:${PORT}`);
    console.log('  Demo Logins:');
    console.log('    Admin : admin@restaurantos.com / admin123');
    console.log('    Staff : staff@restaurantos.com / staff123');
    console.log('    Guest : guest@restaurantos.com / guest123');
    console.log('====================================================');
    console.log('');
});

process.on('SIGINT', () => {
    db.close();
    server.close(() => process.exit(0));
});
