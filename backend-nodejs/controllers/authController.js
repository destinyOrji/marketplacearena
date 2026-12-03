const { validationResult } = require('express-validator');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const OTPStorage = require('../models/OTPStorage');
const { sendOTPEmail, sendWelcomeEmail } = require('../services/emailService');
const validatePassword = require('../utils/validatePassword');

// ─── Auto-assign free plan on registration ────────────────────────────────────
/**
 * If the admin has created a Plan with autoAssignOnRegistration: true whose
 * eligibility matches this user's role (or 'all'), activate it immediately
 * with a 100-year end date — no payment needed.
 *
 * Runs non-blocking so it never breaks the registration response.
 */
const autoAssignFreePlan = async (userId, userRole) => {
    try {
        const Plan         = require('../models/Plan');
        const Subscription = require('../models/Subscription');
        const Client       = require('../models/Client');

        // Look for a free, active plan marked for auto-assignment that fits this role
        const plan = await Plan.findOne({
            status: 'active',
            isFree: true,
            autoAssignOnRegistration: true,
            eligibility: { $in: [userRole, 'all'] },
        }).sort({ sortOrder: 1 });

        if (!plan) return; // No free auto-assign plan configured — that's fine

        // Don't duplicate if the user somehow already has one
        const existing = await Subscription.findOne({
            user: userId, status: 'active', paymentStatus: 'completed',
            endDate: { $gte: new Date() }
        });
        if (existing) return;

        // For client/patient roles ensure a Client profile exists
        let clientId;
        if (['client', 'patient'].includes(userRole)) {
            let client = await Client.findOne({ user: userId });
            if (!client) {
                const user = await User.findById(userId);
                client = await Client.create({
                    user: userId,
                    phone: user.phone || '0000000000',
                    address: { city: user.city || '', state: user.state || '', country: 'Nigeria' }
                });
            }
            clientId = client._id;
        }

        const startDate = new Date();
        const endDate   = new Date(startDate);
        endDate.setFullYear(endDate.getFullYear() + 100); // effectively permanent for free plans

        await Subscription.create({
            user:          userId,
            client:        clientId,
            planRef:       plan._id,
            plan:          plan.planName,
            planName:      plan.planName,
            providerType:  userRole,
            amount:        0,
            currency:      plan.currency || 'NGN',
            startDate,
            endDate,
            status:        'active',
            paymentStatus: 'completed',
        });

        console.log(`✅ Free plan "${plan.planName}" auto-assigned to user ${userId} (${userRole})`);
    } catch (err) {
        console.error('autoAssignFreePlan error (non-critical):', err.message);
    }
};

// ─── OTP send rate limiter (per email address) ────────────────────────────────
// Max 5 OTP sends per email per 15 minutes to prevent spam / SMS flooding.

const OTP_MAX_SENDS   = 5;
const OTP_WINDOW_MS   = 15 * 60 * 1000;

const otpSendLog = new Map(); // key: email → { count, windowStart }

const canSendOTP = (identifier) => {
    const key = identifier.toLowerCase();
    const now = Date.now();
    let entry = otpSendLog.get(key);

    if (entry && now - entry.windowStart > OTP_WINDOW_MS) {
        otpSendLog.delete(key);
        entry = null;
    }

    if (!entry) {
        entry = { count: 0, windowStart: now };
        otpSendLog.set(key, entry);
    }

    if (entry.count >= OTP_MAX_SENDS) {
        const remaining = Math.ceil((OTP_WINDOW_MS - (now - entry.windowStart)) / 60000);
        return { allowed: false, minutesLeft: remaining };
    }

    entry.count += 1;
    return { allowed: true };
};

// Clean stale entries every 30 minutes
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of otpSendLog.entries()) {
        if (now - v.windowStart > OTP_WINDOW_MS * 2) otpSendLog.delete(k);
    }
}, 30 * 60 * 1000);

// ─── Email transporter ────────────────────────────────────────────────────────
// Emails are sent via services/emailService.js — configure EMAIL_USER and EMAIL_PASS in .env

// Generate JWT token with 2-hour expiration for active sessions
const generateToken = (userId) => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        console.error('❌ JWT_SECRET is not set — using fallback (not secure for production)');
    }
    return jwt.sign({ userId, type: 'access' }, secret || 'fallback_dev_secret_change_in_production', {
        expiresIn: '2h' // 2 hours - user must be active within this time
    });
};

