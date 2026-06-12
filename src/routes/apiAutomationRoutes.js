const express = require('express');
const router = express.Router();
const Blog = require('../models/Blog');
const AutomationRun = require('../models/AutomationRun');
const automationService = require('../services/automationService');
const schedulerService = require('../services/schedulerService');
const { requireAuth, loadUserOrg } = require('../middleware/authMiddleware');

router.use(requireAuth);
router.use(loadUserOrg);

router.get('/:blogId/config', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const config = await automationService.getOrCreateConfig(req.params.blogId, req.orgId);
    res.json({ config });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:blogId/config', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const config = await automationService.updateConfig(req.params.blogId, req.orgId, req.body);
    
    await schedulerService.rescheduleJob(req.params.blogId);

    res.json({ config });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:blogId/runs', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 30));
    const runs = await AutomationRun.find({ blogId: req.params.blogId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.json({ runs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:blogId/runs/:runId', async (req, res) => {
  try {
    const run = await AutomationRun.findOne({
      _id: req.params.runId,
      blogId: req.params.blogId,
      orgId: req.orgId,
    }).lean();

    if (!run) {
      return res.status(404).json({ error: 'Run not found' });
    }
    res.json({ run });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:blogId/run-now', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const run = await automationService.runAutomation({
      blogId: req.params.blogId,
      orgId: req.orgId,
      trigger: 'manual',
    });

    res.json({ run });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
