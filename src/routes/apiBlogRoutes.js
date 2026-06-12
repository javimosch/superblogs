const express = require('express');
const router = express.Router();
const Blog = require('../models/Blog');
const BlogPost = require('../models/BlogPost');
const blogService = require('../services/blogService');
const { requireAuth, loadUserOrg } = require('../middleware/authMiddleware');

router.use(requireAuth);
router.use(loadUserOrg);

router.get('/', async (req, res) => {
  try {
    if (!req.orgId) {
      return res.json({ blogs: [] });
    }
    const blogs = await Blog.find({ orgId: req.orgId }).sort({ createdAt: -1 }).lean();
    res.json({ blogs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    if (!req.orgId) {
      return res.status(400).json({ error: 'No organization found. Create or join an org first.' });
    }
    const { name, description, slug } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }
    const blog = await blogService.createBlog({ orgId: req.orgId, name, description, slug });
    res.status(201).json({ blog });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:blogId', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId }).lean();
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }
    res.json({ blog });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:blogId', async (req, res) => {
  try {
    const blog = await blogService.updateBlog(req.params.blogId, req.orgId, req.body);
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }
    res.json({ blog });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:blogId', async (req, res) => {
  try {
    const blog = await Blog.findOneAndDelete({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }
    await BlogPost.deleteMany({ blogId: req.params.blogId });
    // Clean up hotify entries (async, don't block response)
    const { removeHotifyApp } = require('../services/hotifyClient');
    if (blog.customDomain) removeHotifyApp(blog.customDomain).catch(() => {});
    if (blog.providedDomain) removeHotifyApp(blog.providedDomain).catch(() => {});
    res.json({ message: 'Blog deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:blogId/domain', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const { domainType, customDomain } = req.body;
    const oldCustom = blog.customDomain;
    const oldProvided = blog.providedDomain;

    if (!domainType || domainType === 'none') {
      // Clear all domains
      blog.domainType = 'none';
      blog.customDomain = null;
      blog.providedDomain = null;
      blog.domainStatus = 'none';
      blog.domainVerifiedAt = null;
      // Clean up hotify entries (async)
      const { removeHotifyApp } = require('../services/hotifyClient');
      if (oldCustom) removeHotifyApp(oldCustom).catch(() => {});
      if (oldProvided) removeHotifyApp(oldProvided).catch(() => {});
    } else if (domainType === 'provided') {
      // Use free {slug}.{BASE_DOMAIN} subdomain
      const { BASE_DOMAIN, isReservedSubdomain } = require('../config/reservedDomains');
      if (isReservedSubdomain(blog.slug)) {
        return res.status(400).json({ error: 'This blog slug is reserved and cannot be used for a provided domain.' });
      }
      const newProvided = `${blog.slug}.${BASE_DOMAIN}`;
      const existing = await Blog.findOne({ providedDomain: newProvided, _id: { $ne: blog._id } });
      if (existing) {
        return res.status(409).json({ error: 'Provided domain already in use by another blog' });
      }
      blog.domainType = 'provided';
      blog.providedDomain = newProvided;
      blog.customDomain = null;
      blog.domainStatus = 'active';
      blog.domainVerifiedAt = new Date();
      // Clean up old custom domain if switching
      if (oldCustom) {
        const { removeHotifyApp } = require('../services/hotifyClient');
        removeHotifyApp(oldCustom).catch(() => {});
      }
    } else if (domainType === 'custom') {
      // Use user's own domain
      if (!customDomain) {
        return res.status(400).json({ error: 'customDomain is required for custom domain type' });
      }
      const cleanDomain = customDomain.toLowerCase().trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const existing = await Blog.findOne({ customDomain: cleanDomain, _id: { $ne: blog._id } });
      if (existing) {
        return res.status(409).json({ error: 'Domain already in use by another blog' });
      }
      blog.domainType = 'custom';
      blog.customDomain = cleanDomain;
      blog.providedDomain = null;
      blog.domainStatus = 'pending';
      blog.domainVerifiedAt = null;
      // Clean up old provided domain if switching
      if (oldProvided) {
        const { removeHotifyApp } = require('../services/hotifyClient');
        removeHotifyApp(oldProvided).catch(() => {});
      }
    }

    await blog.save();
    res.json({ blog });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:blogId/domain/verify', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const { verifyDomainDNS, setupHotifyApp } = require('../services/hotifyClient');
    const backendUrl = process.env.HOTIFY_BACKEND_URL || 'http://127.0.0.1:3000';
    let targetDomain = null;
    let dnsResult = null;

    if (blog.domainType === 'provided' && blog.providedDomain) {
      // Provided domain: skip DNS check, it's already on the same server
      targetDomain = blog.providedDomain;
      dnsResult = { ok: true, reason: 'Provided domain — no DNS check needed' };
    } else if (blog.domainType === 'custom' && blog.customDomain) {
      // Custom domain: validate format + DNS lookup
      const domainRegex = /^[a-z0-9][a-z0-9\-\.]*[a-z0-9]\.[a-z]{2,}$/i;
      if (!domainRegex.test(blog.customDomain)) {
        blog.domainStatus = 'error';
        await blog.save();
        return res.status(400).json({ error: 'Invalid domain format', blog });
      }
      dnsResult = await verifyDomainDNS(blog.customDomain);
      if (!dnsResult.ok) {
        blog.domainStatus = 'error';
        await blog.save();
        return res.status(400).json({
          error: 'DNS verification failed: ' + dnsResult.reason,
          blog,
          dns: dnsResult,
        });
      }
      targetDomain = blog.customDomain;
    } else {
      return res.status(400).json({ error: 'No domain configured for this blog' });
    }

    // Update blog status to active
    blog.domainStatus = 'active';
    blog.domainVerifiedAt = new Date();
    await blog.save();

    // Trigger hotify Traefik setup (async, don't block response)
    setupHotifyApp(targetDomain, backendUrl).catch(err => {
      console.error('[Hotify] Traefik setup failed:', err.message);
    });

    res.json({
      blog,
      message: 'Domain verified and Traefik setup triggered',
      dns: dnsResult,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:blogId/posts', async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const query = { blogId: req.params.blogId, orgId: req.orgId };
    if (status) query.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const posts = await BlogPost.find(query)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .select('title slug status excerpt publishedAt updatedAt createdAt coverImageUrl')
      .lean();

    const total = await BlogPost.countDocuments(query);
    res.json({ posts, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:blogId/posts', async (req, res) => {
  try {
    const blog = await Blog.findOne({ _id: req.params.blogId, orgId: req.orgId });
    if (!blog) {
      return res.status(404).json({ error: 'Blog not found' });
    }

    const { title, markdown, excerpt, slug, category, tags, authorName, seoTitle, seoDescription, coverImageUrl } = req.body;
    if (!title) {
      return res.status(400).json({ error: 'title is required' });
    }

    const post = await blogService.createPost({
      orgId: req.orgId,
      blogId: req.params.blogId,
      title,
      markdown: markdown || '',
      excerpt,
      slug,
      category,
      tags,
      authorName,
      seoTitle,
      seoDescription,
      coverImageUrl,
    });

    res.status(201).json({ post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:blogId/posts/:postId', async (req, res) => {
  try {
    const post = await BlogPost.findOne({
      _id: req.params.postId,
      blogId: req.params.blogId,
      orgId: req.orgId,
    }).lean();

    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    res.json({ post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:blogId/posts/:postId', async (req, res) => {
  try {
    const post = await blogService.updatePost(req.params.postId, req.orgId, req.body);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    res.json({ post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:blogId/posts/:postId/publish', async (req, res) => {
  try {
    const post = await blogService.publishPost(req.params.postId, req.orgId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    res.json({ post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:blogId/posts/:postId/unpublish', async (req, res) => {
  try {
    const post = await blogService.unpublishPost(req.params.postId, req.orgId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    res.json({ post });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:blogId/posts/:postId', async (req, res) => {
  try {
    const deleted = await blogService.deletePost(req.params.postId, req.orgId);
    if (!deleted) {
      return res.status(404).json({ error: 'Post not found' });
    }
    res.json({ message: 'Post deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
