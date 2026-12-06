/**
 * /api/calls
 *
 * Endpoints:
 *   POST   /api/calls/room/:appointmentId  — get/create a Jitsi room for an appointment
 *   DELETE /api/calls/room/:appointmentId  — mark room inactive after call ends
 *
 * Uses Jitsi Meet (meet.jit.si) — free, no API key required.
 */

const express  = require('express');
const router   = express.Router();
const { protect }                     = require('../middleware/auth');
const { getOrCreateRoom, deleteRoom, getRoomStatus, JITSI_DOMAIN } = require('../services/jitsiService');
const Appointment  = require('../models/Appointment');
const Notification = require('../models/Notification');
const User         = require('../models/User');

// ── POST /api/calls/room/:appointmentId ────────────────────────────────────────
router.post('/room/:appointmentId', protect, async (req, res) => {
    try {
        const { appointmentId } = req.params;
        const callerId = req.user.id?.toString() || req.user._id?.toString();

        // Load appointment — populate user refs for all provider types
        const appt = await Appointment.findById(appointmentId)
            .populate({ path: 'professional', populate: { path: 'user', select: '_id firstName lastName' } })
            .populate({ path: 'client',       populate: { path: 'user', select: '_id firstName lastName' } })
            .populate({ path: 'gymPhysio',    populate: { path: 'user', select: '_id firstName lastName' } });

        if (!appt) {
            return res.status(404).json({ success: false, message: 'Appointment not found' });
        }

        // Collect all user-level IDs associated with this appointment
        const participantUserIds = new Set();

        // Professional (profile → user)
        if (appt.professional?.user?._id) participantUserIds.add(appt.professional.user._id.toString());
        else if (appt.professional?.user)  participantUserIds.add(appt.professional.user.toString());

        // GymPhysio (profile → user)
        if (appt.gymPhysio?.user?._id) participantUserIds.add(appt.gymPhysio.user._id.toString());
        else if (appt.gymPhysio?.user)  participantUserIds.add(appt.gymPhysio.user.toString());

        // Client / patient (profile → user)
        if (appt.client?.user?._id) participantUserIds.add(appt.client.user._id.toString());
        else if (appt.client?.user)  participantUserIds.add(appt.client.user.toString());

        // Direct user field (some appointment types store user directly)
        if (appt.user) participantUserIds.add(appt.user.toString());

        // Also try looking up professional/gymPhysio profile by their _id to get user
        if (participantUserIds.size === 0 || !participantUserIds.has(callerId)) {
            // Fallback: look up profiles directly
            try {
                const Professional = require('../models/Professional');
                const GymPhysio    = require('../models/GymPhysio');
                const Client       = require('../models/Client');
                if (appt.professional) {
                    const prof = await Professional.findById(appt.professional).select('user');
                    if (prof?.user) participantUserIds.add(prof.user.toString());
                }
                if (appt.gymPhysio) {
                    const gp = await GymPhysio.findById(appt.gymPhysio).select('user');
                    if (gp?.user) participantUserIds.add(gp.user.toString());
                }
                if (appt.client) {
                    const cl = await Client.findById(appt.client).select('user');
                    if (cl?.user) participantUserIds.add(cl.user.toString());
                }
            } catch {}
        }

        const isParticipant = participantUserIds.has(callerId);

        if (!isParticipant) {
            console.warn(`calls/room: user ${callerId} not in participants [${[...participantUserIds].join(', ')}] for appt ${appointmentId}`);
            return res.status(403).json({ success: false, message: 'Not a participant in this appointment' });
        }

        // Get/create Jitsi room
        const { url, name, isNew } = getOrCreateRoom(appointmentId);

        // Normalise call mode
        const rawMode  = appt.appointmentMode || appt.type || 'video_call';
        const callMode = rawMode === 'phone_call' ? 'phone_call' : 'video_call';
        const modeLabel = callMode === 'phone_call' ? 'Phone Call' : 'Video Call';
        const modeIcon  = callMode === 'phone_call' ? '📞' : '📹';

        // Notify other participant on first join
        if (isNew) {
            const callerUser = await User.findById(callerId).select('firstName lastName role');
            const callerName = callerUser
                ? `${callerUser.firstName || ''} ${callerUser.lastName || ''}`.trim()
                : 'Your provider';

            // Other participant = any participant that isn't the caller
            const otherUserId = [...participantUserIds].find(id => id !== callerId) || null;

            if (otherUserId) {
                const otherUser = await User.findById(otherUserId).select('role');
                const rolePathMap = {
                    patient:      'patient',
                    client:       'patient',
                    professional: 'professional',
                    hospital:     'hospital',
                    ambulance:    'ambulance',
                    'gym-physio': 'gym-physio',
                };
                const dashPrefix = rolePathMap[otherUser?.role] || 'professional';

                await Notification.create({
                    user:    otherUserId,
                    title:   `${modeIcon} Incoming ${modeLabel}`,
                    message: `${callerName} has started the call and is waiting for you.`,
                    type:    'call_started',
                    data: {
                        appointmentId,
                        callMode,
                        callerName,
                        joinPath: `/${dashPrefix}/video-call/${appointmentId}?autoJoin=true`,
                    },
                    isRead: false,
                });
            }
        }

        return res.json({
            success: true,
            data: {
                roomUrl:    url,
                roomName:   name,
                jitsiDomain: JITSI_DOMAIN,
                callMode,
            },
        });
    } catch (err) {
        console.error('calls/room error:', err.message);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// ── GET /api/calls/room/:appointmentId/status ─────────────────────────────────
// Polled by both parties to detect when the other side ends the call
router.get('/room/:appointmentId/status', protect, async (req, res) => {
    try {
        const status = getRoomStatus(req.params.appointmentId);
        return res.json({ success: true, data: status });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
});

// ── DELETE /api/calls/room/:appointmentId ──────────────────────────────────────
router.delete('/room/:appointmentId', protect, async (req, res) => {
    try {
        deleteRoom(req.params.appointmentId);
        return res.json({ success: true });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
