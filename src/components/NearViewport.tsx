import { type ReactNode, useEffect, useRef, useState } from 'react'

// Share an observer per scrolling area. A native lazy image alone would still
// read every Blob from IndexedDB and keep each object URL alive.
const observers = new WeakMap<Element, IntersectionObserver>()
const listeners = new WeakMap<Element, (near: boolean) => void>()

function observerFor(root: Element) {
  let observer = observers.get(root)
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting)
      },
      { root, rootMargin: '440px 0px' },
    )
    observers.set(root, observer)
  }
  return observer
}

export function NearViewport({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = frame.current
    const root = element?.closest('dialog, main')
    if (!element || !root || !('IntersectionObserver' in window)) {
      setNear(true)
      return
    }
    const observer = observerFor(root)
    listeners.set(element, setNear)
    observer.observe(element)
    return () => {
      observer.unobserve(element)
      listeners.delete(element)
    }
  }, [])
  return (
    <span ref={frame} className="photo-frame">
      {near && children}
    </span>
  )
}
