const mongoose = require('mongoose');

const blogPageSchema = new mongoose.Schema({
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
    enum: ['draft', 'published'],
    default: 'draft',
    index: true,
  },
  markdown: {
    type: String,
    default: '',
  },
  html: {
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
  order: {
    type: Number,
    default: 0,
  },
  showInNav: {
    type: Boolean,
    default: true,
  },
  navLabel: {
    type: String,
    default: '',
  },
}, { timestamps: true });

blogPageSchema.index({ blogId: 1, slug: 1 }, { unique: true });
blogPageSchema.index({ blogId: 1, status: 1, order: 1 });

module.exports = mongoose.model('BlogPage', blogPageSchema);
