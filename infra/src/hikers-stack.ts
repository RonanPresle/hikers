import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Aspects, CfnOutput, DefaultStackSynthesizer, Duration, type IAspect, RemovalPolicy, Stack, Tags, type StackProps } from 'aws-cdk-lib'
import { CfnRole } from 'aws-cdk-lib/aws-iam'
import { HttpApi, HttpMethod, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2'
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda'
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs'
import { type BundlingOptions, NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers'
import {
  CfnManagedLoginBranding,
  CfnUserPoolClient,
  OAuthScope,
  UserPool,
  UserPoolClientIdentityProvider,
} from 'aws-cdk-lib/aws-cognito'
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb'
import { StringParameter } from 'aws-cdk-lib/aws-ssm'
import type { Construct, IConstruct } from 'constructs'
import type { HikersConfig } from './types/config.ts'
import { REQUIRE_BANNER, webCommandHooks } from './web-bundling.ts'
import { resourceName } from './naming.ts'
import { tierNaming, type TierNaming } from './tier.ts'

export interface HikersStackProps extends StackProps {
  config: HikersConfig
  /** Directory of the built web app, served by the web Lambda. */
  webAssetPath: string
}

/** An API route served by its own `api/src/handlers/<purpose>.ts` function. */
type ApiEndpoint = { purpose: string; method: HttpMethod; path: string; access: 'read' | 'read-write' }

/** Puts every role the stack creates under the tier's role path and permissions boundary. */
class TierRoles implements IAspect {
  private readonly rolePath: string
  private readonly boundaryArn: string

  constructor(rolePath: string, boundaryArn: string) {
    this.rolePath = rolePath
    this.boundaryArn = boundaryArn
  }

  visit(node: IConstruct): void {
    if (!(node instanceof CfnRole)) return
    node.path = this.rolePath
    node.permissionsBoundary = this.boundaryArn
  }
}

export class HikersStack extends Stack {
  private readonly config: HikersConfig
  private readonly naming: TierNaming

  constructor(scope: Construct, id: string, props: HikersStackProps) {
    const tags = { env: props.config.env, app: props.config.app }
    const naming = tierNaming(props.config)
    super(scope, id, {
      ...props,
      stackName: naming.stackName,
      synthesizer: new DefaultStackSynthesizer(naming.synthesizer),
      env: { account: props.config.account, region: props.config.region },
      tags,
      // The preview Guard Hook refuses AWS::CDK::Metadata, like every type outside the repo's allowlist.
      ...(naming.tier === 'preview' && { analyticsReporting: false }),
    })
    this.config = props.config
    this.naming = naming
    Aspects.of(this).add(
      new TierRoles(naming.rolePath, this.formatArn({ service: 'iam', region: '', resource: 'policy', resourceName: naming.boundaryName })),
    )
    // Stack tags (above) don't reach resources with core:explicitStackTags.
    for (const [key, value] of Object.entries(tags)) {
      Tags.of(this).add(key, value)
    }
    const webFunction = this.createFunction('Web', 'web', 'web-server/src/handler.ts', {
      banner: REQUIRE_BANNER,
      commandHooks: webCommandHooks(props.webAssetPath),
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
    const userPoolId = StringParameter.valueForStringParameter(
      this,
      naming.userPoolIdParameter,
    )
    const cognitoDomain = StringParameter.valueForStringParameter(
      this,
      naming.domainParameter,
    )
    const userPool = UserPool.fromUserPoolId(this, 'SharedUserPool', userPoolId)
    const callbackUrls = [api.apiEndpoint, ...props.config.localCallbackUrls]
    const userPoolClient = userPool.addClient('WebClient', {
      userPoolClientName: resourceName(props.config, 'web-client'),
      generateSecret: false,
      authFlows: { userSrp: true },
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [OAuthScope.OPENID, OAuthScope.EMAIL],
        callbackUrls,
        logoutUrls: callbackUrls,
      },
      supportedIdentityProviders: [UserPoolClientIdentityProvider.COGNITO],
      accessTokenValidity: Duration.minutes(15),
      idTokenValidity: Duration.minutes(15),
      refreshTokenValidity: Duration.days(7),
      enableTokenRevocation: true,
      refreshTokenRotationGracePeriod: Duration.seconds(30),
      preventUserExistenceErrors: true,
    })
    if (naming.tier === 'preview') {
      // The preview Guard Hook reads the pool from the template text: a dynamic reference names it there.
      const client = userPoolClient.node.defaultChild
      if (!(client instanceof CfnUserPoolClient)) throw new Error('WebClient has no CfnUserPoolClient')
      client.userPoolId = `{{resolve:ssm:${naming.userPoolIdParameter}}}`
    }
    new CfnManagedLoginBranding(this, 'WebClientBranding', {
      useCognitoProvidedValues: true,
      userPoolId,
      clientId: userPoolClient.userPoolClientId,
    })
    webFunction.addEnvironment('COGNITO_USER_POOL_ID', userPoolId)
    webFunction.addEnvironment('COGNITO_CLIENT_ID', userPoolClient.userPoolClientId)
    webFunction.addEnvironment('COGNITO_DOMAIN', cognitoDomain)
    webFunction.addEnvironment('COGNITO_REGION', this.region)
    const authorizer = new HttpJwtAuthorizer(
      'CognitoAuthorizer',
      `https://cognito-idp.${this.region}.amazonaws.com/${userPoolId}`,
      {
        jwtAudience: [userPoolClient.userPoolClientId],
        identitySource: ['$request.header.Authorization'],
      },
    )
    const dataTable = new Table(this, 'DataTable', {
      tableName: resourceName(props.config, 'data'),
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      sortKey: { name: 'sk', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: false },
      // Sandboxes and previews are disposable: nothing is retained or deletion protected.
      removalPolicy: naming.disposable ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
      deletionProtection: false,
    })
    // More specific than $default, so API calls never reach the web function.
    const endpoints: ApiEndpoint[] = [
      { purpose: 'get-trails', method: HttpMethod.GET, path: '/api/trails', access: 'read' },
      { purpose: 'create-trail', method: HttpMethod.POST, path: '/api/trails', access: 'read-write' },
      { purpose: 'get-trail', method: HttpMethod.GET, path: '/api/trails/{id}', access: 'read' },
      { purpose: 'update-trail', method: HttpMethod.PUT, path: '/api/trails/{id}', access: 'read-write' },
      { purpose: 'delete-trail', method: HttpMethod.DELETE, path: '/api/trails/{id}', access: 'read-write' },
      { purpose: 'get-parks', method: HttpMethod.GET, path: '/api/parks', access: 'read' },
      { purpose: 'create-park', method: HttpMethod.POST, path: '/api/parks', access: 'read-write' },
      { purpose: 'update-park', method: HttpMethod.PUT, path: '/api/parks/{id}', access: 'read-write' },
      { purpose: 'delete-park', method: HttpMethod.DELETE, path: '/api/parks/{id}', access: 'read-write' },
      { purpose: 'get-hikers', method: HttpMethod.GET, path: '/api/hikers', access: 'read' },
      { purpose: 'create-hiker', method: HttpMethod.POST, path: '/api/hikers', access: 'read-write' },
      { purpose: 'delete-hiker', method: HttpMethod.DELETE, path: '/api/hikers/{id}', access: 'read-write' },
      { purpose: 'rename-hiker', method: HttpMethod.PUT, path: '/api/hikers/{id}', access: 'read-write' },
      { purpose: 'set-hiker-occasional', method: HttpMethod.PUT, path: '/api/hikers/{id}/occasional', access: 'read-write' },
      { purpose: 'claim-hiker', method: HttpMethod.POST, path: '/api/hikers/{id}/claim', access: 'read-write' },
      { purpose: 'unlink-hiker', method: HttpMethod.DELETE, path: '/api/hikers/{id}/claim', access: 'read-write' },
      // Not under /api/hikers/, where `me` could read as a Hiker id.
      { purpose: 'get-my-hiker', method: HttpMethod.GET, path: '/api/me/hiker', access: 'read' },
    ]
    for (const { purpose, method, path, access } of endpoints) {
      // `get-trails` → `GetTrails`, the prefix of the function's construct ids.
      const id = purpose.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('')
      const fn = this.createFunction(id, purpose, `api/src/handlers/${purpose}.ts`)
      api.addRoutes({ path, methods: [method], integration: new HttpLambdaIntegration(`${id}Integration`, fn), authorizer })
      fn.addEnvironment('TABLE_NAME', dataTable.tableName)
      if (access === 'read') dataTable.grantReadData(fn)
      else dataTable.grantReadWriteData(fn)
    }
  }

  /** Creates a `<env>-hikers-<purpose>` function with a one-month log group. */
  private createFunction(
    id: string,
    purpose: string,
    entry: string,
    bundling: BundlingOptions = {},
  ): NodejsFunction {
    const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
    const functionName = resourceName(this.config, purpose)
    const logGroup = new LogGroup(this, `${id}LogGroup`, {
      logGroupName: `/aws/lambda/${functionName}`,
      retention: RetentionDays.ONE_MONTH,
      // Explicit, so redeploying a PR number never meets a retained group of the same name.
      removalPolicy: this.naming.disposable ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
    })
    return new NodejsFunction(this, `${id}Function`, {
      functionName,
      logGroup,
      entry: join(repoRoot, entry),
      projectRoot: repoRoot,
      depsLockFilePath: join(repoRoot, 'pnpm-lock.yaml'),
      handler: 'handler',
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      bundling: { ...bundling, format: OutputFormat.ESM },
    })
  }
}
