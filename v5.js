'use strict';

const $ = selector => document.querySelector(selector);
const CONVERSATION_KEY_BASE = 'classkru.interactive-v5.conversationId';
const JOB_KEY_BASE = 'classkru.interactive-v5.latestJobId';
const THEME_KEY = 'classkru.interactive-v5.theme';
const MEDIA_MODE_KEY_BASE = 'classkru.interactive-v5.mediaMode';
const LANDING_PROMPTS = [
  'อยากให้เด็กเห็นว่าสนามแม่เหล็กส่งแรงถึงกันได้อย่างไร',
  'ให้นักเรียนทดลองเปลี่ยนมวลและดูว่าวัตถุตกอย่างไร',
  'ชวนเด็กสังเกตว่าพืชลำเลียงน้ำจากรากไปถึงใบได้อย่างไร',
  'ให้นักเรียนจำลองวัฏจักรน้ำตั้งแต่ทะเลจนกลับลงมาเป็นฝน',
  'อยากให้เด็กออกแบบภูเขาไฟจำลองแล้วอธิบายการปะทุ',
  'พาเด็กสำรวจดาวเคราะห์และเปรียบเทียบขนาดในระบบสุริยะ',
  'ชวนสังเกตว่าทำไมดวงจันทร์แต่ละคืนจึงมีรูปร่างต่างกัน',
  'ให้นักเรียนต่อวงจรง่าย ๆ เพื่อให้หลอดไฟสว่าง',
  'ทดลองเสียงสูงเสียงต่ำด้วยแก้วน้ำที่มีระดับน้ำต่างกัน',
  'อยากให้เด็กค้นหามุมสะท้อนของแสงด้วยกระจกและไฟฉาย',
  'ให้นักเรียนเปรียบเทียบวัตถุที่ลอยและจมในน้ำ',
  'ทดลองทำไมผ้าเปียกจึงแห้งเร็วในที่มีลมและแดด',
  'ชวนเด็กสำรวจสิ่งมีชีวิตในบ่อน้ำและความสัมพันธ์ของพวกมัน',
  'ให้นักเรียนสร้างห่วงโซ่อาหารจากสัตว์และพืชในท้องถิ่น',
  'อยากให้เด็กดูข้อมูลอากาศย้อนหลังแล้วสังเกตการเปลี่ยนแปลง',
  'ชวนออกแบบวิธีแยกขยะในห้องเรียนให้ทำได้จริงทุกวัน',
  'ให้นักเรียนสำรวจว่าขยะพลาสติกเดินทางจากชุมชนไปถึงทะเลได้อย่างไร',
  'ทดลองวัดฝุ่นรอบโรงเรียนแล้วเสนอวิธีลดมลพิษ',
  'ให้นักเรียนออกแบบบ้านจำลองที่ใช้พลังงานแสงอาทิตย์',
  'ชวนเปรียบเทียบกังหันลมหลายแบบว่ารูปทรงไหนหมุนได้นาน',
  'ให้นักเรียนแบ่งพิซซ่าเพื่อเข้าใจเศษส่วนและส่วนที่เท่ากัน',
  'ชวนเด็กคำนวณเงินทอนจากการซื้อของในตลาดจำลอง',
  'ใช้โจทย์เรื่องอายุช่วยให้นักเรียนเข้าใจสมการอย่างง่าย',
  'ให้นักเรียนตามหาสามเหลี่ยมและมุมต่าง ๆ ในห้องเรียน',
  'ลองวัดเส้นรอบวงของของใช้แล้วหาความสัมพันธ์กับเส้นผ่านศูนย์กลาง',
  'ชวนเด็กปรับสูตรน้ำผลไม้โดยใช้ความรู้เรื่องอัตราส่วน',
  'ให้นักเรียนเปรียบเทียบส่วนลดแล้วเลือกสินค้าที่คุ้มที่สุด',
  'ใช้กราฟอุณหภูมิรายสัปดาห์ฝึกอ่านและอธิบายข้อมูล',
  'ทดลองทอยลูกเต๋าแล้วคาดเดาโอกาสออกแต้มแต่ละหน้า',
  'ชวนวางตารางกิจกรรมหนึ่งวันโดยคำนวณช่วงเวลาให้พอดี',
  'ให้นักเรียนคำนวณปริมาตรน้ำในกล่องรูปทรงต่าง ๆ',
  'สร้างแผนที่ล่าสมบัติเพื่อฝึกอ่านพิกัดและตำแหน่ง',
  'ชวนค้นหารูปแบบตัวเลขแล้วทำนายจำนวนถัดไป',
  'ให้นักเรียนคิดเลขในใจผ่านเกมซื้อของและรวมราคา',
  'ชวนเด็กฝึกแยกเสียงพยัญชนะต้นจากชื่อสิ่งของรอบตัว',
  'ให้นักเรียนจับคู่คำไวพจน์กับภาพที่สื่อความหมาย',
  'ลองเรียงบัตรคำให้เป็นประโยคที่มีใจความสมบูรณ์',
  'ชวนอ่านนิทานสั้นแล้วเล่าว่าตัวละครแก้ปัญหาอย่างไร',
  'ให้นักเรียนสร้างแผนภาพเรื่องเล่าที่มีต้น กลาง และจบ',
  'ฝึกเขียนขั้นตอนการปลูกถั่วให้เพื่อนอ่านแล้วทำตามได้',
  'ชวนสรุปใจความสำคัญจากบทอ่านให้เหลือเพียงสามประโยค',
  'สร้างเกมจับคู่คำที่มักเขียนผิดกับรูปแบบการเขียนที่ถูกต้อง',
  'ให้นักเรียนแปลความหมายสุภาษิตผ่านสถานการณ์ใกล้ตัว',
  'ฝึกเขียนจดหมายขอบคุณบุคคลที่ช่วยเหลือในชุมชน',
  'ชวนอภิปรายเรื่องกติกาห้องเรียนโดยยกเหตุผลสนับสนุน',
  'ให้นักเรียนฝึกทักทายและแนะนำตัวเป็นภาษาอังกฤษ',
  'จำลองการถามทางเป็นภาษาอังกฤษจากแผนที่ในโรงเรียน',
  'ชวนจับคู่คำศัพท์อาหารภาษาอังกฤษกับภาพและหมวดหมู่',
  'สร้างเกมเลือกประโยคภาษาอังกฤษให้ตรงกับเหตุการณ์ที่กำลังเกิด',
  'ให้นักเรียนเล่าเรื่องกิจกรรมเมื่อวานเป็นภาษาอังกฤษ',
  'ฝึกบรรยายกิจวัตรประจำวันด้วยประโยคภาษาอังกฤษสั้น ๆ',
  'อ่านเรื่องภาษาอังกฤษแล้วเรียงภาพตามเหตุการณ์ให้ถูกต้อง',
  'ชวนทำบัตรคำชื่อประเทศและจับคู่กับทวีปต่าง ๆ',
  'ให้นักเรียนสร้างป้ายรณรงค์รักษ์โลกด้วยคำศัพท์ภาษาอังกฤษ',
  'ใช้แผนที่ช่วยเด็กค้นหาทิศและตำแหน่งของจังหวัดต่าง ๆ',
  'เปรียบเทียบภูมิประเทศของทวีปต่าง ๆ ด้วยแผนที่สี',
  'ชวนติดตามเส้นทางแม่น้ำจากต้นน้ำไปถึงชุมชนปลายน้ำ',
  'ให้นักเรียนใช้พิกัดละติจูดและลองจิจูดตามหาสถานที่',
  'สร้างเกมจับคู่จังหวัดกับของดีและสถานที่สำคัญ',
  'ชวนเด็กเรียงเหตุการณ์สำคัญของสุโขทัยเป็นเส้นเวลา',
  'จำลองตลาดอยุธยาเพื่อเรียนรู้การค้ากับผู้คนต่างชาติ',
  'ให้นักเรียนเลือกตัวแทนห้องแล้วทดลองตัดสินใจแบบประชาธิปไตย',
  'ชวนอธิบายหน้าที่ของกติกาส่วนรวมผ่านเหตุการณ์ในโรงเรียน',
  'สร้างบัตรสถานการณ์เพื่อเรียนรู้สิทธิและความรับผิดชอบ',
  'ให้นักเรียนสำรวจอาชีพในชุมชนและสิ่งที่แต่ละอาชีพช่วยกัน',
  'เปรียบเทียบประเพณีหลายพื้นที่แล้วค้นหาสิ่งที่คล้ายกัน',
  'ชวนวางแผนเก็บเงินซื้อของที่ต้องการโดยกำหนดเป้าหมาย',
  'ให้นักเรียนแยกสิ่งที่จำเป็นกับสิ่งที่อยากได้จากร้านจำลอง',
  'สร้างแผนที่ชุมชนที่ชี้จุดบริการสาธารณะและเส้นทางปลอดภัย',
  'ชวนเด็กระบายสีภาพเดียวกันด้วยโทนสีร้อนและโทนสีเย็น',
  'ให้นักเรียนผสมสีหลักเพื่อค้นหาสีใหม่ด้วยตัวเอง',
  'สร้างภาพจากรูปทรงเรขาคณิตหลายชนิดโดยไม่ใช้เส้นโค้ง',
  'ชวนทำภาพปะติดจากวัสดุเหลือใช้แล้วเล่าแนวคิดของงาน',
  'วาดภาพห้องเรียนโดยทดลองทำให้วัตถุใกล้ดูใหญ่กว่าวัตถุไกล',
  'ออกแบบโปสเตอร์กิจกรรมโรงเรียนให้เด่นและอ่านง่าย',
  'ทำสมุดภาพพลิกเพื่อทดลองสร้างภาพเคลื่อนไหวสั้น ๆ',
  'ชวนฟังจังหวะรอบตัวแล้วแต่งรูปแบบเสียงด้วยการปรบมือ',
  'ให้นักเรียนเรียงเสียงสูงต่ำเป็นทำนองสั้น ๆ ของตนเอง',
  'สร้างบัตรภาพเครื่องดนตรีแล้วจับคู่กับวิธีทำให้เกิดเสียง',
  'เปรียบเทียบเพลงพื้นบ้านจากภูมิภาคต่าง ๆ ผ่านจังหวะและเครื่องดนตรี',
  'แต่งเสียงประกอบนิทานด้วยของใช้ในห้องเรียน',
  'ชวนออกแบบท่าทางการเคลื่อนไหวให้สื่ออารมณ์ของตัวละคร',
  'ให้นักเรียนทดลองยืดเหยียดแล้วสังเกตการเคลื่อนไหวของข้อต่อ',
  'วัดชีพจรก่อนและหลังออกกำลังกายแล้วเปรียบเทียบผล',
  'ชวนจัดจานอาหารกลางวันให้มีสีสันและสารอาหารหลากหลาย',
  'ให้นักเรียนอ่านฉลากขนมแล้วเปรียบเทียบน้ำตาลต่อหนึ่งหน่วย',
  'สร้างเกมเรียงขั้นตอนดูแลฟันให้แข็งแรงทุกวัน',
  'ฝึกเลือกวิธีปฐมพยาบาลเบื้องต้นจากสถานการณ์จำลอง',
  'ชวนสังเกตอารมณ์ตนเองแล้วเลือกวิธีสงบใจที่เหมาะสม',
  'สร้างกติกาเกมทีมที่ทุกคนมีส่วนร่วมและเล่นอย่างปลอดภัย',
  'ให้นักเรียนลองตีลูกขนไก่หลายมุมแล้วสังเกตทิศทาง',
  'ชวนฝึกท่านั่งเรียนที่ช่วยให้มองเห็นและนั่งสบาย',
  'เขียนลำดับคำสั่งให้ตัวละครเดินไปถึงเป้าหมายในเขาวงกต',
  'ใช้บล็อกคำสั่งสร้างรูปแบบซ้ำเพื่อเข้าใจการวนลูป',
  'ให้นักเรียนออกแบบขั้นตอนพาหุ่นยนต์ผ่านเส้นทางอุปสรรค',
  'ชวนหาจุดผิดพลาดในคำสั่งแล้วแก้ให้โปรแกรมทำงานถูกต้อง',
  'สร้างสถานการณ์จำลองเพื่อฝึกตั้งรหัสผ่านที่คาดเดายาก',
  'เปรียบเทียบคำตอบจาก AI กับแหล่งข้อมูลแล้วตรวจสอบความน่าเชื่อถือ',
  'ให้นักเรียนทดลองปลูกถั่วในดินหลายชนิดแล้วบันทึกการเติบโต',
  'ชวนออกแบบสวนประหยัดน้ำด้วยพืชที่เหมาะกับพื้นที่โรงเรียน',
];
let CONVERSATION_KEY = CONVERSATION_KEY_BASE;
let JOB_KEY = JOB_KEY_BASE;
let MEDIA_MODE_KEY = MEDIA_MODE_KEY_BASE;
const state = { conversation: null, job: null, previewJob: null, busy: false, isDeveloper: false, benchmarkMode: false };
let defaultModels = null;
let savedModels = null;
let modelCatalog = [];
const MODEL_ROLES = ['conversation', 'architect', 'builder'];
let savedDraft = '';
let taskUsageEnabled = false;
let cardRegistry = [];
// Order matches the two sheets of pencil illustrations. IDs and guidance belong to the server.
const studioLabels = [
  ['เข้าใจเรื่องยาก','ทดลองด้วยตัวเอง','เห็นสิ่งที่มองไม่เห็น','ฝึกคิดแก้ปัญหา','เปรียบเทียบ','ดูการเปลี่ยนแปลง'],
  ['เกมการเรียนรู้','ห้องทดลองเสมือน','แบบจำลอง 3 มิติ','ภาพเคลื่อนไหว','นิทานและเรื่องราว','แบบฝึกหัดและแบบทดสอบ']
];
const cardPhrase = (group, title) => (group === 'media_format' ? 'รูปแบบสื่อ: ' : 'เป้าหมาย: ') + title;
const draftCards = new Map();
const modelPhrase = cardPhrase('media_format', 'แบบจำลอง 3 มิติ');
let studioCards = null;
let pendingStart = null;
let authClient = null;
let loadedUserId = null;
let initialization = null;
let serviceReady = false;
let monthlyQuotaExhausted = false;
let monthlyQuotaTimer = null;
let linkedLessonContext = readLinkedLessonContext();

