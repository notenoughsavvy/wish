const express = require('express')
const mongoose = require('mongoose')

const Notification = require('../models/Notification')
const protect = require('../middleware/auth')

const router = express.Router()

router.get('/', protect, async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()
    return res.json({ notifications })
  } catch (error) {
    console.error('Could not load notifications:', error.message)
    return res.status(500).json({ message: 'Could not load notifications.' })
  }
})

router.patch('/:id/read', protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Notification not found.' })
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { readAt: new Date() } },
      { new: true }
    )
    if (!notification) return res.status(404).json({ message: 'Notification not found.' })
    return res.json({ notification })
  } catch (error) {
    console.error('Could not update notification:', error.message)
    return res.status(500).json({ message: 'Could not update notification.' })
  }
})

module.exports = router
