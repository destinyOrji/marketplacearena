const User = require('../../models/User');
const Professional = require('../../models/Professional');
const Service = require('../../models/Service');
const Appointment = require('../../models/Appointment');

// Get all professionals with pagination and filters
exports.getProfessionals = async (req, res) => {
    try {
        const { page = 1, page_size = 10, search, professional_type, verification_status } = req.query;
        const skip = (page - 1) * page_size;

        // Build query for users
        let userQuery = { role: 'professional' };
        if (search) {
            userQuery.$or = [
                { firstName: { $regex: search, $options: 'i' } },
                { lastName: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }

        // Build query for professionals
        let professionalQuery = {};
        if (professional_type) {
            professionalQuery.professionalType = professional_type;
        }
        if (verification_status === 'verified') {
            professionalQuery.isVerified = true;
        } else if (verification_status === 'pending') {
            professionalQuery.isVerified = false;
        }

        // Get professionals with user data
        const professionals = await Professional.find(professionalQuery)
            .populate('user')
            .skip(skip)
            .limit(parseInt(page_size))
            .sort({ createdAt: -1 });

        // Filter by user search criteria
        let filteredProfessionals = professionals;
        if (search) {
            filteredProfessionals = professionals.filter(prof => {
                const user = prof.user;
                if (!user) return false;
                return user.firstName?.toLowerCase().includes(search.toLowerCase()) ||
                       user.lastName?.toLowerCase().includes(search.toLowerCase()) ||
                       user.email?.toLowerCase().includes(search.toLowerCase());
            });
        } else {
            // Always filter out orphaned records (user was deleted)
            filteredProfessionals = professionals.filter(prof => prof.user != null);
        }

        const total = await Professional.countDocuments(professionalQuery);

        const result = filteredProfessionals.map(prof => ({
            id: prof._id,
            user: {
                id: prof.user._id,
                userid: prof.user.userid,
                firstName: prof.user.firstName,
                lastName: prof.user.lastName,
                email: prof.user.email,
                status: prof.user.status,
                emailVerified: prof.user.emailVerified,
                createdAt: prof.user.createdAt
            },
            professionalType: prof.professionalType,
            licenseNumber: prof.licenseNumber,
            specialization: prof.specialization,
            yearsOfExperience: prof.yearsOfExperience,
            phone: prof.phone,
            isVerified: prof.isVerified,
            isAvailable: prof.isAvailable,
            averageRating: prof.averageRating,
            totalReviews: prof.totalReviews,
            totalAppointments: prof.totalAppointments,
            completedAppointments: prof.completedAppointments,
            createdAt: prof.createdAt
        }));

        res.json({
            statuscode: 0,
            status: 'success',
            message: 'Professionals retrieved successfully',
            data: result,
            pagination: {
                page: parseInt(page),
                page_size: parseInt(page_size),
                total,
                total_pages: Math.ceil(total / page_size)
            }
        });

    } catch (error) {
        console.error('Get professionals error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to get professionals',
            error: error.message
        });
    }
};

// Get professional by ID
exports.getProfessionalById = async (req, res) => {
    try {
        const { id } = req.params;
        
        console.log('=== Get Professional By ID ===');
        console.log('Requested ID:', id);
        console.log('ID type:', typeof id);
        console.log('ID length:', id?.length);

        // Validate ObjectId format
        if (!id || !id.match(/^[0-9a-fA-F]{24}$/)) {
            console.log('Invalid ID format');
            return res.status(400).json({ 
                statuscode: 1, 
                status: 'error', 
                message: `Invalid professional ID format. Received: ${id}` 
            });
        }

        const professional = await Professional.findById(id).populate('user');
        console.log('Professional found:', professional ? 'Yes' : 'No');
        
        if (!professional) {
            return res.status(404).json({
                statuscode: 1,
                status: 'error',
                message: 'Professional not found'
            });
        }

        // Get real appointment counts from Appointment model
        const Appointment = require('../../models/Appointment');
        const [totalAppointments, completedAppointments] = await Promise.all([
            Appointment.countDocuments({ professional: professional._id }),
            Appointment.countDocuments({ professional: professional._id, status: 'completed' }),
        ]);

        const result = {
            id: professional._id,
            user: {
                id: professional.user._id,
                userid: professional.user.userid,
                firstName: professional.user.firstName,
                lastName: professional.user.lastName,
                email: professional.user.email,
                status: professional.user.status,
                emailVerified: professional.user.emailVerified,
                createdAt: professional.user.createdAt,
                lastLogin: professional.user.lastLogin
            },
            professionalType: professional.professionalType,
            licenseNumber: professional.licenseNumber,
            specialization: professional.specialization,
            yearsOfExperience: professional.yearsOfExperience,
            qualifications: professional.qualifications,
            certifications: professional.certifications,
            skills: professional.skills,
            bio: professional.bio,
            phone: professional.phone,
            address: professional.address,
            city: professional.city,
            state: professional.state,
            country: professional.country,
            // Documents
            licenseDocument:  professional.licenseDocument  || null,
            identityDocument: professional.identityDocument || null,
            resumeFile:       professional.resumeFile       || null,
            profilePicture:   professional.profilePicture   || null,
            isVerified: professional.isVerified,
            verificationDate: professional.verificationDate,
            isAvailable: professional.isAvailable,
            consultationFee: professional.consultationFee,
            currency: professional.currency,
            averageRating: professional.averageRating,
            totalReviews: professional.totalReviews,
            totalAppointments,
            completedAppointments,
            createdAt: professional.createdAt,
            updatedAt: professional.updatedAt
        };

        res.json({
            statuscode: 0,
            status: 'success',
            data: result
        });

    } catch (error) {
        console.error('Get professional by ID error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to get professional details',
            error: error.message
        });
    }
};

