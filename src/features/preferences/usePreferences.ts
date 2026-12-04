import { useStoredState } from '../../hooks/useStoredState'

export type Preferences = { theme: 'light' | 'dark'; sidebarCollapsed: boolean }

const defaultPreferences: Preferences = { theme: 'light', sidebarCollapsed: false }

export function usePreferences() {
  return useStoredState<Preferences>('jewelpro.preferences.v1', defaultPreferences, 'local')
}
