'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');
const { getTodayDateString } = require('./utils');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.join(DATA_DIR, 'restaurant.db');
const SCHEMA_PATH = path.join(__dirname, '..', 'database', 'schema.sql');

function uuid() {
    return crypto.randomUUID();
}

function isoHoursAgo(hoursAgo) {
    const d = new Date(Date.now() - hoursAgo * 60 * 60 * 1000);
    return d.toISOString();
}

function isoTodayAtHour(hour, minute = 0) {
    const d = new Date();
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
}

function dateOffsetString(daysOffset) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function openDatabase({ reset = false } = {}) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

    if (reset && fs.existsSync(DB_PATH)) {
        fs.rmSync(DB_PATH, { force: true });
    }

    const db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA journal_mode = WAL;');

    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schemaSql);

    const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
    if (userCount === 0) {
        seedDatabase(db);
    }

    return db;
}

function seedDatabase(db) {
    const insertUser = db.prepare(`
        INSERT INTO users (id, full_name, email, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    const adminId = uuid();
    const staffId = uuid();
    const chefId = uuid();
    const customerId = uuid();

    insertUser.run(adminId, 'Aarav Sharma', 'admin@restaurantos.com', hashPassword('admin123'), 'admin', isoHoursAgo(240));
    insertUser.run(staffId, 'Priya Patel', 'staff@restaurantos.com', hashPassword('staff123'), 'staff', isoHoursAgo(200));
    insertUser.run(chefId, 'Rohan Verma', 'chef@restaurantos.com', hashPassword('chef1234'), 'staff', isoHoursAgo(180));
    insertUser.run(customerId, 'Maya Nair', 'guest@restaurantos.com', hashPassword('guest123'), 'customer', isoHoursAgo(120));

    // Categories
    const insertCat = db.prepare(`
        INSERT INTO categories (id, name, description, sort_order, is_active)
        VALUES (?, ?, ?, ?, ?)
    `);

    const catAppetizers = uuid();
    const catMains = uuid();
    const catDesserts = uuid();
    const catBeverages = uuid();

    insertCat.run(catAppetizers, 'Appetizers', 'Crispy starters and small plates to kick off your meal', 1, 1);
    insertCat.run(catMains, 'Main Courses', 'Chef-curated signature dishes, grills, and curries', 2, 1);
    insertCat.run(catDesserts, 'Desserts', 'Handcrafted sweets and indulgent classics', 3, 1);
    insertCat.run(catBeverages, 'Beverages', 'Freshly brewed coffees, mocktails, and coolers', 4, 1);

    // Menu Items
    const insertItem = db.prepare(`
        INSERT INTO menu_items (
            id, category_id, name, description, price, image_url,
            preparation_time, calories, is_available, is_vegetarian, is_vegan, is_gluten_free
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const menuSeed = [
        {
            cat: catAppetizers, name: 'Crispy Paneer Tikka',
            desc: 'Char-grilled cottage cheese cubes marinated in smoked paprika yogurt with mint chutney.',
            price: 320, prep: 15, cal: 340, veg: 1, vegan: 0, gf: 1,
            img: 'https://images.pexels.com/photos/2474661/pexels-photo-2474661.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catAppetizers, name: 'Truffle Garlic Bread',
            desc: 'Wood-fired sourdough brushed with roasted garlic herb butter and aged parmesan.',
            price: 240, prep: 10, cal: 290, veg: 1, vegan: 0, gf: 0,
            img: 'https://images.pexels.com/photos/1775043/pexels-photo-1775043.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catAppetizers, name: 'Classic Caesar Salad',
            desc: 'Crisp romaine hearts, garlic croutons, shaved parmesan, and house citrus dressing.',
            price: 280, prep: 8, cal: 260, veg: 1, vegan: 0, gf: 0,
            img: 'https://images.pexels.com/photos/2097090/pexels-photo-2097090.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catMains, name: 'Butter Chicken Masala',
            desc: 'Tender tandoor-roasted chicken simmered in velvety tomato-cashew butter gravy.',
            price: 490, prep: 22, cal: 610, veg: 0, vegan: 0, gf: 1,
            img: 'https://images.pexels.com/photos/2474658/pexels-photo-2474658.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catMains, name: 'Grilled Atlantic Salmon',
            desc: 'Pan-seared salmon fillet with lemon-dill butter, asparagus, and herb potatoes.',
            price: 780, prep: 20, cal: 520, veg: 0, vegan: 0, gf: 1,
            img: 'https://images.pexels.com/photos/3763847/pexels-photo-3763847.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catMains, name: 'Smoked Ribeye Steak',
            desc: 'Prime cut ribeye grilled to order with peppercorn jus and garlic mash.',
            price: 960, prep: 25, cal: 740, veg: 0, vegan: 0, gf: 1,
            img: 'https://images.pexels.com/photos/3535383/pexels-photo-3535383.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catMains, name: 'Creamy Pasta Carbonara',
            desc: 'Al dente fettuccine tossed in silky parmesan sauce, cracked black pepper, and herbs.',
            price: 440, prep: 16, cal: 580, veg: 1, vegan: 0, gf: 0,
            img: 'https://images.pexels.com/photos/1279330/pexels-photo-1279330.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catMains, name: 'Garden Vegan Buddha Bowl',
            desc: 'Quinoa, roasted sweet potato, crispy chickpeas, avocado, and tahini drizzle.',
            price: 390, prep: 14, cal: 430, veg: 1, vegan: 1, gf: 1,
            img: 'https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catDesserts, name: 'Molten Chocolate Lava Cake',
            desc: 'Warm dark chocolate sponge with a gooey ganache center and vanilla bean gelato.',
            price: 290, prep: 12, cal: 470, veg: 1, vegan: 0, gf: 0,
            img: 'https://images.pexels.com/photos/291528/pexels-photo-291528.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catDesserts, name: 'Classic Tiramisu',
            desc: 'Espresso-soaked savoiardi layered with whipped mascarpone and Dutch cocoa.',
            price: 310, prep: 5, cal: 390, veg: 1, vegan: 0, gf: 0,
            img: 'https://images.pexels.com/photos/6880219/pexels-photo-6880219.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catBeverages, name: 'Mango Passion Cooler',
            desc: 'Fresh Alphonso mango puree, passion fruit, lime juice, and sparkling mint fizz.',
            price: 180, prep: 5, cal: 140, veg: 1, vegan: 1, gf: 1,
            img: 'https://images.pexels.com/photos/96974/pexels-photo-96974.jpeg?auto=compress&cs=tinysrgb&w=600'
        },
        {
            cat: catBeverages, name: 'Artisan Cold Brew',
            desc: '18-hour slow-steeped Arabica cold brew served over clear ice with orange peel.',
            price: 210, prep: 4, cal: 45, veg: 1, vegan: 1, gf: 1,
            img: 'https://images.pexels.com/photos/302899/pexels-photo-302899.jpeg?auto=compress&cs=tinysrgb&w=600'
        }
    ];

    const itemsByName = {};
    for (const item of menuSeed) {
        const id = uuid();
        insertItem.run(
            id, item.cat, item.name, item.desc, item.price, item.img,
            item.prep, item.cal, 1, item.veg, item.vegan, item.gf
        );
        itemsByName[item.name] = { id, price: item.price };
    }

    // Tables
    const insertTable = db.prepare(`
        INSERT INTO restaurant_tables (id, table_number, capacity, location, notes, is_available)
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    const tableSeeds = [
        { num: 1, cap: 2, loc: 'indoor', notes: 'Cozy window booth', avail: 1 },
        { num: 2, cap: 4, loc: 'indoor', notes: 'Center floor near main bar', avail: 0 },
        { num: 3, cap: 4, loc: 'indoor', notes: 'Quiet corner seating', avail: 1 },
        { num: 4, cap: 6, loc: 'indoor', notes: 'Family dining table', avail: 0 },
        { num: 5, cap: 2, loc: 'outdoor', notes: 'Garden view bistro table', avail: 1 },
        { num: 6, cap: 4, loc: 'patio', notes: 'Covered terrace seating', avail: 0 },
        { num: 7, cap: 8, loc: 'private', notes: 'Private dining suite with AV', avail: 1 },
        { num: 8, cap: 6, loc: 'patio', notes: 'Sunset deck table', avail: 1 }
    ];

    const tablesByNum = {};
    for (const t of tableSeeds) {
        const id = uuid();
        insertTable.run(id, t.num, t.cap, t.loc, t.notes, t.avail);
        tablesByNum[t.num] = id;
    }

    // Orders
    const insertOrder = db.prepare(`
        INSERT INTO orders (
            id, user_id, customer_name, customer_phone, order_type, table_id,
            status, subtotal, tax_amount, total_amount, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertOrderItem = db.prepare(`
        INSERT INTO order_items (id, order_id, menu_item_id, item_name, quantity, unit_price)
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    const orderSeeds = [
        {
            customer: 'Ananya Deshmukh', phone: '+91 98201 11223', type: 'dine-in', table: 2,
            status: 'preparing', userId: staffId, createdAt: isoTodayAtHour(12, 20),
            notes: 'Less spicy paneer tikka',
            items: [
                { name: 'Crispy Paneer Tikka', qty: 1 },
                { name: 'Butter Chicken Masala', qty: 2 },
                { name: 'Mango Passion Cooler', qty: 2 }
            ]
        },
        {
            customer: 'Vikram Mehta', phone: '+91 98112 33445', type: 'dine-in', table: 4,
            status: 'ready', userId: staffId, createdAt: isoTodayAtHour(13, 10),
            notes: 'Medium-rare steak',
            items: [
                { name: 'Smoked Ribeye Steak', qty: 1 },
                { name: 'Grilled Atlantic Salmon', qty: 1 },
                { name: 'Truffle Garlic Bread', qty: 1 },
                { name: 'Classic Tiramisu', qty: 2 }
            ]
        },
        {
            customer: 'Maya Nair', phone: '+91 97400 55667', type: 'takeaway', table: null,
            status: 'pending', userId: customerId, createdAt: isoTodayAtHour(18, 15),
            notes: 'Extra napkins please',
            items: [
                { name: 'Creamy Pasta Carbonara', qty: 2 },
                { name: 'Artisan Cold Brew', qty: 2 }
            ]
        },
        {
            customer: 'Kabir Joshi', phone: '+91 99001 77889', type: 'delivery', table: null,
            status: 'confirmed', userId: staffId, createdAt: isoTodayAtHour(19, 5),
            notes: 'Ring bell twice',
            items: [
                { name: 'Garden Vegan Buddha Bowl', qty: 2 },
                { name: 'Classic Caesar Salad', qty: 1 },
                { name: 'Molten Chocolate Lava Cake', qty: 1 }
            ]
        },
        {
            customer: 'Sanya Kapoor', phone: '+91 98333 99881', type: 'dine-in', table: 6,
            status: 'completed', userId: staffId, createdAt: isoTodayAtHour(13, 45),
            notes: null,
            items: [
                { name: 'Grilled Atlantic Salmon', qty: 2 },
                { name: 'Mango Passion Cooler', qty: 2 },
                { name: 'Molten Chocolate Lava Cake', qty: 1 }
            ]
        },
        {
            customer: 'Devansh Rao', phone: '+91 98450 22334', type: 'delivery', table: null,
            status: 'completed', userId: null, createdAt: isoHoursAgo(26),
            notes: null,
            items: [
                { name: 'Butter Chicken Masala', qty: 2 },
                { name: 'Crispy Paneer Tikka', qty: 2 },
                { name: 'Classic Tiramisu', qty: 1 }
            ]
        },
        {
            customer: 'Neha Kulkarni', phone: '+91 98765 44321', type: 'takeaway', table: null,
            status: 'completed', userId: null, createdAt: isoHoursAgo(48),
            notes: null,
            items: [
                { name: 'Creamy Pasta Carbonara', qty: 1 },
                { name: 'Truffle Garlic Bread', qty: 1 },
                { name: 'Artisan Cold Brew', qty: 1 }
            ]
        },
        {
            customer: 'Arjun Malhotra', phone: '+91 98100 66554', type: 'dine-in', table: 3,
            status: 'completed', userId: null, createdAt: isoHoursAgo(72),
            notes: 'Birthday table setup',
            items: [
                { name: 'Smoked Ribeye Steak', qty: 2 },
                { name: 'Classic Caesar Salad', qty: 2 },
                { name: 'Molten Chocolate Lava Cake', qty: 2 }
            ]
        }
    ];

    for (const o of orderSeeds) {
        const orderId = uuid();
        const subtotal = o.items.reduce((sum, li) => sum + itemsByName[li.name].price * li.qty, 0);
        const tax = Number((subtotal * 0.1).toFixed(2));
        const total = Number((subtotal + tax).toFixed(2));

        insertOrder.run(
            orderId, o.userId, o.customer, o.phone, o.type,
            o.table ? tablesByNum[o.table] : null,
            o.status, subtotal, tax, total, o.notes, o.createdAt, o.createdAt
        );

        for (const li of o.items) {
            const ref = itemsByName[li.name];
            insertOrderItem.run(uuid(), orderId, ref.id, li.name, li.qty, ref.price);
        }
    }

    // Reservations
    const insertRes = db.prepare(`
        INSERT INTO reservations (
            id, user_id, customer_name, customer_phone, customer_email,
            reservation_date, reservation_time, party_size, table_id, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const today = getTodayDateString();
    const tomorrow = dateOffsetString(1);

    insertRes.run(uuid(), customerId, 'Maya Nair', '+91 97400 55667', 'guest@restaurantos.com', today, '19:30', 4, tablesByNum[3], 'confirmed', 'Window seat preferred');
    insertRes.run(uuid(), null, 'Siddharth Jain', '+91 98220 44112', 'siddharth@example.com', today, '20:00', 2, tablesByNum[1], 'pending', 'Anniversary dinner');
    insertRes.run(uuid(), null, 'Ritu Sharma', '+91 98180 77443', 'ritu@example.com', today, '21:00', 6, tablesByNum[8], 'pending', 'Outdoor patio requested');
    insertRes.run(uuid(), null, 'Harsh Vardhan', '+91 99100 88221', 'harsh@example.com', today, '13:00', 4, tablesByNum[2], 'completed', 'Business lunch');
    insertRes.run(uuid(), null, 'Ishita Banerjee', '+91 98300 33119', 'ishita@example.com', tomorrow, '19:00', 8, tablesByNum[7], 'confirmed', 'Team celebration dinner');
}

if (require.main === module) {
    const shouldReset = process.argv.includes('--reset');
    openDatabase({ reset: shouldReset });
    console.log(`Database initialized${shouldReset ? ' (reset & reseeded)' : ''} at ${DB_PATH}`);
}

module.exports = {
    openDatabase,
    uuid,
    DB_PATH
};
