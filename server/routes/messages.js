const express = require('express')
const mongoose = require('mongoose')
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')

const Message = require('../models/Message')
const Group = require('../models/Group')
const User = require('../models/User')
const protect = require('../middleware/auth')

const router = express.Router()
const attachmentDirectory = path.join(__dirname, '../uploads/attachments')
fs.mkdirSync(attachmentDirectory, { recursive: true })
const allowedAttachmentExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf', '.txt', '.csv', '.docx', '.xlsx', '.pptx', '.mp3', '.wav', '.ogg', '.m4a', '.webm'])
const attachmentUpload = multer({
  storage: multer.diskStorage({
    destination: attachmentDirectory,
    filename: (req, file, callback) => callback(null, `${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase()
    if (!allowedAttachmentExtensions.has(extension)) return callback(new Error('This file type is not supported.'))
    callback(null, true)
  },
})

async function getFriendship(userId, friendId) {
  if (!mongoose.isValidObjectId(friendId) || userId.toString() === friendId.toString()) return null

  const userObjectId = new mongoose.Types.ObjectId(userId)

  const [user, friend] = await Promise.all([
    User.findById(userObjectId).select('friends'),
    User.findById(friendId).select('friends name wishId avatar')
  ])

  if (!user || !friend) return null

  const friendsOnBothSides = user.friends.some((id) => id.equals(friendId))
    && friend.friends.some((id) => id.equals(userId))

  return friendsOnBothSides ? friend : null
}

function getConversationId(firstId, secondId) {
  return [firstId.toString(), secondId.toString()].sort().join(':')
}

router.get('/unread', protect, async (req, res) => {
  try {
    const userId = req.user._id.toString()
    const unread = await Message.aggregate([
      { $match: { senderId: { $ne: userId }, readBy: { $ne: userId } } },
      { $group: { _id: '$chatId', count: { $sum: 1 } } },
    ])
    const counts = Object.fromEntries(unread.map(({ _id, count }) => {
      const friendId = _id.split(':').find((participantId) => participantId !== userId)
      return [friendId, count]
    }).filter(([friendId]) => friendId))

    return res.json({ counts, total: unread.reduce((sum, item) => sum + item.count, 0) })
  } catch (error) {
    console.error('Could not load unread counts:', error.message)
    return res.status(500).json({ message: 'Could not load unread messages.' })
  }
})

// Recent conversations power the Messages inbox (latest message first).
router.get('/inbox', protect, async (req, res) => {
  try {
    const userId = req.user._id.toString()
    const user = await User.findById(userId).select('friends')
    if (!user) return res.status(404).json({ message: 'Account not found.' })
    const friendIds = user.friends.map((id) => id.toString())
    if (!friendIds.length) return res.json({ conversations: [] })

    const chatIds = friendIds.map((friendId) => getConversationId(userId, friendId))
    const [recentMessages, friends] = await Promise.all([
      Message.aggregate([
        { $match: { chatId: { $in: chatIds } } },
        { $sort: { createdAt: -1 } },
        { $group: { _id: '$chatId', message: { $first: '$$ROOT' } } },
        { $sort: { 'message.createdAt': -1 } },
      ]),
      User.find({ _id: { $in: friendIds } }).select('name wishId avatar'),
    ])
    const friendsById = new Map(friends.map((friend) => [friend._id.toString(), friend]))
    const conversations = recentMessages.flatMap(({ _id, message }) => {
      const friendId = _id.split(':').find((id) => id !== userId)
      const friend = friendsById.get(friendId)
      if (!friend) return []
      return [{
        friendId,
        friend: { _id: friendId, name: friend.name, wishId: friend.wishId, avatar: friend.avatar },
        lastMessage: {
          text: message.text || '',
          type: message.type || 'text',
          senderId: message.senderId,
          attachmentName: message.attachment?.name || '',
          attachmentMimeType: message.attachment?.mimeType || '',
          eventTitle: message.eventTitle || '',
          createdAt: message.createdAt,
        },
      }]
    })
    return res.json({ conversations })
  } catch (error) {
    console.error('Could not load conversation inbox:', error.message)
    return res.status(500).json({ message: 'Could not load your recent conversations.' })
  }
})

router.post('/attachments', protect, (req, res, next) => {
  attachmentUpload.single('file')(req, res, (error) => {
    if (error) return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message: error.message || 'Could not upload this attachment.' })
    next()
  })
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a file to attach.' })
  const group = req.body.groupId && mongoose.isValidObjectId(req.body.groupId)
    ? await Group.findOne({ _id: req.body.groupId, 'members.userId': req.user._id }).select('_id')
    : null
  const friend = req.body.groupId ? null : await getFriendship(req.user._id, req.body.friendId)
  if (req.body.groupId ? !group : !friend) {
    await fs.promises.unlink(req.file.path).catch(() => {})
    return res.status(403).json({ message: 'You can only attach files to an accepted friend conversation.' })
  }
  return res.status(201).json({
    attachment: {
      url: `/uploads/attachments/${req.file.filename}`,
      name: path.basename(req.file.originalname).slice(0, 180),
      mimeType: req.file.mimetype,
      size: req.file.size,
    },
  })
})

router.get('/:friendId', protect, async (req, res) => {
  try {
    const friend = await getFriendship(req.user._id, req.params.friendId)

    if (!friend) {
      return res.status(403).json({ message: 'You can only message an accepted friend.' })
    }

    const chatId = getConversationId(req.user._id, friend._id)
    const messages = await Message.find({ chatId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()

    return res.json({ messages: messages.reverse(), friend })
  } catch (error) {
    console.error('Could not load messages:', error.message)
    return res.status(500).json({ message: 'Could not load this conversation.' })
  }
})

router.patch('/:friendId/read', protect, async (req, res) => {
  try {
    const friend = await getFriendship(req.user._id, req.params.friendId)
    if (!friend) {
      return res.status(403).json({ message: 'You can only read messages from an accepted friend.' })
    }

    const chatId = getConversationId(req.user._id, friend._id)
    const userId = req.user._id.toString()
    await Message.updateMany(
      { chatId, senderId: { $ne: userId }, readBy: { $ne: userId } },
      { $addToSet: { readBy: userId } }
    )

    return res.json({ message: 'Conversation marked as read.' })
  } catch (error) {
    console.error('Could not mark messages as read:', error.message)
    return res.status(500).json({ message: 'Could not mark messages as read.' })
  }
})

module.exports = { router, getFriendship, getConversationId }
