const mongoose = require('mongoose');

const automationRunSchema = new mongoose.Schema({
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
  status: {
    type: String,
    enum: ['queued', 'running', 'succeeded', 'failed', 'partial', 'skipped'],
    default: 'queued',
    index: true,
  },
  trigger: {
    type: String,
    enum: ['scheduled', 'manual'],
    required: true,
    index: true,
  },
  startedAt: {
    type: Date,
    default: null,
  },
  finishedAt: {
    type: Date,
    default: null,
  },
  configSnapshot: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  topic: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  results: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  steps: {
    type: [mongoose.Schema.Types.Mixed],
    default: [],
  },
  error: {
    type: String,
    default: '',
  },
}, { timestamps: true });

automationRunSchema.index({ blogId: 1, createdAt: -1 });
automationRunSchema.index({ blogId: 1, trigger: 1, createdAt: -1 });

module.exports = mongoose.model('AutomationRun', automationRunSchema);
