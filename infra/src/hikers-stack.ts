import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CfnOutput, Stack, Tags, type StackProps } from 'aws-cdk-lib'
import { HttpApi, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2'
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda'
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs'
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import type { Construct } from 'constructs'
import type { HikersConfig } from './types/config.ts'
import { REQUIRE_BANNER, webCommandHooks } from './web-bundling.ts'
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
    const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
    const webFunctionName = resourceName(props.config, 'web')
    const webLogGroup = new LogGroup(this, 'WebLogGroup', {
      logGroupName: `/aws/lambda/${webFunctionName}`,
      retention: RetentionDays.ONE_MONTH,
    })
    const webFunction = new NodejsFunction(this, 'WebFunction', {
      functionName: webFunctionName,
      logGroup: webLogGroup,
      entry: fileURLToPath(new URL('../../web-server/src/handler.ts', import.meta.url)),
      projectRoot: repoRoot,
      depsLockFilePath: join(repoRoot, 'pnpm-lock.yaml'),
      handler: 'handler',
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      bundling: {
        format: OutputFormat.ESM,
        banner: REQUIRE_BANNER,
        commandHooks: webCommandHooks(props.webAssetPath),
      },
    })
    const api = new HttpApi(this, 'Api', {
      apiName: resourceName(props.config, 'api'),
      defaultIntegration: new HttpLambdaIntegration('WebIntegration', webFunction),
      createDefaultStage: false,
    })
    // Public and uncached: cap the request rate to bound Lambda cost.
    new HttpStage(this, 'DefaultStage', {
      httpApi: api,
      stageName: '$default',
      autoDeploy: true,
      throttle: { rateLimit: 50, burstLimit: 100 },
    })
    new CfnOutput(this, 'AppUrl', { value: api.apiEndpoint })
  }
}
