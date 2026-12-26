// RestaurantOS - Dashboard Module
import { getState, Icons, OrderStatusConfig, OrderTypeConfig, escapeHtml, formatCurrency, getTimeAgo } from './config.js';
import { getAnalytics, getOrders } from './api.js';
import { navigateTo } from './router.js';

export async function renderDashboard(container) {
    const state = getState();
    const firstName = state.user?.full_name?.split(' ')[0] || 'User';

    container.innerHTML = `
        <div class="page-header animate-slideUp">
            <div>
                <h1>${Icons.dashboard} Dashboard</h1>
                <p>Welcome back, ${escapeHtml(firstName)}! Live snapshot of your restaurant.</p>
            </div>
            <button class="btn btn-primary" id="dash-new-order-btn">${Icons.plus} Manage Orders</button>
        </div>

        <div class="stats-grid" id="dashboard-stats">
            <div class="loading-container" style="grid-column: 1 / -1;">
                <div class="loading-spinner"></div>
                <p>Loading live metrics...</p>
            </div>
        </div>

        <div class="two-col-grid">
            <div class="card">
                <div class="card-header">
                    <div>
                        <h3 class="card-title">Hourly Orders</h3>
                        <p class="card-subtitle">Activity distribution (last 30 days)</p>
                    </div>
                    <span class="badge badge-success">${Icons.trending} Live SQLite</span>
                </div>
                <div id="hourly-bars" class="hourly-bars"></div>
            </div>

            <div class="card">
                <div class="card-header">
                    <div>
                        <h3 class="card-title">Order Type Breakdown</h3>
                        <p class="card-subtitle">Dine-in vs Takeaway vs Delivery</p>
                    </div>
                </div>
                <div id="status-breakdown"></div>
            </div>
        </div>

        <div class="two-col-grid">
            <div class="card" id="popular-items">
                <div class="card-header">
                    <div>
                        <h3 class="card-title">Top Selling Items</h3>
                        <p class="card-subtitle">Best performers (last 30 days)</p>
                    </div>
                </div>
                <div id="items-list"></div>
            </div>

            <div class="card" id="recent-orders">
                <div class="card-header">
                    <div>
                        <h3 class="card-title">Recent Orders</h3>
                        <p class="card-subtitle">Latest kitchen &amp; billing tickets</p>
                    </div>
                </div>
                <div id="orders-list"></div>
            </div>
        </div>
    `;

    document.getElementById('dash-new-order-btn')?.addEventListener('click', () => navigateTo('orders'));

    try {
        const [analytics, orders] = await Promise.all([getAnalytics(), getOrders()]);

        const statsContainer = document.getElementById('dashboard-stats');
        if (!statsContainer) return;

        statsContainer.innerHTML = `
            <div class="stat-card animate-slideUp">
                <div class="stat-header">
                    <div class="stat-icon success">${Icons.money}</div>
                    <span class="stat-change positive">30d Total</span>
                </div>
                <div class="stat-value">${formatCurrency(analytics.totalRevenue)}</div>
                <div class="stat-label">Revenue (Today: ${formatCurrency(analytics.todayRevenue)})</div>
            </div>

            <div class="stat-card animate-slideUp">
                <div class="stat-header">
                    <div class="stat-icon primary">${Icons.orders}</div>
                    <span class="stat-change positive">${analytics.todayOrders} today</span>
                </div>
                <div class="stat-value">${analytics.totalOrders}</div>
                <div class="stat-label">Orders (Avg: ${formatCurrency(analytics.avgOrderValue)})</div>
            </div>

            <div class="stat-card animate-slideUp">
                <div class="stat-header">
                    <div class="stat-icon info">${Icons.tables}</div>
                    <span class="stat-change neutral">${analytics.totalTables} total</span>
                </div>
                <div class="stat-value">${analytics.activeTables}</div>
                <div class="stat-label">Occupied Tables</div>
            </div>

            <div class="stat-card animate-slideUp">
                <div class="stat-header">
                    <div class="stat-icon purple">${Icons.reservations}</div>
                    <span class="stat-change ${analytics.pendingReservations > 0 ? 'negative' : 'positive'}">Action needed</span>
                </div>
                <div class="stat-value">${analytics.pendingReservations}</div>
                <div class="stat-label">Pending Reservations</div>
            </div>
        `;

        // Hourly bars
        const hourlyData = analytics.hourlyOrders || [];
        const maxOrders = Math.max(1, ...hourlyData.map((d) => d.orders));
        const hourlyBars = document.getElementById('hourly-bars');
        hourlyBars.innerHTML = hourlyData.map((d) => {
            const pct = d.orders > 0 ? Math.max(12, Math.round((d.orders / maxOrders) * 76)) : 4;
            return `
                <div class="hourly-col" title="${d.hour}:00 — ${d.orders} orders (${formatCurrency(d.revenue)})">
                    <span class="hourly-bar-count">${d.orders > 0 ? d.orders : ''}</span>
                    <div class="hourly-bar ${d.orders === 0 ? 'empty' : ''}" style="height: ${pct}%;"></div>
                    <span class="hourly-label">${d.hour}h</span>
                </div>
            `;
        }).join('');

        // Order type breakdown
        const barColors = ['#10b981', '#3b82f6', '#f59e0b'];
        const statusContainer = document.getElementById('status-breakdown');
        statusContainer.innerHTML = analytics.orderTypeBreakdown.map((type, i) => `
            <div style="margin-bottom: 1.15rem;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 0.45rem; font-size: 0.88rem;">
                    <span style="color: var(--text-secondary); font-weight: 500;">${escapeHtml(type.type)}</span>
                    <span style="color: var(--text-primary); font-weight: 700;">${type.count} (${type.percent.toFixed(1)}%)</span>
                </div>
                <div style="height: 10px; background: var(--bg-input); border-radius: 999px; overflow: hidden;">
                    <div style="height: 100%; width: ${type.percent}%; background: ${barColors[i]}; border-radius: 999px; transition: width 0.5s ease;"></div>
                </div>
            </div>
        `).join('');

        // Top selling items
        const itemsContainer = document.getElementById('items-list');
        itemsContainer.innerHTML = analytics.topItems.length > 0
            ? analytics.topItems.map((item, i) => `
                <div class="list-row">
                    <div style="display: flex; align-items: center; gap: 0.75rem;">
                        <span class="rank-pill ${i === 0 ? 'top' : ''}">#${i + 1}</span>
                        <div>
                            <p style="font-weight: 600; font-size: 0.9rem;">${escapeHtml(item.name)}</p>
                            <p style="font-size: 0.76rem; color: var(--text-muted);">${item.count} sold</p>
                        </div>
                    </div>
                    <span style="color: #059669; font-weight: 700; font-size: 0.9rem;">${formatCurrency(item.revenue)}</span>
                </div>
            `).join('')
            : `<p style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No sales recorded yet.</p>`;

        // Recent orders
        const ordersContainer = document.getElementById('orders-list');
        const recent = (orders || []).slice(0, 5);
        ordersContainer.innerHTML = recent.length > 0
            ? recent.map((order) => {
                const status = OrderStatusConfig[order.status] || OrderStatusConfig.pending;
                const typeCfg = OrderTypeConfig[order.order_type] || OrderTypeConfig['dine-in'];
                return `
                    <div class="list-row clickable" data-goto-orders="true">
                        <div style="display: flex; align-items: center; gap: 0.75rem;">
                            <span style="font-size: 1.25rem;">${typeCfg.icon}</span>
                            <div>
                                <p style="font-weight: 600; font-size: 0.9rem;">${escapeHtml(order.customer_name)}</p>
                                <p style="font-size: 0.75rem; color: var(--text-muted);">#${escapeHtml(order.id.slice(0, 8))} • ${getTimeAgo(order.created_at)}</p>
                            </div>
                        </div>
                        <div style="text-align: right;">
                            <p style="font-weight: 700; color: var(--primary-dark); font-size: 0.9rem;">${formatCurrency(order.total_amount)}</p>
                            <span class="badge" style="background: ${status.bgColor}; color: ${status.color};">${status.label}</span>
                        </div>
                    </div>
                `;
            }).join('')
            : `<p style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No recent orders.</p>`;

        ordersContainer.querySelectorAll('[data-goto-orders]').forEach((el) => {
            el.addEventListener('click', () => navigateTo('orders'));
        });
    } catch (error) {
        const statsContainer = document.getElementById('dashboard-stats');
        if (statsContainer) {
            statsContainer.innerHTML = `<div class="card" style="grid-column:1/-1;color:var(--danger);text-align:center;">Failed to load dashboard: ${escapeHtml(error.message)}</div>`;
        }
    }
}
