import type { NextFunction, Request, Response } from 'express';

const ALLOWED_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

function hostnameOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(`http://${value}`).hostname;
  } catch {
    return null;
  }
}

function originHostname(value: string): string | null {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

/**
 * Server ini hanya untuk localhost. Dua lapis yang dijaga:
 *
 * 1. Host header — menutup DNS rebinding, di mana domain jahat diarahkan
 *    ke 127.0.0.1 sehingga permintaan tampak "lokal".
 * 2. Origin + header kustom pada request mutasi — menutup CSRF dari situs
 *    lain yang sedang terbuka di browser yang sama. Browser tidak bisa
 *    mengirim header kustom lintas origin tanpa preflight, dan kita tidak
 *    pernah mengirim header CORS.
 */
export function securityMiddleware(req: Request, res: Response, next: NextFunction): void {
  const hostname = hostnameOf(req.headers.host);
  if (!hostname || !ALLOWED_HOSTNAMES.has(hostname)) {
    res.status(403).json({ error: 'Hanya boleh diakses dari localhost.' });
    return;
  }

  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD') {
    next();
    return;
  }

  if (req.get('x-fb-scan') !== '1') {
    res.status(403).json({ error: 'Header X-FB-Scan wajib ada pada permintaan mutasi.' });
    return;
  }

  const origin = req.get('origin');
  if (origin) {
    const originHost = originHostname(origin);
    if (!originHost || !ALLOWED_HOSTNAMES.has(originHost)) {
      res.status(403).json({ error: 'Origin tidak diizinkan.' });
      return;
    }
  }

  next();
}