function getAuthClient() {
  if (authClient) return authClient;
  if (!window.supabase) throw Object.assign(new Error('authentication_unavailable'), { code:'authentication_unavailable' });
  authClient = window.supabase.createClient('https://dzntiiuyqvkaxqpqzxeh.supabase.co', 'sb_publishable_SePLBF-dsJfx5T6Yvvcuew_vntSr3Vc', { auth:{ autoRefreshToken:true, persistSession:true, detectSessionInUrl:true, flowType:'pkce' } });
  return authClient;
}

async function signInWithGoogle() {
  const button = $('#auth-google');
  button.disabled = true;
  $('#auth-status').textContent = 'กำลังเปิดหน้าลงชื่อเข้าใช้ Google…';
  try {
    const redirectTo = window.location.origin + window.location.pathname + window.location.search;
    const { error } = await getAuthClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo }
    });
    if (error) throw error;
  } catch (_) {
    button.disabled = false;
    $('#auth-status').textContent = 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองอีกครั้ง';
  }
}

function readLinkedLessonContext() {
  const token = new URLSearchParams(window.location.search).get('lessonContext');
  if (!token || !/^[a-zA-Z0-9_-]{8,100}$/.test(token)) return null;
  try {
    const key = `classkru.lesson-plan-context.${token}`;
    const context = JSON.parse(localStorage.getItem(key) || 'null');
    localStorage.removeItem(key);
    if (context && typeof context === 'object') {
      window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.hash}`);
      return context;
    }
  } catch (_) { /* Continue without optional lesson metadata. */ }
  return null;
}

function lessonContextMessage(context) {
  if (!context) return '';
  const standards = (context.standards || []).map(item => `${item.code || ''} ${item.title || ''}`.trim()).filter(Boolean).join('\n- ');
  const indicators = (context.indicators || []).map(item => `${item.code || ''} ${item.text || ''}`.trim()).filter(Boolean).join('\n- ');
  const objectives = (context.learningObjectives || []).map(item => `- ${item}`).join('\n');
  return `ช่วยสร้างสื่อการเรียนรู้ประกอบแผน “${context.title || context.topic || ''}”\nรายวิชา: ${context.courseName || context.subjectGroup || 'ไม่ระบุ'}${context.courseCode ? ` (${context.courseCode})` : ''}\nระดับชั้น: ${context.grade || 'ไม่ระบุ'}\nหัวข้อ: ${context.topic || context.title || ''}\n${standards ? `มาตรฐานอ้างอิง:\n- ${standards}\n` : ''}${indicators ? `ตัวชี้วัด/ผลลัพธ์ที่เลือก:\n- ${indicators}\n` : ''}${objectives ? `จุดประสงค์จากแผน:\n${objectives}\n` : ''}ช่วยเสนอรูปแบบสื่อและกิจกรรมให้สอดคล้องกับข้อมูลนี้ โดยไม่แต่งรหัสมาตรฐานหรือตัวชี้วัดเพิ่ม`;
}

function setAccountStorageKeys(userId) {
  const suffix = userId ? `.${userId}` : '';
  CONVERSATION_KEY = `${CONVERSATION_KEY_BASE}${suffix}`;
  JOB_KEY = `${JOB_KEY_BASE}${suffix}`;
  MEDIA_MODE_KEY = `${MEDIA_MODE_KEY_BASE}${suffix}`;
}

function clearAccountView() {
  serviceReady = false;
  monthlyQuotaExhausted = false;
  clearTimeout(monthlyQuotaTimer);
  $('#ai-usage-percent').textContent = '—';
  $('#ai-usage-status').textContent = 'รอข้อมูล';
  $('#ai-usage-reset').hidden = true;
  $('#ai-usage-warning').hidden = true;
  $('#ai-usage-meter').removeAttribute('aria-valuenow');
  $('#ai-usage-meter').style.removeProperty('--quota-percent');
  setDeveloperControls(false);
  state.conversation = null; state.job = null; state.previewJob = null; state.busy = false; pendingStart = null; savedDraft = '';
  $('#chat-log').replaceChildren();
  $('#message-input').value = '';
  renderChosenCards(null);
  resizeMessageInput();
  $('#task-usage-panel').hidden = true;
  $('#preview-frame').removeAttribute('src'); $('#preview-frame').hidden = true;
  $('#runtime-link').removeAttribute('href'); $('#runtime-link').hidden = true;
  hideSharePanel();
  $('#result-panel').hidden = true;
  $('#idea-discovery-notice').hidden = true;
  $('#retry-conversation').hidden = true;
  $('.app-shell').dataset.view = 'landing';
  renderBrief(null); renderBuildStatus(null);
}



function selectedMediaMode() { return $('input[name="media-mode"]:checked')?.value === '3d' ? '3d' : 'normal'; }

function setMediaMode(mode, persist = false) {
  const selected = mode === '3d' ? '3d' : 'normal';
  document.querySelectorAll('input[name="media-mode"]').forEach(input => { input.checked = input.value === selected; });
  if (persist) { try { localStorage.setItem(MEDIA_MODE_KEY, selected); } catch (_) {} }
}

function loadMediaMode() {
  try { setMediaMode(localStorage.getItem(MEDIA_MODE_KEY) || 'normal'); }
  catch (_) { setMediaMode('normal'); }
}

function draftPhrases() { return new Set(draftCards.keys()); }
function clearSymbols(){
  draftCards.clear();
  $('#card-symbols').replaceChildren();
  $('#message-input').required=true;
  document.querySelectorAll('.flying-card').forEach(icon=>icon.remove());
}

function flyCard(pic, target){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const from=pic.getBoundingClientRect(),to=target.getBoundingClientRect();
  const ghost=pic.cloneNode(false);
  ghost.className='flying-card';
  Object.assign(ghost.style,{left:from.x+'px',top:from.y+'px',width:from.width+'px',height:from.height+'px'});
  document.body.append(ghost);
  const x=to.x-from.x+(to.width-from.width)/2,y=to.y-from.y+(to.height-from.height)/2;
  const flight=ghost.animate([
    {transform:'none',opacity:.65},
    {transform:'translate('+(x*.46+32)+'px,'+(y*.6-28)+'px) scale(.78) rotate(12deg)',opacity:.98,offset:.48},
    {transform:'translate('+x+'px,'+y+'px) scale('+to.height/from.height+')',opacity:.9}
  ],{duration:460,easing:'cubic-bezier(.25,.7,.3,1)'});
  target.animate([{opacity:.12,scale:'.6'},{opacity:.2,scale:'.65',offset:.68},{opacity:1,scale:'1.15',offset:.87},{opacity:1,scale:'1'}],{duration:580});
  flight.onfinish=flight.oncancel=()=>ghost.remove();
}

function checkCardSupport(phrases) {
  const supported = [...phrases].every(phrase => studioCards?.some(card => cardPhrase(card.group, card.title) === phrase));
  $('#card-notice').hidden = !studioCards || supported;
  return supported;
}

function renderChosenCards(conversation) {
  clearSymbols();
  const panel = $('#chosen-cards');
  const ids = conversation?.card_ids || [];
  panel.hidden = !ids.length;
  $('#card-notice').hidden = true;
  $('#chosen-cards div').replaceChildren(...ids.map(id => {
    const card = studioCards?.find(item => item.id === id);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.cardId = id;
    button.textContent = card?.title || id;
    button.setAttribute('aria-pressed','true');
    button.onclick = () => {
      if (state.busy) return;
      const checked = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(checked));
      if (id === 'model_3d') setMediaMode(checked ? '3d' : 'normal');
    };
    return button;
  }));
  if (conversation) setMediaMode(conversation.media_mode);
  else loadMediaMode();
}

function cardOptions() {
  if (!state.conversation?.turns?.length) {
    const phrases = draftPhrases();
    if (!checkCardSupport(phrases)) return null;
    const ids = [...phrases].map(phrase => studioCards.find(card => cardPhrase(card.group, card.title) === phrase).id);
    return { card_ids: ids, media_mode: selectedMediaMode() };
  }
  // Omit unchanged context so a normal follow-up cannot reinstate an old selection.
  const pressed = [...document.querySelectorAll('#chosen-cards button[aria-pressed=true]')];
  const ids = pressed.map(button => button.dataset.cardId);
  const options = {};
  if (ids.length !== (state.conversation.card_ids || []).length) options.card_ids = ids;
  if (selectedMediaMode() !== (state.conversation.media_mode || 'normal')) options.media_mode = selectedMediaMode();
  return options;
}

function renderDirections(context) {
  const panel = $('#card-directions');
  panel.hidden = !context || (!context.learning_goal_id && !context.creative_approach_id);
  for (const [selector, group, key] of [['#learning-goal-select','learning_goal','learning_goal_id'], ['#creative-approach-select','creative_approach','creative_approach_id']]) {
    const select = $(selector);
    select.replaceChildren(new Option('ไม่ระบุ', ''));
    cardRegistry.filter(card => card.group === group).forEach(card => select.add(new Option(card.title, card.id)));
    select.value = context?.[key] || '';
  }
}

function setTheme(theme, persist = false) {
  const isDark = theme === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  const toggle = $('#theme-toggle');
  toggle.setAttribute('aria-pressed', String(isDark));
  toggle.setAttribute('aria-label', isDark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด');
  $('#theme-toggle-icon').textContent = isDark ? '☀' : '☾';
  $('#theme-toggle-label').textContent = isDark ? 'โหมดสว่าง' : 'โหมดมืด';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#0d0f15' : '#f7f8fc');
  if (persist) {
    try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (_) {}
  }
}

function updateMessageCount() {
  const input = $('#message-input');
  $('#message-count').textContent = `${input.value.length.toLocaleString('en-US')}/${input.maxLength.toLocaleString('en-US')}`;
}

function resizeMessageInput() {
  const input = $('#message-input');
  input.style.height = 'auto';
  const maxHeight = Number.parseFloat(getComputedStyle(input).maxHeight);
  const height = Math.min(input.scrollHeight, Number.isFinite(maxHeight) ? maxHeight : 320);
  input.style.height = `${height}px`;
  input.style.overflowY = input.scrollHeight > height ? 'auto' : 'hidden';
}

async function api(path, options = {}) {
  const { data:{ session } } = await getAuthClient().auth.getSession();
  if (!session?.access_token) throw Object.assign(new Error('authentication_required'), { code:'authentication_required' });
  const response = await fetch(path.replace(/^\/api\/local\/v5(?=\/|$)/, '/api/v5'), { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}), Authorization:`Bearer ${session.access_token}` } });
  const payload = await response.json().catch(() => ({}));
  if (options.method === 'POST' && !path.endsWith('/usage')) void refreshMonthlyQuota();
  if (!response.ok) throw Object.assign(new Error(payload.error || 'local_request_failed'), { code: payload.error || 'local_request_failed', payload, status: response.status });
  return payload;
}

async function refreshMonthlyQuota() {
  if (!loadedUserId) return;
  const userId = loadedUserId;
  try {
    const { monthly_quota: quota } = await api('/api/local/v5/usage');
    if (loadedUserId !== userId) return;
    const reset = Date.parse(quota?.reset_at);
    if (!Number.isFinite(quota?.percent_remaining) || !Number.isFinite(reset)) throw new Error('monthly_quota_unavailable');
    if (quota.unavailable_calls > 0) throw new Error('monthly_quota_unavailable');
    const percent = Math.max(0, Math.min(100, Math.round(quota.percent_remaining)));
    monthlyQuotaExhausted = quota.is_exhausted === true;
    const meter = $('#ai-usage-meter');
    meter.style.setProperty('--quota-percent', `${percent}%`);
    meter.setAttribute('aria-valuenow', String(percent));
    meter.setAttribute('aria-valuetext', `คงเหลือ ${percent} เปอร์เซ็นต์`);
    $('#ai-usage-percent').textContent = `${percent}%`;
    $('#ai-usage-status').textContent = monthlyQuotaExhausted ? 'ครบแล้ว' : '';
    $('#ai-usage-reset').textContent = `รีเซ็ต ${new Intl.DateTimeFormat('th-TH-u-ca-buddhist', { timeZone:'Asia/Bangkok', day:'numeric', month:'short', year:'numeric' }).format(reset)}`;
    $('#ai-usage-reset').hidden = false;
    $('#ai-usage-warning').hidden = !(quota.unavailable_calls > 0);
    $('#send-button').disabled = !serviceReady || state.busy || monthlyQuotaExhausted;
    $('#think-button').disabled = !serviceReady || state.busy || monthlyQuotaExhausted;
    clearTimeout(monthlyQuotaTimer);
    monthlyQuotaTimer = setTimeout(() => void refreshMonthlyQuota(), Math.min(Math.max(1000, reset - Date.now() + 100), 2147000000));
  } catch (_) {
    if (loadedUserId !== userId) return;
    monthlyQuotaExhausted = false;
    $('#ai-usage-percent').textContent = '—';
    $('#ai-usage-status').textContent = 'ยังไม่มีข้อมูล';
    $('#ai-usage-reset').hidden = true;
    $('#ai-usage-meter').removeAttribute('aria-valuenow');
    $('#ai-usage-meter').setAttribute('aria-valuetext', 'ยังตรวจสอบโควตาไม่ได้');
    $('#ai-usage-meter').style.removeProperty('--quota-percent');
    $('#ai-usage-warning').hidden = true;
  }
}

function setDeveloperControls(enabled) {
  state.isDeveloper = enabled === true;
  $('#model-settings-open').hidden = true;
  $('#brief-versions-open').hidden = !state.isDeveloper;
  $('#quota-developer-controls').hidden = !state.isDeveloper;
  $('#reviews-open').hidden = !state.isDeveloper;
  $('#benchmark-mode-settings').hidden = true;
  $('#benchmark-controls').hidden = !(state.isDeveloper && state.benchmarkMode);
  if (!state.isDeveloper) state.benchmarkMode = false;
}

function benchmarkInput() {
  if (!state.isDeveloper || !state.benchmarkMode) return undefined;
  return {
    test_name: $('#benchmark-test-name').value.trim() || 'Runtime Benchmark',
    test_category: $('#benchmark-test-category').value,
    capture_prompts: $('#benchmark-capture-prompts').checked
  };
}

async function refreshBenchmarkMode() {
  if (!state.isDeveloper) return false;
  try {
    const result = await api('/api/local/v5/benchmark-mode');
    state.benchmarkMode = result.enabled === true;
    $('#benchmark-mode-toggle').checked = state.benchmarkMode;
    $('#benchmark-controls').hidden = !state.benchmarkMode;
    return state.benchmarkMode;
  } catch (_) {
    state.benchmarkMode = false;
    $('#benchmark-mode-toggle').checked = false;
    $('#benchmark-controls').hidden = true;
    return false;
  }
}

async function refreshDeveloperAccess() {
  try {
    const result = await api('/api/local/v5/developer-access');
    setDeveloperControls(result.developer === true);
    if (state.isDeveloper) await refreshBenchmarkMode();
  } catch (_) {
    setDeveloperControls(false);
  }
  return state.isDeveloper;
}

function closeDeveloperDialogs() {
  $('#model-settings-dialog').hidden = true;
  $('#brief-versions-dialog').hidden = true;
  if ($('#reviews-dialog').open) $('#reviews-dialog').close();
  $('.app-shell').inert = false;
}

function handleDeveloperAccessFailure(error) {
  if (error?.status === 401 || error?.status === 403) {
    setDeveloperControls(false);
    closeDeveloperDialogs();
  }
}

async function resetMonthlyQuota(scope) {
  if (!state.isDeveloper || !['account', 'all'].includes(scope)) return;
  const message = scope === 'all'
    ? 'ยืนยันรีเซ็ตยอดโควตาปัจจุบันของทุกบัญชีในเดือนนี้หรือไม่ งานและบทสนทนาจะไม่ถูกลบ'
    : 'ยืนยันรีเซ็ตยอดโควตาปัจจุบันของบัญชีนี้ในเดือนนี้หรือไม่ งานและบทสนทนาจะไม่ถูกลบ';
  if (!window.confirm(message)) return;
  const feedback = $('#quota-reset-feedback');
  const buttons = [$('#quota-reset-account'), $('#quota-reset-all')];
  buttons.forEach(button => { button.disabled = true; });
  feedback.textContent = 'กำลังรีเซ็ต…';
  try {
    await api('/api/local/v5/quota/reset', { method: 'POST', body: JSON.stringify({ scope }) });
    await refreshMonthlyQuota();
    feedback.textContent = 'รีเซ็ตยอดโควตาแล้ว ประวัติการใช้งานและงานเดิมยังอยู่';
  } catch (error) {
    handleDeveloperAccessFailure(error);
    feedback.textContent = error.code === 'monthly_quota_reset_unavailable'
      ? 'ระบบรีเซ็ตโควตายังไม่พร้อม'
      : 'รีเซ็ตไม่สำเร็จ ลองใหม่อีกครั้ง';
  } finally { buttons.forEach(button => { button.disabled = false; }); }
}
$('#quota-reset-account').addEventListener('click', () => void resetMonthlyQuota('account'));
$('#quota-reset-all').addEventListener('click', () => void resetMonthlyQuota('all'));

function fillModelSettings(models) {
  for (const role of MODEL_ROLES) {
    const select = $(`#model-${role}`);
    const selected = models[role] || '';
    const entries = new Map(modelCatalog.map(item => [item.id, item.name]));
    for (const id of [selected, savedModels?.[role], defaultModels?.[role]]) if (id && !entries.has(id)) entries.set(id, `${id} · ค่าที่บันทึก/ค่าเริ่มต้น`);
    select.replaceChildren(...[...entries].map(([id, name]) => new Option(name === id ? id : `${name} (${id})`, id)));
    select.value = selected;
  }
}
async function loadModelCatalog(refresh = false) {
  $('#model-catalog-refresh').disabled = true;
  $('#model-catalog-status').textContent = 'กำลังโหลดรายชื่อโมเดลจาก OpenRouter…';
  try {
    const result = await api(`/api/local/v5/models${refresh ? '?refresh=1' : ''}`);
    const selection = Object.fromEntries(MODEL_ROLES.map(role => [role, $(`#model-${role}`).value]));
    modelCatalog = result.models;
    fillModelSettings(selection);
    $('#model-catalog-status').textContent = `โหลดรายชื่อ ${modelCatalog.length} โมเดลแล้ว · ตรวจสอบสิทธิ์ ราคา และความเข้ากันได้ก่อนใช้`;
  } catch (error) {
    handleDeveloperAccessFailure(error);
    $('#model-catalog-status').textContent = 'โหลดรายชื่อจาก OpenRouter ไม่สำเร็จ ยังเลือกค่าที่บันทึกหรือค่าเริ่มต้นได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองโหลดใหม่';
  } finally { $('#model-catalog-refresh').disabled = false; }
}
function closeModelSettings() {
  $('#model-settings-dialog').hidden = true;
  $('.app-shell').inert = false;
  $('#model-settings-open').focus();
}
$('#model-settings-open').addEventListener('click', async () => {
  if (!await refreshDeveloperAccess()) return;
  $('#model-settings-dialog').hidden = false;
  $('.app-shell').inert = true;
  $('#model-settings-form').focus();
  $('#model-settings-status').textContent = 'กำลังโหลดการตั้งค่า…';
  $('#model-settings-save').disabled = true;
  try {
    const result = await api('/api/local/v5/model-settings');
    defaultModels = result.defaults;
    savedModels = result.models;
    fillModelSettings(result.models);
    await refreshBenchmarkMode();
    $('#model-settings-status').textContent = result.mode === 'mock' ? 'โหมด Mock ใช้ข้อมูลจำลอง โมเดลที่เลือกจะใช้เมื่อเปิดโหมด OpenRouter การเปลี่ยนค่ามีผลกับการเรียก AI ครั้งถัดไป' : 'การเปลี่ยนค่ามีผลกับการเรียก AI ครั้งถัดไป งานที่กำลังทำอยู่อาจใช้ค่าต่างกันในแต่ละขั้นตอน';
    $('#model-settings-save').disabled = false;
    void loadModelCatalog();
  } catch (error) { handleDeveloperAccessFailure(error); $('#model-settings-status').textContent = 'โหลดการตั้งค่าไม่สำเร็จ กรุณาลองเปิดอีกครั้ง'; }
});
$('#model-settings-close').addEventListener('click', closeModelSettings);
$('#model-settings-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) closeModelSettings(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#model-settings-dialog').hidden) closeModelSettings(); });
$('#model-settings-defaults').addEventListener('click', () => { if (defaultModels) fillModelSettings(defaultModels); });
$('#benchmark-mode-toggle').addEventListener('change', async event => {
  const toggle = event.currentTarget;
  const desired = toggle.checked;
  toggle.disabled = true;
  $('#benchmark-mode-status').textContent = 'กำลังบันทึกโหมด…';
  try {
    const result = await api('/api/local/v5/benchmark-mode', { method:'POST', body:JSON.stringify({ enabled:desired }) });
    state.benchmarkMode = result.enabled === true;
    toggle.checked = state.benchmarkMode;
    $('#benchmark-controls').hidden = !state.benchmarkMode;
    $('#benchmark-mode-status').textContent = state.benchmarkMode
      ? 'เปิดแล้ว · งานใหม่และงานแก้ไขถัดไปจะถูกบันทึกเป็นการทดลอง'
      : 'ปิดแล้ว · งานที่เริ่มบันทึกไว้จะยังเก็บผลของงานเดิมต่อ';
  } catch (error) {
    toggle.checked = state.benchmarkMode;
    handleDeveloperAccessFailure(error);
    $('#benchmark-mode-status').textContent = 'บันทึกโหมดไม่สำเร็จ กรุณาลองอีกครั้ง';
  } finally { toggle.disabled = false; }
});
$('#model-catalog-refresh').addEventListener('click', () => void loadModelCatalog(true));
$('#model-settings-form').addEventListener('submit', async event => {
  event.preventDefault();
  const models = Object.fromEntries(MODEL_ROLES.map(role => [role, $(`#model-${role}`).value]));
  $('#model-settings-save').disabled = true;
  try {
    await api('/api/local/v5/model-settings', { method:'POST', body:JSON.stringify({ models }) });
    savedModels = models;
    $('#model-settings-status').textContent = 'บันทึกแล้ว ใช้กับการเรียก AI ครั้งถัดไป';
  } catch (error) {
    handleDeveloperAccessFailure(error);
    $('#model-settings-status').textContent = error.code === 'invalid_model_settings' ? 'กรุณาเลือกโมเดลให้ครบทุกส่วน' : 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';
  } finally { $('#model-settings-save').disabled = false; }
});

