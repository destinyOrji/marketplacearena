const mongoose = require('mongoose');

const professionalSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    professionalType: {
        type: String,
        required: true,
        enum: [
            'doctor', 'nurse', 'pharmacist', 'dentist', 'physiotherapist',
            'radiologist', 'laboratory scientist', 'optometrist', 'dietitian',
            'psychologist', 'surgeon', 'cardiologist', 'dermatologist',
            'pediatrician', 'gynecologist', 'technician', 'therapist', 'other'
        ]
    },
    licenseNumber: {
        type: String,
        default: ''
    },
    specialization: {
        type: String,
        default: ''
    },
    yearsOfExperience: {
        type: Number,
        default: 0,
        min: 0
    },
    
    // Profile details
    qualifications: [{
        degree: String,
        institution: String,
        year: Number,
        verified: {
            type: Boolean,
            default: false
        }
    }],
    certifications: [{
        name: String,
        issuingBody: String,
        issueDate: Date,
        expiryDate: Date,
        certificateUrl: String
    }],
    skills: [String],
    bio: String,
    
    // Contact information
    phone: {
        type: String,
        default: ''
    },
    address: String,
    city: String,
    state: String,
    country: String,
    
    // Documents
    licenseDocument: String,
    resumeFile: String,
    identityDocument: String,
    profilePicture: String,

    // Hospital staff linkage
    hospital: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hospital',
        default: null
    },
    isHospitalStaff: {
        type: Boolean,
        default: false
    },
    addedByHospital: {           // tracks which hospital added them
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hospital',
        default: null
    },
    hospitalDepartment: {        // their department in that hospital
        type: String,
        default: ''
    },

    // Verification status
    isVerified: {
        type: Boolean,
        default: false
    },
    profileSubmitted: {
        type: Boolean,
        default: false
    },
    submittedAt: Date,
    verificationDate: Date,
    verifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    
    // Availability
    isAvailable: {
        type: Boolean,
        default: true
    },
    consultationFee: {
        type: Number,
        min: 0
    },
    currency: {
        type: String,
        default: 'NGN'
    },

    // Bank account for payouts
    bankAccount: {
        bankName:      { type: String, default: '' },
        accountNumber: { type: String, default: '' },
        accountName:   { type: String, default: '' },
        bankCode:      { type: String, default: '' },
    },
    
    // Ratings and reviews
    averageRating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },
    totalReviews: {
        type: Number,
        default: 0
    },
    
    // Statistics
    totalAppointments: {
        type: Number,
        default: 0
    },
    completedAppointments: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

// Indexes
professionalSchema.index({ user: 1 });
professionalSchema.index({ licenseNumber: 1 });
professionalSchema.index({ professionalType: 1 });
professionalSchema.index({ specialization: 1 });
professionalSchema.index({ isVerified: 1 });

module.exports = mongoose.model('Professional', professionalSchema);