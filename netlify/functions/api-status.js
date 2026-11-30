const TIMEOUT_MS = 8000;

async function probe(name, url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = Date.now();
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'Rayy-Status-Monitor/1.0' },
      signal: controller.signal
    });
    const ms = Date.now() - started;
    // HTTP 4xx tetap berarti host/API merespons. Status ini hanya mengukur
    // keterjangkauan endpoint, bukan keberhasilan download untuk semua URL.
    const state = response.status < 500 ? 'online' : 'offline';
    return {
      state,
      ms,
      httpStatus: response.status,
      note: state === 'online'
        ? `Server merespons (HTTP ${response.status}). Fungsi download tetap perlu diuji dengan tautan valid.`
        : `Server merespons dengan HTTP ${response.status}; layanan kemungkinan sedang bermasalah.`
    };
  } catch (error) {
    return {
      state: 'offline',
      ms: Date.now() - started,
      httpStatus: null,
      note: error.name === 'AbortError' ? `Tidak ada respons dalam ${TIMEOUT_MS / 1000} detik.` : 'Gagal terhubung ke server API.'
    };
  } finally {
    clearTimeout(timer);
  }
}

exports.handler = async () => {
  const testTikTok = 'https://www.tikwm.com/api/?url=https%3A%2F%2Fwww.tiktok.com%2F%40status%2Fvideo%2F0000000000000000000';
  const testInstagramPrimary = 'https://api.siputzx.my.id/api/d/igdl?url=https%3A%2F%2Fwww.instagram.com%2Fp%2Fstatus-check%2F';
  const testInstagramBackup = 'https://api.vreden.my.id/api/igdl?url=https%3A%2F%2Fwww.instagram.com%2Fp%2Fstatus-check%2F';

  const [tiktok, instagramPrimary, instagramBackup] = await Promise.all([
    probe('TikTok', testTikTok),
    probe('Instagram primary', testInstagramPrimary),
    probe('Instagram backup', testInstagramBackup)
  ]);

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify({
      checkedAt: new Date().toISOString(),
      note: 'Reachability probe only; not an end-to-end download test.',
      services: {
        tiktok,
        'instagram-primary': instagramPrimary,
        'instagram-backup': instagramBackup
      }
    })
  };
};