function closeBriefVersions() {
  $('#brief-versions-dialog').hidden = true;
  $('.app-shell').inert = false;
  $('#brief-versions-open').focus();
}
$('#brief-versions-open').addEventListener('click', async () => {
  if (!await refreshDeveloperAccess()) return;
  $('#brief-versions-dialog').hidden = false;
  $('.app-shell').inert = true;
  $('#brief-versions-form').focus();
  $('#brief-versions-save').disabled = true;
  $('#brief-versions-status').textContent = 'กำลังโหลดชุดบรีฟ…';
  try {
    const result = await api('/api/local/v5/brief-versions');
    $('#brief-version-select').replaceChildren(...result.versions.map(item => new Option(item.label, item.id)));
    $('#brief-version-select').value = result.selected;
    $('#brief-versions-status').textContent = result.missing ? 'ชุดที่เคยเลือกไม่พร้อมใช้งาน กรุณาเลือกชุดใหม่' : 'เลือกชุดแล้วกดบันทึก';
    $('#brief-versions-save').disabled = false;
  } catch (error) { handleDeveloperAccessFailure(error); $('#brief-versions-status').textContent = 'โหลดชุดบรีฟไม่สำเร็จ'; }
});
$('#brief-versions-close').addEventListener('click', closeBriefVersions);
$('#brief-versions-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) closeBriefVersions(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#brief-versions-dialog').hidden) closeBriefVersions(); });
$('#brief-versions-form').addEventListener('submit', async event => {
  event.preventDefault();
  $('#brief-versions-save').disabled = true;
  try {
    await api('/api/local/v5/brief-versions', { method:'POST', body:JSON.stringify({ version:$('#brief-version-select').value }) });
    $('#brief-versions-status').textContent = 'บันทึกแล้ว ใช้กับการเรียก AI ครั้งถัดไป';
  } catch (error) { handleDeveloperAccessFailure(error); $('#brief-versions-status').textContent = 'บันทึกไม่สำเร็จ ตรวจสอบว่าชุดบรีฟมีไฟล์ครบแล้วลองอีกครั้ง'; }
  finally { $('#brief-versions-save').disabled = false; }
});

const ACTIVE_JOB_STATES = new Set(['queued', 'architecting', 'building']);
const isActiveJob = job => Boolean(job && ACTIVE_JOB_STATES.has(job.state));

async function runGeneration(jobId, action = 'process') {
  const path = '/api/local/v5/jobs/' + encodeURIComponent(jobId);
  let finished = false;
  let timer;
  async function observe() {
    try {
      const { job } = await api(path);
      if (!finished && job?.id === jobId && isActiveJob(job)) renderBuildStatus(job);
    } catch { /* The POST remains authoritative if a status read fails. */ }
    if (!finished) timer = setTimeout(observe, 1800);
  }
  timer = setTimeout(observe, 900);
  try {
    return await api(path + '/' + action, { method:'POST', body:'{}' });
  } finally {
    finished = true;
    clearTimeout(timer);
  }
}

async function waitForJob(jobId, initialJob, onUpdate = () => {}) {
  let job = initialJob;
  while (isActiveJob(job)) {
    await new Promise(resolve => setTimeout(resolve, 600));
    const result = await api(`/api/local/v5/jobs/${encodeURIComponent(jobId)}`);
    job = result.job;
    onUpdate(job);
  }
  return job;
}

function setBusy(busy, status = '') {
  state.busy = busy;
  $('#logout-button').disabled = busy;
  $('.app-shell').dataset.busy = busy ? 'true' : 'false';
  updateMessageCount();
  $('#think-button').disabled = busy || monthlyQuotaExhausted;
  $('#send-button').disabled = busy || monthlyQuotaExhausted;
  $('#message-input').disabled = busy;
  $('#home-button').disabled = busy;
  $('#library-open').disabled = busy;
  $('#new-conversation').disabled = busy;
  $('#continue-last').disabled = busy;
  $('#revision-submit').disabled = busy;
  $('#revision-instruction').disabled = busy;
  $('#review-brief').disabled = busy || !state.conversation?.draft?.topic;
  document.querySelectorAll('#picks button, #chosen-cards button, #card-directions select, #media-mode-picker input, #retry-conversation').forEach(element => { element.disabled = busy; });
  $('#status-text').textContent = status || (busy ? 'กำลังทำงาน…' : 'พิมพ์สั้น ๆ ได้เลย แล้วค่อยช่วยกันคิดต่อ');
}

const generationMessages = {
  create: {
    title: 'กำลังสร้างสื่อของคุณ',
    description: 'กำลังเปลี่ยนบทสนทนาให้เป็นสื่อการเรียนรู้'
  },
  revise: {
    title: 'กำลังปรับปรุงสื่อของคุณ',
    description: 'กำลังนำคำแนะนำไปปรับสื่อ โดยเก็บฉบับเดิมไว้ระหว่างทำ'
  },
  retry: {
    title: 'กำลังทำสื่อของคุณต่อ',
    description: 'กำลังดำเนินงานเดิมต่อจากข้อมูลที่บันทึกไว้'
  }
};

