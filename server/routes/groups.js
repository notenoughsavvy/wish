const express = require('express')
const mongoose = require('mongoose')
const Group = require('../models/Group')
const User = require('../models/User')
const Message = require('../models/Message')
const protect = require('../middleware/auth')
const { getFriendship } = require('./messages')

const router = express.Router()
router.use(protect)

const memberMatch = (group, userId) => group.members.some((member) => member.userId.toString() === userId.toString())
const groupRole = (group, userId) => group.members.find((member) => member.userId.toString() === userId.toString())?.role
const canManage = (role) => role === 'admin' || role === 'moderator'
const notifyGroupMembers = (io, group, event, extra = {}) => {
  const payload = { groupId: group._id.toString(), ...extra }
  io?.to('group:' + group._id).emit(event, payload)
  for (const member of group.members) io?.to('user:' + member.userId).emit(event, payload)
}

async function presentGroup(group, currentUserId) {
  const ids = group.members.map((member) => member.userId)
  const users = await User.find({ _id: { $in: ids } }).select('name wishId avatar').lean()
  const byId = new Map(users.map((user) => [user._id.toString(), user]))
  return {
    _id: group._id.toString(), name: group.name, description: group.description,
    ownerId: group.ownerId.toString(), currentRole: groupRole(group, currentUserId),
    members: group.members.map((member) => ({ user: byId.get(member.userId.toString()), role: member.role, joinedAt: member.joinedAt })),
    createdAt: group.createdAt, updatedAt: group.updatedAt,
    unread: await Message.countDocuments({ groupId: group._id, senderId: { $ne: currentUserId.toString() }, readBy: { $ne: currentUserId.toString() } }),
  }
}

router.get('/', async (req, res) => {
  try {
    const groups = await Group.find({ 'members.userId': req.user._id }).sort({ updatedAt: -1 })
    return res.json({ groups: await Promise.all(groups.map((group) => presentGroup(group, req.user._id))) })
  } catch (error) {
    console.error('Could not load groups:', error.message)
    return res.status(500).json({ message: 'Could not load your groups.' })
  }
})

router.get('/invitations', async (req, res) => {
  try {
    const groups = await Group.find({ 'invitations.userId': req.user._id }).sort({ updatedAt: -1 })
    return res.json({ invitations: await Promise.all(groups.map(async (group) => {
      const invitation = group.invitations.find((item) => item.userId.equals(req.user._id))
      const inviter = invitation ? await User.findById(invitation.invitedBy).select('name').lean() : null
      return { groupId: group._id.toString(), name: group.name, description: group.description, invitedBy: inviter?.name || 'A friend' }
    })) })
  } catch (error) {
    return res.status(500).json({ message: 'Could not load group invitations.' })
  }
})

router.post('/', async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim().slice(0, 60) : ''
    const description = typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 500) : ''
    if (!name) return res.status(400).json({ message: 'Give your group a name.' })
    const group = await Group.create({ name, description, ownerId: req.user._id, members: [{ userId: req.user._id, role: 'admin' }] })
    return res.status(201).json({ group: await presentGroup(group, req.user._id) })
  } catch (error) {
    return res.status(500).json({ message: 'Could not create this group.' })
  }
})

router.get('/:groupId/messages', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId)) return res.status(400).json({ message: 'Choose a valid group.' })
    const group = await Group.findOne({ _id: req.params.groupId, 'members.userId': req.user._id })
    if (!group) return res.status(403).json({ message: 'You are not a member of this group.' })
    const messages = await Message.find({ chatId: `group:${group._id}` }).sort({ createdAt: -1 }).limit(100).lean()
    const senders = await User.find({ _id: { $in: [...new Set(messages.map((item) => item.senderId))] } }).select('name').lean()
    const names = Object.fromEntries(senders.map((person) => [person._id.toString(), person.name]))
    return res.json({ messages: messages.reverse().map((item) => ({ ...item, id: item._id.toString(), senderName: names[item.senderId] || 'Group member' })), group: await presentGroup(group, req.user._id) })
  } catch (error) {
    return res.status(500).json({ message: 'Could not load group messages.' })
  }
})

router.patch('/:groupId/messages/read', async (req, res) => {
  try {
    const group = await Group.findOne({ _id: req.params.groupId, 'members.userId': req.user._id }).select('_id')
    if (!group) return res.status(403).json({ message: 'You are not a member of this group.' })
    const userId = req.user._id.toString()
    await Message.updateMany({ groupId: group._id, senderId: { $ne: userId }, readBy: { $ne: userId } }, { $addToSet: { readBy: userId } })
    return res.json({ message: 'Group chat marked as read.' })
  } catch (error) { return res.status(500).json({ message: 'Could not mark group messages as read.' }) }
})

