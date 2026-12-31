import halaman from "./nota.html";

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function sama(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest("SHA-256", enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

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
    let pass = "";
    try { pass = atob((req.headers.get("Authorization") || "").replace(/^Basic /, "")).split(":").slice(1).join(":"); } catch {}
    if (!(await sama(pass, env.ADMIN_PASSWORD)))
      return new Response("Perlu login.", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Nota Yaskeh", charset="UTF-8"' } });

    if (url.pathname === "/admin" || url.pathname === "/admin/")
      return new Response(halaman, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "X-Robots-Tag": "noindex" } });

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
        if (teks.length > 20000 || typeof d.id !== "string" || !Array.isArray(d.barang)) return json({ error: "data tidak sah" }, 400);
        await env.DB.prepare("INSERT INTO nota (id, isi, diubah) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET isi = ?2, diubah = ?3")
          .bind(d.id, teks, Date.now()).run();
        return json({ ok: true });
      }
    }
    return new Response("Tidak ada.", { status: 404 });
  },
};
