import { describe, expect, it } from 'vitest'
import { CategoryIconPicker } from '../category/CategoryIconPicker'
import { IconPicker } from './IconPicker'

describe('CategoryIconPicker', () => {
  it('re-exports the shared IconPicker', () => {
    expect(CategoryIconPicker).toBe(IconPicker)
  })
})
