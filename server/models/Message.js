
const mongoose = require('mongoose')

const messageSchema = new mongoose.Schema({
  type: { type: String, enum: ['text', 'event'], default: 'text' },
  text: {
    type: String,
    default: '',
  },
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },
  chatId: {
    type: String,
    required: true,
  },
  senderId: {
    type: String,
    required: true,
  },
  readBy: {
    type: [String],
    default: [],
  },
  fontStyle: { type: String, enum: ['default', 'serif', 'mono', 'cursive', 'italic'], default: 'default' },
  attachment: {
    url: { type: String, default: '' },
    name: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
  },
  eventId: { type: String, default: '' },
  eventTitle: { type: String, default: '' },
  eventDescription: { type: String, default: '' },
  eventStartsAt: { type: Date, default: null },
  eventCreatorName: { type: String, default: '' },
}, {
  timestamps: true,
})

messageSchema.index({ chatId: 1, createdAt: -1 })

module.exports = mongoose.model('Message', messageSchema)