const generationStages = {
  queued: { step:0, message:'รับคำขอแล้ว กำลังเตรียมงานสร้างสื่อ' },
  architecting: { step:1, message:'AI กำลังออกแบบเป้าหมายการเรียนรู้และโครงสร้างสื่อ' },
  building: { step:2, message:'กำลังสร้างสื่อและตรวจสอบว่าเปิดทดลองได้' },
  succeeded: { step:3, message:'สร้างสื่อเสร็จแล้ว เปิดดูและทดลองได้เลย' }
};
let lastGenerationStep = 0;

function updateGenerationProgress(job) {
  const progress = $('#generation-progress');
  const steps = [...$('#generation-steps').querySelectorAll('[data-generation-step]')];
  const failed = job?.state === 'failed' || job?.state === 'retryable_failed';
  const stage = generationStages[job?.state] || generationStages.queued;
  if (!failed) lastGenerationStep = Math.max(lastGenerationStep, stage.step);
  if (failed && job.failed_stage === 'architect') lastGenerationStep = 1;
  if (failed && job.failed_stage === 'builder') lastGenerationStep = 2;
  const currentStep = lastGenerationStep;
  const completed = job?.state === 'succeeded';
  steps.forEach((item, index) => {
    const isCurrent = !completed && index === currentStep;
    item.dataset.state = failed && isCurrent ? 'failed' : index < currentStep || completed ? 'complete' : isCurrent ? 'current' : 'pending';
    if (isCurrent && !failed) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  const value = completed ? steps.length : Math.min(steps.length, currentStep + 1);
  progress.setAttribute('aria-valuenow', String(value));
  progress.setAttribute('aria-valuetext', `ขั้นตอนที่ ${value} จาก ${steps.length} · ${steps[currentStep]?.querySelector('small')?.textContent || 'กำลังทำงาน'}`);
  progress.style.setProperty('--generation-progress-width', `${value / steps.length * 100}%`);
  const status = $('#generation-progress-status');
  status.textContent = failed
    ? 'งานสะดุดระหว่างสร้าง ตรวจข้อความด้านล่างแล้วลองอีกครั้งได้'
    : generationStages[job?.state]?.message || generationStages.queued.message;
  $('#generation-dialog').dataset.status = failed ? 'failed' : completed ? 'complete' : 'running';
  return generationStages[job?.state]?.message || '';
}

function showGenerationDialog(action = 'create') {
  const dialog = $('#generation-dialog');
  const message = generationMessages[action] || generationMessages.create;
  $('#generation-title').textContent = message.title;
  $('#generation-description').textContent = message.description;
  lastGenerationStep = 0;
  updateGenerationProgress({ state:'queued' });
  dialog.setAttribute('aria-busy', 'true');
  if (!dialog.open) dialog.showModal();
}

function hideGenerationDialog() {
  const dialog = $('#generation-dialog');
  dialog.setAttribute('aria-busy', 'false');
  if (dialog.open) dialog.close();
}

$('#generation-dialog').addEventListener('cancel', event => event.preventDefault());

function friendlyJobFailure(code) {
  if (code === 'html_builder_invalid_response') return 'AI ส่งรูปแบบสื่อมาไม่ครบ ระบบบันทึกบทสนทนาไว้แล้ว ลองสร้างอีกครั้งได้';
  if (code === 'artifact_response_invalid' || code === 'artifact_validation_failed') return 'สื่อที่ AI สร้างยังไม่ผ่านการตรวจสอบความปลอดภัย ระบบบันทึกบทสนทนาไว้แล้ว ลองสร้างอีกครั้งได้';
  if (code === 'revision_source_superseded') return 'มีสื่อฉบับใหม่กว่าแล้ว กรุณาเปิดฉบับล่าสุดจากผลงานของฉันก่อนปรับปรุง';
  if (code === 'revision_in_progress') return 'สื่อฉบับนี้กำลังปรับปรุงอยู่ กรุณารอให้การปรับปรุงปัจจุบันเสร็จก่อน';
  if (code === 'revision_scope_confirmation_required') return 'คำขอยังไม่ชัดเจนพอ กรุณาระบุส่วนที่ต้องการปรับปรุงให้ชัดก่อน';
  if (code === 'revision_content_confirmation_required') return 'กรุณายืนยันก่อนปรับวิธีเรียนรู้หรือสาระของสื่อ';
  if (code === 'revision_architect_unavailable') return 'ระบบออกแบบ Specification สำหรับการปรับปรุงนี้ไม่พร้อมใช้งาน กรุณาลองใหม่ภายหลัง';
  if (code === 'artifact_not_found') return 'สื่อต้นฉบับไม่พร้อมใช้งาน กรุณาเปิดฉบับล่าสุดจากผลงานของฉันก่อนลองใหม่';
  return '';
}

function architectFailureMessage(job) {
  if (job?.error?.code !== 'prompt_architect_invalid_response') return '';
  const labels = {
    missing_content: 'ไม่ได้รับเนื้อหาคำตอบ',
    empty_content: 'AI ส่งคำตอบว่าง',
    unsupported_content_type: 'รูปแบบคำตอบที่ได้รับยังอ่านไม่ได้',
    invalid_json: 'คำตอบไม่ใช่ JSON ที่ถูกต้อง',
    truncated_output: 'คำตอบถูกตัดก่อนครบ'
  };
  const details = Array.isArray(job.error.attempts)
    ? [...new Set(job.error.attempts.map(attempt => labels[attempt?.reason]).filter(Boolean))].join(' → ')
    : '';
  return 'AI ส่งข้อมูลสำหรับวางโครงสร้างสื่อไม่ครบหรือไม่อยู่ในรูปแบบที่ระบบอ่านได้'
    + (details ? ' (' + details + ')' : '')
    + ' งานและแนวทางเดิมยังอยู่ กดลองสร้างอีกครั้งได้';
}

function addMessage(role, content, { pending = false, suggestions = [] } = {}) {
  const node = document.createElement('div');
  node.className = `message ${role}${pending ? ' pending' : ''}`;
  node.textContent = content;
  if (role === 'assistant' && !pending && suggestions.length) {
    const choices = document.createElement('div'); choices.className = 'suggested-actions';
    for (const suggestion of suggestions.slice(0, 3)) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'suggested-action'; button.textContent = suggestion;
      button.addEventListener('click', () => { $('#message-input').value = suggestion; resizeMessageInput(); $('#chat-form').requestSubmit(); });
      choices.append(button);
    }
    node.append(choices);
  }
  if (role === 'assistant' && !pending && $('.app-shell').dataset.view === 'session') {
    const choices = node.querySelector('.suggested-actions') || document.createElement('div');
    choices.className = 'suggested-actions';
    const ideaButton = $('#think-button');
    ideaButton.querySelector('.think-label').textContent = 'ช่วยคิดต่อจากเรื่องนี้';
    ideaButton.setAttribute('aria-label', 'ขอให้ AI ช่วยคิดต่อจากบทสนทนานี้');
    choices.append(ideaButton);
    if (!choices.isConnected) node.append(choices);
  }
  $('#chat-log').append(node); $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
  return node;
}

function clearSuggestedActions() {
  const ideaButton = $('#think-button');
  if (ideaButton) $('.composer-actions').prepend(ideaButton);
  $('#chat-log').querySelectorAll('.suggested-actions').forEach(node => node.remove());
}

function briefSummary(draft = {}) {
  const mediaType = draft.media_type_requirement === 'open' || !draft.media_type ? 'ให้ AI เลือกตามเป้าหมาย' : `${draft.media_type}${draft.media_type_requirement === 'required' ? ' (กำหนด)' : ' (แนวทาง)'}`;
  const interaction = draft.interaction_preference === 'required' ? 'ต้องมี' : draft.interaction_preference === 'avoid' ? 'ไม่ต้องมี' : 'ให้ AI เลือกตามเป้าหมาย';
  const rows = [draft.topic && `หัวข้อ: ${draft.topic}`, draft.learner_level && `ผู้เรียน: ${draft.learner_level}`, draft.learning_objectives?.length && `เป้าหมาย: ${draft.learning_objectives.join(' / ')}`, `แนวสื่อ: ${mediaType}`, `ปฏิสัมพันธ์: ${interaction}`, draft.learner_action && `สิ่งที่อยากให้นักเรียนทำ: ${draft.learner_action}`, draft.constraints?.length && `ข้อกำหนด: ${draft.constraints.join(' / ')}`, draft.assumptions?.length && `สมมติฐาน: ${draft.assumptions.join(' / ')}`].filter(Boolean);
  return rows.join('\n');
}

function renderBrief(draft = null) {
  const card = $('#brief-card');
  card.hidden = !draft?.topic;
  // Do not let an incomplete record from an older task leak a literal "null"
  // into the composer when the teacher returns to the landing page.
  $('#topic').textContent = draft?.topic || 'ออกแบบสื่อการสอน';
  $('#brief-text').textContent = draft?.topic ? briefSummary(draft) : '';
  $('#review-brief').disabled = state.busy || !draft?.topic;
}

function renderConversation(conversation) {
  state.conversation = conversation;
  renderChosenCards(conversation);
  localStorage.setItem(CONVERSATION_KEY, conversation.id);
  $('.app-shell').dataset.view = conversation.turns?.length ? 'session' : 'landing';
  $('#chat-log').replaceChildren();
  const turns = conversation.turns || [];
  const latestAssistantIndex = turns.length && turns[turns.length - 1].role !== 'teacher' ? turns.length - 1 : -1;
  turns.forEach((turn, index) => addMessage(turn.role === 'teacher' ? 'teacher' : 'assistant', turn.content, {
    suggestions: index === latestAssistantIndex ? turn.suggested_actions || [] : []
  }));
  renderBrief(conversation.draft);
  renderDirections(conversation.card_context);
  void refreshTaskUsage();
}

function formatCount(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : 'ยังไม่มีข้อมูล';
}

function renderTaskUsage(data) {
  const panel = $('#task-usage-panel');
  if (!taskUsageEnabled || !state.conversation?.id) { panel.hidden = true; return; }
  panel.hidden = false;
  const mode = data?.mode === 'live' ? 'Local · OpenRouter' : data?.mode === 'mock' ? 'Local · Mock' : 'Local';
  $('#task-usage-mode').textContent = mode;
  const usage = data?.usage;
  const thbRate = typeof data?.usd_thb_rate === 'number' && Number.isFinite(data.usd_thb_rate) && data.usd_thb_rate > 0 ? data.usd_thb_rate : null;
  $('#task-usage-tokens').textContent = formatCount(usage?.total_tokens);
  $('#task-usage-cost').textContent = typeof usage?.cost_usd === 'number' && thbRate !== null
    ? `฿${(usage.cost_usd * thbRate).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
    : 'ยังไม่มีข้อมูล';
  $('#task-usage-usd').textContent = typeof usage?.cost_usd === 'number' ? `USD ${usage.cost_usd.toFixed(6)}` : '';

  const labels = { conversation_ai: 'Conversation AI', prompt_architect_ai: 'Prompt Architect AI', html_media_builder_ai: 'HTML Media Builder AI' };
  const breakdown = $('#task-usage-breakdown');
  breakdown.replaceChildren();
  for (const item of usage?.by_service || []) {
    const row = document.createElement('div'); row.className = 'task-usage-service';
    const name = document.createElement('strong'); name.textContent = labels[item.service] || item.service;
    const tokens = document.createElement('small'); tokens.textContent = `โทเคน ${formatCount(item.total_tokens)} · ${formatCount(item.call_count)} ครั้ง`;
    const cost = document.createElement('strong');
    cost.textContent = typeof item.cost_usd === 'number' && thbRate !== null
      ? `฿${(item.cost_usd * thbRate).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
      : 'ค่าใช้จ่าย —';
    const usd = document.createElement('small'); usd.textContent = typeof item.cost_usd === 'number' ? `USD ${item.cost_usd.toFixed(6)}` : 'ไม่มีข้อมูลค่าใช้จ่ายจาก Provider';
    row.append(name, cost, tokens, usd); breakdown.append(row);
  }
  if (!usage?.call_count) {
    breakdown.textContent = 'ยังไม่มีการใช้งาน AI ที่บันทึกสำหรับงานนี้';
    $('#task-usage-note').textContent = data?.mode === 'mock'
      ? 'Mock mode ไม่ได้เรียก AI จริง จึงไม่มีโทเคนหรือค่าใช้จ่ายจาก Provider'
      : 'ยอดจะแสดงเมื่อ AI ตอบหรือมีการสร้างสื่อ พร้อมข้อมูลการใช้งานจาก Provider';
    return;
  }
  const notices = [];
  if (usage.usage_unavailable_calls) notices.push(`${usage.usage_unavailable_calls} ครั้งไม่มีข้อมูลโทเคน`);
  if (usage.cost_unavailable_calls) notices.push(`${usage.cost_unavailable_calls} ครั้งไม่มีข้อมูลค่าใช้จ่าย`);
  $('#task-usage-note').textContent = `รายการใช้งานที่บันทึกในงานนี้ ${usage.call_count} ครั้ง${notices.length ? ` · ${notices.join(' · ')}` : ''} · คิดเงินบาทตามอัตรา ${thbRate ?? '—'} บาท/USD`;
}

async function refreshTaskUsage() {
  const panel = $('#task-usage-panel');
  const conversationId = state.conversation?.id;
  if (!taskUsageEnabled || !conversationId) { panel.hidden = true; return; }
  panel.hidden = false;
  $('#task-usage-mode').textContent = 'กำลังโหลด';
  try {
    const data = await api(`/api/local/v5/conversations/${encodeURIComponent(conversationId)}/usage`);
    if (state.conversation?.id === conversationId) renderTaskUsage(data);
  } catch (_) {
    if (state.conversation?.id === conversationId) {
      $('#task-usage-mode').textContent = 'ข้อมูลไม่พร้อม';
      $('#task-usage-note').textContent = 'โหลดข้อมูลการใช้โทเคนและค่าใช้จ่ายไม่สำเร็จ ลองเปิดงานนี้อีกครั้ง';
    }
  }
}

function renderBuildStatus(job, message = '') {
  state.job = job || state.job;
  const panel = $('#build-status');
  panel.hidden = !job && !message;
  if (panel.hidden) return;
  const status = state.busy && (!job || ['queued', 'architecting', 'building'].includes(job.state)) ? 'running' : job?.state || 'failed';
  panel.dataset.status = status === 'succeeded' ? 'passed' : status === 'running' ? 'running' : 'failed';
  if (job && $('#generation-dialog').open) updateGenerationProgress(job);
  const code = job?.error?.code;
  $('#build-status-text').textContent = message || (status === 'succeeded' ? 'ตรวจสอบสื่อผ่านแล้ว เปิดดูและทดลองใช้งานได้เลย' : friendlyJobFailure(code) || architectFailureMessage(job) || (status === 'retryable_failed' ? 'ระบบขัดข้องชั่วคราว งานและแนวทางเดิมยังอยู่ ลองสร้างอีกครั้งได้' : `สร้างสื่อไม่สำเร็จ${code ? ` (${code})` : ''}`));
  $('#retry-build').hidden = status !== 'retryable_failed' && !(status === 'failed' && ['prompt_architect_invalid_response', 'build_specification_invalid', 'html_builder_invalid_response', 'artifact_response_invalid', 'artifact_validation_failed'].includes(job?.error?.code));
}

async function openPreviewInNewTab(jobId, statusElement = $('#library-status')) {
  const tab = window.open('about:blank', '_blank');
  if (!tab) { if (statusElement) statusElement.textContent = 'เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาตแล้วลองอีกครั้ง'; return; }
  tab.opener = null;
  try {
    const { preview_url } = await api(`/api/local/v5/jobs/${encodeURIComponent(jobId)}/preview`, { method:'POST', body:'{}' });
    tab.location.replace(preview_url);
  } catch (error) {
    tab.close();
    if (statusElement) statusElement.textContent = `เปิดสื่อไม่สำเร็จ (${error.code || 'preview_unavailable'})`;
  }
}

function hideSharePanel() {
  const panel = $('#share-panel');
  if (!panel) return;
  panel.hidden = true;
  $('#share-status').textContent = '';
  $('#share-create').hidden = true;
  $('#share-create').disabled = false;
  $('#share-link-row').hidden = true;
  $('#share-url').value = '';
  $('#share-open').removeAttribute('href');
  $('#share-open').hidden = true;
  $('#share-copy').disabled = false;
  $('#share-revoke').disabled = false;
}

function renderShareStatus(jobId, result, message) {
  if (state.previewJob?.id !== jobId) return;
  const shared = result?.shared === true && typeof result.share_url === 'string';
  const status = $('#share-status');
  const create = $('#share-create');
  const row = $('#share-link-row');
  const open = $('#share-open');
  const linkInput = $('#share-url');
  if (shared) {
    const shareUrl = new URL(result.share_url, window.location.origin);
    if (shareUrl.origin !== window.location.origin || !shareUrl.pathname.startsWith('/api/v5/share/')) {
      status.textContent = 'ลิงก์แชร์ไม่ถูกต้อง กรุณาลองใหม่';
      create.hidden = false;
      row.hidden = true;
      return;
    }
    linkInput.value = shareUrl.href;
    open.href = shareUrl.href;
    open.hidden = false;
  } else {
    linkInput.value = '';
    open.removeAttribute('href');
    open.hidden = true;
  }
  status.textContent = message || (shared ? 'แชร์อยู่แล้ว ลิงก์นี้ไม่มีวันหมดอายุ' : 'ยังไม่ได้แชร์สื่อนี้');
  create.hidden = shared;
  row.hidden = !shared;
}

async function refreshShareStatus(jobId) {
  $('#share-panel').hidden = false;
  $('#share-status').textContent = 'กำลังตรวจสอบสถานะการแชร์…';
  $('#share-create').hidden = true;
  $('#share-link-row').hidden = true;
  try {
    const result = await api(`/api/local/v5/jobs/${encodeURIComponent(jobId)}/share`);
    renderShareStatus(jobId, result);
  } catch (error) {
    if (state.previewJob?.id !== jobId) return;
    $('#share-status').textContent = `ตรวจสอบลิงก์แชร์ไม่สำเร็จ (${error.code || 'share_unavailable'})`;
    $('#share-create').hidden = false;
  }
}

async function createShareLink() {
  const jobId = state.previewJob?.id;
  if (!jobId) return;
  const button = $('#share-create');
  button.disabled = true;
  $('#share-status').textContent = 'กำลังสร้างลิงก์แชร์ถาวร…';
  try {
    const result = await api(`/api/local/v5/jobs/${encodeURIComponent(jobId)}/share`, { method:'POST', body:'{}' });
    renderShareStatus(jobId, result, 'ลิงก์นี้ไม่มีวันหมดอายุ เปิดได้จนกว่าจะยกเลิกการแชร์หรือลบงาน');
  } catch (error) {
    if (state.previewJob?.id === jobId) {
      $('#share-status').textContent = `สร้างลิงก์แชร์ไม่สำเร็จ (${error.code || 'share_unavailable'})`;
      button.hidden = false;
    }
  } finally {
    button.disabled = false;
  }
}

async function revokeShareLink() {
  const jobId = state.previewJob?.id;
  if (!jobId) return;
  const button = $('#share-revoke');
  button.disabled = true;
  $('#share-status').textContent = 'กำลังยกเลิกการแชร์…';
  try {
    const result = await api(`/api/local/v5/jobs/${encodeURIComponent(jobId)}/share`, { method:'DELETE' });
    renderShareStatus(jobId, result, 'ยกเลิกการแชร์แล้ว ลิงก์เดิมเปิดไม่ได้อีกต่อไป');
  } catch (error) {
    if (state.previewJob?.id === jobId) $('#share-status').textContent = `ยกเลิกการแชร์ไม่สำเร็จ (${error.code || 'share_unavailable'})`;
  } finally {
    button.disabled = false;
  }
}

async function copyShareLink() {
  const value = $('#share-url').value;
  if (!value) return;
  const status = $('#share-status');
  try {
    await navigator.clipboard.writeText(value);
    status.textContent = 'คัดลอกลิงก์แล้ว';
  } catch (_) {
    const input = $('#share-url');
    input.focus(); input.select();
    status.textContent = document.execCommand('copy') ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกไม่สำเร็จ กรุณาเลือกและคัดลอกลิงก์';
  }
}

function renderPreview(job) {
  if (!job?.artifact_id || job.state !== 'succeeded') return;
  state.previewJob = job;
  $('#result-title').textContent = 'ตัวอย่างสื่อ';
  const frame = $('#preview-frame');
  frame.removeAttribute('src'); frame.hidden = true;
  $('#runtime-link').hidden = true;
  $('#result-summary').textContent = 'กำลังเตรียมตัวอย่างที่ปลอดภัย…';
  $('#result-panel').hidden = false;
  hideSharePanel();
  void api(`/api/local/v5/jobs/${encodeURIComponent(job.id)}/preview`, { method:'POST', body:'{}' }).then(({ preview_url }) => {
    if (state.previewJob?.id !== job.id || typeof preview_url !== 'string') return;
    frame.src = preview_url; frame.hidden = false;
    $('#runtime-link').href = preview_url; $('#runtime-link').hidden = false;
    $('#result-summary').textContent = 'ตัวอย่างพร้อมแล้ว';
  }).catch(error => {
    if (state.previewJob?.id !== job.id) return;
    $('#result-summary').textContent = `เปิดตัวอย่างไม่สำเร็จ (${error.code || 'preview_unavailable'})`;
  });
}

async function refreshLibrary() {
  const list = $('#library-list');
  try {
    const { items } = await api('/api/local/v5/library');
    list.replaceChildren();
    if (!items.length) { list.textContent = 'ยังไม่มีบทสนทนาหรือสื่อที่บันทึกไว้'; return; }
    for (const item of items) {
      const row = document.createElement('div'); row.className = 'library-item';
      const info = document.createElement('div'); const title = document.createElement('strong'); title.textContent = item.title;
      const isConversationOnly = item.type === 'conversation';
      const details = document.createElement('small');
      const createdAt = item.created_at ? new Date(item.created_at).toLocaleString('th-TH') : '';
      const planLabel = item.lesson_plan_id
        ? ` · สื่อประกอบแผน${item.lesson_plan_number ? `ที่ ${item.lesson_plan_number}` : ''}${item.lesson_plan_title ? `: ${item.lesson_plan_title}` : ''}`
        : '';
      details.textContent = isConversationOnly
        ? `ยังไม่สร้างสื่อ${createdAt ? ` · ${createdAt}` : ''}`
        : `${item.parent_job_id ? 'ฉบับล่าสุด' : 'ฉบับแรก'}${planLabel}${createdAt ? ` · ${createdAt}` : ''}`;
      info.append(title, details);
      const actions = document.createElement('div'); actions.className = 'library-actions';
      const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = isConversationOnly ? 'เปิดบทสนทนา' : 'แก้ไข';
      edit.addEventListener('click', async () => {
        // The library cannot be opened while the current task is processing.
        // Do not also reject this action based on a stale local busy flag: doing
        // so left the teacher unable to switch to any saved work after a request.
        const actionButtons = [...actions.querySelectorAll('button, a')];
        actionButtons.forEach(button => { button.setAttribute('aria-busy', 'true'); button.style.pointerEvents = 'none'; });
        const originalLabel = edit.textContent;
        edit.textContent = 'กำลังเปิด…';
        $('#library-status').textContent = '';
        try {
          const conversationId = item.conversation_id;
          let job = null;
          let conversation = null;
          if (isConversationOnly) {
            ({ conversation } = await api(`/api/local/v5/conversations/${encodeURIComponent(conversationId)}`));
          } else {
            ({ job } = await api(`/api/local/v5/jobs/${encodeURIComponent(item.job_id || item.id)}`));
            if (job.conversation_id) {
              ({ conversation } = await api(`/api/local/v5/conversations/${encodeURIComponent(job.conversation_id)}`));
            }
          }
          state.job = job;
          state.previewJob = null;
          if (job) localStorage.setItem(JOB_KEY, job.id);
          else localStorage.removeItem(JOB_KEY);
          $('#preview-frame').removeAttribute('src'); $('#preview-frame').hidden = true;
          $('#runtime-link').removeAttribute('href'); $('#runtime-link').hidden = true;
          hideSharePanel();
          $('#result-panel').hidden = true;
          renderBuildStatus(job);
          savedDraft = '';
          pendingStart = null;
          $('#retry-conversation').hidden = true;
          $('#message-input').value = ''; resizeMessageInput();
          $('#revision-instruction').value = ''; $('#revision-status').textContent = '';
          if (conversation) renderConversation(conversation);
          else {
            state.conversation = null;
            renderChosenCards(null);
            localStorage.removeItem(CONVERSATION_KEY);
            $('#chat-log').replaceChildren();
            $('#task-usage-panel').hidden = true;
            renderBrief(null);
          }
          $('.app-shell').dataset.view = 'session'; closeLibrary();
          if (job?.state === 'succeeded') renderPreview(job);
          setBusy(false);
          $('#chat-log').scrollIntoView({ behavior: 'smooth', block: 'start' });
          $('#message-input').focus();
        }
        catch (error) {
          actionButtons.forEach(button => { button.removeAttribute('aria-busy'); button.style.pointerEvents = ''; });
          edit.textContent = originalLabel;
          $('#library-status').textContent = `${isConversationOnly ? 'เปิดบทสนทนา' : 'เปิดงานเพื่อแก้ไข'}ไม่สำเร็จ (${error.code || 'local_request_failed'}) กรุณาลองใหม่`;
        }
      });
      if (!isConversationOnly) {
        const openInNewTab = document.createElement('a');
        openInNewTab.className = 'library-open-tab';
        openInNewTab.href = '#';
        openInNewTab.target = '_blank'; openInNewTab.rel = 'noopener';
        openInNewTab.setAttribute('aria-label', `เปิดสื่อในแท็บใหม่: ${item.title}`);
        openInNewTab.addEventListener('click', event => {
          event.preventDefault();
          void openPreviewInNewTab(item.job_id || item.id);
        });
        const externalIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        externalIcon.setAttribute('viewBox', '0 0 24 24'); externalIcon.setAttribute('aria-hidden', 'true');
        const externalPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        externalPath.setAttribute('d', 'M14 3h7v7M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6');
        externalIcon.append(externalPath); openInNewTab.append(externalIcon, document.createTextNode('เปิดสื่อ'));
        actions.append(openInNewTab);
      }
      const remove = !isConversationOnly && document.createElement('button');
      if (remove) { remove.type = 'button'; remove.className = 'library-delete-button'; remove.textContent = 'ลบ'; remove.setAttribute('aria-label', `ลบ: ${item.title}`); }
      if (remove) {
        remove.addEventListener('click', async () => {
          const scopeNote = item.conversation_id
            ? 'ระบบจะลบบทสนทนาและสื่อทุกรุ่นของงานนี้ออกจากเครื่องอย่างถาวร และไม่สามารถกู้คืนได้'
            : 'ไม่พบข้อมูลเชื่อมโยงบทสนทนาของงานเดิม ระบบจะลบสื่อและฉบับแก้ไขที่เชื่อมโยงกันออกจากเครื่องอย่างถาวร';
          if (state.busy || !window.confirm(`ยืนยันที่จะลบงานหรือไม่\n\n${item.title}\n\n${scopeNote}`)) return;
          remove.disabled = true; remove.textContent = 'กำลังลบ…'; $('#library-status').textContent = '';
          try {
            const deleted = await api(`/api/local/v5/jobs/${encodeURIComponent(item.job_id || item.id)}`, { method: 'DELETE' });
            const deletedJobIds = new Set(deleted.deleted_job_ids || [item.job_id || item.id]);
            if (state.previewJob && deletedJobIds.has(state.previewJob.id)) {
              state.previewJob = null; $('#preview-frame').removeAttribute('src'); $('#preview-frame').hidden = true; $('#runtime-link').hidden = true; hideSharePanel(); $('#result-panel').hidden = true;
            }
            if (state.job && deletedJobIds.has(state.job.id)) {
              state.job = null; renderBuildStatus(null);
            }
            if (deleted.conversation_id && localStorage.getItem(CONVERSATION_KEY) === deleted.conversation_id) localStorage.removeItem(CONVERSATION_KEY);
            if (deletedJobIds.has(localStorage.getItem(JOB_KEY))) localStorage.removeItem(JOB_KEY);
            const activeTaskDeleted = Boolean(deleted.conversation_id && state.conversation?.id === deleted.conversation_id);
            if (activeTaskDeleted) {
              showHome(true);
            }
            await refreshLibrary();
            await refreshTaskUsage();
            $('#library-status').textContent = deleted.conversation_id
              ? 'ลบงานแล้ว ทั้งบทสนทนาและสื่อทุกฉบับถูกนำออกจากเครื่อง'
              : 'ลบสื่อและฉบับแก้ไขที่เชื่อมโยงแล้ว แต่ไม่พบข้อมูลเชื่อมโยงบทสนทนาของงานเดิม';
          } catch (error) {
            const message = error.code === 'artifact_in_use'
              ? 'ลบไม่ได้ เพราะมีฉบับแก้ไขที่ยังรอดำเนินการและต้องใช้สื่อนี้'
              : error.code === 'task_generation_in_progress'
                ? 'งานนี้กำลังประมวลผล กรุณารอให้เสร็จก่อนแล้วลองลบอีกครั้ง'
                : error.code === 'task_delete_in_progress'
                  ? 'กำลังลบงานนี้อยู่ กรุณารอสักครู่'
                  : `ลบสื่อไม่สำเร็จ (${error.code || 'local_request_failed'}) กรุณาลองอีกครั้ง`;
            $('#library-status').textContent = message; remove.disabled = false; remove.textContent = 'ลบ';
          }
        });
      }
      actions.append(edit);
      if (remove) actions.append(remove);
      row.append(info, actions); list.append(row);
    }
  } catch (_) { list.textContent = 'โหลดคลังสื่อไม่สำเร็จ'; }
}

function openLibrary() {
  if (state.busy) return;
  $('#library-status').textContent = '';
  $('#library-dialog').hidden = false;
  $('.app-shell').inert = true;
  $('#library-dialog .settings-dialog').focus();
  void refreshLibrary();
}

function closeLibrary() {
  $('#library-dialog').hidden = true;
  $('.app-shell').inert = false;
  $('#library-open').focus();
}

$('#revision-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (state.busy) { $('#revision-status').textContent = 'กำลังประมวลผล กรุณารอสักครู่'; return; }
  if (!state.previewJob || state.previewJob.state !== 'succeeded') { $('#revision-status').textContent = 'กรุณาเปิดสื่อที่สร้างสำเร็จจากสื่อของฉันก่อน'; return; }
  const input = $('#revision-instruction'); const instruction = input.value.trim();
  if (!instruction) return;
  const parent = state.previewJob;
  const classifyRevision = window.ClassKruRevisionIntent?.classifyRevisionIntent;
  if (typeof classifyRevision !== 'function') { $('#revision-status').textContent = 'ตรวจสอบขอบเขตการปรับปรุงไม่สำเร็จ กรุณารีโหลดหน้าเว็บแล้วลองใหม่'; return; }
  const intent = classifyRevision(instruction);
  let confirmedScope = false;
  if (intent.requires_confirmation) {
    const message = intent.clarification_required
      ? 'คำขอนี้ยังไม่ระบุขอบเขตชัดเจน ระบบจะใช้สื่อฉบับเดิมเป็นบริบทและคงเป้าหมาย เนื้อหา และกลไกจำลองหลักไว้ ต้องการดำเนินการต่อหรือไม่?'
      : 'คำขอนี้อาจเปลี่ยนวิธีเรียนรู้หรือกลไก/สาระของสื่อ ระบบจะปรับเฉพาะขอบเขตที่ระบุและรักษาส่วนอื่นไว้ ยืนยันให้ดำเนินการต่อหรือไม่?';
    if (!window.confirm(message)) return;
    confirmedScope = true;
  }
  $('#revision-status').textContent = 'กำลังสร้างฉบับแก้ไข อาจใช้เวลาสักครู่ โดยฉบับเดิมยังอยู่ในคลัง';
  setBusy(true, 'กำลังสร้างสื่อฉบับแก้ไขจากฉบับที่เลือก…');
  showGenerationDialog('revise');
  try {
    const queued = await api(`/api/local/v5/jobs/${encodeURIComponent(parent.id)}/revise`, { method: 'POST', body: JSON.stringify({ instruction, confirmed_scope:confirmedScope, idempotency_key: crypto.randomUUID(), benchmark:benchmarkInput() }) });
    state.job = queued.job; localStorage.setItem(JOB_KEY, queued.job.id);
    state.job = (await runGeneration(state.job.id)).job;
    renderBuildStatus(state.job);
    const job = await waitForJob(state.job.id, state.job, current => {
      state.job = current;
      renderBuildStatus(current, isActiveJob(current) ? 'กำลังสร้างฉบับแก้ไข ฉบับเดิมยังอยู่ในคลัง' : '');
    });
    state.job = job; renderBuildStatus(job);
    if (job.state === 'succeeded') { renderPreview(job); addMessage('teacher',instruction); addMessage('assistant','สร้างฉบับแก้ไขเรียบร้อยแล้ว'); input.value = ''; $('#revision-status').textContent = 'สร้างฉบับแก้ไขสำเร็จแล้ว'; await refreshLibrary(); }
    else { $('#revision-status').textContent = friendlyJobFailure(job.error?.code) || `สร้างฉบับแก้ไขไม่สำเร็จ${job.error?.code ? ` (${job.error.code})` : ''} ลองส่งคำขออีกครั้งได้ ฉบับเดิมยังอยู่ในคลัง`; }
    await refreshTaskUsage();
    setBusy(false, job.state === 'succeeded' ? 'ฉบับแก้ไขพร้อมทดลองแล้ว' : 'สร้างฉบับแก้ไขไม่สำเร็จ ฉบับเดิมยังอยู่ในคลัง');
  } catch (error) {
    const message = friendlyJobFailure(error.code);
    renderBuildStatus({ ...state.job, state: 'failed', error: { code: error.code } }, message);
    $('#revision-status').textContent = message || `สร้างฉบับแก้ไขไม่สำเร็จ (${error.code || 'local_request_failed'}) ลองอีกครั้งได้ ฉบับเดิมยังอยู่ในคลัง`;
    if (['revision_source_superseded', 'artifact_not_found'].includes(error.code)) await refreshLibrary();
    await refreshTaskUsage(); setBusy(false, message || 'สร้างฉบับแก้ไขไม่สำเร็จ ฉบับเดิมยังอยู่ในคลัง');
  } finally {
    hideGenerationDialog();
  }
});