router.post('/:groupId/invitations', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId) || !mongoose.isValidObjectId(req.body.userId)) return res.status(400).json({ message: 'Choose a valid friend.' })
    const group = await Group.findById(req.params.groupId)
    if (!group) return res.status(404).json({ message: 'Group not found.' })
    if (!canManage(groupRole(group, req.user._id))) return res.status(403).json({ message: 'Only group admins and moderators can invite people.' })
    const friend = await getFriendship(req.user._id, req.body.userId)
    if (!friend) return res.status(403).json({ message: 'You can invite accepted friends only.' })
    if (memberMatch(group, friend._id)) return res.status(409).json({ message: 'They are already in this group.' })
    if (group.invitations.some((item) => item.userId.toString() === friend._id.toString())) return res.status(409).json({ message: 'An invitation is already waiting for them.' })
    group.invitations.push({ userId: friend._id, invitedBy: req.user._id })
    await group.save()
    const io = req.app.get('io')
    io?.to(`user:${friend._id}`).emit('group:invitation', { groupId: group._id.toString(), name: group.name, invitedBy: req.user.name || 'A friend' })
    return res.status(201).json({ message: `Invitation sent to ${friend.name}.` })
  } catch (error) {
    console.error('Could not invite group member:', error.message)
    return res.status(500).json({ message: 'Could not send this group invitation.' })
  }
})

router.post('/:groupId/invitations/respond', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId) || !['accept', 'decline'].includes(req.body.action)) return res.status(400).json({ message: 'Choose a valid invitation action.' })
    const group = await Group.findById(req.params.groupId)
    if (!group) return res.status(404).json({ message: 'Group not found.' })
    const index = group.invitations.findIndex((item) => item.userId.toString() === req.user._id.toString())
    if (index < 0) return res.status(403).json({ message: 'This invitation is no longer available.' })
    group.invitations.splice(index, 1)
    if (req.body.action === 'accept') group.members.push({ userId: req.user._id, role: 'member' })
    await group.save()
    const io = req.app.get('io')
    notifyGroupMembers(io, group, 'group:members-updated')
    return res.json({ message: req.body.action === 'accept' ? 'You joined the group.' : 'Invitation declined.' })
  } catch (error) {
    return res.status(500).json({ message: 'Could not respond to this invitation.' })
  }
})

router.patch('/:groupId', async (req, res) => {
  try {
    const group = await Group.findById(req.params.groupId)
    if (!group) return res.status(404).json({ message: 'Group not found.' })
    if (groupRole(group, req.user._id) !== 'admin') return res.status(403).json({ message: 'Only a group admin can edit its details.' })
    if (typeof req.body.name === 'string' && req.body.name.trim()) group.name = req.body.name.trim().slice(0, 60)
    if (typeof req.body.description === 'string') group.description = req.body.description.trim().slice(0, 500)
    await group.save()
    notifyGroupMembers(req.app.get('io'), group, 'group:details-updated')
    return res.json({ group: await presentGroup(group, req.user._id) })
  } catch (error) {
    return res.status(500).json({ message: 'Could not update this group.' })
  }
})

router.patch('/:groupId/members/:userId/role', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId) || !mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ message: 'Choose a valid group member.' })
    const group = await Group.findById(req.params.groupId)
    if (!group) return res.status(404).json({ message: 'Group not found.' })
    if (groupRole(group, req.user._id) !== 'admin') return res.status(403).json({ message: 'Only the group admin can change roles.' })
    const member = group.members.find((item) => item.userId.toString() === req.params.userId)
    if (!member || member.userId.equals(group.ownerId)) return res.status(400).json({ message: 'Choose a group member.' })
    if (!['moderator', 'member'].includes(req.body.role)) return res.status(400).json({ message: 'Choose a valid role.' })
    member.role = req.body.role
    await group.save()
    notifyGroupMembers(req.app.get('io'), group, 'group:members-updated')
    return res.json({ message: 'Group role updated.' })
  } catch (error) {
    return res.status(500).json({ message: 'Could not update this role.' })
  }
})

router.delete('/:groupId/members/:userId', async (req, res) => {
  try {
    const group = await Group.findById(req.params.groupId)
    if (!group) return res.status(404).json({ message: 'Group not found.' })
    const target = group.members.find((item) => item.userId.toString() === req.params.userId)
    if (!target) return res.status(404).json({ message: 'Member not found.' })
    const isSelf = req.params.userId === req.user._id.toString()
    const isAdmin = groupRole(group, req.user._id) === 'admin'
    if (target.userId.equals(group.ownerId) || (!isSelf && !isAdmin)) return res.status(403).json({ message: 'Only the admin can remove members, and the owner cannot leave.' })
    group.members = group.members.filter((item) => item.userId.toString() !== req.params.userId)
    await group.save()
    notifyGroupMembers(req.app.get('io'), group, 'group:members-updated')
    req.app.get('io')?.to('user:' + req.params.userId).emit('group:members-updated', { groupId: group._id.toString() })
    return res.json({ message: isSelf ? 'You left the group.' : 'Member removed.' })
  } catch (error) {
    return res.status(500).json({ message: 'Could not update group members.' })
  }
})

module.exports = router
