import { useLayoutEffect, useRef } from 'react'

interface Props {
  source: HTMLCanvasElement
  x: number
  y: number
  area?: boolean
}
export function SampleLoupe({ source, x, y, area = false }: Props) {
  const radius = area ? Math.max(8, Math.round(Math.min(source.width, source.height) * 0.042)) : 8
  const size = radius * 2 + 1
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, size, size)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(
      source,
      radius - Math.round(x * (source.width - 1)),
      radius - Math.round(y * (source.height - 1)),
    )
  }, [x, y, source, radius, size])
  return (
    <span
      className="sample-loupe"
      aria-hidden="true"
      data-area={area}
      data-right={x < 0.5}
      data-bottom={y < 0.35}
    >
      <canvas ref={ref} width={size} height={size} />
    </span>
  )
}
