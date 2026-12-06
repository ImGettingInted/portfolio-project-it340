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
