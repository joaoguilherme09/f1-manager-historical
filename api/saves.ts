import type { VercelRequest, VercelResponse } from '@vercel/node';
import { del, get, put } from '@vercel/blob';
import { createHash } from 'node:crypto';

// API de saves na nuvem (Vercel Blob privado).
// Cada jogador tem um "Código da Nuvem" secreto; o servidor guarda os saves sob o hash desse código.
// GET    /api/saves?code=XXXX-XXXX-XXXX-XXXX            → metadados dos slots
// GET    /api/saves?code=...&slot=slot1                → save completo
// PUT    /api/saves  { code, slot, meta, data }        → grava
// DELETE /api/saves?code=...&slot=slot1                → apaga

const CODE_RE = /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/;
const SLOTS = Array.from({ length: 10 }, (_, i) => `slot${i + 1}`);
const MAX_BYTES = 3_500_000;

function prefix(code: string) {
  const h = createHash('sha256').update(`${process.env.SAVE_PEPPER ?? 'f1m-historical'}:${code}`).digest('hex');
  return `saves/${h}/`;
}

async function readJson(path: string) {
  const r = await get(path, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  const text = await new Response(r.stream).text();
  return JSON.parse(text);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: 'Armazenamento em nuvem não configurado.' });
  const q = req.method === 'PUT' ? (req.body ?? {}) : req.query;
  const code = String(q.code ?? '').toUpperCase();
  if (!CODE_RE.test(code)) return res.status(400).json({ error: 'Código da Nuvem inválido.' });
  const base = prefix(code);
  try {
    if (req.method === 'GET') {
      const slot = q.slot ? String(q.slot) : null;
      if (slot) {
        if (!SLOTS.includes(slot)) return res.status(400).json({ error: 'Slot inválido.' });
        const data = await readJson(`${base}${slot}.json`);
        if (!data) return res.status(404).json({ error: 'Save não encontrado.' });
        return res.status(200).json({ data });
      }
      const metas = await Promise.all(SLOTS.map(async (s) => {
        try { const m = await readJson(`${base}${s}.meta.json`); return m ? { slot: s, ...m } : null; } catch { return null; }
      }));
      return res.status(200).json({ slots: metas.filter(Boolean) });
    }
    if (req.method === 'PUT') {
      const { slot, meta, data } = q as { slot: string; meta: unknown; data: unknown };
      if (!SLOTS.includes(slot)) return res.status(400).json({ error: 'Slot inválido.' });
      const body = JSON.stringify(data);
      if (!data || body.length > MAX_BYTES) return res.status(413).json({ error: 'Save vazio ou grande demais.' });
      const metaBody = JSON.stringify(meta ?? {});
      if (metaBody.length > 4000) return res.status(400).json({ error: 'Metadados grandes demais.' });
      const opts = { access: 'private' as const, allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' };
      await put(`${base}${slot}.json`, body, opts);
      await put(`${base}${slot}.meta.json`, metaBody, opts);
      return res.status(200).json({ ok: true, savedAt: Date.now() });
    }
    if (req.method === 'DELETE') {
      const slot = String(q.slot ?? '');
      if (!SLOTS.includes(slot)) return res.status(400).json({ error: 'Slot inválido.' });
      await del([`${base}${slot}.json`, `${base}${slot}.meta.json`]).catch(() => undefined);
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).json({ error: 'Método não permitido.' });
  } catch (e) {
    console.error('saves api error', e);
    return res.status(500).json({ error: 'Falha no armazenamento em nuvem.' });
  }
}
