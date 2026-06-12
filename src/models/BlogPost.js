const mongoose = require('mongoose');

const blogPostSchema = new mongoose.Schema({
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true,
  },
  blogId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Blog',
    required: true,
    index: true,
  },
  title: {
    type: String,
    required: true,
  },
  slug: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft',
    index: true,
  },
  excerpt: {
    type: String,
    default: '',
  },
  markdown: {
    type: String,
    default: '',
  },
  html: {
    type: String,
    default: '',
  },
  coverImageUrl: {
    type: String,
    default: '',
  },
  coverImageAssetId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
  },
  category: {
    type: String,
    default: '',
  },
  tags: {
    type: [String],
    default: [],
  },
  authorName: {
    type: String,
    default: '',
  },
  seoTitle: {
    type: String,
    default: '',
  },
  seoDescription: {
    type: String,
    default: '',
  },
  publishedAt: {
    type: Date,
    default: null,
  },
  automationRunId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
  },
}, { timestamps: true });

blogPostSchema.index({ blogId: 1, slug: 1 }, { unique: true });
blogPostSchema.index({ blogId: 1, status: 1, publishedAt: -1 });
blogPostSchema.index({ orgId: 1, blogId: 1 });

module.exports = mongoose.model('BlogPost', blogPostSchema);
