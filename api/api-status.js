const TIMEOUT_MS = 8000;

async function probe(name, url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = Date.now();
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'Rayy-Status-Monitor/4.0' },
      signal: controller.signal
    });
    const ms = Date.now() - started;
    const state = response.status < 500 ? 'online' : 'offline';
    return {
      state, ms, httpStatus: response.status,
      note: state === 'online'
        ? `Server merespons (HTTP ${response.status}); ini tes konektivitas, bukan tes download.`
        : `Server merespons dengan HTTP ${response.status}; layanan kemungkinan bermasalah.`
    };
  } catch (error) {
    return {
      state: 'offline', ms: Date.now() - started, httpStatus: null,
      note: error.name === 'AbortError'
        ? `Tidak ada respons dalam ${TIMEOUT_MS / 1000} detik.`
        : 'Gagal terhubung ke server API.'
    };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const testTikTok = 'https://www.tikwm.com/api/?url=https%3A%2F%2Fwww.tiktok.com%2F%40status%2Fvideo%2F0000000000000000000';
  const testInstagramKyzzz = process.env.KYZZ_API_KEY
    ? `https://api.kyzzz.xyz/api/download/instagram?url=${encodeURIComponent('https://www.instagram.com/reel/DgWmgsYzVIk/')}&apikey=${encodeURIComponent(process.env.KYZZ_API_KEY)}`
    : null;
  const testInstagramPrimary = 'https://api.siputzx.my.id/api/d/igdl?url=https%3A%2F%2Fwww.instagram.com%2Fp%2Fstatus-check%2F';
  const testInstagramBackup = 'https://api.vreden.my.id/api/igdl?url=https%3A%2F%2Fwww.instagram.com%2Fp%2Fstatus-check%2F';

  const jobs = [
    probe('TikTok', testTikTok),
    probe('Instagram Siputzx', testInstagramPrimary),
    probe('Instagram Vreden', testInstagramBackup)
  ];
  if (testInstagramKyzzz) jobs.splice(1, 0, probe('Instagram Kyzzz', testInstagramKyzzz));

  const results = await Promise.all(jobs);
  const services = {};
  results.forEach((item, index) => {
    const names = testInstagramKyzzz
      ? ['tiktok', 'instagram-kyzzz', 'instagram-siputzx', 'instagram-vreden']
      : ['tiktok', 'instagram-siputzx', 'instagram-vreden'];
    services[names[index]] = item;
  });

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  return res.status(200).json({
    checkedAt: new Date().toISOString(),
    note: 'Reachability probe only; an online status does not guarantee every download will succeed.',
    services
  });
}
