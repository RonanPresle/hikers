import type { HikersConfig } from './types/config.ts'

type NamingConfig = Pick<HikersConfig, 'env' | 'app'>

export function stackName(config: NamingConfig): string {
  return `${config.env}-${config.app}`
}

export function resourceName(config: NamingConfig, purpose: string): string {
  return `${stackName(config)}-${purpose}`
}
