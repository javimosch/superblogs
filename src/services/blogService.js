const Blog = require('../models/Blog');
const BlogPost = require('../models/BlogPost');
const { marked } = require('marked');
const { BASE_DOMAIN, isReservedSubdomain } = require('../config/reservedDomains');

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

async function generateUniqueBlogSlug(name) {
  const base = slugify(name) || 'blog';
  let slug = base;
  let counter = 1;

  while (await Blog.exists({ slug }) || isReservedSubdomain(slug)) {
    slug = `${base}-${counter}`;
    counter++;
  }
  return slug;
}

async function generateUniquePostSlug(blogId, title, excludeId = null) {
  const base = slugify(title) || 'post';
  let slug = base;
  let counter = 1;

  const query = { blogId, slug };
  if (excludeId) query._id = { $ne: excludeId };

  while (await BlogPost.exists(query)) {
    slug = `${base}-${counter}`;
    query.slug = slug;
    counter++;
  }
  return slug;
}

function extractExcerpt(markdown, maxLen = 160) {
  const text = String(markdown || '')
    .replace(/^#+\s+.+$/gm, '')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 3).trim() + '...';
}

function markdownToHtml(markdown) {
  return marked.parse(String(markdown || ''));
}

async function createBlog({ orgId, name, description, slug, domainType }) {
  const finalSlug = slug ? slugify(slug) : await generateUniqueBlogSlug(name);

  if (isReservedSubdomain(finalSlug)) {
    throw new Error(`Slug "${finalSlug}" is a reserved subdomain and cannot be used.`);
  }

  const blog = new Blog({
    orgId,
    name,
    description: description || '',
    slug: finalSlug,
    status: 'active',
  });

  if (domainType === 'provided') {
    blog.domainType = 'provided';
    blog.providedDomain = `${finalSlug}.${BASE_DOMAIN}`;
    blog.domainStatus = 'pending';
  }

  await blog.save();
  return blog;
}

async function updateBlog(blogId, orgId, updates) {
  const blog = await Blog.findOne({ _id: blogId, orgId });
  if (!blog) return null;

  const allowed = ['name', 'description', 'status', 'publicConfig', 'styleGuide'];
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      blog[key] = updates[key];
    }
  }

  if (updates.slug && updates.slug !== blog.slug) {
    const newSlug = slugify(updates.slug);
    const exists = await Blog.exists({ slug: newSlug, _id: { $ne: blogId } });
    if (!exists) {
      blog.slug = newSlug;
    }
  }

  await blog.save();
  return blog;
}

async function createPost({ orgId, blogId, title, markdown, excerpt, slug, category, tags, authorName, seoTitle, seoDescription, coverImageUrl }) {
  const finalSlug = slug ? slugify(slug) : await generateUniquePostSlug(blogId, title);
  const html = markdownToHtml(markdown);
  const finalExcerpt = excerpt || extractExcerpt(markdown);

  const post = new BlogPost({
    orgId,
    blogId,
    title,
    slug: finalSlug,
    status: 'draft',
    excerpt: finalExcerpt,
    markdown,
    html,
    category: category || '',
    tags: Array.isArray(tags) ? tags : [],
    authorName: authorName || '',
    seoTitle: seoTitle || '',
    seoDescription: seoDescription || '',
    coverImageUrl: coverImageUrl || '',
  });

  await post.save();
  return post;
}

async function updatePost(postId, orgId, updates) {
  const post = await BlogPost.findOne({ _id: postId, orgId });
  if (!post) return null;

  const allowed = ['title', 'markdown', 'excerpt', 'category', 'tags', 'authorName', 'seoTitle', 'seoDescription', 'coverImageUrl'];
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      post[key] = updates[key];
    }
  }

  if (updates.slug && updates.slug !== post.slug) {
    post.slug = await generateUniquePostSlug(post.blogId, updates.slug, post._id);
  }

  if (updates.markdown !== undefined) {
    post.html = markdownToHtml(updates.markdown);
    if (!updates.excerpt) {
      post.excerpt = extractExcerpt(updates.markdown);
    }
  }

  await post.save();
  return post;
}

async function publishPost(postId, orgId) {
  const post = await BlogPost.findOne({ _id: postId, orgId });
  if (!post) return null;

  post.status = 'published';
  if (!post.publishedAt) post.publishedAt = new Date();
  await post.save();
  return post;
}

async function unpublishPost(postId, orgId) {
  const post = await BlogPost.findOne({ _id: postId, orgId });
  if (!post) return null;

  post.status = 'draft';
  await post.save();
  return post;
}

async function deletePost(postId, orgId) {
  const result = await BlogPost.deleteOne({ _id: postId, orgId });
  return result.deletedCount > 0;
}

module.exports = {
  slugify,
  generateUniqueBlogSlug,
  generateUniquePostSlug,
  extractExcerpt,
  markdownToHtml,
  createBlog,
  updateBlog,
  createPost,
  updatePost,
  publishPost,
  unpublishPost,
  deletePost,
};
