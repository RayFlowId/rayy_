// Vercel Function: Instagram downloader.
// Logikanya disamakan dengan sumber Instagram (;ig) di Vornyx Bot yang sudah berjalan:
//   1) yt-dlp (binary resmi diunduh otomatis ke /tmp)  ->  2) API pihak ketiga (Siputzx, plus IG_APIS bila diisi)
// Berbeda dengan bot, fungsi ini tidak mengunduh file-nya sendiri: ia mengembalikan link media langsung
// dan browser yang menyimpannya (batas respons Vercel hanya beberapa MB).
//
// Environment Variables (semuanya opsional):
//   IG_APIS             daftar template API tambahan, pisahkan dengan spasi/koma, pakai {url}  (default: Siputzx)
//   IG_COOKIES          isi file cookies format Netscape (membantu bila yt-dlp diminta login)
//   YTDLP_COOKIES       path file cookies (alternatif IG_COOKIES)
//   YTDLP_PATH          path binary yt-dlp sendiri
//   YTDLP_AUTOINSTALL   0 = jangan unduh yt-dlp otomatis
//   IG_YTDLP            0 = lewati yt-dlp, langsung pakai API
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const TOTAL_BUDGET_MS = 54000;   // vercel.json: maxDuration 60 detik
const INSTALL_BUDGET_MS = 18000;
const YTDLP_BUDGET_MS = 26000;
const API_TIMEOUT_MS = 12000;
const MAX_ITEMS = 5;
const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const LOCAL_YTDLP = path.join(os.tmpdir(), 'yt-dlp');

const envList = (name, fallback) => {
  const v = String(process.env[name] || '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  return v.length ? v : fallback;
};
const IG_APIS = () => envList('IG_APIS', ['https://api.siputzx.my.id/api/d/igdl?url={url}']);

function fail(code, message) { const e = new Error(message); e.code = code; return e; }

function validInstagramUrl(value) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) &&
      /(^|\.)instagram\.com$/i.test(url.hostname) &&
      /^\/(p|reel|reels|tv|share|stories)\//i.test(url.pathname);
  } catch {
    return false;
  }
}

/* ---------------- yt-dlp (sama seperti bot) ---------------- */
const autoInstall = () => String(process.env.YTDLP_AUTOINSTALL || '1') !== '0';
const tryRun = (bin) => new Promise((resolve) => execFile(bin, ['--version'], { timeout: 15000 }, (err, out) => resolve(err ? null : String(out || '').trim() || 'ok')));

let ytdlpBin = null;      // path yang terbukti jalan (di-cache selama instance Vercel hidup)
let ytdlpMissAt = 0;
let ytdlpProbe = null;

