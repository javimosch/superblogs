const saasbackend = require('saasbackend');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided', code: 'MISSING_TOKEN' });
    }

    const token = authHeader.slice(7);
    const User = saasbackend.models.User;
    const jwt = require('jsonwebtoken');

    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const user = await User.findById(decoded.userId).lean();

    if (!user) {
      return res.status(401).json({ error: 'User not found', code: 'USER_NOT_FOUND' });
    }

    if (user.disabled) {
      return res.status(401).json({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' });
    }

    req.user = user;
    req.userId = user._id.toString();
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Invalid token', code: 'INVALID_TOKEN' });
  }
}

async function requireOrgAccess(req, res, next) {
  try {
    const orgId = req.params.orgId || req.body.orgId || req.query.orgId;
    if (!orgId) {
      return res.status(400).json({ error: 'orgId required', code: 'ORG_ID_REQUIRED' });
    }

    const OrganizationMember = saasbackend.models.OrganizationMember;
    const membership = await OrganizationMember.findOne({
      orgId,
      userId: req.userId,
    }).lean();

    if (!membership) {
      return res.status(403).json({ error: 'Not a member of this organization', code: 'NOT_ORG_MEMBER' });
    }

    req.orgId = orgId;
    req.orgRole = membership.role;
    next();
  } catch (err) {
    return res.status(500).json({ error: 'Failed to verify org access', code: 'ORG_ACCESS_ERROR' });
  }
}

async function loadUserOrg(req, res, next) {
  try {
    const Organization = saasbackend.models.Organization;
    const OrganizationMember = saasbackend.models.OrganizationMember;
    let membership = await OrganizationMember.findOne({ userId: req.userId }).lean();

    if (!membership) {
      const user = req.user;
      const org = new Organization({
        name: user.name ? `${user.name}'s Org` : 'My Organization',
        slug: `org-${user._id.toString().slice(-6)}`,
        ownerUserId: user._id,
      });
      await org.save();

      await OrganizationMember.create({
        orgId: org._id,
        userId: user._id,
        role: 'owner',
      });

      membership = { orgId: org._id, role: 'owner' };
    }

    req.orgId = membership.orgId.toString();
    req.orgRole = membership.role;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  requireAuth,
  requireOrgAccess,
  loadUserOrg,
};
