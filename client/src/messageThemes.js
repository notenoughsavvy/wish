const wallpapers = [
  { id: 'ninja', name: 'Ninja', category: 'Dark', icon: '◈', caption: 'Crimson shadows and drifting embers' },
  { id: 'rain', name: 'Rain', category: 'Nature', icon: '☂', caption: 'A quiet animated rainy window' },
  { id: 'galaxy', name: 'Galaxy', category: 'Cosmic', icon: '✦', caption: 'Slow stars across deep space' },
  { id: 'sakura', name: 'Sakura', category: 'Nature', icon: '🌸', caption: 'Petals floating through spring' },
  { id: 'ocean', name: 'Ocean', category: 'Nature', icon: '≈', caption: 'Soft moving underwater light' },
  { id: 'aurora', name: 'Aurora', category: 'Cosmic', icon: '〰', caption: 'Northern lights in motion' },
  { id: 'clouds', name: 'Clouds', category: 'Calm', icon: '☁', caption: 'Clouds drifting in a pastel sky' },
  { id: 'mountains', name: 'Mountains', category: 'Nature', icon: '▲', caption: 'Misty layers at dawn' },
  { id: 'cyber', name: 'Cyber city', category: 'Neon', icon: '⌁', caption: 'Neon lines pulsing after dark' },
  { id: 'sunset', name: 'Sunset', category: 'Calm', icon: '☼', caption: 'A warm horizon glow' },
  { id: 'pixel-bloom', name: 'Pixel Bloom', category: 'Android', icon: '✿', caption: 'Soft botanical shapes with a Pixel-inspired glow' },
  { id: 'material-flow', name: 'Material Flow', category: 'Android', icon: '◌', caption: 'Fluid Material You color fields' },
  { id: 'pixel-sky', name: 'Pixel Sky', category: 'Android', icon: '☁', caption: 'Airy sky gradients and sculpted clouds' },
  { id: 'android-aurora', name: 'Android Aurora', category: 'Android', icon: '〰', caption: 'Layered aurora ribbons in rich color' },
  { id: 'pixel-prism', name: 'Pixel Prism', category: 'Android', icon: '◇', caption: 'Geometric light and glassy color' },
  { id: 'rdr2', name: 'Red Dead Redemption', category: 'Gaming', icon: '🤠', caption: 'Frontier dusk, dust, and campfire glow' },
  { id: 'cyberpunk2077', name: 'Cyberpunk 2077', category: 'Gaming', icon: '◉', caption: 'Neon rain and Night City energy' },
  { id: 'gta', name: 'Grand Theft Auto', category: 'Gaming', icon: '🚘', caption: 'Violet city lights and sunset drives' },
  { id: 'minecraft', name: 'Minecraft', category: 'Gaming', icon: '▦', caption: 'Blocky skies, pixel terrain, and torchlight' },
  { id: 'eldenring', name: 'Elden Ring', category: 'Gaming', icon: '✧', caption: 'Golden fantasy mist and ancient runes' },
  { id: 'valorant', name: 'Valorant', category: 'Gaming', icon: '⌖', caption: 'Tactical neon and sharp color fields' },
  { id: 'fortnite', name: 'Fortnite', category: 'Gaming', icon: '✦', caption: 'Bright island skies and playful energy' },
  { id: 'callofduty', name: 'Call of Duty', category: 'Gaming', icon: '⌑', caption: 'Stealth shadows and tactical amber' },
  { id: 'witcher', name: 'The Witcher', category: 'Gaming', icon: '⚔', caption: 'Moody folklore, steel, and firelight' },
  { id: 'ghosttsushima', name: 'Ghost of Tsushima', category: 'Gaming', icon: '⛩', caption: 'Windblown leaves and quiet samurai skies' },
  { id: 'forza', name: 'Forza Horizon', category: 'Gaming', icon: '🏁', caption: 'Fast color streaks and open-road sunsets' },
  { id: 'godofwar', name: 'God of War', category: 'Gaming', icon: 'ᚱ', caption: 'Runic frost and ember-lit myth' },
  { id: 'assassinscreed', name: "Assassin's Creed", category: 'Gaming', icon: '⌁', caption: 'Historic stone, parchment, and shadow' },
  { id: 'resident-evil', name: 'Resident Evil', category: 'Gaming', icon: '☣', caption: 'Survival horror greens and warning lights' },
  { id: 'lastofus', name: 'The Last of Us', category: 'Gaming', icon: '🍃', caption: 'Overgrown ruins and soft golden light' },
  { id: 'dandadan', name: 'Dan Da Dan', category: 'Anime', icon: '👽', caption: 'Supernatural sparks and playful cosmic motion' },
  { id: 'naruto', name: 'Naruto', category: 'Anime', icon: '🍥', caption: 'Ninja red, warm paper, and chakra glow' },
  { id: 'jujutsukaisen', name: 'Jujutsu Kaisen', category: 'Anime', icon: '呪', caption: 'Cursed energy and midnight violet' },
  { id: 'demonslayer', name: 'Demon Slayer', category: 'Anime', icon: '刀', caption: 'Flowing ink, water, and flame' },
  { id: 'onepiece', name: 'One Piece', category: 'Anime', icon: '☠', caption: 'Sea breeze, treasure, and adventure' },
  { id: 'dragonball', name: 'Dragon Ball', category: 'Anime', icon: '★', caption: 'Solar orange and charged energy' },
  { id: 'attackontitan', name: 'Attack on Titan', category: 'Anime', icon: '⚔', caption: 'Storm clouds and dramatic steel' },
  { id: 'sololeveling', name: 'Solo Leveling', category: 'Anime', icon: '⬆', caption: 'Shadow monarch blues and violet aura' },
  { id: 'chainsawman', name: 'Chainsaw Man', category: 'Anime', icon: '⛓', caption: 'Electric red and industrial grit' },
  { id: 'spyxfamily', name: 'Spy x Family', category: 'Anime', icon: '♢', caption: 'Playful pastel spycraft' },
  { id: 'myheroacademia', name: 'My Hero Academia', category: 'Anime', icon: '⚡', caption: 'Heroic color bursts and comic motion' },
  { id: 'bleach', name: 'Bleach', category: 'Anime', icon: '月', caption: 'Moonlit ink and spirit energy' },
  { id: 'haikyuu', name: 'Haikyu!!', category: 'Anime', icon: '🏐', caption: 'Court lights and energetic orange' },
  { id: 'sailormoon', name: 'Sailor Moon', category: 'Anime', icon: '☾', caption: 'Moonbeams, stars, and pastel magic' },
  { id: 'frieren', name: 'Frieren', category: 'Anime', icon: '✧', caption: 'Dreamy fantasy greens and starlight' },
  { id: 'spyfamily', name: 'Anime pastel', category: 'Anime', icon: '♡', caption: 'Soft character-art inspired pastel glow' },
]