function openBriefEditor() {
  const draft = state.conversation?.draft;
  if (!draft) return;
  $('#brief-topic').value = draft.topic || '';
  $('#brief-level').value = draft.learner_level || '';
  $('#brief-objectives').value = (draft.learning_objectives || []).join('\n');
  const typeRequirement = draft.media_type_requirement || (draft.media_type ? 'preferred' : 'open');
  $('#brief-media-type').value = typeRequirement === 'open' ? '' : draft.media_type || '';
  $('#brief-media-type-requirement').value = typeRequirement;
  $('#brief-interaction-preference').value = draft.interaction_preference || 'ai_decides';
  $('#brief-action').value = draft.learner_action || '';
  $('#brief-constraints').value = (draft.constraints || []).join('\n');
  $('#brief-error').hidden = true;
  $('#brief-dialog').hidden = false; $('.app-shell').inert = true; $('.settings-dialog').focus();
}

function closeBriefEditor() { $('#brief-dialog').hidden = true; $('.app-shell').inert = false; $('#review-brief').focus(); }

function updateContinueButton() {
  $('#continue-last').hidden = !localStorage.getItem(CONVERSATION_KEY) && !localStorage.getItem(JOB_KEY);
}

function showHome(newWork = false) {
  if (state.busy) return;
  if (!newWork && (state.conversation || state.job)) savedDraft = $('#message-input').value;
  if (newWork) savedDraft = '';
  $('.composer-actions').prepend($('#think-button'));
  $('#think-button .think-label').textContent = 'AI ช่วยคิดไอเดียให้';
  $('#think-button').setAttribute('aria-label', 'ช่วยคิดไอเดียสำหรับงานใหม่');
  state.conversation = null; state.job = null; state.previewJob = null;
  $('#idea-discovery-notice').hidden = true; $('#idea-discovery-notice').textContent = '';
  pendingStart = null; $('#retry-conversation').hidden = true; renderDirections(null);
  renderChosenCards(null);
  $('#chat-log').replaceChildren(); $('.app-shell').dataset.view = 'landing'; renderBrief(null); renderBuildStatus(null);
  $('#result-panel').hidden = true; $('#preview-frame').removeAttribute('src'); $('#preview-frame').hidden = true; $('#runtime-link').hidden = true; $('#task-usage-panel').hidden = true;
  hideSharePanel();
  $('#message-input').value = ''; resizeMessageInput(); $('#revision-instruction').value = ''; $('#revision-status').textContent = '';
  updateContinueButton(); setBusy(false); window.scrollTo(0, 0);
  if (newWork) $('#message-input').focus();
}

