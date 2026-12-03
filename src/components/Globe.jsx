import { useEffect, useRef } from 'react'
import { destinations } from '../data/destinations'
import { isLand } from '../data/landMask'

/**
 * Hero globe
 * ---------------------------------------------------------------
 * A rotating dotted Earth drawn on a 2D canvas: no WebGL, no 3D
 * library, nothing to install. Points are distributed evenly with a
 * Fibonacci spiral, kept only where they fall on land (see
 * data/landMask.js), then rotated around the polar axis each frame
 * and projected orthographically; only the facing hemisphere is
 * drawn. Dots are batched into depth buckets so a few thousand of
 * them cost a handful of fill calls rather than one each.
 *
 * The markers are the destinations we actually advise on, read from
 * the destination data rather than hard-coded, so adding a country
 * puts it on the globe. Arcs run from India to each of them.
 *
 * It can be rotated by hand: drag with a mouse or a finger, or focus
 * it and use the arrow keys. A flick carries momentum before the
 * drift resumes. On touch only horizontal drags are taken, so the
 * page still scrolls normally under a finger.
 *
 * Respects prefers-reduced-motion by rendering a single static
 * frame, and stops animating when scrolled out of view.
 */

/* Approximate country centroids, in degrees. Keyed by destination slug. */
const PLACES = {
  canada: [56.1, -106.3],
  uk: [54.0, -2.0],
  australia: [-25.3, 133.8],
  usa: [39.8, -98.6],
  ireland: [53.1, -7.7],
  germany: [51.2, 10.5],
  'new-zealand': [-41.0, 174.9],
  cyprus: [35.1, 33.4],
  russia: [61.5, 105.3],
  singapore: [1.35, 103.8],
}

/* Where our students start from. */
const ORIGIN = [20.6, 78.9]

const GOLD = [197, 164, 109]
const DOT_COUNT = 7000 // before the land filter removes roughly two thirds
const DEPTH_BUCKETS = 6
const SPIN = 0.035 // radians per second of the idle drift
const DRAG_PER_PX = 0.006 // radians of rotation per pixel dragged
const MAX_TILT = 1.0 // about 57°, so the poles never swing past the view
const MAX_FLING = 6 // rad/s, so a hard flick cannot blur the globe
const KEY_STEP = 0.18

const toRadians = (deg) => (deg * Math.PI) / 180

/** Lat/lon in degrees to a unit vector. */
function toVector(lat, lon) {
  const phi = toRadians(90 - lat)
  const theta = toRadians(lon + 180)
  return [
    -Math.sin(phi) * Math.cos(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.sin(theta),
  ]
}

/** Evenly spaced points on a sphere, keeping only those over land. */
function landPoints(count) {
  const points = []
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = golden * i
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    /* Invert the projection in toVector() to get back to degrees. */
    const lat = 90 - (Math.acos(Math.min(1, Math.max(-1, y))) * 180) / Math.PI
    const lon = ((Math.atan2(z, -x) * 180) / Math.PI) - 180
    if (isLand(lat, lon < -180 ? lon + 360 : lon)) points.push([x, y, z])
  }
  return points
}

/** Latitude and longitude lines, as polylines of unit vectors. */
function graticule() {
  const lines = []
  for (let lat = -60; lat <= 60; lat += 30) {
    const line = []
    for (let lon = -180; lon <= 180; lon += 4) line.push(toVector(lat, lon))
    lines.push(line)
  }
  for (let lon = -180; lon < 180; lon += 30) {
    const line = []
    for (let lat = -90; lat <= 90; lat += 4) line.push(toVector(lat, lon))
    lines.push(line)
  }
  return lines
}

/** Rotation about the polar axis — longitude. */
const spin = ([x, y, z], angle) => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [x * c - z * s, y, x * s + z * c]
}

/** Rotation about the horizontal axis — tips the poles toward the viewer. */
const tiltBy = ([x, y, z], angle) => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [x, y * c - z * s, y * s + z * c]
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

