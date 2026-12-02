# rayy_

## Konfigurasi API Instagram Kyzzz (Rayy Downloader V4)

1. Buka Vercel Dashboard → project Rayy → **Settings** → **Environment Variables**.
2. Tambahkan:
   - **Name:** `KYZZ_API_KEY`
   - **Value:** API key Kyzzz milikmu.
   - **Environment:** Production, Preview, dan Development sesuai kebutuhan.
3. Simpan, lalu lakukan **Redeploy** agar environment variable terbaca.
4. Endpoint website tetap `/api/instagram?url=LINK_INSTAGRAM`. API key tidak ditaruh di frontend.

Urutan provider Instagram:
1. Kyzzz (utama; aktif jika `KYZZ_API_KEY` tersedia)
2. Siputzx (fallback)
3. Vreden (fallback)

Jika key belum diatur, Kyzzz dilewati dan provider cadangan tetap berjalan. Jangan masukkan API key ke `script.js`, HTML, atau repository publik. Jika key yang pernah dibagikan sudah terpapar, buat/ganti key baru di penyedia API lalu perbarui environment variable Vercel.

Catatan: API Kyzzz dipanggil dari Vercel Function agar key tidak dikirim ke browser. Status monitor mengukur respons endpoint, bukan menjamin setiap postingan dapat diunduh.
