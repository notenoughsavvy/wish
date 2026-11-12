import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import socket from './socket'
import { Capacitor, registerPlugin } from '@capacitor/core'

const GamingStats = registerPlugin('GamingStats')
const COMPANION_DOWNLOAD_URL = 'https://github.com/notenoughsavvy/wish/releases/latest/download/Mainstream-Gaming-Companion.zip'

async function fetchCompanion(path) {
  const request = new Request(`http://127.0.0.1:43721${path}`, {
    method: 'GET',
    mode: 'cors',
    cache: 'no-store',
    targetAddressSpace: 'loopback',
  })
  return fetch(request)
}

const WIDGETS = [
  ['clock', 'Local clock', '◷'], ['game', 'Game activity', '🎮'], ['playtime', 'Playtime', '◴'], ['fps', 'Game FPS', '▦'], ['cpu', 'CPU usage', '⌁'],
  ['gpu', 'GPU usage', '◈'], ['temperature', 'GPU temperature', '♨'], ['vram', 'VRAM usage', '▤'],
  ['memory', 'Memory usage', '▥'], ['network', 'Network link', '⌁'], ['specs', 'Device specs', '⌘'],
]
const DEFAULT_WIDGETS = ['clock', 'game', 'playtime', 'fps', 'cpu', 'gpu', 'temperature', 'vram', 'memory', 'network', 'specs']
const MOBILE_DEFAULT_WIDGETS = ['clock', 'game', 'playtime', 'network', 'specs']
const fmt = (value, unit = '') => Number.isFinite(value) ? `${Math.round(value * 10) / 10}${unit}` : 'PC companion needed'

