const express = require('express');
const router = express.Router({ mergeParams: true });
const Blog = require('../models/Blog');
const BlogPage = require('../models/BlogPage');
const pageService = require('../services/pageService');
const { requireAuth, loadUserOrg } = require('../middleware/authMiddleware');

router.use(requireAuth);
router.use(loadUserOrg);

router.get('/', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const pages = await BlogPage.find({ blogId: req.params.blogId })
      .sort({ order: 1, createdAt: -1 })
      .lean();

    res.json({ pages });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const { title, markdown, slug, seoTitle, seoDescription, order, showInNav, navLabel } = req.body;
    if (!title) {
      return res.status(400).json({ error: 'title is required' });
    }

    const page = await pageService.createPage({
      orgId: req.orgId,
      blogId: req.params.blogId,
      title,
      markdown,
      slug,
      seoTitle,
      seoDescription,
      order,
      showInNav,
      navLabel,
    });

    res.status(201).json({ page });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:pageId', async (req, res) => {
  try {
    const page = await BlogPage.findOne({
      _id: req.params.pageId,
      blogId: req.params.blogId,
      orgId: req.orgId,
    }).lean();

    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }
    res.json({ page });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:pageId', async (req, res) => {
  try {
    const page = await pageService.updatePage(req.params.pageId, req.orgId, req.body);
    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }
    res.json({ page });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:pageId/publish', async (req, res) => {
  try {
    const page = await pageService.publishPage(req.params.pageId, req.orgId);
    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }
    res.json({ page });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:pageId/unpublish', async (req, res) => {
  try {
    const page = await pageService.unpublishPage(req.params.pageId, req.orgId);
    if (!page) {
      return res.status(404).json({ error: 'Page not found' });
    }
    res.json({ page });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:pageId', async (req, res) => {
  try {
    const deleted = await pageService.deletePage(req.params.pageId, req.orgId);
    if (!deleted) {
      return res.status(404).json({ error: 'Page not found' });
    }
    res.json({ message: 'Page deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