const generateRefreshToken = async (userId) => {
    const secret = process.env.JWT_REFRESH_SECRET || (process.env.JWT_SECRET ? process.env.JWT_SECRET + '_refresh' : 'fallback_refresh_secret');
    const token = jwt.sign({ userId, type: 'refresh' }, secret, {
        expiresIn: '7d' // Refresh token valid for 7 days
    });
    await User.findByIdAndUpdate(userId, {
        refreshToken: token,
        refreshTokenExpiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    });
    return token;
};

// Generate 6-digit OTP
const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

// ─── Send OTP ────────────────────────────────────────────────────────────────
exports.sendOTP = async (req, res) => {
    try {
        // Accept email (new) or phone/phoneNumber (legacy fallback)
        const { email, phone, phoneNumber } = req.body;
        const raw = email || phone || phoneNumber;
        // Normalize email identifiers to lowercase so OTP storage and user lookup always match
        const identifier = raw && raw.includes('@') ? raw.toLowerCase().trim() : raw;

        if (!identifier) {
            return res.status(400).json({
                statuscode: 1, status: "error",
                message: "Email is required"
            });
        }

        // Per-email rate limit — prevents OTP spam
        const rateCheck = canSendOTP(identifier);
        if (!rateCheck.allowed) {
            return res.status(429).json({
                statuscode: 1, status: "error",
                message: `Too many verification codes requested. Try again in ${rateCheck.minutesLeft} minute${rateCheck.minutesLeft !== 1 ? 's' : ''}.`
            });
        }

        const otpCode = generateOTP();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        // Store keyed by identifier (email or phone)
        await OTPStorage.deleteMany({ phone: identifier });
        await OTPStorage.create({ phone: identifier, otpCode, expiresAt });

        // Send email if identifier looks like an email, otherwise log (phone fallback)
        if (identifier.includes('@')) {
            try {
                await sendOTPEmail(identifier, otpCode);
            } catch (emailError) {
                console.error('❌ Email send failed:', emailError.message);
                console.error('Email config — USER:', process.env.EMAIL_USER ? '✓ set' : '✗ MISSING', '| PASS:', process.env.EMAIL_PASS ? '✓ set' : '✗ MISSING');
                // Still return success so the user isn't blocked, but log the failure
                // The OTP is stored in DB so they can still verify if they have the code
                return res.status(500).json({
                    statuscode: 1, status: "error",
                    message: `Failed to send email: ${emailError.message}`
                });
            }
        } else {
            console.log(`\n📱 [NO SMS] OTP for ${identifier} → ${otpCode}\n`);
        }

        res.status(200).json({
            statuscode: 0, status: "success", success: true,
            message: identifier.includes('@')
                ? "Verification code sent to your email"
                : "OTP sent successfully",
            data: { email: identifier, expiresIn: 600 }
        });
    } catch (error) {
        console.error('Send OTP Error:', error);
        res.status(500).json({ statuscode: 1, status: "error", message: "Failed to send verification code" });
    }
};

// ─── Verify OTP ───────────────────────────────────────────────────────────────
exports.verifyPhoneOTP = async (req, res) => {
    try {
        // Accept email (new) or phone/phoneNumber (legacy)
        const { email, phone, phoneNumber, otp } = req.body;
        const identifier = email || phone || phoneNumber;

        if (!identifier || !otp) {
            return res.status(400).json({
                statuscode: 1, status: "error",
                message: "Email and OTP code are required"
            });
        }

        const otpRecord = await OTPStorage.findOne({ phone: identifier, otpCode: otp });

        if (!otpRecord) {
            return res.status(400).json({
                statuscode: 1, status: "error", message: "Invalid verification code"
            });
        }

        if (new Date() > otpRecord.expiresAt) {
            await OTPStorage.deleteOne({ _id: otpRecord._id });
            return res.status(400).json({
                statuscode: 1, status: "error", message: "Verification code has expired"
            });
        }

        await OTPStorage.deleteOne({ _id: otpRecord._id });

        // ── Mark the user's email as verified ─────────────────────────────────
        const normalizedId = identifier.toLowerCase().trim();
        const updatedUser = await User.findOneAndUpdate(
            { $or: [{ email: normalizedId }, { phone: identifier }] },
            { $set: { emailVerified: true, phoneVerified: true } },
            { new: true }
        );

        res.status(200).json({
            statuscode: 0, status: "success", success: true,
            message: "Email verified successfully",
            data: {
                email:         identifier,
                verified:      true,
                emailVerified: true,
                userId:        updatedUser?._id || null,
            }
        });
    } catch (error) {
        console.error('Verify OTP Error:', error);
        res.status(500).json({ statuscode: 1, status: "error", message: "Failed to verify code" });
    }
};

