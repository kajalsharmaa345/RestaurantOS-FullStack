// RestaurantOS - REST API Client
import { API_BASE, getToken, setToken } from './config.js';

async function apiRequest(path, options = {}) {
    const token = getToken();
    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
            setToken(null);
        }
        throw new Error(data.error || `Request failed (${response.status})`);
    }

    return data;
}

// Auth
export const registerUser = (payload) => apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
export const loginUser = (payload) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) });
export const fetchCurrentUser = () => apiRequest('/auth/me');
export const logoutUser = () => apiRequest('/auth/logout', { method: 'POST' });

// Categories
export const getCategories = () => apiRequest('/categories');
export const createCategory = (cat) => apiRequest('/categories', { method: 'POST', body: JSON.stringify(cat) });
export const updateCategory = (id, updates) => apiRequest(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(updates) });
export const deleteCategory = (id) => apiRequest(`/categories/${id}`, { method: 'DELETE' });

// Menu Items
export const getMenuItems = () => apiRequest('/menu-items');
export const createMenuItem = (item) => apiRequest('/menu-items', { method: 'POST', body: JSON.stringify(item) });
export const updateMenuItem = (id, updates) => apiRequest(`/menu-items/${id}`, { method: 'PATCH', body: JSON.stringify(updates) });
export const deleteMenuItem = (id) => apiRequest(`/menu-items/${id}`, { method: 'DELETE' });

// Tables
export const getTables = () => apiRequest('/tables');
export const createTable = (table) => apiRequest('/tables', { method: 'POST', body: JSON.stringify(table) });
export const updateTable = (id, updates) => apiRequest(`/tables/${id}`, { method: 'PATCH', body: JSON.stringify(updates) });
export const deleteTable = (id) => apiRequest(`/tables/${id}`, { method: 'DELETE' });

// Orders
export const getOrders = () => apiRequest('/orders');
export const createOrder = (order) => apiRequest('/orders', { method: 'POST', body: JSON.stringify(order) });
export const updateOrderStatus = (id, status) => apiRequest(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const deleteOrder = (id) => apiRequest(`/orders/${id}`, { method: 'DELETE' });

// Reservations
export const getReservations = () => apiRequest('/reservations');
export const createReservation = (res) => apiRequest('/reservations', { method: 'POST', body: JSON.stringify(res) });
export const updateReservation = (id, updates) => apiRequest(`/reservations/${id}`, { method: 'PATCH', body: JSON.stringify(updates) });
export const deleteReservation = (id) => apiRequest(`/reservations/${id}`, { method: 'DELETE' });

// Staff / Profiles
export const getStaff = () => apiRequest('/staff');
export const updateStaffRole = (id, role) => apiRequest(`/staff/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });

// Analytics
export const getAnalytics = () => apiRequest('/analytics');
