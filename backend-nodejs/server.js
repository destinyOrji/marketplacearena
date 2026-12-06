const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const compression = require('compression');

// Load environment variables
// Always load .env first, then .env.production overrides (if present)
// This ensures PAYSTACK_SECRET_KEY and other production vars are always available
dotenv.config({ path: '.env' });
dotenv.config({ path: '.env.production', override: true });

// Debug: log env loading status (remove in production)
console.log(`📋 NODE_ENV: ${process.env.NODE_ENV || 'not set'}`);
console.log(`📋 MONGODB_URI: ${process.env.MONGODB_URI ? '✓ set' : '✗ MISSING - check .env.production'}`);
console.log(`📋 EMAIL_USER: ${process.env.EMAIL_USER ? '✓ set' : '✗ not set (email OTP will log to console)'}`);

if (!process.env.MONGODB_URI) {
    console.error('❌ FATAL: MONGODB_URI is not set. Check .env or .env.production file.');
    console.error('Current working directory:', process.cwd());
    const fs = require('fs');
    console.error('.env exists:', fs.existsSync('.env'));
    console.error('.env.production exists:', fs.existsSync('.env.production'));
    process.exit(1);
}

const app = express();

// Compress all responses — reduces bandwidth by 60–80% for JSON
// Skip compression for small responses (< 1KB) since overhead isn't worth it
app.use(compression({ threshold: 1024 }));

// Hide Express server fingerprint — don't advertise what framework we use
app.disable('x-powered-by');

// Trust proxy (required when behind Nginx)
app.set('trust proxy', 1);

// Warn if weak JWT_SECRET in production
if (process.env.NODE_ENV === 'production') {
    const secret = process.env.JWT_SECRET || '';
    if (!secret || secret.length < 32 || secret === 'fallback_dev_secret_change_in_production') {
        console.error('⚠️  WARNING: JWT_SECRET is weak or not set. Set a strong secret in .env!');
    }
}

// Security Middleware
// Helmet: sets 11 security-relevant HTTP response headers
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc:   ["'self'", "'unsafe-inline'"],
            scriptSrc:  ["'self'"],
            imgSrc:     ["'self'", "data:", "https:"],
            connectSrc: ["'self'", "https://api.paystack.co", "https://api.daily.co", "wss://*.daily.co"],
            frameSrc:   ["'none'"],
            objectSrc:  ["'none'"],
        },
    },
    crossOriginEmbedderPolicy: false,
    // Prevent browsers from MIME-sniffing away from declared content type
    noSniff: true,
    // Block pages from loading in iframes (clickjacking protection)
    frameguard: { action: 'deny' },
    // Force HTTPS for 1 year
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    // Referrer policy — don't leak URL to third parties
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// Rate limiting to prevent brute force attacks
// Authenticated API requests (with a valid Bearer token) are skipped —
// rate limiting is only meaningful for unauthenticated traffic.
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 500,                  // raised from 200 — covers normal dashboard usage
    message: { success: false, message: 'Too many requests from this IP, please try again after 15 minutes.' },
    standardHeaders: true,
    legacyHeaders: false,
    // Skip rate-limiting for requests that carry a Bearer token.
    // Authenticated users are trusted; brute-force / scraping attacks won't have a token.
    skip: (req) => {
        const auth = req.headers['authorization'] || '';
        return auth.startsWith('Bearer ') && auth.length > 20;
    },
    handler: (req, res) => {
        res.status(429).json({
            success: false,
            message: 'Too many requests from this IP, please try again after 15 minutes.'
        });
    },
});

// Apply rate limiter to all routes
app.use('/api/', limiter);

// Stricter rate limit for auth routes
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Increased from 50 — mobile networks share IPs
    message: { success: false, message: 'Too many login attempts, please try again after 15 minutes.' },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (req, res) => {
        res.status(429).json({
            success: false,
            message: 'Too many login attempts, please try again after 15 minutes.'
        });
    },
});

// Data sanitization against NoSQL injection
app.use(mongoSanitize());

// HTTP Parameter Pollution protection
// Prevents attacks that duplicate query params (e.g. ?role=admin&role=super_admin)
app.use(hpp());

// XSS sanitization — strip script tags from req.body string values
// (xss-clean is unmaintained; this lightweight inline version covers the same cases)
app.use((req, _res, next) => {
    const sanitizeValue = (val) => {
        if (typeof val !== 'string') return val;
        return val
            .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
            .replace(/javascript\s*:/gi, '')
            .replace(/on\w+\s*=/gi, '');
    };
    const sanitizeObject = (obj) => {
        if (!obj || typeof obj !== 'object') return obj;
        for (const key of Object.keys(obj)) {
            if (typeof obj[key] === 'string') {
                obj[key] = sanitizeValue(obj[key]);
            } else if (typeof obj[key] === 'object') {
                sanitizeObject(obj[key]);
            }
        }
        return obj;
    };
    if (req.body)  sanitizeObject(req.body);
    if (req.query) sanitizeObject(req.query);
    next();
});

