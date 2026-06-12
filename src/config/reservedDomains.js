/**
 * Reserved / protected subdomains that cannot be used for provided domains.
 * These are already in use by dk1/vps1 infrastructure or reserved for platform use.
 */

const BASE_DOMAIN = process.env.BASE_DOMAIN || 'intrane.fr';

// Hardcoded reserved subdomains (single label before base domain)
const RESERVED_SUBDOMAINS = new Set([
  // dk1/vps1 existing services (from hotify config)
  'cir', 'cmdcenter', 'sso-docs', 'powersentry', 'status',
  'automaintainer', 'crosfo', 'showmysaas', 'gob', 'discovery',
  // Platform services
  'blogs', 'www', 'api', 'admin', 'app', 'dashboard',
  // Common infrastructure
  'mail', 'ftp', 'smtp', 'pop', 'imap', 'ns1', 'ns2',
  'cdn', 'static', 'assets', 'images', 'docs', 'blog',
  'superblogs', 'superblog',
  // Traefik/health defaults
  'traefik', 'health', 'monitor', 'grafana', 'prometheus',
]);

// Optional: extend from env var (comma-separated)
if (process.env.RESERVED_SUBDOMAINS) {
  process.env.RESERVED_SUBDOMAINS.split(',').forEach(s => {
    const trimmed = s.trim().toLowerCase();
    if (trimmed) RESERVED_SUBDOMAINS.add(trimmed);
  });
}

function isReservedSubdomain(subdomain) {
  return RESERVED_SUBDOMAINS.has(String(subdomain).toLowerCase().trim());
}

function isReservedDomain(domain) {
  const clean = String(domain).toLowerCase().trim();
  const subdomain = clean.replace(new RegExp('\\.' + BASE_DOMAIN.replace(/\./g, '\\.') + '$'), '');
  return isReservedSubdomain(subdomain);
}

module.exports = {
  BASE_DOMAIN,
  RESERVED_SUBDOMAINS,
  isReservedSubdomain,
  isReservedDomain,
};
