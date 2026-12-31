'use strict';

function fail(code) { return Object.assign(new Error(code), { code }); }

function createReviewStore({ db } = {}) {
  if (!db?.mutateRows || !db?.selectRows) throw fail('review_store_required');
  return Object.freeze({
    async submit({ teacherId, email, message } = {}) {
      const cleanMessage = typeof message === 'string' ? message.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (!cleanMessage || cleanMessage.length > 6000) throw fail('review_invalid');
      if (!cleanEmail || !/^[0-9a-f-]{36}$/i.test(String(teacherId || ''))) throw fail('authentication_required');
      const rows = await db.mutateRows('v5_teacher_reviews', 'POST', {
        body: { teacher_id: teacherId, teacher_email: cleanEmail, message: cleanMessage }
      });
      const row = rows?.[0];
      if (!row?.id || !row?.created_at) throw fail('review_save_failed');
      return { saved: true, id: row.id, created_at: row.created_at };
    },
    async list() {
      const rows = await db.selectRows('v5_teacher_reviews', {
        select: 'id,teacher_email,message,created_at', order: 'created_at.desc', limit: 500
      });
      return rows.map(row => ({
        id: row.id,
        email: row.teacher_email,
        message: row.message,
        created_at: row.created_at
      }));
    }
  });
}

module.exports = { createReviewStore };
