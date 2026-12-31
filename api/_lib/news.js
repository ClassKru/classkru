'use strict';
const { COVERS, validateImage } = require('./news-images');
const CATEGORIES = ['updates', 'tips', 'announcements', 'teachers'];
const AUDIENCES = ['all', 'free', 'premium'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FIELDS = 'id,slug,title,summary,body,category,audience,status,starts_at,ends_at,pinned,popup,cover_key,views,updated_at';
const LIST_FIELDS = FIELDS.replace(',body,', ',');
function tier(profile, now = Date.now()) {
  return profile && !profile.deleted_at && profile.subscription_status === 'active'
    && Date.parse(profile.paid_until || '') > now ? 'premium' : 'free';
}
function visible(row, viewer = 'anonymous', now = Date.now()) {
  return row.status === 'published' && (!row.starts_at || Date.parse(row.starts_at) <= now)
    && (!row.ends_at || Date.parse(row.ends_at) > now)
    && (row.audience === 'all' || (viewer !== 'anonymous' && row.audience === viewer));
}
function publicRow(row) {
  const { id, slug, title, summary, body, category, pinned, popup, cover_key, views, updated_at, has_image, has_body_image } = row;
  return { id, slug, title, summary, body, category, pinned, popup, cover_key: COVERS[cover_key] ? cover_key : 'announce',
    has_image: Boolean(has_image), has_body_image: Boolean(has_body_image), views, updated_at };
}
function validateArticle(input) {
  const str = (key, max) => String(input[key] || '').trim().slice(0, max + 1);
  const slug = str('slug', 100), title = str('title', 160), summary = str('summary', 300), body = str('body', 12000);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100 || !title || title.length > 160
    || !summary || summary.length > 300 || !body || body.length > 12000
    || !CATEGORIES.includes(input.category) || !AUDIENCES.includes(input.audience)
    || !['draft','published','hidden'].includes(input.status)) throw new Error('invalid_article');
  const date = value => {
    if (!value) return null;
    const n = Date.parse(value);
    if (!Number.isFinite(n)) throw new Error('invalid_date');
    return new Date(n).toISOString();
  };
  const starts_at = date(input.starts_at), ends_at = date(input.ends_at);
  if (starts_at && ends_at && starts_at >= ends_at) throw new Error('invalid_date');
  const image = input.image ? validateImage(input.image) : null;
  const bodyImage = input.body_image ? validateImage(input.body_image) : null;
  const row = { slug, title, summary, body, category: input.category, audience: input.audience, status: input.status,
    starts_at, ends_at, pinned: input.pinned === true, popup: input.popup === true,
    cover_key: Object.hasOwn(COVERS, input.cover_key) ? input.cover_key : 'announce' };
  // Omission preserves the existing cover when editing.
  if (image) { row.image_mime = image.mime; row.image_base64 = image.base64; }
  if (input.remove_image === true) { row.image_mime = null; row.image_base64 = null; }
  if (bodyImage) { row.body_image_mime = bodyImage.mime; row.body_image_base64 = bodyImage.base64; }
  if (input.remove_body_image === true) { row.body_image_mime = null; row.body_image_base64 = null; }
  return row;
}
module.exports = { CATEGORIES, AUDIENCES, UUID, FIELDS, LIST_FIELDS, tier, visible, publicRow, validateArticle };
