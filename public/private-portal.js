(function () {
  const loginForm = document.getElementById('loginForm');
  const loginBtn = loginForm ? loginForm.querySelector('button[type="submit"]') : null;
  const loginMsg = document.getElementById('loginMsg');
  const pwInput = document.getElementById('loginPassword');

  if (!loginForm) return;

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = (pwInput && pwInput.value) || '';
    if (!password) return;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    if (loginBtn) {
      loginBtn.disabled = true;
      loginBtn.textContent = 'Checking...';
    }
    if (loginMsg) loginMsg.textContent = '';

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
        signal: controller.signal
      });
      const text = await res.text();
      let data = {};
      try { data = JSON.parse(text); } catch {}

      if (!res.ok) {
        if (loginMsg) loginMsg.textContent = data.error || `Login failed (${res.status})`;
        return;
      }

      if (data.token) {
        localStorage.setItem('nti_admin_token', data.token);
        window.adminToken = data.token;
      }
      if (typeof showWorkspace === 'function') {
        showWorkspace(true);
      } else {
        location.reload();
      }
    } catch (err) {
      if (loginMsg) {
        loginMsg.textContent = err.name === 'AbortError'
          ? 'Server timed out. Check if server.js is running.'
          : 'Network error reaching /api/admin/login.';
      }
    } finally {
      clearTimeout(timer);
      if (loginBtn) {
        loginBtn.disabled = false;
        loginBtn.textContent = 'Unlock Private Portal →';
      }
    }
  });
})();
