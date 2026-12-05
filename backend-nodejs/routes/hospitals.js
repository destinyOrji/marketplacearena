const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { protect } = require('../middleware/auth');
const { requireVerification } = require('../middleware/requireVerification');
const Hospital = require('../models/Hospital');
const User = require('../models/User');
const { sendInvoiceEmail } = require('../services/emailService');

// Configure multer for hospital image uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, '../uploads/hospitals');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        cb(null, 'hospital-' + Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (/jpeg|jpg|png|gif|webp/.test(file.mimetype)) cb(null, true);
        else cb(new Error('Only image files allowed'));
    }
});

// Hospital dashboard stats
router.get('/dashboard-stats', protect, requireVerification, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const JobApplication = require('../models/JobApplication');
        const hospital = await Hospital.findOne({ user: req.user._id });

        let activeVacancies = 0, totalVacancies = 0, totalApplications = 0, pendingApplications = 0;

        if (hospital) {
            activeVacancies = await Job.countDocuments({ hospital: hospital._id, status: 'active' });
            totalVacancies = await Job.countDocuments({ hospital: hospital._id });
            const jobs = await Job.find({ hospital: hospital._id }).select('_id');
            const jobIds = jobs.map(j => j._id);
            totalApplications = await JobApplication.countDocuments({ job: { $in: jobIds } });
            pendingApplications = await JobApplication.countDocuments({ job: { $in: jobIds }, status: 'pending' });
        }

        // Staff count
        const Professional = require('../models/Professional');
        const totalStaff = hospital
            ? await Professional.countDocuments({ addedByHospital: hospital._id })
            : 0;

        res.json({
            success: true,
            data: {
                totalBeds: hospital ? hospital.totalBeds : 0,
                availableBeds: hospital ? hospital.availableBeds : 0,
                icuBeds: hospital ? hospital.icuBeds : 0,
                totalPatients: hospital ? hospital.totalPatients : 0,
                totalAppointments: hospital ? hospital.totalAppointments : 0,
                averageRating: hospital ? hospital.averageRating : 0,
                totalReviews: hospital ? hospital.totalReviews : 0,
                isVerified: hospital ? hospital.isVerified : false,
                emergencyServices: hospital ? hospital.emergencyServices : false,
                activeVacancies,
                totalVacancies,
                totalApplications,
                pendingApplications,
                active_vacancies: activeVacancies,
                total_vacancies: totalVacancies,
                total_applications: totalApplications,
                pending_applications: pendingApplications,
                totalStaff,
            }
        });
    } catch (error) {
        console.error('Error fetching hospital stats:', error);
        res.json({ success: true, data: {} });
    }
});

