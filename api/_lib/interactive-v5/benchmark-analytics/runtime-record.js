'use strict';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES=new Set(['first_render_succeeded','runtime_execution_failed','runtime_initialization_timeout','unknown']);
function fail(code) { return Object.assign(new Error(code),{code}); }
function finite(value) { return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null; }
function safeErrorMessage(value) {
  return String(value||'runtime_error').slice(0,600)
    .replace(/https?:\/\/[^\s"'<>]+/gi,'[url]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email]')
    .replace(/\bBearer\s+[^\s]+/gi,'Bearer [redacted]')
    .replace(/\b(token|secret|api[_-]?key|cookie|authorization)=([^\s&;]+)/gi,'$1=[redacted]');
}
function sanitizeRuntimeSession(payload,{experimentId,jobId,revisionId=null}={}) {
  if(!UUID.test(String(experimentId||''))||!UUID.test(String(jobId||''))||payload?.experiment_id!==experimentId||payload?.job_id!==jobId||!UUID.test(String(payload?.runtime_session_id||''))) throw fail('benchmark_runtime_identity_invalid');
  const source=payload.metrics&&typeof payload.metrics==='object'?payload.metrics:{};
  const frameMetric=value=>value&&typeof value==='object'?{
    sample_count:Number.isInteger(value.sample_count)&&value.sample_count>=0?value.sample_count:null,
    average_fps:finite(value.average_fps),median_fps:finite(value.median_fps),
    frame_time_p95_ms:finite(value.frame_time_p95_ms),frame_time_max_ms:finite(value.frame_time_max_ms)
  }:{sample_count:null,average_fps:null,median_fps:null,frame_time_p95_ms:null,frame_time_max_ms:null};
  const errors=Array.isArray(payload.errors)?payload.errors.slice(0,20).map(item=>({kind:String(item?.kind||'runtime_error').slice(0,60),message:safeErrorMessage(item?.message),source_scope:item?.source_scope==='external_extension'?'external_extension':'runtime',at:typeof item?.at==='string'?item.at.slice(0,40):null})):[];
  const viewport=source.viewport&&Number.isInteger(source.viewport.width)&&Number.isInteger(source.viewport.height)?{width:Math.min(10000,source.viewport.width),height:Math.min(10000,source.viewport.height)}:{};
  const metricAvailability=source.metric_availability&&typeof source.metric_availability==='object'?{renderer_info:source.metric_availability.renderer_info===true,scene_info:source.metric_availability.scene_info===true,webgl:source.metric_availability.webgl===true,fps:source.metric_availability.fps===true}:{renderer_info:false,scene_info:false,webgl:false,fps:false};
  const started=typeof source.runtime_started_at==='string'&&Number.isFinite(Date.parse(source.runtime_started_at))?new Date(source.runtime_started_at).toISOString():null;
  return {
    runtime_session_id:payload.runtime_session_id,job_id:jobId,revision_id:revisionId,
    runtime_status:STATUSES.has(payload.runtime_status)?payload.runtime_status:'unknown',runtime_started_at:started,
    runtime_ready_time_ms:finite(source.runtime_ready_time_ms),first_render_time_ms:finite(source.first_render_time_ms),
    average_fps:finite(source.average_fps),median_fps:finite(source.median_fps),frame_time_p95_ms:finite(source.frame_time_p95_ms),frame_time_max_ms:finite(source.frame_time_max_ms),
    renderer_type:typeof source.renderer_type==='string'?source.renderer_type.slice(0,40):null,
    webgl_context_status:typeof source.webgl_context_status==='string'?source.webgl_context_status.slice(0,40):'not_observed',
    webgl_context_lost_count:Number.isInteger(source.webgl_context_lost_count)&&source.webgl_context_lost_count>=0?source.webgl_context_lost_count:null,
    draw_calls:finite(source.draw_calls),triangles:finite(source.triangles),points:finite(source.points),lines:finite(source.lines),
    geometry_count:finite(source.geometry_count),texture_count:finite(source.texture_count),scene_object_count:finite(source.scene_object_count),
    measurement_state:['idle','interaction'].includes(source.measurement_state)?source.measurement_state:null,
    measurement_duration_ms:finite(source.measurement_duration_ms),
    frame_metrics_by_state:{
      idle:frameMetric(source.frame_metrics_by_state?.idle),
      interaction:frameMetric(source.frame_metrics_by_state?.interaction)
    },
    viewport,device_pixel_ratio:finite(source.device_pixel_ratio),
    browser_info:typeof source.browser_info==='string'?source.browser_info.slice(0,300):null,metric_availability:metricAvailability,
    errors,fallback_status:typeof payload.fallback_status==='string'?payload.fallback_status.slice(0,40):'unknown',observed_at:new Date().toISOString()
  };
}
module.exports={UUID,safeErrorMessage,sanitizeRuntimeSession};
