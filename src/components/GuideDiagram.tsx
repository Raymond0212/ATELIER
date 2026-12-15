import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { exampleColors } from '../domain/guides'
import { type Finding, findingSamples, type Lesson } from '../domain/harmony'
import { titleCase } from '../domain/labels'
import { type Shade, shadeOf, wheel } from '../domain/wheel'

function point(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180
  return { x: 72 + radius * Math.sin(radians), y: 72 - radius * Math.cos(radians) }
}
function at(angle: number, radius: number) {
  const { x, y } = point(angle, radius)
  return `${x},${y}`
}
function segment(angle: number) {
  return (
    'M' +
    at(angle - 14, 70) +
    ' A70 70 0 0 1 ' +
    at(angle + 14, 70) +
    ' L' +
    at(angle + 14, 51) +
    ' A51 51 0 0 0 ' +
    at(angle - 14, 51) +
    ' Z'
  )
}

function Wheel({ shades }: { shades: Shade[] }) {
  const colored = shades.filter((shade) => shade.angle !== null)
  const points = colored.map((shade) => at(shade.angle ?? 0, 39))
  const destinations = new Set(colored.map((shade) => Math.round((shade.angle ?? 0) / 30) % 12))
  return (
    <svg
      className="wheel"
      viewBox="0 0 144 144"
      role="img"
      aria-label={`Color wheel showing ${colored.map((shade) => shade.name).join(', ')}`}
    >
      <title>Hue positions on the artist’s wheel</title>
      {wheel.map((stop, i) => (
        <path
          key={stop.name}
          d={segment(i * 30)}
          fill={stop.hex}
          opacity={destinations.has(i) ? 1 : 0.42}
        />
      ))}
      <polygon points={points.join(' ')} stroke="currentColor" strokeWidth="1.35" fill="none" />
      {colored.map(({ angle, hex }) => {
        const { x, y } = point(angle ?? 0, 39)
        return (
          <g key={hex}>
            <circle cx={x} cy={y} r="7.3" fill={hex} stroke="white" strokeWidth="2" />
            <circle cx={x} cy={y} r="8" fill="none" stroke="currentColor" strokeWidth=".9" />
          </g>
        )
      })}
    </svg>
  )
}

function ValueStudy({ shades }: { shades: Shade[] }) {
  const colors = [...shades].sort((a, b) => a.l - b.l)
  return (
    <svg
      className="wheel"
      viewBox="0 0 144 144"
      role="img"
      aria-label={`Dark to light, ${colors.map((shade) => shade.name).join(', ')}`}
    >
      <title>Swatches from dark to light</title>
      {colors.map(({ hex }, i) => {
        const size = 69 - i * (33 / (colors.length - 1))
        return (
          <circle
            key={hex + (i === 0 ? 'outer' : 'inner')}
            cx="72"
            cy={72 + 69 - size}
            r={size}
            fill={hex}
            stroke="var(--tile)"
            strokeWidth="2"
          />
        )
      })}
    </svg>
  )
}
function Echo({ shades }: { shades: Shade[] }) {
  return (
    <svg
      className="wheel"
      viewBox="0 0 144 144"
      role="img"
      aria-label="Repeating the smaller accent on a larger piece"
    >
      <title>Repeated accent</title>
      <path d="M2 72 A70 70 0 0 1 70 2 V142 A70 70 0 0 1 2 72" fill="#dedcd6" />
      <path d="M74 2 A70 70 0 0 1 74 142Z" fill={shades[1].hex} />
      <path d="M15 57 H70 V66 H15ZM15 73 H70 V82 H15Z" fill={shades[0].hex} />
    </svg>
  )
}

export function GuideDiagram({
  kind,
  finding,
  base,
}: {
  kind: Lesson
  finding?: Finding
  base?: Shade
}) {
  const [choice, choose] = useState<number>()
  const origin = choice ?? (base?.angle != null ? Math.round(base.angle / 30) % 12 : 8)
  const shades = finding
    ? findingSamples(finding).map((sample) => sample.shade)
    : exampleColors(kind, origin).map(shadeOf)
  const names = shades.map((shade) => titleCase(shade.name))
  return (
    <div className="color-study">
      {kind === 'echo' ? (
        <Echo shades={finding?.second.accent ? [...shades].reverse() : shades} />
      ) : kind === 'neutral' || kind === 'tonal' || kind === 'contrast' ? (
        <ValueStudy shades={shades} />
      ) : (
        <Wheel shades={shades} />
      )}
      <div className="study-key">
        {finding ? (
          <span className="eyebrow">Your colors</span>
        ) : (
          <label className="picker-link eyebrow" data-fixed>
            Example · {wheel[origin].name}
            <ChevronDown size={14} />
            <select
              aria-label="Example hue"
              value={origin}
              onChange={(e) => choose(Number(e.currentTarget.value))}
            >
              {wheel.map((stop, i) => (
                <option key={stop.name} value={i}>
                  {stop.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div
          className="swatches"
          role="img"
          aria-label={`Color palette ${shades.map((shade) => shade.hex).join(', ')}`}
        >
          {shades.map((shade, i) => (
            <span
              key={`${shade.hex}-${i === 0 ? 'first' : 'next'}`}
              title={shade.hex}
              style={{ backgroundColor: shade.hex }}
            />
          ))}
        </div>
        <span className="study-names">{names.join(' · ')}</span>
      </div>
    </div>
  )
}
