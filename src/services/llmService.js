const saasbackend = require('saasbackend');

async function ensureLlmProviders() {
  const GlobalSetting = saasbackend.models.GlobalSetting;

  let providersDoc = await GlobalSetting.findOne({ key: 'llm.providers' });
  if (!providersDoc) {
    providersDoc = new GlobalSetting({
      key: 'llm.providers',
      type: 'json',
      description: 'LLM providers configuration',
      value: JSON.stringify({}),
      public: false,
    });
    await providersDoc.save();
  }

  let providers = {};
  try {
    providers = JSON.parse(providersDoc.value || '{}');
  } catch (e) {
    providers = {};
  }

  const defaults = [
    {
      key: 'OpenRouter',
      label: 'OpenRouter',
      preset: 'openrouter',
      baseUrl: 'https://openrouter.ai/api',
      defaultModel: 'google/gemini-2.5-flash-lite',
      timeoutMs: 120000,
      apiKeyEnv: 'OPENROUTER_API_KEY',
    },
    {
      key: 'Perplexity',
      label: 'Perplexity',
      preset: 'openai',
      baseUrl: 'https://api.perplexity.ai',
      defaultModel: 'sonar',
      timeoutMs: 120000,
      apiKeyEnv: 'PERPLEXITY_API_KEY',
    },
  ];

  for (const p of defaults) {
    if (!providers[p.key]) {
      providers[p.key] = {
        label: p.label,
        preset: p.preset,
        baseUrl: p.baseUrl,
        defaultModel: p.defaultModel,
        enabled: true,
        timeoutMs: p.timeoutMs,
      };
    }
  }

  providersDoc.value = JSON.stringify(providers);
  await providersDoc.save();
}

async function callLlm({ providerKey, model, messages, promptKeyForAudit, apiKey, baseUrl }, options = {}) {
  try {
    if (saasbackend.services?.llm?.callAdhoc) {
      return await saasbackend.services.llm.callAdhoc(
        { providerKey, model, messages, promptKeyForAudit, apiKey, baseUrl },
        options
      );
    }
  } catch (err) {
    console.error('[llmService] callAdhoc failed, falling back to direct call:', err.message);
  }

  return await callDirectOpenRouter({ providerKey, model, messages, apiKey, baseUrl }, options);
}

async function callDirectOpenRouter({ providerKey, model, messages, apiKey: apiKeyOverride, baseUrl: baseUrlOverride }, options = {}) {
  const axios = require('axios');

  let apiKey = apiKeyOverride || '';
  let url = baseUrlOverride || '';

  if (!apiKey) {
    if (providerKey === 'OpenRouter') {
      apiKey = process.env.OPENROUTER_API_KEY || '';
    } else if (providerKey === 'Perplexity') {
      apiKey = process.env.PERPLEXITY_API_KEY || '';
    }
  }

  if (!apiKey) {
    throw new Error(`No API key for provider ${providerKey}`);
  }

  if (!url) {
    url = 'https://openrouter.ai/api/v1/chat/completions';
    if (providerKey === 'Perplexity') {
      url = 'https://api.perplexity.ai/chat/completions';
    }
  }

  const resp = await axios.post(url, {
    model,
    messages,
    max_tokens: options.max_tokens || 2000,
    temperature: options.temperature ?? 0.7,
  }, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    timeout: 120000,
  });

  const content = resp.data?.choices?.[0]?.message?.content || '';
  return { content, usage: resp.data?.usage, raw: resp.data };
}

function parseJsonLoose(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  let cleaned = raw;
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```[a-zA-Z]*\s*/m, '').replace(/```\s*$/m, '').trim();
  }

  const firstObj = cleaned.indexOf('{');
  const lastObj = cleaned.lastIndexOf('}');
  if (firstObj !== -1 && lastObj !== -1 && lastObj > firstObj) {
    cleaned = cleaned.slice(firstObj, lastObj + 1);
  }

  try {
    return JSON.parse(cleaned);
  } catch (e) {
    return null;
  }
}

module.exports = {
  ensureLlmProviders,
  callLlm,
  callDirectOpenRouter,
  parseJsonLoose,
};
