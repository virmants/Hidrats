import { describe, expect, it } from 'vitest'
import { adaptiveThreshold, inkClusters, removeRules, splitTrailingUnit, type Gray } from './prepare'

/** Draw rectangles of ink (0) on white (255). */
function picture(width: number, height: number, ink: [number, number, number, number][]): Gray {
  const data = new Uint8ClampedArray(width * height).fill(255)
  for (const [x0, y0, x1, y1] of ink) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[y * width + x] = 0
  }
  return { data, width, height }
}

describe('removing the ruled lines of a table', () => {
  it('erases long straight lines and leaves text-sized marks alone', () => {
    const pic = picture(400, 300, [
      [0, 100, 400, 103], // a long horizontal rule
      [200, 0, 203, 300], // a long vertical rule
      [50, 150, 62, 170], // a digit-sized mark
    ])
    const clean = removeRules(pic)
    expect(clean.data[101 * 400 + 10]).toBe(255) // rule gone
    expect(clean.data[10 * 400 + 201]).toBe(255)
    expect(clean.data[160 * 400 + 55]).toBe(0) // the mark is still there
  })
})

describe('finding the ink around a number', () => {
  it('groups letters that sit close together and keeps other columns apart', () => {
    // "48" (two digits), a small gap, "g"; much further right: another cell
    const pic = picture(500, 100, [
      [20, 20, 32, 60], [36, 20, 48, 60], // 4 8
      [60, 30, 72, 70], //                  g (hangs lower)
      [300, 20, 312, 60], //                other column
    ])
    const found = inkClusters(pic, { x0: 0, y0: 0, x1: 500, y1: 100 }, 15, 10)
    expect(found).toHaveLength(2)
    expect(found[0].x0).toBe(20)
    expect(found[0].x1).toBe(72)
  })

  it('ignores a thin net of leftover table lines', () => {
    const lines: [number, number, number, number][] = [
      [10, 10, 190, 12], [10, 90, 190, 92], [10, 10, 12, 92], [188, 10, 190, 92], // a thin frame
      [60, 30, 72, 70], // a digit inside
    ]
    const pic = picture(200, 100, lines)
    const found = inkClusters(pic, { x0: 0, y0: 0, x1: 200, y1: 100 }, 5, 10, 40)
    expect(found).toHaveLength(1)
    expect(found[0].x0).toBe(60)
  })
})

describe('cutting the unit off a number', () => {
  it('removes a "g" that hangs below the digits', () => {
    const pic = picture(200, 100, [
      [20, 20, 32, 60], [36, 20, 48, 60], // 4 8, baseline at y=60
      [60, 35, 72, 75], //                   g reaching below the baseline
    ])
    const cluster = { x0: 20, y0: 20, x1: 72, y1: 75, ink: 1 }
    const { main, hadUnit } = splitTrailingUnit(pic, cluster, 40)
    expect(hadUnit).toBe(true)
    expect(main.x1).toBe(48)
  })

  it('does not cut a last digit that does not hang below the others', () => {
    const pic = picture(200, 100, [
      [20, 20, 32, 60], [36, 20, 48, 60], [60, 20, 72, 60], // 4 8 2: "4,82" must not become "4,8"
    ])
    const cluster = { x0: 20, y0: 20, x1: 72, y1: 60, ink: 1 }
    const { main, hadUnit } = splitTrailingUnit(pic, cluster, 40)
    expect(hadUnit).toBe(false)
    expect(main.x1).toBe(72)
  })
})

describe('turning a photo into ink and paper', () => {
  it('copes with a shadow across the page', () => {
    const width = 200
    const height = 60
    const data = new Uint8ClampedArray(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) data[y * width + x] = 90 + x // paper gets lighter to the right
    }
    for (const x0 of [30, 150]) for (let y = 20; y < 40; y++) for (let x = x0; x < x0 + 6; x++) data[y * width + x] -= 60
    const out = adaptiveThreshold({ data, width, height }, 0.1)
    expect(out.data[30 * width + 32]).toBe(0) // dark letter in the dark half
    expect(out.data[30 * width + 152]).toBe(0) // dark letter in the light half
    expect(out.data[5 * width + 100]).toBe(255) // paper
  })
})
