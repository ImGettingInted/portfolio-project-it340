const helmet = require('helmet');
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const path = require('path');
const crypto = require('crypto');
const pinoHttp = require('pino-http');
const logger = require('./logger');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json());

app.use(pinoHttp({
    logger,
    genReqId: (req, res) => {
        const id = req.headers['x-request-id'] || crypto.randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
    },
    customProps: (req) => ({
        req_id: req.id,
        userId: req.session?.user?.user_id || null,
        ip: req.ip
    })
}));

app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5500',
    credentials: true
}));

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60
    }
}));

const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);
const schoolRoutes = require('./routes/schools');
app.use('/api/schools', schoolRoutes);

const projectRoot = path.join(__dirname, '..');
app.use('/css', express.static(path.join(projectRoot, 'css')));
app.use('/js', express.static(path.join(projectRoot, 'js')));

app.get(['/', '/homepage.html'], (req, res) => {
    res.sendFile(path.join(projectRoot, 'homepage.html'));
});
app.get('/login.html', (req, res) => {
    res.sendFile(path.join(projectRoot, 'login.html'));
});
app.get('/Register.html', (req, res) => {
    res.sendFile(path.join(projectRoot, 'register.html'));
});

app.use((err, req, res, next) => {
    req.log.error({ err }, 'Unhandled route error');
    res.status(err.status || 500).json({ message: 'Internal server error.' });
});

const PORT = process.env.PORT || 3000;
const db = require('./database');

async function startServer() {
    const placeholderValues = ['YOUR_DATABASE_VM_PRIVATE_IP', 'YOUR_MYSQL_USERNAME', 'YOUR_MYSQL_PASSWORD', 'YOUR_DATABASE_NAME', 'YOUR_RANDOM_SECRET'];
    const secret = process.env.SESSION_SECRET;

    if (
        !secret ||
        secret.startsWith('YOUR_') ||
        !process.env.DB_HOST ||
        !process.env.DB_USER ||
        !process.env.DB_PASSWORD ||
        !process.env.DB_NAME ||
        placeholderValues.some((value) =>
            [process.env.DB_HOST, process.env.DB_USER, process.env.DB_PASSWORD, process.env.DB_NAME, secret].includes(value)
        )
    ) {
        logger.fatal('Authentication cannot start: configure real database credentials and SESSION_SECRET in backend/.env.');
        process.exit(1);
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS schools (
            school_id INT UNSIGNED NOT NULL,
            school_name VARCHAR(255) NOT NULL,
            city VARCHAR(100) NOT NULL DEFAULT '',
            state CHAR(2) NOT NULL DEFAULT '',
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (school_id)
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS users (
            user_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            full_name VARCHAR(100) NOT NULL,
            email VARCHAR(150) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            school_id INT UNSIGNED NULL,
            PRIMARY KEY (user_id),
            UNIQUE KEY users_email_unique (email),
            KEY users_school_id_idx (school_id),
            CONSTRAINT users_school_id_fk FOREIGN KEY (school_id)
                REFERENCES schools (school_id) ON DELETE SET NULL
        )
    `);

    const [schoolColumns] = await db.execute(`
        SELECT COLUMN_NAME
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'users'
            AND COLUMN_NAME = 'school_id'
    `);
    if (schoolColumns.length === 0) {
        await db.execute(`
            ALTER TABLE users
                ADD COLUMN school_id INT UNSIGNED NULL,
                ADD KEY users_school_id_idx (school_id),
                ADD CONSTRAINT users_school_id_fk FOREIGN KEY (school_id)
                    REFERENCES schools (school_id) ON DELETE SET NULL
        `);
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS posts (
            post_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id INT UNSIGNED NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (post_id),
            KEY posts_user_id_idx (user_id),
            CONSTRAINT posts_user_id_fk FOREIGN KEY (user_id)
                REFERENCES users (user_id) ON DELETE CASCADE
        )
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS comments (
            comment_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            post_id INT UNSIGNED NOT NULL,
            user_id INT UNSIGNED NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (comment_id),
            KEY comments_post_id_idx (post_id),
            KEY comments_user_id_idx (user_id),
            CONSTRAINT comments_post_id_fk FOREIGN KEY (post_id)
                REFERENCES posts (post_id) ON DELETE CASCADE,
            CONSTRAINT comments_user_id_fk FOREIGN KEY (user_id)
                REFERENCES users (user_id) ON DELETE CASCADE
        )
    `);

    const postRoutes = require('./routes/posts');
    app.use('/api/posts', postRoutes);

    app.listen(PORT, () => {
        logger.info({ port: PORT }, 'Portfolio Hub backend running');
    });
}

startServer().catch((error) => {
    logger.fatal({ err: error }, 'Unable to start server');
    process.exit(1);
});
