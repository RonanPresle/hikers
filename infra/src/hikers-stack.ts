import { Stack, Tags, type StackProps } from 'aws-cdk-lib'
import { HttpApi } from 'aws-cdk-lib/aws-apigatewayv2'
import type { Construct } from 'constructs'
import type { HikersConfig } from './types/config.ts'
import { resourceName, stackName } from './naming.ts'

export interface HikersStackProps extends StackProps {
  config: HikersConfig
  /** Directory of the built web app, served by the web Lambda. */
  webAssetPath: string
}

export class HikersStack extends Stack {
  constructor(scope: Construct, id: string, props: HikersStackProps) {
    const tags = { env: props.config.env, app: props.config.app }
    super(scope, id, {
      ...props,
      stackName: stackName(props.config),
      env: { account: props.config.account, region: props.config.region },
      tags,
    })
    // Stack tags (above) don't reach resources with core:explicitStackTags.
    for (const [key, value] of Object.entries(tags)) {
      Tags.of(this).add(key, value)
    }
    new HttpApi(this, 'Api', { apiName: resourceName(props.config, 'api') })
  }
}
