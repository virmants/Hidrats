/**
 * Image preparation for reading nutrition tables.
 *
 * Pure functions on grey-scale pixel arrays, so the same code runs in the phone's browser
 * (pixels from a canvas) and in the tests (pixels from a file). Nothing here uses the
 * network: photos never leave the phone.
 *
 * Why this exists: nutrition tables are printed with ruled lines, on curved and glossy
 * packaging, in uneven light. Tesseract reads plain text well but gets confused by the lines
 * and by shadows, so we (1) even out the lighting, (2) turn the picture into black and white,
 * and (3) erase long straight lines before reading.
 */

export interface Gray {
  /** One byte per pixel, 0 = black, 255 = white. */
  data: Uint8ClampedArray
  width: number
  height: number
}

export function toGray(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): Gray {
  const data = new Uint8ClampedArray(width * height)
  for (let i = 0, p = 0; i < data.length; i++, p += 4) {
    // Rec. 601 luma
    data[i] = (rgba[p] * 299 + rgba[p + 1] * 587 + rgba[p + 2] * 114) / 1000
  }
  return { data, width, height }
}

/** Bilinear resize. Tesseract reads best when letters are about 25–35 px tall. */
export function resizeGray(src: Gray, targetWidth: number): Gray {
  if (targetWidth === src.width) return src
  const scale = targetWidth / src.width
  const width = targetWidth
  const height = Math.max(1, Math.round(src.height * scale))
  const data = new Uint8ClampedArray(width * height)
  for (let y = 0; y < height; y++) {
    const sy = Math.min(src.height - 1, Math.max(0, (y + 0.5) / scale - 0.5))
    const y0 = Math.floor(sy)
    const y1 = Math.min(src.height - 1, y0 + 1)
    const fy = sy - y0
    for (let x = 0; x < width; x++) {
      const sx = Math.min(src.width - 1, Math.max(0, (x + 0.5) / scale - 0.5))
      const x0 = Math.floor(sx)
      const x1 = Math.min(src.width - 1, x0 + 1)
      const fx = sx - x0
      const top = src.data[y0 * src.width + x0] * (1 - fx) + src.data[y0 * src.width + x1] * fx
      const bottom = src.data[y1 * src.width + x0] * (1 - fx) + src.data[y1 * src.width + x1] * fx
      data[y * width + x] = top * (1 - fy) + bottom * fy
    }
  }
  return { data, width, height }
}

/**
 * Local (adaptive) threshold: a pixel is "ink" when it is clearly darker than the average of
 * its neighbourhood. This copes with shadows and glare, which a single global cut-off cannot.
 * Output: 0 = ink, 255 = paper.
 */
export function adaptiveThreshold(src: Gray, windowFraction = 0.06, darker = 0.1): Gray {
  const { width, height } = src
  const radius = Math.max(8, Math.round(width * windowFraction))

  // Integral image for fast window sums.
  const integral = new Float64Array((width + 1) * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += src.data[y * width + x]
      integral[(y + 1) * (width + 1) + (x + 1)] = integral[y * (width + 1) + (x + 1)] + row
    }
  }

  const out = new Uint8ClampedArray(width * height)
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      const sum =
        integral[y1 * (width + 1) + x1] -
        integral[y0 * (width + 1) + x1] -
        integral[y1 * (width + 1) + x0] +
        integral[y0 * (width + 1) + x0]
      const mean = sum / ((x1 - x0) * (y1 - y0))
      out[y * width + x] = src.data[y * width + x] < mean * (1 - darker) ? 0 : 255
    }
  }
  return { data: out, width, height }
}

/**
 * Erase long, thin, straight ink runs (the table's ruled lines), in both directions.
 * A run may have small gaps (`gap`) so a slightly worn or tilted line still counts.
 * Letters never form runs this long, so text is left alone.
 */