async function continueLast() {
  if (state.busy) return;
  pendingStart = null;
  $('#retry-conversation').hidden = true;
  setBusy(true, 'กำลังเปิดงานล่าสุด…');
  try {
    const conversationId = localStorage.getItem(CONVERSATION_KEY);
    const jobId = localStorage.getItem(JOB_KEY);
    if (conversationId) {
      const { conversation } = await api(`/api/local/v5/conversations/${encodeURIComponent(conversationId)}`);
      renderConversation(conversation);
    }
    if (jobId) {
      let { job } = await api(`/api/local/v5/jobs/${encodeURIComponent(jobId)}`);
      if (job) {
        state.job = job; renderBuildStatus(job);
        if (isActiveJob(job)) {
          job = await waitForJob(job.id, job, current => { state.job = current; renderBuildStatus(current); });
          state.job = job; renderBuildStatus(job);
        }
        if (job.state === 'succeeded') renderPreview(job);
        else if (job.revision?.parent_job_id) {
          const { job: parent } = await api(`/api/local/v5/jobs/${encodeURIComponent(job.revision.parent_job_id)}`);
          renderPreview(parent);
          $('#revision-status').textContent = 'ฉบับแก้ไขล่าสุดยังไม่สำเร็จ สามารถส่งคำขอแก้ไขจากฉบับเดิมอีกครั้งได้';
        }
      }
    }
    await refreshTaskUsage();
    $('.app-shell').dataset.view = 'session';
    $('#message-input').value = savedDraft;
    resizeMessageInput();
    setBusy(false);
  } catch (_) { setBusy(false, 'เปิดงานล่าสุดไม่สำเร็จ กรุณาลองใหม่'); }
}

// Keep idempotency on an unchanged retry. A corrected request must not replay an old answer.
function prepareStart(message, options, ideaDiscovery = false, context = null) {
  const key = JSON.stringify([message, options, ideaDiscovery]);
  if (pendingStart?.key !== key) {
    pendingStart = { key, context, ideaDiscovery, startKey:crypto.randomUUID() };
  }
}

async function startIdeaDiscovery() {
  if (state.busy || !serviceReady) return;
  const message = $('#message-input').value.trim(), options = cardOptions();
  if (!options) return;
  prepareStart(message, options, true);
  setBusy(true, 'กำลังเริ่มบทสนทนากับ Conversation AI…');
  try {
    const result = await api('/api/local/v5/idea-discovery', {
      method:'POST',
      body:JSON.stringify({ start_key:pendingStart.startKey, message, ...options, benchmark:benchmarkInput() })
    });
    state.conversation = result.conversation;
    localStorage.setItem(CONVERSATION_KEY, state.conversation.id);
    localStorage.removeItem(JOB_KEY);
    $('#message-input').value = '';
    resizeMessageInput();
    pendingStart = null;
    $('#retry-conversation').hidden = true;
    renderConversation(state.conversation);
    const status = result.context_status === 'unavailable'
      ? 'เริ่มช่วยคิดแล้ว โดยไม่มีบริบทวิชาเนื่องจากดึงรายวิชาไม่สำเร็จ'
      : result.context_status === 'empty'
        ? 'เริ่มสนทนาเพื่อค้นหาไอเดียได้เลย'
        : '';
    $('#idea-discovery-notice').textContent = result.context_status === 'unavailable' ? status : '';
    $('#idea-discovery-notice').hidden = result.context_status !== 'unavailable';
    setBusy(false, status);
  } catch (error) {
    $('#retry-conversation').hidden = false;
    const notice = error.status === 401
      ? 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่ก่อนเริ่มสนทนา'
      : `เริ่มสนทนาไม่สำเร็จ (${error.code || 'local_request_failed'}) ลองอีกครั้งได้`;
    $('#idea-discovery-notice').textContent = notice;
    $('#idea-discovery-notice').hidden = false;
    setBusy(false, notice);
  }
}

