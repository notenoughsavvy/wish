
const http = require('http')
const mongoose = require('mongoose')
const jwt = require('jsonwebtoken')
const { Server } = require('socket.io')
const path = require('path')
const crypto = require('crypto')
const fs = require('fs')

require('dotenv').config({ path: path.join(__dirname, '.env') })

const app = require('./app')
const server = http.createServer(app)
const User = require('./models/User')
const Message = require('./models/Message')
const CalendarEvent = require('./models/CalendarEvent')
const Notification = require('./models/Notification')
const Group = require('./models/Group')
const { getFriendship, getConversationId } = require('./routes/messages')

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      const configured = (process.env.CORS_ORIGINS || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
      const allowed = new Set([
        'http://localhost:5173',
        'http://localhost',
        'http://127.0.0.1:5173',
        'capacitor://localhost',
        'https://localhost',
        'https://notenoughsavvy.github.io',
        process.env.RENDER_EXTERNAL_URL,
        ...configured,
      ].filter(Boolean))
      if (!origin || allowed.has(origin)) return callback(null, true)
      return callback(new Error('Origin is not allowed by CORS'))
    },
    methods: ['GET', 'POST']
  }
})

app.set('io', io)

const presenceCounts = new Map()
const voiceRooms = new Map()
const voiceCalls = new Map()
const voiceScreenFrameTimes = new Map()
const gamingTelemetry = new Map()

async function gamingFriendIds(userId) {
  const user = await User.findById(userId).select('friends gamingProfile name').lean()
  return user ? { user, friendIds: user.friends.map((id) => id.toString()) } : { user: null, friendIds: [] }
}

function stopGamingTelemetry(userId) {
  gamingTelemetry.delete(userId)
  io.to(`gaming:watch:${userId}`).emit('gaming:telemetry:offline', { userId })
}

function publicVoiceRoom(room) {
  return {
    id: room.id,
    name: room.name,
    participantCount: room.participants.size,
    participants: [...room.participants].map(([userId, participant]) => ({
      userId,
      name: participant.name,
      hasMic: Boolean(participant.hasMic),
      muted: Boolean(participant.muted),
    })),
  }
}

function broadcastVoiceRooms() {
  io.emit('voice:rooms:updated')
}

function clearVoiceRoom(roomId) {
  const room = voiceRooms.get(roomId)
  if (!room) return
  for (const [userId, participant] of room.participants) {
    io.sockets.sockets.get(participant.socketId)?.leave(`voice:${roomId}`)
    for (const [otherId, other] of room.participants) {
      if (otherId !== userId) {
        io.to(other.socketId).emit('voice:peer-left', { roomId, userId })
      }
    }
  }
  voiceRooms.delete(roomId)
  broadcastVoiceRooms()
}

function leaveVoiceRoom(socket, roomId) {
  const room = voiceRooms.get(roomId)
  if (!room) return

  const participant = room.participants.get(socket.userId)
  if (!participant || participant.socketId !== socket.id) return

  room.participants.delete(socket.userId)
  socket.leave(`voice:${roomId}`)
  for (const member of room.participants.values()) {
    io.to(member.socketId).emit('voice:peer-left', { roomId, userId: socket.userId })
  }

  if (room.directCallId) {
    const call = voiceCalls.get(room.directCallId)
    if (call) {
      const otherUserId = call.callerId === socket.userId ? call.calleeId : call.callerId
      io.to(`user:${otherUserId}`).emit('voice:call:ended', { callId: call.id })
      voiceCalls.delete(call.id)
      for (const member of room.participants.values()) {
        io.sockets.sockets.get(member.socketId)?.leave(`voice:${roomId}`)
      }
      room.participants.clear()
      voiceRooms.delete(roomId)
    }
  } else if (room.participants.size === 0) {
    voiceRooms.delete(roomId)
  }

  broadcastVoiceRooms()
}

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token
    if (!token) return next(new Error('Authentication required'))

    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    const user = await User.findById(decoded.userId).select('_id')
    if (!user) return next(new Error('User not found'))

    socket.userId = user._id.toString()
    return next()
  } catch {
    return next(new Error('Invalid or expired login session'))
  }
})

