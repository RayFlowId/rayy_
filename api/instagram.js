// Vercel Function: Instagram downloader with automatic provider fallback.
// Configure KYZZ_API_KEY in Vercel Project Settings > Environment Variables.
const TIMEOUT_MS = 18000;

const PROVIDERS = [
  {
    name: 'Kyzzz',
    enabled: () => Boolean(process.env.KYZZ_API_KEY),
    build: (url) => `https://api.kyzzz.xyz/api/download/instagram?url=${encodeURIComponent(url)}&apikey=${encodeURIComponent(process.env.KYZZ_API_KEY)}`
  },
  {
    name: 'Siputzx',
    enabled: () => true,
    build: (url) => `https://api.siputzx.my.id/api/d/igdl?url=${encodeURIComponent(url)}`
  },
  {
    name: 'Vreden',
    enabled: () => true,
    build: (url) => `https://api.vreden.my.id/api/igdl?url=${encodeURIComponent(url)}`
  }
];

function validInstagramUrl(value) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) &&
      /(^|\.)instagram\.com$/i.test(url.hostname) &&
      /^\/(p|reel|reels|tv|share)\//i.test(url.pathname);
  } catch {
    return false;
  }
}

function providerFailed(payload) {
  if (!payload || typeof payload !== 'object') return true;
  if (payload.success === false || payload.ok === false || payload.status === false) return true;
  if (payload.result && Array.isArray(payload.result.medias) && payload.result.medias.length) return false;
  if (Array.isArray(payload.medias) && payload.medias.length) return false;
  const message = String(payload.message || payload.msg || payload.error || '').toLowerCase();
  return /error|failed|gagal|not found|private|invalid url/.test(message) &&
    !payload.data && !payload.result && !payload.medias;
}

async function requestProvider(provider, url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(provider.build(url), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; RayyDownloader/4.0)'
      },
      signal: controller.signal,
      redirect: 'follow'
    });
    const text = await response.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`Respons ${provider.name} bukan JSON (HTTP ${response.status}).`);
    }
    if (!response.ok || providerFailed(payload)) {
      const reason = payload && (payload.message || payload.msg || payload.error);
      throw new Error(reason
        ? `${provider.name}: ${String(reason).slice(0, 180)}`
        : `${provider.name} merespons HTTP ${response.status}.`);
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(`${provider.name} timeout setelah ${TIMEOUT_MS / 1000} detik.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Metode tidak didukung.' });
  }

  const input = typeof req.query.url === 'string' ? req.query.url : '';
  if (!validInstagramUrl(input)) {
    return res.status(400).json({
      ok: false,
      error: 'Link harus berupa postingan, Reels, atau video Instagram yang valid.'
    });
  }

  const failures = [];
  const providers = PROVIDERS.filter((provider) => provider.enabled());
  for (const provider of providers) {
    try {
      const result = await requestProvider(provider, input);
      return res.status(200).json({
        ok: true,
        provider: provider.name,
        result
      });
    } catch (error) {
      failures.push(error.message || `${provider.name} gagal.`);
    }
  }

  return res.status(502).json({
    ok: false,
    error: `Semua layanan Instagram sedang gagal. ${failures.join(' ')}`
  });
}