export function removeRules(bin: Gray, minLengthFraction = 0.09, gap = 2): Gray {
  const { width, height } = bin
  const data = new Uint8ClampedArray(bin.data)
  const erase = new Uint8Array(width * height)

  const scan = (count: number, length: number, minLength: number, at: (i: number, j: number) => number) => {
    for (let i = 0; i < count; i++) {
      let start = -1
      let last = -1
      for (let j = 0; j <= length; j++) {
        const ink = j < length && bin.data[at(i, j)] === 0
        if (ink) {
          if (start < 0) start = j
          last = j
        } else if (start >= 0 && (j === length || j - last > gap)) {
          if (last - start + 1 >= minLength) for (let k = start; k <= last; k++) erase[at(i, k)] = 1
          start = -1
        }
      }
    }
  }
  scan(height, width, Math.max(30, Math.round(width * minLengthFraction)), (y, x) => y * width + x)
  scan(width, height, Math.max(30, Math.round(height * minLengthFraction)), (x, y) => y * width + x)

  // Rules are a few pixels thick and anti-aliased: widen the erased area by one pixel.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (erase[y * width + x]) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy
            const xx = x + dx
            if (yy >= 0 && yy < height && xx >= 0 && xx < width) data[yy * width + xx] = 255
          }
        }
      }
    }
  }
  return { data, width, height }
}

export interface Prepared {
  /** Black and white, ruled lines removed: used to find words and clusters of ink. */
  binary: Gray
  /** Evenly lit greyscale: used to read single cells, because it keeps letter shapes smooth. */
  gray: Gray
}

/** The whole recipe: grey, size, even out the light, black and white, no ruled lines. */
export function prepareForOcr(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  targetWidth = 1600,
): Prepared {
  const resized = resizeGray(toGray(rgba, width, height), targetWidth)
  const thresholded = adaptiveThreshold(resized)
  const binary = removeRules(thresholded)
  // Pixels that were ink but are now wiped = the ruled lines.
  const rules: Gray = {
    width: binary.width,
    height: binary.height,
    data: thresholded.data.map((v, k) => (v === 0 && binary.data[k] === 255 ? 255 : 0)),
  }
  return { binary, gray: flatten(resized, rules) }
}

/** Cut a rectangle out of an image, add a white margin, and enlarge it for reading one cell. */
export function cropForReading(
  src: Gray,
  box: { x0: number; y0: number; x1: number; y1: number },
  scale = 2,
  margin = 24,
): Gray {
  const x0 = Math.max(0, Math.floor(box.x0))
  const y0 = Math.max(0, Math.floor(box.y0))
  const x1 = Math.min(src.width, Math.ceil(box.x1))
  const y1 = Math.min(src.height, Math.ceil(box.y1))
  const w = Math.max(1, x1 - x0)
  const h = Math.max(1, y1 - y0)
  const cut = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) cut[y * w + x] = src.data[(y0 + y) * src.width + (x0 + x)]
  }
  const big = resizeGray({ data: cut, width: w, height: h }, Math.max(1, Math.round(w * scale)))

  const width = big.width + margin * 2
  const height = big.height + margin * 2
  const data = new Uint8ClampedArray(width * height).fill(255)
  for (let y = 0; y < big.height; y++) {
    data.set(big.data.subarray(y * big.width, (y + 1) * big.width), (y + margin) * width + margin)
  }
  return { data, width, height }
}

/* ---------- Greyscale for reading single cells ---------- */

/**
 * Even out the lighting without turning the picture black and white. Each pixel is divided by
 * the average of its surroundings, so shadows and glare disappear but the letter shapes stay
 * smooth. `rules` (pixels to wipe, from the rule remover) are set to paper white.
 */