// Socket.IO
io.on('connection', (socket) => {
  console.log('User connected:', socket.id)
  socket.join(`user:${socket.userId}`)

  gamingFriendIds(socket.userId).then(({ friendIds }) => {
    for (const friendId of friendIds) socket.join(`gaming:watch:${friendId}`)
  }).catch((error) => console.error('Could not join Gaming Analysis rooms:', error.message))

  socket.on('gaming:telemetry:list', async (acknowledge = () => {}) => {
    try {
      const { friendIds } = await gamingFriendIds(socket.userId)
      const friends = friendIds.map((id) => gamingTelemetry.get(id))
        .filter((entry) => entry && Date.now() - entry.timestamp < 15000)
      acknowledge({ friends })
    } catch (error) {
      acknowledge({ error: 'Could not load live gaming stats.' })
    }
  })

  socket.on('gaming:telemetry:share', async (payload = {}, acknowledge = () => {}) => {
    try {
      const { user, friendIds } = await gamingFriendIds(socket.userId)
      if (!user?.gamingProfile?.shareWithFriends) return acknowledge({ error: 'Turn on sharing in Gaming Analysis first.' })
      const number = (value, max = 1000000) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(max, Number(value))) : null
      const string = (value, max = 180) => typeof value === 'string' ? value.trim().slice(0, max) : ''
      const hardware = payload.hardware || {}
      const usage = payload.usage || {}
      const entry = {
        userId: socket.userId,
        name: string(user.name, 40),
        hardware: {
          pcName: string(hardware.pcName, 100), cpuModel: string(hardware.cpuModel), cpuCores: number(hardware.cpuCores, 256),
          gpuModel: string(hardware.gpuModel), totalRamGB: number(hardware.totalRamGB, 4096), totalVramMB: number(hardware.totalVramMB, 1048576), osName: string(hardware.osName, 120),
          deviceType: string(hardware.deviceType, 30), logicalProcessors: number(hardware.logicalProcessors, 512), deviceMemoryGB: number(hardware.deviceMemoryGB, 4096),
          networkType: string(hardware.networkType, 30), networkDownlinkMbps: number(hardware.networkDownlinkMbps, 100000),
          screenWidth: number(hardware.screenWidth, 30000), screenHeight: number(hardware.screenHeight, 30000),
        },
        usage: {
          cpuPercent: number(usage.cpuPercent, 100), gpuPercent: number(usage.gpuPercent, 100), gameFps: number(usage.gameFps, 1000), memoryUsedGB: number(usage.memoryUsedGB, 4096),
          vramUsedMB: number(usage.vramUsedMB, 1048576), gpuTemperatureC: number(usage.gpuTemperatureC, 150), thermalZoneC: number(usage.thermalZoneC, 150), fps: number(usage.fps, 1000),
        },
        game: payload.game && typeof payload.game.name === 'string' ? {
          name: string(payload.game.name, 100),
          playedMinutes: number(payload.game.playedMinutes, 10000000),
          status: payload.game.status === 'recent' ? 'recent' : 'live',
        } : null,
        timestamp: Date.now(),
      }
      gamingTelemetry.set(socket.userId, entry)
      for (const friendId of friendIds) io.to(`gaming:watch:${friendId}`).emit('gaming:telemetry:update', entry)
      acknowledge({ ok: true })
    } catch (error) {
      acknowledge({ error: 'Could not share gaming stats.' })
    }
  })

  socket.on('gaming:telemetry:stop', () => stopGamingTelemetry(socket.userId))

  const connectionCount = presenceCounts.get(socket.userId) || 0
  presenceCounts.set(socket.userId, connectionCount + 1)
  if (connectionCount === 0) {
    io.to(`presence:${socket.userId}`).emit('presence:update', {
      userId: socket.userId,
      online: true,
    })
  }

  socket.on('presence:watch', async (userIds = [], acknowledge = () => {}) => {
    try {
      const currentUser = await User.findById(socket.userId).select('friends')
      const friendIds = new Set(currentUser.friends.map((id) => id.toString()))
      const requestedIds = [...new Set(Array.isArray(userIds)
        ? userIds.filter((id) => typeof id === 'string' && friendIds.has(id))
        : [])].slice(0, 100)

      for (const userId of requestedIds) socket.join(`presence:${userId}`)
      return acknowledge({
        onlineIds: requestedIds.filter((userId) => (presenceCounts.get(userId) || 0) > 0),
      })
    } catch (error) {
      console.error('Could not subscribe to presence:', error.message)
      return acknowledge({ error: 'Could not load online status.' })
    }
  })

  socket.on('voice:rooms:list', async (...args) => {
    const acknowledge = typeof args.at(-1) === 'function' ? args.at(-1) : () => {}
    try {
      const currentUser = await User.findById(socket.userId).select('friends')
      const friendIds = new Set(currentUser.friends.map((id) => id.toString()))
      const rooms = [...voiceRooms.values()]
        .filter((room) => !room.directCall && (room.ownerId === socket.userId || friendIds.has(room.ownerId)))
        .map(publicVoiceRoom)
      acknowledge({ rooms })
    } catch (error) {
      console.error('Could not list voice rooms:', error.message)
      acknowledge({ error: 'Could not load voice rooms.' })
    }
  })

  socket.on('voice:room:create', async ({ name, groupId } = {}, acknowledge = () => {}) => {
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 40) : ''
    if (!cleanName) return acknowledge({ error: 'Enter a voice room name.' })
    if ([...voiceRooms.values()].filter((room) => !room.directCall).length >= 30) {
      return acknowledge({ error: 'There are too many active voice rooms. Try again later.' })
    }

    let group = null
    if (groupId) {
      if (!mongoose.isValidObjectId(groupId)) return acknowledge({ error: 'Choose a valid group.' })
      group = await Group.findOne({ _id: groupId, 'members.userId': socket.userId }).select('_id members name')
      if (!group) return acknowledge({ error: 'Only group members can start a group call.' })
    }
    const id = crypto.randomBytes(4).toString('hex').toUpperCase()
    const room = {
      id,
      name: cleanName,
      ownerId: socket.userId,
      directCall: false,
      groupId: group?._id.toString() || null,
      participants: new Map(),
      messages: [],
    }
    voiceRooms.set(id, room)
    broadcastVoiceRooms()
    if (group) {
      const caller = await User.findById(socket.userId).select('name').lean()
      for (const member of group.members) {
        const memberId = member.userId.toString()
        if (memberId !== socket.userId) io.to(`user:${memberId}`).emit('voice:group:invite', { roomId: id, roomName: cleanName, groupId: group._id.toString(), groupName: group.name, callerName: caller?.name || 'A group member' })
      }
    }
    return acknowledge({ room: publicVoiceRoom(room) })
  })

  socket.on('voice:room:delete', ({ roomId } = {}, acknowledge = () => {}) => {
    const room = voiceRooms.get(roomId)
    if (!room || room.ownerId !== socket.userId || room.participants.size > 0) {
      return acknowledge({ error: 'This empty room cannot be removed.' })
    }
    voiceRooms.delete(roomId)
    broadcastVoiceRooms()
    return acknowledge({ ok: true })
  })

  socket.on('voice:room:join', async ({ roomId, hasMic = false } = {}, acknowledge = () => {}) => {
    try {
      const room = voiceRooms.get(roomId)
      if (!room) return acknowledge({ error: 'That voice room is no longer available.' })
      if (!room.directCall && room.groupId) {
        const member = await Group.exists({ _id: room.groupId, 'members.userId': socket.userId })
        if (!member) return acknowledge({ error: 'This group call is only for group members.' })
      } else if (!room.directCall && room.ownerId !== socket.userId) {
        const friendship = await getFriendship(socket.userId, room.ownerId)
        if (!friendship) return acknowledge({ error: 'Voice rooms are available to the host’s friends.' })
      }
      if (!room.participants.has(socket.userId) && room.participants.size >= 6) {
        return acknowledge({ error: 'This voice room is full (6 people max).' })
      }

      const existingRoom = [...voiceRooms.values()].find((item) => item.participants.has(socket.userId))
      if (existingRoom && existingRoom.id !== roomId) {
        return acknowledge({ error: 'Leave your current voice room before joining another.' })
      }
      if (room.directCall) {
        const call = voiceCalls.get(room.directCallId)
        const mayJoin = call && (socket.userId === call.callerId
          || (socket.userId === call.calleeId && call.status === 'accepted'))
        if (!mayJoin) return acknowledge({ error: 'This call is not available to join.' })
      }

      const currentParticipant = room.participants.get(socket.userId)
      if (currentParticipant && currentParticipant.socketId !== socket.id) {
        return acknowledge({ error: 'This account is already in voice on another tab.' })
      }

      const currentUser = await User.findById(socket.userId).select('name')
      if (!voiceRooms.has(roomId)) return acknowledge({ error: 'That voice room is no longer available.' })
      if (!currentParticipant && room.participants.size >= 6) {
        return acknowledge({ error: 'This voice room is full (6 people max).' })
      }
      room.messages ||= []
      const peers = [...room.participants].filter(([userId]) => userId !== socket.userId)
        .map(([userId, participant]) => ({ userId, name: participant.name, hasMic: Boolean(participant.hasMic), muted: Boolean(participant.muted) }))
      room.participants.set(socket.userId, {
        socketId: socket.id,
        name: currentUser?.name || 'Mainstream friend',
        hasMic: Boolean(hasMic),
        muted: false,
      })
      socket.join(`voice:${roomId}`)

      for (const peer of room.participants.values()) {
        if (peer.socketId !== socket.id) {
          io.to(peer.socketId).emit('voice:peer-joined', {
            roomId,
            userId: socket.userId,
            name: currentUser?.name || 'Mainstream friend',
            hasMic: Boolean(hasMic),
            muted: false,
          })
        }
      }

      const updatedRoom = publicVoiceRoom(room)
      broadcastVoiceRooms()
      return acknowledge({ room: updatedRoom, peers, chatMessages: room.messages.slice(-100) })
    } catch (error) {
      console.error('Could not join voice room:', error.message)
      return acknowledge({ error: 'Could not join this voice room.' })
    }
  })

  socket.on('voice:chat:send', ({ roomId, text } = {}, acknowledge = () => {}) => {
    const room = voiceRooms.get(roomId)
    if (!room?.participants.has(socket.userId)) return acknowledge({ error: 'Join this voice room before chatting.' })
    const cleanText = typeof text === 'string' ? text.trim().slice(0, 2000) : ''
    if (!cleanText) return acknowledge({ error: 'Write a message first.' })
    const participant = room.participants.get(socket.userId)
    const message = {
      id: crypto.randomUUID(),
      userId: socket.userId,
      name: participant.name,
      text: cleanText,
      timestamp: Date.now(),
    }
    room.messages ||= []
    room.messages.push(message)
    if (room.messages.length > 100) room.messages.splice(0, room.messages.length - 100)
    socket.to(`voice:${roomId}`).emit('voice:chat:message', { roomId, message })
    acknowledge({ message })
  })

  socket.on('voice:mic:update', ({ roomId, muted } = {}) => {
    const room = voiceRooms.get(roomId)
    const participant = room?.participants.get(socket.userId)
    if (!participant) return
    participant.muted = Boolean(muted)
    for (const peer of room.participants.values()) {
      if (peer.socketId !== socket.id) io.to(peer.socketId).emit('voice:peer-status', { roomId, userId: socket.userId, hasMic: Boolean(participant.hasMic), muted: participant.muted })
    }
    broadcastVoiceRooms()
  })

  socket.on('voice:room:leave', ({ roomId } = {}) => leaveVoiceRoom(socket, roomId))

  socket.on('voice:signal', ({ roomId, toUserId, description, candidate } = {}) => {
    const room = voiceRooms.get(roomId)
    if (!room?.participants.has(socket.userId) || !room.participants.has(toUserId)) return
    const target = room.participants.get(toUserId)
    io.to(target.socketId).emit('voice:signal', {
      roomId,
      fromUserId: socket.userId,
      ...(description ? { description } : {}),
      ...(candidate ? { candidate } : {}),
    })
  })

  socket.on('voice:screen:start', ({ roomId } = {}) => {
    const room = voiceRooms.get(roomId)
    if (!room?.participants.has(socket.userId)) return
    for (const participant of room.participants.values()) {
      if (participant.socketId !== socket.id) io.to(participant.socketId).emit('voice:screen:start', { roomId, userId: socket.userId })
    }
  })

  socket.on('voice:screen:frame', ({ roomId, frame } = {}) => {
    const room = voiceRooms.get(roomId)
    if (!room?.participants.has(socket.userId) || typeof frame !== 'string' || frame.length > 450_000) return
    const now = Date.now()
    const lastFrameAt = voiceScreenFrameTimes.get(socket.userId) || 0
    if (now - lastFrameAt < 200) return
    voiceScreenFrameTimes.set(socket.userId, now)
    for (const participant of room.participants.values()) {
      if (participant.socketId !== socket.id) io.to(participant.socketId).emit('voice:screen:frame', { roomId, userId: socket.userId, frame })
    }
  })

  socket.on('voice:screen:stop', ({ roomId } = {}) => {
    const room = voiceRooms.get(roomId)
    if (!room?.participants.has(socket.userId)) return
    for (const participant of room.participants.values()) {
      if (participant.socketId !== socket.id) io.to(participant.socketId).emit('voice:screen:stop', { roomId, userId: socket.userId })
    }
  })

  socket.on('voice:call:start', async ({ friendId } = {}, acknowledge = () => {}) => {
    try {
      const friend = await getFriendship(socket.userId, friendId)
      if (!friend) return acknowledge({ error: 'Voice calls are available between friends.' })
      if ([...voiceRooms.values()].some((room) => room.participants.has(socket.userId))) {
        return acknowledge({ error: 'Leave your current voice room before starting a call.' })
      }
      const friendSockets = await io.in(`user:${friend._id}`).allSockets()
      if (friendSockets.size === 0) return acknowledge({ error: 'This friend is offline right now.' })

      const caller = await User.findById(socket.userId).select('name')
      const callId = crypto.randomUUID()
      const roomId = `CALL-${callId}`
      const call = {
        id: callId,
        roomId,
        callerId: socket.userId,
        calleeId: friend._id.toString(),
        callerName: caller?.name || 'Mainstream friend',
        calleeName: friend.name,
        status: 'ringing',
      }
      voiceCalls.set(callId, call)
      voiceRooms.set(roomId, {
        id: roomId,
        name: `Call with ${friend.name}`,
        ownerId: socket.userId,
        directCall: true,
        directCallId: callId,
        participants: new Map(),
      })

      io.to(`user:${call.calleeId}`).emit('voice:call:incoming', {
        callId,
        callerId: call.callerId,
        callerName: call.callerName,
      })
      return acknowledge({ callId })
    } catch (error) {
      console.error('Could not start voice call:', error.message)
      return acknowledge({ error: 'Could not start this call.' })
    }
  })

  socket.on('voice:call:accept', ({ callId } = {}, acknowledge = () => {}) => {
    const call = voiceCalls.get(callId)
    if (!call || call.calleeId !== socket.userId || call.status !== 'ringing') {
      return acknowledge({ error: 'This call is no longer available.' })
    }
    if ([...voiceRooms.values()].some((room) => room.participants.has(socket.userId))) {
      return acknowledge({ error: 'Leave your current voice room before answering.' })
    }

    call.status = 'accepted'
    const acceptedCall = { callId: call.id, roomId: call.roomId, roomName: voiceRooms.get(call.roomId).name }
    io.to(`user:${call.callerId}`).emit('voice:call:accepted', acceptedCall)
    return acknowledge(acceptedCall)
  })

  socket.on('voice:call:decline', ({ callId } = {}, acknowledge = () => {}) => {
    const call = voiceCalls.get(callId)
    if (!call || call.calleeId !== socket.userId) return acknowledge({ error: 'This call is no longer available.' })
    io.to(`user:${call.callerId}`).emit('voice:call:declined', { callId })
    voiceCalls.delete(callId)
    clearVoiceRoom(call.roomId)
    return acknowledge({ ok: true })
  })

  socket.on('voice:call:cancel', ({ callId } = {}, acknowledge = () => {}) => {
    const call = voiceCalls.get(callId)
    if (!call || call.callerId !== socket.userId) return acknowledge({ error: 'This call is no longer available.' })
    io.to(`user:${call.calleeId}`).emit('voice:call:ended', { callId })
    voiceCalls.delete(callId)
    clearVoiceRoom(call.roomId)
    return acknowledge({ ok: true })
  })

  socket.on('group:join', async ({ groupId } = {}, acknowledge = () => {}) => {
    try {
      if (!mongoose.isValidObjectId(groupId)) return acknowledge({ error: 'Choose a valid group.' })
      const group = await Group.findOne({ _id: groupId, 'members.userId': socket.userId }).select('_id name')
      if (!group) return acknowledge({ error: 'You are not a member of this group.' })
      socket.join(`group:${group._id}`)
      return acknowledge({ chatId: `group:${group._id}`, group: { _id: group._id.toString(), name: group.name } })
    } catch (error) {
      console.error('Could not join group chat:', error.message)
      return acknowledge({ error: 'Could not open this group chat.' })
    }
  })

  socket.on('group:send', async ({ groupId, text, fontStyle, attachment } = {}, acknowledge = () => {}) => {
    try {
      const cleanText = typeof text === 'string' ? text.trim() : ''
      if (!mongoose.isValidObjectId(groupId)) return acknowledge({ error: 'Choose a valid group.' })
      let cleanAttachment = null
      if (attachment) {
        const fileName = typeof attachment.name === 'string' ? path.basename(attachment.name).slice(0, 180) : 'attachment'
        const url = typeof attachment.url === 'string' ? attachment.url : ''
        const expectedDirectory = path.resolve(__dirname, 'uploads', 'attachments')
        const filePath = path.resolve(expectedDirectory, path.basename(url))
        const uploaded = url.startsWith('/uploads/attachments/') && filePath.startsWith(expectedDirectory + path.sep) && fs.existsSync(filePath)
        let giphy = false
        if (/^https:\/\//i.test(url)) {
          try { const remoteUrl = new URL(url); giphy = remoteUrl.protocol === 'https:' && !remoteUrl.port && (/^media\d*\.giphy\.com$/i.test(remoteUrl.hostname) || remoteUrl.hostname === 'i.giphy.com') && remoteUrl.pathname.toLowerCase().endsWith('.gif') } catch { giphy = false }
        }
        if (url.length > 2048 || (!uploaded && !giphy)) return acknowledge({ error: 'This attachment is not available to send.' })
        cleanAttachment = { url, name: fileName, mimeType: typeof attachment.mimeType === 'string' ? attachment.mimeType.slice(0, 120) : 'application/octet-stream', size: Number.isFinite(attachment.size) ? Math.min(Math.max(0, attachment.size), 20 * 1024 * 1024) : 0 }
      }
      if ((!cleanText && !cleanAttachment) || cleanText.length > 2000) return acknowledge({ error: 'Messages must be between 1 and 2000 characters.' })
      const group = await Group.findOne({ _id: groupId, 'members.userId': socket.userId }).select('_id name members')
      if (!group) return acknowledge({ error: 'You are not a member of this group.' })
      const chatId = 'group:' + group._id
      const cleanFontStyle = ['default', 'serif', 'mono', 'cursive', 'italic'].includes(fontStyle) ? fontStyle : 'default'
      const message = await Message.create({ chatId, groupId: group._id, senderId: socket.userId, text: cleanText, fontStyle: cleanFontStyle, ...(cleanAttachment ? { attachment: cleanAttachment } : {}), readBy: [socket.userId] })
      const sender = await User.findById(socket.userId).select('name').lean()
      const savedMessage = { id: message._id.toString(), chatId, groupId: group._id.toString(), senderId: socket.userId, senderName: sender?.name || 'Group member', text: message.text, fontStyle: message.fontStyle, ...(message.attachment?.url ? { attachment: message.attachment } : {}), createdAt: message.createdAt }
      io.to('group:' + group._id).emit('group:message', savedMessage)
      for (const member of group.members) {
        const memberId = member.userId.toString()
        if (memberId !== socket.userId) io.to('user:' + memberId).emit('messages:received', { ...savedMessage, groupName: group.name })
      }
      return acknowledge({ message: savedMessage })
    } catch (error) {
      console.error('Could not send group message:', error.message)
      return acknowledge({ error: 'Message could not be sent. Please try again.' })
    }
  })

  socket.on('chat:join', async ({ friendId } = {}, acknowledge = () => {}) => {
    try {
      const friend = await getFriendship(socket.userId, friendId)
      if (!friend) return acknowledge({ error: 'You can only chat with an accepted friend.' })

      const chatId = getConversationId(socket.userId, friend._id)
      socket.join(chatId)
      return acknowledge({ chatId })
    } catch (error) {
      console.error('Could not join chat:', error.message)
      return acknowledge({ error: 'Could not open this conversation.' })
    }
  })

  socket.on('chat:send', async ({ friendId, text, eventId, fontStyle, attachment } = {}, acknowledge = () => {}) => {
    try {
      const cleanText = typeof text === 'string' ? text.trim() : ''
      const cleanFontStyle = ['default', 'serif', 'mono', 'cursive', 'italic'].includes(fontStyle) ? fontStyle : 'default'
      let cleanAttachment = null
      if (attachment) {
        const fileName = typeof attachment.name === 'string' ? path.basename(attachment.name).slice(0, 180) : 'attachment'
        const url = typeof attachment.url === 'string' ? attachment.url : ''
        const expectedDirectory = path.resolve(__dirname, 'uploads', 'attachments')
        const filePath = path.resolve(expectedDirectory, path.basename(url))
        let isUploadedAttachment = url.startsWith('/uploads/attachments/')
          && filePath.startsWith(`${expectedDirectory}${path.sep}`)
          && fs.existsSync(filePath)
        let isGiphyGif = false
        if (/^https:\/\//i.test(url)) {
          try {
            const remoteUrl = new URL(url)
            isGiphyGif = remoteUrl.protocol === 'https:'
              && !remoteUrl.port
              && (/^media\d*\.giphy\.com$/i.test(remoteUrl.hostname) || remoteUrl.hostname === 'i.giphy.com')
              && remoteUrl.pathname.toLowerCase().endsWith('.gif')
          } catch {
            isGiphyGif = false
          }
        }
        if (eventId || url.length > 2048 || (!isUploadedAttachment && !isGiphyGif)) {
          return acknowledge({ error: 'This attachment is not available to send.' })
        }
        cleanAttachment = {
          url,
          name: fileName,
          mimeType: typeof attachment.mimeType === 'string' ? attachment.mimeType.slice(0, 120) : 'application/octet-stream',
          size: Number.isFinite(attachment.size) ? Math.min(Math.max(0, attachment.size), 20 * 1024 * 1024) : 0,
        }
      }
      if ((!eventId && !cleanText && !cleanAttachment) || cleanText.length > 2000) {
        return acknowledge({ error: 'Messages must be between 1 and 2000 characters.' })
      }

      const friend = await getFriendship(socket.userId, friendId)
      if (!friend) return acknowledge({ error: 'You can only message an accepted friend.' })

      let sharedEvent = null
      if (eventId) {
        const currentUser = await User.findById(socket.userId).select('friends').lean()
        const friendIds = currentUser?.friends || []
        sharedEvent = await CalendarEvent.findOne({
          _id: eventId,
          createdBy: { $in: [socket.userId, friend._id, ...friendIds] },
        }).populate('createdBy', 'name')
        if (!sharedEvent) return acknowledge({ error: 'That event is not available to both people in this chat.' })
      }

      const chatId = getConversationId(socket.userId, friend._id)
      const message = await Message.create({
        chatId,
        senderId: socket.userId,
        text: sharedEvent ? `Shared an event: ${sharedEvent.title}` : cleanText,
        type: sharedEvent ? 'event' : 'text',
        fontStyle: cleanFontStyle,
        ...(cleanAttachment ? { attachment: cleanAttachment } : {}),
        ...(sharedEvent ? {
          eventId: sharedEvent._id.toString(),
          eventTitle: sharedEvent.title,
          eventDescription: sharedEvent.description,
          eventStartsAt: sharedEvent.startsAt,
          eventCreatorName: sharedEvent.createdBy?.name || 'Mainstream friend',
        } : {}),
        readBy: [socket.userId]
      })
      const savedMessage = {
        id: message._id.toString(),
        chatId,
        senderId: socket.userId,
        text: message.text,
        type: message.type,
        fontStyle: message.fontStyle,
        ...(message.attachment?.url ? { attachment: message.attachment } : {}),
        ...(sharedEvent ? {
          eventId: message.eventId,
          eventTitle: message.eventTitle,
          eventDescription: message.eventDescription,
          eventStartsAt: message.eventStartsAt,
          eventCreatorName: message.eventCreatorName,
        } : {}),
        createdAt: message.createdAt
      }

      io.to(chatId).emit('chat:message', savedMessage)
      io.to(`user:${friend._id}`).emit('messages:received', savedMessage)
      return acknowledge({ message: savedMessage })
    } catch (error) {
      console.error('Could not send message:', error.message)
      return acknowledge({ error: 'Message could not be sent. Please try again.' })
    }
  })

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id)

    for (const [roomId, room] of voiceRooms) {
      if (room.participants.get(socket.userId)?.socketId === socket.id) {
        leaveVoiceRoom(socket, roomId)
      }
    }

    const remainingConnections = (presenceCounts.get(socket.userId) || 1) - 1
    if (remainingConnections <= 0) {
      presenceCounts.delete(socket.userId)
      stopGamingTelemetry(socket.userId)
      io.to(`presence:${socket.userId}`).emit('presence:update', {
        userId: socket.userId,
        online: false,
      })
      for (const [callId, call] of voiceCalls) {
        if (call.status !== 'ringing') continue
        if (call.callerId === socket.userId || call.calleeId === socket.userId) {
          const otherUserId = call.callerId === socket.userId ? call.calleeId : call.callerId
          io.to(`user:${otherUserId}`).emit('voice:call:ended', { callId })
          voiceCalls.delete(callId)
          clearVoiceRoom(call.roomId)
        }
      }
    } else {
      presenceCounts.set(socket.userId, remainingConnections)
    }
  })
})

