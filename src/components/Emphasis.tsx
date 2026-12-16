// Keep a headline together for translation. A pair of asterisks marks the
// emphasized words and the surrounding text can move in either direction.
export function Emphasis({ text }: { text: string }) {
  const [start, emphasis, end] = text.split('*')
  return (
    <>
      {start}
      {emphasis && <em>{emphasis}</em>}
      {end}
    </>
  )
}
