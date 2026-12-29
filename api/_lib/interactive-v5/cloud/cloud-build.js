'use strict';

const crypto = require('node:crypto');
const { resolveCardIds } = require('../studio-cards');
const { classifyRevisionIntent } = require('../../revision-intent');
const { createExperimentIdentity, normalizeExperimentInput } = require('../benchmark-analytics/records');
const RETRYABLE = new Set(['conversation_ai_timeout','conversation_ai_rate_limited','conversation_ai_provider_unavailable','prompt_architect_timeout','prompt_architect_rate_limited','prompt_architect_provider_unavailable','prompt_architect_invalid_response','build_specification_invalid','html_builder_timeout','html_builder_rate_limited','html_builder_provider_unavailable','html_builder_invalid_response','artifact_response_invalid','artifact_validation_failed','monthly_quota_busy','monthly_quota_duplicate']);
const ARCHITECT_REASONS = new Set(['missing_content','empty_content','unsupported_content_type','invalid_json','truncated_output','parsed']);
const FINISH_REASONS = new Set(['stop','length','content_filter','tool_calls','error','unknown']);
function fail(code) { return Object.assign(new Error(code),{code}); }
function safeCode(error) { return typeof error?.code === 'string' && /^[a-z0-9_]+$/i.test(error.code) ? error.code.toLowerCase() : 'workflow_unknown_error'; }
function safeArchitectAttempts(error) {
  if (!Array.isArray(error?.attempts)) return null;
  return error.attempts.slice(-2).map(attempt => ({
    reason: ARCHITECT_REASONS.has(attempt?.reason) ? attempt.reason : 'unknown',
    finish_reason: FINISH_REASONS.has(attempt?.finish_reason) ? attempt.finish_reason : 'unknown'
  }));
}
function jobError(error, code) {
  const attempts = code === 'prompt_architect_invalid_response' ? safeArchitectAttempts(error) : null;
  return { code, retryable: RETRYABLE.has(code), ...(attempts ? { attempts } : {}) };
}

