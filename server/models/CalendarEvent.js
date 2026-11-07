const mongoose = require('mongoose')

const calendarEventSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  description: {
    type: String,
    default: '',
    trim: true,
    maxlength: 1200,
  },
  startsAt: {
    type: Date,
    required: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  participants: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  reminderMinutes: {
    type: Number,
    enum: [0, 5, 10, 15, 30, 60, 1440],
    default: 10,
  },
  remindAt: {
    type: Date,
    required: true,
  },
  remindedAt: {
    type: Date,
    default: null,
  },
}, { timestamps: true })

calendarEventSchema.index({ participants: 1, startsAt: 1 })
calendarEventSchema.index({ remindAt: 1, remindedAt: 1 })

module.exports = mongoose.model('CalendarEvent', calendarEventSchema)
