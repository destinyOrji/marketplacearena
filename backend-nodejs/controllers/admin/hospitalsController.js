const User = require('../../models/User');
const Hospital = require('../../models/Hospital');

// Get all hospitals with pagination and filters
exports.getHospitals = async (req, res) => {
    try {
        const { page = 1, page_size = 10, search, facility_type, verification_status } = req.query;
        const skip = (page - 1) * page_size;

        let query = {};
        if (facility_type) query.hospitalType = facility_type;
        if (verification_status === 'verified') query.isVerified = true;
        else if (verification_status === 'pending') query.isVerified = false;

        const hospitals = await Hospital.find(query)
            .populate('user')
            .skip(skip)
            .limit(parseInt(page_size))
            .sort({ createdAt: -1 });

        const total = await Hospital.countDocuments(query);

        const result = hospitals
            .filter(hospital => hospital.user != null)
            .map(hospital => ({
            id: hospital._id,
            user: hospital.user,
            hospitalName: hospital.hospitalName,
            registrationNumber: hospital.registrationNumber,
            hospitalType: hospital.hospitalType,
            phone: hospital.phone,
            email: hospital.email,
            address: hospital.address,
            isVerified: hospital.isVerified,
            totalBeds: hospital.totalBeds,
            availableBeds: hospital.availableBeds,
            emergencyServices: hospital.emergencyServices,
            averageRating: hospital.averageRating,
            createdAt: hospital.createdAt
        }));

        res.json({
            statuscode: 0,
            status: 'success',
            data: result,
            pagination: {
                page: parseInt(page),
                page_size: parseInt(page_size),
                total,
                total_pages: Math.ceil(total / page_size)
            }
        });

    } catch (error) {
        console.error('Get hospitals error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to get hospitals',
            error: error.message
        });
    }
};

// Get hospital by ID
exports.getHospitalById = async (req, res) => {
    try {
        const { id } = req.params;

        // Validate ObjectId format
        if (!id.match(/^[0-9a-fA-F]{24}$/)) {
            return res.status(400).json({ statuscode: 1, status: 'error', message: 'Invalid hospital ID format' });
        }

        const hospital = await Hospital.findById(id).populate('user');
        if (!hospital) {
            return res.status(404).json({
                statuscode: 1,
                status: 'error',
                message: 'Hospital not found'
            });
        }

        const BASE_URL = process.env.FRONTEND_URL || 'https://healthmarketarena.com';
        const makeUrl = (p) => p ? (p.startsWith('http') ? p : `${BASE_URL}${p}`) : null;

        res.json({
            statuscode: 0,
            status: 'success',
            data: {
                ...hospital.toObject(),
                // Ensure document URLs are absolute
                licenseDocument:         makeUrl(hospital.licenseDocument),
                registrationCertificate: makeUrl(hospital.registrationCertificate),
                accreditationDocument:   makeUrl(hospital.accreditationDocument),
            }
        });

    } catch (error) {
        console.error('Get hospital by ID error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to get hospital details',
            error: error.message
        });
    }
};

// Update hospital
exports.updateHospital = async (req, res) => {
    try {
        const { id } = req.params;
        const updateData = req.body;

        await Hospital.findByIdAndUpdate(id, updateData);

        res.json({
            statuscode: 0,
            status: 'success',
            message: 'Hospital updated successfully'
        });

    } catch (error) {
        console.error('Update hospital error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to update hospital',
            error: error.message
        });
    }
};

// Delete hospital
exports.deleteHospital = async (req, res) => {
    try {
        const { id } = req.params;

        const hospital = await Hospital.findById(id);
        if (!hospital) {
            return res.status(404).json({
                statuscode: 1,
                status: 'error',
                message: 'Hospital not found'
            });
        }

        await Hospital.findByIdAndDelete(id);
        await User.findByIdAndDelete(hospital.user);

        res.json({
            statuscode: 0,
            status: 'success',
            message: 'Hospital deleted successfully'
        });

    } catch (error) {
        console.error('Delete hospital error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to delete hospital',
            error: error.message
        });
    }
};