export default function Globe({ className = '' }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    const dots = landPoints(DOT_COUNT)
    const lines = graticule()
    const markers = destinations
      .map((d) => PLACES[d.slug])
      .filter(Boolean)
      .map(([lat, lon]) => toVector(lat, lon))
    const origin = toVector(...ORIGIN)

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    let width = 0
    let height = 0
    let radius = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const rect = canvas.getBoundingClientRect()
      width = rect.width
      height = rect.height
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      radius = Math.min(width, height) / 2 - 2
    }

    const gold = (alpha) => `rgba(${GOLD[0]}, ${GOLD[1]}, ${GOLD[2]}, ${alpha})`

    const draw = (angle, t, tilt) => {
      const cx = width / 2
      const cy = height / 2
      /* Every point goes through the same pair of rotations. */
      const place = (p) => tiltBy(spin(p, angle), tilt)
      ctx.clearRect(0, 0, width, height)

      /* The sphere itself — a dark face so the gold reads against it. */
      const body = ctx.createRadialGradient(
        cx - radius * 0.35, cy - radius * 0.4, radius * 0.1,
        cx, cy, radius,
      )
      body.addColorStop(0, 'rgba(23, 48, 74, 0.95)')
      body.addColorStop(0.65, 'rgba(16, 36, 58, 0.97)')
      body.addColorStop(1, 'rgba(9, 20, 33, 1)')
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fillStyle = body
      ctx.fill()

      /* Graticule — this is what makes a dot sphere read as a globe. */
      ctx.lineWidth = 0.7
      for (let l = 0; l < lines.length; l += 1) {
        const line = lines[l]
        let drawing = false
        let depth = 0
        ctx.beginPath()
        for (let i = 0; i < line.length; i += 1) {
          const [x, y, z] = place(line[i])
          if (z <= 0.02) {
            if (drawing) {
              ctx.strokeStyle = gold(0.04 + depth * 0.1)
              ctx.stroke()
              ctx.beginPath()
              drawing = false
            }
            continue
          }
          const px = cx + x * radius
          const py = cy - y * radius
          depth = Math.max(depth, z)
          if (drawing) ctx.lineTo(px, py)
          else {
            ctx.moveTo(px, py)
            drawing = true
          }
        }
        if (drawing) {
          ctx.strokeStyle = gold(0.04 + depth * 0.1)
          ctx.stroke()
        }
      }

      /* The continents. Depth drives size and opacity; dots are grouped
         into buckets so each bucket is a single path and a single fill. */
      const buckets = Array.from({ length: DEPTH_BUCKETS }, () => [])
      for (let i = 0; i < dots.length; i += 1) {
        const [x, y, z] = place(dots[i])
        if (z <= 0.02) continue
        const b = Math.min(DEPTH_BUCKETS - 1, Math.floor(z * DEPTH_BUCKETS))
        buckets[b].push(cx + x * radius, cy - y * radius)
      }
      for (let b = 0; b < DEPTH_BUCKETS; b += 1) {
        const pts = buckets[b]
        if (!pts.length) continue
        const depth = (b + 0.5) / DEPTH_BUCKETS
        const r = (0.5 + depth * 1.25) * (radius / 260)
        ctx.beginPath()
        for (let i = 0; i < pts.length; i += 2) {
          ctx.moveTo(pts[i] + r, pts[i + 1])
          ctx.arc(pts[i], pts[i + 1], r, 0, Math.PI * 2)
        }
        ctx.fillStyle = gold(0.2 + depth * 0.68)
        ctx.fill()
      }

      /* Routes from India to each destination we advise on. */
      const o = place(origin)
      const oPoint = [cx + o[0] * radius, cy - o[1] * radius]
      markers.forEach((marker, i) => {
        const m = place(marker)
        if (m[2] <= 0.05 || o[2] <= 0.05) return
        const mPoint = [cx + m[0] * radius, cy - m[1] * radius]
        const midX = (oPoint[0] + mPoint[0]) / 2
        const midY = (oPoint[1] + mPoint[1]) / 2
        const lift = 1 + 0.35 * Math.hypot(mPoint[0] - oPoint[0], mPoint[1] - oPoint[1]) / radius
        const ctrl = [cx + (midX - cx) * lift, cy + (midY - cy) * lift]
        const strength = Math.min(m[2], o[2])

        ctx.beginPath()
        ctx.moveTo(oPoint[0], oPoint[1])
        ctx.quadraticCurveTo(ctrl[0], ctrl[1], mPoint[0], mPoint[1])
        ctx.strokeStyle = gold(0.16 + strength * 0.44)
        ctx.lineWidth = 1.1
        ctx.stroke()

        /* A pulse travelling the route, offset so they do not march in step. */
        const p = ((t * 0.18 + i * 0.37) % 1)
        const inv = 1 - p
        const bx = inv * inv * oPoint[0] + 2 * inv * p * ctrl[0] + p * p * mPoint[0]
        const by = inv * inv * oPoint[1] + 2 * inv * p * ctrl[1] + p * p * mPoint[1]
        ctx.beginPath()
        ctx.arc(bx, by, 1.6, 0, Math.PI * 2)
        ctx.fillStyle = gold(0.35 + strength * 0.65)
        ctx.fill()
      })

      /* Destination markers, drawn over the routes. */
      markers.forEach((marker) => {
        const [x, y, z] = place(marker)
        if (z <= 0.02) return
        const px = cx + x * radius
        const py = cy - y * radius
        ctx.beginPath()
        ctx.arc(px, py, 6.5, 0, Math.PI * 2)
        ctx.fillStyle = gold(0.08 + z * 0.16)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(px, py, 2.4, 0, Math.PI * 2)
        ctx.fillStyle = gold(0.55 + z * 0.45)
        ctx.fill()
      })

      /* Rim light along the limb. */
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.strokeStyle = gold(0.42)
      ctx.lineWidth = 1
      ctx.stroke()
    }

    /* ---- State the viewer can change ---------------------------- */
    let angle = 0
    let tilt = 0
    let fling = 0 // extra angular velocity from a flick, decays away
    let elapsed = 0
    let dragging = false

    let frame = 0
    let previous = 0
    let running = false

    const render = () => draw(angle, elapsed, tilt)

    const loop = (now) => {
      const dt = previous ? Math.min(0.05, (now - previous) / 1000) : 0
      previous = now
      elapsed += dt
      if (!dragging) {
        angle += (SPIN + fling) * dt
        /* Exponential decay, framerate independent. */
        fling *= Math.pow(0.12, dt)
        if (Math.abs(fling) < 0.001) fling = 0
      }
      render()
      frame = requestAnimationFrame(loop)
    }

    const startLoop = () => {
      if (running || reduced) return
      running = true
      previous = 0
      frame = requestAnimationFrame(loop)
    }
    const stopLoop = () => {
      running = false
      cancelAnimationFrame(frame)
    }

    /* ---- Drag to rotate ------------------------------------------
       Pointer events cover mouse, touch and pen with one path. The
       canvas sets touch-action: pan-y, so a vertical swipe still
       scrolls the page and only sideways movement reaches us — which
       is also why tilt is a mouse and keyboard affordance rather than
       a touch one. */
    let lastX = 0
    let lastY = 0
    let lastMove = 0

    const onPointerDown = (event) => {
      if (!event.isPrimary) return
      dragging = true
      fling = 0
      lastX = event.clientX
      lastY = event.clientY
      lastMove = event.timeStamp
      /* Capture keeps the drag alive past the edge of the canvas. It
         throws on a pointer id the browser does not know, which costs
         nothing to tolerate. */
      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        /* carry on without capture */
      }
      canvas.classList.add('is-grabbing')
    }

    const onPointerMove = (event) => {
      if (!dragging) return
      const dx = event.clientX - lastX
      const dy = event.clientY - lastY
      angle += dx * DRAG_PER_PX
      tilt = clamp(tilt - dy * DRAG_PER_PX, -MAX_TILT, MAX_TILT)

      const dt = (event.timeStamp - lastMove) / 1000
      if (dt > 0) fling = clamp((dx * DRAG_PER_PX) / dt, -MAX_FLING, MAX_FLING)

      lastX = event.clientX
      lastY = event.clientY
      lastMove = event.timeStamp
      if (!running) render() // reduced motion: no loop, so paint each move
    }

    const endDrag = (event) => {
      if (!dragging) return
      dragging = false
      try {
        canvas.releasePointerCapture(event.pointerId)
      } catch {
        /* nothing to release */
      }
      canvas.classList.remove('is-grabbing')
      /* A flick that ended a moment ago should not still carry speed. */
      if (event.timeStamp - lastMove > 120) fling = 0
      if (reduced) fling = 0
    }

    const onKeyDown = (event) => {
      const step = event.shiftKey ? KEY_STEP * 3 : KEY_STEP
      if (event.key === 'ArrowLeft') angle -= step
      else if (event.key === 'ArrowRight') angle += step
      else if (event.key === 'ArrowUp') tilt = clamp(tilt + step, -MAX_TILT, MAX_TILT)
      else if (event.key === 'ArrowDown') tilt = clamp(tilt - step, -MAX_TILT, MAX_TILT)
      else return
      event.preventDefault() // these keys scroll the page otherwise
      fling = 0
      if (!running) render()
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', endDrag)
    canvas.addEventListener('pointercancel', endDrag)
    canvas.addEventListener('keydown', onKeyDown)

    resize()
    render()

    const observer = new IntersectionObserver(
      ([entry]) => (entry.isIntersecting ? startLoop() : stopLoop()),
      { threshold: 0 },
    )
    observer.observe(canvas)

    const onResize = () => {
      resize()
      if (reduced || !running) render()
    }
    window.addEventListener('resize', onResize)

    return () => {
      observer.disconnect()
      stopLoop()
      window.removeEventListener('resize', onResize)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', endDrag)
      canvas.removeEventListener('pointercancel', endDrag)
      canvas.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <div className={`globe ${className}`.trim()}>
      <canvas
        ref={canvasRef}
        className="globe__canvas"
        role="img"
        tabIndex={0}
        aria-label={`A globe marking the ${destinations.length} countries we advise on, with routes drawn from India. Drag it, or use the arrow keys, to rotate.`}
      />
    </div>
  )
}
