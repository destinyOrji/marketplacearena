const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { protect } = require('../middleware/auth');
const { requireVerification } = require('../middleware/requireVerification');
const Ambulance = require('../models/Ambulance');
const User = require('../models/User');

// Configure multer for ambulance uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, '../uploads/ambulance');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        cb(null, 'ambulance-' + Date.now() + path.extname(file.originalname));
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

// Dashboard stats
router.get('/dashboard-stats', protect, requireVerification, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });

        res.json({
            success: true,
            data: {
                totalBookings: ambulance ? ambulance.totalBookings : 0,
                completedBookings: ambulance ? ambulance.completedBookings : 0,
                activeVehicles: ambulance ? ambulance.vehicles.filter(v => v.isActive).length : 0,
                totalVehicles: ambulance ? ambulance.vehicles.length : 0,
                averageRating: ambulance ? ambulance.averageRating : 0,
                totalReviews: ambulance ? ambulance.totalReviews : 0,
                averageResponseTime: ambulance ? ambulance.averageResponseTime : 0,
                isVerified: ambulance ? ambulance.isVerified : false,
                isAvailable: ambulance ? ambulance.isAvailable : false,
            }
        });
    } catch (error) {
        console.error('Error fetching ambulance stats:', error);
        res.json({ success: true, data: {} });
    }
});

// Get ambulance profile
router.get('/profile', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id }).populate('user', '-password');
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance profile not found' });
        }
        
        // Format response to match frontend expectations and model structure
        const ambulanceData = {
            id: ambulance._id,
            user_id: ambulance.user._id,
            // Map both formats for compatibility
            provider_name: ambulance.serviceName,
            serviceName: ambulance.serviceName,
            service_type: ambulance.serviceType,
            serviceType: ambulance.serviceType,
            registration_number: ambulance.registrationNumber,
            licenseNumber: ambulance.registrationNumber,
            phone: ambulance.phone,
            emergency_number: ambulance.emergencyNumber,
            emergencyNumber: ambulance.emergencyNumber,
            email: ambulance.email || ambulance.user.email,
            // Address - support both flat and nested formats
            address: ambulance.baseAddress?.street || '',
            city: ambulance.baseAddress?.city || '',
            state: ambulance.baseAddress?.state || '',
            country: ambulance.baseAddress?.country || '',
            baseAddress: ambulance.baseAddress,
            // Verification status - map both formats
            isVerified: ambulance.isVerified,
            verification_status: ambulance.isVerified ? 'verified' : 'pending',
            verificationStatus: ambulance.isVerified ? 'verified' : 'pending',
            verificationDate: ambulance.verificationDate,
            // Operational status
            is_active: ambulance.isAvailable,
            is_online: ambulance.isAvailable,
            isAvailable: ambulance.isAvailable,
            // Documents — both camelCase and snake_case for compatibility
            licenseDocument:   ambulance.licenseDocument   || null,
            insuranceDocument: ambulance.insuranceDocument || null,
            license_document:   ambulance.licenseDocument   || null,
            insurance_document: ambulance.insuranceDocument || null,
            // Stats
            averageRating: ambulance.averageRating,
            totalReviews: ambulance.totalReviews,
            totalBookings: ambulance.totalBookings,
            completedBookings: ambulance.completedBookings,
            averageResponseTime: ambulance.averageResponseTime,
            // Arrays
            vehicles: ambulance.vehicles || [],
            staff: ambulance.staff || [],
            services: ambulance.services || [],
            coverageAreas: ambulance.coverageAreas || [],
            // Timestamps
            createdAt: ambulance.createdAt,
            updatedAt: ambulance.updatedAt,
            // User fields for compatibility
            role: ambulance.user.role,
            firstName: ambulance.user.firstName,
            organizationName: ambulance.serviceName
        };
        
        res.json({ success: true, data: ambulanceData });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get ambulance verification status
