'use strict';

// Generated media stays offline. V5 permits only validated same-origin engine assets.
const RUNTIME_CSP = "default-src 'none'; script-src 'unsafe-inline' 'self' 'wasm-unsafe-eval'; style-src 'unsafe-inline' 'self'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-scripts";
const { createRuntimeInstrumentationScript } = require('../benchmark-analytics/runtime-instrumentation');
const RUNTIME_DIAGNOSTICS_SCRIPT = `<script data-v5-runtime-diagnostics>
(() => {
  const messages = {
    script_error: 'สคริปต์สื่อเกิดข้อผิดพลาด',
    module_load_error: 'โหลดโมดูลสามมิติไม่สำเร็จ',
    async_error: 'การเริ่มสื่อไม่สำเร็จ',
    security_policy_blocked: 'เบราว์เซอร์บล็อกทรัพยากรของสื่อ',
    webgl_context_unavailable: 'เบราว์เซอร์สร้างฉากสามมิติไม่ได้'
  };
  function isExternalExtensionError(message, source) {
    const details = String(message || '') + ' ' + String(source || '');
    return /(?:chrome|moz|safari)-extension:\\/\\//i.test(details) || /failed to connect to metamask/i.test(details);
  }
  let panel;
  function report(code) {
    document.documentElement.dataset.v5RuntimeDiagnostic = code;
    const show = () => {
      if (!document.body) return;
      if (!panel) {
        panel = document.createElement('div');
        panel.setAttribute('role', 'alert');
        panel.setAttribute('aria-live', 'assertive');
        panel.setAttribute('data-v5-runtime-diagnostic-panel', 'true');
        panel.style.cssText = 'position:fixed;z-index:2147483647;left:12px;right:12px;bottom:12px;padding:10px 14px;border-radius:8px;background:#7f1d1d;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px #0005;pointer-events:none';
        document.body.appendChild(panel);
      }
      panel.textContent = 'Mini Lab V5: ' + (messages[code] || 'เกิดข้อผิดพลาดใน Preview') + ' (' + code + ')';
    };
    if (document.body) show();
    else document.addEventListener('DOMContentLoaded', show, { once: true });
  }
  window.addEventListener('error', event => {
    if (isExternalExtensionError(event && event.message, event && event.filename)) return;
    if (event.target && event.target !== window && String(event.target.tagName).toLowerCase() === 'script') report('module_load_error');
    else if (event instanceof ErrorEvent) report('script_error');
  }, true);
  window.addEventListener('unhandledrejection', event => {
    const reason = event && event.reason;
    if (isExternalExtensionError(reason && reason.message || reason, reason && reason.stack)) return;
    report('async_error');
  });
  window.addEventListener('securitypolicyviolation', () => report('security_policy_blocked'));
  const canvasPrototype = window.HTMLCanvasElement && window.HTMLCanvasElement.prototype;
  if (canvasPrototype && typeof canvasPrototype.getContext === 'function') {
    const originalGetContext = canvasPrototype.getContext;
    canvasPrototype.getContext = function (type, ...args) {
      if (!/^webgl2?$|^experimental-webgl$/i.test(String(type))) return originalGetContext.call(this, type, ...args);
      try {
        const context = originalGetContext.call(this, type, ...args);
        if (!context) report('webgl_context_unavailable');
        return context;
      } catch (error) {
        report('webgl_context_unavailable');
        throw error;
      }
    };
  }
})();
</script>`;

function instrumentRuntimeHtml(html, benchmark = null) {
  const source = typeof html === 'string' ? html : '';
  if (!source) return source;
  const benchmarkScript=benchmark?.enabled?createRuntimeInstrumentationScript({experimentId:benchmark.experiment_id,jobId:benchmark.job_id,revisionId:benchmark.revision_id||null}):'';
  if (source.includes('data-v5-runtime-diagnostics')) return benchmarkScript&&!source.includes('classkru.runtime-benchmark.v1')?source.replace('</head>',`${benchmarkScript}</head>`):source;
  const insertionPoints = [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /<body\b[^>]*>/i, /<!doctype[^>]*>/i];
  for (const pattern of insertionPoints) {
    const match = pattern.exec(source);
    if (match) {
      const index = match.index + match[0].length;
      return `${source.slice(0, index)}${RUNTIME_DIAGNOSTICS_SCRIPT}${benchmarkScript}${source.slice(index)}`;
    }
  }
  return `${RUNTIME_DIAGNOSTICS_SCRIPT}${benchmarkScript}${source}`;
}

function runtimeCspForHost(hostHeader, policy = RUNTIME_CSP) {
  const hostname = String(hostHeader || '').split(':')[0].replace(/\.$/, '').toLowerCase();
  const isClassKruHost = hostname === 'classkru.com' || hostname === 'www.classkru.com';
  const isClassKruVercelDeployment = /^classkru-[a-z0-9-]+\.vercel\.app$/.test(hostname);
  if (!isClassKruHost && !isClassKruVercelDeployment) return policy;
  return policy.replace("script-src 'unsafe-inline' 'self'", `script-src 'unsafe-inline' 'self' https://${hostname}`);
}
function runtimeCspForEngines(engineIds = [], policy = RUNTIME_CSP) {
  if (!Array.isArray(engineIds)) return policy;
  let result = policy;
  if (engineIds.includes('cesium')) result = result.replace("'wasm-unsafe-eval'", "'wasm-unsafe-eval' 'unsafe-eval'");
  // Rapier's pinned browser package loads its local WASM sibling with fetch().
  if (engineIds.includes('rapier')) result = result.replace("connect-src 'none'", "connect-src 'self'");
  return result;
}
function createRuntimePreviewService({ artifactStore, runtimeBasePath = '/runtime/preview' } = {}) {
  if (!artifactStore || typeof artifactStore.getValidated !== 'function') throw new TypeError('validated_artifact_store_required');
  return Object.freeze({
    previewUrl(artifactId) { return `${runtimeBasePath}/${encodeURIComponent(String(artifactId))}`; },
    async loadPreview(artifactId, benchmark = null) {
      const artifact = await artifactStore.getValidated(artifactId);
      if (!artifact) return null;
      return Object.freeze({ artifact_id: artifact.id, html: instrumentRuntimeHtml(artifact.html,benchmark), content_security_policy: runtimeCspForEngines(artifact.engine_ids || []), iframe_sandbox: 'allow-scripts' });
    }
  });
}
module.exports = { RUNTIME_CSP, RUNTIME_DIAGNOSTICS_SCRIPT, instrumentRuntimeHtml, runtimeCspForHost, runtimeCspForEngines, createRuntimePreviewService };