function readBrowserDevice() {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
  const ua = navigator.userAgent || ''
  const deviceType = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? 'Tablet' : /Mobi|Android|iPhone|iPod/i.test(ua) ? 'Phone' : 'PC browser'
  const osName = navigator.userAgentData?.platform || navigator.platform || 'Browser device'
  const deviceMemoryGB = Number.isFinite(navigator.deviceMemory) ? navigator.deviceMemory : 0
  const logicalProcessors = Number.isFinite(navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 0
  return {
    hardware: {
      pcName: deviceType === 'PC browser' ? 'Browser session' : `${deviceType} session`,
      cpuModel: logicalProcessors ? `Browser reports ${logicalProcessors} logical cores (estimate)` : '',
      cpuCores: logicalProcessors,
      gpuModel: '',
      totalRamGB: deviceMemoryGB,
      deviceType,
      logicalProcessors,
      deviceMemoryGB,
      osName,
      networkType: connection?.effectiveType || '',
      networkDownlinkMbps: Number.isFinite(connection?.downlink) ? connection.downlink : null,
      screenWidth: window.screen?.width || 0,
      screenHeight: window.screen?.height || 0,
    },
    usage: {
      memoryUsedGB: null,
    },
    game: null,
  }
}

function Metric({ id, usage, hardware, game }) {
  const values = {
    clock: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    fps: ['Phone', 'Tablet'].includes(hardware?.deviceType) ? 'Not exposed by Android' : fmt(usage?.gameFps, ' FPS'),
    game: game?.name || (['Phone', 'Tablet'].includes(hardware?.deviceType) ? 'Game activity unavailable' : 'No game detected'),
    playtime: game ? `${Math.floor(game.playedMinutes / 60)}h ${game.playedMinutes % 60}m${game.status === 'recent' ? ' · 7d' : ''}` : 'Not playing',
    cpu: ['Phone', 'Tablet'].includes(hardware?.deviceType) ? 'Not exposed by Android' : fmt(usage?.cpuPercent, '%'),
    gpu: ['Phone', 'Tablet'].includes(hardware?.deviceType) ? 'Not exposed by Android' : fmt(usage?.gpuPercent, '%'),
    temperature: ['Phone', 'Tablet'].includes(hardware?.deviceType) ? 'Not exposed by Android' : fmt(usage?.gpuTemperatureC, '°C'),
    vram: ['Phone', 'Tablet'].includes(hardware?.deviceType) ? 'Not exposed by Android' : usage?.vramUsedMB == null ? 'PC companion needed' : `${fmt(usage.vramUsedMB / 1024, ' / ' + fmt(hardware?.totalVramMB / 1024, ' GB'))}`,
    memory: ['Phone', 'Tablet'].includes(hardware?.deviceType) ? 'Not exposed by Android' : usage?.memoryUsedGB == null ? 'PC companion needed' : `${fmt(usage.memoryUsedGB, ' / ' + fmt(hardware?.totalRamGB, ' GB'))}`,
    specs: `${hardware?.cpuModel || 'CPU unavailable'} · ${hardware?.gpuModel || 'GPU unavailable'} · ${fmt(hardware?.totalRamGB, ' GB RAM')}`,
  }
  return <>{values[id] ?? 'PC companion needed'}</>
}

export default function GamingAnalysis({ api, friends, userId }) {
  const [profile, setProfile] = useState(null)
  const [ownHardware, setOwnHardware] = useState(null)
  const [ownUsage, setOwnUsage] = useState({})
  const [ownGame, setOwnGame] = useState(null)
  const [friendStats, setFriendStats] = useState({})
  const [sharedProfiles, setSharedProfiles] = useState({})
  const [online, setOnline] = useState(false)
  const [companionError, setCompanionError] = useState('')
  const [clock, setClock] = useState(new Date())
  const [browserDevice] = useState(readBrowserDevice)
  const [androidUsageGranted, setAndroidUsageGranted] = useState(false)
  const [androidGames, setAndroidGames] = useState([])
  const [androidUsageError, setAndroidUsageError] = useState('')
  const isAndroid = Capacitor.getPlatform() === 'android'
  const isWindowsPc = browserDevice.hardware.deviceType === 'PC browser' && /win/i.test(browserDevice.hardware.osName)
  const [companionConnected, setCompanionConnected] = useState(false)
  const [loopbackPermission, setLoopbackPermission] = useState('checking')
  const [networkStatus, setNetworkStatus] = useState(() => {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
    return { type: connection?.effectiveType || '', downlink: Number.isFinite(connection?.downlink) ? connection.downlink : null }
  })
  const storageKey = `wishGamingWidgets:${userId}`
  const [widgets, setWidgets] = useState(() => {
    try { const stored = JSON.parse(localStorage.getItem(storageKey)); return Array.isArray(stored) ? stored.filter((id) => WIDGETS.some(([key]) => key === id)) : ['Phone', 'Tablet'].includes(browserDevice.hardware.deviceType) ? MOBILE_DEFAULT_WIDGETS : DEFAULT_WIDGETS } catch { return DEFAULT_WIDGETS }
  })
  const shareRef = useRef(false)
  const companionRef = useRef(false)
  const friendIds = useMemo(() => new Set(friends.map((friend) => friend._id)), [friends])

  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 1000); return () => window.clearInterval(timer) }, [])
  useEffect(() => {
    const update = () => {
      const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
      setNetworkStatus({ type: connection?.effectiveType || '', downlink: Number.isFinite(connection?.downlink) ? connection.downlink : null })
    }
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
    connection?.addEventListener?.('change', update)
    return () => connection?.removeEventListener?.('change', update)
  }, [])
  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(widgets)) }, [widgets, storageKey])

  const loadProfile = useCallback(async () => {
    const data = await api('/gaming/profile')
    const next = data.gamingProfile || {}
    setProfile(next)
    shareRef.current = Boolean(next.shareWithFriends)
  }, [api])
  useEffect(() => { const timer = window.setTimeout(() => loadProfile().catch(() => {}), 0); return () => window.clearTimeout(timer) }, [loadProfile])

  const refreshAndroidGames = useCallback(async () => {
    if (!isAndroid) return
    try {
      const permission = await GamingStats.hasUsageAccess()
      setAndroidUsageGranted(Boolean(permission.granted))
      if (!permission.granted) {
        setAndroidGames([])
        if (shareRef.current) socket.emit('gaming:telemetry:share', browserDevice)
        return
      }
      const result = await GamingStats.getRecentGames()
      const games = Array.isArray(result.games) ? result.games : []
      setAndroidGames(games)
      setAndroidUsageError('')
      const latest = games[0]
      const game = latest ? {
        name: latest.name,
        playedMinutes: latest.playtimeMinutes,
        status: 'recent',
      } : null
      setOwnGame(game)
      if (shareRef.current) {
        socket.emit('gaming:telemetry:share', {
          hardware: browserDevice.hardware,
          usage: browserDevice.usage,
          game,
        })
      }
    } catch (error) {
      setAndroidUsageError(error.message || 'Could not read Android game activity.')
    }
  }, [isAndroid, browserDevice])

  useEffect(() => {
    if (!isAndroid) return undefined
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshAndroidGames()
    }
    const initialRefresh = window.setTimeout(() => refreshAndroidGames(), 0)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearTimeout(initialRefresh)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [isAndroid, refreshAndroidGames])

  useEffect(() => {
    let cancelled = false
    api('/gaming/friends').then((data) => {
      if (!cancelled) setSharedProfiles(Object.fromEntries((data.friends || []).map((friend) => [friend._id, friend.gamingProfile || {}])))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [api, friends])

  useEffect(() => {
    const receive = (entry) => {
      if (!entry?.userId || !friendIds.has(entry.userId)) return
      setFriendStats((current) => ({ ...current, [entry.userId]: entry }))
    }
    const offline = ({ userId: id }) => setFriendStats((current) => { const copy = { ...current }; delete copy[id]; return copy })
    const sharing = ({ userId: id, shared }) => { if (!shared) offline({ userId: id }) }
    const refresh = () => socket.emit('gaming:telemetry:list', (result) => {
      if (result?.friends) setFriendStats(Object.fromEntries(result.friends.map((entry) => [entry.userId, entry])))
    })
    socket.on('gaming:telemetry:update', receive)
    socket.on('gaming:telemetry:offline', offline)
    socket.on('gaming:sharing:changed', sharing)
    socket.on('connect', refresh)
    if (socket.connected) refresh()
    return () => { socket.off('gaming:telemetry:update', receive); socket.off('gaming:telemetry:offline', offline); socket.off('gaming:sharing:changed', sharing); socket.off('connect', refresh) }
  }, [friendIds])

  useEffect(() => {
    if (!isWindowsPc || !navigator.permissions?.query) {
      setLoopbackPermission('unsupported')
      return undefined
    }
    let cancelled = false
    let status
    const syncPermission = () => {
      if (!status || cancelled) return
      setLoopbackPermission(status.state)
      if (status.state === 'granted') setCompanionConnected(true)
      if (status.state === 'denied') {
        setCompanionConnected(false)
        setOnline(false)
        companionRef.current = false
      }
    }
    navigator.permissions.query({ name: 'loopback-network' })
      .then((permissionStatus) => {
        if (cancelled) return
        status = permissionStatus
        syncPermission()
        status.addEventListener('change', syncPermission)
      })
      .catch(() => { if (!cancelled) setLoopbackPermission('unsupported') })
    return () => {
      cancelled = true
      status?.removeEventListener('change', syncPermission)
    }
  }, [isWindowsPc])

  useEffect(() => {
    if (!isWindowsPc || !companionConnected) return undefined
    let cancelled = false
    let timer
    const poll = async () => {
      try {
        const response = await fetchCompanion('/metrics')
        if (!response.ok) throw new Error('The companion could not read hardware counters.')
        const data = await response.json()
        if (cancelled) return
        setOnline(true)
        setCompanionError('')
        setOwnHardware(data.hardware)
        setOwnUsage(data.usage || {})
        setOwnGame(data.game || null)
        companionRef.current = true
        if (shareRef.current) socket.emit('gaming:telemetry:share', data)
      } catch {
        if (cancelled) return
        companionRef.current = false
        setOnline(false)
        setCompanionError('Companion is offline. Start it, then reconnect here.')
      } finally {
        if (!cancelled) timer = window.setTimeout(poll, 3000)
      }
    }
    poll()
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [isWindowsPc, companionConnected])

  useEffect(() => {
    const shareBrowserDevice = () => {
      if (!isAndroid && shareRef.current && !companionRef.current) socket.emit('gaming:telemetry:share', browserDevice)
    }
    shareBrowserDevice()
    const timer = window.setInterval(shareBrowserDevice, 10000)
    return () => window.clearInterval(timer)
  }, [browserDevice, isAndroid])

  useEffect(() => {
    if (!isAndroid || !profile?.shareWithFriends) return undefined
    const timer = window.setTimeout(() => refreshAndroidGames(), 0)
    return () => window.clearTimeout(timer)
  }, [isAndroid, profile?.shareWithFriends, refreshAndroidGames])

  async function toggleSharing(event) {
    const enabled = event.target.checked
    try {
      const data = await api('/gaming/profile', { method: 'PUT', body: JSON.stringify({ ...profile, ...browserDevice.hardware, shareWithFriends: enabled }) })
      setProfile(data.gamingProfile); shareRef.current = enabled
      if (!enabled) socket.emit('gaming:telemetry:stop')
      else if (isAndroid) refreshAndroidGames()
      else if (!companionRef.current) socket.emit('gaming:telemetry:share', browserDevice)
    } catch (error) { event.target.checked = !enabled; setCompanionError(error.message) }
  }
  const toggleWidget = (id) => setWidgets((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])

  return <section className="gaming-analysis">
    <div className="gaming-overview"><div><span className="wish-eyebrow">YOUR CREW · LIVE SETUP</span><h2>Gaming Analysis</h2><p>Hardware, performance, and what your friends are gaming on.</p></div><div className={`gaming-live-pill ${online ? 'online' : ''}`}><i />{online ? 'PC companion live' : `${browserDevice.hardware.deviceType} connected`}</div></div>
    <div className="gaming-share-card"><div><strong>Share my device and gaming stats</strong><p>Accepted friends can see the device information this app is allowed to access. PC game/FPS telemetry needs the optional Windows companion; Android does not expose other apps’ live FPS to a website.</p></div><label className="gaming-switch"><input type="checkbox" checked={Boolean(profile?.shareWithFriends)} onChange={toggleSharing} /><span /></label></div>
    {isWindowsPc && <div className="gaming-agent-hint gaming-companion-card">
      <div><b>Windows Gaming Companion</b><span>Download and open the companion. Then connect here so Mainstream can read this PC’s hardware and game stats.</span></div>
      <div className="gaming-companion-actions">
        <a className="gaming-companion-download" href={COMPANION_DOWNLOAD_URL}>⬇ Download companion (.zip)</a>
        {online
          ? <button type="button" onClick={() => { setCompanionConnected(false); setOnline(false); companionRef.current = false; setCompanionError('') }}>Disconnect</button>
          : <button type="button" onClick={async () => {
            setCompanionError('')
            if (loopbackPermission === 'denied') {
              setCompanionError('Mainstream cannot access your PC. Allow Loopback or Local Network access for this site in browser settings, reload, and try again.')
              return
            }
            try {
              const response = await fetchCompanion('/health')
              if (!response.ok) throw new Error('Companion did not respond.')
              setCompanionConnected(true)
            } catch {
              setCompanionError('Open the downloaded companion first. Then click Connect and allow local network access if your browser asks.')
            }
          }}>Connect to companion</button>}
      </div>
      {loopbackPermission === 'denied' && <small role="status">Allow Loopback or Local Network access for Mainstream in your browser’s site settings, then reload.</small>}
      {companionError && <small role="status">{companionError}</small>}
      <small>For FPS, install <a href="https://github.com/GameTechDev/PresentMon/releases/latest" target="_blank" rel="noreferrer">PresentMon</a> and run <b>Run FPS as Administrator</b> from the downloaded folder. Your friends see these details only while sharing is switched on.</small>
    </div>}
    {browserDevice.hardware.deviceType === 'PC browser' && !isWindowsPc && <div className="gaming-agent-hint"><b>Windows companion</b><span>The downloadable Gaming Companion currently supports Windows PCs. This browser can still share the limited system details it exposes.</span></div>}
    {isAndroid && <div className="gaming-agent-hint"><b>Android game activity · last 7 days</b><span>{androidUsageGranted ? 'Mainstream can list games that Android reports as games and their recent usage time. This is recent activity, not a live FPS or currently-playing detector.' : 'Allow Usage Access so Mainstream can list supported games and recent playtime. No separate companion app is required.'}</span>{!androidUsageGranted && <button type="button" onClick={() => GamingStats.openUsageAccessSettings()}>Enable Usage Access</button>}{androidUsageError && <small>{androidUsageError}</small>}{androidUsageGranted && (androidGames.length ? androidGames.map((game) => <small key={game.packageName}>{game.name} · {Math.floor(game.playtimeMinutes / 60)}h {game.playtimeMinutes % 60}m in 7 days</small>) : <small>No supported game usage found in the last 7 days.</small>)}</div>}
    {!isAndroid && ['Phone', 'Tablet'].includes(browserDevice.hardware.deviceType) && <div className="gaming-agent-hint"><b>No extra companion app needed</b><span>Mainstream can share browser-reported device details. For game history, install the Android app; mobile browsers cannot inspect other apps’ game activity, FPS, GPU load, or temperature.</span></div>}
    {companionError && <p className="gaming-error">{companionError}</p>}
    <div className="gaming-widget-toolbar"><div><span>YOUR DASHBOARD</span><h3>Widgets</h3></div><details><summary>＋ Add widgets</summary><div className="gaming-widget-menu">{WIDGETS.map(([id, title]) => <label key={id}><input type="checkbox" checked={widgets.includes(id)} onChange={() => toggleWidget(id)} />{title}</label>)}</div></details></div>
    <div className="gaming-widget-grid">{widgets.map((id) => { const item = WIDGETS.find(([key]) => key === id); const ownHardwareView = ownHardware || browserDevice.hardware; return <article className={`gaming-widget gaming-widget-${id}`} key={id}><header><span>{item[2]} {item[1]}</span><button aria-label={`Remove ${item[1]} widget`} onClick={() => toggleWidget(id)}>×</button></header><strong>{id === 'clock' ? clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : id === 'specs' && !ownHardware ? `${browserDevice.hardware.deviceType} · ${browserDevice.hardware.cpuCores || '—'} cores · ${browserDevice.hardware.deviceMemoryGB || '—'} GB RAM estimate` : <Metric id={id} usage={ownUsage} hardware={ownHardwareView} game={ownGame} />}</strong>{id === 'network' && <small>{networkStatus.type ? `${networkStatus.type.toUpperCase()} · ` : ''}{networkStatus.downlink == null ? 'Live network speed unavailable in this browser' : `${networkStatus.downlink.toFixed(1)} Mbps estimated link speed`}</small>}{id === 'fps' && !ownUsage.gameFps && <small>True game FPS needs PresentMon installed and the companion running as administrator. <a href="https://github.com/GameTechDev/PresentMon/releases/latest" target="_blank" rel="noreferrer">Get PresentMon ↗</a></small>}{id === 'specs' && !ownHardware && <small>Phone and tablet figures are limited browser estimates. No mobile game FPS or GPU sensors are available to a website.</small>}</article> })}</div>
    <div className="gaming-widget-toolbar friends"><div><span>FRIENDS ONLY · OPT IN</span><h3>Gaming setups</h3></div><span>{friends.length} friends</span></div>
    <div className="gaming-friend-grid">{friends.map((friend) => { const stats = friendStats[friend._id]; const hardware = stats?.hardware || sharedProfiles[friend._id] || {}; const usage = stats?.usage || {}; const game = stats?.game; const fresh = stats && clock.getTime() - stats.timestamp < 15000; const mobileDevice = ['Phone', 'Tablet'].includes(hardware.deviceType); return <article className="gaming-friend-card" key={friend._id}><header><div className="gaming-friend-avatar">{friend.name?.[0]?.toUpperCase() || 'W'}</div><div><strong>{friend.name}</strong><small>{fresh ? 'Live device stats' : stats ? 'Last seen recently' : hardware.shareWithFriends === false ? 'Stats sharing is off' : 'Waiting for their device stats'}</small></div><i className={fresh ? 'online' : ''} /></header><p>{hardware.deviceType ? `${hardware.deviceType} · ${hardware.osName || 'Browser device'}` : hardware.pcName || 'Device not reported'}</p>{hardware.cpuModel && <p>{hardware.cpuModel}</p>}{hardware.gpuModel && <p>{hardware.gpuModel}</p>}<div className="gaming-friend-metrics"><span>{game?.status === 'recent' ? 'Recently played' : 'Now playing'}<b>{game?.name || 'Not reported'}</b></span><span>{game?.status === 'recent' ? 'Playtime (7d)' : 'Session'}<b>{game ? `${Math.floor(game.playedMinutes / 60)}h ${game.playedMinutes % 60}m` : '—'}</b></span><span>Game FPS<b>{mobileDevice ? 'Not exposed by Android' : fmt(usage.gameFps, '')}</b></span><span>CPU / GPU<b>{mobileDevice ? 'Not exposed by Android' : `${fmt(usage.cpuPercent, '%')} / ${fmt(usage.gpuPercent, '%')}`}</b></span><span>GPU temp<b>{mobileDevice ? 'Not exposed by Android' : fmt(usage.gpuTemperatureC, '°C')}</b></span><span>VRAM<b>{mobileDevice ? 'Not exposed by Android' : usage.vramUsedMB == null ? 'Unavailable' : `${fmt(usage.vramUsedMB / 1024, ' / ' + fmt(hardware.totalVramMB / 1024, ' GB'))}`}</b></span>{hardware.deviceMemoryGB > 0 && <span>Device RAM<b>About {hardware.deviceMemoryGB} GB</b></span>}{hardware.logicalProcessors > 0 && <span>Browser CPU<b>{hardware.logicalProcessors} logical cores</b></span>}{hardware.networkDownlinkMbps > 0 && <span>Network link<b>~{hardware.networkDownlinkMbps} Mbps · {hardware.networkType || 'reported'}</b></span>}{hardware.screenWidth > 0 && <span>Screen<b>{hardware.screenWidth} × {hardware.screenHeight}</b></span>}{mobileDevice && <span className="gaming-mobile-note">Phone browsers don’t expose actual game FPS, GPU load, or temperature.</span>}</div></article> })}{!friends.length && <p className="gaming-empty">Add friends to compare gaming setups. Sharing is always opt in.</p>}</div>
  </section>
}
