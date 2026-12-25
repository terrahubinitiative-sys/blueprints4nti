(function () {
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function plainOverview(raw, maxLen) {
    const text = String(raw || '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) return '';
    return text.length > maxLen ? text.slice(0, maxLen).trim() + '…' : text;
  }

  function normStatus(st) {
    const v = String(st || '').toLowerCase().trim();
    if (v === 'in progress' || v === 'current') return 'current';
    if (v === 'upcoming') return 'upcoming';
    if (v === 'complete' || v === 'completed') return 'complete';
    return 'current';
  }

  window.copyItemLink = function (slug, btn) {
    const url = location.origin + '/item/' + encodeURIComponent(slug);
    navigator.clipboard.writeText(url).then(() => {
      const old = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = old; }, 1400);
    }).catch(() => {});
  };

  function renderProjects(projs) {
    const projGrid = document.getElementById('projGrid');
    if (!projGrid) return;
    if (!projs.length) {
      projGrid.innerHTML = '<p style="color:var(--muted);">No projects published yet.</p>';
      return;
    }

    projGrid.innerHTML = projs.map((item) => {
      const slug = item.slug || item.id || '';
      const statusKey = normStatus(item.status);
      const pct = Math.max(0, Math.min(100, Number(item.pct ?? (statusKey === 'complete' ? 100 : 50))));
      const img = item.img || item.url || '/images/pillar-solution.jpg';
      const lead = item.lead || 'NTI-ETL10 Team';
      const desc = plainOverview(item.description || item.htmlNote || '', 120);

      return `
        <article class="proj-card" data-status="${esc(statusKey)}">
          <div class="proj-thumb">
            <img src="${esc(img)}" alt="${esc(item.title || 'Project')}" onerror="this.src='/images/pillar-solution.jpg'">
            <span class="status-pill">${esc(item.status || statusKey)}</span>
          </div>
          <div class="proj-body">
            <h3>${esc(item.title || 'Untitled Project')}</h3>
            <p>${esc(desc)}</p>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);">
              <span>Progress</span>
              <span>${pct}%</span>
            </div>
            <div style="height:6px;border-radius:999px;background:rgba(148,163,184,.2);overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#22d3ee,#f0c44b);"></div>
            </div>
            <div class="proj-foot">
              <span>Lead: ${esc(lead)}</span>
              <div style="display:flex;gap:8px;align-items:center;">
                <a href="/item/${encodeURIComponent(slug)}">Open →</a>
                <button type="button" onclick="copyItemLink('${esc(slug)}', this)">Share</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  async function syncAll() {
    try {
      const res = await fetch('/api/portal-data?_=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();

      const projs = Array.isArray(data.projects) ? data.projects : [];
      const pics = Array.isArray(data.pictures) ? data.pictures : [];
      const docs = Array.isArray(data.documents) ? data.documents : [];

      if (Array.isArray(window.PILLARS)) {
        window.PILLARS.length = 0;
        projs.forEach((item) => {
          window.PILLARS.push({
            slug: item.slug || item.id,
            title: item.title || 'Untitled Project',
            status: normStatus(item.status),
            pct: Number(item.pct ?? (normStatus(item.status) === 'complete' ? 100 : 50)),
            lead: item.lead || 'NTI-ETL10 Team',
            img: item.img || '/images/pillar-solution.jpg',
            desc: plainOverview(item.description || item.htmlNote, 110)
          });
        });
      }

      renderProjects(projs);

      const cntProj = document.getElementById('cntProjects');
      const kpiProj = document.getElementById('kpiProjects');
      const kpiPics = document.getElementById('kpiPictures');
      const kpiDocs = document.getElementById('kpiDocs');
      if (cntProj) cntProj.textContent = String(projs.length);
      if (kpiProj) kpiProj.textContent = String(projs.length);
      if (kpiPics) kpiPics.textContent = String(pics.length);
      if (kpiDocs) kpiDocs.textContent = String(docs.length);

      const picGrid = document.getElementById('picGrid');
      if (picGrid) {
        picGrid.innerHTML = pics.map((pic) => {
          const slug = pic.slug || pic.id || '';
          return `
            <article class="proj-card">
              <div class="proj-thumb">
                <img src="${esc(pic.url || '/images/nti-registration.jpg')}" alt="${esc(pic.title)}" onerror="this.src='/images/nti-registration.jpg'">
                <span class="status-pill">Overview</span>
              </div>
              <div class="proj-body">
                <h3>${esc(pic.title)}</h3>
                <p>${esc(plainOverview(pic.description || pic.htmlNote, 115))}</p>
                <div class="proj-foot">
                  <span>${esc(pic.createdAt || '')}</span>
                  <div style="display:flex;gap:8px;align-items:center;">
                    <a href="/item/${encodeURIComponent(slug)}">Open →</a>
                    <button type="button" onclick="copyItemLink('${esc(slug)}', this)">Copy Link</button>
                  </div>
                </div>
              </div>
            </article>
          `;
        }).join('') || '<p style="color:var(--muted);">No pictures published yet.</p>';
      }

      const docGrid = document.getElementById('docGrid');
      if (docGrid) {
        docGrid.innerHTML = docs.map((doc) => {
          const slug = doc.slug || doc.id || '';
          const rawUrl = String(doc.url || '').trim();
          const hasFile = rawUrl && !rawUrl.startsWith('/item/');
          const dlHref = hasFile ? rawUrl : ('/item/' + encodeURIComponent(slug));
          const dlAttr = hasFile ? ' download' : '';
          return `
            <div class="activity-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="min-width:0;flex:1 1 200px;">
                <strong style="display:block;color:#fff;">${esc(doc.title || 'Untitled Document')}</strong>
                <div style="font-size:12px;color:var(--muted);">${esc(plainOverview(doc.description || doc.htmlNote, 110))}</div>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <a class="btn-ghost" href="/item/${encodeURIComponent(slug)}">Open</a>
                <a class="btn-gold" href="${esc(dlHref)}"${dlAttr} target="_blank" rel="noopener">Download</a>
              </div>
            </div>
          `;
        }).join('') || '<p style="color:var(--muted);">No documents uploaded yet.</p>';
      }
    } catch {}
  }

  window.syncPortalDashboard = syncAll;

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncAll();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'nti_portal_sync') syncAll();
  });

  window.addEventListener('load', () => {
    syncAll();
    setInterval(syncAll, 5000);
  });
})();