function createCloudBuild({store,conversationClient,architectClient,builderClient,artifactStore,lessonPlanMediaLinks=null,benchmarkStore=null,clock=()=>Date.now(),idFactory=crypto.randomUUID,leaseMs=300000}={}) {
  async function task(id) { const row=await store.get(id); if (!row) throw fail('conversation_not_found'); if(row.state.deletion_pending) throw fail('task_deletion_pending'); return row; }
  async function find(jobId) {
    const row=store.findByJobId ? await store.findByJobId(jobId) : (await store.list()).find(item=>(item.state.jobs||[]).some(job=>job.id===jobId));
    if (!row) throw fail('job_not_found');
    return {row,job:(row.state.jobs||[]).find(job=>job.id===jobId)};
  }
  const locked = row => Boolean(row.state.active_operation && row.state.active_operation.expires_at > clock());
  const replaceJob = (row,job,patch={}) => store.update(row.id,row.revision,{...row.state,...patch,jobs:(row.state.jobs||[]).map(item=>item.id===job.id?job:item)});
  async function linkLessonPlanMedia(row, job) {
    const context = row.state.conversation?.lesson_context;
    if (!lessonPlanMediaLinks || !context?.lessonPlanId || job.state !== 'succeeded' || !job.artifact_id) return;
    try {
      await lessonPlanMediaLinks.link({
        lessonPlanId: context.lessonPlanId,
        conversationId: row.id,
        jobId: job.id,
        artifactId: job.artifact_id,
        title: job.specification?.media?.title || job.brief?.learning?.topic || 'สื่อการเรียนรู้'
      });
    } catch (error) {
      // A failed relation write must not turn a successfully generated artifact into a failed job.
      console.error('Lesson plan media link failed:', error?.code || error?.message || 'unknown_error');
    }
  }
  function makeExperiment(input,options={}) { return {...createExperimentIdentity({input:normalizeExperimentInput(input),idFactory,...options}),enabled:true}; }
  function trackExperiment(experiment) { try { return benchmarkStore?.startExperiment(experiment).catch(()=>null); } catch (_) { return null; } }
  function updateExperiment(experiment) { try { return benchmarkStore?.updateExperiment(experiment.experiment_id,experiment).catch(()=>null); } catch (_) { return null; } }
  function benchmarkContext(metadata,stage,job) {
    if(!metadata?.enabled||!benchmarkStore) return null;
    return {enabled:true,experiment_id:metadata.experiment_id,job_id:job?.id||metadata.job_id,conversation_id:job?.conversation_id||metadata.conversation_id,
      stage,attempt_number:metadata.attempt_number||1,call_attempt_number:1,capture_prompts:metadata.capture_prompts===true,
      recordCallStart:record=>benchmarkStore.addCallStart(metadata.experiment_id,{...record,conversation_id:job?.conversation_id||metadata.conversation_id}),
      recordCallFinish:record=>benchmarkStore.finishCall(metadata.experiment_id,{...record,conversation_id:job?.conversation_id||metadata.conversation_id})};
  }
  async function execute(jobId) {
    let {row,job}=await find(jobId);
    if (row.state.deletion_pending) throw fail('task_deletion_pending');
    if (job.state==='succeeded') { await linkLessonPlanMedia(row,job); return job; }
    if (locked(row)) throw fail('conversation_request_in_progress');
    const operation={id:idFactory(),expires_at:clock()+leaseMs};
    row=await store.update(row.id,row.revision,{...row.state,active_operation:operation});
    try {
      job=(row.state.jobs||[]).find(item=>item.id===jobId);
      if (job.revision?.requires_architect && !job.revision.architecture_completed) {
        const parent=(row.state.jobs||[]).find(item=>item.id===job.revision.parent_job_id);
        if (!parent?.specification) throw fail('revision_parent_not_found');
        const startedAt=new Date(clock()).toISOString();
        job={...job,state:'architecting',error:null,failed_stage:null,...(job.benchmark?{benchmark:{...job.benchmark,experiment_status:'running',current_stage:'architect',stage_started_at:startedAt,generation_started_at:job.benchmark.generation_started_at||startedAt,completed_at:null}}:{})};
        row=await replaceJob(row,job);
        if(job.benchmark) void updateExperiment(job.benchmark);
        try {
          const result=await architectClient.reviseSpecification({confirmedBrief:job.brief,previousSpecification:parent.specification,instruction:job.revision.instruction,intent:job.revision.intent,quotaKey:`${job.id}:generation:${job.generation||1}:architect`,benchmark:benchmarkContext(job.benchmark,'architect',job)});
          job={...job,specification:result.specification,revision:{...job.revision,architecture_completed:true},state:'queued'};
          row=await replaceJob(row,job);
        } catch(error) {
          const code=safeCode(error); job={...job,state:RETRYABLE.has(code)?'retryable_failed':'failed',error:jobError(error,code),failed_stage:'architect',...(job.benchmark?{benchmark:{...job.benchmark,experiment_status:'failed',completed_at:new Date(clock()).toISOString(),error_code:code}}:{})};
          row=await replaceJob(row,job); if(job.benchmark) await updateExperiment(job.benchmark); return job;
        }
      } else if (!job.specification) {
        const startedAt=new Date(clock()).toISOString();
        job={...job,state:'architecting',error:null,failed_stage:null,...(job.benchmark?{benchmark:{...job.benchmark,experiment_status:'running',current_stage:'architect',stage_started_at:startedAt,generation_started_at:job.benchmark.generation_started_at||startedAt,completed_at:null}}:{})}; row=await replaceJob(row,job);
        if(job.benchmark) void updateExperiment(job.benchmark);
        try {
          const result=await architectClient.createSpecification({confirmedBrief:job.brief,quotaKey:`${job.id}:generation:${job.generation||1}:architect`,benchmark:benchmarkContext(job.benchmark,'architect',job)});
          job={...job,specification:result.specification,state:'queued'};
          row=await replaceJob(row,job);
        } catch(error) {
          const code=safeCode(error); job={...job,state:RETRYABLE.has(code)?'retryable_failed':'failed',error:jobError(error,code),failed_stage:'architect',...(job.benchmark?{benchmark:{...job.benchmark,experiment_status:'failed',completed_at:new Date(clock()).toISOString(),error_code:code}}:{})};
          row=await replaceJob(row,job); if(job.benchmark) await updateExperiment(job.benchmark); return job;
        }
      }
      const buildStartedAt=new Date(clock()).toISOString();
      job={...job,state:'building',error:null,failed_stage:null,...(job.benchmark?{benchmark:{...job.benchmark,experiment_status:'running',current_stage:'builder',stage_started_at:buildStartedAt,generation_started_at:job.benchmark.generation_started_at||buildStartedAt,completed_at:null}}:{})}; row=await replaceJob(row,job);
      if(job.benchmark) void updateExperiment(job.benchmark);
      try {
        const result=await builderClient.build({specification:job.specification,revision:job.revision||null,cardIds:job.brief?.design_context?.card_ids||[],quotaKey:`${job.id}:generation:${job.generation||1}:builder`,benchmark:benchmarkContext(job.benchmark,'builder',job)});
        job={...job,state:'succeeded',artifact_id:result.artifact_id,error:null,failed_stage:null,...(job.benchmark?{benchmark:{...job.benchmark,media_id:result.artifact_id,artifact_metadata:result.artifact_metadata||null,experiment_status:'generation_succeeded',current_stage:null,completed_at:new Date(clock()).toISOString()}}:{})};
        row=await replaceJob(row,job);
        await linkLessonPlanMedia(row,job);
        if(job.benchmark) await updateExperiment(job.benchmark);
        return job;
      } catch(error) {
        const code=safeCode(error); job={...job,state:RETRYABLE.has(code)?'retryable_failed':'failed',error:jobError(error,code),failed_stage:'builder',...(job.benchmark?{benchmark:{...job.benchmark,experiment_status:'failed',completed_at:new Date(clock()).toISOString(),error_code:code}}:{})};
        row=await replaceJob(row,job); if(job.benchmark) await updateExperiment(job.benchmark); return job;
      }
    } finally {
      try { await store.update(row.id,row.revision,{...row.state,active_operation:null}); } catch (_) {}
    }
  }
  async function queueRetry(jobId) {
    const {row,job}=await find(jobId);
    if(!RETRYABLE.has(job.error?.code)&&job.state!=='retryable_failed') throw fail('job_not_retryable');
    if(locked(row)) throw fail('conversation_request_in_progress');
    const queued={...job,generation:Number(job.generation||1)+1,state:'queued',error:null,...(job.benchmark?{benchmark:{...job.benchmark,attempt_number:job.benchmark.attempt_number+1,experiment_status:'queued',current_stage:null,generation_started_at:null,completed_at:null}}:{})};
    await replaceJob(row,queued);
    if(queued.benchmark) void updateExperiment(queued.benchmark);
    return queued;
  }
  return Object.freeze({
    async confirm({conversationId,editedDraft,parentJobId,idempotencyKey,cardIds,benchmarkEnabled=false,benchmark:benchmarkInput=null}) {
      if(typeof idempotencyKey!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(idempotencyKey)) throw fail('idempotency_key_invalid');
      const row=await task(conversationId); if(locked(row)) throw fail('conversation_request_in_progress');
      const existing=(row.state.jobs||[]).find(job=>job.idempotency_key===idempotencyKey);
      if(existing) return {job:existing,brief:existing.brief,created:false};
      const parent=parentJobId&&(row.state.jobs||[]).find(job=>job.id===parentJobId&&job.state==='succeeded');
      if(parentJobId&&!parent) throw fail('revision_parent_not_found');
      const selectedCardIds=cardIds===undefined?row.state.conversation.card_ids:resolveCardIds(cardIds);
      const sourceConversation={...row.state.conversation,...(selectedCardIds?.length?{card_ids:selectedCardIds}:cardIds!==undefined?{card_ids:[]}:{})};
      const confirmed=conversationClient.confirm({conversation:sourceConversation,editedDraft});
      if (selectedCardIds?.length) confirmed.brief.design_context={...(confirmed.brief.design_context||{}),card_ids:selectedCardIds};
      const revision=parent?{parent_job_id:parent.id,parent_artifact_id:parent.artifact_id,instruction:`ปรับสื่อจาก Brief ที่ยืนยันล่าสุด ${JSON.stringify({learning:confirmed.brief.learning,media_intent:confirmed.brief.media_intent,constraints:confirmed.brief.constraints})}`,intent:{category:'pedagogical',requires_architect:true},requires_architect:true}:null;
      const id=idFactory(), now=new Date(clock()).toISOString();
      const previous=row.state.conversation.benchmark||parent?.benchmark||null;
      const siblingJobs=(row.state.jobs||[]).filter(item=>item.benchmark?.experiment_group_id===(previous?.experiment_group_id||conversationId));
      const pending=previous?.enabled&&!previous.job_id?previous:null;
      let experiment=(benchmarkEnabled===true||Boolean(pending))?(pending||makeExperiment(benchmarkInput||previous,{groupId:previous?.experiment_group_id||parent?.benchmark?.experiment_group_id||conversationId,attemptNumber:siblingJobs.length+1,creationMode:parent?'revision':previous?.job_id?'revision':'new',parentRevisionId:parent?.id||previous?.job_id||null,conversationId,jobId:id,now})):null;
      if(experiment&&parent) experiment={...experiment,creation_mode:'revision',parent_revision_id:parent.id,revision_id:id};
      const benchmark=experiment?{...experiment,job_id:id,conversation_id:conversationId,revision_id:experiment.creation_mode==='revision'?id:null,experiment_status:'queued',completed_at:null,current_stage:null,generation_started_at:null}:null;
      const job={id,generation:1,conversation_id:conversationId,brief:confirmed.brief,state:'queued',specification:null,artifact_id:null,revision,idempotency_key:idempotencyKey,created_at:now,...(benchmark?{benchmark}:{})};
      const conversation=benchmark?{...confirmed.conversation,benchmark}:confirmed.conversation;
      await store.update(row.id,row.revision,{...row.state,conversation,jobs:[...(row.state.jobs||[]),job]});
      if(benchmark) { if(pending) await updateExperiment(benchmark); else await trackExperiment(benchmark); }
      return {job,brief:confirmed.brief,created:true};
    },
    async get(jobId) { return (await find(jobId)).job; },
    queueRetry,
    async retry(jobId) {
      await queueRetry(jobId);
      return execute(jobId);
    },
    async revise({parentJobId,instruction,idempotencyKey,confirmedScope=false,benchmarkEnabled=false,benchmark:benchmarkInput=null}) {
      const {row,job:parent}=await find(parentJobId); if(locked(row)) throw fail('conversation_request_in_progress');
      if(parent.state!=='succeeded'||!parent.artifact_id||!parent.specification) throw fail('revision_parent_not_found');
      if(typeof instruction!=='string'||!instruction.trim()||instruction.length>6000) throw fail('revision_instruction_invalid');
      if(typeof idempotencyKey!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(idempotencyKey)) throw fail('idempotency_key_invalid');
      const intent=classifyRevisionIntent(instruction);
      if(intent.requires_confirmation&&confirmedScope!==true) throw fail(intent.clarification_required?'revision_scope_confirmation_required':'revision_content_confirmation_required');
      const existing=(row.state.jobs||[]).find(job=>job.idempotency_key===idempotencyKey);
      if(existing) return {job:existing,created:false};
      const revision={parent_job_id:parent.id,parent_artifact_id:parent.artifact_id,instruction:instruction.trim(),intent,requires_architect:intent.requires_architect,confirmed_scope:confirmedScope===true};
      const siblings=(row.state.jobs||[]).filter(item=>item.benchmark?.experiment_group_id===(parent.benchmark?.experiment_group_id||row.id));
      const id=idFactory(),now=new Date(clock()).toISOString();
      const experiment=benchmarkEnabled===true?makeExperiment(benchmarkInput||parent.benchmark,{groupId:parent.benchmark?.experiment_group_id||row.id,attemptNumber:siblings.length+1,creationMode:'revision',parentRevisionId:parent.id,conversationId:parent.conversation_id||row.id,jobId:id,now}):null;
      const benchmark=experiment?{...experiment,job_id:id,revision_id:id,conversation_id:parent.conversation_id||row.id}:null;
      const job={id,generation:1,conversation_id:parent.conversation_id||row.id,brief:parent.brief,state:'queued',specification:intent.requires_architect?null:parent.specification,artifact_id:null,revision,idempotency_key:idempotencyKey,created_at:now,...(benchmark?{benchmark}:{})};
      await store.update(row.id,row.revision,{...row.state,jobs:[...(row.state.jobs||[]),job]});
      if(benchmark) await trackExperiment(benchmark);
      return {job,created:true};
    },
    async deleteTask(jobId) {
      let {row}=await find(jobId);
      if(locked(row)) throw fail('conversation_request_in_progress');
      const operation={id:idFactory(),expires_at:clock()+leaseMs};
      row=await store.update(row.id,row.revision,{...row.state,deletion_pending:true,active_operation:operation});
      const artifactIds=[...new Set((row.state.jobs||[]).map(job=>job.artifact_id).filter(Boolean))];
      try {
        for(const id of artifactIds) await artifactStore.deleteValidated(id);
        if(benchmarkStore?.deleteExperiment) {
          for(const experimentId of new Set((row.state.jobs||[]).map(job=>job.benchmark?.experiment_id).filter(Boolean))) {
            await benchmarkStore.deleteExperiment(experimentId).catch(()=>{});
          }
        }
        await store.delete(row.id,row.revision);
        return {deleted:true,conversation_id:row.id,deleted_artifact_ids:artifactIds,deleted_job_ids:(row.state.jobs||[]).map(job=>job.id)};
      } catch(error) {
        try { await store.update(row.id,row.revision,{...row.state,active_operation:null}); } catch (_) {}
        throw error;
      }
    },
    async preview(jobId) {
      const {row,job}=await find(jobId);
      if(row.state.deletion_pending) throw fail('task_deletion_pending');
      if(job.state!=='succeeded'||!job.artifact_id) throw fail('artifact_not_ready');
      const artifact=await artifactStore.getValidated(job.artifact_id);
      if(!artifact) throw fail('artifact_not_found');
      return artifact;
    },
    async library() {
      const rows=await store.list();
      return rows.map(row=>{
        if(row.state.deletion_pending) return null;
        const jobs=row.state.jobs||[];
        const latest=jobs.filter(job=>job.state==='succeeded').at(-1);
        if(latest) {
          const lessonContext = row.state.conversation?.lesson_context || {};
          const linkedPlan = lessonContext.lessonPlanId ? {
            lesson_plan_id: lessonContext.lessonPlanId,
            ...(lessonContext.planNumber ? { lesson_plan_number: lessonContext.planNumber } : {}),
            ...(lessonContext.title ? { lesson_plan_title: lessonContext.title } : {})
          } : {};
          return {type:'media',id:latest.id,job_id:latest.id,artifact_id:latest.artifact_id,conversation_id:latest.conversation_id||row.id,title:latest.specification?.media?.title||latest.brief?.learning?.topic||'สื่อการเรียนรู้',created_at:latest.created_at||row.updated_at,parent_job_id:latest.revision?.parent_job_id||null,...linkedPlan};
        }

        const conversation=row.state.conversation;
        if(!conversation) return null;
        const firstTeacherMessage=(conversation.turns||[]).find(turn=>turn.role==='teacher')?.content;
        const messageTitle=typeof firstTeacherMessage==='string' ? firstTeacherMessage.trim().replace(/\s+/g,' ') : '';
        const draftTitle=typeof conversation.draft?.topic==='string' ? conversation.draft.topic.trim() : '';
        const title=draftTitle||messageTitle.slice(0,90)||'บทสนทนาที่ยังไม่สร้างสื่อ';
        const lessonContext = conversation.lesson_context || {};
        const linkedPlan = lessonContext.lessonPlanId ? {
          lesson_plan_id: lessonContext.lessonPlanId,
          ...(lessonContext.planNumber ? { lesson_plan_number: lessonContext.planNumber } : {}),
          ...(lessonContext.title ? { lesson_plan_title: lessonContext.title } : {})
        } : {};
        return {type:'conversation',id:row.id,conversation_id:row.id,job_id:jobs.at(-1)?.id||null,title,created_at:conversation.created_at||row.created_at||row.updated_at,...linkedPlan};
      }).filter(Boolean);
    },
    async process(jobId) { return execute(jobId); }
  });
}
module.exports={RETRYABLE,createCloudBuild};

