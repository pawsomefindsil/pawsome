// Pawsome Finds: serves the site and counts visits, product views and buy clicks.
// No cookies and no personal data: a visitor is told apart only by a hash of the day, IP and browser, which is kept for two days.

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|curl|wget|python|headless/i;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

async function hash(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}

function source(url, req) {
  const utm = url.searchParams.get('utm_source');
  if (utm) return utm.toLowerCase().slice(0, 40);
  const ref = req.headers.get('Referer') || '';
  let host = '';
  try { host = new URL(ref).hostname.replace(/^www\./, ''); } catch (e) {}
  if (/instagram/.test(host)) return 'instagram';
  if (/facebook|fb\.com/.test(host)) return 'facebook';
  if (/whatsapp|wa\.me/.test(host)) return 'whatsapp';
  if (/tiktok/.test(host)) return 'tiktok';
  if (/google/.test(host)) return 'google';
  if (!host || host === url.hostname) return 'direct';
  return host.slice(0, 40);
}

export class Counter {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS ev (day TEXT, kind TEXT, key TEXT, n INTEGER, PRIMARY KEY (day, kind, key));
                   CREATE TABLE IF NOT EXISTS seen (day TEXT, h TEXT, PRIMARY KEY (day, h));`);
  }
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/hit') {
      const { day, kind, key, h } = await req.json();
      if (h) {
        const c = this.sql.exec('INSERT OR IGNORE INTO seen VALUES (?, ?)', day, h);
        c.toArray();
        if (!c.rowsWritten) return new Response('dup');
        const old = new Date(Date.parse(day) - 2 * 864e5).toISOString().slice(0, 10);
        this.sql.exec('DELETE FROM seen WHERE day < ?', old);
      }
      this.sql.exec('INSERT INTO ev VALUES (?, ?, ?, 1) ON CONFLICT (day, kind, key) DO UPDATE SET n = n + 1', day, kind, key);
      return new Response('ok');
    }
    return Response.json(this.sql.exec('SELECT day, kind, key, n FROM ev ORDER BY day DESC').toArray());
  }
}

const counter = env => env.COUNTER.get(env.COUNTER.idFromName('main'));
const hit = (env, body) => counter(env).fetch('https://c/hit', { method: 'POST', body: JSON.stringify(body) });

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function stats(env) {
  const rows = await (await counter(env).fetch('https://c/all')).json();
  const names = {};
  try {
    const html = await (await env.ASSETS.fetch('https://a/index.html')).text();
    for (const m of html.matchAll(/\{id:'(\w+)', cat:'\w+', name:"([^"]+)"/g)) names[m[1]] = m[2];
  } catch (e) {}
  const sum = (kind, days) => {
    const t = {};
    for (const r of rows) if (r.kind === kind && (!days || days.includes(r.day))) t[r.key] = (t[r.key] || 0) + r.n;
    return Object.entries(t).sort((a, b) => b[1] - a[1]);
  };
  const tot = (kind, days) => sum(kind, days).reduce((a, [, n]) => a + n, 0);
  const d0 = today();
  const last = n => [...Array(n)].map((_, i) => new Date(Date.parse(d0) - i * 864e5).toISOString().slice(0, 10));
  const label = k => ({ instagram: 'אינסטגרם', direct: 'ישיר / לא ידוע', whatsapp: 'וואטסאפ', facebook: 'פייסבוק', tiktok: 'טיקטוק', google: 'גוגל' }[k] || k);
  const table = (title, list, map) => `<section><h2>${title}</h2>${list.length ? `<table>${list.map(([k, n]) => `<tr><td>${esc(map(k))}</td><td>${n}</td></tr>`).join('')}</table>` : '<p class="e">עוד אין נתונים</p>'}</section>`;
  const days = last(14).map(d => `<tr><td>${d.split('-').reverse().slice(0, 2).join('.')}</td><td>${tot('visit', [d])}</td><td>${sum('visit', [d]).filter(([k]) => k === 'instagram').map(([, n]) => n)[0] || 0}</td><td>${tot('product', [d])}</td><td>${tot('buy', [d])}</td></tr>`).join('');
  const pn = k => names[k] || k;
  const page = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>סטטיסטיקה | Pawsome Finds</title>
<style>body{font:15px/1.5 system-ui,sans-serif;background:#121212;color:#F3F0E8;margin:0;padding:24px;max-width:860px;margin-inline:auto}h1{color:#FFC93C;margin:0 0 4px}h2{font-size:17px;margin:28px 0 8px}.k{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:18px}.k div{background:#1e1e1e;border:1px solid #333;border-radius:14px;padding:14px}.k b{display:block;font-size:30px;color:#FFC93C}table{width:100%;border-collapse:collapse}td,th{padding:7px 8px;border-bottom:1px solid #2a2a2a;text-align:start}th{color:#aaa;font-weight:500}td:last-child{font-variant-numeric:tabular-nums}.e,.s{color:#999}</style></head><body>
<h1>Pawsome Finds: סטטיסטיקה</h1><p class="s">כניסה = מבקר אחד ביום (בלי עוגיות). מתעדכן בזמן אמת, שעון ישראל.</p>
<div class="k"><div>כניסות היום<b>${tot('visit', [d0])}</b></div><div>מאינסטגרם היום<b>${sum('visit', [d0]).filter(([k]) => k === 'instagram').map(([, n]) => n)[0] || 0}</b></div><div>כניסות 7 ימים<b>${tot('visit', last(7))}</b></div><div>לחיצות קנייה 7 ימים<b>${tot('buy', last(7))}</b></div></div>
<section><h2>14 הימים האחרונים</h2><table><tr><th>יום</th><th>כניסות</th><th>מאינסטגרם</th><th>צפיות במוצרים</th><th>לחיצות קנייה</th></tr>${days}</table></section>
${table('מאיפה הגיעו (30 יום)', sum('visit', last(30)), label)}
${table('מוצרים שנצפו (30 יום)', sum('product', last(30)), pn)}
${table('לחיצות "לרכישה ישירה מהספק" (30 יום)', sum('buy', last(30)), pn)}
</body></html>`;
  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const ua = req.headers.get('User-Agent') || '';
    const ip = req.headers.get('CF-Connecting-IP') || '';
    if (url.pathname === '/stats') {
      if (url.searchParams.get('k') !== env.STATS_KEY) return new Response('Not found', { status: 404 });
      return stats(env);
    }
    if (url.pathname === '/t' && req.method === 'POST') {
      let b = {};
      try { b = JSON.parse(await req.text()); } catch (e) {}
      if (!BOT.test(ua)) ctx.waitUntil((async () => {
        if (!['product', 'buy'].includes(b.k) || !/^[a-z]\d{1,2}$/.test(b.id || '')) return;
        const day = today();
        await hit(env, { day, kind: b.k, key: b.id, h: await hash([day, ip, ua, b.k, b.id].join('|')) });
      })());
      return new Response(null, { status: 204 });
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html') && !BOT.test(ua)) {
      const day = today();
      ctx.waitUntil((async () => hit(env, { day, kind: 'visit', key: source(url, req), h: await hash([day, ip, ua].join('|')) }))());
    }
    return env.ASSETS.fetch(req);
  }
};