async function sendConversation({ context = null, allowEmpty = false } = {}) {
  if (state.busy || !serviceReady) return;
  const input = $('#message-input'), message = input.value.trim(); if (!message && !allowEmpty && !draftCards.size) return;
  const options = cardOptions();
  if (!options) return;
  if (!state.conversation?.turns?.length) prepareStart(message, options, false, context);
  setBusy(true, 'AI กำลังตอบ รอคำตอบก่อนสร้างสื่อ…');
  let pendingNode, slowTimer, finalStatus = '';
  try {
    if (!state.conversation) {
      const result = await api('/api/local/v5/conversations', {
        method:'POST', body:JSON.stringify({
          card_context:context, lesson_context:linkedLessonContext, start_key:pendingStart.startKey,
          ...options, benchmark:benchmarkInput()
        })
      });
      state.conversation = result.conversation;
      linkedLessonContext = null;
      localStorage.setItem(CONVERSATION_KEY, state.conversation.id);
      localStorage.removeItem(JOB_KEY);
    }
    $('.app-shell').dataset.view = 'session';
    renderDirections(state.conversation.card_context);
    clearSuggestedActions();
    if (message) addMessage('teacher', message); pendingNode = addMessage('assistant', 'AI กำลังคิดแนวทางให้คุณ…', { pending: true });
    slowTimer = setTimeout(() => {
      if (!pendingNode.isConnected) return;
      pendingNode.textContent = 'AI ยังตอบอยู่ กรุณารอสักครู่…';
      $('#status-text').textContent = 'AI ยังตอบอยู่ สร้างสื่อได้เมื่อคำตอบพร้อม';
    }, 10000);
    const result = await api(`/api/local/v5/conversations/${encodeURIComponent(state.conversation.id)}/messages`, { method: 'POST', body: JSON.stringify({ message, ...options, benchmark:benchmarkInput(), ...(pendingStart ? {request_key:pendingStart.startKey} : {}) }) });
    pendingNode.remove();
    let savedConversation = result.conversation;
    const hasSavedAssistantTurn = savedConversation?.id === state.conversation.id
      && Array.isArray(savedConversation.turns)
      && savedConversation.turns[savedConversation.turns.length - 1]?.role === 'assistant';
    if (!hasSavedAssistantTurn) {
      const persisted = await api(`/api/local/v5/conversations/${encodeURIComponent(state.conversation.id)}`);
      savedConversation = persisted.conversation;
    }
    if (savedConversation?.id !== state.conversation.id
      || !Array.isArray(savedConversation.turns)
      || savedConversation.turns[savedConversation.turns.length - 1]?.role !== 'assistant') {
      throw Object.assign(new Error('conversation_response_invalid'), { code: 'conversation_response_invalid' });
    }
    input.value = ''; resizeMessageInput(); pendingStart = null; $('#retry-conversation').hidden = true; $('#idea-discovery-notice').hidden = true;
    renderConversation(savedConversation);
  } catch (error) {
    pendingNode?.remove(); addMessage('assistant', `ส่งข้อความไม่สำเร็จ (${error.code || 'local_request_failed'})`);
    if (context || pendingStart || (state.conversation?.card_context && !state.conversation.turns?.length)) $('#retry-conversation').hidden = false;
    finalStatus = 'ส่งข้อความไม่สำเร็จ ลองส่งอีกครั้งได้';
  } finally {
    clearTimeout(slowTimer);
    setBusy(false, finalStatus); input.focus();
    void refreshTaskUsage();
  }
}
$('#chat-form').addEventListener('submit', event => { event.preventDefault(); void sendConversation(); });
$('#retry-conversation').addEventListener('click', () => pendingStart?.ideaDiscovery
  ? void startIdeaDiscovery()
  : void sendConversation({ context:pendingStart?.context || state.conversation?.card_context, allowEmpty:true }));

$('#message-input').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (!state.busy) $('#chat-form').requestSubmit();
});

$('#brief-form').addEventListener('submit', async event => {
  event.preventDefault(); if (state.busy || !state.conversation || !serviceReady) return;
  const options = cardOptions();
  if (!options) return;
  const editedDraft = {
    topic: $('#brief-topic').value.trim(), learner_level: $('#brief-level').value.trim() || null,
    learning_objectives: $('#brief-objectives').value.split('\n').map(value => value.trim()).filter(Boolean),
    media_type: $('#brief-media-type-requirement').value === 'open' ? null : $('#brief-media-type').value,
    media_type_requirement: $('#brief-media-type-requirement').value,
    interaction_preference: $('#brief-interaction-preference').value,
    learner_action: $('#brief-action').value.trim() || null,
    constraints: $('#brief-constraints').value.split('\n').map(value => value.trim()).filter(Boolean), assumptions: state.conversation.draft.assumptions || []
  };
  if (!editedDraft.topic || !editedDraft.learning_objectives.length || (editedDraft.media_type_requirement !== 'open' && !editedDraft.media_type)) { $('#brief-error').textContent = 'กรุณาระบุหัวข้อและเป้าหมายการเรียนรู้ และเลือกรูปแบบสื่อเมื่อกำหนดให้เป็นรูปแบบที่ต้องการ'; $('#brief-error').hidden = false; return; }
  const parentJobId = state.previewJob?.state === 'succeeded' && state.previewJob.artifact_id ? state.previewJob.id : null;
  closeBriefEditor(); setBusy(true, parentJobId ? 'กำลังปรับปรุงสื่อเดิม…' : 'กำลังออกแบบข้อกำหนดและสร้างสื่อ…'); renderBuildStatus(null, parentJobId ? 'กำลังปรับสื่อเดิมตามแนวทางล่าสุด ฉบับเดิมจะยังอยู่จนกว่าฉบับใหม่จะผ่านการตรวจสอบ' : 'กำลังออกแบบรายละเอียดสื่อ ตรวจสอบ และเตรียมตัวอย่างให้ทดลอง');
  showGenerationDialog(parentJobId ? 'revise' : 'create');
  try {
    const queued = await api(`/api/local/v5/conversations/${encodeURIComponent(state.conversation.id)}/confirm`, { method: 'POST', body: JSON.stringify({ edited_draft: editedDraft, ...options, ...(parentJobId ? { parent_job_id: parentJobId } : {}), idempotency_key: crypto.randomUUID(), benchmark:benchmarkInput() }) });
    state.conversation = { ...state.conversation, ...options, draft: editedDraft, status: 'confirmed', confirmed_brief: queued.brief };
    renderChosenCards(state.conversation); renderBrief(editedDraft);
    state.job = queued.job; localStorage.setItem(JOB_KEY, state.job.id);
    state.job = (await runGeneration(state.job.id)).job;
    const job = await waitForJob(state.job.id, state.job, current => { state.job = current; renderBuildStatus(current); });
    state.job = job; renderBuildStatus(job); if (job.state === 'succeeded') { renderPreview(job); await refreshLibrary(); }
    await refreshTaskUsage();
    setBusy(false, job.state === 'succeeded' ? (parentJobId ? 'ปรับปรุงสื่อเดิมสำเร็จแล้ว · สื่อฉบับล่าสุดพร้อมทดลอง' : 'สื่อพร้อมทดลองแล้ว · อยากปรับอะไร พิมพ์คุยต่อได้เลย') : (parentJobId ? 'ปรับปรุงไม่สำเร็จ สื่อฉบับเดิมยังอยู่ในคลัง' : 'ตรวจสรุปและปรับแนวทางได้ แล้วลองสร้างใหม่'));
    if (job.state === 'succeeded') window.scrollTo(0,0);
  } catch (error) {
    const message = friendlyJobFailure(error.code);
    renderBuildStatus({ state: 'failed', error: { code: error.code } }, message);
    if (['revision_source_superseded', 'artifact_not_found'].includes(error.code)) await refreshLibrary();
    await refreshTaskUsage(); setBusy(false, message || 'การสร้างไม่สำเร็จ แก้แนวทางหรือส่งคำขอใหม่ได้');
  } finally {
    hideGenerationDialog();
  }
});

async function retryBuild() {
  if (!serviceReady || !state.job?.id || state.busy) return;
  const hasSpecification = Boolean(state.job.specification);
  setBusy(true, 'กำลังลองสร้างงานเดิมอีกครั้ง…'); renderBuildStatus(null, hasSpecification ? 'กำลังลองใหม่โดยใช้ Brief และ Specification ที่บันทึกไว้' : 'กำลังให้ AI วางโครงสร้างสื่อจาก Brief เดิมอีกครั้ง');
  showGenerationDialog('retry');
  try {
    const accepted = await runGeneration(state.job.id, 'retry');
    state.job = accepted.job || accepted; renderBuildStatus(state.job);
    const job = await waitForJob(state.job.id, state.job, current => { state.job = current; renderBuildStatus(current); });
    state.job = job; renderBuildStatus(job);
    if (job.state === 'succeeded') { renderPreview(job); await refreshLibrary(); }
    await refreshTaskUsage(); setBusy(false);
  } catch (error) {
    renderBuildStatus({ ...state.job, state: 'retryable_failed', error: { code: error.code } });
    await refreshTaskUsage(); setBusy(false);
  } finally {
    hideGenerationDialog();
  }
}

