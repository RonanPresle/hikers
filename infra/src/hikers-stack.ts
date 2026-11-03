import { Stack, Tags, type StackProps } from 'aws-cdk-lib'
import type { Construct } from 'constructs'
import type { HikersConfig } from './config.ts'
import { stackName } from './naming.ts'

export interface HikersStackProps extends StackProps {
  config: HikersConfig
}

export class HikersStack extends Stack {
  constructor(scope: Construct, id: string, props: HikersStackProps) {
    super(scope, id, {
      ...props,
      stackName: stackName(props.config),
      env: { account: props.config.account, region: props.config.region },
    })
    Tags.of(this).add('env', props.config.env)
    Tags.of(this).add('app', props.config.app)
  }
}
