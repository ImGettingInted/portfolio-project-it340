A website to host the portfolios of different students (WIP)

## Posts and comments API

The backend creates the `posts` and `comments` tables when it starts. Creating
a post or comment requires a logged-in session; requests from the frontend
should use `credentials: 'include'`.

- `GET /api/posts` returns posts with author names and comment counts.
- `POST /api/posts` creates a post. JSON body: `{ "content": "..." }`
- `GET /api/posts/:postId/comments` returns the comments on a post.
- `POST /api/posts/:postId/comments` creates a comment. JSON body: `{ "content": "..." }`

Post content is limited to 5,000 characters, and comment content to 2,000
characters. Both must contain at least one non-whitespace character.

## School directory API

School search uses the U.S. Department of Education's College Scorecard API.
Set `COLLEGE_SCORECARD_API_KEY` in `backend/.env` to a free API key before
starting the server. The backend stores returned directory records in MySQL;
registration requires a `school_id` returned from search, and rejects IDs that
are not in that table. Existing accounts keep a null school until updated.

- `GET /api/schools?search=Harvard` returns up to 10 matching U.S. institutions.
- Include the selected `school_id` in `POST /api/auth/register`.

The directory covers U.S. higher-education institutions in College Scorecard,
not every school worldwide. See the [API documentation](https://collegescorecard.ed.gov/data/api/).
