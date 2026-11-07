const express = require('express')
const protect = require('../middleware/auth')
const User = require('../models/User')

const router = express.Router()
const wallpaperTitles = {
  ninja: 'ninja wallpaper', rain: 'rain wallpaper', galaxy: 'space galaxy wallpaper', sakura: 'sakura wallpaper', ocean: 'ocean wallpaper', aurora: 'aurora wallpaper', clouds: 'clouds wallpaper', mountains: 'mountains wallpaper', cyber: 'cyberpunk city wallpaper', sunset: 'sunset wallpaper',
  rdr2: 'red dead redemption 2', cyberpunk2077: 'cyberpunk 2077', gta: 'grand theft auto', minecraft: 'minecraft game', eldenring: 'elden ring', valorant: 'valorant game', fortnite: 'fortnite game', callofduty: 'call of duty game', witcher: 'the witcher game', ghosttsushima: 'ghost of tsushima game', forza: 'forza horizon game', godofwar: 'god of war game', assassinscreed: 'assassins creed game', 'resident-evil': 'resident evil game', lastofus: 'the last of us game',
  dandadan: 'dandadan anime', naruto: 'naruto anime', jujutsukaisen: 'jujutsu kaisen anime', demonslayer: 'demon slayer anime', onepiece: 'one piece anime', dragonball: 'dragon ball anime', attackontitan: 'attack on titan anime', sololeveling: 'solo leveling anime', chainsawman: 'chainsaw man anime', spyxfamily: 'spy x family anime', myheroacademia: 'my hero academia anime', bleach: 'bleach anime', haikyuu: 'haikyuu anime', sailormoon: 'sailor moon anime', frieren: 'frieren anime', spyfamily: 'anime pastel wallpaper',
}
const wallpaperCache = new Map()

router.get('/wallpapers/:themeId', protect, async (req, res) => {
  const themeId = req.params.themeId
  const query = wallpaperTitles[themeId]
  if (!query) return res.status(404).json({ message: 'Wallpaper collection not found.' })
  const cached = wallpaperCache.get(themeId)
  if (cached && Date.now() - cached.at < 6 * 60 * 60 * 1000) return res.json({ wallpapers: cached.wallpapers })
  try {
    const category = query.includes('anime') ? '010' : '111'
    const found = new Map()
    for (const page of [1, 2]) {
      const params = new URLSearchParams({ q: query, categories: category, purity: '100', sorting: 'relevance', page: String(page) })
      const response = await fetch(`https://wallhaven.cc/api/v1/search?${params}`, { signal: AbortSignal.timeout(12000) })
      if (!response.ok) throw new Error(`Wallpaper search returned HTTP ${response.status}`)
      const result = await response.json()
      for (const item of result.data || []) {
        if (!item.path || found.has(item.id)) continue
        found.set(item.id, {
          id: `wallhaven-${item.id}`,
          name: item.tags?.slice(0, 2).map((tag) => tag.name).join(' · ') || 'Wallpaper',
          image: item.path,
          thumbnail: item.thumbs?.small || item.path,
          source: item.url,
        })
        if (found.size >= 10) break
      }
      if (found.size >= 10) break
    }
    if (found.size < 10) return res.status(502).json({ message: `Only ${found.size} matching wallpapers were found. Try again later.` })
    const wallpapers = [...found.values()].slice(0, 10)
    wallpaperCache.set(themeId, { at: Date.now(), wallpapers })
    return res.json({ wallpapers })
  } catch (error) {
    console.error('Could not load title wallpapers:', error.message)
    return res.status(502).json({ message: 'The wallpaper service is unavailable. Try again in a moment.' })
  }
})

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function cleanNumber(value, max = 1000000) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(max, number)) : null
}

router.get('/profile', protect, async (req, res) => {
  return res.json({ gamingProfile: req.user.gamingProfile || {} })
})

router.put('/profile', protect, async (req, res) => {
  try {
    const current = req.user.gamingProfile || {}
    const shareWithFriends = Boolean(req.body.shareWithFriends)
    const gamingProfile = {
      shareWithFriends,
      pcName: cleanText(req.body.pcName ?? current.pcName, 100),
      cpuModel: cleanText(req.body.cpuModel ?? current.cpuModel, 180),
      cpuCores: cleanNumber(req.body.cpuCores ?? current.cpuCores, 256) || 0,
      gpuModel: cleanText(req.body.gpuModel ?? current.gpuModel, 180),
      totalRamGB: cleanNumber(req.body.totalRamGB ?? current.totalRamGB, 4096) || 0,
      totalVramMB: cleanNumber(req.body.totalVramMB ?? current.totalVramMB, 1048576) || 0,
      osName: cleanText(req.body.osName ?? current.osName, 120),
      deviceType: cleanText(req.body.deviceType ?? current.deviceType, 30),
      logicalProcessors: cleanNumber(req.body.logicalProcessors ?? current.logicalProcessors, 512) || 0,
      deviceMemoryGB: cleanNumber(req.body.deviceMemoryGB ?? current.deviceMemoryGB, 4096) || 0,
      networkType: cleanText(req.body.networkType ?? current.networkType, 30),
      networkDownlinkMbps: cleanNumber(req.body.networkDownlinkMbps ?? current.networkDownlinkMbps, 100000) || 0,
      screenWidth: cleanNumber(req.body.screenWidth ?? current.screenWidth, 30000) || 0,
      screenHeight: cleanNumber(req.body.screenHeight ?? current.screenHeight, 30000) || 0,
      updatedAt: new Date(),
    }
    req.user.gamingProfile = gamingProfile
    await req.user.save()

    const io = req.app.get('io')
    if (io) {
      if (!shareWithFriends) io.to(`user:${req.user._id}`).emit('gaming:telemetry:stop')
      for (const friendId of req.user.friends) {
        io.to(`gaming:watch:${friendId}`).emit('gaming:sharing:changed', {
          userId: req.user._id.toString(),
          shared: shareWithFriends,
          profile: shareWithFriends ? gamingProfile : null,
        })
      }
    }
    return res.json({ gamingProfile })
  } catch (error) {
    console.error('Could not update gaming profile:', error.message)
    return res.status(500).json({ message: 'Could not update Gaming Analysis settings.' })
  }
})

router.get('/friends', protect, async (req, res) => {
  try {
    const people = await User.find({
      _id: { $in: req.user.friends },
      'gamingProfile.shareWithFriends': true,
    }).select('name wishId avatar gamingProfile').lean()
    return res.json({ friends: people })
  } catch (error) {
    console.error('Could not load friends gaming profiles:', error.message)
    return res.status(500).json({ message: 'Could not load friends’ gaming profiles.' })
  }
})

router.wallpaperTitles = wallpaperTitles
module.exports = router