// Placeholder methods for other hospital operations
exports.getHospitalVacancies = async (req, res) => {
    try {
        const Job = require('../../models/Job');
        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        const vacancies = await Job.find({ hospital: hospital._id }).sort({ createdAt: -1 });
        res.json({ statuscode: 0, status: 'success', data: vacancies });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

exports.toggleVacancyStatus = async (req, res) => {
    try {
        const Job = require('../../models/Job');
        const { vacancyId } = req.params;
        const { is_active } = req.body;
        const job = await Job.findByIdAndUpdate(vacancyId, { status: is_active ? 'active' : 'closed' }, { new: true });
        if (!job) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Vacancy not found' });
        res.json({ statuscode: 0, status: 'success', message: 'Vacancy status updated', data: job });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

exports.getHospitalApplications = async (req, res) => {
    try {
        const JobApplication = require('../../models/JobApplication');
        const Job = require('../../models/Job');
        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        const jobs = await Job.find({ hospital: hospital._id }).select('_id');
        const jobIds = jobs.map(j => j._id);
        const applications = await JobApplication.find({ job: { $in: jobIds } })
            .populate({ path: 'job', select: 'jobTitle department' })  // was 'title department' — wrong field
            .populate({
                path: 'professional',
                select: 'professionalType specialization yearsOfExperience licenseNumber licenseDocument resumeFile profilePicture qualifications certifications skills bio phone city state isVerified',
                populate: { path: 'user', select: 'firstName lastName email phone' }
            })
            .sort({ createdAt: -1 });

        res.json({ statuscode: 0, status: 'success', data: applications });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

exports.getHospitalSubscription = async (req, res) => {
    try {
        const Subscription = require('../../models/Subscription');
        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        const subscription = await Subscription.findOne({ user: hospital.user }).sort({ createdAt: -1 });
        res.json({ statuscode: 0, status: 'success', data: subscription || null });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

exports.updateHospitalSubscription = async (req, res) => {
    try {
        const Subscription = require('../../models/Subscription');
        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        const subscription = await Subscription.findOneAndUpdate(
            { user: hospital.user },
            { $set: req.body },
            { new: true, upsert: false }
        );
        res.json({ statuscode: 0, status: 'success', message: 'Subscription updated', data: subscription });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

exports.getPendingVerifications = async (req, res) => {
    try {
        const pending = await Hospital.find({ isVerified: false })
            .populate('user')
            .sort({ createdAt: -1 });

        res.json({
            statuscode: 0,
            status: 'success',
            data: pending
        });

    } catch (error) {
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to get pending verifications',
            error: error.message
        });
    }
};

exports.getHospitalDocuments = async (req, res) => {
    try {
        const { id } = req.params;
        const hospital = await Hospital.findById(id);
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        const BASE_URL = process.env.FRONTEND_URL || 'https://healthmarketarena.com';
        const docs = [];

        const docFields = [
            { key: 'licenseDocument',         label: 'Hospital Operating License' },
            { key: 'registrationCertificate', label: 'CAC / Business Registration' },
            { key: 'accreditationDocument',   label: 'Accreditation Certificate' },
        ];

        docFields.forEach(({ key, label }) => {
            const url = hospital[key];
            if (url) {
                docs.push({
                    id:                  key,
                    document_type:       label,
                    document_url:        url.startsWith('http') ? url : `${BASE_URL}${url}`,
                    uploaded_at:         hospital.updatedAt || hospital.createdAt,
                    verification_status: hospital.isVerified ? 'verified' : 'pending',
                });
            }
        });

        res.json({ statuscode: 0, status: 'success', data: docs });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

exports.verifyHospital = async (req, res) => {
    try {
        const { id } = req.params;
        const hospital = await Hospital.findByIdAndUpdate(id, {
            isVerified: true, verificationDate: new Date(), verifiedBy: req.user._id
        }, { new: true });
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        const userRecord = await User.findByIdAndUpdate(hospital.user, {
            isVerified: true, verificationStatus: 'verified', status: 'active'
        }, { new: true });

        // Send approval email
        const { sendEmail } = require('../../services/emailService');
        const FRONTEND_URL = process.env.FRONTEND_URL || 'https://healthmarketarena.com';
        sendEmail({
            to: userRecord?.email,
            subject: 'Your hospital profile has been verified!',
            html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;padding:32px 24px;background:#fff;border-radius:12px;border:1px solid #e5e7eb;">
                <h2 style="color:#16a34a;">Hospital Verified! ✅</h2>
                <p>Hi ${userRecord?.firstName || 'Admin'},</p>
                <p><strong>${hospital.hospitalName || 'Your hospital'}</strong> has been verified on Health Market Arena.</p>
                <p>You can now choose a subscription plan and start posting job vacancies.</p>
                <a href="${FRONTEND_URL}/hospital/subscription"
                   style="display:inline-block;background:#2563EB;color:#fff;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:700;margin-top:16px;">
                   Choose Your Plan →
                </a>
            </div>`,
            text: `Your hospital has been verified! Visit ${FRONTEND_URL}/hospital/subscription to choose a plan.`,
        }).catch(() => {});

        // Send notification
        const Notification = require('../../models/Notification');
        await Notification.create({
            user: hospital.user,
            title: 'Hospital Verified!',
            message: 'Your hospital profile has been verified. Choose a subscription plan to get started.',
            type: 'general',
            data: { redirectTo: '/hospital/subscription' },
            isRead: false,
        }).catch(() => {});

        res.json({ statuscode: 0, status: 'success', message: 'Hospital verified successfully' });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: 'Failed to verify hospital', error: error.message });
    }
};

exports.rejectHospital = async (req, res) => {
    try {
        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        await Hospital.findByIdAndUpdate(req.params.id, { isVerified: false });
        await User.findByIdAndUpdate(hospital.user, { verificationStatus: 'rejected', status: 'inactive' });

        res.json({ statuscode: 0, status: 'success', message: 'Hospital verification rejected' });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

// Get subscription/billing earnings for a specific hospital
exports.getHospitalEarnings = async (req, res) => {
    try {
        const Subscription = require('../../models/Subscription');
        const Job = require('../../models/Job');
        const JobApplication = require('../../models/JobApplication');

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital not found' });

        // Subscription payments
        const subscriptions = await Subscription.find({ user: hospital.user }).sort({ createdAt: -1 });
        const totalSubscriptionRevenue = subscriptions
            .filter(s => s.paymentStatus === 'completed' || s.status === 'active')
            .reduce((sum, s) => sum + (s.amount || 0), 0);

        // Vacancy counts
        const jobs = await Job.find({ hospital: hospital._id });
        const jobIds = jobs.map(j => j._id);
        const totalApplications = await JobApplication.countDocuments({ job: { $in: jobIds } });
        const acceptedApplications = await JobApplication.countDocuments({ job: { $in: jobIds }, status: { $in: ['accepted', 'hired'] } });

        res.json({
            statuscode: 0, status: 'success',
            data: {
                totalSubscriptionRevenue,
                platformFees: Math.round(totalSubscriptionRevenue * 0.10),
                netRevenue: Math.round(totalSubscriptionRevenue * 0.90),
                activeSubscription: hospital.subscription || subscriptions.find(s => s.status === 'active') || null,
                totalVacancies: jobs.length,
                totalApplications,
                acceptedApplications,
                subscriptions: subscriptions.map(s => ({
                    id: s._id,
                    plan: s.plan,
                    status: s.status,
                    amount: s.amount || 0,
                    startDate: s.startDate || s.createdAt,
                    endDate: s.endDate,
                    paymentStatus: s.paymentStatus,
                }))
            }
        });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

// Aggregate all hospital earnings (for AllHospitalEarnings page)
exports.getAllHospitalEarnings = async (req, res) => {
    try {
        const Subscription = require('../../models/Subscription');
        const Job = require('../../models/Job');
        const JobApplication = require('../../models/JobApplication');

        const hospitals = await Hospital.find().select('_id hospitalName hospitalType user').lean();

        const rows = await Promise.all(hospitals.map(async (h) => {
            const subs = await Subscription.find({ user: h.user });
            const totalRevenue = subs
                .filter(s => s.paymentStatus === 'completed' || s.status === 'active')
                .reduce((sum, s) => sum + (s.amount || 0), 0);

            const jobCount = await Job.countDocuments({ hospital: h._id });
            const jobs = await Job.find({ hospital: h._id }).select('_id');
            const appCount = await JobApplication.countDocuments({ job: { $in: jobs.map(j => j._id) } });

            return {
                id: h._id,
                name: h.hospitalName || '—',
                type: h.hospitalType || '—',
                totalRevenue,
                platformFees: Math.round(totalRevenue * 0.10),
                netRevenue: Math.round(totalRevenue * 0.90),
                totalVacancies: jobCount,
                totalApplications: appCount,
            };
        }));

        rows.sort((a, b) => b.totalRevenue - a.totalRevenue);

        const totalRevenue = rows.reduce((s, r) => s + r.totalRevenue, 0);
        const totalFees = rows.reduce((s, r) => s + r.platformFees, 0);

        res.json({
            statuscode: 0, status: 'success',
            data: { hospitals: rows, totalRevenue, totalFees, netRevenue: totalRevenue - totalFees }
        });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};
