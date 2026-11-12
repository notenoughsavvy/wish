const express = require('express')
const cors = require('cors')
const path = require('path')
const fs = require('fs')
const mongoose = require('mongoose')

const authRoutes = require('./routes/auth')
const userRoutes = require('./routes/user')
const { router: messageRoutes } = require('./routes/messages')
const groupRoutes = require('./routes/groups')
const calendarRoutes = require('./routes/calendar')
const notificationRoutes = require('./routes/notifications')
const gamingRoutes = require('./routes/gaming')
const gifRoutes = require('./routes/gifs')
const voiceRoutes = require('./routes/voice')

const app = express()

app.use(cors({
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
}))

app.use(express.json())
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { dotfiles: 'deny', index: false, maxAge: '1h' }))

app.get('/', (req, res) => {
  const clientIndex = path.resolve(__dirname, '../client/dist/index.html')
  if (fs.existsSync(clientIndex)) return res.sendFile(clientIndex)
  return res.send('Mainstream server is running!')
})

app.get('/api/health', (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1
  res.status(databaseReady ? 200 : 503).json({ status: databaseReady ? 'ok' : 'starting' })
})

app.use('/api/auth', authRoutes)
app.use('/api/users', userRoutes)
app.use('/api/messages', messageRoutes)
app.use('/api/groups', groupRoutes)
app.use('/api/calendar/events', calendarRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/gaming', gamingRoutes)
app.use('/api/gifs', gifRoutes)
app.use('/api/voice', voiceRoutes)

const clientDist = path.resolve(__dirname, '../client/dist')
app.use(express.static(clientDist, { index: false }))
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/') || req.path === '/uploads' || req.path.startsWith('/uploads/')) {
    return next()
  }
  return res.sendFile(path.join(clientDist, 'index.html'), (error) => {
    if (error) next()
  })
})

module.exports = app
