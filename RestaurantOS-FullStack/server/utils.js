'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

function sendError(res, statusCode, message) {
    sendJson(res, statusCode, { error: message });
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
    return new Promise((resolve, reject) => {
        let total = 0;
        const chunks = [];

        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
                reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });

        req.on('end', () => {
            if (chunks.length === 0) return resolve({});
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(raw.trim() ? JSON.parse(raw) : {});
            } catch {
                reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
            }
        });

        req.on('error', reject);
    });
}

function serveStaticFile(req, res, publicDir, requestPath) {
    const safePath = path.normalize(decodeURIComponent(requestPath)).replace(/^(\.\.(\/|\\|$))+/, '');
    let filePath = path.resolve(publicDir, '.' + (safePath === '/' ? '/index.html' : safePath));

    if (!filePath.startsWith(publicDir)) {
        sendError(res, 403, 'Forbidden');
        return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        // SPA fallback for extensionless client routes
        if (!path.extname(safePath)) {
            filePath = path.join(publicDir, 'index.html');
        } else {
            sendError(res, 404, 'File not found');
            return;
        }
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            sendError(res, 500, 'Failed to read static asset');
            return;
        }
        res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': content.length,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
        });
        res.end(content);
    });
}

function toBool(value) {
    return value === true || value === 1 || value === '1' || value === 'true';
}

function cleanString(value, maxLength = 500) {
    if (value === undefined || value === null) return null;
    const str = String(value).trim();
    return str ? str.slice(0, maxLength) : null;
}

function parsePositiveNumber(value, fallback = null) {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return fallback;
    return num;
}

function parsePositiveInt(value, fallback = null) {
    const num = parseInt(value, 10);
    if (!Number.isFinite(num) || num < 1) return fallback;
    return num;
}

function getTodayDateString() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

module.exports = {
    sendJson,
    sendError,
    readJsonBody,
    serveStaticFile,
    toBool,
    cleanString,
    parsePositiveNumber,
    parsePositiveInt,
    getTodayDateString,
    isValidEmail
};
