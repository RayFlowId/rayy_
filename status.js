(() => {
  'use strict';
  const button = document.getElementById('checkButton');
  const overallDot = document.getElementById('overallDot');
  const overallTitle = document.getElementById('overallTitle');
  const overallText = document.getElementById('overallText');
  const cards = [...document.querySelectorAll('[data-service]')];
  const labels = { online: 'Terjangkau', offline: 'Tidak terjangkau', checking: 'Memeriksa…' };
  const time = () => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date());

  function paint(card, result) {
    const pill = card.querySelector('.status-pill');
    const meta = card.querySelectorAll('.service-meta b');
    pill.className = `status-pill ${result.state}`;
    pill.textContent = labels[result.state] || 'Belum diperiksa';
    meta[0].textContent = result.ms == null ? '—' : `${result.ms} ms`;
    meta[1].textContent = time();
    card.querySelector('.service-note').textContent = result.note || 'Pemeriksaan selesai.';
  }

  async function checkAll() {
    button.disabled = true;
    button.textContent = 'Sedang memeriksa…';
    overallDot.className = 'summary-dot warn';
    overallTitle.textContent = 'Pemeriksaan berlangsung';
    overallText.textContent = 'Menghubungi layanan API…';
    cards.forEach(card => paint(card, { state: 'checking', note: 'Menghubungi server API…' }));
    try {
      const response = await fetch('/.netlify/functions/api-status', { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error(`Status monitor merespons HTTP ${response.status}. Pastikan Netlify Functions sudah ter-deploy.`);
      const payload = await response.json();
      for (const card of cards) {
        const result = payload.services && payload.services[card.dataset.service];
        paint(card, result || { state: 'offline', note: 'Data status tidak tersedia.' });
      }
      const values = Object.values(payload.services || {});
      const online = values.filter(item => item.state === 'online').length;
      const offline = values.length - online;
      if (offline === 0 && values.length) {
        overallDot.className = 'summary-dot good'; overallTitle.textContent = 'Semua server dapat dijangkau';
        overallText.textContent = `${online} dari ${values.length} layanan merespons pemeriksaan.`;
      } else if (online > 0) {
        overallDot.className = 'summary-dot warn'; overallTitle.textContent = 'Sebagian layanan bermasalah';
        overallText.textContent = `${online} layanan terjangkau, ${offline} tidak terjangkau.`;
      } else {
        overallDot.className = 'summary-dot bad'; overallTitle.textContent = 'Layanan belum dapat dijangkau';
        overallText.textContent = 'Tidak ada layanan yang berhasil merespons pemeriksaan.';
      }
    } catch (error) {
      overallDot.className = 'summary-dot bad'; overallTitle.textContent = 'Pemeriksaan gagal'; overallText.textContent = error.message;
      cards.forEach(card => paint(card, { state: 'offline', note: 'Tidak dapat memuat hasil pemeriksaan. Periksa deployment Netlify Functions.' }));
    } finally {
      button.disabled = false; button.textContent = 'Periksa semua API';
    }
  }
  button.addEventListener('click', checkAll);
  checkAll();
})();
