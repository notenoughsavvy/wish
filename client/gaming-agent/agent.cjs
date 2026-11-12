const http = require('node:http')
const { execFile, spawn } = require('node:child_process')
const { promisify } = require('node:util')
const path = require('node:path')
const collectMetrics = require('./metrics.cjs')

const execFileAsync = promisify(execFile)
const host = '127.0.0.1'
const port = 43721
const allowedOrigins = new Set([
  'https://wish-social-5ceg.onrender.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.MAINSTREAM_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean),
])
let latest = null
let latestAt = 0
let refreshPromise = null
let presentMonPathPromise = null
let presentMonProcess = null
let monitoredPid = null
let frameTimes = []
let liveGameFps = null

async function collect() {
  return collectMetrics()
}

async function findPresentMon() {
  if (presentMonPathPromise) return presentMonPathPromise
  presentMonPathPromise = (async () => {
    if (process.env.PRESENTMON_PATH) return process.env.PRESENTMON_PATH
    for (const candidate of [
      `${process.env.ProgramFiles || 'C:\\Program Files'}\\Intel\\PresentMon\\PresentMon.exe`,
      `${process.env.LOCALAPPDATA || ''}\\Programs\\PresentMon\\PresentMon.exe`,
      path.join(path.dirname(process.execPath), 'PresentMon.exe'),
      path.join(__dirname, 'PresentMon.exe'),
    ]) {
      try { await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `if (Test-Path -LiteralPath '${candidate.replace(/'/g, "''")}') { exit 0 } else { exit 1 }`], { windowsHide: true, timeout: 2000 }); return candidate } catch { }
    }
    try { const { stdout } = await execFileAsync('where.exe', ['PresentMon.exe'], { windowsHide: true, timeout: 2000 }); return stdout.trim().split(/\r?\n/)[0] || '' } catch { return '' }
  })()
  return presentMonPathPromise
}

function stopPresentMon() {
  if (presentMonProcess) presentMonProcess.kill()
  presentMonProcess = null
  monitoredPid = null
  frameTimes = []
  liveGameFps = null
}

async function watchGameFps(game) {
  const pid = game?.processId
  if (!pid) { stopPresentMon(); return }
  if (monitoredPid === pid && presentMonProcess) return
  stopPresentMon()
  const executable = await findPresentMon()
  if (!executable) return
  monitoredPid = pid
  try {
    presentMonProcess = spawn(executable, ['--process_id', String(pid), '--output_stdout', '--no_csv'], { windowsHide: true })
    let pending = ''
    let frameColumn = -1
    presentMonProcess.stdout.setEncoding('utf8')
    presentMonProcess.stdout.on('data', (chunk) => {
      pending += chunk
      const lines = pending.split(/\r?\n/)
      pending = lines.pop() || ''
      for (const line of lines) {
        const columns = line.split(',').map((value) => value.trim())
        if (frameColumn < 0) { frameColumn = columns.findIndex((value) => value.toLowerCase() === 'msbetweenpresents'); continue }
        const frameMs = Number(columns[frameColumn])
        if (Number.isFinite(frameMs) && frameMs > 0.5 && frameMs < 1000) {
          frameTimes.push(frameMs)
          if (frameTimes.length > 90) frameTimes.shift()
          liveGameFps = Math.round(1000 / (frameTimes.reduce((sum, value) => sum + value, 0) / frameTimes.length))
        }
      }
    })
    presentMonProcess.on('error', () => { presentMonProcess = null; monitoredPid = null; liveGameFps = null })
    presentMonProcess.on('close', () => { presentMonProcess = null; monitoredPid = null; liveGameFps = null })
  } catch { stopPresentMon() }
}

async function refresh() {
  if (Date.now() - latestAt < 2200 && latest) return latest
  if (!refreshPromise) {
    refreshPromise = collect().then((value) => {
      latest = value
      latestAt = Date.now()
      return latest
    }).finally(() => { refreshPromise = null })
  }
  return refreshPromise
}

const server = http.createServer(async (request, response) => {
  const origin = request.headers.origin
  if (origin && allowedOrigins.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Vary', 'Origin')
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  }
  response.setHeader('Cache-Control', 'no-store')
  if (request.method === 'OPTIONS') { response.writeHead(204); return response.end() }
  if (request.method !== 'GET' || !['/health', '/metrics'].includes(new URL(request.url, `http://${host}:${port}`).pathname)) {
    response.writeHead(404); return response.end()
  }
  if (request.headers.host !== `${host}:${port}` && request.headers.host !== `localhost:${port}`) {
    response.writeHead(403); return response.end('Loopback requests only.')
  }
  if (request.url.startsWith('/health')) {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    return response.end(JSON.stringify({ ok: true, companion: 'WISH Gaming Companion' }))
  }
  try {
    const data = await refresh()
    await watchGameFps(data.game)
    data.usage.gameFps = liveGameFps
    response.writeHead(200, { 'Content-Type': 'application/json' })
    return response.end(JSON.stringify(data))
  } catch (error) {
    console.error('Gaming companion metric read failed:', (error.stderr || error.message || '').slice(-700))
    response.writeHead(503, { 'Content-Type': 'application/json' })
    return response.end(JSON.stringify({ error: 'Could not read Windows hardware counters.' }))
  }
})

server.listen(port, host, () => console.log(`WISH Gaming Companion listening on http://${host}:${port}`))
