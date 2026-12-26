import http from 'node:http';
import fs from 'node:fs';

export function createQrWeb({ bot, config }) {
  return http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/status') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(bot.snapshot(), null, 2));
      return;
    }

    if (urlPath === '/qr.png') {
      if (!fs.existsSync(config.qrPngPath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('QR not ready');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      fs.createReadStream(config.qrPngPath).pipe(res);
      return;
    }

    const state = bot.snapshot();
    const body = state.connected
      ? `<h1>✅ ${config.bot.name} Bot Connected</h1><p>${config.bot.creator} • v${config.bot.version} (${config.bot.buildCode})</p>`
      : `<h1>🤖 ${config.bot.name} Bot — Scan QR</h1>
         <p>WhatsApp → Settings → Linked Devices → Link a Device</p>
         <img src="/qr.png?v=${Date.now()}" alt="WhatsApp QR" width="300" />
         <p>Status: ${state.status}</p>
         <script>setTimeout(() => location.reload(), 5000);</script>`;

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(`<!doctype html><html><head><meta charset="utf-8"><title>${config.bot.name} Bot QR</title>
      <style>body{font-family:Segoe UI,Arial,sans-serif;text-align:center;background:#0b1520;color:#e8f1fa;padding:32px}
      img{border:8px solid #fff;border-radius:12px}</style></head><body>${body}</body></html>`);
  });
}
