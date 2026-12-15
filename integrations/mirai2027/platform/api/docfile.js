// Company documents (CSD report, tax PIN, B-BBEE affidavit and so on), kept as
// private blobs under desk/docs/. POST stores one file; GET hands it back to a
// signed-in team member.
import { put, get } from '@vercel/blob';
import { whoIs } from './_store.js';

const ID = /^[\w-]{1,80}$/;
const MAX = 3 * 1024 * 1024;
const TYPES = /^(application\/pdf|image\/(png|jpeg|webp)|text\/plain|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/msword)$/;
const safe = n => String(n || 'document').normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').slice(0, 100) || 'document';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  if (req.method === 'POST' && who.role === 'employee') return res.status(403).json({ error: 'Only an admin can upload company documents' });
  try {
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      if (!ID.test(String(body.id || ''))) return res.status(400).json({ error: 'Bad document id' });
      const type = TYPES.test(String(body.type || '')) ? body.type : 'application/octet-stream';
      const buf = Buffer.from(String(body.data || ''), 'base64');
      if (!buf.length) return res.status(400).json({ error: 'Empty file' });
      if (buf.length > MAX) return res.status(413).json({ error: 'Files must be under 3 MB' });
      const path = `desk/docs/${body.id}/${Date.now().toString(36)}-${safe(body.name)}`;
      await put(path, buf, { access: 'private', contentType: type, addRandomSuffix: false, allowOverwrite: true });
      return res.status(200).json({ path, size: buf.length, type });
    }
    if (req.method === 'GET') {
      const path = String(req.query?.path || '');
      if (!/^desk\/docs\/[\w-]{1,80}\/[\w.\- ]{1,120}$/.test(path)) return res.status(400).json({ error: 'Bad path' });
      const r = await get(path, { access: 'private', useCache: false });
      if (!r || r.statusCode === 404) return res.status(404).json({ error: 'File not found' });
      const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
      res.setHeader('Content-Type', r.blob?.contentType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${path.split('/').pop().replace(/^[a-z0-9]+-/, '')}"`);
      return res.status(200).send(buf);
    }
    return res.status(405).json({ error: 'GET or POST only' });
  } catch (e) {
    return res.status(500).json({ error: 'Could not handle the file' });
  }
}
