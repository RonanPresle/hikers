import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CfnOutput, Duration, RemovalPolicy, Stack, Tags, type StackProps } from 'aws-cdk-lib'
import { HttpApi, HttpMethod, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2'
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda'
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs'
import { type BundlingOptions, NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers'
import {
  CfnManagedLoginBranding,
  OAuthScope,
  UserPool,
  UserPoolClientIdentityProvider,
} from 'aws-cdk-lib/aws-cognito'
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb'
import { StringParameter } from 'aws-cdk-lib/aws-ssm'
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
  private readonly config: HikersConfig

  constructor(scope: Construct, id: string, props: HikersStackProps) {
    const tags = { env: props.config.env, app: props.config.app }
    super(scope, id, {
      ...props,
      stackName: stackName(props.config),
      env: { account: props.config.account, region: props.config.region },
      tags,
    })
    this.config = props.config
    // Stack tags (above) don't reach resources with core:explicitStackTags.
    for (const [key, value] of Object.entries(tags)) {
      Tags.of(this).add(key, value)
    }
    const webFunction = this.createFunction('Web', 'web', 'web-server/src/handler.ts', {
      banner: REQUIRE_BANNER,
      commandHooks: webCommandHooks(props.webAssetPath),
    })
    const getTrailsFunction = this.createFunction('GetTrails', 'get-trails', 'api/src/handlers/get-trails.ts')
    const getTrailFunction = this.createFunction('GetTrail', 'get-trail', 'api/src/handlers/get-trail.ts')
    const createTrailFunction = this.createFunction('CreateTrail', 'create-trail', 'api/src/handlers/create-trail.ts')
    const updateTrailFunction = this.createFunction('UpdateTrail', 'update-trail', 'api/src/handlers/update-trail.ts')
    const deleteTrailFunction = this.createFunction('DeleteTrail', 'delete-trail', 'api/src/handlers/delete-trail.ts')
    const getParksFunction = this.createFunction('GetParks', 'get-parks', 'api/src/handlers/get-parks.ts')
    const createParkFunction = this.createFunction('CreatePark', 'create-park', 'api/src/handlers/create-park.ts')
    const updateParkFunction = this.createFunction('UpdatePark', 'update-park', 'api/src/handlers/update-park.ts')
    const deleteParkFunction = this.createFunction('DeletePark', 'delete-park', 'api/src/handlers/delete-park.ts')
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
      `/${props.config.authEnv}/shared/auth/user-pool-id`,
    )
    const cognitoDomain = StringParameter.valueForStringParameter(
      this,
      `/${props.config.authEnv}/shared/auth/domain`,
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
    // More specific than $default, so API calls never reach the web function.
    api.addRoutes({
      path: '/api/trails',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetTrailsIntegration', getTrailsFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/trails',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('CreateTrailIntegration', createTrailFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/trails/{id}',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetTrailIntegration', getTrailFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/trails/{id}',
      methods: [HttpMethod.PUT],
      integration: new HttpLambdaIntegration('UpdateTrailIntegration', updateTrailFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/trails/{id}',
      methods: [HttpMethod.DELETE],
      integration: new HttpLambdaIntegration('DeleteTrailIntegration', deleteTrailFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/parks',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetParksIntegration', getParksFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/parks',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('CreateParkIntegration', createParkFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/parks/{id}',
      methods: [HttpMethod.PUT],
      integration: new HttpLambdaIntegration('UpdateParkIntegration', updateParkFunction),
      authorizer,
    })
    api.addRoutes({
      path: '/api/parks/{id}',
      methods: [HttpMethod.DELETE],
      integration: new HttpLambdaIntegration('DeleteParkIntegration', deleteParkFunction),
      authorizer,
    })
    const dataTable = new Table(this, 'DataTable', {
      tableName: resourceName(props.config, 'data'),
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      sortKey: { name: 'sk', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: false },
      removalPolicy:
        props.config.env === 'rpesandbox' ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
    })
    getParksFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadData(getParksFunction)
    createParkFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadWriteData(createParkFunction)
    updateParkFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadWriteData(updateParkFunction)
    deleteParkFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadWriteData(deleteParkFunction)
    getTrailsFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadData(getTrailsFunction)
    getTrailFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadData(getTrailFunction)
    createTrailFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadWriteData(createTrailFunction)
    updateTrailFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadWriteData(updateTrailFunction)
    deleteTrailFunction.addEnvironment('TABLE_NAME', dataTable.tableName)
    dataTable.grantReadWriteData(deleteTrailFunction)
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
