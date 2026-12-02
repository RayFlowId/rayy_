(() => {
  'use strict';

  /* =========================================================
     Pengaturan layanan pengambil data (ganti jika pakai API sendiri)
     ========================================================= */
  const TT_API = 'https://www.tikwm.com/api/';
  const TT_ORIGIN = 'https://www.tikwm.com';

  // Instagram: daftar layanan yang dicoba berurutan. Kalau yang pertama gagal
  // atau kosong, lanjut ke berikutnya. Tambah, hapus, atau ganti sesuai kebutuhan.
  // Tiap fungsi menerima link Instagram dan mengembalikan URL permintaan (GET, hasil JSON).
  const IG_APIS = [
    (u) => `https://api.siputzx.my.id/api/d/igdl?url=${encodeURIComponent(u)}`,
    (u) => `https://api.vreden.my.id/api/igdl?url=${encodeURIComponent(u)}`
  ];

  const TT_VALID = /^https?:\/\/((www|vt|vm|m)\.)?tiktok\.com\//i;
  const IG_VALID = /^https?:\/\/((www|m)\.)?instagram\.com\/(p|reel|reels|tv|share)\//i;

  /* =========================================================
     Utilitas
     ========================================================= */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const mk = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const fmt = (n) => (n == null ? '' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' jt' : n >= 1e3 ? (n / 1e3).toFixed(1) + ' rb' : String(n));
  const mb = (b) => (b ? (b / 1048576).toFixed(1) + ' MB' : '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---- Unduh file (dipakai TikTok dan Instagram) ----
  async function download(url, name, btn) {
    const label = btn && btn.innerHTML;
    let bar, sub;
    if (btn) {
      btn.disabled = true;
      const main = btn.querySelector('span'); if (main) main.textContent = 'Mengunduh…';
      sub = btn.querySelector('small');
      bar = mk('i', 'bar'); btn.append(bar);
    }
    try {
      const res = await fetch(url, { referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error();
      const total = +res.headers.get('content-length') || 0;
      let blob;
      if (res.body && total) {
        const reader = res.body.getReader(), chunks = []; let got = 0;
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          chunks.push(value); got += value.length;
          const pct = Math.min(100, Math.round((got / total) * 100));
          if (bar) bar.style.width = pct + '%';
          if (sub) sub.textContent = pct + '%';
        }
        blob = new Blob(chunks, { type: res.headers.get('content-type') || '' });
      } else blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Download dimulai');
    } catch {
      const opened = window.open(url, '_blank', 'noopener');
      toast(opened
        ? 'File dibuka di tab baru. Gunakan menu browser untuk menyimpan.'
        : 'Browser memblokir unduhan. Buka tautan media dan simpan dari browser.');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = label; }
    }
  }

  function dlButton(text, sub, url, name, primary) {
    const b = mk('button', 'dl' + (primary ? ' primary' : ''));
    b.type = 'button';
    b.append(mk('span', '', text), mk('small', '', sub || ''));
    b.onclick = () => download(url, name, b);
    return b;
  }

  /* =========================================================
     TikTok
     ========================================================= */
  const ttAbs = (u) => (!u ? '' : u.startsWith('http') ? u : TT_ORIGIN + (u.startsWith('/') ? '' : '/') + u);

  async function fetchTikTok(url) {
    const res = await fetch(`${TT_API}?url=${encodeURIComponent(url)}&hd=1`);
    const json = await res.json();
    if (json.code !== 0 || !json.data) throw new Error(json.msg || 'gagal');
    return { data: json.data, title: json.data.title };
  }

  function renderTikTok(result, d) {
    const abs = ttAbs;
    const id = d.id || Date.now(), images = d.images || [];
    const isPhoto = images.length > 0;
    result.className = 'result' + (isPhoto ? ' photo-mode' : '');
    result.innerHTML = '';

    const info = mk('div', 'info');
    const author = mk('div', 'author');
    const av = mk('img'); av.src = abs(d.author && d.author.avatar); av.alt = '';
    const who = mk('div');
    who.append(
      mk('b', '', (d.author && d.author.nickname) || 'TikTok'),
      mk('span', '', d.author && d.author.unique_id ? '@' + d.author.unique_id : '')
    );
    author.append(av, who);
    const stats = mk('div', 'stats');
    [['Ditonton', d.play_count], ['Suka', d.digg_count], ['Komentar', d.comment_count]]
      .filter(([, v]) => v != null).forEach(([k, v]) => stats.append(mk('span', '', `${fmt(v)} ${k.toLowerCase()}`)));
    const actions = mk('div', 'actions');
    info.append(author, mk('p', 'title', d.title || ''), stats, actions);

    if (isPhoto) {
      const grid = mk('div', 'photos');
      images.forEach((u, i) => {
        const f = mk('div', 'photo');
        const im = mk('img'); im.src = abs(u); im.loading = 'lazy'; im.alt = `Foto ${i + 1}`;
        const b = mk('button', '', 'Simpan foto'); b.type = 'button';
        b.onclick = () => download(abs(u), `tiktok-${id}-${i + 1}.jpg`);
        f.append(im, b); grid.append(f);
      });
      const all = mk('button', 'dl primary'); all.type = 'button';
      all.innerHTML = `<span>Download semua foto</span><small>${images.length} foto</small>`;
      all.onclick = async () => {
        all.disabled = true;
        for (let i = 0; i < images.length; i++) { await download(abs(images[i]), `tiktok-${id}-${i + 1}.jpg`); await sleep(450); }
        all.disabled = false;
      };
      actions.append(all);
      if (d.music) actions.append(dlButton('Musik MP3', '', abs(d.music), `tiktok-${id}.mp3`));
      result.append(info, grid);
    } else {
      const media = mk('div', 'media');
      const v = mk('video'); v.controls = true; v.playsInline = true; v.preload = 'metadata';
      v.poster = abs(d.cover); v.src = abs(d.play);
      media.append(v);
      const hd = d.hdplay ? abs(d.hdplay) : abs(d.play);
      actions.append(dlButton(d.hdplay ? 'Video HD tanpa watermark' : 'Video tanpa watermark', mb(d.hd_size || d.size), hd, `tiktok-${id}-hd.mp4`, true));
      if (d.hdplay && d.play) actions.append(dlButton('Video SD tanpa watermark', mb(d.size), abs(d.play), `tiktok-${id}-sd.mp4`));
      if (d.wmplay) actions.append(dlButton('Video dengan watermark', mb(d.wm_size), abs(d.wmplay), `tiktok-${id}-wm.mp4`));
      if (d.music) actions.append(dlButton('Musik MP3', '', abs(d.music), `tiktok-${id}.mp3`));
      if (d.cover) actions.append(dlButton('Gambar sampul', '', abs(d.cover), `tiktok-${id}-cover.jpg`));
      result.append(media, info);
    }
  }

  /* =========================================================
     Instagram
     ========================================================= */
  const MEDIA_KEYS = [
    'video_url', 'videoUrl', 'video', 'download_url', 'downloadUrl',
    'image_url', 'imageUrl', 'display_url', 'src', 'url', 'download', 'link', 'href'
  ];
  const THUMB_KEYS = ['thumbnail_url', 'thumbnail', 'thumb', 'cover', 'preview', 'poster', 'display_url'];
  const SKIP_KEYS = /avatar|profile_pic|profile_picture|owner|author|creator|username|user_info/i;
  const isHttp = (s) => typeof s === 'string' && /^https?:\/\//i.test(s);
  const isIgPage = (s) => /^https?:\/\/((www|m)\.)?instagram\.com\//i.test(s);

  function extractMedia(json) {
    const items = [], seen = new Set();
    const push = (url, type, thumb) => {
      if (!isHttp(url) || isIgPage(url) || seen.has(url)) return;
      // Abaikan URL avatar/profil dan URL halaman, bukan file media.
      if (/\/(profile|avatar|s150x150)\//i.test(url)) return;
      seen.add(url);
      items.push({ url, type, thumb: isHttp(thumb) && !isIgPage(thumb) ? thumb : '' });
    };
    const inferType = (url, key, node) => {
      const meta = `${node.type || ''} ${node.media_type || ''} ${node.mime_type || ''} ${node.mime || ''}`.toLowerCase();
      if (/video|mp4|reel|clip/.test(meta) || /video/i.test(key) || /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(url)) return 'video';
      return 'image';
    };
    const visit = (node, depth = 0, parentKey = '') => {
      if (node == null || depth > 10) return;
      if (Array.isArray(node)) {
        node.forEach((child) => visit(child, depth + 1, parentKey));
        return;
      }
      if (typeof node !== 'object') {
        if (isHttp(node) && !SKIP_KEYS.test(parentKey)) {
          const type = inferType(node, parentKey, {});
          push(node, type, '');
        }
        return;
      }

      const thumbEntry = THUMB_KEYS.map((key) => [key, node[key]])
        .find(([key, value]) => !SKIP_KEYS.test(key) && isHttp(value));
      let found = false;
      for (const key of MEDIA_KEYS) {
        const value = node[key];
        if (!isHttp(value) || SKIP_KEYS.test(key)) continue;
        // Hindari mengambil link postingan Instagram sebagai file.
        if (isIgPage(value)) continue;
        push(value, inferType(value, key, node), thumbEntry && thumbEntry[1]);
        found = true;
      }

      // Jangan berhenti setelah menemukan satu URL: carousel bisa memiliki
      // beberapa media dalam satu objek atau di dalam properti turunannya.
      for (const [key, value] of Object.entries(node)) {
        if (SKIP_KEYS.test(key) || MEDIA_KEYS.includes(key) || THUMB_KEYS.includes(key)) continue;
        visit(value, depth + 1, key);
      }
    };
    visit(json);
    return items;
  }

  function findCaption(o, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 5) return '';
    for (const k of ['caption', 'title', 'description', 'text']) {
      if (typeof o[k] === 'string' && o[k].trim() && !isHttp(o[k])) return o[k].trim();
    }
    for (const v of Object.values(o)) {
      const c = findCaption(Array.isArray(v) ? v[0] : v, depth + 1);
      if (c) return c;
    }
    return '';
  }

  function cleanIg(raw) {
    try {
      const u = new URL(raw);
      if (!/(^|\.)instagram\.com$/i.test(u.hostname)) throw new Error('domain');
      let p = u.pathname;
      if (!p.endsWith('/')) p += '/';
      return `https://www.instagram.com${p}`;
    } catch {
      throw new Error('Link Instagram tidak valid.');
    }
  }

  async function fetchInstagram(raw) {
    const url = cleanIg(raw);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 35000);
    try {
      const res = await fetch(`/api/instagram?url=${encodeURIComponent(url)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: ctl.signal
      });
      let payload;
      try { payload = await res.json(); }
      catch { throw new Error(`Server downloader mengirim respons tidak valid (HTTP ${res.status}).`); }
      if (!res.ok || payload.ok === false) {
        throw new Error(payload.error || `Layanan Instagram gagal (HTTP ${res.status}).`);
      }
      const rawData = payload.result ?? payload.data ?? payload;
      const items = extractMedia(rawData);
      if (!items.length) {
        throw new Error(payload.error || 'API merespons, tetapi URL media tidak ditemukan. Pastikan postingan bersifat publik.');
      }
      const caption = findCaption(rawData);
      return { data: { items, caption }, title: caption };
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('Permintaan terlalu lama. Coba lagi beberapa saat.');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  function renderInstagram(result, { items, caption }) {
    const stamp = Date.now();
    const ext = (it) => (it.type === 'video' ? 'mp4' : 'jpg');
    const name = (it, i) => `instagram-${stamp}-${i + 1}.${ext(it)}`;
    result.className = 'result photo-mode';
    result.innerHTML = '';

    const info = mk('div', 'info');
    const head = mk('div', 'author');
    const who = mk('div');
    const nv = items.filter((i) => i.type === 'video').length, ni = items.length - nv;
    const count = [nv && `${nv} video`, ni && `${ni} foto`].filter(Boolean).join(' dan ');
    who.append(mk('b', '', 'Instagram'), mk('span', '', count));
    head.append(who);
    info.append(head);
    if (caption) info.append(mk('p', 'title', caption));

    const grid = mk('div', 'photos ig' + (items.length === 1 ? ' one' : ''));
    items.forEach((it, i) => {
      const card = mk('div', 'photo' + (it.type === 'video' ? ' vid' : ''));
      let node;
      if (it.type === 'video') {
        node = mk('video'); node.controls = true; node.playsInline = true; node.preload = 'metadata';
        node.referrerPolicy = 'no-referrer'; if (it.thumb) node.poster = it.thumb; node.src = it.url;
      } else {
        node = mk('img'); node.loading = 'lazy'; node.referrerPolicy = 'no-referrer'; node.alt = `Foto ${i + 1}`; node.src = it.url;
      }
      const b = mk('button', '', it.type === 'video' ? 'Simpan video' : 'Simpan foto'); b.type = 'button';
      b.onclick = () => download(it.url, name(it, i));
      card.append(node, b); grid.append(card);
    });

    if (items.length > 1) {
      const all = mk('button', 'dl primary'); all.type = 'button';
      all.append(mk('span', '', 'Download semua'), mk('small', '', `${items.length} file`));
      all.onclick = async () => {
        all.disabled = true;
        for (let i = 0; i < items.length; i++) { await download(items[i].url, name(items[i], i)); await sleep(450); }
        all.disabled = false;
      };
      const actions = mk('div', 'actions'); actions.append(all); info.append(actions);
    }
    result.append(info, grid);
  }

  /* =========================================================
     Halaman downloader (satu template untuk TikTok dan Instagram)
     ========================================================= */
  const CHECK = '<svg class="ic"><use href="#i-check"/></svg>';
  const PLATFORMS = {
    tiktok: {
      historyKey: 'rayy_history_tiktok',
      legacyKey: 'rayy_history', // riwayat versi lama dipindahkan ke sini
      valid: TT_VALID, fetch: fetchTikTok, render: renderTikTok,
      title: 'Download video dan foto TikTok dengan kualitas terbaik',
      lead: 'Tempel link postingan, pilih hasil yang kamu mau, lalu simpan. Satu halaman, tanpa iklan yang mengganggu.',
      placeholder: 'Tempel link TikTok di sini', aria: 'Link TikTok',
      hint: 'Mendukung link tiktok.com, vt.tiktok.com, dan vm.tiktok.com',
      pills: ['Tanpa watermark', 'Kualitas HD', 'Tanpa login'],
      stepsLead: 'Tiga langkah, biasanya selesai kurang dari 10 detik.',
      steps: [
        ['Salin link', 'Buka postingan di TikTok, tekan Bagikan, lalu pilih Salin link.'],
        ['Tempel di rayy', 'Tempel di kolom paling atas, lalu tekan Download. Tombol Tempel mengambil langsung dari clipboard.'],
        ['Pilih dan simpan', 'Pilih video HD, SD, foto, atau MP3. File masuk ke folder Download di perangkatmu.']
      ],
      emptyMsg: 'Link belum diisi. Tempel link TikTok, lalu tekan Download.',
      invalidMsg: 'Ini bukan link TikTok. Salin lewat tombol Bagikan di TikTok, lalu tempel lagi.',
      failMsg: 'Video tidak bisa diambil. Akunnya mungkin privat atau postingan sudah dihapus. Cek linknya, lalu coba lagi.'
    },
    instagram: {
      historyKey: 'rayy_history_instagram',
      valid: IG_VALID, fetch: fetchInstagram, render: renderInstagram,
      title: 'Download Reels, video, dan foto Instagram',
      lead: 'Tempel link Reels atau postingan Instagram, pilih hasil yang kamu mau, lalu simpan.',
      placeholder: 'Tempel link Instagram di sini', aria: 'Link Instagram',
      hint: 'Mendukung link instagram.com untuk Reels (/reel/), video, dan foto (/p/)',
      pills: ['Reels dan video', 'Foto dan carousel', 'Tanpa login'],
      stepsLead: 'Tiga langkah. Hanya untuk postingan dari akun publik.',
      steps: [
        ['Salin link', 'Buka Reels atau postingan di Instagram, tekan ikon kirim, lalu pilih Salin link.'],
        ['Tempel di rayy', 'Tempel di kolom paling atas, lalu tekan Download. Tombol Tempel mengambil langsung dari clipboard.'],
        ['Pilih dan simpan', 'Pilih video atau foto yang mau disimpan. File masuk ke folder Download di perangkatmu.']
      ],
      emptyMsg: 'Link belum diisi. Tempel link Instagram, lalu tekan Download.',
      invalidMsg: 'Ini bukan link postingan Instagram. Pilih Salin link dari Reels atau postingan, lalu tempel lagi.',
      failMsg: 'Media Instagram belum berhasil diambil. Pastikan akun publik dan postingan masih tersedia.'
    }
  };

  function mountDownloader(key, cfg, root) {
    root.append($('#tpl-dl').content.cloneNode(true));
    const set = (name, text) => { $(`[data-t="${name}"]`, root).textContent = text; };
    set('title', cfg.title); set('lead', cfg.lead); set('hint', cfg.hint); set('stepsLead', cfg.stepsLead);
    cfg.pills.forEach((p) => { const li = mk('li'); li.innerHTML = CHECK; li.append(p); $('[data-t="pills"]', root).append(li); });
    cfg.steps.forEach(([h, p], i) => {
      const li = mk('li');
      li.append(mk('span', 'n', String(i + 1)), mk('h3', '', h), mk('p', '', p));
      $('[data-t="steps"]', root).append(li);
    });

    const form = $('form', root), input = $('input', root), go = $('[data-act="go"]', root);
    const errBox = $('.error', root), loading = $('.loading', root), result = $('.result', root);
    const historyBox = $('.history', root), historyList = $('.history ul', root);
    errBox.id = `err-${key}`;
    input.placeholder = cfg.placeholder; input.setAttribute('aria-label', cfg.aria); input.setAttribute('aria-describedby', errBox.id);

    const showError = (msg) => { errBox.textContent = msg; errBox.hidden = !msg; input.setAttribute('aria-invalid', msg ? 'true' : 'false'); };

    // Riwayat (tersimpan di peramban)
    const getHistory = () => {
      try {
        const raw = localStorage.getItem(cfg.historyKey) ?? (cfg.legacyKey ? localStorage.getItem(cfg.legacyKey) : null);
        return JSON.parse(raw) || [];
      } catch { return []; }
    };
    const setHistory = (h) => { try { localStorage.setItem(cfg.historyKey, JSON.stringify(h)); } catch {} };
    function renderHistory() {
      const h = getHistory(); historyBox.hidden = !h.length; historyList.innerHTML = '';
      h.forEach((item) => {
        const li = mk('li');
        const b = mk('button', '', 'Buka lagi'); b.type = 'button';
        b.onclick = () => { input.value = item.url; form.requestSubmit(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        li.append(mk('span', '', item.title || item.url), b); historyList.append(li);
      });
    }
    function pushHistory(url, title) {
      const h = getHistory().filter((x) => x.url !== url);
      h.unshift({ url, title: (title || '').slice(0, 80) });
      setHistory(h.slice(0, 6)); renderHistory();
    }
    $('[data-act="clear"]', root).onclick = () => { setHistory([]); renderHistory(); };

    // Tempel dari clipboard
    $('[data-act="paste"]', root).onclick = async () => {
      try {
        input.value = (await navigator.clipboard.readText()).trim(); input.focus();
        if (cfg.valid.test(input.value)) form.requestSubmit();
      } catch { toast('Clipboard diblokir, tempel manual saja (Ctrl+V)'); input.focus(); }
    };

    // Kirim form
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); showError(''); result.hidden = true;
      const url = input.value.trim();
      if (!url) return showError(cfg.emptyMsg);
      if (!cfg.valid.test(url)) return showError(cfg.invalidMsg);
      go.disabled = true; loading.hidden = false;
      try {
        let response, lastError;
        let retryCount = 0;
        try { retryCount = Math.max(0, Math.min(3, Number(JSON.parse(localStorage.getItem('rayy_v4_settings') || '{}').retry ?? 2))); } catch {}
        for (let attempt = 0; attempt <= retryCount; attempt++) {
          try { response = await cfg.fetch(url); break; }
          catch (err) { lastError = err; if (attempt < retryCount) await sleep(700 * (attempt + 1)); }
        }
        if (!response) throw lastError || new Error('Permintaan gagal');
        const { data, title } = response;
        document.dispatchEvent(new CustomEvent('rayy:download-event', { detail: { platform: root.dataset.platform, url, title: title || '' } }));
        cfg.render(result, data);
        result.hidden = false;
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
        pushHistory(url, title);
      } catch { showError(cfg.failMsg); }
      finally { go.disabled = false; loading.hidden = true; }
    });
    input.addEventListener('input', () => showError(''));
    renderHistory();
  }

  $$('[data-platform]').forEach((root) => mountDownloader(root.dataset.platform, PLATFORMS[root.dataset.platform], root));

  /* =========================================================
     Menu kanan atas
     ========================================================= */
  const menuBtn = $('#menuBtn'), menuPanel = $('#menuPanel');
  const dlToggle = $('#dlToggle'), dlList = $('#dlList');
  const setDl = (open) => { dlList.hidden = !open; dlToggle.setAttribute('aria-expanded', String(open)); };
  dlToggle.addEventListener('click', () => setDl(dlList.hidden));
  const setMenu = (open) => { menuPanel.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); if (!open) setDl(false); };
  menuBtn.addEventListener('click', () => setMenu(menuPanel.hidden));
  menuPanel.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('click', (e) => { if (!menuPanel.hidden && !e.target.closest('.menu')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menuPanel.hidden) { setMenu(false); menuBtn.focus(); } });

  /* =========================================================
     Perpindahan halaman (Home, TikTok, Instagram, Info)
     ========================================================= */
  const TITLES = {
    home: 'rayy – Dashboard',
    tiktok: 'rayy – Download TikTok',
    instagram: 'rayy – Download Instagram',
    info: 'rayy – Info developer'
  };
  const views = $$('[data-view]');
  let firstRoute = true;

  function route() {
    const raw = location.hash.replace(/^#\/?/, '');
    const name = TITLES[raw] ? raw : 'home';
    views.forEach((v) => { v.hidden = v.dataset.view !== name; });
    $$('[data-route]').forEach((a) => {
      if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = TITLES[name];
    setMenu(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (!firstRoute) {
      const h = $('h1', views.find((v) => v.dataset.view === name));
      if (h) h.focus({ preventScroll: true });
    }
    firstRoute = false;
  }
  addEventListener('hashchange', route);
  route();
})();

/* =========================================================
   Latar: partikel jaringan + orb bokeh + cahaya kursor
   ========================================================= */
(() => {
  const c = document.getElementById('bg'); if (!c) return;
  const ctx = c.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = ['45,42,110', '124,111,224', '170,160,240'];
  const ORB = ['124,111,224', '255,150,190', '90,200,170'];
  const LINK = 130, REACH = 170;
  let w, h, ps = [], orbs = [], raf, mouse = { x: -999, y: -999, sx: 0, sy: 0 };

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    c.width = w * dpr; c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(95, Math.max(30, (w * h) / 15000)));
    ps = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
      r: Math.random() * 1.8 + 0.8, a: Math.random() * 0.35 + 0.25,
      col: COLORS[Math.floor(Math.random() * COLORS.length)]
    }));
    orbs = Array.from({ length: w < 700 ? 4 : 7 }, (_, i) => ({
      x: Math.random() * w, y: Math.random() * h, r: 50 + Math.random() * 90,
      vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18,
      d: 0.01 + Math.random() * 0.03, col: ORB[i % ORB.length], a: 0.10 + Math.random() * 0.08
    }));
    draw(true);
  }

  function draw(once) {
    ctx.clearRect(0, 0, w, h);
    mouse.sx += (mouse.x - mouse.sx) * 0.08; mouse.sy += (mouse.y - mouse.sy) * 0.08;
    const px = mouse.x < 0 ? 0 : mouse.sx - w / 2, py = mouse.y < 0 ? 0 : mouse.sy - h / 2;
    for (const o of orbs) {
      if (!reduce) {
        o.x += o.vx; o.y += o.vy;
        if (o.x < -o.r) o.x = w + o.r; else if (o.x > w + o.r) o.x = -o.r;
        if (o.y < -o.r) o.y = h + o.r; else if (o.y > h + o.r) o.y = -o.r;
      }
      const x = o.x - px * o.d * 6, y = o.y - py * o.d * 6;
      const g = ctx.createRadialGradient(x, y, 0, x, y, o.r);
      g.addColorStop(0, `rgba(${o.col},${o.a})`); g.addColorStop(0.7, `rgba(${o.col},${o.a * 0.35})`); g.addColorStop(1, `rgba(${o.col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, o.r, 0, 6.2832); ctx.fill();
    }
    if (mouse.x > 0) {
      const g = ctx.createRadialGradient(mouse.sx, mouse.sy, 0, mouse.sx, mouse.sy, 240);
      g.addColorStop(0, 'rgba(124,111,224,.10)'); g.addColorStop(1, 'rgba(124,111,224,0)');
      ctx.fillStyle = g; ctx.fillRect(mouse.sx - 240, mouse.sy - 240, 480, 480);
    }
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!reduce) {
        p.x += p.vx; p.y += p.vy;
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < 120 && d > 0) { const f = (1 - d / 120) * 0.7; p.x += (dx / d) * f; p.y += (dy / d) * f; }
        if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
      }
      ctx.fillStyle = `rgba(${p.col},${p.a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      for (let j = i + 1; j < ps.length; j++) {
        const q = ps[j], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < LINK) {
          ctx.strokeStyle = `rgba(45,42,110,${(1 - d / LINK) * 0.15})`;
          ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
      }
      const md = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (md < REACH) {
        ctx.strokeStyle = `rgba(124,111,224,${(1 - md / REACH) * 0.32})`;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      }
    }
    if (!reduce && once !== true) raf = requestAnimationFrame(draw);
  }

  function start() { cancelAnimationFrame(raf); if (!reduce) raf = requestAnimationFrame(draw); }
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { size(); start(); }, 150); });
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
  document.addEventListener('pointerleave', () => { mouse.x = mouse.y = -999; });
  document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : start()));
  size(); start();
})();