// Update professional
exports.updateProfessional = async (req, res) => {
    try {
        const { id } = req.params;
        const updateData = req.body;

        const professional = await Professional.findById(id);
        if (!professional) {
            return res.status(404).json({
                statuscode: 1,
                status: 'error',
                message: 'Professional not found'
            });
        }

        // Update user fields if provided
        const userFields = ['firstName', 'lastName', 'email', 'status'];
        const userUpdate = {};
        userFields.forEach(field => {
            if (updateData[field] !== undefined) {
                userUpdate[field] = updateData[field];
            }
        });

        if (Object.keys(userUpdate).length > 0) {
            await User.findByIdAndUpdate(professional.user, userUpdate);
        }

        // Update professional fields
        const professionalFields = [
            'professionalType', 'licenseNumber', 'specialization', 'yearsOfExperience',
            'qualifications', 'certifications', 'skills', 'bio', 'phone', 'address',
            'city', 'state', 'country', 'isAvailable', 'consultationFee'
        ];
        const professionalUpdate = {};
        professionalFields.forEach(field => {
            if (updateData[field] !== undefined) {
                professionalUpdate[field] = updateData[field];
            }
        });

        if (Object.keys(professionalUpdate).length > 0) {
            await Professional.findByIdAndUpdate(id, professionalUpdate);
        }

        res.json({
            statuscode: 0,
            status: 'success',
            message: 'Professional updated successfully'
        });

    } catch (error) {
        console.error('Update professional error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to update professional',
            error: error.message
        });
    }
};

// Delete professional
exports.deleteProfessional = async (req, res) => {
    try {
        const { id } = req.params;

        const professional = await Professional.findById(id);
        if (!professional) {
            return res.status(404).json({
                statuscode: 1,
                status: 'error',
                message: 'Professional not found'
            });
        }

        // Delete professional profile
        await Professional.findByIdAndDelete(id);
        
        // Delete user
        await User.findByIdAndDelete(professional.user);

        res.json({
            statuscode: 0,
            status: 'success',
            message: 'Professional deleted successfully'
        });

    } catch (error) {
        console.error('Delete professional error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to delete professional',
            error: error.message
        });
    }
};

// Get professional services (placeholder)
exports.getProfessionalServices = async (req, res) => {
    try {
        const { id } = req.params;

        // Find the professional
        const professional = await Professional.findById(id);
        if (!professional) {
            return res.status(404).json({
                statuscode: 1,
                status: 'error',
                message: 'Professional not found'
            });
        }

        // Get all services for this professional
        const services = await Service.find({ professional: id })
            .sort({ createdAt: -1 });

        res.json({
            statuscode: 0,
            status: 'success',
            data: services
        });

    } catch (error) {
        console.error('Get professional services error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to get professional services',
            error: error.message
        });
    }
};