const palettes = [
  { id: 'lilac', name: 'Lilac', page: '#211d30', panel: '#302a43', soft: '#413950', text: '#f8f3ff', muted: '#c1b6d3', accent: '#c6a8ff', strong: '#9e79ee', self: '#644e8a', other: '#39334a' },
  { id: 'ember', name: 'Ember', page: '#291b20', panel: '#3b292f', soft: '#51353d', text: '#fff4ed', muted: '#d4b7ae', accent: '#ffad81', strong: '#ef765f', self: '#824a43', other: '#49343a' },
  { id: 'ocean', name: 'Ocean', page: '#14242d', panel: '#213640', soft: '#2d4853', text: '#eefaff', muted: '#acc5cf', accent: '#7ed9eb', strong: '#43adc7', self: '#326a7a', other: '#293e47' },
  { id: 'moss', name: 'Moss', page: '#1c2923', panel: '#2a3b31', soft: '#3a5142', text: '#f1f8ef', muted: '#b5c8b5', accent: '#a9d28e', strong: '#75ad68', self: '#4a704c', other: '#33463a' },
  { id: 'rose', name: 'Rose', page: '#2c1e2a', panel: '#3d2b3b', soft: '#53384f', text: '#fff3fa', muted: '#d4b4c9', accent: '#f2a9d0', strong: '#d879b1', self: '#804b70', other: '#493547' },
  { id: 'neon', name: 'Neon', page: '#151d28', panel: '#202d38', soft: '#2b414b', text: '#effffb', muted: '#9fc7c1', accent: '#54f0d0', strong: '#2fc6af', self: '#226e68', other: '#263a42' },
  { id: 'ice', name: 'Ice', page: '#1b2735', panel: '#29394b', soft: '#394e64', text: '#f2f8ff', muted: '#b7c8dc', accent: '#a9c9ff', strong: '#7ba4eb', self: '#4c668e', other: '#344455' },
  { id: 'gold', name: 'Gold', page: '#292519', panel: '#3a3324', soft: '#51472f', text: '#fff9e8', muted: '#d1c39b', accent: '#f1d477', strong: '#d5ae48', self: '#796536', other: '#49402e' },
  { id: 'midnight', name: 'Midnight', page: '#171a28', panel: '#252a3d', soft: '#333a51', text: '#f3f5ff', muted: '#b7bdd4', accent: '#aeb9ff', strong: '#818ee7', self: '#4d578d', other: '#30364a' },
  { id: 'candy', name: 'Candy', page: '#292032', panel: '#3a2b47', soft: '#513a60', text: '#fff4ff', muted: '#d7bedc', accent: '#efaaf4', strong: '#cb7de2', self: '#784d8c', other: '#46364f' },
]