// Get hospital profile
router.get('/profile', protect, async (req, res) => {
    try {
        const hospital = await Hospital.findOne({ user: req.user._id }).populate('user', '-password');
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital profile not found' });
        }
        res.json({ success: true, data: hospital });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get hospital verification status
router.get('/verification-status', protect, async (req, res) => {
    try {
        const h = await Hospital.findOne({ user: req.user._id }).select('isVerified profileSubmitted submittedAt hospitalName hospitalType phone');
        const profileComplete = !!(h?.hospitalName && h?.hospitalType && h?.phone);
        res.json({ success: true, data: { isVerified: h?.isVerified || false, profileSubmitted: h?.profileSubmitted || false, profileComplete, submittedAt: h?.submittedAt || null } });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Submit hospital profile for admin review
router.post('/submit-for-review', protect, async (req, res) => {
    try {
        const hospital = await Hospital.findOne({ user: req.user._id });
        if (!hospital) return res.status(404).json({ success: false, message: 'Profile not found' });
        if (hospital.isVerified) return res.json({ success: true, message: 'Already verified' });

        const missing = [];
        if (!hospital.hospitalName)  missing.push('Hospital Name');
        if (!hospital.hospitalType)  missing.push('Hospital Type');
        if (!hospital.phone)         missing.push('Phone Number');
        if (missing.length) return res.status(400).json({ success: false, message: `Complete profile first: ${missing.join(', ')}` });

        await Hospital.findOneAndUpdate({ user: req.user._id }, { profileSubmitted: true, submittedAt: new Date() });

        const User = require('../models/User');
        const Notification = require('../models/Notification');
        const admins = await User.find({ role: { $in: ['admin','super_admin'] } }).select('_id');
        const u = await User.findById(req.user._id).select('firstName lastName');
        for (const a of admins) {
            await Notification.create({ user: a._id, title: 'Hospital Profile Submitted', message: `${u?.firstName} ${u?.lastName} submitted their hospital profile for verification.`, type: 'general', isRead: false }).catch(() => {});
        }
        res.json({ success: true, message: 'Profile submitted for review. You will be notified once verified.' });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Upload profile picture
router.post('/upload-photo', protect, upload.single('photo'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No file uploaded' });
        }
        
        const photoUrl = `/uploads/hospitals/${req.file.filename}`;
        
        res.json({ 
            success: true, 
            data: { photoUrl },
            message: 'Photo uploaded successfully' 
        });
    } catch (error) {
        console.error('Error uploading photo:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update hospital profile
router.put('/profile/update', protect, async (req, res) => {
    try {
        // Whitelist safe fields only - prevent mass assignment
        const allowedFields = [
            'hospitalName', 'phone', 'email', 'address', 'city', 'state', 'country',
            'website', 'description', 'specializations', 'services', 'operatingHours',
            'emergencyServices', 'totalBeds', 'availableBeds', 'icuBeds',
            'profileImage', 'logo', 'licenseNumber', 'licenseExpiry',
            'contactPerson', 'contactPhone', 'contactEmail',
            'facilities', 'departments', 'acceptedInsurance', 'paymentMethods'
        ];

        const updateData = {};
        allowedFields.forEach(field => {
            if (req.body[field] !== undefined) {
                updateData[field] = req.body[field];
            }
        });

        // ── Normalise departments — frontend sends strings, model stores objects ──
        if (Array.isArray(updateData.departments)) {
            updateData.departments = updateData.departments.map(d =>
                typeof d === 'string' ? { name: d, headOfDepartment: '' } : d
            );
        }

        const hospital = await Hospital.findOneAndUpdate(
            { user: req.user._id },
            { $set: updateData },
            { new: true, runValidators: false }  // runValidators off to allow partial updates
        );
        
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital not found' });
        }
        
        res.json({ success: true, data: hospital, message: 'Profile updated successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Vacancies Management (alias for jobs)
router.get('/vacancies', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const JobApplication = require('../models/JobApplication');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.json({ 
                statuscode: 0,
                status: 'success',
                data: { vacancies: [], pagination: { total: 0, page: 1, page_size: 10, total_pages: 0 } }
            });
        }

        const { page = 1, page_size = 10, status, department, search } = req.query;
        const skip = (page - 1) * page_size;

        let query = { hospital: hospital._id };
        if (status) query.status = status;
        if (department) query.department = department;
        if (search) {
            query.$or = [
                { jobTitle: { $regex: search, $options: 'i' } },
                { department: { $regex: search, $options: 'i' } }
            ];
        }

        const vacancies = await Job.find(query)
            .skip(skip)
            .limit(parseInt(page_size))
            .sort({ createdAt: -1 });

        // Aggregate application counts for all vacancies
        const vacancyIds = vacancies.map(v => v._id);
        const applicationCounts = await JobApplication.aggregate([
            { $match: { job: { $in: vacancyIds } } },
            { $group: { _id: '$job', count: { $sum: 1 } } }
        ]);

        // Create a map for quick lookup
        const countMap = {};
        applicationCounts.forEach(item => {
            countMap[item._id.toString()] = item.count;
        });

        // Add application count to each vacancy
        const vacanciesWithCounts = vacancies.map(vacancy => {
            const vacancyObj = vacancy.toObject();
            vacancyObj.applicationsCount = countMap[vacancy._id.toString()] || 0;
            vacancyObj.applications_count = countMap[vacancy._id.toString()] || 0; // Legacy snake_case
            return vacancyObj;
        });

        const total = await Job.countDocuments(query);

        res.json({ 
            statuscode: 0,
            status: 'success',
            data: { 
                vacancies: vacanciesWithCounts, 
                pagination: { 
                    total, 
                    page: parseInt(page), 
                    page_size: parseInt(page_size), 
                    total_pages: Math.ceil(total / page_size) 
                } 
            }
        });
    } catch (error) {
        console.error('Error fetching vacancies:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

// Hospital pays to post a vacancy (admin collects 10%)
router.post('/vacancies/pay', protect, async (req, res) => {
    try {
        const { initializeTransaction } = require('../services/paystackService');
        const { vacancyId, amount } = req.body;

        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        const fee = amount || await (async () => {
            try {
                const PlatformSettings = require('../models/PlatformSettings');
                const s = await PlatformSettings.findOne({ key: 'vacancyPostingFee' });
                return s?.value ?? 5000;
            } catch { return 5000; }
        })(); // Dynamic fee from admin settings
        const reference = `VAC-${vacancyId || 'NEW'}-${Date.now()}`;

        const paystackResponse = await initializeTransaction(
            user.email,
            fee,
            reference,
            { vacancyId: vacancyId || '', type: 'vacancy_posting', hospitalId: user._id.toString() }
        );

        if (!paystackResponse.status) {
            return res.status(500).json({ success: false, message: 'Failed to initialize payment' });
        }

        res.json({
            success: true,
            data: {
                authorizationUrl: paystackResponse.data.authorization_url,
                reference: paystackResponse.data.reference,
                amount: fee,
            }
        });
    } catch (error) {
        console.error('Vacancy payment error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.post('/vacancies/create/', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const { initializeTransaction } = require('../services/paystackService');
        const hospital = await Hospital.findOne({ user: req.user._id }).populate('user', 'firstName lastName email');
        
        if (!hospital) {
            return res.status(404).json({ statuscode: 1, status: 'error', message: 'Hospital profile not found' });
        }

        // Block unverified hospitals from posting vacancies
        if (!hospital.isVerified) {
            return res.status(403).json({
                statuscode: 1, status: 'error',
                message: 'Your hospital must be verified before posting vacancies. Please complete verification first.'
            });
        }

        // Map frontend snake_case fields to model camelCase
        const jobData = {
            hospital: hospital._id,
            jobTitle: req.body.jobTitle || req.body.job_title,
            department: req.body.department,
            jobDescription: req.body.jobDescription || req.body.job_description,
            requiredQualifications: req.body.requiredQualifications || req.body.required_qualifications || [],
            experienceLevel: req.body.experienceLevel || req.body.experience_level || 'mid',
            minimumExperienceYears: req.body.minimumExperienceYears || req.body.minimum_experience_years || 0,
            employmentType: req.body.employmentType || req.body.employment_type || 'full_time',
            salaryRangeMin: req.body.salaryRangeMin || req.body.salary_range_min,
            salaryRangeMax: req.body.salaryRangeMax || req.body.salary_range_max,
            salaryCurrency: req.body.salaryCurrency || req.body.salary_currency || 'NGN',
            benefits: req.body.benefits || [],
            numberOfPositions: req.body.numberOfPositions || req.body.number_of_positions || 1,
            applicationDeadline: req.body.applicationDeadline || req.body.application_deadline,
            status: 'draft', // Always create as draft first
            paymentStatus: 'pending'
        };

        const job = await Job.create(jobData);

        // Initialize payment with Paystack - use admin-configured fee
        const fee = await (async () => {
            try {
                const PlatformSettings = require('../models/PlatformSettings');
                const s = await PlatformSettings.findOne({ key: 'vacancyPostingFee' });
                return s?.value ?? 5000;
            } catch { return 5000; }
        })();
        const reference = `VAC-${job._id}-${Date.now()}`;
        const FRONTEND_URL = process.env.FRONTEND_URL || 'https://healthmarketarena.com';

        const paystackResponse = await initializeTransaction(
            hospital.user.email,
            fee,
            reference,
            { 
                vacancyId: job._id.toString(), 
                type: 'vacancy_posting', 
                hospitalId: hospital._id.toString() 
            },
            `${FRONTEND_URL}/hospital/vacancies/payment/callback?reference=${reference}`
        );

        if (!paystackResponse.status) {
            // If payment initialization fails, delete the draft job
            await Job.findByIdAndDelete(job._id);
            return res.status(500).json({ 
                statuscode: 1, 
                status: 'error', 
                message: 'Failed to initialize payment' 
            });
        }

        res.status(201).json({ 
            statuscode: 0, 
            status: 'success', 
            data: {
                vacancy: job,
                payment: {
                    authorizationUrl: paystackResponse.data.authorization_url,
                    reference: paystackResponse.data.reference,
                    amount: fee
                }
            },
            message: 'Vacancy created. Please complete payment to publish.' 
        });

        // Send invoice email (non-blocking — after response is sent)
        sendInvoiceEmail(hospital.user.email, {
            firstName:     hospital.user.firstName || hospital.user.email.split('@')[0],
            invoiceNumber: `INV-VAC-${job._id.toString().slice(-8).toUpperCase()}`,
            description:   `Job Vacancy Posting — ${job.jobTitle || 'Healthcare Position'}`,
            amount:        fee,
            currency:      'NGN',
            dueDate:       new Date(Date.now() + 24 * 60 * 60 * 1000),
            paymentUrl:    paystackResponse.data.authorization_url,
        }).catch(err => console.error('Vacancy invoice email failed:', err.message));
    } catch (error) {
        console.error('Error creating vacancy:', error);
        res.status(500).json({ statuscode: 1, status: 'error', message: error.message });
    }
});

router.get('/vacancies/:id', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Hospital profile not found' 
            });
        }

        const vacancy = await Job.findOne({ _id: req.params.id, hospital: hospital._id });

        if (!vacancy) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Vacancy not found' 
            });
        }

        res.json({ 
            statuscode: 0,
            status: 'success',
            data: vacancy 
        });
    } catch (error) {
        console.error('Error fetching vacancy:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

router.post('/vacancies/create', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Hospital profile not found' 
            });
        }

        const jobData = {
            hospital: hospital._id,
            ...req.body
        };

        const vacancy = await Job.create(jobData);
        res.status(201).json({ 
            statuscode: 0,
            status: 'success',
            data: vacancy, 
            message: 'Vacancy created successfully' 
        });
    } catch (error) {
        console.error('Error creating vacancy:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

router.put('/vacancies/:id/update', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Hospital not found' 
            });
        }

        // Whitelist vacancy fields - prevent mass assignment
        const allowedVacancyFields = [
            'jobTitle', 'department', 'jobDescription', 'requiredQualifications',
            'experienceLevel', 'minimumExperienceYears', 'employmentType',
            'salaryRangeMin', 'salaryRangeMax', 'salaryCurrency', 'benefits',
            'numberOfPositions', 'applicationDeadline', 'skills', 'location'
        ];
        const updateData = {};
        allowedVacancyFields.forEach(field => {
            if (req.body[field] !== undefined) updateData[field] = req.body[field];
        });

        const vacancy = await Job.findOneAndUpdate(
            { _id: req.params.id, hospital: hospital._id },
            { $set: updateData },
            { new: true, runValidators: true }
        );

        if (!vacancy) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Vacancy not found' 
            });
        }

        res.json({ 
            statuscode: 0,
            status: 'success',
            data: vacancy, 
            message: 'Vacancy updated successfully' 
        });
    } catch (error) {
        console.error('Error updating vacancy:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

router.patch('/vacancies/:id/status', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Hospital not found' 
            });
        }

        // Only allow hospitals to set these statuses manually
        const allowedStatuses = ['draft', 'active', 'paused', 'closed'];
        if (!req.body.status || !allowedStatuses.includes(req.body.status)) {
            return res.status(400).json({
                statuscode: 1,
                status: 'error',
                message: `Invalid status. Allowed: ${allowedStatuses.join(', ')}`
            });
        }

        const vacancy = await Job.findOneAndUpdate(
            { _id: req.params.id, hospital: hospital._id },
            { $set: { status: req.body.status } },
            { new: true }
        );

        if (!vacancy) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Vacancy not found' 
            });
        }

        res.json({ 
            statuscode: 0,
            status: 'success',
            data: vacancy, 
            message: 'Vacancy status updated successfully' 
        });
    } catch (error) {
        console.error('Error updating vacancy status:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

router.delete('/vacancies/:id/delete', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Hospital not found' 
            });
        }

        const vacancy = await Job.findOneAndDelete({ 
            _id: req.params.id, 
            hospital: hospital._id 
        });

        if (!vacancy) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Vacancy not found' 
            });
        }

        res.json({ 
            statuscode: 0,
            status: 'success',
            message: 'Vacancy deleted successfully' 
        });
    } catch (error) {
        console.error('Error deleting vacancy:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

router.get('/vacancies/:id/applications', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const JobApplication = require('../models/JobApplication');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Hospital not found' 
            });
        }

        const vacancy = await Job.findOne({ _id: req.params.id, hospital: hospital._id });
        if (!vacancy) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Vacancy not found' 
            });
        }

        const { status } = req.query;
        let query = { job: vacancy._id };
        if (status) query.status = status;

        const applications = await JobApplication.find(query)
            .populate({
                path: 'professional',
                populate: {
                    path: 'user',
                    select: 'firstName lastName email'
                }
            })
            .sort({ createdAt: -1 });

        res.json({ 
            statuscode: 0,
            status: 'success',
            data: {
                vacancy_id: vacancy._id,
                job_title: vacancy.jobTitle,
                applications,
                total_count: applications.length
            }
        });
    } catch (error) {
        console.error('Error fetching vacancy applications:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

router.get('/vacancies/:id/stats', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const JobApplication = require('../models/JobApplication');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Hospital not found' 
            });
        }

        const vacancy = await Job.findOne({ _id: req.params.id, hospital: hospital._id });
        if (!vacancy) {
            return res.status(404).json({ 
                statuscode: 1,
                status: 'error',
                message: 'Vacancy not found' 
            });
        }

        const applications = await JobApplication.find({ job: vacancy._id });
        const stats = {
            total_applications: applications.length,
            pending: applications.filter(a => a.status === 'pending').length,
            reviewing: applications.filter(a => a.status === 'reviewing').length,
            accepted: applications.filter(a => a.status === 'accepted').length,
            rejected: applications.filter(a => a.status === 'rejected').length,
            views: vacancy.views || 0
        };

        res.json({ 
            statuscode: 0,
            status: 'success',
            data: stats 
        });
    } catch (error) {
        console.error('Error fetching vacancy stats:', error);
        res.status(500).json({ 
            statuscode: 1,
            status: 'error',
            message: error.message 
        });
    }
});