// ─── Register ────────────────────────────────────────────────────────────────
exports.register = async (req, res) => {
    try {
        const {
            email, password, firstName, lastName, phone, role,
            phoneVerified,
            // Patient fields
            dateOfBirth, gender, address, city, state,
            // Professional fields
            professionalType, licenseNumber, specialization, yearsOfExperience,
            // Hospital fields
            hospitalName, registrationNumber, hospitalType,
            // Ambulance fields
            serviceName, emergencyNumber, serviceType, baseAddress,
            // Gym-physio fields
            businessType, businessName, yearsInBusiness
        } = req.body;

        if (!email || !password || !firstName || !lastName) {
            return res.status(400).json({
                success: false,
                message: "Email, password, first name and last name are required"
            });
        }

        // Email format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({ success: false, message: 'Invalid email format' });
        }

        // Password strength validation
        const pwCheck = validatePassword(password);
        if (!pwCheck.valid) {
            return res.status(400).json({ success: false, message: pwCheck.message });
        }

        // Name length validation
        if (firstName.trim().length < 2 || lastName.trim().length < 2) {
            return res.status(400).json({ success: false, message: 'First and last name must be at least 2 characters' });
        }

        // Validate role against allowed values
        const allowedRoles = ['patient', 'client', 'professional', 'hospital', 'ambulance', 'gym_physio', 'gym-physio'];
        if (role && !allowedRoles.includes(role)) {
            return res.status(400).json({ success: false, message: 'Invalid role' });
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: "An account with this email already exists. Please use a different email or log in."
            });
        }

        // Map role — normalize 'patient' to 'client' for consistency
        const userRole = (role === 'patient' ? 'client' : role) || 'client';

        // Validate date of birth if provided
        if (dateOfBirth) {
            const dob = new Date(dateOfBirth);
            if (isNaN(dob.getTime())) {
                return res.status(400).json({ success: false, message: 'Invalid date of birth' });
            }
            if (dob >= new Date()) {
                return res.status(400).json({ success: false, message: 'Date of birth cannot be in the future' });
            }
            const ageYears = (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
            if (ageYears > 120) {
                return res.status(400).json({ success: false, message: 'Date of birth is not valid' });
            }
        }

        // Create user
        const user = await User.create({
            email: email.toLowerCase(),
            password,
            firstName,
            lastName,
            phone,
            role: userRole,
            phoneVerified: phoneVerified || false,
            dateOfBirth: dateOfBirth || null,
            gender: gender || undefined,
            address: address || baseAddress || undefined,
            city: city || undefined,
            state: state || undefined,
        });

        // Create role-specific profile
        try {
            if (userRole === 'professional') {
                const Professional = require('../models/Professional');
                // Map frontend professional type labels to valid enum values
                const typeMap = {
                    'doctor': 'doctor', 'nurse': 'nurse', 'pharmacist': 'pharmacist',
                    'physiotherapist': 'physiotherapist', 'therapist': 'therapist',
                    'technician': 'technician',
                    'Doctor (General Practitioner)': 'doctor',
                    'Doctor (Specialist)': 'doctor',
                    'Surgeon': 'doctor',
                    'Nurse': 'nurse',
                    'Pharmacist': 'pharmacist',
                    'Physiotherapist': 'physiotherapist',
                    'Therapist': 'therapist',
                    'Dentist': 'other',
                    'Radiologist / Imaging Specialist': 'technician',
                    'Laboratory Scientist / Technician': 'technician',
                    'Nutritionist / Dietitian': 'other',
                    'Mental Health Professional': 'therapist',
                    'Emergency Medical Technician (EMT)': 'other',
                    'Other Healthcare Professional': 'other',
                };
                const mappedType = typeMap[professionalType] || typeMap[professionalType?.toLowerCase()] || 'other';
                await Professional.create({
                    user: user._id,
                    professionalType: mappedType,
                    licenseNumber: licenseNumber || '',
                    specialization: specialization || professionalType || '',
                    yearsOfExperience: parseInt(yearsOfExperience) || 0
                });
            } else if (userRole === 'hospital') {
                const Hospital = require('../models/Hospital');
                // Ensure registrationNumber is unique — append timestamp if duplicate
                let regNum = registrationNumber || `REG-${Date.now()}`;
                const existingHospital = await Hospital.findOne({ registrationNumber: regNum });
                if (existingHospital) {
                    regNum = `${regNum}-${Date.now()}`;
                }
                await Hospital.create({
                    user: user._id,
                    hospitalName: hospitalName || `${firstName} ${lastName}`,
                    registrationNumber: regNum,
                    hospitalType: hospitalType || 'General Hospital',
                    phone: phone || '',
                    email: email,
                    address: {
                        street: address || '',
                        city: city || '',
                        state: state || ''
                    }
                });
            } else if (userRole === 'ambulance') {
                const Ambulance = require('../models/Ambulance');
                let ambRegNum = registrationNumber || `AMB-${Date.now()}`;
                const existingAmb = await Ambulance.findOne({ registrationNumber: ambRegNum });
                if (existingAmb) {
                    ambRegNum = `${ambRegNum}-${Date.now()}`;
                }
                await Ambulance.create({
                    user: user._id,
                    serviceName: serviceName || `${firstName} ${lastName}`,
                    emergencyNumber: emergencyNumber || phone,
                    registrationNumber: ambRegNum,
                    serviceType: serviceType || 'Basic Life Support (BLS)',
                    phone: phone || '',
                    baseAddress: {
                        street: baseAddress || address || '',
                        city: city || '',
                        state: state || ''
                    }
                });
            } else if (userRole === 'gym-physio') {
                const GymPhysio = require('../models/GymPhysio');
                await GymPhysio.create({
                    user: user._id,
                    phone: phone || '', // REQUIRED FIELD - was missing!
                    businessType: businessType || 'gym',
                    businessName: businessName || `${firstName} ${lastName}`,
                    licenseNumber: licenseNumber || '',
                    specialization: specialization || '',
                    yearsInBusiness: parseInt(yearsInBusiness) || 0,
                    address: address || '',
                    city: city || '',
                    state: state || ''
                });
            } else if (userRole === 'client') {
                const Client = require('../models/Client');
                await Client.create({
                    user: user._id,
                    phone: phone || '',
                    dateOfBirth: dateOfBirth || null,
                    gender: gender || undefined,
                    address: {
                        street: address || '',
                        city: city || '',
                        state: state || ''
                    }
                });
            }
        } catch (profileError) {
            // Critical: Profile creation failed - rollback user creation
            console.error('Profile creation error:', profileError.message);
            console.error('Profile error details:', profileError);
            
            // Delete the user if profile creation fails
            await User.findByIdAndDelete(user._id);
            
            return res.status(500).json({
                success: false,
                message: `Failed to create ${userRole} profile: ${profileError.message}. Please try again.`,
                error: profileError.message
            });
        }

        const token = generateToken(user._id);
        const refreshToken = await generateRefreshToken(user._id);

        // Send welcome email (non-blocking — don't fail registration if email fails)
        sendWelcomeEmail(user.email, user.firstName, userRole).catch(err =>
            console.error('Welcome email failed (non-critical):', err.message)
        );

        // Auto-assign free plan if one is configured for this role (non-blocking)
        autoAssignFreePlan(user._id, userRole).catch(() => {});
        res.status(201).json({
            success: true,
            message: "Registration successful",
            data: {
                user: {
                    id: user._id,
                    userid: user.userid,
                    email: user.email,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    role: user.role,
                    phone: user.phone,
                    phoneVerified: user.phoneVerified,
                    emailVerified: user.emailVerified
                },
                token,
                refresh: refreshToken
            }
        });
    } catch (error) {
        console.error('Register Error:', error);
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "An account with this email already exists"
            });
        }
        res.status(500).json({ success: false, message: "Registration failed. Please try again." });
    }
};

