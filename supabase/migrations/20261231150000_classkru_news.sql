begin;

create table public.classkru_news (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  title text not null check (char_length(title) between 1 and 160),
  summary text not null check (char_length(summary) between 1 and 300),
  body text not null check (char_length(body) between 1 and 12000),
  category text not null check (category in ('updates','tips','announcements','teachers')),
  audience text not null default 'all' check (audience in ('all','free','premium')),
  status text not null default 'draft' check (status in ('draft','published','hidden')),
  starts_at timestamptz,
  ends_at timestamptz,
  pinned boolean not null default false,
  popup boolean not null default false,
  cover_key text not null default 'announce' check (cover_key in ('qr','ai','help','announce')),
  image_mime text check (image_mime in ('image/png','image/jpeg','image/webp')),
  image_base64 text check (char_length(image_base64) <= 1398104),
  body_image_mime text check (body_image_mime in ('image/png','image/jpeg','image/webp')),
  body_image_base64 text check (char_length(body_image_base64) <= 1398104),
  has_body_image boolean generated always as (body_image_base64 is not null) stored,
  has_image boolean generated always as (image_base64 is not null) stored,
  views bigint not null default 0 check (views >= 0),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check ((image_mime is null) = (image_base64 is null)),
  check ((body_image_mime is null) = (body_image_base64 is null))
);
alter table public.classkru_news enable row level security;
-- All access goes through the server, including cover images and tier checks.
revoke all on public.classkru_news from public, anon, authenticated;
grant select, insert, update, delete on public.classkru_news to service_role;
create function public.classkru_news_record_view(news_id uuid) returns bigint
language sql security invoker set search_path = public
as $$ update public.classkru_news set views = views + 1 where id = news_id and status = 'published' returning views; $$;
create function public.classkru_news_touch() returns trigger language plpgsql
set search_path = public as $$ begin new.updated_at = now(); return new; end; $$;
revoke all on function public.classkru_news_touch() from public, anon, authenticated;
create trigger classkru_news_updated before update of slug,title,summary,body,category,audience,status,starts_at,ends_at,pinned,popup,cover_key,image_mime,image_base64,body_image_mime,body_image_base64
on public.classkru_news for each row execute function public.classkru_news_touch();
revoke all on function public.classkru_news_record_view(uuid) from public, anon, authenticated;
grant execute on function public.classkru_news_record_view(uuid) to service_role;

insert into public.classkru_news (slug,title,summary,body,category,status,pinned,popup,cover_key) values
('student-qr-cards','พิมพ์บัตร QR นักเรียนได้ครบทุกคน','รองรับทั้งนักเรียนที่ไม่มีรหัสและรหัสซ้ำ พร้อมใช้บัตรเดิมได้',
 'เปิดหน้าพิมพ์ QR นักเรียน เลือกห้องและรูปแบบบัตรที่ต้องการ ระบบช่วยจัดบัตรให้แม้บางคนไม่มีรหัสหรือมีรหัสซ้ำ' || E'\n\n' || 'ตรวจชื่อและห้องบนบัตรก่อนพิมพ์ บัตรเดิมที่ระบุนักเรียนได้ชัดเจนยังใช้งานได้',
 'updates','published',true,true,'qr'),
('individual-ai-analysis','ดูแนวโน้มรายบุคคลด้วย ClassKru AI','ใช้ข้อมูลคะแนนและการเข้าเรียนเพื่อช่วยวางแผนติดตามนักเรียน',
 'เปิด ClassKru AI แล้วเลือกห้องเรียนเพื่อดูภาพรวมรายบุคคล คะแนน การเข้าเรียน และงานที่ควรติดตาม' || E'\n\n' || 'ตรวจหลักฐานและช่วงเวลาที่แสดงก่อนนำข้อเสนอแนะไปใช้ ข้อมูลไม่เพียงพอควรตรวจเพิ่มเติมกับข้อมูลในห้อง',
 'tips','published',false,true,'ai'),
('share-feedback','ส่งข้อเสนอแนะผ่านศูนย์ช่วยเหลือ','แจ้งปัญหาหรือเสนอฟีเจอร์ผ่านแบบฟอร์มเดิมได้โดยตรง',
 'ไปที่ศูนย์ช่วยเหลือ เลือกแจ้งปัญหาหรือเสนอสิ่งที่อยากให้เพิ่ม แล้วกรอกรายละเอียดอย่างน้อย 5 ตัวอักษร' || E'\n\n' || 'คุณครูยังส่งความคิดเห็นจากหน้าต่างข่าวอัปเดตได้ โดยเลือกประเภทก่อนส่ง',
 'announcements','published',false,false,'help'),
('teacher-voices','พื้นที่เสียงจากคุณครู','ช่องทางรวบรวมข้อเสนอแนะเพื่อพัฒนา ClassKru',
 'คุณครูสามารถส่งความคิดเห็นหรือเสนอแนวทางพัฒนาได้ที่ศูนย์ช่วยเหลือ ทีมงานจะใช้ข้อมูลเพื่อพิจารณาปรับปรุงระบบ',
 'teachers','published',false,false,'announce');
commit;
