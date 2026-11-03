import { fileURLToPath } from 'node:url'
import { App } from 'aws-cdk-lib'
import { loadConfig } from '../src/config.ts'
import { HikersStack } from '../src/hikers-stack.ts'
import { stackName } from '../src/naming.ts'

const app = new App()
const configDir = fileURLToPath(new URL('../config', import.meta.url))
const config = loadConfig(app.node.tryGetContext('env'), configDir)
new HikersStack(app, stackName(config), { config })
