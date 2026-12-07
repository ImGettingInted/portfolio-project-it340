const POSTS_API = '/api/posts';
const AUTH_API = '/api/auth';
const MAX_TEXT = 5000;
const MAX_TITLE = 100;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

const form = document.querySelector('#create-post-form');

if (form) {
  const imageInput = document.querySelector('#post-image');
  const preview = document.querySelector('#image-preview');
  const titleInput = document.querySelector('#post-title');
  const textInput = document.querySelector('#post-text');
  const charCount = document.querySelector('#char-count');
  const submitButton = document.querySelector('#post-submit');
  const message = document.querySelector('#post-message');

  let previewUrl = null;

  function setMessage(text, isError = false) {
    message.textContent = text;
    message.style.color = isError ? '#b00020' : '#126b35';
  }

  function resetPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    preview.innerHTML = '<span>Image preview will appear here.</span>';
  }

  // Redirect to login if not signed in
  fetch(`${AUTH_API}/me`, { credentials: 'include' })
    .then((response) => {
      if (!response.ok) window.location.href = 'login.html';
    })
    .catch(() => {
      setMessage('Could not verify your login. Please refresh the page.', true);
    });

  // Image preview + validation
  imageInput.addEventListener('change', () => {
    resetPreview();
    setMessage('');

    const file = imageInput.files[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      imageInput.value = '';
      setMessage('Please choose a PNG, JPEG, GIF, or WebP image.', true);
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      imageInput.value = '';
      setMessage('Image must be 5 MB or smaller.', true);
      return;
    }

    previewUrl = URL.createObjectURL(file);
    const img = document.createElement('img');
    img.src = previewUrl;
    img.alt = 'Selected image preview';
    preview.replaceChildren(img);
  });

  // Character counter
  textInput.addEventListener('input', () => {
    charCount.textContent = `${textInput.value.length} / ${MAX_TEXT}`;
  });

  // Submit
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const file = imageInput.files[0];
    const title = titleInput.value.trim();
    const content = textInput.value.trim();

    if (!file) {
      setMessage('Please choose an image.', true);
      return;
    }
    if (!title) {
      setMessage('Please enter a title for your post.', true);
      return;
    }
    if (title.length > MAX_TITLE) {
      setMessage(`Title must be ${MAX_TITLE} characters or fewer.`, true);
      return;
    }
    if (!content) {
      setMessage('Please write a description for your post.', true);
      return;
    }
    if (content.length > MAX_TEXT) {
      setMessage(`Text must be ${MAX_TEXT} characters or fewer.`, true);
      return;
    }

    submitButton.disabled = true;
    setMessage('Posting...');

    try {
      // NOTE: the backend currently only stores `content`; `title` is sent
      // so it can be saved once the backend/database supports it.
      // When image upload is supported, send the file here
      // (e.g. as FormData with `file` + `content`).
      const response = await fetch(POSTS_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title, content })
      });

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        window.location.href = 'login.html';
        return;
      }
      if (!response.ok) {
        throw new Error(data.message || 'Unable to create post.');
      }

      setMessage('Post created!');
      form.reset();
      resetPreview();
      charCount.textContent = `0 / ${MAX_TEXT}`;
      setTimeout(() => {
        window.location.href = 'homepage.html';
      }, 700);
    } catch (error) {
      setMessage(error.message, true);
      submitButton.disabled = false;
    }
  });
}
