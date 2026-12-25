const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'portal-store.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DEFAULT_STORE = {
  auth: {
    passwordHash: hashPassword('Ezra'),
    updatedAt: new Date().toISOString()
  },
  pictures: [
    {
      id: 'pic-1',
      title: 'Community Connectivity & Infrastructure',
      description: 'Field notes from Bunyala Central network planning.',
      url: '/images/pillar-fiber.jpg',
      createdAt: '2026-12-25'
    }
  ],
  projects: [
    {
      id: 'proj-1',
      slug: 'myfarm-ai-robotics',
      title: 'Farming Robots & MyFarm AI',
      description: 'Offline PyTorch farming intelligence & autonomous field units.',
      status: 'in progress',
      pct: 68,
      lead: 'Robotics Team',
      img: '/images/pillar-farming.jpg',
      createdAt: '2026-12-25'
    },
    {
      id: 'proj-2',
      slug: 'nti-etl10-recruitment-announcement',
      title: 'Every School AI Tutor',
      description: 'Localized AI learning assistants for Bunyala schools.',
      status: 'in progress',
      pct: 54,
      lead: 'AI & EdTech Team',
      img: '/images/pillar-ai-tutor.jpg',
      createdAt: '2026-12-25'
    },
    {
      id: 'proj-3',
      slug: 'uopeople-student-hub-pwa',
      title: 'Our Own Fiber Network',
      description: 'Community connectivity & resilient local infrastructure.',
      status: 'upcoming',
      pct: 25,
      lead: 'Network Team',
      img: '/images/pillar-fiber.jpg',
      createdAt: '2026-12-25'
    },
    {
      id: 'proj-4',
      slug: 'smart-water-iot',
      title: 'Smart Water For All',
      description: 'Solar-powered water kiosks with telemetry monitoring.',
      status: 'complete',
      pct: 100,
      lead: 'Systems Team',
      img: '/images/pillar-water.jpg',
      createdAt: '2026-12-25'
    }
  ],
  documents: [
    {
      id: 'doc-1',
      title: 'NTI-ETL10 Founding Charter Brief',
      description: 'Summary of community mobilization and open-access training pillars.',
      url: '',
      fileName: '',
      createdAt: '2026-12-25'
    }
  ]
};

function hashPassword(pw) {
  return crypto.createHash('sha256').update(String(pw)).digest('hex');
}

function loadStore() {
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2));
    return JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      auth: parsed.auth && parsed.auth.passwordHash ? parsed.auth : DEFAULT_STORE.auth,
      pictures: Array.isArray(parsed.pictures) ? parsed.pictures : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : []
    };
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
}

function saveStore(store) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
}

const sessions = new Map(); // token -> expiresAt

function getToken(req) {
  const hdr = req.headers['x-admin-token'] || '';
  if (hdr) return hdr;
  const cookie = req.headers.cookie || '';
  const match = cookie.match(/nti_admin_token=([^;]+)/);
  return match ? match[1] : '';
}

