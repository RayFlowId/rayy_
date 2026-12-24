# rayy_

## Instagram Downloader (Rayy Downloader V4)

Endpoint website: `/api/instagram?url=LINK_INSTAGRAM` (Vercel Function). Logikanya sama dengan sumber Instagram (`;ig`) di Vornyx Bot:

1. **yt-dlp** - binary resmi diunduh otomatis dari GitHub ke `/tmp` saat pertama dipakai, lalu dipakai ulang selama instance hidup.
2. **API pihak ketiga** - Siputzx (`https://api.siputzx.my.id/api/d/igdl?url={url}`), plus API lain dari `IG_APIS`.

Fungsi ini mengembalikan link media langsung dan browser yang menyimpannya (tidak mengunduh file di server).

### Environment Variables (semua opsional)
Vercel Dashboard -> project -> Settings -> Environment Variables, lalu Redeploy.

| Nama | Fungsi |
| --- | --- |
| `IG_APIS` | API tambahan/pengganti, pisahkan dengan spasi atau koma, pakai `{url}` |
| `IG_COOKIES` | Isi file cookies Netscape, membantu bila yt-dlp diminta login |
| `YTDLP_COOKIES` | Path file cookies (alternatif `IG_COOKIES`) |
| `YTDLP_PATH` | Path binary yt-dlp sendiri |
| `YTDLP_AUTOINSTALL` | `0` = jangan unduh yt-dlp otomatis |
| `IG_YTDLP` | `0` = lewati yt-dlp, langsung ke API |

Catatan: fungsi dibatasi 60 detik (`vercel.json`). Status monitor hanya mengukur apakah server API terjangkau, bukan menjamin setiap postingan bisa diunduh.


## Pinterest (baru)
Endpoint Vercel: `/api/pinterest?mode=search&q=...`, `/api/pinterest?mode=download&url=...`, `/api/pinterest?mode=stalk&username=...`, `/api/pinterest?mode=lens&url=...`. Fitur memakai konten publik dan resource web Pinterest; struktur internal Pinterest dapat berubah sewaktu-waktu. Lens hanya menerima URL gambar publik (belum upload file lokal). Hasil media ditautkan langsung ke host media asal.
