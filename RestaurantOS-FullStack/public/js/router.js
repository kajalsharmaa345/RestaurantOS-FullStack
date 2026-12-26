// RestaurantOS - Client-Side Router
import { getState, setState, Icons } from './config.js';
import { renderDashboard } from './dashboard.js';
import { renderMenuPage } from './menu.js';
import { renderOrdersPage } from './orders.js';
import { renderTablesPage } from './tables.js';
import { renderReservationsPage } from './reservations.js';
import { renderAdminPage } from './admin.js';
import { showToast } from './toast.js';

export const pages = {
    dashboard: {
        title: 'Dashboard',
        icon: Icons.dashboard,
        roles: ['admin', 'staff'],
        render: renderDashboard
    },
    orders: {
        title: 'Orders',
        icon: Icons.orders,
        roles: ['admin', 'staff', 'customer'],
        render: renderOrdersPage
    },
    menu: {
        title: 'Menu',
        icon: Icons.menu,
        roles: ['admin', 'staff', 'customer'],
        render: renderMenuPage
    },
    tables: {
        title: 'Tables',
        icon: Icons.tables,
        roles: ['admin', 'staff'],
        render: renderTablesPage
    },
    reservations: {
        title: 'Reservations',
        icon: Icons.reservations,
        roles: ['admin', 'staff', 'customer'],
        render: renderReservationsPage
    },
    admin: {
        title: 'Admin',
        icon: Icons.admin,
        roles: ['admin'],
        render: renderAdminPage
    }
};

export function getAllowedPages(role) {
    return Object.entries(pages).filter(([, cfg]) => cfg.roles.includes(role || 'customer'));
}

export async function navigateTo(pageName) {
    const state = getState();
    const role = state.user?.role || 'customer';
    const page = pages[pageName];

    if (!page) {
        return;
    }

    if (!page.roles.includes(role)) {
        showToast('You do not have access to that section.', 'error');
        const fallback = getAllowedPages(role)[0]?.[0] || 'menu';
        if (fallback !== pageName) return navigateTo(fallback);
        return;
    }

    setState({ currentPage: pageName });

    // Clear global search input when changing pages
    const globalSearch = document.getElementById('global-search-input');
    if (globalSearch) globalSearch.value = '';

    // Highlight active nav item
    document.querySelectorAll('.nav-item').forEach((item) => {
        item.classList.toggle('active', item.dataset.page === pageName);
    });

    // Update header title
    const headerTitle = document.querySelector('.header-title h2');
    if (headerTitle) {
        headerTitle.innerHTML = `${page.icon} ${page.title}`;
    }

    // Close mobile sidebar drawer if open
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (window.innerWidth <= 960 && sidebar && overlay) {
        sidebar.classList.remove('open');
        overlay.classList.remove('show');
    }

    const pageContent = document.getElementById('page-content');
    if (pageContent) {
        await page.render(pageContent);
    }
}