// CORS configuration — allow the production domain, localhost variants, and requests
// with no Origin header (mobile apps, Postman, direct API calls)
const allowedOrigins = [
    process.env.FRONTEND_URL || 'https://healthmarketarena.com',
    'https://healthmarketarena.com',
    'https://www.healthmarketarena.com',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3000',
];

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, Postman, same-server requests)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        // Allow any subdomain of healthmarketarena.com
        if (/^https?:\/\/([a-z0-9-]+\.)?healthmarketarena\.com$/.test(origin)) {
            return callback(null, true);
        }
        // In development, allow everything
        if (process.env.NODE_ENV !== 'production') return callback(null, true);
        callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    optionsSuccessStatus: 200, // Some mobile browsers choke on 204
}));

// ⚠️  Webhook route MUST be registered BEFORE express.json() so it receives the raw body
// Paystack signature verification requires the raw, unparsed request body
app.use('/api/webhooks', require('./routes/webhooks'));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use('/uploads', express.static('uploads'));

// Database connection
mongoose.connect(process.env.MONGODB_URI, {
    useNewUrlParser:    true,
    useUnifiedTopology: true,
    maxPoolSize:        20,   // up from default 5 — handles concurrent requests
    minPoolSize:        5,    // keep 5 connections warm
    serverSelectionTimeoutMS: 5000,  // fail fast if MongoDB is unreachable
    socketTimeoutMS:    45000,       // drop idle connections after 45s
})
.then(() => {
    console.log('✅ Connected to MongoDB');
})
.catch((error) => {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
});

// Routes
app.use('/api/auth', authLimiter, require('./routes/auth'));
app.use('/api/otp', authLimiter, require('./routes/auth')); // OTP alias for frontend
app.use('/api/users', require('./routes/users'));
app.use('/api/professionals', require('./routes/professionals'));
app.use('/api/gym-physio', require('./routes/gymphysio'));
app.use('/api/hospitals/staff', require('./routes/hospitalStaff'));
app.use('/api/hospitals', require('./routes/hospitals'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/ambulance', require('./routes/ambulance'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/jobs', require('./routes/jobs'));
app.use('/api/client', require('./routes/client'));
app.use('/api/subscriptions', require('./routes/subscriptions'));
const { providerRouter } = require('./routes/subscriptions');
app.use('/api/subscriptions/provider', providerRouter);
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/blog', require('./routes/blog'));
app.use('/api/blog-admin', require('./routes/blogAdmin'));
app.use('/api/calls', require('./routes/calls'));

// Debug routes (only in development)
if (process.env.NODE_ENV !== 'production') {
    app.use('/api/debug', require('./routes/debug'));
}

// Temporary admin setup route removed — use scripts/createAdmin.js instead

// Robots.txt - tells Google what to crawl
app.get('/robots.txt', (req, res) => {
    res.set('Content-Type', 'text/plain');
    res.send(`User-agent: *
Allow: /
Allow: /blog
Allow: /blog/
Disallow: /admin/
Disallow: /blog-admin/
Disallow: /api/

Sitemap: https://healthmarketarena.com/sitemap.xml
`);
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'OK',
        message: 'Health Market Arena API is running',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV
    });
});

// Sitemap - redirect to blog sitemap so Google finds it at /sitemap.xml
app.get('/sitemap.xml', async (req, res) => {
    try {
        const BlogPost = require('./models/BlogPost');
        const posts = await BlogPost.find({ status: 'published' })
            .select('slug publishedAt updatedAt')
            .sort({ publishedAt: -1 });

        const siteUrl = 'https://healthmarketarena.com';

        const postUrls = posts.map(post => `
    <url>
        <loc>${siteUrl}/blog/${post.slug}</loc>
        <lastmod>${new Date(post.updatedAt || post.publishedAt).toISOString().split('T')[0]}</lastmod>
        <changefreq>monthly</changefreq>
        <priority>0.8</priority>
    </url>`).join('');

        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url><loc>${siteUrl}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>
    <url><loc>${siteUrl}/blog</loc><changefreq>daily</changefreq><priority>0.9</priority></url>
    <url><loc>${siteUrl}/professionals</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>
    <url><loc>${siteUrl}/hospitals</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>
    <url><loc>${siteUrl}/ambulance</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>
    <url><loc>${siteUrl}/about</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>
    <url><loc>${siteUrl}/contact</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>
    ${postUrls}
</urlset>`;

        res.set('Content-Type', 'application/xml; charset=utf-8');
        res.set('Cache-Control', 'public, max-age=3600');
        res.send(sitemap);
    } catch (error) {
        res.status(500).send('<?xml version="1.0"?><urlset></urlset>');
    }
});

// 404 handler — always JSON, never HTML
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`
    });
});

// Global error handler — always JSON, never leaks internals in production
app.use((error, req, res, next) => {
    // Log full error server-side
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} →`, error.message);

    // CORS errors
    if (error.message && error.message.startsWith('CORS:')) {
        return res.status(403).json({ success: false, message: 'Origin not allowed' });
    }

    // In production: generic message only — no stack traces, no internal details
    const isProd = process.env.NODE_ENV === 'production';
    res.status(error.status || 500).json({
        success: false,
        message: isProd ? 'An unexpected error occurred' : (error.message || 'Internal server error'),
        ...(isProd ? {} : { stack: error.stack })
    });
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📱 Environment: ${process.env.NODE_ENV}`);
    console.log(`🌐 API URL: http://localhost:${PORT}/api`);
});