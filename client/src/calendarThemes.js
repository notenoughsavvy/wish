const patterns = [
  { id: 'constellation', name: 'Constellation', symbol: '✦', category: 'Cosmic' },
  { id: 'raindrops', name: 'Rain drops', symbol: '☂', category: 'Nature' },
  { id: 'petals', name: 'Petals', symbol: '✿', category: 'Nature' },
  { id: 'aurora', name: 'Aurora', symbol: '〰', category: 'Cosmic' },
  { id: 'waves', name: 'Ocean waves', symbol: '≈', category: 'Calm' },
]
const palettes = [
  { id: 'violet', name: 'Violet', bg: '#211d30', panel: '#302a43', accent: '#c6a8ff', text: '#f8f3ff', muted: '#c1b6d3' },
  { id: 'blue', name: 'Blue', bg: '#14242d', panel: '#213640', accent: '#7ed9eb', text: '#eefaff', muted: '#acc5cf' },
  { id: 'rose', name: 'Rose', bg: '#2c1e2a', panel: '#3d2b3b', accent: '#f2a9d0', text: '#fff3fa', muted: '#d4b4c9' },
  { id: 'green', name: 'Green', bg: '#1c2923', panel: '#2a3b31', accent: '#a9d28e', text: '#f1f8ef', muted: '#b5c8b5' },
]

export const calendarThemes = patterns.flatMap((pattern) => palettes.map((palette) => ({
  id: `${pattern.id}-${palette.id}`,
  name: `${pattern.name} ${palette.name}`,
  category: pattern.category,
  symbol: pattern.symbol,
  pattern: pattern.id,
  style: {
    '--cal-bg': palette.bg,
    '--cal-panel': palette.panel,
    '--cal-accent': palette.accent,
    '--cal-text': palette.text,
    '--cal-muted': palette.muted,
  },
})))
