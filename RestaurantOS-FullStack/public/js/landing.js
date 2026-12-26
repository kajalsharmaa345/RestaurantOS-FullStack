// RestaurantOS - Landing Page Module
import { getMenuItems } from './api.js';
import { escapeHtml, formatCurrency, FALLBACK_FOOD_IMG } from './config.js';
import { renderLoginPage } from './auth.js';

export async function renderLandingPage(container, onAuthSuccess) {
    container.innerHTML = `
        <div class="landing">
            <div class="hero-shell">
                <div class="hero-card animate-slideUp">
                    <div class="hero-pill">🍽️ RestaurantOS • Full-Stack Edition</div>
                    <h1>
                        Restaurant Management <br />
                        <span>Made Effortless</span>
                    </h1>
                    <p class="hero-subtitle">
                        Run orders, digital menus, floor tables, guest reservations, and real-time revenue analytics from one fast Node.js &amp; SQLite platform.
                    </p>

                    <div class="hero-features">
                        <div class="hero-feature"><span>📋</span> Smart Order Workflow</div>
                        <div class="hero-feature"><span>🪑</span> Live Table Status</div>
                        <div class="hero-feature"><span>🍽️</span> Menu &amp; Dietary Tags</div>
                        <div class="hero-feature"><span>📊</span> Real-Time Analytics</div>
                    </div>

                    <div class="hero-actions">
                        <button class="hero-btn-primary" id="getStartedBtn">Get Started</button>
                        <button class="hero-btn-secondary" id="loginBtn">Sign In</button>
                    </div>
                </div>

                <div class="hero-preview animate-scaleIn">
                    <div class="hero-preview-header">
                        <div>
                            <h3 style="font-size: 1.05rem; font-weight: 800;">Live Kitchen Menu</h3>
                            <p style="font-size: 0.78rem; color: var(--text-muted);">Fetched directly from SQLite API</p>
                        </div>
                        <span class="badge badge-success">● Online</span>
                    </div>
                    <div id="landing-menu-preview">
                        <div class="loading-container" style="padding: 1.5rem;">
                            <div class="loading-spinner"></div>
                            <p style="font-size: 0.8rem;">Loading signature dishes...</p>
                        </div>
                    </div>
                    <div class="hero-stack-note">
                        Node.js REST API + SQLite DB + Role-Based Auth (Admin, Staff, Guest)
                    </div>
                </div>
            </div>
        </div>
    `;

    document.getElementById('getStartedBtn')?.addEventListener('click', () => {
        renderLoginPage(container, { initialTab: 'signup', onSuccess: onAuthSuccess, onBack: () => renderLandingPage(container, onAuthSuccess) });
    });

    document.getElementById('loginBtn')?.addEventListener('click', () => {
        renderLoginPage(container, { initialTab: 'login', onSuccess: onAuthSuccess, onBack: () => renderLandingPage(container, onAuthSuccess) });
    });

    try {
        const items = await getMenuItems();
        const previewEl = document.getElementById('landing-menu-preview');
        if (!previewEl) return;
        const featured = (items || []).slice(0, 4);
        if (featured.length === 0) {
            previewEl.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:1rem;">Sign in to add your first menu dishes.</p>`;
            return;
        }
        previewEl.innerHTML = featured.map((item) => `
            <div class="hero-preview-item">
                <img src="${escapeHtml(item.image_url || FALLBACK_FOOD_IMG)}" alt="${escapeHtml(item.name)}"
                     onerror="this.onerror=null;this.src='${FALLBACK_FOOD_IMG}'">
                <div class="hero-preview-item-info">
                    <h4>${escapeHtml(item.name)}</h4>
                    <p>${item.is_vegetarian ? '🌱 Veg' : '🍖 Non-Veg'} • ${item.preparation_time || 15} min</p>
                </div>
                <span class="hero-preview-price">${formatCurrency(item.price)}</span>
            </div>
        `).join('');
    } catch {
        const previewEl = document.getElementById('landing-menu-preview');
        if (previewEl) {
            previewEl.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:1rem;">Menu preview unavailable. Sign in to explore.</p>`;
        }
    }
}
