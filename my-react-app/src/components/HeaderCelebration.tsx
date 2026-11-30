import { useEffect, useRef, useState } from 'react'

// A short burst of celebration flares over the header, shown once: on a shopper's first visit in
// this browser. Remembered in localStorage; if storage is blocked (private mode), it simply doesn't play.
const SEEN_KEY = 'swahasree:welcome-flares'
const COLORS = ['#e51e25', '#da0203', '#c6a267', '#f4b400', '#ff7a1a', '#ffd76a']
const DURATION_MS = 3200

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }

// Worked out once per page load, so React's StrictMode double render (or a remount) gets the same answer.
let playThisLoad: boolean | undefined

function firstVisit(): boolean {
  if (playThisLoad !== undefined) return playThisLoad
  try {
    playThisLoad = !localStorage.getItem(SEEN_KEY)
    if (playThisLoad) localStorage.setItem(SEEN_KEY, String(Date.now()))
  } catch {
    playThisLoad = false
  }
  return playThisLoad
}

export function HeaderCelebration() {
  // Decided once, before the first paint, so a re-render never replays it.
  const [show, setShow] = useState(() => {
    if (typeof window === 'undefined') return false
    const play = firstVisit()
    return play && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!show) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const resize = () => {
      canvas.width = canvas.clientWidth * dpr
      canvas.height = canvas.clientHeight * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const sparks: Spark[] = []
    const burst = (x: number, y: number) => {
      const count = 34 + Math.floor(Math.random() * 14)
      const base = COLORS[Math.floor(Math.random() * COLORS.length)]
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.2
        const speed = 1.6 + Math.random() * 2.6
        sparks.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          max: 55 + Math.random() * 35,
          color: Math.random() < 0.7 ? base : COLORS[Math.floor(Math.random() * COLORS.length)],
          size: 1.4 + Math.random() * 1.6,
        })
      }
    }

    // Bursts spread across the header's width, one after another.
    const timers: number[] = []
    const bursts = window.innerWidth < 640 ? 4 : 7
    for (let i = 0; i < bursts; i++) {
      timers.push(window.setTimeout(() => {
        const w = canvas.clientWidth
        const x = w * ((i + 0.5) / bursts) + (Math.random() - 0.5) * (w / bursts) * 0.6
        burst(x, 24 + Math.random() * 36)
      }, i * 260 + Math.random() * 120))
    }

    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
      ctx.globalCompositeOperation = 'lighter'
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        s.life++
        s.vx *= 0.975
        s.vy = s.vy * 0.975 + 0.045
        s.x += s.vx
        s.y += s.vy
        const t = 1 - s.life / s.max
        if (t <= 0) { sparks.splice(i, 1); continue }
        ctx.globalAlpha = t
        ctx.strokeStyle = s.color
        ctx.lineWidth = s.size
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(s.x - s.vx * 3, s.y - s.vy * 3)
        ctx.lineTo(s.x, s.y)
        ctx.stroke()
        // A twinkle on some sparks as they fade.
        if (t < 0.5 && Math.random() < 0.15) {
          ctx.fillStyle = '#fff6d6'
          ctx.fillRect(s.x, s.y, 1.5, 1.5)
        }
      }
      ctx.globalAlpha = 1
      if (now - start < DURATION_MS || sparks.length) frame = requestAnimationFrame(tick)
      else setShow(false)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      timers.forEach(clearTimeout)
      window.removeEventListener('resize', resize)
    }
  }, [show])

  if (!show) return null
  return <canvas ref={canvasRef} className="header-celebration" aria-hidden />
}
