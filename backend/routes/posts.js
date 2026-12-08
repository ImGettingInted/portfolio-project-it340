const express = require('express');
const db = require('../database');

const router = express.Router();
const MAX_POST_LENGTH = 5000;
const MAX_COMMENT_LENGTH = 2000;

function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ message: 'You must log in first.' });
    }

    return next();
}

function parseId(value) {
    if (!/^[1-9]\d*$/.test(value)) {
        return null;
    }

    const id = Number(value);
    return Number.isSafeInteger(id) ? id : null;
}

function validateContent(value, maxLength) {
    if (typeof value !== 'string') {
        return null;
    }

    const content = value.trim();
    return content.length > 0 && content.length <= maxLength ? content : null;
}

router.get('/', async (req, res) => {
    try {
        const [posts] = await db.execute(`
            SELECT p.post_id, p.user_id, u.full_name AS author,
                   p.content, p.created_at,
                   (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.post_id) AS comment_count
            FROM posts p
            JOIN users u ON u.user_id = p.user_id
            ORDER BY p.created_at DESC, p.post_id DESC
        `);

        return res.status(200).json({ posts });
    } catch (error) {
        console.error('List posts error:', error.message);
        return res.status(500).json({ message: 'Unable to retrieve posts.' });
    }
});

router.post('/', requireLogin, async (req, res) => {
    const content = validateContent(req.body && req.body.content, MAX_POST_LENGTH);
    if (!content) {
        return res.status(400).json({
            message: `Post content must be between 1 and ${MAX_POST_LENGTH} characters.`
        });
    }

    try {
        const [result] = await db.execute(
            'INSERT INTO posts (user_id, content) VALUES (?, ?)',
            [req.session.user.user_id, content]
        );
        const [posts] = await db.execute(`
            SELECT p.post_id, p.user_id, u.full_name AS author,
                   p.content, p.created_at, 0 AS comment_count
            FROM posts p
            JOIN users u ON u.user_id = p.user_id
            WHERE p.post_id = ?
        `, [result.insertId]);

        return res.status(201).json({ post: posts[0] });
    } catch (error) {
        console.error('Create post error:', error.message);
        return res.status(500).json({ message: 'Unable to create post.' });
    }
});

router.get('/:postId/comments', async (req, res) => {
    const postId = parseId(req.params.postId);
    if (postId === null) {
        return res.status(400).json({ message: 'Invalid post ID.' });
    }

    try {
        const [posts] = await db.execute(
            'SELECT post_id FROM posts WHERE post_id = ?',
            [postId]
        );
        if (posts.length === 0) {
            return res.status(404).json({ message: 'Post not found.' });
        }

        const [comments] = await db.execute(`
            SELECT c.comment_id, c.post_id, c.user_id,
                   u.full_name AS author, c.content, c.created_at
            FROM comments c
            JOIN users u ON u.user_id = c.user_id
            WHERE c.post_id = ?
            ORDER BY c.created_at ASC, c.comment_id ASC
        `, [postId]);

        return res.status(200).json({ comments });
    } catch (error) {
        console.error('List comments error:', error.message);
        return res.status(500).json({ message: 'Unable to retrieve comments.' });
    }
});

router.post('/:postId/comments', requireLogin, async (req, res) => {
    const postId = parseId(req.params.postId);
    if (postId === null) {
        return res.status(400).json({ message: 'Invalid post ID.' });
    }

    const content = validateContent(req.body && req.body.content, MAX_COMMENT_LENGTH);
    if (!content) {
        return res.status(400).json({
            message: `Comment content must be between 1 and ${MAX_COMMENT_LENGTH} characters.`
        });
    }

    try {
        const [posts] = await db.execute(
            'SELECT post_id FROM posts WHERE post_id = ?',
            [postId]
        );
        if (posts.length === 0) {
            return res.status(404).json({ message: 'Post not found.' });
        }

        const [result] = await db.execute(
            'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
            [postId, req.session.user.user_id, content]
        );
        const [comments] = await db.execute(`
            SELECT c.comment_id, c.post_id, c.user_id,
                   u.full_name AS author, c.content, c.created_at
            FROM comments c
            JOIN users u ON u.user_id = c.user_id
            WHERE c.comment_id = ?
        `, [result.insertId]);

        return res.status(201).json({ comment: comments[0] });
    } catch (error) {
        console.error('Create comment error:', error.message);
        return res.status(500).json({ message: 'Unable to create comment.' });
    }
});

module.exports = router;
