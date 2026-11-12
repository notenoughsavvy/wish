
const mongoose = require('mongoose')

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },

  password: {
    type: String,
    required: true,
  },

  wishId: {
    type: String,
    unique: true,
    sparse: true,
  },

  avatar: {
    type: String,
    default: '',
  },

  banner: {
    type: String,
    default: '',
  },

  bannerPositionX: { type: Number, default: 50, min: 0, max: 100 },
  bannerPositionY: { type: Number, default: 50, min: 0, max: 100 },
  bannerZoom: { type: Number, default: 0.78, min: 0.45, max: 2.4 },

  bio: {
    type: String,
    default: 'Hey! I am using Mainstream 💜',
    maxlength: 160,
  },

  status: {
    type: String,
    default: 'online',
  },

  friends: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],

  gamingProfile: {
    shareWithFriends: { type: Boolean, default: false },
    pcName: { type: String, default: '', maxlength: 100 },
    cpuModel: { type: String, default: '', maxlength: 180 },
    cpuCores: { type: Number, default: 0, min: 0, max: 256 },
    gpuModel: { type: String, default: '', maxlength: 180 },
    totalRamGB: { type: Number, default: 0, min: 0, max: 4096 },
    totalVramMB: { type: Number, default: 0, min: 0, max: 1048576 },
    osName: { type: String, default: '', maxlength: 120 },
    deviceType: { type: String, default: '', maxlength: 30 },
    logicalProcessors: { type: Number, default: 0, min: 0, max: 512 },
    deviceMemoryGB: { type: Number, default: 0, min: 0, max: 4096 },
    networkType: { type: String, default: '', maxlength: 30 },
    networkDownlinkMbps: { type: Number, default: 0, min: 0, max: 100000 },
    screenWidth: { type: Number, default: 0, min: 0, max: 30000 },
    screenHeight: { type: Number, default: 0, min: 0, max: 30000 },
    updatedAt: { type: Date, default: null },
  },

}, { timestamps: true })

module.exports = mongoose.model('User', userSchema)
