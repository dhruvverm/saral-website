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
const SPIN = 0.035 // radians per second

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

const spin = ([x, y, z], angle) => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [x * c - z * s, y, x * s + z * c]
}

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

    const draw = (angle, t) => {
      const cx = width / 2
      const cy = height / 2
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
          const [x, y, z] = spin(line[i], angle)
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
        const [x, y, z] = spin(dots[i], angle)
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
      const o = spin(origin, angle)
      const oPoint = [cx + o[0] * radius, cy - o[1] * radius]
      markers.forEach((marker, i) => {
        const m = spin(marker, angle)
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
        const [x, y, z] = spin(marker, angle)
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

    let frame = 0
    let start = 0
    let running = false

    const loop = (now) => {
      if (!start) start = now
      const t = (now - start) / 1000
      draw(t * SPIN, t)
      frame = requestAnimationFrame(loop)
    }

    const startLoop = () => {
      if (running || reduced) return
      running = true
      frame = requestAnimationFrame(loop)
    }
    const stopLoop = () => {
      running = false
      cancelAnimationFrame(frame)
    }

    resize()
    draw(0, 0)

    const observer = new IntersectionObserver(
      ([entry]) => (entry.isIntersecting ? startLoop() : stopLoop()),
      { threshold: 0 },
    )
    observer.observe(canvas)

    const onResize = () => {
      resize()
      if (reduced || !running) draw(0, 0)
    }
    window.addEventListener('resize', onResize)

    return () => {
      observer.disconnect()
      stopLoop()
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <div className={`globe ${className}`.trim()}>
      <canvas
        ref={canvasRef}
        className="globe__canvas"
        role="img"
        aria-label={`A slowly rotating globe marking the ${destinations.length} countries we advise on, with routes drawn from India`}
      />
    </div>
  )
}