export function flatten(src: Gray, rules?: Gray, windowFraction = 0.06): Gray {
  const { width, height } = src
  const radius = Math.max(8, Math.round(width * windowFraction))
  const integral = new Float64Array((width + 1) * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += src.data[y * width + x]
      integral[(y + 1) * (width + 1) + (x + 1)] = integral[y * (width + 1) + (x + 1)] + row
    }
  }
  const out = new Uint8ClampedArray(width * height)
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      const sum =
        integral[y1 * (width + 1) + x1] - integral[y0 * (width + 1) + x1] -
        integral[y1 * (width + 1) + x0] + integral[y0 * (width + 1) + x0]
      const mean = Math.max(1, sum / ((x1 - x0) * (y1 - y0)))
      // The mean includes the ink, so paper comes out a little above 1.0. Map 1.1 -> white.
      out[y * width + x] = Math.min(255, (src.data[y * width + x] / mean) * (255 / 1.1))
    }
  }
  if (rules) {
    for (let i = 0; i < out.length; i++) if (rules.data[i] === 255) out[i] = 255
  }
  return { data: out, width, height }
}

/* ---------- Finding the ink around a number ---------- */

export interface Cluster {
  x0: number
  y0: number
  x1: number
  y1: number
  /** Number of ink pixels. */
  ink: number
}

/**
 * Groups the ink in a window into clusters of neighbouring marks: letters that sit within
 * `gap` pixels of each other (horizontally) end up in one cluster, so "48 g" is one cluster
 * while a number in the next column is another. `binary`: 0 = ink.
 */
export function inkClusters(
  binary: Gray,
  window: { x0: number; y0: number; x1: number; y1: number },
  gap: number,
  minInk = 25,
  /** Typical text height. When given, ink pieces that are far taller or longer than text and very thin
   *  (leftovers of curved table lines) are ignored. */
  lineHeight?: number,
): Cluster[] {
  const x0 = Math.max(0, Math.floor(window.x0))
  const y0 = Math.max(0, Math.floor(window.y0))
  const x1 = Math.min(binary.width, Math.ceil(window.x1))
  const y1 = Math.min(binary.height, Math.ceil(window.y1))
  const w = x1 - x0
  const h = y1 - y0
  if (w <= 0 || h <= 0) return []

  // Leftover pieces of table lines: ignore ink pieces that are long and thin.
  const ignored = new Uint8Array(w * h)
  if (lineHeight) {
    const seen = new Uint8Array(w * h)
    const queue: number[] = []
    for (let start = 0; start < w * h; start++) {
      if (seen[start] || binary.data[(y0 + Math.floor(start / w)) * binary.width + (x0 + (start % w))] !== 0) continue
      const piece: number[] = []
      let minX = w, maxX = 0, minY = h, maxY = 0
      queue.push(start)
      seen[start] = 1
      while (queue.length > 0) {
        const q = queue.pop()!
        piece.push(q)
        const qx = q % w
        const qy = (q - qx) / w
        if (qx < minX) minX = qx
        if (qx > maxX) maxX = qx
        if (qy < minY) minY = qy
        if (qy > maxY) maxY = qy
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = qx + dx
            const ny = qy + dy
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
            const n = ny * w + nx
            if (!seen[n] && binary.data[(y0 + ny) * binary.width + (x0 + nx)] === 0) {
              seen[n] = 1
              queue.push(n)
            }
          }
        }
      }
      const bw = maxX - minX + 1
      const bh = maxY - minY + 1
      const tallThin = bh > lineHeight * 1.4 && bw < bh / 3
      const longThin = bw > lineHeight * 2.5 && bh < bw / 3
      // A net of table lines is big but mostly empty; letters and digits are solid.
      const sparse = bw * bh > (lineHeight * 0.8) ** 2 && piece.length / (bw * bh) < 0.14
      if (tallThin || longThin || sparse) for (const q of piece) ignored[q] = 1
    }
  }
  const isInk = (px: number, py: number) =>
    binary.data[(y0 + py) * binary.width + (x0 + px)] === 0 && !ignored[py * w + px]

  // Smear ink sideways by `gap`, find connected pieces, then measure the real ink inside each.
  const smeared = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    let lastInk = -Infinity
    for (let x = 0; x < w; x++) {
      if (isInk(x, y)) lastInk = x
      if (x - lastInk <= gap) smeared[y * w + x] = 1
    }
    lastInk = Infinity
    for (let x = w - 1; x >= 0; x--) {
      if (isInk(x, y)) lastInk = x
      if (lastInk - x <= gap) smeared[y * w + x] = 1
    }
  }

  const label = new Int32Array(w * h)
  const clusters: Cluster[] = []
  const stack: number[] = []
  for (let start = 0; start < smeared.length; start++) {
    if (!smeared[start] || label[start]) continue
    const id = clusters.length + 1
    const c: Cluster = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, ink: 0 }
    stack.push(start)
    label[start] = id
    while (stack.length > 0) {
      const p = stack.pop()!
      const px = p % w
      const py = (p - px) / w
      if (isInk(px, py)) {
        c.ink++
        if (px < c.x0) c.x0 = px
        if (px > c.x1) c.x1 = px
        if (py < c.y0) c.y0 = py
        if (py > c.y1) c.y1 = py
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = px + dx
        const ny = py + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const n = ny * w + nx
        if (smeared[n] && !label[n]) {
          label[n] = id
          stack.push(n)
        }
      }
    }
    clusters.push(c)
  }
  return clusters
    .filter((c) => c.ink >= minInk && c.x1 >= c.x0)
    .map((c) => ({ x0: c.x0 + x0, y0: c.y0 + y0, x1: c.x1 + x0 + 1, y1: c.y1 + y0 + 1, ink: c.ink }))
}

