const cron = require('node-cron');
const AutomationConfig = require('../models/AutomationConfig');
const Blog = require('../models/Blog');
const automationService = require('./automationService');

const scheduledTasks = new Map();

async function initScheduler() {
  console.log('[scheduler] Initializing...');

  const configs = await AutomationConfig.find({
    enabled: true,
    scheduleEnabled: true,
  }).lean();

  for (const config of configs) {
    await scheduleJob(config.blogId.toString(), config);
  }

  console.log(`[scheduler] Initialized ${scheduledTasks.size} scheduled blogs`);
}

async function scheduleJob(blogId, config = null) {
  cancelJob(blogId);

  if (!config) {
    config = await AutomationConfig.findOne({ blogId }).lean();
  }

  if (!config || !config.enabled || !config.scheduleEnabled) {
    return;
  }

  const cronExpr = String(config.cron || '').trim();
  if (!cronExpr || !cron.validate(cronExpr)) {
    console.warn(`[scheduler] Invalid cron for blog ${blogId}: "${cronExpr}"`);
    return;
  }

  const blog = await Blog.findById(blogId).lean();
  const orgId = blog?.orgId?.toString() || config.orgId?.toString();

  if (!orgId) {
    console.warn(`[scheduler] No orgId for blog ${blogId}`);
    return;
  }

  const task = cron.schedule(
    cronExpr,
    async () => {
      console.log(`[scheduler] Running automation for blog ${blogId}`);
      try {
        await automationService.runAutomation({
          blogId,
          orgId,
          trigger: 'scheduled',
        });
      } catch (err) {
        console.error(`[scheduler] Run failed for blog ${blogId}:`, err.message);
      }
    },
    { timezone: config.timezone || 'UTC' }
  );

  scheduledTasks.set(blogId, task);
  console.log(`[scheduler] Scheduled blog ${blogId} with cron "${cronExpr}"`);
}

function cancelJob(blogId) {
  const existing = scheduledTasks.get(blogId);
  if (existing) {
    existing.stop();
    scheduledTasks.delete(blogId);
  }
}

async function rescheduleJob(blogId) {
  await scheduleJob(blogId);
}

function getScheduledBlogs() {
  return Array.from(scheduledTasks.keys());
}

module.exports = {
  initScheduler,
  scheduleJob,
  cancelJob,
  rescheduleJob,
  getScheduledBlogs,
};
