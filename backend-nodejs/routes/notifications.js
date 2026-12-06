const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Notification = require('../models/Notification');

// Get user notifications
// Uses a single aggregation query instead of 3 separate queries — 3x less DB load
router.get('/', protect, async (req, res) => {
    try {
        const { page = 1, limit = 20 } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);
        const userId = req.user._id;

        // Single aggregation: fetch docs + total + unread count in one round-trip
        const [result] = await Notification.aggregate([
            { $match: { user: userId } },
            { $sort:  { createdAt: -1 } },
            { $facet: {
                data:        [{ $skip: skip }, { $limit: parseInt(limit) }],
                totalCount:  [{ $count: 'n' }],
                unreadCount: [{ $match: { isRead: false } }, { $count: 'n' }],
            }},
        ]);

        const data        = result?.data        || [];
        const total       = result?.totalCount?.[0]?.n  || 0;
        const unreadCount = result?.unreadCount?.[0]?.n || 0;

        // Add toJSON transform manually (aggregation skips schema virtuals)
        const transformed = data.map(n => ({
            ...n,
            id:        n._id,
            read:      n.isRead,
            timestamp: n.createdAt,
        }));

        // Cache for 4s — safe for polling since notifications don't change that fast
        res.set('Cache-Control', 'private, max-age=4');
        res.json({
            success: true,
            data: transformed,
            pagination: { page: parseInt(page), limit: parseInt(limit), total },
            unreadCount,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ⚠️  Static routes MUST come before /:id to avoid being matched as an ID
// Mark ALL notifications as read
router.put('/read-all', protect, async (req, res) => {
    try {
        await Notification.updateMany(
            { user: req.user._id, isRead: false },
            { isRead: true, readAt: new Date() }
        );
        res.json({ success: true, message: 'All notifications marked as read' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Alias: mark-all-read (frontend compatibility)
router.put('/mark-all-read', protect, async (req, res) => {
    try {
        await Notification.updateMany(
            { user: req.user._id, isRead: false },
            { isRead: true, readAt: new Date() }
        );
        res.json({ success: true, message: 'All notifications marked as read' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Mark single notification as read
router.put('/:id/read', protect, async (req, res) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            { _id: req.params.id, user: req.user._id },
            { isRead: true, readAt: new Date() },
            { new: true }
        );
        if (!notification) {
            return res.status(404).json({ success: false, message: 'Notification not found' });
        }
        res.json({ success: true, message: 'Notification marked as read', data: notification });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Delete a notification
router.delete('/:id', protect, async (req, res) => {
    try {
        await Notification.findOneAndDelete({ _id: req.params.id, user: req.user._id });
        res.json({ success: true, message: 'Notification deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;