/**
 * Cut the unit off the end of a number cell ("48 g" -> "48"). The engine often reads the letter
 * "g" as a digit ("489"), which would silently change the value.
 * A carbohydrate cell ends in "g", the only letter that hangs below the line of the digits
 * (it has a descender). If the last group of ink does not hang below the rest, it is not a "g"
 * and nothing is cut.
 */
export function splitTrailingUnit(
  binary: Gray,
  cluster: Cluster,
  lineHeight: number,
): { main: Cluster; hadUnit: boolean } {
  const width = cluster.x1 - cluster.x0
  const columnInk = new Uint8Array(width)
  for (let x = 0; x < width; x++) {
    for (let y = cluster.y0; y < cluster.y1; y++) {
      if (binary.data[y * binary.width + cluster.x0 + x] === 0) {
        columnInk[x] = 1
        break
      }
    }
  }

  // Groups of ink columns separated by gaps of empty columns.
  const minGap = Math.max(3, Math.round(lineHeight * 0.08))
  const groups: { x0: number; x1: number }[] = []
  let start = -1
  let blank = 0
  for (let x = 0; x <= width; x++) {
    if (x < width && columnInk[x]) {
      if (start < 0) start = x
      blank = 0
    } else if (start >= 0) {
      blank++
      if (x === width || blank >= minGap) {
        groups.push({ x0: start, x1: x - blank + 1 })
        start = -1
      }
    }
  }
  if (groups.length < 2) return { main: cluster, hadUnit: false }

  const last = groups[groups.length - 1]
  const rest = groups.slice(0, -1)
  const bottomOf = (g: { x0: number; x1: number }, from: number, to: number) => {
    let bottom = from
    for (let y = from; y < to; y++) {
      for (let x = g.x0; x < g.x1; x++) {
        if (binary.data[y * binary.width + cluster.x0 + x] === 0) {
          bottom = y
          break
        }
      }
    }
    return bottom
  }
  const mainBottom = Math.max(...rest.map((g) => bottomOf(g, cluster.y0, cluster.y1)))
  const mainHeight = Math.max(1, mainBottom - cluster.y0)
  const lastBottom = bottomOf(last, cluster.y0, cluster.y1)
  const hangsBelow = lastBottom > mainBottom + mainHeight * 0.08
  const unitSized = last.x1 - last.x0 <= lineHeight * 1.6
  if (!hangsBelow || !unitSized) return { main: cluster, hadUnit: false }

  const mainEnd = rest[rest.length - 1].x1
  return { main: { ...cluster, x1: cluster.x0 + mainEnd }, hadUnit: true }
}