function isAuthed(req) {
  const token = getToken(req);
  if (!token) return false;
  const exp = sessions.get(token);
  if (!exp || exp < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function sendJson(res, code, payload) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req, limitBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sanitizeFileName(name) {
  const base = path.basename(String(name || 'file')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${Date.now()}-${base || 'upload.bin'}`;
}

function saveBase64Upload(dataUrl, originalName) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
  if (!match) return null;
  const buf = Buffer.from(match[2], 'base64');
  const fileName = sanitizeFileName(originalName || 'upload');
  const diskPath = path.join(UPLOADS_DIR, fileName);
  fs.writeFileSync(diskPath, buf);
  return { fileName, url: `/uploads/${fileName}` };
}

function slugify(str) {
  return String(str || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `item-${Date.now()}`;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function serveFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  // Public read API
  if (req.method === 'GET' && pathname === '/api/portal-data') {
    const store = loadStore();
    return sendJson(res, 200, {
      pictures: store.pictures,
      projects: store.projects,
      documents: store.documents
    });
  }

  // Auth login
  if (req.method === 'POST' && pathname === '/api/admin/login') {
    try {
      const body = JSON.parse(await readBody(req, 64 * 1024));
      const store = loadStore();
      if (hashPassword(body.password || '') !== store.auth.passwordHash) {
        return sendJson(res, 401, { error: 'Invalid private portal password.' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, Date.now() + 1000 * 60 * 60 * 12);
      res.setHeader('Set-Cookie', `nti_admin_token=${token}; HttpOnly; SameSite=Lax; Path=/`);
      return sendJson(res, 200, { ok: true, token });
    } catch {
      return sendJson(res, 400, { error: 'Invalid request body.' });
    }
  }

  // Auth check
  if (req.method === 'GET' && pathname === '/api/admin/session') {
    return sendJson(res, 200, { authenticated: isAuthed(req) });
  }

  // Logout
  if (req.method === 'POST' && pathname === '/api/admin/logout') {
    const token = getToken(req);
    if (token) sessions.delete(token);
    res.setHeader('Set-Cookie', 'nti_admin_token=; Max-Age=0; Path=/');
    return sendJson(res, 200, { ok: true });
  }

  // Protected admin routes
  if (pathname.startsWith('/api/admin/')) {
    if (!isAuthed(req)) {
      return sendJson(res, 401, { error: 'Unauthorized. Enter private portal password.' });
    }

    if (req.method === 'POST' && pathname === '/api/admin/password') {
      const body = JSON.parse(await readBody(req, 64 * 1024));
      const nextPw = String(body.newPassword || '').trim();
      if (nextPw.length < 3) {
        return sendJson(res, 400, { error: 'Password must be at least 3 characters.' });
      }
      const store = loadStore();
      store.auth.passwordHash = hashPassword(nextPw);
      store.auth.updatedAt = new Date().toISOString();
      saveStore(store);
      return sendJson(res, 200, { ok: true, message: 'Private portal password updated.' });
    }

    if (req.method === 'POST' && pathname === '/api/admin/pictures') {
      const body = JSON.parse(await readBody(req));
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      if (!title || !description) {
        return sendJson(res, 400, { error: 'Title and description are required.' });
      }
      let url = String(body.url || '').trim();
      if (body.fileData) {
        const saved = saveBase64Upload(body.fileData, body.fileName || 'picture.jpg');
        if (saved) url = saved.url;
      }
      if (!url) url = '/images/nti-registration.jpg';
      const store = loadStore();
      const item = {
        id: `pic-${Date.now()}`,
        title,
        description,
        url,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      store.pictures.unshift(item);
      saveStore(store);
      return sendJson(res, 201, { ok: true, item });
    }

    if (req.method === 'POST' && pathname === '/api/admin/projects') {
      const body = JSON.parse(await readBody(req));
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      const rawStatus = String(body.status || 'in progress').toLowerCase();
      const status = ['in progress', 'upcoming', 'complete'].includes(rawStatus) ? rawStatus : 'in progress';
      const pct = Math.max(0, Math.min(100, Number(body.pct ?? (status === 'complete' ? 100 : status === 'upcoming' ? 15 : 50)) || 0));
      if (!title || !description) {
        return sendJson(res, 400, { error: 'Project title and description are required.' });
      }
      let img = String(body.img || '').trim();
      if (body.fileData) {
        const saved = saveBase64Upload(body.fileData, body.fileName || 'project.jpg');
        if (saved) img = saved.url;
      }
      if (!img) img = '/images/pillar-solution.jpg';
      let pdfUrl = String(body.pdfUrl || "").trim();
      let pdfName = String(body.pdfName || "").trim();
      if (body.pdfData) {
        const savedPdf = saveBase64Upload(body.pdfData, body.pdfName || "project-brief.pdf");
        if (savedPdf) {
          pdfUrl = savedPdf.url;
          pdfName = savedPdf.fileName;
        }
      }
      const htmlNote = String(body.htmlNote || "").trim();
      const store = loadStore();
      const item = {
        id: `proj-${Date.now()}`,
        slug: `${slugify(title)}-${Date.now().toString().slice(-4)}`,
        title,
        description,
        status,
        pct,
        lead: String(body.lead || 'NTI-ETL10 Team').trim(),
        img,
        htmlNote,
        pdfUrl,
        pdfName,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      store.projects.unshift(item);
      saveStore(store);
      return sendJson(res, 201, { ok: true, item });
    }

    if (req.method === 'POST' && pathname === '/api/admin/documents') {
      const body = JSON.parse(await readBody(req));
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      if (!title || !description) {
        return sendJson(res, 400, { error: 'Document title and description are required.' });
      }
      let url = String(body.url || '').trim();
      let fileName = '';
      if (body.fileData) {
        const saved = saveBase64Upload(body.fileData, body.fileName || 'document.pdf');
        if (saved) {
          url = saved.url;
          fileName = saved.fileName;
        }
      }
      const store = loadStore();
      const item = {
        id: `doc-${Date.now()}`,
        title,
        description,
        url,
        fileName,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      store.documents.unshift(item);
      saveStore(store);
      return sendJson(res, 201, { ok: true, item });
    }

    if (req.method === "PUT" && pathname.startsWith("/api/admin/projects/")) {
      const id = pathname.split("/")[4];
      const body = JSON.parse(await readBody(req));
      const store = loadStore();
      const idx = store.projects.findIndex((x) => x.id === id);
      if (idx === -1) return sendJson(res, 404, { error: "Project not found." });
      if (typeof body.htmlNote === "string") store.projects[idx].htmlNote = body.htmlNote.trim();
      if (typeof body.description === "string" && body.description.trim()) store.projects[idx].description = body.description.trim();
      if (typeof body.status === "string" && ["in progress", "upcoming", "complete"].includes(body.status.toLowerCase())) {
        store.projects[idx].status = body.status.toLowerCase();
      }
      if (body.pdfData) {
        const savedPdf = saveBase64Upload(body.pdfData, body.pdfName || "project-brief.pdf");
        if (savedPdf) {
          store.projects[idx].pdfUrl = savedPdf.url;
          store.projects[idx].pdfName = savedPdf.fileName;
        }
      }
      saveStore(store);
      return sendJson(res, 200, { ok: true, item: store.projects[idx] });
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/admin/items/')) {
      const parts = pathname.split('/');
      const kind = parts[4];
      const id = parts[5];
      const store = loadStore();
      if (kind === 'pictures') store.pictures = store.pictures.filter((x) => x.id !== id);
      else if (kind === 'projects') store.projects = store.projects.filter((x) => x.id !== id);
      else if (kind === 'documents') store.documents = store.documents.filter((x) => x.id !== id);
      else return sendJson(res, 400, { error: 'Unknown item type.' });
      saveStore(store);
      return sendJson(res, 200, { ok: true });
    }
  }

  // Page routes
  if (pathname === '/' || pathname === '/index.html') {
    return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
  }
  if (pathname === '/dashboard') {
    return serveFile(res, path.join(PUBLIC_DIR, 'dashboard.html'));
  }
  if (pathname === '/private-portal' || pathname === '/admin') {
    return serveFile(res, path.join(PUBLIC_DIR, 'private-portal.html'));
  }
  if (pathname === '/sitemap.xml') {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>http://localhost:${PORT}/</loc></url>
  <url><loc>http://localhost:${PORT}/dashboard</loc></url>
</urlset>`;
    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
    return res.end(xml);
  }
    if (pathname.startsWith("/item/")) {
    const slug = decodeURIComponent(pathname.replace("/item/", ""));
    const store = loadStore();
    const proj = (store.projects || []).find((x) => x.slug === slug || x.id === slug);
    const doc = !proj ? (store.documents || []).find((x) => x.slug === slug || x.id === slug) : null;
    const pic = !proj && !doc ? (store.pictures || []).find((x) => x.slug === slug || x.id === slug) : null;
    const item = proj || doc || pic || {
      title: "NTI-ETL10 Official Recruitment Announcement",
      description: "Official recruitment charter and role brief.",
      status: "in progress",
      lead: "NTI-ETL10 Command",
      img: "/images/nti-logo.jpg",
      htmlNote: "",
      pdfUrl: "",
      createdAt: "2026-12-25"
    };

    const escText = (s) => String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

    const decodeEntities = (s) => String(s || "")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&amp;/gi, "&");

    const renderNoteHtml = (raw) => {
      let s = String(raw || "").trim();
      if (!s) return "<p>" + escText(item.description || "") + "</p>";
      // If saved as escaped HTML entities, decode once
      if (/&lt;(section|div|h[1-6]|p|ul|ol|table|article)/i.test(s) && !/<(section|div|h[1-6]|p|ul|ol|table|article)/i.test(s)) {
        s = decodeEntities(s);
      }
      // Remove script, style, and inline event handlers
      s = s
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<\/style>[\s\S]*$/i, "")
        .replace(/\son\w+\s*=\s*("[^"]*"|'[^"]*'|[^\s>]+)/gi, "")
        .trim();

      if (/<[a-z][\s\S]*>/i.test(s)) return s;
      return "<p>" + escText(s).replace(/\n/g, "<br>") + "</p>";
    };

    const coverImg = item.img || item.url || "/images/nti-logo.jpg";
    const noteBody = renderNoteHtml(item.htmlNote || item.description || "");
    const pdfLink = item.pdfUrl || (doc && doc.url) || "";

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escText(item.title)} | NTI Reader</title>
  <link rel="stylesheet" href="/style.css">
  <style>
    .reader-card { max-width: 860px; margin: 18px auto 0; background: var(--card); border: 1px solid var(--border); border-radius: 18px; overflow: hidden; }
    .reader-hero { width: 100%; max-height: 320px; object-fit: cover; display: block; }
    .reader-body { padding: 22px; display: grid; gap: 14px; }
    .reader-html { border-top: 1px solid var(--border); padding-top: 16px; line-height: 1.65; color: #e2e8f0; }
    .reader-html .nti-note { display: grid; gap: 14px; }
    .reader-html .nti-note-badge { display: inline-block; width: fit-content; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #f0c44b; background: rgba(240,196,75,.12); border: 1px solid rgba(240,196,75,.35); }
    .reader-html .nti-note-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
    .reader-html .nti-note-box { background: rgba(11,16,36,.85); border: 1px solid rgba(148,163,184,.22); border-radius: 12px; padding: 14px; }
    .reader-html table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    .reader-html th, .reader-html td { border: 1px solid rgba(148,163,184,.22); padding: 8px 10px; text-align: left; }
    .reader-html th { background: rgba(139,92,246,.22); color: #fff; }
    .reader-html .nti-note-foot { font-size: 12.5px; color: #94a3b8; border-left: 3px solid #22d3ee; padding-left: 10px; }
    .pdf-frame { width: 100%; height: 500px; border: 1px solid var(--border); border-radius: 12px; background: #0b1024; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-left">
      <a href="/" class="brand">
        <img src="/images/nti-logo.jpg" alt="NTI Logo">
        <div class="brand-text">
          <div class="brand-title">NAVAKHOLO TERRAHUB INITIATIVE</div>
          <div class="brand-sub">Full Project Reader</div>
        </div>
      </a>
    </div>
    <div class="topbar-right">
      <a href="/dashboard" class="btn-ghost">← Dashboard</a>
      <a href="https://wa.me/254116088521" target="_blank" rel="noopener" class="btn-wa">WhatsApp Us</a>
    </div>
  </header>
  <main class="wrap">
    <article class="reader-card">
      <img class="reader-hero" src="${escText(coverImg)}" alt="${escText(item.title)}" onerror="this.src='/images/nti-logo.jpg'">
      <div class="reader-body">
        <h1 style="margin:0;font-size:clamp(22px,4vw,34px);">${escText(item.title)}</h1>
        <div class="reader-html">${noteBody}</div>
        ${pdfLink ? `<iframe class="pdf-frame" src="${escText(pdfLink)}" title="PDF Viewer"></iframe>` : ""}
        <div style="display:flex;gap:10px;flex-wrap:wrap;padding-top:6px;">
          <button id="copyShareBtn" class="btn-gold" type="button">Copy Share Link</button>
          <a class="btn-ghost" href="/dashboard">← Dashboard</a>
        </div>
      </div>
    </article>
  </main>
  <script>
    document.getElementById("copyShareBtn").addEventListener("click", async (e) => {
      try {
        await navigator.clipboard.writeText(location.href);
        e.target.textContent = "Link Copied";
        setTimeout(() => { e.target.textContent = "Copy Share Link"; }, 1500);
      } catch {}
    });
  </script>
</body>
</html>`);
  }
  // Static files
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  return serveFile(res, path.join(PUBLIC_DIR, safePath));
});

server.listen(PORT, () => {
  console.log(`NTI Portal running at http://localhost:${PORT}`);
  console.log(`Private Portal: http://localhost:${PORT}/private-portal (default password: Ezra)`);
});
