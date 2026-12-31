'use strict';
const db = require('./supabase-admin');
const { authenticatedUser } = require('./supabase-user');
const { sendJson, parseBody, requestOriginIsValid } = require('./http');
const { verifySession } = require('./dev-auth');
const { FIELDS, LIST_FIELDS, UUID, tier, visible, publicRow, validateArticle } = require('./news');
const TABLE = 'classkru_news';

async function viewer(req) {
  if (!req.headers.authorization) return 'anonymous';
  const user = await authenticatedUser(req);
  const [profile] = await db.selectRows('teacher_profiles', { select: 'subscription_status,paid_until,deleted_at',
    filters: { teacher_id: 'eq.' + user.id }, limit: 1 });
  return tier(profile);
}
async function find(filters, fields = FIELDS) {
  const [row] = await db.selectRows(TABLE, { select: fields, filters, limit: 1 });
  return row;
}
async function publicNews(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!['GET','POST'].includes(req.method)) return sendJson(res, 405, { error: 'method_not_allowed' });
  if (req.method === 'POST' && !requestOriginIsValid(req)) return sendJson(res, 403, { error: 'invalid_origin' });
  try {
    const access = await viewer(req);
    if (req.method === 'POST') {
      const id = String(parseBody(req).id || '');
      const row = UUID.test(id) && await find({ id: 'eq.' + id });
      if (!row || !visible(row, access)) return sendJson(res, 404, { error: 'not_found' });
      await db.callRpc('classkru_news_record_view', { news_id: id });
      return sendJson(res, 200, { ok: true });
    }
    if (req.query.image) {
      const id = String(req.query.image);
      const row = UUID.test(id) && await find({ id: 'eq.' + id }, FIELDS + ',image_mime,image_base64,body_image_mime,body_image_base64');
      const prefix = req.query.kind === 'body' ? 'body_image' : 'image';
      if (!row || !visible(row, access) || !row[prefix + '_base64'] || !['image/png','image/jpeg','image/webp'].includes(row[prefix + '_mime']))
        return sendJson(res, 404, { error: 'not_found' });
      res.setHeader('Content-Type', row[prefix + '_mime']);
      return res.status(200).send(Buffer.from(row[prefix + '_base64'], 'base64'));
    }
    if (req.query.slug) {
      const slug = String(req.query.slug);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100) return sendJson(res, 404, { error: 'not_found' });
      const row = await find({ slug: 'eq.' + slug }, FIELDS + ',has_image,has_body_image');
      if (!row || !visible(row, access)) return sendJson(res, 404, { error: 'not_found' });
      return sendJson(res, 200, { article: publicRow(row) });
    }
    const rows = await db.selectRows(TABLE, { select: LIST_FIELDS + ',has_image,has_body_image', filters: { status: 'eq.published' },
      order: 'pinned.desc,starts_at.desc.nullslast,updated_at.desc', limit: 200 });
    return sendJson(res, 200, { articles: rows.filter(row => visible(row, access)).map(publicRow) });
  } catch (error) {
    return sendJson(res, ['AUTHENTICATION_REQUIRED','INVALID_SESSION'].includes(error.code) ? 401 : 503, { error: 'news_unavailable' });
  }
}
async function developerNews(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  if (!verifySession(req).ok) return sendJson(res, 401, { error: 'authentication_required' });
  if (req.method !== 'GET' && !requestOriginIsValid(req)) return sendJson(res, 403, { error: 'invalid_origin' });
  try {
    if (req.method === 'GET') {
      if (req.query.id) {
        const id = String(req.query.id);
        const row = UUID.test(id) && await find({ id: 'eq.' + id }, FIELDS + ',has_image,has_body_image,image_mime,image_base64,body_image_mime,body_image_base64');
        if (!row) return sendJson(res, 404, { error: 'not_found' });
        const { image_mime, image_base64, body_image_mime, body_image_base64, ...rest } = row;
        return sendJson(res, 200, { article: { ...rest,
          image: image_base64 ? 'data:' + image_mime + ';base64,' + image_base64 : null,
          body_image: body_image_base64 ? 'data:' + body_image_mime + ';base64,' + body_image_base64 : null } });
      }
      const rows = await db.selectRows(TABLE, { select: LIST_FIELDS + ',has_image,has_body_image', order: 'updated_at.desc', limit: 200 });
      return sendJson(res, 200, { articles: rows });
    }
    const input = parseBody(req);
    if (req.method === 'POST' && input.action === 'save') {
      const row = validateArticle(input.article || {});
      const id = String(input.id || '');
      if (id && !UUID.test(id)) throw new Error('invalid_article');
      if (id && !Number.isFinite(Date.parse(input.updated_at))) throw new Error('invalid_version');
      const rows = await db.mutateRows(TABLE, id ? 'PATCH' : 'POST', {
        query: id ? { id: 'eq.' + id, updated_at: 'eq.' + input.updated_at } : {}, body: row });
      if (id && !rows.length) return sendJson(res, 409, { error: 'article_changed' });
      return sendJson(res, 200, { article: rows[0] ? publicRow(rows[0]) : null });
    }
    if (req.method === 'POST' && input.action === 'delete' && UUID.test(String(input.id || ''))) {
      if (!Number.isFinite(Date.parse(input.updated_at))) throw new Error('invalid_version');
      // Deletion requires explicit confirmation in the admin UI.
      const rows = await db.mutateRows(TABLE, 'DELETE', { query: { id: 'eq.' + input.id, updated_at: 'eq.' + input.updated_at } });
      if (!rows.length) return sendJson(res, 409, { error: 'article_changed' });
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 405, { error: 'method_not_allowed' });
  } catch (error) {
    return sendJson(res, error.message.startsWith('invalid_') ? 400 : 503, { error: error.message.startsWith('invalid_') ? error.message : 'news_unavailable' });
  }
}
module.exports = { publicNews, developerNews, viewer };
