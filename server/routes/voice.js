const express = require('express')
const protect = require('../middleware/auth')

const router = express.Router()

router.get('/ice-servers', protect, (req, res) => {
  const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }]
  const urls = (process.env.TURN_URLS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
  const username = process.env.TURN_USERNAME
  const credential = process.env.TURN_CREDENTIAL

  if (urls.length && username && credential) {
    iceServers.push({ urls, username, credential })
  }

  res.set('Cache-Control', 'no-store')
  return res.json({ iceServers, turnConfigured: iceServers.length > 1 })
})

module.exports = router
