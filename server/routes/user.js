
const express = require('express')
const multer = require('multer')
const path = require('path')
const fs = require('fs')

const User = require('../models/User')
const FriendRequest = require('../models/FriendRequest')
const protect = require('../middleware/auth')

const router = express.Router()

function notifyFriendData(req, userIds) {
  const io = req.app.get('io')
  if (!io) return

  for (const userId of new Set(userIds.map((id) => id.toString()))) {
    io.to(`user:${userId}`).emit('friends:updated')
  }
}

// Create uploads folder if it doesn't exist
const uploadDir = path.join(__dirname, '../uploads')

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true })
}

// Avatar upload settings
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname)
    cb(null, `${req.user._id}-${file.fieldname}-${Date.now()}${extension}`)
  }
})

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error('Only image files are allowed'))
    }
  }
})

// GET MY PROFILE
router.get('/me', protect, (req, res) => {
  res.json({ user: req.user })
})

// UPDATE PROFILE
router.patch('/me', protect, async (req, res) => {
  try {
    const { name, bio, bannerPositionX, bannerPositionY, bannerZoom } = req.body

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({ message: 'Name cannot be empty' })
      }
      req.user.name = name.trim()
    }

    if (bio !== undefined) {
      if (bio.length > 160) {
        return res.status(400).json({ message: 'Bio must be under 160 characters' })
      }
      req.user.bio = bio.trim()
    }

    for (const [field, value, min, max] of [
      ['bannerPositionX', bannerPositionX, 0, 100],
      ['bannerPositionY', bannerPositionY, 0, 100],
      ['bannerZoom', bannerZoom, 0.45, 2.4],
    ]) {
      if (value === undefined) continue
      const number = Number(value)
      if (!Number.isFinite(number)) return res.status(400).json({ message: 'Banner crop settings must be numbers' })
      req.user[field] = Math.max(min, Math.min(max, number))
    }

    await req.user.save()
    notifyFriendData(req, req.user.friends)

    res.json({
      message: 'Profile updated!',
      user: req.user
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Could not update profile' })
  }
})

// UPLOAD AVATAR
router.post('/avatar', protect, upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please select an image' })
    }

    req.user.avatar = `/uploads/${req.file.filename}`
    await req.user.save()

    res.json({
      message: 'Profile picture updated!',
      avatar: req.user.avatar,
      user: req.user
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Avatar upload failed' })
  }
})

// UPLOAD PROFILE BANNER
router.post('/banner', protect, upload.single('banner'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Please select an image' })
    req.user.banner = `/uploads/${req.file.filename}`
    req.user.bannerPositionX = 50
    req.user.bannerPositionY = 50
    req.user.bannerZoom = 0.78
    await req.user.save()
    notifyFriendData(req, req.user.friends)
    res.json({ message: 'Profile banner updated!', banner: req.user.banner, user: req.user })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Banner upload failed' })
  }
})

// SEARCH USERS BY GMAIL OR Mainstream ID
router.get('/search', protect, async (req, res) => {
  try {
    const q = typeof req.query.q === 'string'
      ? req.query.q.trim().replace(/^@/, '').slice(0, 60)
      : ''

    if (q.length < 2) return res.json({ users: [] })

    const escapedQuery = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const query = new RegExp(escapedQuery, 'i')

    const users = await User.find({
      _id: { $ne: req.user._id },
      $or: [
        { email: query },
        { wishId: query },
        { name: query }
      ]
    }).select('name email wishId avatar bio banner bannerPositionX bannerPositionY bannerZoom').limit(20)

    res.json({ users })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Search failed' })
  }
})

// SEND FRIEND REQUEST
router.post('/friends/request', protect, async (req, res) => {
  try {
    const identifier = typeof req.body.identifier === 'string'
      ? req.body.identifier.trim().replace(/^@/, '').slice(0, 100)
      : ''

    if (!identifier) {
      return res.status(400).json({ message: 'Enter a Gmail or Mainstream ID' })
    }

    const cleanIdentifier = identifier

    const target = await User.findOne({
      $or: [
        { email: cleanIdentifier.toLowerCase() },
        { wishId: cleanIdentifier }
      ]
    })

    if (!target) {
      return res.status(404).json({ message: 'User not found' })
    }

    if (target._id.equals(req.user._id)) {
      return res.status(400).json({ message: 'You cannot add yourself' })
    }

    if (req.user.friends.some(id => id.equals(target._id))) {
      return res.status(400).json({ message: 'Already friends' })
    }

    const incoming = await FriendRequest.findOne({
      from: target._id,
      to: req.user._id,
      status: 'pending'
    })

    if (incoming) {
      return res.status(409).json({ message: 'This person already sent you a request. Accept it from your requests.' })
    }

    const existing = await FriendRequest.findOne({
      from: req.user._id,
      to: target._id,
      status: 'pending'
    })

    if (existing) {
      return res.status(409).json({ message: 'Request already sent' })
    }

    const request = await FriendRequest.create({
      from: req.user._id,
      to: target._id
    })

    notifyFriendData(req, [target._id])

    res.status(201).json({
      message: 'Friend request sent!',
      request
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Could not send request' })
  }
})

// GET INCOMING FRIEND REQUESTS
router.get('/friends/requests', protect, async (req, res) => {
  try {
    const requests = await FriendRequest.find({
      to: req.user._id,
      status: 'pending'
    }).populate('from', 'name email wishId avatar')

    res.json({ requests })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Could not load requests' })
  }
})

// GET OUTGOING FRIEND REQUESTS
router.get('/friends/requests/sent', protect, async (req, res) => {
  try {
    const requests = await FriendRequest.find({
      from: req.user._id,
      status: 'pending'
    }).populate('to', 'name email wishId avatar')

    res.json({ requests })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Could not load sent requests' })
  }
})

// ACCEPT OR REJECT FRIEND REQUEST
router.patch('/friends/requests/:id', protect, async (req, res) => {
  try {
    const { action } = req.body

    if (!['accept', 'reject'].includes(action)) {
      return res.status(400).json({ message: 'Invalid action' })
    }

    const request = await FriendRequest.findOne({
      _id: req.params.id,
      to: req.user._id,
      status: 'pending'
    })

    if (!request) {
      return res.status(404).json({ message: 'Request not found' })
    }

    request.status = action === 'accept' ? 'accepted' : 'rejected'
    await request.save()

    if (action === 'accept') {
      await User.findByIdAndUpdate(request.from, {
        $addToSet: { friends: request.to }
      })

      await User.findByIdAndUpdate(request.to, {
        $addToSet: { friends: request.from }
      })
    }

    notifyFriendData(req, [request.from, request.to])

    res.json({ message: `Request ${action}ed successfully` })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Could not process request' })
  }
})

// GET FRIEND LIST
router.get('/friends', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('friends', 'name email wishId avatar bio banner bannerPositionX bannerPositionY bannerZoom')

    res.json({ friends: user.friends })
  } catch (error) {
    console.error(error)
    res.status(500).json({ message: 'Could not load friends' })
  }
})

module.exports = router
