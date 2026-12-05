const mongoose = require('mongoose');

const jobApplicationSchema = new mongoose.Schema({
    job: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Job',
        required: true
    },
    professional: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Professional',
        required: true
    },
    coverLetter: { type: String },
    attachments: [{ type: String }], // Array of file URLs (resume, certificates, etc.)
    status: {
        type: String,
        enum: ['pending', 'reviewing', 'shortlisted', 'offered', 'accepted', 'rejected', 'withdrawn'],
        default: 'pending'
    },
    reviewNotes: String,
    reviewedAt: Date,
    offeredAt: Date,
    respondedAt: Date,
    
    // Onboarding details (added when accepting application)
    onboarding: {
        startDate: Date,
        interviewDate: Date,
        interviewTime: String,
        interviewLocation: String,
        contactPerson: String,
        contactPhone: String,
        contactEmail: String,
        additionalNotes: String,
        documentsRequired: [String],
        onboardingInstructions: String
    },
    messages: [{
        from:      { type: String, enum: ['hospital', 'professional'], required: true },
        senderName: String,
        body:      { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
        read:      { type: Boolean, default: false },
    }]
}, { timestamps: true });

// Prevent duplicate applications
jobApplicationSchema.index({ job: 1, professional: 1 }, { unique: true });

module.exports = mongoose.model('JobApplication', jobApplicationSchema);