const wallpaperArt = {
  rdr2: { source: 'https://www.gamewallpapers.com/wallpapers.php?page=game&titelpage=Red+Dead+Redemption+2' },
  cyberpunk2077: { source: 'https://www.gamewallpapers.com/wallpapers.php?page=game&titelpage=Cyberpunk+2077' },
  gta: { source: 'https://www.gamewallpapers.com/wallpapers.php?page=game&titelpage=Grand+Theft+Auto+6' },
  minecraft: { source: 'https://www.gamewallpapers.com/wallpapers.php?page=game&titelpage=Minecraft' },
  dandadan: { source: 'https://4kwallpapers.com/anime/dandadan-key-art-19468.html' },
  naruto: { source: 'https://4kwallpapers.com/anime/naruto-uzumaki-18690.html' },
  jujutsukaisen: { source: 'https://4kwallpapers.com/anime/jujutsu-kaisen-9278.html' },
}

const wallpaperGalleryArt = {}

const sceneNames = ['Key Art', 'Nightfall', 'After Hours', 'Dreamscape', 'Action Frame', 'Neon Rush', 'Moonlight', 'Wild Horizon', 'Pixel Storm', 'Final Scene']
const sceneTints = [
  ['#111729', '#37586d', '#f2b36d'], ['#17152a', '#71385f', '#fb709c'], ['#101d32', '#216a75', '#76f2d3'],
  ['#211b38', '#704f9b', '#f2c4fa'], ['#241a24', '#a6453e', '#ffc279'], ['#111c2b', '#1f6c90', '#49dafa'],
  ['#111521', '#363a62', '#f1e1b0'], ['#1e2631', '#466758', '#c3dd9d'], ['#1d192b', '#734768', '#f3a5c7'], ['#111a28', '#555b78', '#bcd9fb'],
]
const franchiseTints = {
  'pixel-bloom': ['#172a32', '#397b75', '#c3e9b5'], 'material-flow': ['#211b35', '#7456a8', '#e1b9f3'],
  'pixel-sky': ['#172b45', '#477eaa', '#d5edff'], 'android-aurora': ['#111d36', '#356b82', '#8de8d1'],
  'pixel-prism': ['#211d38', '#6b559b', '#f1c8ed'],
  rdr2: ['#241914', '#80502d', '#ffd080'], cyberpunk2077: ['#080d28', '#6b1c76', '#30efff'],
  gta: ['#20152f', '#ad3f76', '#ffd27d'], minecraft: ['#10241b', '#4a7d43', '#d5ea9c'],
  eldenring: ['#201c18', '#78633a', '#ffe4a0'], valorant: ['#171629', '#a33450', '#ff6681'],
  fortnite: ['#142b50', '#4389b5', '#f7db75'], callofduty: ['#171b1d', '#59624d', '#f2bb65'],
  witcher: ['#171c1d', '#4e5551', '#d79e62'], ghosttsushima: ['#211919', '#8d3935', '#f5c772'],
  dandadan: ['#20152d', '#78469c', '#5df3e4'], naruto: ['#241a18', '#b84c24', '#ffcf65'],
  jujutsukaisen: ['#100d20', '#52318c', '#bc86ff'], demonslayer: ['#17172a', '#326b85', '#ff8659'],
  onepiece: ['#123346', '#26829a', '#f5d66f'], dragonball: ['#281918', '#be5426', '#ffe05e'],
  attackontitan: ['#182129', '#4d5962', '#c78058'], sololeveling: ['#0d1424', '#304b83', '#9c7aff'],
  chainsawman: ['#211515', '#982e2c', '#ff974d'], spyxfamily: ['#28202a', '#c37688', '#f8dfac'],
  myheroacademia: ['#142a28', '#3e8b75', '#ffc65c'], bleach: ['#11172a', '#343c6c', '#c6d2ff'],
  haikyuu: ['#25201a', '#bb6038', '#ffe078'], sailormoon: ['#251b3c', '#8060af', '#ffc9ed'],
  frieren: ['#17231e', '#567d66', '#e2d796'],
}
function escapeXml(text) {
  return text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character])
}

