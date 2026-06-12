const crypto = require('crypto');
const AutomationConfig = require('../models/AutomationConfig');
const AutomationRun = require('../models/AutomationRun');
const AutomationLock = require('../models/AutomationLock');
const BlogPost = require('../models/BlogPost');
const Blog = require('../models/Blog');
const blogService = require('./blogService');
const llmService = require('./llmService');

async function getOrCreateConfig(blogId, orgId) {
  let config = await AutomationConfig.findOne({ blogId });
  if (!config) {
    config = new AutomationConfig({ blogId, orgId });
    await config.save();
  }
  return config;
}

async function updateConfig(blogId, orgId, updates) {
  let config = await AutomationConfig.findOne({ blogId, orgId });
  if (!config) {
    config = new AutomationConfig({ blogId, orgId, ...updates });
  } else {
    Object.assign(config, updates);
  }
  await config.save();
  return config;
}

async function acquireLock(blogId, ttlMs = 15 * 60 * 1000) {
  const now = new Date();
  const ownerId = crypto.randomUUID();
  const lockedUntil = new Date(Date.now() + ttlMs);
  const key = `blog-${blogId}`;

  try {
    const doc = await AutomationLock.findOneAndUpdate(
      {
        key,
        $or: [
          { lockedUntil: { $lte: now } },
          { lockedUntil: { $exists: false } },
        ],
      },
      { $set: { key, lockedUntil, ownerId } },
      { upsert: true, new: true }
    );

    if (!doc || doc.ownerId !== ownerId) return null;
    return { key, ownerId };
  } catch (e) {
    return null;
  }
}

async function releaseLock(lock) {
  if (!lock?.key || !lock?.ownerId) return;
  await AutomationLock.deleteOne({ key: lock.key, ownerId: lock.ownerId }).catch(() => {});
}

async function shouldSkipRun(blogId, runsPerDayLimit) {
  if (!runsPerDayLimit || runsPerDayLimit <= 0) return false;

  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date();
  end.setUTCHours(23, 59, 59, 999);

  const count = await AutomationRun.countDocuments({
    blogId,
    trigger: 'scheduled',
    createdAt: { $gte: start, $lte: end },
    status: { $ne: 'skipped' },
  });

  return count >= runsPerDayLimit;
}

function pickWeightedTopic(topics) {
  const list = Array.isArray(topics) ? topics : [];
  const usable = list
    .map(t => ({
      key: String(t?.key || '').trim(),
      label: String(t?.label || t?.key || '').trim(),
      weight: Math.max(0, Number(t?.weight || 0) || 0),
      keywords: Array.isArray(t?.keywords) ? t.keywords : [],
    }))
    .filter(t => t.key && t.weight > 0);

  if (!usable.length) return { key: 'general', label: 'General', weight: 1 };

  const total = usable.reduce((acc, t) => acc + t.weight, 0);
  let r = Math.random() * total;
  for (const t of usable) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return usable[usable.length - 1];
}

