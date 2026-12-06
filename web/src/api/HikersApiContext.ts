import { createContext, useContext } from 'react'
import type { HikersApi } from './hikersApi.ts'

export const HikersApiContext = createContext<HikersApi | null>(null)

export function useHikersApi(): HikersApi {
  const api = useContext(HikersApiContext)
  if (!api) throw new Error('useHikersApi must be used inside AuthGate')
  return api
}
