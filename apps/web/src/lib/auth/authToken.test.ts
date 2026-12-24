import { afterEach, describe, expect, it, vi } from 'vitest'
import { dropLegacyToken, isSignedIn, markSignedIn, sessionMarkerKey } from './authToken'

describe('auth token marker', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('marks the browser signed in and clears the marker on sign-out', () => {
    markSignedIn(true)
    expect(isSignedIn()).toBe(true)
    expect(localStorage.getItem(sessionMarkerKey)).toBe('1')

    markSignedIn(false)
    expect(isSignedIn()).toBe(false)
    expect(localStorage.getItem(sessionMarkerKey)).toBeNull()
  })

  it('migrates a legacy token to the signed-in marker', () => {
    localStorage.setItem('linkdean_token', 'old-token')
    dropLegacyToken()
    expect(localStorage.getItem('linkdean_token')).toBeNull()
    expect(isSignedIn()).toBe(true)
  })

  it('does nothing without a legacy token', () => {
    dropLegacyToken()
    expect(isSignedIn()).toBe(false)
    expect(localStorage.length).toBe(0)
  })

  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(() => markSignedIn(true)).not.toThrow()
    expect(() => markSignedIn(false)).not.toThrow()
    expect(() => dropLegacyToken()).not.toThrow()
    expect(isSignedIn()).toBe(false)
  })
})
