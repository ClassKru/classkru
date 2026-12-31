const test = require('node:test');
const assert = require('node:assert/strict');
const { tier, visible, publicRow, validateArticle } = require('../api/_lib/news');
const { validateImage } = require('../api/_lib/news-images');
const now = Date.parse('2027-01-01T00:00:00Z');
const base = { slug:'test-news', title:'ข่าวทดสอบ', summary:'สรุปข่าว', body:'เนื้อหาข่าว',
  category:'updates', audience:'all', status:'published', cover_key:'qr' };
test('visibility requires publication, time and server-derived audience', () => {
  assert(visible(base, 'anonymous', now));
  for (const status of ['draft','hidden']) assert(!visible({...base,status}, 'premium', now));
  assert(!visible({...base, starts_at:'2027-01-02T00:00:00Z'}, 'premium', now));
  assert(!visible({...base, ends_at:'2027-01-01T00:00:00Z'}, 'premium', now));
  assert(!visible({...base, audience:'premium'}, 'anonymous', now));
  assert(!visible({...base, audience:'premium'}, 'free', now));
  assert(visible({...base, audience:'premium'}, 'premium', now));
  assert.equal(tier({subscription_status:'active',paid_until:'2027-02-01T00:00:00Z'}, now),'premium');
  assert.equal(tier({subscription_status:'active',paid_until:'2027-01-01T00:00:00Z'}, now),'free');
  assert.equal(tier({subscription_status:'suspended',paid_until:'2028-01-01T00:00:00Z'}, now),'free');
});
test('article and image validation preserves omitted images and strips private fields', () => {
  assert.equal(validateArticle(base).image_base64, undefined);
  assert.equal(validateArticle({...base,remove_image:true}).image_base64, null);
  assert.equal(validateArticle({...base,remove_body_image:true}).body_image_base64, null);
  assert.throws(()=>validateArticle({...base,slug:'../x'}), /invalid_article/);
  assert.throws(()=>validateArticle({...base,starts_at:'2027-01-02',ends_at:'2027-01-01'}), /invalid_date/);
  assert.throws(()=>validateImage('data:image/svg+xml;base64,PHN2Zz4='), /invalid_image/);
  assert.throws(()=>validateImage('data:image/png;base64,AAAA'), /invalid_image/);
  const png = 'data:image/png;base64,' + Buffer.from([137,80,78,71,13,10,26,10]).toString('base64');
  assert.equal(validateArticle({...base,image:png,body_image:png}).body_image_mime,'image/png');
  assert.equal(publicRow({...base,image_base64:'secret',body_image_base64:'secret'}).image_base64, undefined);
});