// ─── Login ───────────────────────────────────────────────────────────────────
// ─── Login brute-force protection ────────────────────────────────────────────
// Tracks failed login attempts per IP — mirrors the admin login lockout.

const LOGIN_MAX = 10;
const LOGIN_WIN = 15 * 60 * 1000; // 15 min window
const LOGIN_LOCK = 15 * 60 * 1000; // 15 min lockout
const loginAttempts = new Map();

const checkLoginAllowed = (ip) => {
    const now = Date.now();
    let r = loginAttempts.get(ip);
    if (r && now - r.windowStart > LOGIN_WIN) { loginAttempts.delete(ip); r = null; }
    if (!r) { r = { count: 0, windowStart: now, lockedUntil: null }; loginAttempts.set(ip, r); }
    if (r.lockedUntil && now < r.lockedUntil) {
        return { allowed: false, minutesLeft: Math.ceil((r.lockedUntil - now) / 60000) };
    }
    return { allowed: true };
};
const recordFailedLogin = (ip) => {
    const r = loginAttempts.get(ip) || { count: 0, windowStart: Date.now(), lockedUntil: null };
    r.count += 1;
    if (r.count >= LOGIN_MAX) r.lockedUntil = Date.now() + LOGIN_LOCK;
    loginAttempts.set(ip, r);
};
const resetLoginAttempts = (ip) => loginAttempts.delete(ip);
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of loginAttempts.entries()) {
        if (now - v.windowStart > LOGIN_WIN * 2) loginAttempts.delete(k);
    }
}, 30 * 60 * 1000);

