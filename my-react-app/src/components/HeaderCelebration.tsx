import { useEffect, useRef, useState } from 'react'

// Birthday confetti over the header, shown once on a shopper's first visit in this browser.
const SEEN_KEY = 'swahasree:welcome-flares'
const COLORS = ['#e51e25', '#ffb400', '#27bfa4', '#398cf4', '#a65ce0', '#ef59a4', '#ff792c']
const SHAPES = ['strip', 'square', 'triangle', 'strip', 'circle'] as const
const BURST_INTERVAL_MS = 155
const DURATION_MS = 2800

type Piece = {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  lifetime: number
  angle: number
  spin: number
  width: number
  height: number
  color: string
  shape: typeof SHAPES[number]
}

const between = (min: number, max: number) => min + Math.random() * (max - min)

function drawPiece(ctx: CanvasRenderingContext2D, piece: Piece) {
  const { width, height } = piece
  ctx.save()
  ctx.translate(piece.x, piece.y)
  ctx.rotate(piece.angle + piece.age * piece.spin)
  // Paper appears narrower as it flips edge-on.
  ctx.scale(0.2 + 0.8 * Math.abs(Math.cos(piece.age * 8 + piece.angle)), 1)
  ctx.globalAlpha = Math.min(1, (piece.lifetime - piece.age) / 0.4)
  ctx.fillStyle = piece.color

  if (piece.shape === 'circle') {
    ctx.beginPath()
    ctx.arc(0, 0, width / 2, 0, Math.PI * 2)
    ctx.fill()
  } else if (piece.shape === 'triangle') {
    ctx.beginPath()
    ctx.moveTo(0, -height / 2)
    ctx.lineTo(width / 2, height / 2)
    ctx.lineTo(-width / 2, height / 2)
    ctx.fill()
  } else {
    ctx.fillRect(-width / 2, -height / 2, width, height)
  }

  ctx.restore()
}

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

    const pieces: Piece[] = []
    const compact = canvas.clientWidth < 640
    const burstCount = compact ? 3 : 5
    const piecesPerBurst = compact ? 19 : 23
    const burst = (index: number) => {
      const x = canvas.clientWidth * ((index + 0.5) / burstCount)
      const y = canvas.clientHeight * 0.32
      for (let i = 0; i < piecesPerBurst; i++) {
        const shape = SHAPES[i % SHAPES.length]
        const size = between(5, 9)
        pieces.push({
          x: x + between(-12, 12), y: y + between(-8, 8),
          vx: between(-115, 115),
          vy: between(-130, -35),
          age: 0,
          lifetime: between(1.4, 2.1),
          angle: between(0, Math.PI * 2),
          spin: between(-9, 9),
          width: shape === 'strip' ? size * 0.65 : size,
          height: shape === 'strip' ? size * 1.85 : size,
          color: COLORS[(i + index) % COLORS.length],
          shape,
        })
      }
    }

    let frame = 0
    let nextBurst = 0
    const start = performance.now()
    let previous = start
    const tick = (now: number) => {
      if (now - start >= DURATION_MS) {
        setShow(false)
        return
      }

      const step = Math.min(Math.max(0, now - previous) / 1000, 1 / 30)
      previous = now
      while (nextBurst < burstCount && now - start >= nextBurst * BURST_INTERVAL_MS) {
        burst(nextBurst++)
      }

      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
      for (let i = pieces.length - 1; i >= 0; i--) {
        const piece = pieces[i]
        piece.age += step
        piece.vx *= 1 - 0.6 * step
        piece.vy += 175 * step
        piece.x += (piece.vx + 16 * Math.sin(piece.age * 6 + piece.angle)) * step
        piece.y += piece.vy * step
        if (piece.age >= piece.lifetime || piece.y - piece.height > canvas.clientHeight) {
          pieces.splice(i, 1)
          continue
        }
        drawPiece(ctx, piece)
      }
      if (nextBurst < burstCount || pieces.length) frame = requestAnimationFrame(tick)
      else setShow(false)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
    }
  }, [show])

  if (!show) return null
  return <canvas ref={canvasRef} className="header-celebration" aria-hidden />
}
