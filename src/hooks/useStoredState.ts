import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

type StorageKind = 'local' | 'session'

export function useStoredState<T extends object>(key: string, initialValue: T, storageKind: StorageKind): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initialValue
    try {
      const storage = storageKind === 'local' ? window.localStorage : window.sessionStorage
      const saved = storage.getItem(key)
      return saved === null ? initialValue : { ...initialValue, ...JSON.parse(saved) } as T
    } catch {
      return initialValue
    }
  })

  useEffect(() => {
    try {
      const storage = storageKind === 'local' ? window.localStorage : window.sessionStorage
      storage.setItem(key, JSON.stringify(value))
    } catch {
      // Preferences are optional; private browsing or full storage must not stop the ERP UI.
    }
  }, [key, storageKind, value])

  return [value, setValue]
}
