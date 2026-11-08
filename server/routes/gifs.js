const express = require('express')
const protect = require('../middleware/auth')

const router = express.Router()

router.get('/', protect, async (req, res) => {
  const apiKey = process.env.GIPHY_API_KEY
  if (!apiKey) {
    return res.status(503).json({
      message: 'GIF search is not configured yet. Please try again later.',
    })
  }

  const query = typeof req.query.q === 'string'
    ? req.query.q.trim().slice(0, 80)
    : ''
  const endpoint = query ? 'search' : 'trending'
  const params = new URLSearchParams({
    api_key: apiKey,
    limit: '24',
    rating: 'pg-13',
    bundle: 'messaging_non_clips',
  })
  if (query) params.set('q', query)

  try {
    const response = await fetch(`https://api.giphy.com/v1/gifs/${endpoint}?${params}`)
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      console.error('GIPHY request failed:', payload?.meta?.msg || response.status)
      return res.status(502).json({ message: 'GIF search is temporarily unavailable.' })
    }

    return res.json({
      data: Array.isArray(payload.data) ? payload.data : [],
      pagination: payload.pagination || null,
    })
  } catch (error) {
    console.error('Could not reach GIPHY:', error.message)
    return res.status(502).json({ message: 'Could not reach GIF search. Please try again.' })
  }
})

module.exports = router
