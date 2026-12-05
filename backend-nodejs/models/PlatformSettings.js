const mongoose = require('mongoose');

const platformSettingsSchema = new mongoose.Schema({
    key: { type: String, unique: true, required: true },
    value: mongoose.Schema.Types.Mixed,
    label: String,
    description: String,
    type: { type: String, enum: ['number', 'string', 'boolean'], default: 'string' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('PlatformSettings', platformSettingsSchema);
