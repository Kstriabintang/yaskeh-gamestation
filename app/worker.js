import halaman from "./nota.html";
import masuk from "./login.html";

const LAMA = 7 * 24 * 3600; // detik, lama sesi login

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function sama(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest("SHA-256", enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

// tanda tangan sesi memakai password, jadi ganti password otomatis mengeluarkan semua sesi
async function tanda(habis, pw) {
  const enc = new TextEncoder();
  const kunci = await crypto.subtle.importKey("raw", enc.encode(pw), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const h = await crypto.subtle.sign("HMAC", kunci, enc.encode("sesi:" + habis));
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, "0")).join("");
}

async function sudahMasuk(req, pw) {
  const m = /(?:^|;\s*)sesi=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get("Cookie") || "");
  return !!m && +m[1] > Date.now() / 1000 && sama(m[2], await tanda(m[1], pw));
}

const html = (isi, status = 200, tambahan = {}) => new Response(isi, { status, headers: {
  "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "X-Robots-Tag": "noindex", ...tambahan } });
const salah = (teks, status) => html(masuk.replace("<!--PESAN-->", `<div class="salah" role="alert">${teks}</div>`), status);
const pindah = cookie => new Response(null, { status: 303, headers: { Location: "/admin", "Set-Cookie": cookie, "Cache-Control": "no-store" } });
const kue = (nilai, umur) => `sesi=${nilai}; Path=/admin; Max-Age=${umur}; HttpOnly; Secure; SameSite=Strict`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const admin = url.pathname === "/admin" || url.pathname.startsWith("/admin/");
    if (!admin) return env.ASSETS.fetch(req);

    const ip = req.headers.get("CF-Connecting-IP") || "lokal";
    if (!(await env.BATAS.limit({ key: ip })).success) return new Response("Terlalu banyak percobaan, tunggu sebentar.", { status: 429 });

    // tanpa password yang cukup panjang, halaman nota tetap terkunci
    if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 8)
      return new Response("Password admin belum dipasang.", { status: 503 });
    if (req.method === "POST" && (url.pathname === "/admin/login" || url.pathname === "/admin/logout")) {
      if (req.headers.get("Origin") !== url.origin) return new Response("Ditolak.", { status: 403 });
      if (url.pathname === "/admin/logout") return pindah(kue("", 0));
      if (!(await env.BATAS_LOGIN.limit({ key: ip })).success) return salah("Terlalu banyak percobaan. Tunggu 1 menit.", 429);
      const isian = new URLSearchParams(await req.text()).get("password") || "";
      if (!(await sama(isian, env.ADMIN_PASSWORD))) return salah("Password salah.", 401);
      const habis = Math.floor(Date.now() / 1000) + LAMA;
      return pindah(kue(`${habis}.${await tanda(String(habis), env.ADMIN_PASSWORD)}`, LAMA));
    }

    const boleh = await sudahMasuk(req, env.ADMIN_PASSWORD);
    if (url.pathname === "/admin" || url.pathname === "/admin/") return html(boleh ? halaman : masuk);
    if (!boleh) return json({ error: "belum masuk" }, 401);

    if (url.pathname === "/admin/api/nota") {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS nota (id TEXT PRIMARY KEY, isi TEXT NOT NULL, diubah INTEGER NOT NULL)").run();
      if (req.method === "GET") {
        const { results } = await env.DB.prepare("SELECT isi FROM nota ORDER BY diubah DESC LIMIT 500").all();
        return json(results.map(r => JSON.parse(r.isi)));
      }
      if (req.headers.get("Origin") !== url.origin) return json({ error: "asal ditolak" }, 403);
      if (req.method === "DELETE") {
        await env.DB.prepare("DELETE FROM nota WHERE id = ?").bind(url.searchParams.get("id") || "").run();
        return json({ ok: true });
      }
      if (req.method === "POST") {
        const teks = await req.text();
        let d;
        try { d = JSON.parse(teks); } catch { return json({ error: "data rusak" }, 400); }
        if (teks.length > 150000 || typeof d.id !== "string" || !Array.isArray(d.barang)) return json({ error: "data tidak sah" }, 400);
        await env.DB.prepare("INSERT INTO nota (id, isi, diubah) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET isi = ?2, diubah = ?3")
          .bind(d.id, teks, Date.now()).run();
        return json({ ok: true });
      }
    }
    return new Response("Tidak ada.", { status: 404 });
  },
};
