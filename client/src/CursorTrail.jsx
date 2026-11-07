import { useEffect } from 'react'

const cursorEffects = {
  sparkle: ['✦', '✧', '⋆'],
  hearts: ['♥', '♡', '❤'],
  bubbles: ['◦', '○', '◎'],
  leaves: ['❧', '✿', '❋'],
  neon: ['⌁', 'ϟ', '◆'],
  fireflies: ['✺', '·', '✧'],
  pixel: ['▪', '▫', '▣'],
}

export default function CursorTrail({ targetRef, effect = 'sparkle' }) {
  useEffect(() => {
    const target = targetRef.current
    if (!target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    let lastSpark = 0
    function addSpark(event) {
      if (event.pointerType === 'touch') return
      const now = performance.now()
      if (now - lastSpark < 45) return
      lastSpark = now

      const bounds = target.getBoundingClientRect()
      const spark = document.createElement('span')
      spark.className = 'wish-cursor-spark'
      spark.setAttribute('aria-hidden', 'true')
      const symbols = cursorEffects[effect] || cursorEffects.sparkle
      spark.textContent = symbols[Math.floor(Math.random() * symbols.length)]
      spark.dataset.effect = effect
      spark.style.left = `${event.clientX - bounds.left}px`
      spark.style.top = `${event.clientY - bounds.top}px`
      spark.addEventListener('animationend', () => spark.remove(), { once: true })
      target.appendChild(spark)
    }

    target.addEventListener('pointermove', addSpark)
    return () => target.removeEventListener('pointermove', addSpark)
  }, [effect, targetRef])

  return null
}
