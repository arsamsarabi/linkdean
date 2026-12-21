import { afterEach, describe, expect, it, vi } from 'vitest'
import { lastSaveFolder, rememberSaveFolder } from './lastSaveFolder'

describe('last save folder', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('remembers a folder and clears it with null', () => {
    rememberSaveFolder('folder-1')
    expect(lastSaveFolder()).toBe('folder-1')

    rememberSaveFolder(null)
    expect(lastSaveFolder()).toBeNull()
  })

  it('reads an empty stored value as null', () => {
    localStorage.setItem('linkdean_last_save_folder', '')
    expect(lastSaveFolder()).toBeNull()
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

    expect(() => rememberSaveFolder('folder-1')).not.toThrow()
    expect(() => rememberSaveFolder(null)).not.toThrow()
    expect(lastSaveFolder()).toBeNull()
  })
})
