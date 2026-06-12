const Blog = require('../models/Blog');

/**
 * Resolves a blog by provided or custom domain (Host header) or falls through.
 * If a domain matches, attaches req.customDomainBlog.
 */
async function resolveCustomDomain(req, res, next) {
  const host = req.get('host')?.toLowerCase();
  const platformDomains = [
    (process.env.PLATFORM_DOMAIN || 'localhost:3001').toLowerCase(),
    (process.env.PUBLIC_URL || '').replace(/^https?:\/\//, '').toLowerCase(),
  ].filter(Boolean);

  if (!host || platformDomains.includes(host)) {
    return next();
  }

  try {
    const blog = await Blog.findOne({
      $or: [
        { providedDomain: host, domainStatus: 'active' },
        { customDomain: host, domainStatus: 'active' },
      ],
      status: 'active',
    }).lean();

    if (blog) {
      req.customDomainBlog = blog;
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { resolveCustomDomain };
