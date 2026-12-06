/**
 * Jitsi Meet Room Service
 *
 * No API key, no account, no billing required.
 * Rooms are deterministic: hma-{appointmentId}
 * Both participants use the same room name — Jitsi handles WebRTC peer connection.
 */

const JITSI_DOMAIN = 'meet.jit.si';

// Track active rooms with timestamps
const activeRooms = new Map(); // roomName -> { createdAt, endedAt }

const getOrCreateRoom = (appointmentId) => {
    const roomName = `hma-${appointmentId}`;
    const url      = `https://${JITSI_DOMAIN}/${roomName}`;
    const existing = activeRooms.get(roomName);
    const isNew    = !existing || existing.endedAt;

    if (isNew) {
        activeRooms.set(roomName, { createdAt: Date.now(), endedAt: null });
    }
    return { url, name: roomName, isNew: !!isNew };
};

const deleteRoom = (appointmentId) => {
    const roomName = `hma-${appointmentId}`;
    const existing = activeRooms.get(roomName);
    if (existing) {
        existing.endedAt = Date.now();
        activeRooms.set(roomName, existing);
    }
};

const getRoomStatus = (appointmentId) => {
    const roomName = `hma-${appointmentId}`;
    const room     = activeRooms.get(roomName);
    if (!room) return { active: false };
    if (room.endedAt) return { active: false, endedAt: room.endedAt };
    return { active: true, createdAt: room.createdAt };
};

module.exports = { getOrCreateRoom, deleteRoom, getRoomStatus, JITSI_DOMAIN };
