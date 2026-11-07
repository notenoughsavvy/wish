import { useEffect, useMemo, useState } from 'react'

const choices = [
  ['clock', 'Clock', '◷'],
  ['network', 'Network speed', '⌁'],
  ['spotify', 'Spotify', '♫'],
]
const appearanceChoices = ['glass', 'neon', 'soft', 'outline']
const appearanceNames = { glass: 'Glass', neon: 'Neon', soft: 'Soft glow', outline: 'Outline' }
const defaultWidgets = ['clock', 'network']

function spotifyEmbed(value) {
  const match = value.trim().match(/open\.spotify\.com\/(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/)
  return match ? `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0` : ''
}

export default function MessageWidgets({ userId }) {
  const storageKey = `wishMessageWidgets:${userId || 'default'}`
  const spotifyKey = `wishSpotifyEmbed:${userId || 'default'}`
  const appearanceKey = `wishMessageWidgetStyles:${userId || 'default'}`
  const [now, setNow] = useState(() => new Date())
  const [network, setNetwork] = useState(() => ({ type: '', downlink: null, rtt: null }))
  const [pickerOpen, setPickerOpen] = useState(false)
  const [appearances, setAppearances] = useState(() => {
    try { return JSON.parse(localStorage.getItem(appearanceKey)) || {} } catch { return {} }
  })
  const [spotifyInput, setSpotifyInput] = useState(() => localStorage.getItem(spotifyKey) || '')
  const [widgets, setWidgets] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey))
      return Array.isArray(saved) ? choices.map(([id]) => id).filter((id) => saved.includes(id)) : defaultWidgets
    } catch { return defaultWidgets }
  })
  const embedUrl = useMemo(() => spotifyEmbed(spotifyInput), [spotifyInput])

  useEffect(() => { localStorage.setItem(storageKey, JSON.stringify(widgets)) }, [storageKey, widgets])
  useEffect(() => { localStorage.setItem(spotifyKey, spotifyInput) }, [spotifyKey, spotifyInput])
  useEffect(() => { localStorage.setItem(appearanceKey, JSON.stringify(appearances)) }, [appearanceKey, appearances])
  useEffect(() => {
    const update = () => {
      setNow(new Date())
      const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
      setNetwork({ type: connection?.effectiveType || '', downlink: Number.isFinite(connection?.downlink) ? connection.downlink : null, rtt: Number.isFinite(connection?.rtt) ? connection.rtt : null })
    }
    update()
    const timer = window.setInterval(update, 2000)
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
    connection?.addEventListener?.('change', update)
    return () => { window.clearInterval(timer); connection?.removeEventListener?.('change', update) }
  }, [])

  const toggle = (id) => setWidgets((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  const nextAppearance = (id) => setAppearances((current) => {
    const index = appearanceChoices.indexOf(current[id] || 'glass')
    return { ...current, [id]: appearanceChoices[(index + 1) % appearanceChoices.length] }
  })
  const cardProps = (id) => ({
    className: `wish-message-widget wish-${id}-widget`,
    'data-widget-style': appearances[id] || 'glass',
  })
  const widgetHeader = (id, title, icon) => <header><span>{icon} {title}</span><div><button className="wish-widget-style-button" aria-label={`Change ${title} widget style, currently ${appearanceNames[appearances[id] || 'glass']}`} title={`Style: ${appearanceNames[appearances[id] || 'glass']}`} onClick={() => nextAppearance(id)}>{appearanceNames[appearances[id] || 'glass']} ◇</button><button aria-label={`Remove ${title} widget`} onClick={() => toggle(id)}>×</button></div></header>

  return <section className="wish-message-widgets" aria-label="Message tab widgets">
    <div className="wish-message-widgets-heading"><div><span>YOUR QUICK SPACE</span><b>Widgets</b></div><details open={pickerOpen} onToggle={(event) => setPickerOpen(event.currentTarget.open)}><summary>＋ Customize</summary><div className="wish-message-widget-menu">{choices.map(([id, title]) => <label key={id}><input type="checkbox" checked={widgets.includes(id)} onChange={() => toggle(id)} />{title}</label>)}</div></details></div>
    {widgets.length ? <div className="wish-message-widget-grid">{widgets.map((id) => {
      const item = choices.find(([key]) => key === id)
      if (id === 'clock') return <article {...cardProps(id)} key={id}>{widgetHeader(id, 'LOCAL TIME', item[2])}<strong>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong><small>{now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</small></article>
      if (id === 'network') return <article {...cardProps(id)} key={id}>{widgetHeader(id, 'NETWORK', item[2])}<strong>{network.downlink == null ? 'Not reported' : `${network.downlink.toFixed(1)} Mbps`}</strong><small>{network.type ? `${network.type.toUpperCase()} · ${network.rtt == null ? 'latency unavailable' : `${network.rtt} ms RTT`}` : 'Live Mbps estimate is not exposed by this browser/device'}</small></article>
      return <article {...cardProps(id)} className={`${cardProps(id).className} ${embedUrl ? 'configured' : ''}`} key={id}>{widgetHeader(id, 'SPOTIFY', item[2])}{embedUrl ? <iframe title="Spotify player" src={embedUrl} width="100%" height="80" allow="encrypted-media; clipboard-write; autoplay" loading="lazy" /> : <><label className="wish-spotify-input"><span>Paste a Spotify track, album, or playlist link</span><input value={spotifyInput} onChange={(event) => setSpotifyInput(event.target.value)} placeholder="https://open.spotify.com/track/…" /></label><small>Playback opens the Spotify player. Premium may be needed for full playback.</small></>}</article>
    })}</div> : <p className="wish-message-widget-empty">Add a clock, network readout, or Spotify player to your Messages space.</p>}
  </section>
}
