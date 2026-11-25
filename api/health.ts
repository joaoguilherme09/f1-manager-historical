import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true, cloud: Boolean(process.env.BLOB_READ_WRITE_TOKEN), time: new Date().toISOString() });
}
