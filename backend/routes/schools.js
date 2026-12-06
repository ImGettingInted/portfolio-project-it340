const express = require('express');
const db = require('../database');

const router = express.Router();
const MAX_SEARCH_LENGTH = 100;
const MAX_RESULTS = 10;

router.get('/', async (req, res) => {
    const search = req.query.search;
    if (
        typeof search !== 'string' ||
        search.trim().length < 2 ||
        search.trim().length > MAX_SEARCH_LENGTH
    ) {
        return res.status(400).json({
            message: `Search must be between 2 and ${MAX_SEARCH_LENGTH} characters.`
        });
    }

    const apiKey = process.env.COLLEGE_SCORECARD_API_KEY;
    if (!apiKey) {
        return res.status(503).json({
            message: 'School search is not configured on the server.'
        });
    }

    const url = new URL('https://api.data.gov/ed/collegescorecard/v1/schools');
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('school.name', search.trim());
    url.searchParams.set('fields', 'id,school.name,school.city,school.state');
    url.searchParams.set('per_page', String(MAX_RESULTS));

    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) {
            console.error('School directory returned HTTP status:', response.status);
            return res.status(502).json({
                message: 'The school directory is temporarily unavailable.'
            });
        }

        const data = await response.json();
        if (!Array.isArray(data.results)) {
            console.error('School directory returned an invalid response.');
            return res.status(502).json({
                message: 'The school directory returned an invalid response.'
            });
        }

        const schools = data.results
            .map((school) => ({
                school_id: Number(school.id),
                name: school['school.name'],
                city: school['school.city'] || '',
                state: school['school.state'] || ''
            }))
            .filter((school) =>
                Number.isSafeInteger(school.school_id) &&
                school.school_id > 0 &&
                typeof school.name === 'string' &&
                school.name.length > 0
            );

        if (schools.length > 0) {
            const values = schools.flatMap((school) => [
                school.school_id,
                school.name,
                school.city,
                school.state
            ]);
            const placeholders = schools.map(() => '(?, ?, ?, ?)').join(', ');

            await db.execute(`
                INSERT INTO schools (school_id, school_name, city, state)
                VALUES ${placeholders}
                ON DUPLICATE KEY UPDATE
                    school_name = VALUES(school_name),
                    city = VALUES(city),
                    state = VALUES(state)
            `, values);
        }

        return res.status(200).json({ schools });
    } catch (error) {
        if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            console.error('School directory request timed out.');
            return res.status(504).json({
                message: 'The school directory request timed out.'
            });
        }

        console.error('School search error:', error.message);
        return res.status(502).json({
            message: 'Unable to search the school directory.'
        });
    }
});

module.exports = router;
