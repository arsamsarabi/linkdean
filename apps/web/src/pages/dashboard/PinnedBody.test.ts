import { describe, expect, it } from 'vitest'
import { pinSortIndexes } from './PinnedBody'

describe('pinSortIndexes', () => {
  it('maps a drag between two pins to from/to indexes', () => {
    expect(pinSortIndexes(['a', 'b', 'c'], 'a', 'c')).toEqual({ from: 0, to: 2 })
    expect(pinSortIndexes(['a', 'b', 'c'], 'c', 'a')).toEqual({ from: 2, to: 0 })
  })

  it('ignores no-ops and unknown ids', () => {
    expect(pinSortIndexes(['a', 'b'], 'a', 'a')).toBeNull()
    expect(pinSortIndexes(['a', 'b'], 'a', undefined)).toBeNull()
    expect(pinSortIndexes(['a', 'b'], 'x', 'b')).toBeNull()
  })
})
