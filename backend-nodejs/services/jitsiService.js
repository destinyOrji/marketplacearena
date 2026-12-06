/**
 * Jitsi Meet Room Service
 *
 * No API key, no account, no billing required.
 * Rooms are deterministic: hma-{appointmentId}
 * Both participants use the same room name — Jitsi handles WebRTC peer connection.
 */

const JITSI_DOMAIN = 'meet.jit.si';

/**
 * Get room info for an appointment.
 * isNew = true when this is the first call (we track in-memory per process restart;
 * good enough to send the notification once per session).
 */
const activeRooms = new Set();

const getOrCreateRoom = (appointmentId) => {
    const roomName = `hma-${appointmentId}`;
    const url      = `https://${JITSI_DOMAIN}/${roomName}`;
    const isNew    = !activeRooms.has(roomName);
    activeRooms.add(roomName);
    return { url, name: roomName, isNew };
};

const deleteRoom = (appointmentId) => {
    activeRooms.delete(`hma-${appointmentId}`);
};

module.exports = { getOrCreateRoom, deleteRoom, JITSI_DOMAIN };
