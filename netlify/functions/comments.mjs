// API de comentarios de HAU (Netlify Functions + Netlify Blobs).
// GET    /api/comments          -> lista los comentarios (más nuevos primero)
// POST   /api/comments          -> publica un comentario {name, message, website, t}
// DELETE /api/comments?id=...   -> elimina un comentario (lo usa admin.html, sin clave)
import { getStore } from '@netlify/blobs';

export const config = { path: '/api/comments' };

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export default async (req) => {
  const store = getStore('comments');

  if (req.method === 'GET') {
    const { blobs } = await store.list();
    // Las claves empiezan con un número que baja con el tiempo: orden alfabético = más nuevo primero.
    const keys = blobs.map((b) => b.key).sort().slice(0, 200);
    const items = await Promise.all(keys.map((k) => store.get(k, { type: 'json' })));
    return json({ comments: items.filter(Boolean) });
  }

  if (req.method === 'POST') {
    let b;
    try { b = await req.json(); } catch { return json({ error: 'Pedido inválido.' }, 400); }

    // Anti-spam: campo trampa lleno, o formulario enviado en menos de 3 segundos.
    const tooFast = Date.now() - Number(b.t || 0) < 3000;
    if (b.website || tooFast) return json({ error: 'No se pudo publicar. Probá de nuevo.' }, 400);

    const name = String(b.name || '').trim().slice(0, 60);
    const message = String(b.message || '').trim().slice(0, 600);
    if (!name || !message) return json({ error: 'Completá tu nombre y tu comentario.' }, 400);

    const now = Date.now();
    const id = String(9999999999999 - now).padStart(13, '0') + '-' + Math.random().toString(36).slice(2, 8);
    const comment = { id, name, message, createdAt: new Date(now).toISOString() };
    await store.setJSON(id, comment);
    return json({ comment }, 201);
  }

  if (req.method === 'DELETE') {
    // Sin clave: pensado para uso familiar. Cualquiera que conozca esta dirección puede borrar.
    const id = new URL(req.url).searchParams.get('id');
    if (!id) return json({ error: 'Falta el id.' }, 400);
    await store.delete(id);
    return json({ ok: true });
  }

  return json({ error: 'Método no permitido.' }, 405);
};