function sceneArtwork(wallpaper, index) {
  const [deep, mid, light] = franchiseTints[wallpaper.id] || sceneTints[index]
  const phase = index * 37
  const isBlocks = wallpaper.id === 'minecraft'
  const isCity = ['cyberpunk2077', 'gta', 'cyber', 'valorant'].includes(wallpaper.id)
  const isFrontier = ['rdr2', 'witcher', 'ghosttsushima', 'eldenring'].includes(wallpaper.id)
  const isAnime = wallpaper.category === 'Anime'
  const skyline = Array.from({ length: 13 }, (_, item) => {
    const x = item * 104 - 30
    const height = 150 + ((item * 73 + phase) % 260)
    const y = 690 - height
    const w = 58 + ((item * 19 + phase) % 30)
    const fill = item % 3 === 0 ? mid : deep
    return `<rect x="${x}" y="${y}" width="${w}" height="${height}" rx="${isBlocks ? 0 : 5}" fill="${fill}" opacity=".94"/>`
      + `<path d="M${x + 12} ${y + 24}h${w - 24}v${Math.max(18, height - 45)}h-${w - 24}z" fill="${light}" opacity=".${2 + (item % 4)}"/>`
  }).join('')
  const hills = `<path d="M0 665 Q180 ${430 + phase % 100} 365 645 T760 600 T1200 610 V800 H0Z" fill="${mid}"/><path d="M0 710 Q240 550 500 700 T930 665 T1200 680 V800 H0Z" fill="${deep}"/>`
  const blockTerrain = Array.from({ length: 24 }, (_, item) => {
    const x = item * 56 - 20
    const y = 600 + ((item * 43 + phase) % 100)
    return `<rect x="${x}" y="${y}" width="58" height="${800 - y}" fill="${item % 2 ? mid : deep}"/><rect x="${x}" y="${y}" width="58" height="14" fill="${light}" opacity=".8"/>`
  }).join('')
  const animeEnergy = Array.from({ length: 8 }, (_, item) => {
    const x = (item * 167 + phase * 3) % 1250
    const y = (item * 103 + phase * 2) % 680
    return `<path d="M${x - 100} ${y + 180} Q${x} ${y - 180} ${x + 100} ${y + 30}" fill="none" stroke="${item % 2 ? light : mid}" stroke-width="${3 + item % 4}" opacity=".42"/>`
  }).join('')
  const extras = isBlocks ? blockTerrain : isCity ? skyline : isFrontier ? hills : isAnime ? animeEnergy : skyline
  const title = escapeXml(`${wallpaper.name} · ${sceneNames[index]}`)
  const scene = [
    `<path d="M0 610 190 330 340 530 505 240 760 595 930 355 1200 625V800H0Z" fill="${mid}"/><path d="m505 240 74 104-82-31-65 77zM930 355l83 100-91-32-66 85z" fill="${light}" opacity=".8"/>`,
    `<path d="M0 650 150 410 270 565 420 280 585 560 790 230 960 515 1080 350 1200 510V800H0Z" fill="${mid}"/><path d="M0 675 Q280 610 580 690T1200 655V800H0Z" fill="${deep}"/>`,
    `<g fill="${mid}"><rect x="110" y="330" width="140" height="390"/><rect x="300" y="220" width="170" height="500"/><rect x="530" y="365" width="150" height="355"/><rect x="735" y="170" width="210" height="550"/><rect x="1000" y="305" width="120" height="415"/></g><g fill="${light}" opacity=".8">${Array.from({ length: 24 }, (_, i) => `<rect x="${130 + i % 5 * 190}" y="${270 + Math.floor(i / 5) * 84}" width="12" height="24"/>`).join('')}</g>`,
    `<circle cx="650" cy="390" r="190" fill="none" stroke="${light}" stroke-width="7" opacity=".8"/><circle cx="650" cy="390" r="135" fill="${mid}"/><path d="M0 650 Q250 570 500 650T1000 620T1200 650V800H0Z" fill="${deep}"/>`,
    `<path d="M0 635 260 570 465 620 690 560 910 625 1200 565V800H0Z" fill="${deep}"/><path d="M540 570 590 335 650 282 712 335 760 570Z" fill="${mid}"/><circle cx="650" cy="315" r="49" fill="${light}"/><path d="M600 410h100l35 115H565z" fill="${light}" opacity=".75"/>`,
    `<path d="M0 580H1200" stroke="${light}" stroke-width="8" opacity=".55"/><path d="M0 630H1200M0 690H1200" stroke="${mid}" stroke-width="20" opacity=".7"/><path d="M180 555 390 535M680 555 950 535" stroke="${light}" stroke-width="9"/>`,
    `<path d="M600 230 645 365 790 375 680 465 715 605 600 525 485 605 520 465 410 375 555 365Z" fill="none" stroke="${light}" stroke-width="12"/><circle cx="600" cy="420" r="110" fill="${mid}" opacity=".7"/>`,
    `<path d="M0 420 310 520 510 470 720 585 940 490 1200 560V800H0Z" fill="${mid}"/><path d="M740 0 610 310l170-75-165 355 360-430-190 55L900 0Z" fill="${light}" opacity=".75"/>`,
    `<g fill="${mid}">${Array.from({ length: 36 }, (_, i) => `<rect x="${(i % 9) * 140 - 18}" y="${420 + Math.floor(i / 9) * 92}" width="110" height="86"/>`).join('')}</g><g fill="${light}">${Array.from({ length: 12 }, (_, i) => `<rect x="${(i % 6) * 185 + 20}" y="${455 + Math.floor(i / 6) * 160}" width="35" height="30"/>`).join('')}</g>`,
    `<ellipse cx="630" cy="430" rx="290" ry="90" fill="none" stroke="${light}" stroke-width="12" transform="rotate(-24 630 430)"/><circle cx="630" cy="415" r="140" fill="${mid}"/><circle cx="630" cy="415" r="92" fill="${deep}"/><path d="M0 680Q250 590 500 685T1200 650V800H0Z" fill="${deep}"/>`,
  ][index]
  const backdrop = isBlocks && index !== 8 ? blockTerrain : isCity && index !== 2 ? skyline : isFrontier && index !== 1 ? hills : isAnime && index !== 6 ? animeEnergy : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${deep}"/><stop offset=".57" stop-color="${mid}"/><stop offset="1" stop-color="${deep}"/></linearGradient><radialGradient id="glow"><stop stop-color="${light}" stop-opacity=".8"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient><filter id="blur"><feGaussianBlur stdDeviation="40"/></filter></defs><rect width="1200" height="800" fill="url(#sky)"/><ellipse cx="${260 + phase % 700}" cy="${160 + phase % 170}" rx="320" ry="210" fill="url(#glow)" filter="url(#blur)"/><circle cx="${880 - phase % 500}" cy="${185 + phase % 170}" r="${45 + index * 3}" fill="${light}" opacity=".72"/>${backdrop}${extras}${scene}<g fill="${light}" opacity=".7">${Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 191 + 71 + phase) % 1200}" cy="${(i * 89 + 29) % 520}" r="${i % 3 === 0 ? 2 : 1}"/>`).join('')}</g><rect y="700" width="1200" height="100" fill="url(#sky)" opacity=".3"/><text x="52" y="748" fill="#fff" fill-opacity=".75" font-family="Arial,sans-serif" font-size="19" letter-spacing="5">${title.toUpperCase()}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const wallpaperVariants = Object.fromEntries(wallpapers.map((wallpaper) => [wallpaper.id, sceneNames.map((sceneName, index) => {
  const art = wallpaperGalleryArt[wallpaper.id]?.[index]
  return {
    id: `${wallpaper.id}-wallpaper-${index + 1}`,
    name: art?.name || sceneName,
    image: art?.image || sceneArtwork(wallpaper, index),
    source: art?.source || (index === 0 ? wallpaperArt[wallpaper.id]?.source || '' : ''),
    generated: !art,
  }
})]))

