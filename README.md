# Yaskeh Gamestation

Profil usaha rental dan jual beli PlayStation di Pematang Reba.

Live: https://yaskehgamestation.my.id

- Satu halaman HTML, CSS dan JavaScript tanpa framework
- Animasi saat scroll, boks 3D dengan CSS, tampilan responsif
- Aplikasi nota di `/admin`: invoice dan kwitansi ke PDF, tanda tangan di layar, riwayat di Cloudflare D1
- Login admin dengan sesi bertanda tangan (HMAC) dan pembatasan percobaan; password disimpan sebagai secret `ADMIN_PASSWORD`
- Dihosting di Cloudflare Workers (static assets): `npx wrangler deploy`

Gambar game (milik penerbit masing-masing) tidak disertakan di repo; taruh sendiri di `situs/img/game/`.

Foto PS4: Wikimedia Commons (domain publik). PlayStation adalah merek dagang Sony Interactive Entertainment.
