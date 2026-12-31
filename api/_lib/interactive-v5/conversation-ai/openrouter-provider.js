'use strict';

const { assistantResponseSchema, codedError } = require('./contracts');
const { beginProviderCall } = require('../benchmark-analytics/provider-call');

function createOpenRouterProvider({ fetchImpl = globalThis.fetch } = {}) {
  return Object.freeze({
    async respond({ config, request, benchmark }) {
      if (!config?.apiKey || !config?.modelId) throw codedError('conversation_ai_not_configured');
      const requestBody={
        model:config.modelId,
        ...(config.reasoningEffort?{reasoning:{effort:config.reasoningEffort}}:{}),
        messages:[{role:'system',content:request.systemPrompt},...request.messages],
        ...(!/^openai\/gpt-6-luna(?:-pro)?(?:[-:]|$)/.test(config.modelId)?{temperature:config.temperature}:{}),
        max_tokens:config.maxTokens,provider:{data_collection:'deny',require_parameters:true},
        response_format:{type:'json_schema',json_schema:{name:'classkru_confirmed_brief_draft',strict:true,schema:assistantResponseSchema}}
      };
      const finishCall=await beginProviderCall({benchmark,config,request,parameters:requestBody});
      let response;
      try {
        finishCall?.markRequestStarted();
        response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
            ...(config.siteUrl ? { 'HTTP-Referer': config.siteUrl } : {}),
            'X-Title': 'ClassKru Conversation AI',
            ...(request.quotaKey ? { 'X-ClassKru-Quota-Key': `${request.quotaKey}:inner:1` } : {})
          },
          signal: AbortSignal.timeout(config.timeoutMs),
          body: JSON.stringify(requestBody)
        });
      } catch (error) {
        if (String(error?.code).startsWith('monthly_')) { await finishCall?.({errorCode:error.code}); throw error; }
        const code=error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'conversation_ai_timeout' : 'conversation_ai_provider_unavailable';
        await finishCall?.({errorCode:code});
        throw codedError(code);
      }
      const payload = await response.json().catch(() => null);
      const responseReceivedAt=new Date().toISOString();
      if (!response.ok) {
        const code=response.status === 429 ? 'conversation_ai_rate_limited' : 'conversation_ai_provider_unavailable';
        await finishCall?.({response,payload,errorCode:code,responseReceivedAt});
        throw codedError(code);
      }
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') { await finishCall?.({response,payload,errorCode:'conversation_ai_invalid_response',responseReceivedAt}); throw codedError('conversation_ai_invalid_response'); }
      let data;
      try { data = JSON.parse(content); } catch (_) { await finishCall?.({response,payload,errorCode:'conversation_ai_invalid_response',responseReceivedAt}); throw codedError('conversation_ai_invalid_response'); }
      await finishCall?.({response,payload,finishReason:payload?.choices?.[0]?.finish_reason,nativeFinishReason:payload?.native_finish_reason,responseReceivedAt});
      return Object.freeze({ data, usage: payload.usage || null, finishReason: String(payload?.choices?.[0]?.finish_reason || 'unknown') });
    }
  });
}

module.exports = { createOpenRouterProvider };