export const messageThemes = wallpapers.flatMap((wallpaper) => palettes.map((palette) => ({
  id: `${wallpaper.id}-${palette.id}`,
  name: `${wallpaper.name} ${palette.name}`,
  wallpaperName: wallpaper.name,
  category: wallpaper.category,
  icon: wallpaper.icon,
  caption: `${wallpaper.caption} · ${palette.name} colors`,
  wallpaper: wallpaper.id,
  wallpaperImage: wallpaperArt[wallpaper.id]?.image || '',
  wallpaperSource: wallpaperArt[wallpaper.id]?.source || '',
  wallpaperVariants: wallpaperVariants[wallpaper.id],
  palette: palette.id,
  style: {
    '--theme-page': palette.page,
    '--theme-panel': palette.panel,
    '--theme-panel-solid': palette.panel,
    '--theme-soft': palette.soft,
    '--theme-border': `${palette.accent}35`,
    '--theme-text': palette.text,
    '--theme-muted': palette.muted,
    '--theme-accent': palette.accent,
    '--theme-accent-strong': palette.strong,
    '--theme-self-bubble': palette.self,
    '--theme-other-bubble': palette.other,
    '--theme-shadow': `${palette.strong}28`,
  },
})))

export const defaultMessageTheme = 'sakura-lilac'
