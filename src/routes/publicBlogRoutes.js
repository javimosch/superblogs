const express = require('express');
const router = express.Router();
const Blog = require('../models/Blog');
const BlogPost = require('../models/BlogPost');
const BlogPage = require('../models/BlogPage');

/**
 * URL helpers for templates. Supports custom domains, provided domains, and /blog/slug paths.
 */
function hasActiveDomain(blog) {
  return blog.domainStatus === 'active' && (blog.customDomain || blog.providedDomain);
}

function getActiveDomain(blog) {
  return blog.customDomain || blog.providedDomain || null;
}

function isOnActiveDomain(req, blog) {
  const host = req.get('host')?.toLowerCase();
  const activeDomain = getActiveDomain(blog)?.toLowerCase();
  return hasActiveDomain(blog) && activeDomain && host === activeDomain;
}

function buildBaseUrl(req, blog) {
  if (isOnActiveDomain(req, blog)) {
    const protocol = req.protocol || 'https';
    return `${protocol}://${getActiveDomain(blog)}`;
  }
  const publicUrl = `${req.protocol}://${req.get('host')}`;
  return `${publicUrl}/blog/${blog.slug}`;
}

function buildPostUrl(req, blog, postSlug) {
  if (isOnActiveDomain(req, blog)) {
    return `/${postSlug}`;
  }
  const publicUrl = `${req.protocol}://${req.get('host')}`;
  return `${publicUrl}/blog/${blog.slug}/${postSlug}`;
}

function buildPageUrl(req, blog, pageSlug) {
  if (isOnActiveDomain(req, blog)) {
    return `/pages/${pageSlug}`;
  }
  const publicUrl = `${req.protocol}://${req.get('host')}`;
  return `${publicUrl}/blog/${blog.slug}/pages/${pageSlug}`;
}

router.get('/:blogSlug', async (req, res) => {
  try {
    const blog = await Blog.findOne({ slug: req.params.blogSlug, status: 'active' }).lean();
    if (!blog) {
      return res.status(404).render('public/404', { message: 'Blog not found' });
    }

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = blog.publicConfig?.postsPerPage || 10;
    const skip = (page - 1) * limit;

    const posts = await BlogPost.find({ blogId: blog._id, status: 'published' })
      .sort({ publishedAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('title slug excerpt publishedAt coverImageUrl authorName category tags')
      .lean();

    const total = await BlogPost.countDocuments({ blogId: blog._id, status: 'published' });
    const totalPages = Math.ceil(total / limit);

    const navPages = await BlogPage.find({ blogId: blog._id, status: 'published', showInNav: true })
      .sort({ order: 1 })
      .select('slug navLabel title')
      .lean();

    res.render('public/blog-index', {
      blog,
      posts,
      navPages,
      pagination: { page, totalPages, total },
      baseUrl: buildBaseUrl(req, blog),
      postUrl: (slug) => buildPostUrl(req, blog, slug),
      pageUrl: (slug) => buildPageUrl(req, blog, slug),
    });
  } catch (err) {
    res.status(500).render('public/error', { message: err.message });
  }
});

router.get('/:blogSlug/pages/:pageSlug', async (req, res) => {
  try {
    const blog = await Blog.findOne({ slug: req.params.blogSlug, status: 'active' }).lean();
    if (!blog) {
      return res.status(404).render('public/404', { message: 'Blog not found' });
    }

    const page = await BlogPage.findOne({
      blogId: blog._id,
      slug: req.params.pageSlug,
      status: 'published',
    }).lean();

    if (!page) {
      return res.status(404).render('public/404', { message: 'Page not found' });
    }

    const navPages = await BlogPage.find({ blogId: blog._id, status: 'published', showInNav: true })
      .sort({ order: 1 })
      .select('slug navLabel title')
      .lean();

    res.render('public/blog-page', {
      blog,
      page,
      navPages,
      baseUrl: buildBaseUrl(req, blog),
      postUrl: (slug) => buildPostUrl(req, blog, slug),
      pageUrl: (slug) => buildPageUrl(req, blog, slug),
    });
  } catch (err) {
    res.status(500).render('public/error', { message: err.message });
  }
});

router.get('/:blogSlug/:postSlug', async (req, res) => {
  try {
    const blog = await Blog.findOne({ slug: req.params.blogSlug, status: 'active' }).lean();
    if (!blog) {
      return res.status(404).render('public/404', { message: 'Blog not found' });
    }

    const isDraftPreview = req.query.draft === '1';
    const postQuery = {
      blogId: blog._id,
      slug: req.params.postSlug,
    };
    if (!isDraftPreview) {
      postQuery.status = 'published';
    }
    const post = await BlogPost.findOne(postQuery).lean();

    if (!post) {
      return res.status(404).render('public/404', { message: 'Post not found' });
    }

    const relatedPosts = await BlogPost.find({
      blogId: blog._id,
      status: 'published',
      _id: { $ne: post._id },
    })
      .sort({ publishedAt: -1 })
      .limit(3)
      .select('title slug excerpt publishedAt coverImageUrl')
      .lean();

    const navPages = await BlogPage.find({ blogId: blog._id, status: 'published', showInNav: true })
      .sort({ order: 1 })
      .select('slug navLabel title')
      .lean();

    res.render('public/blog-post', {
      blog,
      post,
      relatedPosts,
      navPages,
      baseUrl: buildBaseUrl(req, blog),
      postUrl: (slug) => buildPostUrl(req, blog, slug),
      pageUrl: (slug) => buildPageUrl(req, blog, slug),
    });
  } catch (err) {
    res.status(500).render('public/error', { message: err.message });
  }
});

router.get('/:blogSlug/rss.xml', async (req, res) => {
  try {
    const blog = await Blog.findOne({ slug: req.params.blogSlug, status: 'active' }).lean();
    if (!blog) {
      return res.status(404).send('Blog not found');
    }

    const posts = await BlogPost.find({ blogId: blog._id, status: 'published' })
      .sort({ publishedAt: -1 })
      .limit(20)
      .select('title slug excerpt publishedAt')
      .lean();

    const baseUrl = process.env.PUBLIC_URL || 'http://localhost:3000';
    const blogUrl = `${baseUrl}/blog/${blog.slug}`;

    let rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${escapeXml(blog.name)}</title>
  <link>${blogUrl}</link>
  <description>${escapeXml(blog.description || '')}</description>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
`;

    for (const post of posts) {
      rss += `  <item>
    <title>${escapeXml(post.title)}</title>
    <link>${blogUrl}/${post.slug}</link>
    <description>${escapeXml(post.excerpt || '')}</description>
    <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>
  </item>
`;
    }

    rss += `</channel>
</rss>`;

    res.set('Content-Type', 'application/rss+xml');
    res.send(rss);
  } catch (err) {
    res.status(500).send('Error generating RSS');
  }
});

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

module.exports = router;
