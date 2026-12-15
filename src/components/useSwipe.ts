import { type MouseEvent, type PointerEvent, useRef } from 'react'

interface Gesture {
  pointer: number
  x: number
  y: number
  time: number
  moved: boolean
}

// Keep high-frequency pointer events out of React renders. Native vertical
// scrolling and pinch zoom are preserved by touch-action on the carousel.
export function useSwipe(turn: (direction: -1 | 1) => void, enabled = true) {
  const start = useRef<Gesture | null>(null)
  const blockClick = useRef(false)

  function stop(el: HTMLElement) {
    start.current = null
    el.removeAttribute('data-dragging')
    el.style.removeProperty('--drag')
  }

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      blockClick.current = false
      if (
        event.button !== 0 ||
        !event.isPrimary ||
        (event.target as HTMLElement).closest('[data-fixed]')
      )
        return
      start.current = {
        pointer: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        time: event.timeStamp,
        moved: false,
      }
      const target = event.target as Element
      target.setPointerCapture(event.pointerId)
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const gesture = start.current
      if (!gesture || gesture.pointer !== event.pointerId) return
      const dx = event.clientX - gesture.x
      const dy = event.clientY - gesture.y
      if (!gesture.moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        blockClick.current = true
        return stop(event.currentTarget)
      }
      if (!gesture.moved && Math.abs(dx) < 6) return
      blockClick.current = true
      if (!enabled) return stop(event.currentTarget)
      gesture.moved = true
      event.currentTarget.dataset.dragging = 'true'
      const max = event.currentTarget.clientWidth * 0.38
      event.currentTarget.style.setProperty(
        '--drag',
        `${Math.max(-max, Math.min(max, dx * 0.82))}px`,
      )
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const gesture = start.current
      if (!gesture || gesture.pointer !== event.pointerId) return
      const dx = event.clientX - gesture.x
      const speed = Math.abs(dx) / Math.max(1, event.timeStamp - gesture.time)
      stop(event.currentTarget)
      if (gesture.moved && (Math.abs(dx) >= 38 || (Math.abs(dx) > 16 && speed > 0.4)))
        turn(dx > 0 ? -1 : 1)
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      blockClick.current = true
      stop(event.currentTarget)
    },
    onLostPointerCapture(event: PointerEvent<HTMLElement>) {
      if (event.pointerId === start.current?.pointer) stop(event.currentTarget)
    },
    onClickCapture(event: MouseEvent<HTMLElement>) {
      if (blockClick.current && event.detail !== 0) {
        event.preventDefault()
        event.stopPropagation()
        blockClick.current = false
      }
    },
  }
}
