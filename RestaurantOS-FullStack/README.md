# RestaurantOS — Full-Stack Restaurant Management System

A complete, ready-to-run **full-stack restaurant management web application** upgraded from your original frontend into a self-contained **Node.js + SQLite REST API** backend with a polished, responsive frontend.

Zero external cloud services or paid APIs required — everything runs locally with a single command (`npm start`).

---

## Features

- **Landing Page with Live Menu Preview** — Shows featured dishes loaded straight from the SQLite database.
- **Real Authentication & RBAC** — Salted `scrypt` password hashing, signed JWT-style bearer tokens (`HMAC-SHA256`), and role-based access control (`admin`, `staff`, `customer`).
- **Dashboard** — Live SQLite metrics: 30-day & today's revenue, order count, average order value, occupied tables, pending reservations, dynamic hourly order bar chart, order type breakdown, top-selling dishes, and recent orders.
- **Orders Management** — Create dine-in/takeaway/delivery orders with server-verified pricing + 10% GST calculation, status workflow (`pending → confirmed → preparing → ready → completed / cancelled`), automatic table occupy/free syncing, search, status filters, and delete support.
- **Menu Management** — Full CRUD for dishes, category filters, live search, dietary badges (Vegetarian, Vegan, Gluten-Free), prep time, calories, availability toggle, and offline SVG image fallback.
- **Tables Management** — Visual floor table cards (`indoor`, `outdoor`, `patio`, `private`), capacity tracking, live seat stats refresh on toggle, and full CRUD.
- **Reservations** — Timezone-safe date navigation (Prev/Next/Today), null-safe search, guest count, table assignment, notes, and quick status updates.
- **Admin Panel** — Analytics tab, live Staff & Roles manager (persisted in SQLite with last-admin protection), and full Menu Categories CRUD.
- **Global Search & Notifications Bell** — Header quick-filter wired to the active page and live alerts dropdown for pending/ready orders and booking requests.

---

## Demo Accounts (Pre-Seeded)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@restaurantos.com` | `admin123` |
| **Staff** | `staff@restaurantos.com` | `staff123` |
| **Guest** | `guest@restaurantos.com` | `guest123` |

*(You can also click the quick demo login buttons on the Sign In screen or register a brand new account.)*

---

## Quick Start

### Requirements
- **Node.js 22.5+** (uses built-in `node:sqlite`, `node:http`, and `node:crypto` — no `npm install` needed!)

### Run the App

```bash
npm start
```

Then open **http://localhost:3000** in your browser.

### Development Mode (Auto-Reload)

```bash
npm run dev
```

### Reset & Reseed Database

```bash
npm run reset-db
```

---

## Project Structure

```
RestaurantOS-FullStack/
├── package.json              # Start, dev, and reset-db scripts (zero external deps)
├── .env.example              # Optional environment variables (PORT, JWT_SECRET, DB_PATH)
├── database/
│   └── schema.sql            # Full SQL schema (users, categories, menu_items, tables, orders, order_items, reservations)
├── server/
│   ├── index.js              # REST API endpoints + static file server
│   ├── db.js                 # SQLite initialization & rich sample seed data
│   ├── auth.js               # scrypt password hashing + HMAC token sign/verify
│   └── utils.js              # JSON parsing, validation, MIME types, static serving
└── public/
    ├── index.html            # SPA entry point
    ├── css/styles.css        # Complete warm RestaurantOS design system
    └── js/                   # Modular ES6 frontend (app, api, auth, router, dashboard, orders, menu, tables, reservations, admin, landing, toast, config)
```

---

## REST API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server & database health check |
| `POST` | `/api/auth/register` | Public | Create a new account |
| `POST` | `/api/auth/login` | Public | Sign in and receive bearer token |
| `GET` | `/api/auth/me` | Auth | Get current authenticated user |
| `GET` | `/api/categories` | Public | List menu categories |
| `POST/PATCH/DELETE` | `/api/categories[/:id]` | Admin | Manage menu categories |
| `GET` | `/api/menu-items` | Public | List menu items |
| `POST/PATCH/DELETE` | `/api/menu-items[/:id]` | Staff/Admin | Manage menu items |
| `GET/POST/PATCH/DELETE` | `/api/tables[/:id]` | Staff/Admin | Manage floor tables |
| `GET/POST` | `/api/orders` | Auth | List or create orders (server-calculated totals) |
| `PATCH` | `/api/orders/:id/status` | Staff/Admin | Update order status & sync table availability |
| `DELETE` | `/api/orders/:id` | Staff/Admin | Delete an order |
| `GET/POST` | `/api/reservations` | Auth | List or create reservations |
| `PATCH/DELETE` | `/api/reservations/:id` | Staff/Admin | Update or delete reservation |
| `GET` | `/api/staff` | Admin | List registered accounts |
| `PATCH` | `/api/staff/:id/role` | Admin | Change a user's role |
| `GET` | `/api/analytics` | Staff/Admin | Revenue, hourly activity, top items & breakdown |

---

## Environment Variables (Optional)

Copy `.env.example` or pass environment variables directly:

- `PORT` — Server port (default: `3000`)
- `JWT_SECRET` — Secret key for signing auth tokens (change in production!)
- `DB_PATH` — Custom SQLite database file path (default: `./server/data/restaurant.db`)

---

## Key Improvements Made Over the Original Upload

1. **Replaced broken external Supabase dependency** with a complete local Node.js + SQLite backend with real persistence and auto-seeding.
2. **Fixed authentication bugs** (removed triple profile inserts on signup, removed forced reload to landing page, added real salted password hashing + role checks).
3. **Fixed UI/code bugs**:
   - Duplicate `menu` key in `Icons`
   - Broken template interpolation in `admin.js` (`#{'i' + 1}` and missing `$`)
   - Duplicate `style` attributes in `dashboard.js` and `reservations.js`
   - Hardcoded hourly chart replaced with live database aggregation
   - Timezone-shift bug on reservation Prev/Next Day buttons
   - Null-safety bug when searching reservations without a phone number
   - Active button states fixed for Order Type and Table Location pickers
   - Table stats cards now update immediately when toggling availability
   - Consistent `₹` currency formatting and server-verified GST/tax totals
   - Restored missing CSS custom properties (`--success`, `--danger`, `--radius-*`, `--shadow-*`)
   - Added toast notifications, live notifications dropdown, global search, and offline SVG food fallback images.
