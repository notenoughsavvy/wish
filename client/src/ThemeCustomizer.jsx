import { useEffect, useMemo, useState } from 'react'
import { messageThemes } from './messageThemes'

const categories = ['All', 'Gaming', 'Anime', 'Calm', 'Dark', 'Nature', 'Cosmic', 'Neon']

export default function ThemeCustomizer({ theme, onThemeChange, wallpaperSelection, onWallpaperSelectionChange, userKey, motion, onMotionChange, cursorTrail, onCursorTrailChange, cursorEffect, onCursorEffectChange, backgroundThemesEnabled, onBackgroundThemesChange, glassmorphismEnabled, onGlassmorphismChange, friendBannerAvailable, conversationBannerVisibility, onConversationBannerVisibilityChange, onClose }) {
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [wallpaperManifest, setWallpaperManifest] = useState(null)
  const [manifestError, setManifestError] = useState('')
  const selectedTheme = messageThemes.find((item) => item.id === theme) || messageThemes[0]
  const [selectedWallpaper, setSelectedWallpaper] = useState(selectedTheme.wallpaper)
  const wallpaperThemes = useMemo(() => {
    const unique = new Map()
    messageThemes.forEach((item) => { if (!unique.has(item.wallpaper)) unique.set(item.wallpaper, item) })
    return [...unique.values()].filter((item) => (category === 'All' || item.category === category)
      && `${item.name} ${item.caption}`.toLowerCase().includes(search.toLowerCase()))
  }, [category, search])
  const styleThemes = messageThemes.filter((item) => item.wallpaper === selectedWallpaper)
  const wallpaperLinks = { ninja: 'https://4kwallpapers.com/ninja', rain: 'https://4kwallpapers.com/rain', galaxy: 'https://4kwallpapers.com/space', sakura: 'https://4kwallpapers.com/flowers', ocean: 'https://4kwallpapers.com/nature', aurora: 'https://4kwallpapers.com/nature', clouds: 'https://4kwallpapers.com/nature', mountains: 'https://4kwallpapers.com/nature', cyber: 'https://4kwallpapers.com/technology', sunset: 'https://4kwallpapers.com/nature' }
  const selectedWallpaperCard = messageThemes.find((item) => item.wallpaper === selectedWallpaper) || selectedTheme
  const localVariants = wallpaperManifest?.themes?.[selectedWallpaper]
  const variants = localVariants?.length === 10 ? localVariants : selectedWallpaperCard.wallpaperVariants
  const activeVariant = variants.find((item) => item.id === wallpaperSelection) || variants[0]
  const [autoRotate, setAutoRotate] = useState(() => localStorage.getItem(`wishWallpaperRotate:${userKey}`) === 'true')
  const gamewallpapersTitle = { rdr2: 'Red Dead Redemption 2', cyberpunk2077: 'Cyberpunk 2077', gta: 'Grand Theft Auto 6', minecraft: 'Minecraft' }[selectedWallpaper]
  const wallpaperBrowseUrl = selectedWallpaperCard?.wallpaperSource
    || (gamewallpapersTitle ? `https://www.gamewallpapers.com/wallpapers.php?page=game&titelpage=${encodeURIComponent(gamewallpapersTitle).replace(/%20/g, '+')}` : '')
    || wallpaperLinks[selectedWallpaper]
    || (selectedWallpaperCard?.category === 'Anime' ? 'https://4kwallpapers.com/anime' : selectedWallpaperCard?.category === 'Gaming' ? 'https://www.gamewallpapers.com/' : 'https://4kwallpapers.com/')

  useEffect(() => {
    let cancelled = false
    fetch(`${import.meta.env.BASE_URL}wallpaper-manifest.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Wallpaper pack returned HTTP ${response.status}.`)
        return response.json()
      })
      .then((data) => {
        const assetPath = (path) => path?.startsWith('/') ? `${import.meta.env.BASE_URL}${path.slice(1)}` : path
        const themes = Object.fromEntries(Object.entries(data.themes || {}).map(([name, items]) => [name, items.map((item) => ({
          ...item,
          image: assetPath(item.image),
          thumbnail: assetPath(item.thumbnail),
        }))]))
        if (!cancelled) setWallpaperManifest({ ...data, themes })
      })
      .catch((error) => { if (!cancelled) setManifestError(error.message || 'The local wallpaper pack could not be opened.') })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (localVariants?.length === 10 && !localVariants.some((item) => item.id === wallpaperSelection)) onWallpaperSelectionChange(localVariants[0])
  }, [localVariants, wallpaperSelection, onWallpaperSelectionChange])

  function selectGame(item) {
    setSelectedWallpaper(item.wallpaper)
    const nextTheme = messageThemes.find((candidate) => candidate.wallpaper === item.wallpaper && candidate.palette === selectedTheme.palette) || item
    onThemeChange(nextTheme.id)
    onWallpaperSelectionChange(item.wallpaperVariants[0])
  }

  function changeWallpaper(nextIndex) {
    if (!variants.length) return
    const wrappedIndex = (nextIndex + variants.length) % variants.length
    onWallpaperSelectionChange(variants[wrappedIndex])
  }

  useEffect(() => {
    if (!autoRotate || variants.length < 2) return undefined
    const timer = window.setInterval(() => {
      const currentIndex = Math.max(0, variants.findIndex((item) => item.id === wallpaperSelection))
      onWallpaperSelectionChange(variants[(currentIndex + 1) % variants.length])
    }, 12000)
    return () => window.clearInterval(timer)
  }, [autoRotate, onWallpaperSelectionChange, selectedWallpaper, variants, wallpaperSelection])

  return (
    <aside className="wish-theme-picker" aria-label="Message theme settings">
      <div className="wish-theme-picker-heading">
        <div><span>MAKE IT YOURS</span><h3>{styleThemes.length ? `${selectedWallpaperCard.wallpaperName} styles` : 'Message themes'}</h3></div>
        <button aria-label="Close theme settings" onClick={onClose}>×</button>
      </div>

      <div className="wish-theme-categories" aria-label="Theme categories">
        {categories.map((item) => (
          <button key={item} className={category === item ? 'selected' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}>
            {item}
          </button>
        ))}
      </div>

      <input className="wish-theme-search" aria-label="Search themes" placeholder="Search 400+ animated themes…" value={search} onChange={(event) => setSearch(event.target.value)} />
      <small className="wish-theme-result-count">{wallpaperThemes.length} styles · {wallpaperThemes.length * 100} wallpaper and color combinations</small>

      <div className="wish-theme-grid">
        {wallpaperThemes.map((item) => (
          <button
            className={`wish-theme-card ${selectedWallpaper === item.wallpaper ? 'selected' : ''}`}
            data-preview-theme={item.id}
            data-preview-wallpaper={item.wallpaper}
            style={{ ...item.style, '--theme-wallpaper-image': item.wallpaperImage ? `url("${item.wallpaperImage}")` : 'none' }}
            key={item.id}
            aria-pressed={selectedWallpaper === item.wallpaper}
            onClick={() => selectGame(item)}
          >
            <span className={`wish-theme-preview wish-wallpaper-preview ${item.wallpaper} ${item.wallpaperImage ? 'has-art' : ''}`} style={item.style}><img src={item.wallpaperVariants[0].image} loading="lazy" decoding="async" alt="" /><i /><i /><i /></span>
            <span className="wish-theme-name"><b>{item.icon} {item.wallpaperName}</b>{selectedWallpaper === item.wallpaper && <i aria-label="Selected">✓</i>}</span>
            <small>{item.caption.split(' · ')[0]}</small>
          </button>
        ))}
      </div>

      <div className="wish-theme-gallery-heading">
        <div><span><b>{selectedWallpaperCard.wallpaperName} wallpaper gallery</b><small>{!wallpaperManifest && !manifestError ? 'Loading downloaded wallpapers…' : `${activeVariant.name} · ${variants.findIndex((item) => item.id === activeVariant.id) + 1} of ${variants.length}`}</small></span><a href={wallpaperBrowseUrl} target="_blank" rel="noreferrer">Browse source ↗</a></div>
        <div className="wish-theme-gallery-controls"><button disabled={variants.length < 2} onClick={() => changeWallpaper(variants.findIndex((item) => item.id === activeVariant?.id) - 1)} aria-label="Previous wallpaper">‹</button><button className={autoRotate ? 'selected' : ''} aria-pressed={autoRotate} onClick={() => { const next = !autoRotate; setAutoRotate(next); localStorage.setItem(`wishWallpaperRotate:${userKey}`, String(next)) }}>{autoRotate ? '⏸ Auto' : '▶ Auto'}</button><button disabled={variants.length < 2} onClick={() => changeWallpaper(variants.findIndex((item) => item.id === activeVariant?.id) + 1)} aria-label="Next wallpaper">›</button></div>
      </div>
      <div className="wish-wallpaper-gallery" aria-label={`${selectedWallpaperCard.wallpaperName} wallpapers`}>
        {variants.map((item, index) => <button key={item.id} className={activeVariant.id === item.id ? 'selected' : ''} aria-label={`${selectedWallpaperCard.wallpaperName}: ${item.name}`} aria-pressed={activeVariant.id === item.id} onClick={() => changeWallpaper(index)}><img src={item.thumbnail || item.image} loading="lazy" decoding="async" alt="" /><span>{String(index + 1).padStart(2, '0')}</span></button>)}
      </div>
      {manifestError && <small className="wish-theme-result-count" role="status">Couldn’t load the local wallpaper pack ({manifestError}).</small>}
      <div className="wish-theme-style-heading"><span><b>Color mood</b><small>Palette changes keep your chosen wallpaper</small></span></div>
      <div className="wish-theme-style-list">{styleThemes.map((item) => <button key={item.id} style={item.style} className={theme === item.id ? 'selected' : ''} aria-pressed={theme === item.id} onClick={() => onThemeChange(item.id)}><i />{item.palette.charAt(0).toUpperCase() + item.palette.slice(1)}{theme === item.id && <b>✓</b>}</button>)}</div>

      <div className="wish-theme-options">
        <label><span><b>Chat and channel backgrounds</b><small>Show this theme in messages, voice, calendar, and other spaces</small></span><input type="checkbox" role="switch" aria-label="Show themes on chat and channel backgrounds" checked={backgroundThemesEnabled} onChange={(event) => onBackgroundThemesChange(event.target.checked)} /></label>
        <label><span><b>Glassmorphism</b><small>Use soft translucent panels over the wallpaper</small></span><input type="checkbox" role="switch" aria-label="Toggle glassmorphism panels" checked={glassmorphismEnabled} onChange={(event) => onGlassmorphismChange(event.target.checked)} /></label>
        {friendBannerAvailable && <label><span><b>Friend banner visibility</b><small>0% hides it; the app wallpaper shows through</small></span><input aria-label="Friend banner visibility" type="range" min="0" max="80" step="5" value={conversationBannerVisibility} onChange={(event) => onConversationBannerVisibilityChange(event.target.value)} /></label>}
        <label><span><b>Ambient motion</b><small>Animate the page backdrop</small></span><input type="checkbox" checked={motion} onChange={(event) => onMotionChange(event.target.checked)} /></label>
        <label><span><b>Cursor animation</b><small>Toggle the sparkle trail on or off</small></span><input type="checkbox" role="switch" aria-label="Toggle cursor animation" checked={cursorTrail} onChange={(event) => onCursorTrailChange(event.target.checked)} /></label>
        <label><span><b>Cursor style</b><small>Choose the trail effect</small></span><select aria-label="Cursor animation style" value={cursorEffect} onChange={(event) => onCursorEffectChange(event.target.value)}>{[['sparkle', 'Sparkles'], ['hearts', 'Hearts'], ['bubbles', 'Bubbles'], ['leaves', 'Leaves'], ['neon', 'Neon'], ['fireflies', 'Fireflies'], ['pixel', 'Pixel trail']].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      </div>
    </aside>
  )
}