// ─── Login ───────────────────────────────────────────────────────────────────
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false, message: "Email and password are required"
            });
        }

        // IP-based brute-force check
        const ip = req.ip || req.connection?.remoteAddress || 'unknown';
        const lock = checkLoginAllowed(ip);
        if (!lock.allowed) {
            return res.status(429).json({
                success: false,
                message: `Too many failed login attempts. Try again in ${lock.minutesLeft} minute${lock.minutesLeft !== 1 ? 's' : ''}.`
            });
        }

        const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

        if (!user) {
            recordFailedLogin(ip);
            return res.status(401).json({
                success: false, message: "Invalid credentials"
            });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            recordFailedLogin(ip);
            return res.status(401).json({
                success: false, message: "Invalid credentials"
            });
        }

        if (user.status === 'suspended') {
            return res.status(403).json({
                success: false, message: "Your account has been suspended"
            });
        }

        resetLoginAttempts(ip);
        await user.updateLoginInfo();

        const token = generateToken(user._id);
        const refreshToken = await generateRefreshToken(user._id);

        res.status(200).json({
            success: true,
            message: "Login successful",
            data: {
                user: {
                    id: user._id,
                    userid: user.userid,
                    email: user.email,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    role: user.role,
                    phone: user.phone,
                    phoneVerified: user.phoneVerified,
                    emailVerified: user.emailVerified,
                    mustChangePassword: user.mustChangePassword || false
                },
                token,
                refresh: refreshToken
            }
        });
    } catch (error) {
        console.error('Login Error:', error);
        res.status(500).json({ success: false, message: "Login failed. Please try again." });
    }
};

// ─── Refresh Token ───────────────────────────────────────────────────────────
exports.refreshToken = async (req, res) => {
    try {
        const { refreshToken: providedRefreshToken } = req.body;

        if (!providedRefreshToken) {
            return res.status(400).json({
                success: false,
                message: "Refresh token is required"
            });
        }

        // Verify refresh token
        const secret = process.env.JWT_REFRESH_SECRET || (process.env.JWT_SECRET ? process.env.JWT_SECRET + '_refresh' : 'fallback_refresh_secret');
        const decoded = jwt.verify(providedRefreshToken, secret);

        if (decoded.type !== 'refresh') {
            return res.status(401).json({
                success: false,
                message: "Invalid token type"
            });
        }

        // Get user and verify refresh token matches
        const user = await User.findById(decoded.userId);
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found"
            });
        }

        if (user.refreshToken !== providedRefreshToken) {
            return res.status(401).json({
                success: false,
                message: "Invalid refresh token"
            });
        }

        if (user.status === 'suspended') {
            return res.status(403).json({
                success: false,
                message: "Your account has been suspended"
            });
        }

        // Generate new tokens
        const newAccessToken = generateToken(user._id);
        const newRefreshToken = await generateRefreshToken(user._id);

        res.status(200).json({
            success: true,
            message: "Token refreshed successfully",
            data: {
                token: newAccessToken,
                refresh: newRefreshToken
            }
        });
    } catch (error) {
        console.error('Refresh Token Error:', error);
        res.status(401).json({
            success: false,
            message: "Invalid or expired refresh token"
        });
    }
};

console.log("✅ authController.js loaded successfully");
