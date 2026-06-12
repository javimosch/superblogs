const BlogPage = require('../models/BlogPage');
const { marked } = require('marked');

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

async function generateUniquePageSlug(blogId, title, excludeId = null) {
  const base = slugify(title) || 'page';
  let slug = base;
  let counter = 1;

  const query = { blogId, slug };
  if (excludeId) query._id = { $ne: excludeId };

  while (await BlogPage.exists(query)) {
    slug = `${base}-${counter}`;
    query.slug = slug;
    counter++;
  }
  return slug;
}

async function createPage({ orgId, blogId, title, markdown, slug, seoTitle, seoDescription, order, showInNav, navLabel }) {
  const finalSlug = slug ? slugify(slug) : await generateUniquePageSlug(blogId, title);
  const html = marked.parse(String(markdown || ''));

  const page = new BlogPage({
    orgId,
    blogId,
    title,
    slug: finalSlug,
    status: 'draft',
    markdown: markdown || '',
    html,
    seoTitle: seoTitle || '',
    seoDescription: seoDescription || '',
    order: order ?? 0,
    showInNav: showInNav !== undefined ? showInNav : true,
    navLabel: navLabel || '',
  });

  await page.save();
  return page;
}

async function updatePage(pageId, orgId, updates) {
  const page = await BlogPage.findOne({ _id: pageId, orgId });
  if (!page) return null;

  const allowed = ['title', 'markdown', 'seoTitle', 'seoDescription', 'order', 'showInNav', 'navLabel', 'status'];
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      page[key] = updates[key];
    }
  }

  if (updates.slug && updates.slug !== page.slug) {
    page.slug = await generateUniquePageSlug(page.blogId, updates.slug, page._id);
  }

  if (updates.markdown !== undefined) {
    page.html = marked.parse(String(updates.markdown || ''));
  }

  await page.save();
  return page;
}

async function deletePage(pageId, orgId) {
  const result = await BlogPage.deleteOne({ _id: pageId, orgId });
  return result.deletedCount > 0;
}

async function publishPage(pageId, orgId) {
  const page = await BlogPage.findOne({ _id: pageId, orgId });
  if (!page) return null;
  page.status = 'published';
  await page.save();
  return page;
}

async function unpublishPage(pageId, orgId) {
  const page = await BlogPage.findOne({ _id: pageId, orgId });
  if (!page) return null;
  page.status = 'draft';
  await page.save();
  return page;
}

module.exports = {
  createPage,
  updatePage,
  deletePage,
  publishPage,
  unpublishPage,
  generateUniquePageSlug,
};