async function downloadYtdlpAsset(asset, dst, timeoutMs) {
  const res = await fetch(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`, {
    redirect: 'follow', signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 500 * 1024) throw new Error(`file terlalu kecil (${buf.length} byte)`);
  fs.writeFileSync(`${dst}.tmp`, buf, { mode: 0o755 });
  fs.renameSync(`${dst}.tmp`, dst);
  try { fs.chmodSync(dst, 0o755); } catch { /* abaikan */ }
}

async function installYtdlp(deadline) {
  if (!autoInstall()) return null;
  // 'yt-dlp' = zipapp Python (cadangan bila binary standalone tidak bisa jalan)
  const assets = [process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux', 'yt-dlp'];
  for (const asset of assets) {
    const left = Math.min(INSTALL_BUDGET_MS, deadline - Date.now());
    if (left < 3000) break;
    try {
      await downloadYtdlpAsset(asset, LOCAL_YTDLP, left);
      if (await tryRun(LOCAL_YTDLP)) return LOCAL_YTDLP;
    } catch { /* coba varian berikutnya */ }
  }
  return null;
}

function findYtdlp(deadline) {
  if (ytdlpBin) return Promise.resolve(ytdlpBin);
  if (ytdlpProbe) return ytdlpProbe;
  if (ytdlpMissAt && Date.now() - ytdlpMissAt < 10 * 60 * 1000) return Promise.resolve(null);
  ytdlpProbe = (async () => {
    for (const bin of [YTDLP, LOCAL_YTDLP]) {
      if (!(bin === YTDLP || fs.existsSync(bin))) continue;
      if (await tryRun(bin)) return bin;
    }
    return installYtdlp(deadline);
  })().then((b) => { ytdlpBin = b; ytdlpMissAt = b ? 0 : Date.now(); return b; }).finally(() => { ytdlpProbe = null; });
  return ytdlpProbe;
}

function classifyYtdlp(msg) {
  const m = String(msg || '');
  if (/private video|members-only|sign in|login required|log in|rate-limit reached|empty media response|restricted video|requested content is not available/i.test(m)) return fail('LOGIN', 'Konten privat / butuh login');
  if (/video unavailable|has been removed|no longer available|does not exist|unsupported url|not found|this video is not available|404/i.test(m)) return fail('NOT_FOUND', 'Postingan tidak ditemukan');
  return fail('DL_FAILED', m.split('\n').filter(Boolean).pop() || 'yt-dlp gagal');
}

function cookiesArg() {
  if (process.env.IG_COOKIES) {
    const file = path.join(os.tmpdir(), 'ig-cookies.txt');
    fs.writeFileSync(file, String(process.env.IG_COOKIES).replace(/\\n/g, '\n'), { mode: 0o600 });
    return ['--cookies', file];
  }
  if (process.env.YTDLP_COOKIES) return ['--cookies', process.env.YTDLP_COOKIES];
  return [];
}

function runYtdlpJson(bin, url, timeoutMs) {
  const args = ['--no-playlist', '--no-warnings', '--skip-download', '--dump-single-json',
    '-f', 'best[ext=mp4]/best', '--socket-timeout', '20', '--retries', '2', ...cookiesArg(), '--', url];
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, HOME: os.tmpdir(), XDG_CACHE_HOME: os.tmpdir() } }, (err, stdout, stderr) => {
      let info = null;
      try { info = JSON.parse(String(stdout || '').trim()); } catch { /* bukan JSON */ }
      if (!info) return reject(classifyYtdlp(stderr || (err && err.message)));
      resolve(info);
    });
  });
}

const IMAGE_EXT = /^(jpe?g|png|webp|heic)$/i;
function pickFormatUrl(entry) {
  const formats = Array.isArray(entry.formats) ? entry.formats : [];
  const muxed = formats.filter((f) => f.url && f.vcodec !== 'none' && f.acodec !== 'none');
  const pool = muxed.length ? muxed : formats.filter((f) => f.url && f.vcodec !== 'none');
  pool.sort((a, b) => (b.height || 0) - (a.height || 0));
  return pool[0] ? pool[0].url : '';
}

async function viaYtdlp(url, deadline) {
  if (String(process.env.IG_YTDLP || '1') === '0') throw fail('SKIP', 'yt-dlp dimatikan');
  const bin = await findYtdlp(deadline);
  if (!bin) throw fail('DL_FAILED', 'yt-dlp tidak tersedia di server');
  const left = Math.min(YTDLP_BUDGET_MS, deadline - Date.now());
  if (left < 4000) throw fail('DL_FAILED', 'waktu habis sebelum yt-dlp dijalankan');
  const info = await runYtdlpJson(bin, url, left);
  const entries = Array.isArray(info.entries) && info.entries.length ? info.entries : [info];
  const medias = [];
  for (const e of entries) {
    if (!e) continue;
    const mediaUrl = e.url || pickFormatUrl(e);
    if (!/^https?:\/\//i.test(mediaUrl || '')) continue;
    const isImage = IMAGE_EXT.test(String(e.ext || '')) || (e.vcodec === 'none' && e.acodec === 'none');
    medias.push({ type: isImage ? 'image' : 'video', url: mediaUrl, thumbnail: /^https?:\/\//i.test(e.thumbnail || '') ? e.thumbnail : undefined });
    if (medias.length >= MAX_ITEMS) break;
  }
  if (!medias.length) throw fail('NOT_FOUND', 'yt-dlp tidak menemukan link media');
  return { caption: String(info.title || info.description || '').trim(), medias };
}

/* ---------------- API pihak ketiga (sama seperti bot) ---------------- */
const SKIP_KEYS = /thumb|cover|image|poster|icon|avatar|preview|audio|music|profile/i;
const URL_KEYS = /^(dl|download|downloadurl|download_url|url|link|video|videourl|video_url|mp4|src|hd|sd)$/i;

/** Telusuri JSON respons dan kumpulkan URL media (urutan kemunculan), abaikan thumbnail/avatar. */
function collectUrls(node, out = [], depth = 0) {
  if (!node || depth > 7) return out;
  if (Array.isArray(node)) { for (const v of node) collectUrls(v, out, depth + 1); return out; }
  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string') {
        if (/^https?:\/\//i.test(v) && URL_KEYS.test(k) && !SKIP_KEYS.test(k)) out.push(v);
      } else collectUrls(v, out, depth + 1);
    }
  }
  return out;
}
function findTitle(node, depth = 0) {
  if (!node || depth > 5 || typeof node !== 'object') return '';
  if (typeof node.title === 'string' && node.title.trim()) return node.title.trim();
  for (const v of Object.values(node)) { const t = findTitle(v, depth + 1); if (t) return t; }
  return '';
}

// Jenis media: dari ekstensi URL; bila tidak jelas, tanya Content-Type ke server media.
async function detectType(u) {
  if (/\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(u)) return 'video';
  if (/\.(jpe?g|png|webp|heic)(\?|#|$)/i.test(u)) return 'image';
  try {
    const res = await fetch(u, { method: 'GET', headers: { 'User-Agent': UA, Range: 'bytes=0-0' }, signal: AbortSignal.timeout(5000) });
    const type = String(res.headers.get('content-type') || '').toLowerCase();
    try { await res.body?.cancel(); } catch { /* abaikan */ }
    if (/^image\//.test(type)) return 'image';
  } catch { /* anggap video */ }
  return 'video';
}

async function viaApi(template, url, deadline) {
  const timeout = Math.min(API_TIMEOUT_MS, deadline - Date.now());
  if (timeout < 3000) throw fail('API_DOWN', 'waktu habis sebelum API dipanggil');
  const endpoint = template.replace('{url}', encodeURIComponent(url));
  const host = (() => { try { return new URL(endpoint).hostname; } catch { return 'API'; } })();
  const res = await fetch(endpoint, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(timeout) });
  if (res.status === 429) throw fail('RATE_LIMIT', `${host}: layanan lagi membatasi permintaan`);
  let data = null;
  try { data = await res.json(); } catch { /* bukan JSON */ }
  if (res.status >= 400 || !data || typeof data !== 'object') throw fail('API_DOWN', `${host}: HTTP ${res.status}`);
  if (data.status === false || data.success === false) throw fail('NOT_FOUND', `${host}: ${String(data.message || data.error || 'Konten tidak ditemukan').slice(0, 150)}`);
  const urls = [...new Set(collectUrls(data))].slice(0, MAX_ITEMS);
  if (!urls.length) throw fail('NOT_FOUND', `${host}: link media tidak ada di respons`);
  const medias = [];
  for (const u of urls) medias.push({ type: await detectType(u), url: u });
  return { caption: findTitle(data), medias };
}

/* ---------------- handler ---------------- */
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Metode tidak didukung.' });
  }

  const input = typeof req.query.url === 'string' ? req.query.url : '';
  if (!validInstagramUrl(input)) {
    return res.status(400).json({ ok: false, error: 'Link harus berupa postingan, Reels, atau video Instagram yang valid.' });
  }

  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const errors = [];
  const note = (e) => { if (e.code !== 'SKIP') errors.push(e); };
  const done = (provider, result) => res.status(200).json({ ok: true, provider, result });

  try { return done('yt-dlp', await viaYtdlp(input, deadline)); } catch (e) { note(e); }

  for (const tpl of IG_APIS()) {
    try { return done('api', await viaApi(tpl, input, deadline)); } catch (e) { note(e); }
  }

  const pick = errors.find((e) => e.code === 'NOT_FOUND' || e.code === 'LOGIN') || errors.find((e) => e.code === 'RATE_LIMIT') || errors[errors.length - 1];
  const detail = errors.map((e) => e.message).join(' | ').slice(0, 400);
  return res.status(pick && (pick.code === 'NOT_FOUND' || pick.code === 'LOGIN') ? 404 : 502).json({
    ok: false,
    error: pick && pick.code === 'LOGIN'
      ? 'Postingan privat atau butuh login, jadi tidak bisa diunduh.'
      : `Media Instagram belum berhasil diambil. ${detail}`.trim()
  });
}
