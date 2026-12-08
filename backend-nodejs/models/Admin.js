const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    role: {
        type: String,
        default: 'admin'
        // No enum — super_admin can create any custom role
    },
        default: 'admin'
    },
    permissions: {
        type: Map,
        of: Boolean,
        default: {
            'users_view': true,
            'users_edit': false,
            'users_delete': false,
            'professionals_view': true,
            'professionals_verify': false,
            'hospitals_view': true,
            'hospitals_verify': false,
            'ambulances_view': true,
            'ambulances_verify': false,
            'gym_view': true,
            'gym_verify': false,
            'dashboard_view': true,
            'blog_view': true,
            'blog_edit': false,
            'blog_delete': false,
            'settings_edit': false
        }
    },
    lastLogin: Date,
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Indexes
adminSchema.index({ user: 1 });
adminSchema.index({ role: 1 });

module.exports = mongoose.model('Admin', adminSchema);