// RestaurantOS - Authentication Module
import { getToken, setToken, setState, Icons } from './config.js';
import { loginUser, registerUser, fetchCurrentUser, logoutUser } from './api.js';
import { showToast } from './toast.js';

export async function checkAuth() {
    const token = getToken();
    if (!token) return false;
    try {
        const { user } = await fetchCurrentUser();
        if (user) {
            setState({ user });
            return true;
        }
        return false;
    } catch {
        setToken(null);
        setState({ user: null });
        return false;
    }
}

export async function signOut() {
    try {
        await logoutUser();
    } catch {
        // Ignore network errors on logout
    }
    setToken(null);
    setState({ user: null });
    showToast('Signed out successfully', 'info');
}

export function renderLoginPage(container, { initialTab = 'login', onSuccess, onBack } = {}) {
    container.innerHTML = `
        <div class="auth-container">
            <div class="auth-card">
                <button class="auth-back-link" id="auth-back-btn">${Icons.arrowLeft} Back to Home</button>

                <div class="auth-logo">
                    <div class="auth-logo-icon">🍽️</div>
                    <h1>RestaurantOS</h1>
                    <p>Full-Stack Management System</p>
                </div>

                <div class="auth-tabs">
                    <button type="button" class="auth-tab ${initialTab === 'login' ? 'active' : ''}" data-tab="login">Sign In</button>
                    <button type="button" class="auth-tab ${initialTab === 'signup' ? 'active' : ''}" data-tab="signup">Create Account</button>
                </div>

                <form id="auth-form">
                    <div class="form-group ${initialTab === 'login' ? 'hidden' : ''}" id="fullname-group">
                        <label class="form-label" for="auth-fullname">Full Name</label>
                        <div class="form-input-icon">
                            <input type="text" class="form-input" id="auth-fullname" placeholder="Aarav Sharma" autocomplete="name">
                            <span class="icon">${Icons.user}</span>
                        </div>
                    </div>

                    <div class="form-group">
                        <label class="form-label" for="auth-email">Email Address</label>
                        <div class="form-input-icon">
                            <input type="email" class="form-input" id="auth-email" placeholder="you@restaurantos.com" required autocomplete="email">
                            <span class="icon">${Icons.email}</span>
                        </div>
                    </div>

                    <div class="form-group">
                        <label class="form-label" for="auth-password">Password</label>
                        <div class="form-input-icon">
                            <input type="password" class="form-input" id="auth-password" placeholder="Minimum 6 characters" required minlength="6" autocomplete="current-password">
                            <span class="icon">🔐</span>
                        </div>
                    </div>

                    <div id="auth-error" class="form-error hidden"></div>

                    <button type="submit" class="btn btn-primary btn-block btn-lg" id="auth-submit-btn">
                        ${initialTab === 'login' ? 'Sign In' : 'Create Account'}
                    </button>
                </form>

                <div class="auth-demo">
                    <p class="auth-demo-title">Quick Demo Login</p>
                    <div class="demo-btn-row">
                        <button type="button" class="demo-btn" data-demo="admin">👑 Admin</button>
                        <button type="button" class="demo-btn" data-demo="staff">🧑‍🍳 Staff</button>
                        <button type="button" class="demo-btn" data-demo="guest">🙋 Guest</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    let isLogin = initialTab === 'login';
    const tabs = container.querySelectorAll('.auth-tab');
    const fullnameGroup = container.querySelector('#fullname-group');
    const fullnameInput = container.querySelector('#auth-fullname');
    const emailInput = container.querySelector('#auth-email');
    const passwordInput = container.querySelector('#auth-password');
    const submitBtn = container.querySelector('#auth-submit-btn');
    const errorEl = container.querySelector('#auth-error');
    const form = container.querySelector('#auth-form');

    function setError(message) {
        if (!message) {
            errorEl.classList.add('hidden');
            errorEl.textContent = '';
        } else {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }

    container.querySelector('#auth-back-btn')?.addEventListener('click', () => {
        if (onBack) onBack();
    });

    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            tabs.forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            isLogin = tab.dataset.tab === 'login';
            fullnameGroup.classList.toggle('hidden', isLogin);
            fullnameInput.required = !isLogin;
            submitBtn.textContent = isLogin ? 'Sign In' : 'Create Account';
            setError('');
        });
    });

    const demoAccounts = {
        admin: ['admin@restaurantos.com', 'admin123'],
        staff: ['staff@restaurantos.com', 'staff123'],
        guest: ['guest@restaurantos.com', 'guest123']
    };

    container.querySelectorAll('[data-demo]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const creds = demoAccounts[btn.dataset.demo];
            if (!creds) return;
            emailInput.value = creds[0];
            passwordInput.value = creds[1];
            isLogin = true;
            tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === 'login'));
            fullnameGroup.classList.add('hidden');
            submitBtn.textContent = 'Sign In';
            form.requestSubmit();
        });
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        setError('');
        submitBtn.disabled = true;
        submitBtn.textContent = isLogin ? 'Signing in...' : 'Creating account...';

        try {
            const email = emailInput.value.trim();
            const password = passwordInput.value;
            const result = isLogin
                ? await loginUser({ email, password })
                : await registerUser({ full_name: fullnameInput.value.trim(), email, password });

            setToken(result.token);
            setState({ user: result.user });
            showToast(`Welcome, ${result.user.full_name}!`, 'success');
            if (onSuccess) onSuccess(result.user);
        } catch (err) {
            setError(err.message);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = isLogin ? 'Sign In' : 'Create Account';
        }
    });
}
