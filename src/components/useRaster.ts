import { useEffect, useEffectEvent, useState } from 'react'
import { loadPhoto } from '../storage/photo'

export function useRaster(file: Blob, onError: (message: string) => void) {
  const [source, setSource] = useState<HTMLCanvasElement | null>(null)
  const reject = useEffectEvent(onError)
  useEffect(() => {
    let live = true
    let raster: HTMLCanvasElement | undefined
    loadPhoto(file)
      .then((result) => {
        if (!live) {
          result.width = result.height = 0
          return
        }
        raster = result
        setSource(result)
      })
      .catch((e) => {
        if (live) reject(e.message)
      })
    return () => {
      live = false
      if (raster) raster.width = raster.height = 0
    }
  }, [file])

  return source
}
