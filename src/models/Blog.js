const mongoose = require('mongoose');

const blogSchema = new mongoose.Schema({
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true,
  },
  slug: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: '',
  },
  status: {
    type: String,
    enum: ['active', 'disabled'],
    default: 'active',
    index: true,
  },
  domainType: {
    type: String,
    enum: ['none', 'provided', 'custom'],
    default: 'none',
  },
  providedDomain: {
    type: String,
    default: null,
    unique: true,
    sparse: true,
    index: true,
  },
  customDomain: {
    type: String,
    default: null,
    unique: true,
    sparse: true,
    index: true,
  },
  domainStatus: {
    type: String,
    enum: ['none', 'pending', 'verified', 'active', 'error'],
    default: 'none',
  },
  domainVerifiedAt: {
    type: Date,
    default: null,
  },
  publicConfig: {
    showAuthor: { type: Boolean, default: true },
    theme: { type: String, default: 'default' },
    primaryColor: { type: String, default: '#3b82f6' },
    postsPerPage: { type: Number, default: 10 },
    navigation: { type: [{ label: String, url: String }], default: [] },
  },
  styleGuide: {
    type: String,
    default: 'Write clear, concise, and engaging content. Use short paragraphs and actionable insights.',
  },
}, { timestamps: true });

blogSchema.index({ orgId: 1, status: 1 });

module.exports = mongoose.model('Blog', blogSchema);