router.get('/verification-status', protect, async (req, res) => {
    try {
        const a = await Ambulance.findOne({ user: req.user._id }).select('isVerified profileSubmitted submittedAt serviceName serviceType phone emergencyNumber');
        const profileComplete = !!(a?.serviceName && a?.serviceType && a?.phone && a?.emergencyNumber);
        res.json({ success: true, data: { isVerified: a?.isVerified || false, profileSubmitted: a?.profileSubmitted || false, profileComplete, submittedAt: a?.submittedAt || null } });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// Submit ambulance profile for admin review
router.post('/submit-for-review', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.status(404).json({ success: false, message: 'Profile not found' });
        if (ambulance.isVerified) return res.json({ success: true, message: 'Already verified' });

        const missing = [];
        if (!ambulance.serviceName)    missing.push('Service Name');
        if (!ambulance.serviceType)    missing.push('Service Type');
        if (!ambulance.phone)          missing.push('Phone Number');
        if (!ambulance.emergencyNumber)missing.push('Emergency Number');
        if (missing.length) return res.status(400).json({ success: false, message: `Complete profile first: ${missing.join(', ')}` });

        await Ambulance.findOneAndUpdate({ user: req.user._id }, { profileSubmitted: true, submittedAt: new Date() });

        const User = require('../models/User');
        const Notification = require('../models/Notification');
        const admins = await User.find({ role: { $in: ['admin','super_admin'] } }).select('_id');
        const u = await User.findById(req.user._id).select('firstName lastName');
        for (const a of admins) {
            await Notification.create({ user: a._id, title: 'Ambulance Profile Submitted', message: `${u?.firstName} ${u?.lastName} submitted their ambulance profile for verification.`, type: 'general', isRead: false }).catch(() => {});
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
        
        const photoUrl = `/uploads/ambulance/${req.file.filename}`;
        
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

// Update ambulance profile
router.put('/profile/update', protect, async (req, res) => {
    try {
        const ALLOWED = [
            'serviceName', 'serviceType', 'phone', 'emergencyNumber', 'email',
            'licenseNumber', 'registrationNumber', 'baseAddress', 'isAvailable',
            'description', 'operatingHours', 'responseTimeMinutes',
            'certifications', 'staffCount', 'website',
        ];
        const updateData = {};
        ALLOWED.forEach((f) => {
            if (req.body[f] !== undefined) updateData[f] = req.body[f];
        });
        const ambulance = await Ambulance.findOneAndUpdate(
            { user: req.user._id },
            { $set: updateData },
            { new: true }
        );
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }
        
        res.json({ success: true, data: ambulance, message: 'Profile updated successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Change password
router.post('/change-password', protect, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: 'Both passwords are required' });
        }
        const user = await User.findById(req.user._id).select('+password');
        const isMatch = await user.comparePassword(currentPassword);
        if (!isMatch) {
            return res.status(400).json({ success: false, message: 'Current password is incorrect' });
        }
        user.password = newPassword;
        await user.save();
        res.json({ success: true, message: 'Password changed successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Bookings Management
router.get('/bookings', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.json({ success: true, data: [] });
        }

        // Support status filter from query param
        const query = { provider: ambulance._id };
        if (req.query.status && req.query.status !== 'all') {
            query.status = req.query.status;
        }

        const bookings = await EmergencyBooking.find(query)
            .populate({
                path: 'client',
                populate: {
                    path: 'user',
                    select: 'firstName lastName email phone'
                }
            })
            .sort({ createdAt: -1 });

        res.json({ success: true, data: bookings });
    } catch (error) {
        console.error('Error fetching bookings:', error);
        res.json({ success: true, data: [] });
    }
});

router.put('/bookings/:id/accept', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        
        const booking = await EmergencyBooking.findByIdAndUpdate(
            req.params.id,
            { 
                status: 'accepted',
                acceptedAt: new Date()
            },
            { new: true }
        );

        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found' });
        }

        res.json({ 
            success: true, 
            data: booking,
            message: 'Booking accepted successfully' 
        });
    } catch (error) {
        console.error('Error accepting booking:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/bookings/:id/complete', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        
        const booking = await EmergencyBooking.findByIdAndUpdate(
            req.params.id,
            { 
                status: 'completed',
                completedAt: new Date()
            },
            { new: true }
        );

        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found' });
        }

        // Update ambulance stats
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (ambulance) {
            ambulance.completedBookings += 1;
            await ambulance.save();
        }

        res.json({ 
            success: true, 
            data: booking,
            message: 'Booking completed successfully' 
        });
    } catch (error) {
        console.error('Error completing booking:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ── Patient: get their own bookings (tracking) ─────────────────────────────
router.get('/my-bookings', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const Client = require('../models/Client');

        // Find the client profile for this user
        const client = await Client.findOne({ user: req.user._id });
        if (!client) {
            return res.status(404).json({ success: false, message: 'Patient profile not found' });
        }

        const bookings = await EmergencyBooking.find({ client: client._id })
            .populate('provider', 'serviceName serviceType phone emergencyNumber')
            .sort({ createdAt: -1 });

        res.json({ success: true, data: bookings });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ── Patient: get single booking for tracking ───────────────────────────────
router.get('/my-bookings/:id', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const booking = await EmergencyBooking.findById(req.params.id)
            .populate('provider', 'serviceName serviceType phone emergencyNumber baseAddress');
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
        res.json({ success: true, data: booking });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ── Ambulance: set price when completing a job ─────────────────────────────
router.put('/bookings/:id/set-price', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const { totalCost } = req.body;
        if (!totalCost || totalCost <= 0) {
            return res.status(400).json({ success: false, message: 'Valid total cost is required' });
        }
        const booking = await EmergencyBooking.findByIdAndUpdate(
            req.params.id,
            { totalCost, status: 'completed', completedAt: new Date() },
            { new: true }
        );
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

        // Update ambulance stats
        const Ambulance = require('../models/Ambulance');
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (ambulance) { ambulance.completedBookings += 1; await ambulance.save(); }

        res.json({ success: true, data: booking, message: 'Price set and booking completed' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ── Patient: pay for completed booking ────────────────────────────────────
router.post('/my-bookings/:id/pay', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const { paymentMethod } = req.body; // 'cash' | 'card' | 'transfer'

        const booking = await EmergencyBooking.findById(req.params.id);
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
        if (booking.paymentStatus === 'paid') {
            return res.status(400).json({ success: false, message: 'Already paid' });
        }
        if (booking.status !== 'completed') {
            return res.status(400).json({ success: false, message: 'Service must be completed before payment' });
        }

        const reference = `EMG-${booking._id.toString().slice(-8).toUpperCase()}-${Date.now()}`;

        if (paymentMethod === 'cash') {
            // Cash — mark paid directly
            await EmergencyBooking.findByIdAndUpdate(booking._id, {
                paymentStatus: 'paid',
                paymentMethod:    'cash',
                paymentReference: reference,
            });
            return res.json({ success: true, message: 'Cash payment recorded', data: { paymentMethod: 'cash' } });
        }

        // Card/transfer — initialize Paystack
        const { initializeTransaction } = require('../services/paystackService');
        const User = require('../models/User');
        const user = await User.findById(req.user._id);

        const paystackResponse = await initializeTransaction(
            user.email,
            booking.totalCost,
            reference,
            { bookingId: booking._id.toString(), type: 'emergency_payment' },
            `${process.env.FRONTEND_URL}/patient/emergency/payment-verify?bookingId=${booking._id}`
        );

        if (!paystackResponse.status) {
            return res.status(500).json({ success: false, message: 'Failed to initialize payment' });
        }

        await EmergencyBooking.findByIdAndUpdate(booking._id, {
            paymentStatus:    'pending',
            paymentReference: reference,
            paymentMethod:    paymentMethod || 'card',
        });

        res.json({
            success: true,
            data: {
                authorizationUrl: paystackResponse.data.authorization_url,
                reference:        paystackResponse.data.reference,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ── Patient: verify payment after Paystack redirect ───────────────────────
router.post('/my-bookings/:id/verify-payment', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const { verifyTransaction } = require('../services/paystackService');
        const { reference } = req.body;

        const pRes = await verifyTransaction(reference);
        if (!pRes.status || pRes.data.status !== 'success') {
            return res.status(400).json({ success: false, message: 'Payment verification failed' });
        }

        await EmergencyBooking.findByIdAndUpdate(req.params.id, { paymentStatus: 'paid' });
        res.json({ success: true, message: 'Payment confirmed' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/bookings/:id/cancel', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const ambulance = await Ambulance.findOne({ user: req.user._id });

        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        // Ownership check using 'provider' field (matches how bookings are created/queried)
        const booking = await EmergencyBooking.findOneAndUpdate(
            { _id: req.params.id, provider: ambulance._id },
            { 
                status: 'cancelled',
                cancelledAt: new Date(),
                cancellationReason: req.body.reason || 'Cancelled by provider'
            },
            { new: true }
        );

        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found or not authorized' });
        }

        res.json({ 
            success: true, 
            data: booking,
            message: 'Booking cancelled' 
        });
    } catch (error) {
        console.error('Error cancelling booking:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Fleet/Vehicle Management
router.get('/vehicles', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.json({ success: true, data: [] });
        }

        res.json({ success: true, data: ambulance.vehicles || [] });
    } catch (error) {
        console.error('Error fetching vehicles:', error);
        res.json({ success: true, data: [] });
    }
});

router.post('/vehicles/create', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        const newVehicle = {
            ...req.body,
            isActive: req.body.isActive !== undefined ? req.body.isActive : true
        };

        ambulance.vehicles.push(newVehicle);
        await ambulance.save();

        const createdVehicle = ambulance.vehicles[ambulance.vehicles.length - 1];

        res.status(201).json({ 
            success: true, 
            data: createdVehicle,
            message: 'Vehicle added successfully' 
        });
    } catch (error) {
        console.error('Error adding vehicle:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/vehicles/:id/update', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        const vehicle = ambulance.vehicles.id(req.params.id);
        if (!vehicle) {
            return res.status(404).json({ success: false, message: 'Vehicle not found' });
        }

        Object.assign(vehicle, req.body);
        await ambulance.save();

        res.json({ 
            success: true, 
            data: vehicle,
            message: 'Vehicle updated successfully' 
        });
    } catch (error) {
        console.error('Error updating vehicle:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.delete('/vehicles/:id/delete', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        ambulance.vehicles.pull(req.params.id);
        await ambulance.save();

        res.json({ 
            success: true, 
            message: 'Vehicle deleted successfully' 
        });
    } catch (error) {
        console.error('Error deleting vehicle:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Staff Management
router.get('/staff', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.json({ success: true, data: [] });
        }

        res.json({ success: true, data: ambulance.staff || [] });
    } catch (error) {
        console.error('Error fetching staff:', error);
        res.json({ success: true, data: [] });
    }
});

router.post('/staff/add', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        ambulance.staff.push(req.body);
        await ambulance.save();

        res.status(201).json({ 
            success: true, 
            data: ambulance.staff,
            message: 'Staff member added successfully' 
        });
    } catch (error) {
        console.error('Error adding staff:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Equipment Management (vehicles have equipment arrays)
router.get('/equipment', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.json({ success: true, data: [] });
        }

        // Flatten equipment from all vehicles
        const allEquipment = [];
        ambulance.vehicles.forEach((vehicle, vIndex) => {
            if (vehicle.equipment && Array.isArray(vehicle.equipment)) {
                vehicle.equipment.forEach((item, eIndex) => {
                    allEquipment.push({
                        id: `${vehicle._id}-${eIndex}`,
                        vehicleId: vehicle._id,
                        name: item,
                        status: 'operational',
                        quantity: 1
                    });
                });
            }
        });

        res.json({ success: true, data: allEquipment });
    } catch (error) {
        console.error('Error fetching equipment:', error);
        res.json({ success: true, data: [] });
    }
});

router.post('/equipment/create', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        const { name, vehicleId } = req.body;
        
        // Add equipment to specific vehicle or first vehicle
        const vehicle = vehicleId 
            ? ambulance.vehicles.id(vehicleId)
            : ambulance.vehicles[0];

        if (!vehicle) {
            return res.status(404).json({ success: false, message: 'Vehicle not found' });
        }

        if (!vehicle.equipment) {
            vehicle.equipment = [];
        }

        vehicle.equipment.push(name);
        await ambulance.save();

        const newEquipment = {
            id: `${vehicle._id}-${vehicle.equipment.length - 1}`,
            vehicleId: vehicle._id,
            name: name,
            status: 'operational',
            quantity: 1
        };

        res.status(201).json({ 
            success: true, 
            data: newEquipment,
            message: 'Equipment added successfully' 
        });
    } catch (error) {
        console.error('Error adding equipment:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Services Management
router.get('/services', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.json({ success: true, data: [] });
        res.json({ success: true, data: ambulance.services || [] });
    } catch (error) {
        res.json({ success: true, data: [] });
    }
});

router.post('/services/add', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        ambulance.services.push(req.body);
        await ambulance.save();
        res.status(201).json({ success: true, data: ambulance.services, message: 'Service added successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/services/:id/update', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        const service = ambulance.services.id(req.params.id);
        if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
        Object.assign(service, req.body);
        await ambulance.save();
        res.json({ success: true, data: service, message: 'Service updated successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.delete('/services/:id/delete', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        ambulance.services.pull(req.params.id);
        await ambulance.save();
        res.json({ success: true, message: 'Service deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Settings
router.get('/settings', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        res.json({ 
            success: true, 
            data: {
                isAvailable: ambulance.isAvailable,
                operatingHours: ambulance.operatingHours || {},
                coverageAreas: ambulance.coverageAreas || []
            }
        });
    } catch (error) {
        console.error('Error fetching settings:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/settings/update', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOneAndUpdate(
            { user: req.user._id },
            { $set: req.body },
            { new: true }
        );

        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        res.json({ 
            success: true, 
            data: ambulance,
            message: 'Settings updated successfully' 
        });
    } catch (error) {
        console.error('Error updating settings:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Coverage Areas Management
router.get('/coverage-area', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.json({ success: true, data: [] });

        const coverageZones = (ambulance.coverageAreas || []).map(area => ({
            id:           area._id,
            name:         area.city && area.state ? `${area.city}, ${area.state}` : (area.city || 'Coverage Zone'),
            city:         area.city,
            state:        area.state,
            radius:       (area.radius || 5) * 1000, // km → metres for frontend
            serviceTypes: area.serviceTypes?.length ? area.serviceTypes : ['ambulance'],
            isActive:     area.isActive !== false,
            center:       area.latitude && area.longitude
                            ? { latitude: area.latitude, longitude: area.longitude }
                            : null,
            boundaries:   []
        }));

        res.json({ success: true, data: coverageZones });
    } catch (error) {
        console.error('Error fetching coverage areas:', error);
        res.json({ success: true, data: [] });
    }
});

router.post('/coverage-area/create', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.status(404).json({ success: false, message: 'Ambulance provider not found' });

        const { name, radius, serviceTypes, isActive, center } = req.body;
        const [city, state] = (name || '').split(',').map(s => s.trim());

        const newArea = {
            city:         city || name,
            state:        state || '',
            radius:       Math.round((radius || 5000) / 1000), // metres → km
            serviceTypes: serviceTypes?.length ? serviceTypes : ['ambulance'],
            isActive:     isActive !== false,
            latitude:     center?.latitude  || null,
            longitude:    center?.longitude || null,
        };

        ambulance.coverageAreas.push(newArea);
        await ambulance.save();

        const created = ambulance.coverageAreas[ambulance.coverageAreas.length - 1];
        res.status(201).json({
            success: true,
            data: {
                id:           created._id,
                name:         `${created.city}${created.state ? ', ' + created.state : ''}`,
                city:         created.city,
                state:        created.state,
                radius:       created.radius * 1000,
                serviceTypes: created.serviceTypes,
                isActive:     created.isActive,
                center:       created.latitude ? { latitude: created.latitude, longitude: created.longitude } : null,
                boundaries:   []
            },
            message: 'Coverage area added successfully'
        });
    } catch (error) {
        console.error('Error adding coverage area:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/coverage-area/:id/update', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.status(404).json({ success: false, message: 'Ambulance provider not found' });

        const area = ambulance.coverageAreas.id(req.params.id);
        if (!area) return res.status(404).json({ success: false, message: 'Coverage area not found' });

        const { name, radius, serviceTypes, isActive, center } = req.body;

        if (name) {
            const [city, state] = name.split(',').map(s => s.trim());
            area.city  = city || name;
            area.state = state || '';
        }
        if (radius !== undefined)      area.radius       = Math.round(radius / 1000);
        if (serviceTypes !== undefined) area.serviceTypes = serviceTypes;
        if (isActive !== undefined)    area.isActive     = isActive;
        if (center?.latitude  !== undefined) area.latitude  = center.latitude;
        if (center?.longitude !== undefined) area.longitude = center.longitude;

        await ambulance.save();

        res.json({
            success: true,
            data: {
                id:           area._id,
                name:         `${area.city}${area.state ? ', ' + area.state : ''}`,
                city:         area.city,
                state:        area.state,
                radius:       area.radius * 1000,
                serviceTypes: area.serviceTypes,
                isActive:     area.isActive,
                center:       area.latitude ? { latitude: area.latitude, longitude: area.longitude } : null,
                boundaries:   []
            },
            message: 'Coverage area updated successfully'
        });
    } catch (error) {
        console.error('Error updating coverage area:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.delete('/coverage-area/:id/delete', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.status(404).json({ success: false, message: 'Ambulance provider not found' });

        ambulance.coverageAreas.pull(req.params.id);
        await ambulance.save();

        res.json({ success: true, message: 'Coverage area deleted successfully' });
    } catch (error) {
        console.error('Error deleting coverage area:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/coverage-area/:id/update', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        const area = ambulance.coverageAreas.id(req.params.id);
        if (!area) {
            return res.status(404).json({ success: false, message: 'Coverage area not found' });
        }

        const { name, radius, serviceTypes, isActive } = req.body;
        
        if (name) {
            const [city, state] = name.split(',').map(s => s.trim());
            area.city = city || name;
            area.state = state || '';
        }
        
        if (radius !== undefined) {
            area.radius = radius / 1000; // Convert meters to km
        }

        await ambulance.save();

        const responseData = {
            id: area._id,
            name: `${area.city}, ${area.state}`,
            city: area.city,
            state: area.state,
            radius: area.radius * 1000,
            serviceTypes: serviceTypes || ['ambulance', 'paramedic'],
            isActive: isActive !== undefined ? isActive : true,
            boundaries: []
        };

        res.json({ 
            success: true, 
            data: responseData,
            message: 'Coverage area updated successfully' 
        });
    } catch (error) {
        console.error('Error updating coverage area:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

router.delete('/coverage-area/:id/delete', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        
        if (!ambulance) {
            return res.status(404).json({ success: false, message: 'Ambulance provider not found' });
        }

        ambulance.coverageAreas.pull(req.params.id);
        await ambulance.save();

        res.json({ 
            success: true, 
            message: 'Coverage area deleted successfully' 
        });
    } catch (error) {
        console.error('Error deleting coverage area:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Analytics
router.get('/analytics', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.json({ success: true, data: { totalEmergencies: 0, completionRate: 0, averageRating: 0, totalReviews: 0, peakHours: [], emergencyTypeBreakdown: [] } });

        const { period = 'month' } = req.query;
        const now = new Date();
        const cutoff = new Date();
        if (period === 'week') cutoff.setDate(now.getDate() - 7);
        else if (period === 'month') cutoff.setMonth(now.getMonth() - 1);
        else if (period === 'quarter') cutoff.setMonth(now.getMonth() - 3);
        else cutoff.setFullYear(now.getFullYear() - 1);

        const bookings = await EmergencyBooking.find({ provider: ambulance._id, createdAt: { $gte: cutoff } });
        const total = bookings.length;
        const completed = bookings.filter(b => b.status === 'completed').length;

        const typeMap = {};
        bookings.forEach(b => { const t = b.emergencyType || 'Other'; typeMap[t] = (typeMap[t] || 0) + 1; });
        const emergencyTypeBreakdown = Object.entries(typeMap).map(([type, count]) => ({ type, count }));

        const hourMap = {};
        bookings.forEach(b => { const h = new Date(b.createdAt).getHours(); hourMap[h] = (hourMap[h] || 0) + 1; });
        const peakHours = Object.entries(hourMap).map(([hour, count]) => ({ hour: parseInt(hour), count })).sort((a, b) => a.hour - b.hour);

        res.json({
            success: true,
            data: {
                totalEmergencies: total,
                completionRate: total > 0 ? (completed / total) * 100 : 0,
                averageRating: ambulance.averageRating || 0,
                totalReviews: ambulance.totalReviews || 0,
                averageResponseTime: ambulance.averageResponseTime || 0,
                peakHours,
                emergencyTypeBreakdown,
            }
        });
    } catch (error) {
        console.error('Analytics error:', error);
        res.json({ success: true, data: { totalEmergencies: 0, completionRate: 0, averageRating: 0, totalReviews: 0, peakHours: [], emergencyTypeBreakdown: [] } });
    }
});

// ─── Missing routes added for full frontend compatibility ─────────────────────

// Availability toggle
router.get('/availability', protect, async (req, res) => {
    try {
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        res.json({ success: true, data: { isAvailable: ambulance ? ambulance.isAvailable : false } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.put('/availability/toggle', protect, async (req, res) => {
    try {
        const { available } = req.body;
        const ambulance = await Ambulance.findOneAndUpdate(
            { user: req.user._id },
            { isAvailable: available },
            { new: true }
        );
        if (!ambulance) return res.status(404).json({ success: false, message: 'Profile not found' });
        res.json({ success: true, data: { isAvailable: ambulance.isAvailable }, message: 'Availability updated' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// POST aliases for accept/decline (frontend calls POST, backend had PUT)
router.post('/bookings/:id/accept', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const booking = await EmergencyBooking.findByIdAndUpdate(
            req.params.id,
            { status: 'accepted', acceptedAt: new Date() },
            { new: true }
        );
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
        res.json({ success: true, data: booking, message: 'Booking accepted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.post('/bookings/:id/decline', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const booking = await EmergencyBooking.findByIdAndUpdate(
            req.params.id,
            { status: 'cancelled', cancelledAt: new Date(), cancellationReason: req.body.reason || 'Declined by provider' },
            { new: true }
        );
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
        res.json({ success: true, data: booking, message: 'Booking declined' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Update booking status
router.put('/bookings/:id/status', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const { status, notes } = req.body;
        const booking = await EmergencyBooking.findByIdAndUpdate(
            req.params.id,
            { status, ...(notes && { notes }), updatedAt: new Date() },
            { new: true }
        );
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
        res.json({ success: true, data: booking, message: 'Status updated' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get single booking
router.get('/bookings/:id', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const booking = await EmergencyBooking.findById(req.params.id)
            .populate({ path: 'client', populate: { path: 'user', select: 'firstName lastName email phone' } });
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
        res.json({ success: true, data: booking });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Active emergency (first accepted/in-progress booking)
router.get('/bookings/active', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.json({ success: true, data: null });
        const booking = await EmergencyBooking.findOne({
            provider: ambulance._id,
            status: { $in: ['accepted', 'in_progress', 'dispatched'] }
        })
        .populate({ path: 'client', populate: { path: 'user', select: 'firstName lastName email phone' } })
        .sort({ createdAt: -1 });
        res.json({ success: true, data: booking || null });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Emergency tracking (patient side)
router.get('/track/:bookingId', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const booking = await EmergencyBooking.findById(req.params.bookingId)
            .populate({ path: 'provider', select: 'serviceName phone emergencyNumber baseAddress averageResponseTime' });
        if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
        res.json({ success: true, data: {
            id: booking._id,
            status: booking.status,
            estimatedArrival: booking.provider?.averageResponseTime || 15,
            providerName: booking.provider?.serviceName || 'Emergency Service',
            providerPhone: booking.provider?.emergencyNumber || booking.provider?.phone || '',
            location: booking.provider?.baseAddress || {},
        }});
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Earnings summary
router.get('/earnings', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.json({ success: true, data: { totalEarnings: 0, pendingPayments: 0, completedPayments: 0, netEarnings: 0 } });
        const completedBookings = await EmergencyBooking.find({ provider: ambulance._id, status: 'completed' });
        const totalEarnings = completedBookings.reduce((sum, b) => sum + (b.totalCost || 0), 0);
        res.json({ success: true, data: { totalEarnings, pendingPayments: 0, completedPayments: totalEarnings, platformFees: Math.round(totalEarnings * 0.1), netEarnings: Math.round(totalEarnings * 0.9) } });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Payments history
router.get('/payments', protect, async (req, res) => {
    try {
        const EmergencyBooking = require('../models/EmergencyBooking');
        const ambulance = await Ambulance.findOne({ user: req.user._id });
        if (!ambulance) return res.json({ success: true, data: [] });
        const bookings = await EmergencyBooking.find({ provider: ambulance._id, status: 'completed' })
            .populate({ path: 'client', populate: { path: 'user', select: 'firstName lastName' } })
            .sort({ createdAt: -1 });
        const data = bookings.map(b => ({
            id: b._id,
            date: b.completedAt || b.createdAt,
            client: b.client?.user ? `${b.client.user.firstName} ${b.client.user.lastName}` : 'Client',
            service: b.emergencyType || 'Emergency',
            amount: b.totalCost || 0,
            status: 'completed',
        }));
        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Payment methods (stub — store in ambulance doc)
router.post('/payment-methods', protect, async (req, res) => {
    res.json({ success: true, message: 'Payment method saved', data: { id: Date.now().toString(), ...req.body } });
});
router.put('/payment-methods/:id', protect, async (req, res) => {
    res.json({ success: true, message: 'Payment method updated', data: { id: req.params.id, ...req.body } });
});
router.delete('/payment-methods/:id', protect, async (req, res) => {
    res.json({ success: true, message: 'Payment method deleted' });
});

// Upload photo
router.post('/upload-photo', protect, upload.single('photo'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
        const photoUrl = `/uploads/ambulance/${req.file.filename}`;
        await Ambulance.findOneAndUpdate({ user: req.user._id }, { profilePhoto: photoUrl });
        res.json({ success: true, data: { photoUrl }, message: 'Photo uploaded successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.post('/documents/upload', protect, upload.single('document'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
        const documentUrl  = `/uploads/ambulance/${req.file.filename}`;
        const documentType = req.body.documentType;
        const ALLOWED      = ['licenseDocument', 'insuranceDocument'];

        if (documentType && ALLOWED.includes(documentType)) {
            await Ambulance.findOneAndUpdate(
                { user: req.user._id },
                { $set: { [documentType]: documentUrl } }
            );
        }

        res.json({ success: true, data: { documentUrl, documentType }, message: 'Document uploaded successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;