async function runAutomation({ blogId, orgId, trigger }) {
  const config = await getOrCreateConfig(blogId, orgId);
  const blog = await Blog.findById(blogId);

  if (!config.enabled) {
    const run = new AutomationRun({
      orgId,
      blogId,
      trigger,
      status: 'skipped',
      configSnapshot: config.toObject(),
      error: 'Automation is disabled',
    });
    await run.save();
    return run;
  }

  if (trigger === 'scheduled') {
    const skip = await shouldSkipRun(blogId, config.runsPerDayLimit);
    if (skip) {
      const run = new AutomationRun({
        orgId,
        blogId,
        trigger,
        status: 'skipped',
        configSnapshot: config.toObject(),
        error: 'Daily run limit reached',
      });
      await run.save();
      return run;
    }
  }

  const lock = await acquireLock(blogId);
  if (!lock) {
    const run = new AutomationRun({
      orgId,
      blogId,
      trigger,
      status: 'skipped',
      configSnapshot: config.toObject(),
      error: 'Another run is in progress',
    });
    await run.save();
    return run;
  }

  const run = new AutomationRun({
    orgId,
    blogId,
    trigger,
    status: 'running',
    startedAt: new Date(),
    configSnapshot: config.toObject(),
    steps: [],
    results: {},
  });
  await run.save();

  try {
    await llmService.ensureLlmProviders();

    const topic = pickWeightedTopic(config.topics);
    run.topic = { key: topic.key, label: topic.label };
    run.steps.push({ step: 'topic', at: new Date().toISOString(), topic });

    const ideaResult = await llmService.callLlm({
      providerKey: config.generation.providerKey,
      model: config.generation.model,
      apiKey: config.generation.apiKey,
      baseUrl: config.generation.baseUrl,
      messages: [
        { role: 'system', content: 'Return ONLY valid JSON. You are creating a blog post idea.' },
        {
          role: 'user',
          content: `Given the theme "${topic.label}", propose a specific article angle and research query for the blog "${blog?.name || 'Blog'}".
Return JSON: { "angle": "...", "searchQuery": "...", "audience": "..." }`,
        },
      ],
      promptKeyForAudit: 'superblog.idea',
    }, { temperature: 0.6, max_tokens: 500 });

    const idea = llmService.parseJsonLoose(ideaResult.content) || {
      angle: `Insights about ${topic.label}`,
      searchQuery: `${topic.label} best practices tips`,
      audience: 'general readers',
    };
    run.steps.push({ step: 'idea', at: new Date().toISOString(), idea });

    let research = { summary: '', keyPoints: [], sources: [] };
    if (config.research?.enabled !== false) {
      try {
        const researchResult = await llmService.callLlm({
          providerKey: config.research.providerKey,
          model: config.research.model,
          apiKey: config.research.apiKey,
          baseUrl: config.research.baseUrl,
          messages: [
            { role: 'system', content: 'Return ONLY valid JSON with research results.' },
            {
              role: 'user',
              content: `Research: ${idea.searchQuery}
Return JSON: { "summary": "...", "keyPoints": ["..."], "sources": [{"title":"...", "url":"...", "snippet":"..."}] }`,
            },
          ],
          promptKeyForAudit: 'superblog.research',
        }, { temperature: config.research.temperature, max_tokens: config.research.maxTokens });

        research = llmService.parseJsonLoose(researchResult.content) || research;
      } catch (e) {
        run.steps.push({ step: 'research_error', at: new Date().toISOString(), error: e.message });
      }
      run.steps.push({ step: 'research', at: new Date().toISOString(), research });
    } else {
      run.steps.push({ step: 'research', at: new Date().toISOString(), skipped: true });
    }

    const styleGuide = blog?.styleGuide || 'Write clear, concise, and engaging content.';
    const citationsEnabled = config.citations?.enabled;

    const researchContext = config.research?.enabled !== false
      ? `Research context:
- Angle: ${idea.angle}
- Audience: ${idea.audience}
- Summary: ${research.summary}
- Key points: ${JSON.stringify(research.keyPoints)}
- Sources: ${JSON.stringify(research.sources)}`
      : `Write a blog post on this topic.
- Angle: ${idea.angle}
- Audience: ${idea.audience}`;

    const postPrompt = `Write a complete blog post.
Return JSON: { "title": "...", "excerpt": "...", "category": "...", "tags": ["..."], "seoTitle": "...", "seoDescription": "...", "markdown": "..." }

Style guide: ${styleGuide}
${citationsEnabled && config.research?.enabled !== false ? 'Include a Sources section at the end with bullet links.' : ''}

${researchContext}`;

    const postResult = await llmService.callLlm({
      providerKey: config.generation.providerKey,
      model: config.generation.model,
      apiKey: config.generation.apiKey,
      baseUrl: config.generation.baseUrl,
      messages: [
        { role: 'system', content: 'Return ONLY valid JSON (no markdown fences).' },
        { role: 'user', content: postPrompt },
      ],
      promptKeyForAudit: 'superblog.generate_post',
    }, { temperature: config.generation.temperature, max_tokens: config.generation.maxTokens });

    let postJson = llmService.parseJsonLoose(postResult.content);

    if (!postJson || !postJson.markdown || !postJson.title) {
      const repairResult = await llmService.callLlm({
        providerKey: config.generation.providerKey,
        model: config.generation.model,
        apiKey: config.generation.apiKey,
        baseUrl: config.generation.baseUrl,
        messages: [
          { role: 'system', content: 'Convert the following into valid JSON with keys: title, excerpt, category, tags, seoTitle, seoDescription, markdown.' },
          { role: 'user', content: postResult.content },
        ],
        promptKeyForAudit: 'superblog.repair_json',
      }, { temperature: 0.2, max_tokens: 1500 });

      postJson = llmService.parseJsonLoose(repairResult.content);

      if (!postJson || !postJson.markdown) {
        throw new Error('Failed to generate valid post JSON');
      }
    }

    run.steps.push({ step: 'generation', at: new Date().toISOString(), title: postJson.title });

    if (config.dryRun) {
      run.status = 'succeeded';
      run.finishedAt = new Date();
      run.results = { dryRun: true, title: postJson.title };
      await run.save();
      await releaseLock(lock);
      return run;
    }

    const post = await blogService.createPost({
      orgId,
      blogId,
      title: postJson.title,
      markdown: postJson.markdown,
      excerpt: postJson.excerpt,
      category: postJson.category,
      tags: Array.isArray(postJson.tags) ? postJson.tags : [],
      authorName: blog?.name || 'Superblog',
      seoTitle: postJson.seoTitle,
      seoDescription: postJson.seoDescription,
    });

    post.automationRunId = run._id;
    await post.save();

    run.status = 'succeeded';
    run.finishedAt = new Date();
    run.results = {
      postId: post._id.toString(),
      slug: post.slug,
      title: post.title,
    };
    await run.save();
    await releaseLock(lock);
    return run;

  } catch (err) {
    run.status = 'failed';
    run.finishedAt = new Date();
    run.error = err.message || 'Unknown error';
    run.steps.push({ step: 'error', at: new Date().toISOString(), error: run.error });
    await run.save();
    await releaseLock(lock);
    return run;
  }
}

module.exports = {
  getOrCreateConfig,
  updateConfig,
  acquireLock,
  releaseLock,
  shouldSkipRun,
  pickWeightedTopic,
  runAutomation,
};
