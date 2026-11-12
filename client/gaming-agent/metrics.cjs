const os = require('node:os')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')

const execFileAsync = promisify(execFile)
let previousCpuSnapshot = os.cpus()

function readCpuPercent() {
  const current = os.cpus()
  let idleDelta = 0
  let totalDelta = 0
  current.forEach((cpu, index) => {
    const previous = previousCpuSnapshot[index]
    if (!previous) return
    const previousTotal = Object.values(previous.times).reduce((sum, value) => sum + value, 0)
    const currentTotal = Object.values(cpu.times).reduce((sum, value) => sum + value, 0)
    idleDelta += cpu.times.idle - previous.times.idle
    totalDelta += currentTotal - previousTotal
  })
  previousCpuSnapshot = current
  return totalDelta > 0 ? Math.round((1 - idleDelta / totalDelta) * 100) : null
}

async function readNvidia() {
  try {
    const { stdout } = await execFileAsync('nvidia-smi.exe', [
      '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu',
      '--format=csv,noheader,nounits',
    ], { windowsHide: true, timeout: 2500, maxBuffer: 4096 })
    const [name, gpuPercent, vramUsedMB, totalVramMB, gpuTemperatureC] = stdout.trim().split(',').map((value) => value.trim())
    const numeric = (value) => Number.isFinite(Number(value)) ? Number(value) : null
    return { name, gpuPercent: numeric(gpuPercent), vramUsedMB: numeric(vramUsedMB), totalVramMB: numeric(totalVramMB), gpuTemperatureC: numeric(gpuTemperatureC) }
  } catch {
    return null
  }
}

