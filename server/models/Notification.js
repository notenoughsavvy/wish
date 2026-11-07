const mongoose = require('mongoose')

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CalendarEvent',
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  startsAt: {
    type: Date,
    required: true,
  },
  createdByName: {
    type: String,
    required: true,
  },
  readAt: {
    type: Date,
    default: null,
  },
}, { timestamps: true })

notificationSchema.index({ userId: 1, eventId: 1 }, { unique: true })
notificationSchema.index({ userId: 1, createdAt: -1 })

module.exports = mongoose.model('Notification', notificationSchema)
