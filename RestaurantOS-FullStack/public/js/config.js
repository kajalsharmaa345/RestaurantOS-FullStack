// RestaurantOS - Configuration, Shared State & Helpers

export const API_BASE = '/api';
export const TOKEN_KEY = 'restaurantos_token';
export const TAX_RATE = 0.10;

const AppState = {
    user: null,
    currentPage: 'dashboard',
    isLoading: false
};

export function getState() {
    return AppState;
}

export function setState(updates) {
    Object.assign(AppState, updates);
    if (updates.currentPage) {
        window.dispatchEvent(new CustomEvent('pageChange', { detail: updates.currentPage }));
    }
}

export function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
    if (token) {
        localStorage.setItem(TOKEN_KEY, token);
    } else {
        localStorage.removeItem(TOKEN_KEY);
    }
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

export function formatCurrency(amount) {
    const num = Number(amount || 0);
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getTimeAgo(dateString) {
    const diffMs = Date.now() - new Date(dateString).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    return `${Math.floor(diffHrs / 24)}d ago`;
}

export const FALLBACK_FOOD_IMG =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
            <rect width="600" height="400" fill="#ffedd5"/>
            <circle cx="300" cy="200" r="95" fill="#fed7aa" stroke="#fb923c" stroke-width="6"/>
            <text x="300" y="218" text-anchor="middle" font-family="Arial, sans-serif" font-size="64">🍽️</text>
        </svg>`
    );

export const Icons = {
    hamburger: '☰',
    close: '✕',
    dashboard: '📊',
    orders: '📋',
    menu: '🍽️',
    tables: '🪑',
    reservations: '📅',
    admin: '⚙️',
    users: '👥',
    logout: '🚪',
    search: '🔍',
    bell: '🔔',
    plus: '+',
    edit: '✏️',
    delete: '🗑️',
    check: '✓',
    x: '✕',
    arrowUp: '↑',
    arrowDown: '↓',
    arrowLeft: '←',
    arrowRight: '→',
    clock: '🕐',
    money: '💰',
    calendar: '📆',
    phone: '📞',
    email: '📧',
    user: '👤',
    settings: '⚙️',
    chart: '📈',
    trending: '📈',
    vegetarian: '🌱',
    vegan: '🌿',
    glutenFree: '🌾'
};

export const OrderStatusConfig = {
    pending: { label: 'Pending', color: '#b45309', bgColor: 'rgba(245, 158, 11, 0.14)', icon: '⏳' },
    confirmed: { label: 'Confirmed', color: '#2563eb', bgColor: 'rgba(59, 130, 246, 0.14)', icon: '✓' },
    preparing: { label: 'Preparing', color: '#7c3aed', bgColor: 'rgba(139, 92, 246, 0.14)', icon: '👨‍🍳' },
    ready: { label: 'Ready', color: '#059669', bgColor: 'rgba(16, 185, 129, 0.14)', icon: '🔔' },
    completed: { label: 'Completed', color: '#047857', bgColor: 'rgba(5, 150, 105, 0.16)', icon: '✔' },
    cancelled: { label: 'Cancelled', color: '#dc2626', bgColor: 'rgba(239, 68, 68, 0.14)', icon: '✕' }
};

export const ReservationStatusConfig = {
    pending: { label: 'Pending', color: '#b45309', bgColor: 'rgba(245, 158, 11, 0.14)', icon: '⏳' },
    confirmed: { label: 'Confirmed', color: '#2563eb', bgColor: 'rgba(59, 130, 246, 0.14)', icon: '✓' },
    completed: { label: 'Completed', color: '#059669', bgColor: 'rgba(16, 185, 129, 0.14)', icon: '✔' },
    cancelled: { label: 'Cancelled', color: '#dc2626', bgColor: 'rgba(239, 68, 68, 0.14)', icon: '✕' },
    'no-show': { label: 'No Show', color: '#475569', bgColor: 'rgba(100, 116, 139, 0.14)', icon: '?' }
};

export const OrderTypeConfig = {
    'dine-in': { label: 'Dine In', icon: '🍽️', color: '#10b981', bg: 'rgba(16, 185, 129, 0.14)' },
    takeaway: { label: 'Takeaway', icon: '📦', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.14)' },
    delivery: { label: 'Delivery', icon: '🚗', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)' }
};

export const TableLocationConfig = {
    indoor: { label: 'Indoor', icon: '🏠' },
    outdoor: { label: 'Outdoor', icon: '🌳' },
    patio: { label: 'Patio', icon: '☀️' },
    private: { label: 'Private', icon: '🔐' }
};
