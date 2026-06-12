const dns = require('dns');
const { promisify } = require('util');

const dnsResolveCname = promisify(dns.resolveCname);
const dnsResolve4 = promisify(dns.resolve4);

const HOTIFY_URL = process.env.HOTIFY_URL || 'http://localhost:7001';
const HOTIFY_TOKEN = process.env.HOTIFY_TOKEN || '';
const HOTIFY_APP_ID = process.env.HOTIFY_APP_ID || 'superblogs';
const PLATFORM_IP = process.env.PLATFORM_IP || '';

/**
 * Minimal HTTP client for hotify daemon API.
 */
async function hotifyRequest(method, path, body) {
  const url = HOTIFY_URL.replace(/\/$/, '') + path;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + HOTIFY_TOKEN,
  };
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Hotify API ${res.status}: ${text}`);
  }
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}

/**
 * Verify a custom domain points to the platform IP via DNS.
 */
async function verifyDomainDNS(domain) {
  const expectedIP = PLATFORM_IP;
  if (!expectedIP) {
    return { ok: false, reason: 'PLATFORM_IP not configured on server' };
  }

  try {
    // Try CNAME first
    try {
      const cnames = await dnsResolveCname(domain);
      if (cnames.length > 0) {
        const target = cnames[0].toLowerCase().replace(/\.$/, '');
        // Resolve the CNAME target to get its IP
        const ips = await dnsResolve4(target);
        const matches = ips.includes(expectedIP);
        return {
          ok: matches,
          reason: matches
            ? `CNAME ${target} resolves to ${expectedIP}`
            : `CNAME ${target} resolves to ${ips.join(', ')}, expected ${expectedIP}`,
          cname: target,
          resolvedIPs: ips,
        };
      }
    } catch (e) {
      // No CNAME, try A record
    }

    // Try A record directly
    const ips = await dnsResolve4(domain);
    const matches = ips.includes(expectedIP);
    return {
      ok: matches,
      reason: matches
        ? `A record resolves to ${expectedIP}`
        : `A record resolves to ${ips.join(', ')}, expected ${expectedIP}`,
      resolvedIPs: ips,
    };
  } catch (err) {
    return { ok: false, reason: `DNS lookup failed: ${err.message}` };
  }
}

/**
 * Add or update an app entry in hotify for a custom domain.
 * Uses BackendURL so Port/Cmd are not critical.
 */
async function setupHotifyApp(domain, backendUrl) {
  if (!HOTIFY_TOKEN) {
    return { ok: false, reason: 'HOTIFY_TOKEN not configured' };
  }

  // Upsert app config (full_domain bypasses subdomain auto-prefixing)
  const appId = `${HOTIFY_APP_ID}-${domain.replace(/\./g, '-')}`;
  await hotifyRequest('POST', `/api/remote/apps/${appId}/config-setup`, {
    name: `superblogs-${domain}`,
    domain: domain,
    port: 80,
    cmd: 'true',
    backend_url: backendUrl,
    full_domain: true,
  });

  // Setup Traefik
  await hotifyRequest('POST', `/api/remote/apps/${appId}/setup-traefik`, {
    challenge_type: 'http',
    no_redirect: false,
  });

  return { ok: true, appId };
}

/**
 * Remove a hotify app entry for a custom domain.
 */
async function removeHotifyApp(domain) {
  if (!HOTIFY_TOKEN) return { ok: false, reason: 'HOTIFY_TOKEN not configured' };
  const appId = `${HOTIFY_APP_ID}-${domain.replace(/\./g, '-')}`;
  await hotifyRequest('DELETE', `/api/remote/apps/${appId}/config`);
  return { ok: true, appId };
}

module.exports = {
  verifyDomainDNS,
  setupHotifyApp,
  removeHotifyApp,
  hotifyRequest,
  HOTIFY_APP_ID,
};
