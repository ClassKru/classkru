'use strict';

const { UUID } = require('./task-store');
const ANALYTICS_TIMEOUT_MS = 1500;

function fail(code) { return Object.assign(new Error(code), { code }); }
function createCloudBenchmarkStore({ db, storage, teacherId } = {}) {
  if (!UUID.test(String(teacherId || ''))) throw fail('invalid_teacher_id');
  if (!db?.mutateRows || !db?.selectRows || !storage?.put || !storage?.get || !storage?.remove) throw fail('benchmark_storage_required');
  const owner = { teacher_id:`eq.${teacherId}` };
  const experimentFilters = experimentId => ({ ...owner, experiment_id:`eq.${experimentId}` });
  const promptPath = hash => `users/${teacherId}/mini-lab-v5/benchmark-prompts/${hash}.json`;
  const safeExperiment = value => {
    if (!UUID.test(String(value?.experiment_id || ''))) throw fail('benchmark_experiment_id_invalid');
    const categories = new Set(['Visual Benchmark','Geometry Benchmark','Animation Benchmark','Interaction Benchmark','Physics Benchmark','Performance Benchmark','Game Benchmark','Runtime Stress Test','Custom Test']);
    return {
      experiment_id:value.experiment_id, teacher_id:teacherId, conversation_id:value.conversation_id || null,
      job_id:value.job_id || null, media_id:value.media_id || null, revision_id:value.revision_id || null,
      parent_revision_id:value.parent_revision_id || null, experiment_group_id:value.experiment_group_id || value.experiment_id,
      attempt_number:Math.max(1, Number(value.attempt_number) || 1), creation_mode:value.creation_mode === 'revision' ? 'revision' : 'new',
      runtime_version:String(value.runtime_version || 'classkru-interactive-v5').slice(0,80),
      test_name:String(value.test_name || 'Runtime Benchmark').trim().slice(0,120),
      test_category:categories.has(value.test_category) ? value.test_category : 'Custom Test',
      experiment_status:String(value.experiment_status || 'queued').slice(0,40),
      created_at:value.created_at || new Date().toISOString(), completed_at:value.completed_at || null,
      capture_prompts:value.capture_prompts === true, metadata:value.metadata || {}
    };
  };
  return Object.freeze({
    async startExperiment(value) {
      const row=safeExperiment(value);
      try { await db.mutateRows('interactive_v5_benchmark_experiments','POST',{body:row,timeoutMs:ANALYTICS_TIMEOUT_MS}); }
      catch(error) {
        if (error?.code !== 'DATABASE_REQUEST_FAILED') throw error;
        const existing=await db.selectRows('interactive_v5_benchmark_experiments',{filters:experimentFilters(row.experiment_id),limit:1,timeoutMs:ANALYTICS_TIMEOUT_MS}).catch(()=>[]);
        if (!existing[0]) throw error;
      }
      return row;
    },
    async updateExperiment(experimentId, patch={}) {
      if (!UUID.test(String(experimentId || ''))) throw fail('benchmark_experiment_id_invalid');
      const allowed=['job_id','media_id','revision_id','parent_revision_id','attempt_number','experiment_status','completed_at','metadata'];
      const body={ updated_at:new Date().toISOString() };
      for(const key of allowed) if(Object.hasOwn(patch,key)) body[key]=patch[key];
      const artifact=patch.artifact_metadata&&typeof patch.artifact_metadata==='object'&&!Array.isArray(patch.artifact_metadata)?patch.artifact_metadata:null;
      if(artifact) body.metadata={...(patch.metadata&&typeof patch.metadata==='object'?patch.metadata:{}),artifact_metadata:{
        artifact_id:typeof artifact.artifact_id==='string'?artifact.artifact_id:null,
        artifact_storage_reference:typeof artifact.artifact_storage_reference==='string'?artifact.artifact_storage_reference:null,
        html_size_bytes:Number.isFinite(artifact.html_size_bytes)?artifact.html_size_bytes:null,
        javascript_size_bytes:Number.isFinite(artifact.javascript_size_bytes)?artifact.javascript_size_bytes:null,
        css_size_bytes:Number.isFinite(artifact.css_size_bytes)?artifact.css_size_bytes:null,
        line_count:Number.isFinite(artifact.line_count)?artifact.line_count:null,
        content_hash:typeof artifact.content_hash==='string'?artifact.content_hash.slice(0,64):null,
        declared_engine:typeof artifact.declared_engine==='string'?artifact.declared_engine.slice(0,60):null,
        detected_engine:typeof artifact.detected_engine==='string'?artifact.detected_engine.slice(0,60):null,
        external_dependency_count:Number.isFinite(artifact.external_dependency_count)?artifact.external_dependency_count:null,
        validation_status:typeof artifact.validation_status==='string'?artifact.validation_status.slice(0,40):'unknown',
        validation_errors:Array.isArray(artifact.validation_errors)?artifact.validation_errors.slice(0,30).map(value=>String(value).slice(0,300)):[],
        validator_version:typeof artifact.validator_version==='string'?artifact.validator_version.slice(0,80):null
      }};
      if(['error_code','current_stage','stage_started_at','generation_started_at'].some(key=>Object.hasOwn(patch,key))) {
        const metadata={...(body.metadata||patch.metadata||{})};
        for(const key of ['error_code','current_stage']) if(Object.hasOwn(patch,key)) metadata[key]=typeof patch[key]==='string'?patch[key].slice(0,100):null;
        for(const key of ['stage_started_at','generation_started_at']) if(Object.hasOwn(patch,key)) metadata[key]=typeof patch[key]==='string'?patch[key].slice(0,40):null;
        body.metadata=metadata;
      }
      const rows=await db.mutateRows('interactive_v5_benchmark_experiments','PATCH',{query:experimentFilters(experimentId),body,timeoutMs:ANALYTICS_TIMEOUT_MS});
      return rows?.[0]||null;
    },
    async addCallStart(experimentId, record={}) {
      const { prompt_payload:payload, ...safeRecord }=record;
      let promptStorageReference=null;
      if(payload && safeRecord.prompt_hash) {
        promptStorageReference=promptPath(safeRecord.prompt_hash);
        const stored=await storage.put(promptStorageReference,{ experiment_id:experimentId, content_hash:safeRecord.prompt_hash, payload },{timeoutMs:ANALYTICS_TIMEOUT_MS});
        if (!stored) {
          const existing=await storage.get(promptStorageReference,{timeoutMs:ANALYTICS_TIMEOUT_MS});
          if(!existing || existing.content_hash!==safeRecord.prompt_hash) throw fail('benchmark_prompt_store_failed');
        }
      }
      const row={ ...safeRecord, teacher_id:teacherId, experiment_id:experimentId, status:'started', prompt_storage_reference:promptStorageReference, created_at:new Date().toISOString(), updated_at:new Date().toISOString() };
      await db.mutateRows('interactive_v5_benchmark_calls','POST',{body:row,timeoutMs:ANALYTICS_TIMEOUT_MS});
      return row;
    },
    async finishCall(experimentId, record={}) {
      const { request_id:_id, prompt_payload:_payload, ...body }=record;
      if(!UUID.test(String(record.request_id || ''))) throw fail('benchmark_request_id_invalid');
      const rows=await db.mutateRows('interactive_v5_benchmark_calls','PATCH',{query:{...owner,experiment_id:`eq.${experimentId}`,request_id:`eq.${record.request_id}`},body:{...body,status:record.status||'finished',updated_at:new Date().toISOString()},timeoutMs:ANALYTICS_TIMEOUT_MS});
      return rows?.[0]||null;
    },
    async saveRuntimeSession(experimentId, record={}) {
      if(!UUID.test(String(record.runtime_session_id || ''))) throw fail('benchmark_runtime_session_id_invalid');
      const body={...record,teacher_id:teacherId,experiment_id:experimentId,updated_at:new Date().toISOString()};
      const rows=await db.mutateRows('interactive_v5_benchmark_runtime_sessions','POST',{query:{on_conflict:'experiment_id,runtime_session_id'},body,prefer:'resolution=merge-duplicates,return=representation',timeoutMs:ANALYTICS_TIMEOUT_MS});
      return rows?.[0]||null;
    },
    async loadPrompt(experimentId, hash) {
      if(!/^[a-f0-9]{64}$/i.test(String(hash||''))) return null;
      const value=await storage.get(promptPath(hash));
      return value?.content_hash===hash ? value.payload : null;
    },
    async deleteExperiment(experimentId) {
      if(!UUID.test(String(experimentId||''))) return false;
      const calls=await db.selectRows('interactive_v5_benchmark_calls',{select:'prompt_hash',filters:experimentFilters(experimentId),limit:2000});
      await db.mutateRows('interactive_v5_benchmark_experiments','DELETE',{query:experimentFilters(experimentId),body:{}});
      for(const hash of new Set(calls.map(call=>call.prompt_hash).filter(value=>/^[a-f0-9]{64}$/i.test(String(value||''))))) {
        const path=promptPath(hash);
        const references=await db.selectRows('interactive_v5_benchmark_calls',{select:'request_id',filters:{...owner,prompt_hash:`eq.${hash}`},limit:1});
        if(!references.length) await storage.remove(path);
      }
      return true;
    }
  });
}

function sanitizeEvaluation(input={}) {
  const scoreNames=['visual_quality','modeling_3d_quality','animation_quality','interaction_quality','ux_ui_quality','scientific_accuracy','runtime_stability','overall_quality'];
  const scores={};
  for(const key of scoreNames) {
    const value=input.scores?.[key];
    scores[key]=value===null || value==='na' || value==='not_applicable' ? null : Number.isInteger(value)&&value>=1&&value<=10 ? value : null;
  }
  const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
  return {
    scores, strengths:text(input.strengths,2000), issues:text(input.issues,2000), observed_errors:text(input.observed_errors,2000),
    improvements:text(input.improvements,2000), summary:text(input.summary,3000), passed:input.passed===true?true:input.passed===false?false:null
  };
}

module.exports={createCloudBenchmarkStore,sanitizeEvaluation};