async function readRunningGame() {
  const script = String.raw`
$ErrorActionPreference = 'Stop'
try {
  Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class WishForegroundWindow { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId); }'
  $window = [WishForegroundWindow]::GetForegroundWindow()
  [uint32]$foregroundPid = 0
  [void][WishForegroundWindow]::GetWindowThreadProcessId($window, [ref]$foregroundPid)
  $knownGamePattern = 'rdr2|cyberpunk2077|gta5|minecraft|javaw|eldenring|valorant|fortnite|witcher3|ghostof|forzahorizon5|godofwar|re4|tlou|naruto|dandadan|jujutsu|cs2|dota2|overwatch|apex|baldursgate3|starfield|helldivers2|hogwartslegacy|palworld|rocketleague|rustclient|terraria|amongus|deadbydaylight|fallguys|escapefromtarkov|spacemarine2|ffxiv|robloxplayer'
  $records = @()
  foreach ($processItem in Get-Process) {
    $processPath = $null
    $isKnownGame = $processItem.ProcessName -match $knownGamePattern
    if (-not $isKnownGame -and $processItem.MainWindowTitle) {
      try { $processPath = $processItem.Path } catch { }
    }
    $isGameLibrary = $processPath -match '\\steamapps\\common\\|\\Epic Games\\|\\XboxGames\\'
    if ($isKnownGame -or $isGameLibrary) {
      $startedAt = $null
      try { $startedAt = $processItem.StartTime.ToUniversalTime().ToString('o') } catch { }
      $records += [ordered]@{
        processId = [int]$processItem.Id
        processName = [string]$processItem.ProcessName
        title = [string]$processItem.MainWindowTitle
        path = [string]$processPath
        startedAt = $startedAt
        isForeground = ([int]$processItem.Id -eq [int]$foregroundPid)
      }
    }
  }
  ConvertTo-Json -InputObject @($records) -Compress -Depth 2
} catch { '[]' }
exit 0
`
  try {
    const { stdout } = await execFileAsync('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script,
    ], { windowsHide: true, timeout: 6500, maxBuffer: 65536 })
    const parsed = JSON.parse(stdout.trim() || '[]')
    const candidates = Array.isArray(parsed) ? parsed : [parsed]
    const patterns = [
      [/rdr2|red dead redemption/i, 'Red Dead Redemption 2'], [/cyberpunk2077|cyberpunk 2077/i, 'Cyberpunk 2077'],
      [/gta5|grand theft auto/i, 'Grand Theft Auto'], [/minecraft|javaw/i, 'Minecraft'],
      [/eldenring/i, 'Elden Ring'], [/valorant/i, 'VALORANT'], [/fortnite/i, 'Fortnite'],
      [/witcher3/i, 'The Witcher 3'], [/ghostof tsushima|ghost of tsushima/i, 'Ghost of Tsushima'],
      [/forzahorizon5/i, 'Forza Horizon 5'], [/godofwar/i, 'God of War'], [/re4|resident evil/i, 'Resident Evil'],
      [/tlou|the last of us/i, 'The Last of Us'], [/naruto/i, 'Naruto'], [/dandadan/i, 'Dan Da Dan'], [/jujutsu/i, 'Jujutsu Kaisen'],
      [/cs2/i, 'Counter-Strike 2'], [/dota2/i, 'Dota 2'], [/overwatch/i, 'Overwatch'], [/apex/i, 'Apex Legends'],
      [/baldursgate3/i, "Baldur's Gate 3"], [/starfield/i, 'Starfield'], [/helldivers2/i, 'Helldivers 2'],
      [/hogwartslegacy/i, 'Hogwarts Legacy'], [/palworld/i, 'Palworld'], [/rocketleague/i, 'Rocket League'],
      [/rustclient/i, 'Rust'], [/terraria/i, 'Terraria'], [/amongus/i, 'Among Us'], [/deadbydaylight/i, 'Dead by Daylight'],
      [/fallguys/i, 'Fall Guys'], [/escapefromtarkov/i, 'Escape from Tarkov'], [/spacemarine2/i, 'Space Marine 2'],
      [/ffxiv/i, 'Final Fantasy XIV'], [/robloxplayer/i, 'Roblox'],
    ]
    const games = candidates.map((active) => {
      const descriptor = `${active.processName} ${active.title} ${active.path}`
      const match = patterns.find(([pattern]) => pattern.test(descriptor))
      const libraryGame = /steamapps\\common|epic games|xboxgames/i.test(active.path || '')
      if (!match && !libraryGame) return null
      const browserOrUtility = /chrome|msedge|firefox|brave|opera|discord|explorer|code|powershell|node|epicgameslauncher|steamwebhelper/i.test(active.processName)
      if (!match && browserOrUtility) return null
      const playedMinutes = active.startedAt ? Math.max(0, Math.floor((Date.now() - Date.parse(active.startedAt)) / 60000)) : 0
      return {
        name: match?.[1] || active.title || active.processName,
        playedMinutes,
        processId: active.processId,
        isForeground: Boolean(active.isForeground),
        startedAt: active.startedAt,
      }
    }).filter(Boolean)
    games.sort((first, second) => Number(second.isForeground) - Number(first.isForeground) || Date.parse(second.startedAt || 0) - Date.parse(first.startedAt || 0))
    return games[0] || null
  } catch {
    return null
  }
}

async function collectMetrics() {
  if (process.platform !== 'win32') throw new Error('This companion currently supports Windows PCs.')
  const [game, nvidia] = await Promise.all([readRunningGame(), readNvidia()])
  const cpus = os.cpus()
  const totalMemory = os.totalmem()
  return {
    hardware: {
      pcName: os.hostname(), deviceType: 'PC', logicalProcessors: cpus.length, cpuModel: cpus[0]?.model?.trim() || '', cpuCores: cpus.length,
      gpuModel: nvidia?.name || '', totalRamGB: Math.round(totalMemory / 1024 ** 3 * 10) / 10,
      totalVramMB: nvidia?.totalVramMB ?? null, osName: `${os.type()} ${os.release()}`,
    },
    usage: {
      cpuPercent: readCpuPercent(), gpuPercent: nvidia?.gpuPercent ?? null,
      memoryUsedGB: Math.round((totalMemory - os.freemem()) / 1024 ** 3 * 10) / 10,
      vramUsedMB: nvidia?.vramUsedMB ?? null, gpuTemperatureC: nvidia?.gpuTemperatureC ?? null,
      thermalZoneC: null, gameFps: null,
    },
    game,
  }
}

module.exports = collectMetrics