// Toggle service status
exports.toggleServiceStatus = async (req, res) => {
    try {
        const { id, serviceId } = req.params;
        const { is_active } = req.body;

        // Find the service
        const service = await Service.findOne({ 
            _id: serviceId, 
            professional: id 
        });

        if (!service) {
            return res.status(404).json({
                statuscode: 1,
                status: 'error',
                message: 'Service not found'
            });
        }

        // Update service status
        service.status = is_active ? 'active' : 'inactive';
        await service.save();

        res.json({
            statuscode: 0,
            status: 'success',
            message: 'Service status updated successfully',
            data: service
        });

    } catch (error) {
        console.error('Toggle service status error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to toggle service status',
            error: error.message
        });
    }
};

// Get professional applications
exports.getProfessionalApplications = async (req, res) => {
    try {
        const JobApplication = require('../../models/JobApplication');
        const Job = require('../../models/Job');
        const applications = await JobApplication.find({ professional: req.params.id })
            .populate({ path: 'job', populate: { path: 'hospital', select: 'hospitalName' } })
            .sort({ createdAt: -1 });
        res.json({ statuscode: 0, status: 'success', data: applications });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

// Get professional schedules
exports.getProfessionalSchedules = async (req, res) => {
    try {
        const Schedule = require('../../models/Schedule');
        const { id } = req.params;

        // id could be the Professional document _id OR the User _id
        // Try direct professional _id first, then fall back to looking up by user
        let schedules = await Schedule.find({ professional: id }).sort({ createdAt: -1 });

        if (!schedules.length) {
            // Try finding via User _id
            const professional = await Professional.findOne({ user: id }).select('_id');
            if (professional) {
                schedules = await Schedule.find({ professional: professional._id }).sort({ createdAt: -1 });
            }
        }

        res.json({ statuscode: 0, status: 'success', data: schedules, total: schedules.length });
    } catch (error) {
        console.error('Get schedules error:', error);
        res.json({ statuscode: 0, status: 'success', data: [] });
    }
};

// Get professional earnings
exports.getProfessionalEarnings = async (req, res) => {
    try {
        const appointments = await Appointment.find({ professional: req.params.id, status: 'completed' })
            .populate('service', 'title price')
            .sort({ updatedAt: -1 });
        const totalEarnings = appointments.reduce((sum, apt) => sum + (apt.consultationFee || apt.service?.price || 0), 0);
        const platformFees = totalEarnings * 0.1;
        res.json({
            statuscode: 0, status: 'success',
            data: {
                totalEarnings,
                platformFees,
                netEarnings: totalEarnings - platformFees,
                completedAppointments: appointments.length,
                appointments: appointments.map(apt => ({
                    id: apt._id,
                    date: apt.scheduledDate,
                    service: apt.service?.title || 'Consultation',
                    amount: apt.consultationFee || apt.service?.price || 0,
                    status: apt.paymentStatus
                }))
            }
        });
    } catch (error) {
        res.json({ statuscode: 0, status: 'success', data: { totalEarnings: 0, platformFees: 0, netEarnings: 0, completedAppointments: 0, appointments: [] } });
    }
};

// Get pending verifications
exports.getPendingVerifications = async (req, res) => {
    try {
        const pendingProfessionals = await Professional.find({ isVerified: false })
            .populate('user', 'firstName lastName email createdAt')
            .sort({ createdAt: -1 });

        const result = pendingProfessionals
            .filter(prof => prof.user != null)
            .map(prof => ({
            id: prof._id,
            user: prof.user,
            professionalType: prof.professionalType,
            licenseNumber: prof.licenseNumber,
            specialization: prof.specialization,
            yearsOfExperience: prof.yearsOfExperience,
            phone: prof.phone,
            createdAt: prof.createdAt
        }));

        res.json({
            statuscode: 0,
            status: 'success',
            data: result
        });

    } catch (error) {
        console.error('Get pending verifications error:', error);
        res.status(500).json({
            statuscode: 1,
            status: 'error',
            message: 'Failed to get pending verifications',
            error: error.message
        });
    }
};

// Get professional documents
exports.getProfessionalDocuments = async (req, res) => {
    try {
        const professional = await Professional.findById(req.params.id);
        if (!professional) {
            return res.status(404).json({ statuscode: 1, status: 'error', message: 'Professional not found' });
        }

        // Build document list from stored fields
        const documents = [];
        if (professional.licenseDocument) {
            documents.push({ type: 'license', name: 'License Document', url: professional.licenseDocument });
        }
        if (professional.identityDocument) {
            documents.push({ type: 'identity', name: 'Identity Document', url: professional.identityDocument });
        }
        if (professional.certifications && professional.certifications.length > 0) {
            professional.certifications.forEach((cert, i) => {
                if (cert.certificateUrl) {
                    documents.push({ type: 'certification', name: cert.name || `Certification ${i + 1}`, url: cert.certificateUrl });
                }
            });
        }

        res.json({ statuscode: 0, status: 'success', data: documents });
    } catch (error) {
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
};

// Verify professional
exports.verifyProfessional = async (req, res) => {
    try {
        const { id } = req.params;

        const professional = await Professional.findById(id);
        if (!professional) {
            return res.status(404).json({ statuscode: 1, status: 'error', message: 'Professional not found' });
        }

        professional.isVerified = true;
        professional.verificationDate = new Date();
        professional.verifiedBy = req.user._id;
        await professional.save();

        // Sync to User model so dashboard badge updates
        const userRecord = await User.findByIdAndUpdate(professional.user, {
            isVerified: true,
            verificationStatus: 'verified',
            status: 'active'
        }, { new: true });

        // Send approval email to the professional
        const { sendEmail } = require('../../services/emailService');
        const FRONTEND_URL = process.env.FRONTEND_URL || 'https://healthmarketarena.com';
        sendEmail({
            to:      userRecord?.email,
            subject: 'Your professional profile has been verified!',
            html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;padding:32px 24px;background:#fff;border-radius:12px;border:1px solid #e5e7eb;">
                <h2 style="color:#16a34a;">Profile Approved! ✅</h2>
                <p>Hi ${userRecord?.firstName || 'Professional'},</p>
                <p>Congratulations! Your professional profile on <strong>Health Market Arena</strong> has been reviewed and approved.</p>
                <p>You can now choose a subscription plan and start using the platform.</p>
                <a href="${FRONTEND_URL}/professional/subscription"
                   style="display:inline-block;background:#2563EB;color:#fff;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:700;font-size:15px;margin-top:16px;">
                   Choose Your Plan →
                </a>
                <p style="margin-top:24px;font-size:13px;color:#9CA3AF;">Health Market Arena</p>
            </div>`,
            text: `Hi ${userRecord?.firstName}, your profile has been approved! Visit ${FRONTEND_URL}/professional/subscription to choose a plan.`,
        }).catch(err => console.error('Approval email failed:', err.message));

        // Also send a notification
        const Notification = require('../../models/Notification');
        await Notification.create({
            user:    professional.user,
            title:   'Profile Approved!',
            message: 'Your professional profile has been verified. Choose a subscription plan to get started.',
            type:    'general',
            data:    { redirectTo: '/professional/subscription' },
            isRead:  false,
        }).catch(() => {});

        res.json({ statuscode: 0, status: 'success', message: 'Professional verified successfully' });

    } catch (error) {
        console.error('Verify professional error:', error);
        res.status(500).json({ statuscode: 1, status: 'error', message: 'Failed to verify professional', error: error.message });
    }
};

// Reject professional
exports.rejectProfessional = async (req, res) => {
    try {
        const { id } = req.params;

        const professional = await Professional.findById(id);
        if (!professional) {
            return res.status(404).json({ statuscode: 1, status: 'error', message: 'Professional not found' });
        }

        await Professional.findByIdAndUpdate(id, { isVerified: false });
        await User.findByIdAndUpdate(professional.user, {
            verificationStatus: 'rejected',
            status: 'inactive'
        });

        res.json({ statuscode: 0, status: 'success', message: 'Professional verification rejected' });
    } catch (error) {
        console.error('Reject professional error:', error);
        res.status(500).json({ statuscode: 1, status: 'error', message: 'Failed to reject professional', error: error.message });
    }
};