// Job Postings Management (legacy support)
router.get('/jobs', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.json({ success: true, data: [] });
        }

        const jobs = await Job.find({ hospital: hospital._id })
            .sort({ createdAt: -1 });

        res.json({ success: true, data: jobs });
    } catch (error) {
        console.error('Error fetching jobs:', error);
        res.json({ success: true, data: [] });
    }
});

router.post('/jobs/create', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital profile not found' });
        }

        const jobData = {
            hospital: hospital._id,
            ...req.body
        };

        const job = await Job.create(jobData);
        res.status(201).json({ 
            success: true, 
            data: job, 
            message: 'Job posted successfully' 
        });
    } catch (error) {
        console.error('Error creating job:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/jobs/:id/update', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital not found' });
        }

        // Whitelist job fields
        const allowedJobFields = [
            'jobTitle', 'department', 'jobDescription', 'requiredQualifications',
            'experienceLevel', 'minimumExperienceYears', 'employmentType',
            'salaryRangeMin', 'salaryRangeMax', 'salaryCurrency', 'benefits',
            'numberOfPositions', 'applicationDeadline', 'skills', 'location'
        ];
        const updateData = {};
        allowedJobFields.forEach(field => {
            if (req.body[field] !== undefined) updateData[field] = req.body[field];
        });

        const job = await Job.findOneAndUpdate(
            { _id: req.params.id, hospital: hospital._id },
            { $set: updateData },
            { new: true, runValidators: true }
        );

        if (!job) {
            return res.status(404).json({ success: false, message: 'Job not found' });
        }

        res.json({ success: true, data: job, message: 'Job updated successfully' });
    } catch (error) {
        console.error('Error updating job:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.delete('/jobs/:id/delete', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital not found' });
        }

        const job = await Job.findOneAndDelete({ 
            _id: req.params.id, 
            hospital: hospital._id 
        });

        if (!job) {
            return res.status(404).json({ success: false, message: 'Job not found' });
        }

        res.json({ success: true, message: 'Job deleted successfully' });
    } catch (error) {
        console.error('Error deleting job:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Applications Management
router.get('/applications', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        const Job = require('../models/Job');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.json({ success: true, data: [] });
        }

        // Get all jobs for this hospital
        const jobs = await Job.find({ hospital: hospital._id });
        const jobIds = jobs.map(j => j._id);

        // Get applications for these jobs - populate full professional profile including documents
        const applications = await JobApplication.find({ job: { $in: jobIds } })
            .populate({
                path: 'professional',
                select: 'professionalType specialization yearsOfExperience licenseNumber licenseDocument resumeFile profilePicture qualifications certifications skills bio phone address city state country isVerified',
                populate: {
                    path: 'user',
                    select: 'firstName lastName email phone'
                }
            })
            .populate('job', 'jobTitle department')
            .sort({ createdAt: -1 });

        res.json({ success: true, data: applications });
    } catch (error) {
        console.error('Error fetching applications:', error);
        res.json({ success: true, data: [] });
    }
});

