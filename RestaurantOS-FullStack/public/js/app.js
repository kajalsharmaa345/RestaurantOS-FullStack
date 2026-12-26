// RestaurantOS - Main Application Entry Point
import { getState, Icons, escapeHtml, getTimeAgo } from './config.js';
import { checkAuth, signOut } from './auth.js';
import { renderLandingPage } from './landing.js';
import { navigateTo, getAllowedPages } from './router.js';
import { getOrders, getReservations } from './api.js';

const appEl = document.getElementById('app');

async function startAuthenticatedApp() {
    const user = getState().user;
    const allowed = getAllowedPages(user?.role);
    const defaultPage = allowed[0]?.[0] || 'menu';

    appEl.innerHTML = `
        <div class="app-layout">
            <div class="sidebar-overlay" id="sidebar-overlay"></div>

            <aside class="sidebar" id="sidebar">
                <div class="sidebar-header">
                    <div class="sidebar-logo">
                        <div class="sidebar-logo-icon">🍽️</div>
                        <div>
                            <h1>RestaurantOS</h1>
                            <span>Full-Stack Console</span>
                        </div>
                    </div>
                </div>

                <nav class="sidebar-nav">
                    <p class="nav-section-title">Navigation</p>
                    ${allowed.map(([key, cfg]) => `
                        <div class="nav-item ${key === defaultPage ? 'active' : ''}" data-page="${key}">
                            <div class="nav-item-icon">${cfg.icon}</div>
                            <span>${cfg.title}</span>
                        </div>
                    `).join('')}
                </nav>

                <div class="sidebar-footer">
                    <div class="user-info">
                        <div class="user-avatar">${escapeHtml((user?.full_name || 'U').charAt(0).toUpperCase())}</div>
                        <div>
                            <p class="user-name">${escapeHtml(user?.full_name || 'User')}</p>
                            <p class="user-role">${escapeHtml(user?.role || 'customer')}</p>
                        </div>
                    </div>
                    <button class="logout-btn" id="logout-btn">${Icons.logout} Sign Out</button>
                </div>
            </aside>

            <div class="main-content" id="main-content">
                <header class="header">
                    <div class="header-left">
                        <button class="menu-toggle" id="menu-toggle" aria-label="Toggle Menu">${Icons.hamburger}</button>
                        <div class="header-title">
                            <h2>${Icons.dashboard} Dashboard</h2>
                            <p>Welcome back, ${escapeHtml((user?.full_name || 'User').split(' ')[0])}!</p>
                        </div>
                    </div>
                    <div class="header-right">
                        <div class="search-box">
                            <span class="search-box-icon">${Icons.search}</span>
                            <input type="text" id="global-search-input" placeholder="Quick filter current page...">
                        </div>
                        <div class="header-actions">
                            <button class="header-btn" id="notif-btn" aria-label="Notifications">
                                ${Icons.bell}
                                <span class="notification-badge hidden" id="notif-badge">0</span>
                            </button>
                            <div class="notif-dropdown hidden" id="notif-dropdown">
                                <div class="notif-dropdown-header">
                                    <span>Pending Alerts</span>
                                    <button class="btn btn-sm btn-secondary" id="notif-refresh-btn" style="padding:0.2rem 0.5rem;">↻</button>
                                </div>
                                <div class="notif-dropdown-body" id="notif-body">
                                    <p style="text-align:center;color:var(--text-muted);padding:1rem;font-size:0.82rem;">Loading...</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </header>

                <main class="page-content" id="page-content"></main>
            </div>
        </div>
    `;

    // Wire sidebar navigation
    appEl.querySelectorAll('.nav-item').forEach((item) => {
        item.addEventListener('click', () => navigateTo(item.dataset.page));
    });

    // Sidebar toggle (desktop collapse / mobile drawer)
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.getElementById('main-content');
    const overlay = document.getElementById('sidebar-overlay');

    document.getElementById('menu-toggle')?.addEventListener('click', () => {
        if (window.innerWidth <= 960) {
            sidebar.classList.toggle('open');
            overlay.classList.toggle('show');
        } else {
            sidebar.classList.toggle('collapsed');
            mainContent.classList.toggle('sidebar-collapsed');
        }
    });

    overlay?.addEventListener('click', () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('show');
    });

    // Logout
    document.getElementById('logout-btn')?.addEventListener('click', async () => {
        if (!confirm('Are you sure you want to sign out?')) return;
        await signOut();
        await renderLandingPage(appEl, startAuthenticatedApp);
    });

    // Global header search forwards to the active page's search input
    document.getElementById('global-search-input')?.addEventListener('input', (e) => {
        const localInput = document.querySelector('#page-content #menu-search, #page-content #orders-search, #page-content #res-search');
        if (localInput) {
            localInput.value = e.target.value;
            localInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });

    // Notifications bell dropdown
    const notifBtn = document.getElementById('notif-btn');
    const notifDropdown = document.getElementById('notif-dropdown');
    const notifBody = document.getElementById('notif-body');
    const notifBadge = document.getElementById('notif-badge');

    async function refreshNotifications() {
        try {
            const [orders, reservations] = await Promise.all([
                getOrders().catch(() => []),
                getReservations().catch(() => [])
            ]);
            const pendingOrders = orders.filter((o) => o.status === 'pending' || o.status === 'ready');
            const pendingRes = reservations.filter((r) => r.status === 'pending');
            const totalAlerts = pendingOrders.length + pendingRes.length;

            if (totalAlerts > 0) {
                notifBadge.textContent = String(totalAlerts > 99 ? '99+' : totalAlerts);
                notifBadge.classList.remove('hidden');
            } else {
                notifBadge.classList.add('hidden');
            }

            const items = [
                ...pendingOrders.slice(0, 5).map((o) => `
                    <div class="notif-item" data-jump="orders">
                        <div class="notif-item-title">${o.status === 'ready' ? '🔔 Ready' : '⏳ Pending'} Order — ${escapeHtml(o.customer_name)}</div>
                        <div class="notif-item-sub">#${escapeHtml(o.id.slice(0, 8))} • ${getTimeAgo(o.created_at)}</div>
                    </div>
                `),
                ...pendingRes.slice(0, 5).map((r) => `
                    <div class="notif-item" data-jump="reservations">
                        <div class="notif-item-title">📅 Booking Request — ${escapeHtml(r.customer_name)}</div>
                        <div class="notif-item-sub">${escapeHtml(r.reservation_date)} at ${escapeHtml(r.reservation_time)} • ${r.party_size} guests</div>
                    </div>
                `)
            ];

            notifBody.innerHTML = items.length > 0
                ? items.join('')
                : `<p style="text-align:center;color:var(--text-muted);padding:1rem;font-size:0.82rem;">All caught up! No pending alerts.</p>`;

            notifBody.querySelectorAll('[data-jump]').forEach((el) => {
                el.addEventListener('click', () => {
                    notifDropdown.classList.add('hidden');
                    navigateTo(el.dataset.jump);
                });
            });
        } catch {
            notifBody.innerHTML = `<p style="text-align:center;color:var(--danger);padding:1rem;font-size:0.82rem;">Unable to load alerts.</p>`;
        }
    }

    notifBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willShow = notifDropdown.classList.contains('hidden');
        notifDropdown.classList.toggle('hidden');
        if (willShow) refreshNotifications();
    });

    document.getElementById('notif-refresh-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        refreshNotifications();
    });

    document.addEventListener('click', (e) => {
        if (notifDropdown && !notifDropdown.contains(e.target) && !notifBtn.contains(e.target)) {
            notifDropdown.classList.add('hidden');
        }
    });

    await navigateTo(defaultPage);
    refreshNotifications();
}

async function initApp() {
    appEl.innerHTML = `
        <div class="loading-screen">
            <div class="loading-spinner"></div>
            <p style="font-weight: 600;">Starting RestaurantOS...</p>
        </div>
    `;

    const isAuthenticated = await checkAuth();
    if (!isAuthenticated) {
        await renderLandingPage(appEl, startAuthenticatedApp);
        return;
    }

    await startAuthenticatedApp();
}

initApp();
