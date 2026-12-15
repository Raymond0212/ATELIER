import { type PointerEvent, useRef, useState } from 'react'
import { fullView, type Point, projectPoint, reposition, type View } from '../domain/maskView'

type Pointer = PointerEvent<HTMLButtonElement>
interface Options {
  onPaint: (phase: 'begin' | 'continue' | 'end' | 'hover', p: Point) => void
  onCancel: () => void
}
interface Track {
  points: Map<number, Point>
  gesture: 'paint' | 'pan' | 'pinch' | 'wait'
  start: View
  center: Point
  distance: number
}
const middle = { x: 0.5, y: 0.5 }
function touch(event: Pointer) {
  const bounds = event.currentTarget.getBoundingClientRect()
  return {
    x: (event.clientX - bounds.left) / bounds.width,
    y: (event.clientY - bounds.top) / bounds.height,
  }
}
function pair(points: Map<number, Point>, bounds: DOMRect) {
  const [a, b] = points.values()
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot((a.x - b.x) * bounds.width, (a.y - b.y) * bounds.height)),
  }
}

export function useMaskView({ onPaint, onCancel }: Options) {
  const [view, show] = useState(fullView)
  const [moving, setMoving] = useState(false)
  const track = useRef<Track>({
    points: new Map(),
    gesture: 'wait',
    start: fullView,
    center: middle,
    distance: 1,
  })
  const zoomed = view.zoom > 1
  function zoom() {
    show(zoomed ? fullView : reposition(fullView, middle, middle, 3))
    setMoving(!zoomed)
  }
  function pan(dx: number, dy: number) {
    show((prev) => reposition(prev, middle, { x: 0.5 - dx, y: 0.5 - dy }))
  }
  function down(event: Pointer) {
    if (event.button !== 0) return
    const t = track.current
    if (t.points.size >= 2) return
    const pos = touch(event)
    event.currentTarget.setPointerCapture(event.pointerId)
    t.points.set(event.pointerId, pos)
    t.start = view
    if (t.points.size === 2) {
      // A second finger turns a pending brush mark into a navigation
      // gesture. Discard the mark and wait for both fingers to lift.
      if (t.gesture === 'paint') onCancel()
      const initial = pair(t.points, event.currentTarget.getBoundingClientRect())
      t.center = initial.center
      t.distance = initial.distance
      t.gesture = 'pinch'
    } else if (moving) {
      t.gesture = 'pan'
      t.center = pos
    } else {
      t.gesture = 'paint'
      onPaint('begin', projectPoint(view, pos))
    }
  }
  function move(event: Pointer) {
    const t = track.current
    if (!t.points.has(event.pointerId)) {
      if (!t.points.size && !moving && event.isPrimary)
        onPaint('hover', projectPoint(view, touch(event)))
      return
    }
    const pos = touch(event)
    t.points.set(event.pointerId, pos)
    switch (t.gesture) {
      case 'pinch': {
        const current = pair(t.points, event.currentTarget.getBoundingClientRect())
        const next = reposition(
          t.start,
          t.center,
          current.center,
          (t.start.zoom * current.distance) / t.distance,
        )
        show(next)
        if (next.zoom === 1) setMoving(false)
        break
      }
      case 'pan':
        show(reposition(t.start, t.center, pos))
        break
      case 'paint':
        onPaint('continue', projectPoint(t.start, pos))
        break
    }
  }
  function up(event: Pointer) {
    const t = track.current
    if (!t.points.delete(event.pointerId)) return
    if (t.gesture === 'paint') {
      if (event.type === 'pointerup') onPaint('end', projectPoint(t.start, touch(event)))
      else onCancel()
    }
    t.gesture = 'wait'
  }
  return {
    moving,
    setMoving,
    zoomed,
    zoom,
    pan,
    view,
    handlers: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: up,
      onPointerCancel: up,
      onLostPointerCapture: up,
    },
    transform: `scale(${view.zoom}) translate(${-100 * view.x}%,${-100 * view.y}%)`,
  }
}