router.put('/applications/:id/accept', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        const Notification = require('../models/Notification');
        
        const { onboarding } = req.body;
        
        // Build update object
        const updateData = {
            status: 'accepted',
            reviewedAt: new Date()
        };
        
        // Add onboarding details if provided
        if (onboarding) {
            updateData.onboarding = {
                startDate: onboarding.startDate || null,
                interviewDate: onboarding.interviewDate || null,
                interviewTime: onboarding.interviewTime || '',
                interviewLocation: onboarding.interviewLocation || '',
                contactPerson: onboarding.contactPerson || '',
                contactPhone: onboarding.contactPhone || '',
                contactEmail: onboarding.contactEmail || '',
                additionalNotes: onboarding.additionalNotes || '',
                documentsRequired: onboarding.documentsRequired || [],
                onboardingInstructions: onboarding.onboardingInstructions || ''
            };
        }
        
        const application = await JobApplication.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true }
        ).populate({
            path: 'professional',
            populate: { path: 'user', select: '_id firstName lastName' }
        }).populate('job', 'jobTitle');

        if (!application) {
            return res.status(404).json({ success: false, message: 'Application not found' });
        }

        // Send notification to professional
        if (application.professional?.user?._id) {
            const hospital = await Hospital.findOne({ user: req.user._id });
            const hospitalName = hospital?.hospitalName || 'Hospital';
            const jobTitle = application.job?.jobTitle || 'Position';
            
            let notificationMessage = `Congratulations! ${hospitalName} has accepted your application for ${jobTitle}.`;
            
            // Add interview info to notification if provided
            if (onboarding?.interviewDate) {
                notificationMessage += ` You have an interview scheduled.`;
            }
            
            await Notification.create({
                user: application.professional.user._id,
                title: 'Application Accepted! 🎉',
                message: notificationMessage,
                type: 'job_accepted',
                data: {
                    applicationId: application._id,
                    jobId: application.job._id || application.job,
                    jobTitle: jobTitle,
                    hospitalName: hospitalName,
                    hospitalId: hospital?._id,
                    hasOnboardingDetails: !!onboarding
                }
            });
        }

        res.json({ 
            success: true, 
            data: application,
            message: 'Application accepted successfully' 
        });

        // ── Auto-add professional as hospital staff (Issue 5) ─────────────────
        // Do this AFTER responding so it doesn't block
        try {
            const Professional = require('../models/Professional');
            const User = require('../models/User');
            const hospital = await Hospital.findOne({ user: req.user._id });

            if (hospital && application.professional?._id) {
                await Professional.findByIdAndUpdate(application.professional._id, {
                    hospital:           hospital._id,
                    addedByHospital:    hospital._id,
                    isHospitalStaff:    true,
                    hospitalDepartment: application.job?.department || '',
                });
            }
        } catch (staffErr) {
            console.error('Auto-add staff error (non-fatal):', staffErr.message);
        }
    } catch (error) {
        console.error('Error accepting application:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/applications/:id/reject', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        
        const application = await JobApplication.findByIdAndUpdate(
            req.params.id,
            { status: 'rejected' },
            { new: true }
        );

        if (!application) {
            return res.status(404).json({ success: false, message: 'Application not found' });
        }

        res.json({ 
            success: true, 
            data: application,
            message: 'Application rejected' 
        });
    } catch (error) {
        console.error('Error rejecting application:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Send message to professional after accepting application
router.post('/applications/:id/message', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        const Notification = require('../models/Notification');
        const { message } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({ success: false, message: 'Message is required' });
        }

        // Find the application and populate professional + job
        const application = await JobApplication.findById(req.params.id)
            .populate({ path: 'professional', populate: { path: 'user', select: '_id firstName lastName' } })
            .populate('job', 'jobTitle');

        if (!application) {
            return res.status(404).json({ success: false, message: 'Application not found' });
        }

        // Verify the hospital owns this application
        const Job = require('../models/Job');
        const Hospital = require('../models/Hospital');
        const hospital = await Hospital.findOne({ user: req.user._id });
        if (!hospital) {
            return res.status(403).json({ success: false, message: 'Hospital not found' });
        }
        const job = await Job.findOne({ _id: application.job, hospital: hospital._id });
        if (!job) {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }

        const professionalUserId = application.professional?.user?._id;
        if (!professionalUserId) {
            return res.status(400).json({ success: false, message: 'Professional user not found' });
        }

        // Create notification for the professional
        await Notification.create({
            user: professionalUserId,
            title: `Message from ${hospital.hospitalName}`,
            message: message.trim(),
            type: 'general',
            data: {
                applicationId: application._id,
                jobId: application.job._id || application.job,
                jobTitle: application.job?.jobTitle || '',
                hospitalName: hospital.hospitalName,
                hospitalId: hospital._id,
                messageType: 'hospital_message'
            }
        });

        res.json({ success: true, message: 'Message sent successfully' });
    } catch (error) {
        console.error('Error sending message:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Appointments
router.get('/appointments', protect, async (req, res) => {
    try {
        const Appointment = require('../models/Appointment');
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.json({ success: true, data: [] });
        }

        const appointments = await Appointment.find({ hospital: hospital._id })
            .populate({
                path: 'client',
                populate: {
                    path: 'user',
                    select: 'firstName lastName email'
                }
            })
            .populate({
                path: 'professional',
                populate: {
                    path: 'user',
                    select: 'firstName lastName email'
                }
            })
            .sort({ scheduledDate: -1 });

        res.json({ success: true, data: appointments });
    } catch (error) {
        console.error('Error fetching appointments:', error);
        res.json({ success: true, data: [] });
    }
});

// Departments Management
router.get('/departments', protect, async (req, res) => {
    try {
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.json({ success: true, data: [] });
        }

        res.json({ success: true, data: hospital.departments || [] });
    } catch (error) {
        console.error('Error fetching departments:', error);
        res.json({ success: true, data: [] });
    }
});

router.post('/departments/add', protect, async (req, res) => {
    try {
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital not found' });
        }

        hospital.departments.push(req.body);
        await hospital.save();

        res.status(201).json({ 
            success: true, 
            data: hospital.departments,
            message: 'Department added successfully' 
        });
    } catch (error) {
        console.error('Error adding department:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Services Management
router.get('/services', protect, async (req, res) => {
    try {
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.json({ success: true, data: [] });
        }

        res.json({ success: true, data: hospital.services || [] });
    } catch (error) {
        console.error('Error fetching services:', error);
        res.json({ success: true, data: [] });
    }
});

router.post('/services/add', protect, async (req, res) => {
    try {
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital not found' });
        }

        hospital.services.push(req.body);
        await hospital.save();

        res.status(201).json({ 
            success: true, 
            data: hospital.services,
            message: 'Service added successfully' 
        });
    } catch (error) {
        console.error('Error adding service:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Settings
router.get('/settings', protect, async (req, res) => {
    try {
        const hospital = await Hospital.findOne({ user: req.user._id });
        
        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital not found' });
        }

        res.json({ 
            success: true, 
            data: {
                operatingHours: hospital.operatingHours || {},
                emergencyServices: hospital.emergencyServices || false,
                acceptedInsurance: hospital.acceptedInsurance || [],
                paymentMethods: hospital.paymentMethods || []
            }
        });
    } catch (error) {
        console.error('Error fetching settings:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/settings/update', protect, async (req, res) => {
    try {
        // Whitelist settings fields only
        const allowedSettingsFields = [
            'hospitalName', 'phone', 'email', 'address', 'city', 'state', 'country',
            'website', 'description', 'operatingHours', 'emergencyServices',
            'totalBeds', 'availableBeds', 'icuBeds', 'specializations', 'services',
            'contactPerson', 'contactPhone', 'contactEmail', 'licenseNumber', 'licenseExpiry'
        ];
        const updateData = {};
        allowedSettingsFields.forEach(field => {
            if (req.body[field] !== undefined) updateData[field] = req.body[field];
        });

        const hospital = await Hospital.findOneAndUpdate(
            { user: req.user._id },
            { $set: updateData },
            { new: true, runValidators: true }
        );

        if (!hospital) {
            return res.status(404).json({ success: false, message: 'Hospital not found' });
        }

        res.json({ 
            success: true, 
            data: hospital,
            message: 'Settings updated successfully' 
        });
    } catch (error) {
        console.error('Error updating settings:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Change password
router.put('/profile/password', protect, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: 'Both passwords are required' });
        }
        const user = await User.findById(req.user._id);
        const isValid = await user.comparePassword(currentPassword);
        if (!isValid) return res.status(400).json({ success: false, message: 'Current password is incorrect' });
        user.password = newPassword;
        await user.save();
        res.json({ success: true, message: 'Password changed successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ─── Hospital Analytics ────────────────────────────────────────────────────────
router.get('/analytics', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const JobApplication = require('../models/JobApplication');

        const hospital = await Hospital.findOne({ user: req.user._id });
        if (!hospital) {
            return res.json({
                success: true,
                data: {
                    totalVacancies: 0, activeVacancies: 0, closedVacancies: 0,
                    totalApplications: 0, pendingApplications: 0, shortlistedApplications: 0,
                    acceptedApplications: 0, rejectedApplications: 0,
                    acceptanceRate: 0, fillRate: 0,
                    bedOccupancyRate: 0, totalBeds: 0, availableBeds: 0, icuBeds: 0,
                    averageRating: 0, totalReviews: 0,
                    topDepartments: [], vacancyTrend: []
                }
            });
        }

        const { period = 'month' } = req.query;
        const now = new Date();
        const cutoff = new Date();
        if (period === 'week') cutoff.setDate(now.getDate() - 7);
        else if (period === 'month') cutoff.setMonth(now.getMonth() - 1);
        else if (period === 'quarter') cutoff.setMonth(now.getMonth() - 3);
        else cutoff.setFullYear(now.getFullYear() - 1);

        // All-time job counts
        const allJobs      = await Job.find({ hospital: hospital._id });
        const jobIds       = allJobs.map(j => j._id);
        const totalVacancies   = allJobs.length;
        const activeVacancies  = allJobs.filter(j => j.status === 'active').length;
        const closedVacancies  = allJobs.filter(j => j.status !== 'active').length;

        // Period job counts
        const periodJobs   = allJobs.filter(j => new Date(j.createdAt) >= cutoff);
        const periodJobIds = periodJobs.map(j => j._id);

        // Applications within period
        const periodApps  = await JobApplication.find({ job: { $in: periodJobIds } });
        const allApps     = await JobApplication.find({ job: { $in: jobIds } });

        const totalApplications      = periodApps.length;
        const pendingApplications    = periodApps.filter(a => a.status === 'pending').length;
        const shortlistedApplications = periodApps.filter(a => a.status === 'shortlisted').length;
        const acceptedApplications   = periodApps.filter(a => a.status === 'accepted' || a.status === 'hired').length;
        const rejectedApplications   = periodApps.filter(a => a.status === 'rejected').length;

        const acceptanceRate = totalApplications > 0
            ? Math.round((acceptedApplications / totalApplications) * 100) : 0;

        // Fill rate = active vacancies that got at least one application
        const vacanciesWithApps = new Set(periodApps.map(a => a.job?.toString())).size;
        const fillRate = periodJobIds.length > 0
            ? Math.round((vacanciesWithApps / periodJobIds.length) * 100) : 0;

        // Bed occupancy
        const totalBeds    = hospital.totalBeds || 0;
        const availableBeds = hospital.availableBeds || 0;
        const icuBeds      = hospital.icuBeds || 0;
        const bedOccupancyRate = totalBeds > 0
            ? Math.round(((totalBeds - availableBeds) / totalBeds) * 100) : 0;

        // Department breakdown (from all jobs in period)
        const deptMap = {};
        periodJobs.forEach(j => {
            const dept = j.department || j.specialty || 'General';
            deptMap[dept] = (deptMap[dept] || 0) + 1;
        });
        const topDepartments = Object.entries(deptMap)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([department, vacancies]) => {
                const deptJobIds = periodJobs
                    .filter(j => (j.department || j.specialty || 'General') === department)
                    .map(j => j._id.toString());
                const deptApps = periodApps.filter(a => deptJobIds.includes(a.job?.toString()));
                return {
                    department,
                    vacancies,
                    applications: deptApps.length,
                    accepted: deptApps.filter(a => a.status === 'accepted' || a.status === 'hired').length,
                };
            });

        // Monthly trend (last 6 months)
        const vacancyTrend = [];
        for (let i = 5; i >= 0; i--) {
            const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const monthEnd   = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
            const label = monthStart.toLocaleString('default', { month: 'short', year: '2-digit' });
            const monthVacancies = allJobs.filter(j => {
                const d = new Date(j.createdAt);
                return d >= monthStart && d <= monthEnd;
            }).length;
            const monthAppIds = allJobs
                .filter(j => { const d = new Date(j.createdAt); return d >= monthStart && d <= monthEnd; })
                .map(j => j._id);
            const monthApps = await JobApplication.countDocuments({ job: { $in: monthAppIds } });
            vacancyTrend.push({ label, vacancies: monthVacancies, applications: monthApps });
        }

        res.json({
            success: true,
            data: {
                totalVacancies, activeVacancies, closedVacancies,
                totalApplications, pendingApplications, shortlistedApplications,
                acceptedApplications, rejectedApplications,
                acceptanceRate, fillRate,
                bedOccupancyRate, totalBeds, availableBeds, icuBeds,
                averageRating: hospital.averageRating || 0,
                totalReviews: hospital.totalReviews || 0,
                allTimeApplications: allApps.length,
                topDepartments,
                vacancyTrend,
            }
        });
    } catch (error) {
        console.error('Hospital analytics error:', error);
        res.json({
            success: true,
            data: {
                totalVacancies: 0, activeVacancies: 0, closedVacancies: 0,
                totalApplications: 0, pendingApplications: 0, shortlistedApplications: 0,
                acceptedApplications: 0, rejectedApplications: 0,
                acceptanceRate: 0, fillRate: 0,
                bedOccupancyRate: 0, totalBeds: 0, availableBeds: 0, icuBeds: 0,
                averageRating: 0, totalReviews: 0, allTimeApplications: 0,
                topDepartments: [], vacancyTrend: []
            }
        });
    }
});

// ─── Missing hospital routes for full frontend compatibility ──────────────────

// Onboarding (alias for profile update)
router.post('/onboarding', protect, async (req, res) => {
    try {
        const allowedOnboardingFields = [
            'hospitalName', 'phone', 'address', 'city', 'state', 'country',
            'website', 'description', 'specializations', 'services', 'operatingHours',
            'emergencyServices', 'totalBeds', 'availableBeds', 'icuBeds',
            'licenseNumber', 'licenseExpiry', 'contactPerson', 'contactPhone', 'contactEmail'
        ];
        const updateData = {};
        allowedOnboardingFields.forEach(field => {
            if (req.body[field] !== undefined) updateData[field] = req.body[field];
        });

        const hospital = await Hospital.findOneAndUpdate(
            { user: req.user._id },
            { $set: updateData },
            { new: true, upsert: false, runValidators: true }
        );
        if (!hospital) return res.status(404).json({ success: false, message: 'Hospital not found' });
        res.json({ success: true, data: hospital, message: 'Onboarding completed' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Image upload (logo / facility photo)
router.post('/upload-image', protect, upload.single('image'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
        const imageUrl = `/uploads/hospitals/${req.file.filename}`;
        await Hospital.findOneAndUpdate({ user: req.user._id }, { $set: { logoUrl: imageUrl } });
        res.json({ success: true, data: { image_url: imageUrl }, message: 'Image uploaded successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Upload document — saves URL to the Hospital model field
router.post('/documents/upload', protect, upload.single('document'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
        const documentUrl  = `/uploads/hospitals/${req.file.filename}`;
        const documentType = req.body.documentType;
        const ALLOWED      = ['licenseDocument', 'registrationCertificate', 'accreditationDocument'];

        if (documentType && ALLOWED.includes(documentType)) {
            await Hospital.findOneAndUpdate(
                { user: req.user._id },
                { $set: { [documentType]: documentUrl } }
            );
        }

        res.json({ success: true, data: { documentUrl, documentType }, message: 'Document uploaded successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Application detail
router.get('/applications/:id', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        const hospital = await Hospital.findOne({ user: req.user._id });
        if (!hospital) return res.status(404).json({ success: false, message: 'Hospital not found' });

        const app = await JobApplication.findById(req.params.id)
            .populate({
                path: 'professional',
                select: 'professionalType specialization yearsOfExperience licenseNumber licenseDocument resumeFile profilePicture qualifications certifications skills bio phone address city state country isVerified',
                populate: {
                    path: 'user',
                    select: 'firstName lastName email phone'
                }
            })
            .populate({ path: 'job', select: 'jobTitle department' });

        if (!app) return res.status(404).json({ success: false, message: 'Application not found' });

        res.json({ success: true, data: app.toObject() });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update application status (PATCH /applications/:id/status/)
router.patch('/applications/:id/status', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        const { status } = req.body;
        const app = await JobApplication.findByIdAndUpdate(
            req.params.id,
            { status, reviewedAt: new Date() },
            { new: true }
        );
        if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
        res.json({ success: true, data: app, message: 'Status updated' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Review application (POST /applications/:id/review/)
router.post('/applications/:id/review', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        const { application_status, review_notes } = req.body;
        const app = await JobApplication.findByIdAndUpdate(
            req.params.id,
            { status: application_status || 'reviewing', reviewNotes: review_notes, reviewedAt: new Date() },
            { new: true }
        );
        if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
        res.json({ success: true, data: app, message: 'Application reviewed' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Send job offer (POST /applications/:id/send-offer/)
router.post('/applications/:id/send-offer', protect, async (req, res) => {
    try {
        const JobApplication = require('../models/JobApplication');
        const app = await JobApplication.findByIdAndUpdate(
            req.params.id,
            { status: 'offer_sent', offerDetails: req.body, offerSentAt: new Date() },
            { new: true }
        );
        if (!app) return res.status(404).json({ success: false, message: 'Application not found' });
        res.json({ success: true, data: app, message: 'Offer sent' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Application stats summary
router.get('/applications/stats', protect, async (req, res) => {
    try {
        const Job = require('../models/Job');
        const JobApplication = require('../models/JobApplication');
        const hospital = await Hospital.findOne({ user: req.user._id });
        if (!hospital) return res.json({ success: true, data: {} });

        const jobs = await Job.find({ hospital: hospital._id }).select('_id');
        const jobIds = jobs.map(j => j._id);
        const all = await JobApplication.find({ job: { $in: jobIds } });

        const stats = {
            total: all.length,
            pending: all.filter(a => a.status === 'pending').length,
            shortlisted: all.filter(a => a.status === 'shortlisted').length,
            accepted: all.filter(a => a.status === 'accepted' || a.status === 'hired').length,
            rejected: all.filter(a => a.status === 'rejected').length,
            offer_sent: all.filter(a => a.status === 'offer_sent').length,
        };
        res.json({ success: true, data: stats });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Billing / Subscription stubs (returns empty data gracefully)
router.get('/billing/subscription', protect, async (req, res) => {
    const hospital = await Hospital.findOne({ user: req.user._id }).catch(() => null);
    res.json({ success: true, data: hospital?.subscription || { plan: 'none', status: 'none' } });
});

router.post('/billing/subscribe', protect, async (req, res) => {
    res.json({ success: true, message: 'Subscription initiated — integrate with Paystack', data: null });
});

router.get('/billing/payments', protect, async (req, res) => {
    try {
        const Subscription = require('../models/Subscription');
        const { page = 1, page_size = 10 } = req.query;
        const skip  = (parseInt(page) - 1) * parseInt(page_size);

        // Find all subscriptions for this hospital user that have been paid
        const query = {
            user:          req.user._id,
            paymentStatus: { $in: ['completed', 'paid', 'active'] },
        };

        const [subs, total] = await Promise.all([
            Subscription.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(parseInt(page_size)),
            Subscription.countDocuments(query),
        ]);

        const payments = subs.map((s, i) => ({
            payment_id:      s._id.toString(),
            invoice_number:  `INV-${s._id.toString().slice(-8).toUpperCase()}`,
            payment_type:    'subscription',
            amount:          s.amount || 0,
            currency:        s.currency || 'NGN',
            payment_status:  s.paymentStatus === 'completed' || s.paymentStatus === 'paid' ? 'completed' : s.paymentStatus,
            initiated_at:    s.createdAt,
            plan:            s.planName || s.plan || '',
            reference:       s.paymentReference || '',
            invoice_url:     null,
        }));

        res.json({
            success: true,
            data: {
                payments,
                pagination: {
                    page:        parseInt(page),
                    page_size:   parseInt(page_size),
                    total_count: total,
                    total_pages: Math.ceil(total / parseInt(page_size)) || 1,
                },
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.get('/billing/payments/:id', protect, async (req, res) => {
    res.json({ success: true, data: null });
});

router.post('/billing/payments/initiate', protect, async (req, res) => {
    res.json({ success: true, message: 'Payment initiation — integrate with Paystack', data: null });
});

router.get('/billing/usage', protect, async (req, res) => {
    res.json({ success: true, data: { vacanciesPosted: 0, applicationsReceived: 0 } });
});

module.exports = router;
