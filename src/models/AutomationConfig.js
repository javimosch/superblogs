const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema({
  key: { type: String, required: true },
  label: { type: String, required: true },
  weight: { type: Number, default: 1 },
  keywords: { type: [String], default: [] },
}, { _id: false });

const automationConfigSchema = new mongoose.Schema({
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true,
  },
  blogId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Blog',
    required: true,
    unique: true,
    index: true,
  },
  enabled: {
    type: Boolean,
    default: false,
  },
  scheduleEnabled: {
    type: Boolean,
    default: false,
  },
  timezone: {
    type: String,
    default: 'UTC',
  },
  cron: {
    type: String,
    default: '0 9 * * 1,3,5',
  },
  runsPerDayLimit: {
    type: Number,
    default: 1,
  },
  maxPostsPerRun: {
    type: Number,
    default: 1,
  },
  dedupeWindowDays: {
    type: Number,
    default: 30,
  },
  topics: {
    type: [topicSchema],
    default: [
      { key: 'general', label: 'General', weight: 3, keywords: [] },
    ],
  },
  citations: {
    enabled: { type: Boolean, default: true },
    format: { type: String, default: 'bullets' },
  },
  research: {
    enabled: { type: Boolean, default: true },
    providerKey: { type: String, default: 'Perplexity' },
    model: { type: String, default: 'sonar' },
    baseUrl: { type: String, default: '' },
    apiKey: { type: String, default: '' },
    temperature: { type: Number, default: 0.2 },
    maxTokens: { type: Number, default: 900 },
  },
  generation: {
    providerKey: { type: String, default: 'OpenRouter' },
    model: { type: String, default: 'google/gemini-2.5-flash-lite' },
    baseUrl: { type: String, default: '' },
    apiKey: { type: String, default: '' },
    temperature: { type: Number, default: 0.6 },
    maxTokens: { type: Number, default: 2800 },
  },
  images: {
    enabled: { type: Boolean, default: false },
    maxImagesTotal: { type: Number, default: 2 },
    assetNamespace: { type: String, default: 'blog-images' },
    assetVisibility: { type: String, default: 'public' },
    cover: {
      enabled: { type: Boolean, default: true },
      providerKey: { type: String, default: 'OpenRouter' },
      model: { type: String, default: 'google/gemini-2.5-flash-image' },
      baseUrl: { type: String, default: '' },
      apiKey: { type: String, default: '' },
    },
    inline: {
      enabled: { type: Boolean, default: false },
      providerKey: { type: String, default: 'OpenRouter' },
      model: { type: String, default: 'google/gemini-2.5-flash-image' },
      baseUrl: { type: String, default: '' },
      apiKey: { type: String, default: '' },
    },
  },
  dryRun: {
    type: Boolean,
    default: false,
  },
}, { timestamps: true });

module.exports = mongoose.model('AutomationConfig', automationConfigSchema);
