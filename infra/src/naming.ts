import type { HikersConfig } from './config.ts'

type NamingConfig = Pick<HikersConfig, 'env' | 'app'>

export function stackName(config: NamingConfig): string {
  return `${config.env}-${config.app}`
}
