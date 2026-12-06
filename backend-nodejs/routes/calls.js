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
const { getOrCreateRoom, deleteRoom, JITSI_DOMAIN } = require('../services/jitsiService');
const Appointment  = require('../models/Appointment');
const Notification = require('../models/Notification');
const User         = require('../models/User');

// ── POST /api/calls/room/:appointmentId ────────────────────────────────────────
router.post('/room/:appointmentId', protect, async (req, res) => {
    try {
        const { appointmentId } = req.params;
        const callerId = req.user.id?.toString() || req.user._id?.toString();

        // Load appointment with both participants
        const appt = await Appointment.findById(appointmentId)
            .populate({ path: 'professional', populate: { path: 'user', select: '_id firstName lastName' } })
            .populate({ path: 'client',       populate: { path: 'user', select: '_id firstName lastName' } });

        if (!appt) {
            return res.status(404).json({ success: false, message: 'Appointment not found' });
        }

        // Participant check
        const profUserId   = appt.professional?.user?._id?.toString() || appt.professional?.user?.toString();
        const clientUserId = appt.client?.user?._id?.toString()        || appt.client?.user?.toString();

        const isParticipant =
            profUserId === callerId ||
            clientUserId === callerId ||
            appt.professional?.toString() === callerId ||
            appt.client?.toString()        === callerId ||
            appt.user?.toString()          === callerId;

        if (!isParticipant) {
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

            const otherUserId = callerId === profUserId ? clientUserId : profUserId;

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
                        joinPath: `/${dashPrefix}/video-call/${appointmentId}`,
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
