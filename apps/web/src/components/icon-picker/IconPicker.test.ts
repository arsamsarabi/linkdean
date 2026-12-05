import { createElement } from 'react'
import { MantineProvider } from '@mantine/core'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CategoryIconPicker } from '../category/CategoryIconPicker'
import { IconPicker } from './IconPicker'

// jsdom has no ResizeObserver; Mantine's ScrollArea needs one.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
)

afterEach(cleanup)

describe('CategoryIconPicker', () => {
  it('re-exports the shared IconPicker', () => {
    expect(CategoryIconPicker).toBe(IconPicker)
  })

  it('renders the shared icon picker', () => {
    render(
      createElement(
        MantineProvider,
        { env: 'test' },
        createElement(CategoryIconPicker, { value: null, onChange: () => undefined })
      )
    )

    expect(screen.getByRole('searchbox', { name: 'Search icons' })).toBeTruthy()
  })
})
