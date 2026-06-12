const mongoose = require('mongoose');

const automationLockSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
  },
  lockedUntil: {
    type: Date,
    required: true,
  },
  ownerId: {
    type: String,
    required: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('AutomationLock', automationLockSchema);