// Connect MongoDB and start server
const PORT = process.env.PORT || 5000
const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI

async function sendDueEventReminders() {
  const now = new Date()
  try {
    while (true) {
      const event = await CalendarEvent.findOneAndUpdate(
        { remindAt: { $lte: now }, remindedAt: null },
        { $set: { remindedAt: now } },
        { new: true }
      ).populate('createdBy', 'name')
      if (!event) break
      const createdByName = event.createdBy?.name || 'A friend'
      for (const participantId of event.participants) {
        try {
          const notification = await Notification.create({
            userId: participantId,
            eventId: event._id,
            title: event.title,
            message: `${event.title} starts ${event.reminderMinutes ? `in ${event.reminderMinutes} minutes` : 'now'}.`,
            startsAt: event.startsAt,
            createdByName,
          })
          io.to(`user:${participantId}`).emit('notification:new', notification.toObject())
        } catch (notificationError) {
          if (notificationError.code !== 11000) throw notificationError
        }
      }
    }
  } catch (reminderError) {
    console.error('Could not process event reminders:', reminderError.message)
  }
}

if (!mongoUri) {
  console.error('MongoDB connection failed: set MONGODB_URI (or MONGO_URI) in server/.env')
  process.exitCode = 1
} else {
  mongoose.connect(mongoUri)
  .then(() => {
    console.log('MongoDB connected successfully!')

    sendDueEventReminders()
    const reminderTimer = setInterval(sendDueEventReminders, 20000)
    reminderTimer.unref()

    server.listen(PORT, () => {
      console.log(`Mainstream server running on port ${PORT}`)
    })
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message)
    process.exitCode = 1
  })
}