$('#review-brief').addEventListener('click', openBriefEditor);
$('#runtime-link').addEventListener('click', event => {
  event.preventDefault();
  if (state.previewJob?.id) void openPreviewInNewTab(state.previewJob.id, $('#result-summary'));
});
$('#share-create').addEventListener('click', () => void createShareLink());
$('#share-revoke').addEventListener('click', () => void revokeShareLink());
$('#share-copy').addEventListener('click', () => void copyShareLink());
window.addEventListener('message', async event => {
  const frame = $('#preview-frame');
  const data = event.data;
  const benchmark = state.previewJob?.benchmark;
  if (!state.isDeveloper || event.source !== frame.contentWindow || event.origin !== 'null'
    || !benchmark?.enabled || !data || data.channel !== 'classkru.runtime-benchmark.v1'
    || data.type !== 'runtime.completed' || data.job_id !== state.previewJob?.id
    || data.experiment_id !== benchmark.experiment_id
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(data.runtime_session_id || ''))
    || frame.dataset.benchmarkSession === data.runtime_session_id) return;
  const extra = data.extra && typeof data.extra === 'object' ? data.extra : {};
  const payload = {
    experiment_id: data.experiment_id, job_id: data.job_id, runtime_session_id: data.runtime_session_id,
    runtime_status: extra.runtime_status, fallback_status: extra.fallback_status,
    metrics: extra.metrics, errors: extra.errors
  };
  if (JSON.stringify(payload).length > 28000) return;
  frame.dataset.benchmarkSession = data.runtime_session_id;
  const status = $('#benchmark-runtime-status');
  status.hidden = false;
  status.textContent = 'Runtime วัดผลเสร็จ กำลังบันทึก…';
  try {
    await api(`/api/local/v5/jobs/${encodeURIComponent(data.job_id)}/benchmark-runtime`, { method:'POST', body:JSON.stringify(payload) });
    status.textContent = `Runtime: ${payload.runtime_status || 'unknown'} · เก็บผลแล้ว`;
  } catch (_) {
    status.textContent = 'วัด Runtime แล้ว แต่บันทึกข้อมูลไม่สำเร็จ';
  }
});
$('#library-open').addEventListener('click', openLibrary);
$('#library-close').addEventListener('click', closeLibrary);
$('#library-dialog').addEventListener('click', event => { if (event.target === $('#library-dialog')) closeLibrary(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#library-dialog').hidden) closeLibrary(); });
setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
loadMediaMode();
document.querySelectorAll('input[name="media-mode"]').forEach(input => input.addEventListener('change', () => {
  if (!input.checked) return;
  setMediaMode(input.value, true);
  if (input.value !== 'normal') return;
  $('#chosen-cards button[data-card-id="model_3d"]')?.setAttribute('aria-pressed','false');
  if (!state.conversation?.turns?.length && draftPhrases().has(modelPhrase)) {
    draftCards.get(modelPhrase).click();
  }
}));
$('#theme-toggle').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));
$('#brief-close').addEventListener('click', closeBriefEditor); $('#brief-cancel').addEventListener('click', closeBriefEditor);
$('#brief-dialog').addEventListener('click', event => { if (event.target === $('#brief-dialog')) closeBriefEditor(); });
$('#brief-media-type').addEventListener('change', event => {
  const requirement = $('#brief-media-type-requirement');
  if (!event.target.value) requirement.value = 'open';
  else if (requirement.value === 'open') requirement.value = 'preferred';
});
$('#brief-media-type-requirement').addEventListener('change', event => {
  if (event.target.value === 'open') $('#brief-media-type').value = '';
});
$('#retry-build').addEventListener('click', () => void retryBuild());
$('#home-button').addEventListener('click', () => showHome());
$('#home-brand').addEventListener('click', event => { event.preventDefault(); showHome(); });
$('#new-conversation').addEventListener('click', () => showHome(true));
$('#continue-last').addEventListener('click', () => void continueLast());
$('#think-button').addEventListener('click', () => {
  const input = $('#message-input');
  const draft = input.value.trim();
  if ($('.app-shell').dataset.view === 'session') {
    const request = 'ช่วยคิดต่อจากบทสนทนานี้ โดยเสนอแนวทางหรือกิจกรรมเพิ่มเติมที่สอดคล้องกับหัวข้อและเป้าหมายที่คุยกัน พร้อมตัวเลือกสั้น ๆ ให้ฉันเลือก';
    input.value = draft ? `${draft}\n\n${request}` : request;
    resizeMessageInput();
    $('#chat-form').requestSubmit();
    return;
  }
  void startIdeaDiscovery();
});
for (const [selector,key] of [['#learning-goal-select','learning_goal_id'],['#creative-approach-select','creative_approach_id']]) {
  $(selector).addEventListener('change', async event => {
    if (!state.conversation || state.busy) return;
    const value = event.target.value || null;
    setBusy(true, 'กำลังเปลี่ยนแนวทาง…');
    let status = '';
    try { const result = await api(`/api/local/v5/conversations/${encodeURIComponent(state.conversation.id)}/card-context`, {method:'POST',body:JSON.stringify({card_context:{[key]:value}})}); state.conversation = result.conversation; renderDirections(state.conversation.card_context); }
    catch (_) { renderDirections(state.conversation.card_context); status = 'เปลี่ยนแนวทางไม่สำเร็จ กรุณาลองอีกครั้ง'; }
    finally { setBusy(false, status); }
  });
}

$('#message-input').addEventListener('input', () => { updateMessageCount(); resizeMessageInput(); });
window.addEventListener('resize', resizeMessageInput);
resizeMessageInput();
document.addEventListener('click', event => {
  if (event.target.closest('[data-seed], #think-button')) { updateMessageCount(); resizeMessageInput(); }
});

async function initialize() {
  if (initialization) return initialization;
  initialization = (async () => {
      const { data:{ session } } = await getAuthClient().auth.getSession();
      if (!session?.access_token || !session.user?.id) {
        loadedUserId = null;
        setAccountStorageKeys(null);
        $('#app-shell').hidden = true;
        $('#auth-gate').hidden = false;
        $('#auth-message').textContent = '';
        $('#auth-status').textContent = '';
        return;
      }
      if (loadedUserId === session.user.id) return;
      if (loadedUserId && loadedUserId !== session.user.id) clearAccountView();
      loadedUserId = session.user.id;
      setAccountStorageKeys(session.user.id);
    if (linkedLessonContext) { localStorage.removeItem(CONVERSATION_KEY); localStorage.removeItem(JOB_KEY); }
    setDeveloperControls(false);
    serviceReady = false;
    $('#send-button').disabled = true;
    $('#think-button').disabled = true;
    loadMediaMode();
    $('#auth-gate').hidden = true;
    $('#app-shell').hidden = false;
    $('#send-button').disabled = false;
    try {
      const status = await api('/api/local/v5/status');
      await refreshDeveloperAccess();
        const registry = await api('/api/local/v5/cards');
        cardRegistry = registry.cards;
      studioCards = registry.studio_cards || [];
      checkCardSupport(draftPhrases());
      serviceReady = status.ready === true;
      $('#send-button').disabled = !serviceReady;
      $('#think-button').disabled = !serviceReady;
      void refreshMonthlyQuota();
      taskUsageEnabled = status.show_task_usage === true;
      await refreshLibrary();
      updateContinueButton();
      await refreshTaskUsage();
      if (linkedLessonContext) {
        $('#message-input').value = lessonContextMessage(linkedLessonContext);
        resizeMessageInput();
        $('#idea-discovery-notice').textContent = 'เชื่อมบริบทจากแผนการสอนแล้ว ตรวจข้อความและกดส่งเพื่อเริ่มสร้างสื่อได้เลย';
        $('#idea-discovery-notice').hidden = false;
      }
      if (status.ready !== true) {
        const missing = [];
        if (status.database_ready !== true) missing.push('ฐานข้อมูล V5');
        if (status.storage_ready !== true) missing.push('พื้นที่เก็บสื่อ');
        if (status.ai_configured !== true) missing.push('บริการ AI');
        $('#status-text').textContent = `Mini Lab V5 ยังเตรียมระบบไม่ครบ: ${missing.join(', ')} · กรุณาแจ้งผู้ดูแลระบบ`;
        $('#service-notice').textContent = $('#status-text').textContent;
        $('#service-notice').hidden = false;
        $('#send-button').disabled = true;
      } else {
        $('#service-notice').hidden = true;
      }
    } catch (error) {
      loadedUserId = null;
      serviceReady = false;
      $('#status-text').textContent = `เชื่อมต่อบริการ Mini Lab V5 ไม่สำเร็จ (${error.code || 'service_unavailable'})`;
      $('#service-notice').textContent = $('#status-text').textContent;
      $('#service-notice').hidden = false;
      $('#send-button').disabled = true;
      $('#think-button').disabled = true;
    }
  })().catch(error => {
    $('#auth-gate').hidden = false;
    $('#app-shell').hidden = true;
    $('#auth-message').textContent = 'ตรวจสอบบัญชีไม่สำเร็จ';
    $('#auth-status').textContent = error.code || 'authentication_unavailable';
    $('#auth-retry').hidden = false;
  }).finally(() => { initialization = null; });
  return initialization;
}
$('#auth-google').addEventListener('click', () => { void signInWithGoogle(); });
$('#logout-button').addEventListener('click', async () => {
  if (state.busy) return;
  const button = $('#logout-button');
  button.disabled = true;
  try {
    const { error } = await getAuthClient().auth.signOut({ scope: 'local' });
    if (error) throw error;
    const { data, error: sessionError } = await getAuthClient().auth.getSession();
    if (sessionError || data?.session) throw sessionError || new Error('sign_out_failed');
    clearAccountView();
    loadedUserId = null;
    setAccountStorageKeys(null);
    $('#app-shell').hidden = true;
    $('#auth-gate').hidden = false;
    $('#auth-message').textContent = '';
    $('#auth-status').textContent = 'ออกจากระบบ Studio แล้ว';
  } catch (_) {
    $('#service-notice').textContent = 'ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง';
    $('#service-notice').hidden = false;
  } finally { button.disabled = false; }
});
$('#auth-retry')?.addEventListener('click', () => { $('#auth-status').textContent = 'กำลังตรวจสอบบัญชี…'; void initialize(); });
window.addEventListener('focus', () => { if (loadedUserId) void refreshDeveloperAccess(); });
try {
  getAuthClient().auth.onAuthStateChange((_event, session) => {
    if (!session) {
      clearAccountView();
      loadedUserId = null;
      setAccountStorageKeys(null);
      $('#app-shell').hidden = true;
      $('#auth-gate').hidden = false;
      $('#auth-message').textContent = _event === 'SIGNED_OUT' ? 'เซสชันสิ้นสุดแล้ว กรุณาเข้าสู่ระบบอีกครั้ง' : '';
    } else {
      setTimeout(() => { void initialize(); }, 0);
    }
  });
} catch (_) { /* initialize() shows the authentication error in the gate */ }
setupStudio();
void initialize();

$('#review-open').addEventListener('click', () => {
  $('#review-feedback').textContent = '';
  $('#review-dialog').showModal();
  $('#review-message').focus();
});
$('#review-form').addEventListener('submit', async event => {
  event.preventDefault();
  const submit = $('#review-form button[type="submit"]');
  submit.disabled = true;
  $('#review-feedback').textContent = 'กำลังส่งรีวิว…';
  try {
    await api('/api/local/v5/reviews', {
      method: 'POST',
      body: JSON.stringify({ message: $('#review-message').value })
    });
    $('#review-message').value = '';
    $('#review-feedback').textContent = 'ขอบคุณ ส่งรีวิวเรียบร้อยแล้ว';
  } catch (error) {
    handleDeveloperAccessFailure(error);
    $('#review-feedback').textContent = error.code === 'review_invalid'
      ? 'กรุณาเขียนรีวิวไม่เกิน 6,000 ตัวอักษร'
      : 'ส่งไม่สำเร็จ กรุณาลองใหม่';
  } finally { submit.disabled = false; }
});
$('#reviews-open').addEventListener('click', async () => {
  if (!state.isDeveloper) return;
  const dialog = $('#reviews-dialog');
  const list = $('#reviews-list');
  dialog.showModal();
  list.textContent = 'กำลังโหลดรีวิว…';
  try {
    const data = await api('/api/local/v5/reviews');
    list.replaceChildren();
    for (const review of Array.isArray(data.reviews) ? data.reviews : []) {
      const item = document.createElement('details');
      const heading = document.createElement('summary');
      const message = document.createElement('p');
      const date = new Date(review.created_at);
      const dateLabel = Number.isFinite(date.getTime())
        ? new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium' }).format(date)
        : 'วันที่ไม่พร้อมใช้งาน';
      heading.textContent = `${dateLabel} · ${review.email || 'ไม่ระบุอีเมล'}`;
      message.textContent = String(review.message || '');
      item.append(heading, message);
      list.append(item);
    }
    if (!list.children.length) list.textContent = 'ยังไม่มีรีวิว';
  } catch (error) {
    handleDeveloperAccessFailure(error);
    list.textContent = 'โหลดรีวิวไม่สำเร็จ';
  }
});

function setupStudio() {
  const shell = $('#app-shell'), input = $('#message-input');
  const small = matchMedia('(max-width: 800px)');
  const expanded = value => {
    shell.classList.toggle('compact', !value);
    $('#menu').setAttribute('aria-expanded', String(value));
  };
  const layout = () => {
    const preview = !$('#result-panel').hidden;
    shell.classList.toggle('split',preview);
    expanded(!small.matches && !preview);
    $('#topic').textContent = state.conversation?.draft?.topic || 'ออกแบบสื่อการสอน';
    if (shell.dataset.view === 'landing') { mark(); if (loadedUserId && !shell.hidden) void refreshLibrary(); }
    else input.placeholder = 'พิมพ์สิ่งที่อยากเพิ่มหรือแก้ไข…';
  };
  $('#tools').append($('#brief-versions-open'),$('#model-settings-open'));
  $('.intro').append($('#revision-form'));
  $('#menu').onclick = () => expanded(shell.classList.contains('compact'));
  shell.addEventListener('click', e=>{
    if(small.matches && !e.target.closest('#menu')) expanded(false);
  });
  $('#fullscreen').onclick = () => $('#preview-frame').requestFullscreen().catch(()=>$('#runtime-link').click());
  const observer = new MutationObserver(layout);
  observer.observe(shell,{attributes:true,attributeFilter:['data-view']});
  observer.observe($('#result-panel'),{attributes:true,attributeFilter:['hidden']});
  small.addEventListener('change',layout);
  expanded(!small.matches);
  const promptOrder = [];
  let promptCursor = 0, previousPrompt = -1;
  const nextPrompt = () => {
    if (promptCursor >= promptOrder.length) {
      promptOrder.length = 0;
      for (let i = 0; i < LANDING_PROMPTS.length; i++) promptOrder.push(i);
      for (let i = promptOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [promptOrder[i], promptOrder[j]] = [promptOrder[j], promptOrder[i]];
      }
      if (promptOrder[0] === previousPrompt) {
        const j = 1 + Math.floor(Math.random() * (promptOrder.length - 1));
        [promptOrder[0], promptOrder[j]] = [promptOrder[j], promptOrder[0]];
      }
      promptCursor = 0;
    }
    previousPrompt = promptOrder[promptCursor++];
    return LANDING_PROMPTS[previousPrompt];
  };
  let prompt = nextPrompt(), k = 0;
  function type(){
    if(shell.dataset.view !== 'landing'||input.value||document.hidden) return setTimeout(type,400);
    input.placeholder = prompt.slice(0,++k)+'│';
    if(k>=prompt.length){
      k=0; prompt=nextPrompt();
      setTimeout(type,2600);
    }else setTimeout(type,85);
  }
  type();
  const art=[[[450,710,114],[620,721,121],[794,729,134],[980,733,134],[1153,729,119],[1324,722,114]],
    [[195,763,184],[412,762,176],[637,769,184],[871,773,195],[1107,769,248],[1348,758,167]]];
  const tabs=[...document.querySelectorAll('#tabs button')];
  const picks=$('#picks'), stripe=document.createElement('span');
  stripe.className='tab-ink';
  $('#tabs').append(stripe);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let active=-1, lastSwitch=-Infinity;
  function positionInk(){
    const tab=tabs[active];
    if(!tab?.offsetWidth)return;
    stripe.style.left=tab.offsetLeft+'px';
    stripe.style.width=tab.offsetWidth+'px';
  }
  new ResizeObserver(positionInk).observe($('#tabs'));
  document.fonts.ready.then(positionInk);
  const nextSheet=new Image();
  nextSheet.src='/assets/v5-landing/sketch1.png';
  function show(group){
    if(active===group)return;
    const initial=active===-1, now=performance.now();
    const animate=!reduced.matches && now-lastSwitch>340;
    if(!initial)lastSwitch=now;
    active=group;
    const oldLeft=stripe.offsetLeft, oldWidth=stripe.offsetWidth;
    stripe.getAnimations().forEach(a=>a.cancel());
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(group===i)));
    positionInk();
    if(animate && !initial)stripe.animate([{left:oldLeft+'px',width:oldWidth+'px'},
      {left:stripe.style.left,width:stripe.style.width}],{duration:240,easing:'ease-out'});
    picks.classList.remove('drawing','opening');
    $('#picks').replaceChildren(...studioLabels[group].map((label,i)=>{
      const b=document.createElement('button'), pic=document.createElement('i');
      const [x,y,w]=art[group][i],h=group?168:118;
      pic.style.cssText='background-image:url(/assets/v5-landing/sketch'+group+'.png);background-size:'+1586/w*100+'% auto;background-position:'+(x-w/2)/(1586-w)*100+'% '+(y-h/2)/(992-h)*100+'%;aspect-ratio:'+w+'/'+h+';width:'+w/h+'em';
      const caption=document.createElement('span');
      caption.textContent=label;
      b.style.setProperty('--step',i);
      b.append(pic,caption);

      const phrase=cardPhrase(group?'media_format':'learning_goal',label);
      b.dataset.phrase=phrase;
      b.onclick=()=>{
        if(state.busy)return;
        if(draftCards.has(phrase)){
          draftCards.get(phrase).click();
          return;
        }
        const symbol=document.createElement('button'), icon=pic.cloneNode(false);
        symbol.type='button';
        symbol.className=group?'format-symbol':'goal-symbol';
        symbol.title=label+' · กดเพื่อเอาออก';
        symbol.setAttribute('aria-label','เอาออก '+label);
        symbol.append(icon);
        symbol.onclick=()=>{
          if(state.busy)return;
          draftCards.delete(phrase);
          symbol.remove();
          mark();
        };
        draftCards.set(phrase,symbol);
        $('#card-symbols').append(symbol);
        mark();
        flyCard(pic,icon);
      };
      return b;
    }));
    mark();
    if(animate){
      void picks.offsetWidth;
      picks.classList.toggle('opening',initial);
      picks.classList.add('drawing');
    }
  }
  let auto3d=false;
  function mark(){
    if (state.conversation?.turns?.length) {auto3d=false;return;}
    const phrases=draftPhrases();
    input.required=!phrases.size;
    checkCardSupport(phrases);
    if(phrases.has(modelPhrase)){
      if(selectedMediaMode()!=='3d')auto3d=true;
      setMediaMode('3d');
    }else if(auto3d){
      loadMediaMode();
      auto3d=false;
    }
    for(const b of $('#picks').children)b.setAttribute('aria-pressed', String(phrases.has(b.dataset.phrase)));
  }

  tabs.forEach((tab,i)=>tab.onclick=()=>show(i));
  show(0);
}
