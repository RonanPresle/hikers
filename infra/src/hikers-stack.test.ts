import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { App } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { HikersConfig } from './types/config.ts'
import { HikersStack } from './hikers-stack.ts'

const config: HikersConfig = {
  env: 'dev',
  app: 'hikers',
  account: '111111111111',
  region: 'ca-central-1',
  localCallbackUrls: [],
}

// Same feature flags as `cdk synth`, so tests see the real behavior.
const { context } = JSON.parse(readFileSync(new URL('../cdk.json', import.meta.url), 'utf8'))

let webAssetPath: string

beforeAll(() => {
  webAssetPath = mkdtempSync(join(tmpdir(), 'hikers-web-'))
  writeFileSync(join(webAssetPath, 'index.html'), '<html></html>')
})

afterAll(() => {
  rmSync(webAssetPath, { recursive: true, force: true })
})

function createStack(overrides: Partial<HikersConfig> = {}): HikersStack {
  // Skip asset bundling: unit tests check the template, not the bundle.
  const app = new App({ context: { ...context, 'aws:cdk:bundling-stacks': [] } })
  return new HikersStack(app, 'Test', { config: { ...config, ...overrides }, webAssetPath })
}

function template(overrides: Partial<HikersConfig> = {}): Template {
  return Template.fromStack(createStack(overrides))
}

function stackTags(): Record<string, string> {
  return createStack().tags.tagValues()
}

function functionId(t: Template, name: string): string {
  const [id] = Object.keys(
    t.findResources('AWS::Lambda::Function', { Properties: { FunctionName: name } }),
  )
  if (!id) throw new Error(`No Lambda function named ${name}`)
  return id
}

function integrationId(t: Template, fnName: string): string {
  const [id] = Object.keys(
    t.findResources('AWS::ApiGatewayV2::Integration', {
      Properties: { IntegrationUri: { 'Fn::GetAtt': [functionId(t, fnName), 'Arn'] } },
    }),
  )
  if (!id) throw new Error(`No integration for Lambda function ${fnName}`)
  return id
}

function parameterId(t: Template, defaultValue: string): string {
  const [id] = Object.keys(t.findParameters('*', { Default: defaultValue }))
  if (!id) throw new Error(`No parameter with default ${defaultValue}`)
  return id
}

describe('HikersStack', () => {
  it('is named <env>-<app>', () => {
    expect(createStack().stackName).toBe('dev-hikers')
  })

  it('uses the account from the config', () => {
    expect(createStack().account).toBe('111111111111')
  })

  it('uses the region from the config', () => {
    expect(createStack().region).toBe('ca-central-1')
  })

  it('tags the stack with the env', () => {
    expect(stackTags().env).toBe('dev')
  })

  it('tags the stack with the app', () => {
    expect(stackTags().app).toBe('hikers')
  })

  it('creates an HTTP API named <env>-hikers-api', () => {
    template().hasResourceProperties('AWS::ApiGatewayV2::Api', {
      Name: 'dev-hikers-api',
      ProtocolType: 'HTTP',
    })
  })

  it('creates a web function named <env>-hikers-web', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
    })
  })

  it('runs the web function on Node.js 24', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
      Runtime: 'nodejs24.x',
    })
  })

  it('runs the web function on arm64', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
      Architectures: ['arm64'],
    })
  })

  it('keeps the web function logs for one month', () => {
    template().hasResourceProperties('AWS::Logs::LogGroup', {
      LogGroupName: '/aws/lambda/dev-hikers-web',
      RetentionInDays: 30,
    })
  })

  it('integrates the web function as a lambda proxy', () => {
    const t = template()
    t.hasResourceProperties('AWS::ApiGatewayV2::Integration', {
      IntegrationType: 'AWS_PROXY',
      PayloadFormatVersion: '2.0',
      IntegrationUri: { 'Fn::GetAtt': [functionId(t, 'dev-hikers-web'), 'Arn'] },
    })
  })

  it('sends the $default route to the web integration', () => {
    const t = template()
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: '$default',
      Target: {
        'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-web') }]],
      },
    })
  })

  it('lets API Gateway invoke the web function', () => {
    const t = template()
    t.hasResourceProperties('AWS::Lambda::Permission', {
      Action: 'lambda:InvokeFunction',
      Principal: 'apigateway.amazonaws.com',
      FunctionName: { 'Fn::GetAtt': [functionId(t, 'dev-hikers-web'), 'Arn'] },
    })
  })

  it('outputs the app url', () => {
    const t = template()
    const [apiId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Api'))
    t.hasOutput('AppUrl', { Value: { 'Fn::GetAtt': [apiId, 'ApiEndpoint'] } })
  })

  it('throttles the default stage', () => {
    template().hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      StageName: '$default',
      DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
    })
  })

  it('creates no S3 bucket', () => {
    template().resourceCountIs('AWS::S3::Bucket', 0)
  })

  it('creates no CloudFront resource', () => {
    const resources = Object.values(template().toJSON().Resources) as { Type: string }[]
    expect(resources.filter(({ Type }) => Type.startsWith('AWS::CloudFront::'))).toEqual([])
  })

  it('tags the web function with the env and app', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
      Tags: [
        { Key: 'app', Value: 'hikers' },
        { Key: 'env', Value: 'dev' },
      ],
    })
  })

  it('creates a get-trails function named <env>-hikers-get-trails', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-trails',
    })
  })

  it('sends GET /api/trails to the get-trails integration', () => {
    const t = template()
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'GET /api/trails',
      Target: {
        'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-get-trails') }]],
      },
    })
  })

  it('runs the get-trails function on Node.js 24', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-trails',
      Runtime: 'nodejs24.x',
    })
  })

  it('runs the get-trails function on arm64', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-trails',
      Architectures: ['arm64'],
    })
  })

  it('keeps the get-trails function logs for one month', () => {
    template().hasResourceProperties('AWS::Logs::LogGroup', {
      LogGroupName: '/aws/lambda/dev-hikers-get-trails',
      RetentionInDays: 30,
    })
  })

  it('integrates the get-trails function as a lambda proxy', () => {
    const t = template()
    t.hasResourceProperties('AWS::ApiGatewayV2::Integration', {
      IntegrationType: 'AWS_PROXY',
      PayloadFormatVersion: '2.0',
      IntegrationUri: { 'Fn::GetAtt': [functionId(t, 'dev-hikers-get-trails'), 'Arn'] },
    })
  })

  it('lets API Gateway invoke the get-trails function', () => {
    const t = template()
    t.hasResourceProperties('AWS::Lambda::Permission', {
      Action: 'lambda:InvokeFunction',
      Principal: 'apigateway.amazonaws.com',
      FunctionName: { 'Fn::GetAtt': [functionId(t, 'dev-hikers-get-trails'), 'Arn'] },
    })
  })

  it('tags the get-trails function with the env and app', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-trails',
      Tags: [
        { Key: 'app', Value: 'hikers' },
        { Key: 'env', Value: 'dev' },
      ],
    })
  })

  it.each([
    ['dev', 'auth'],
    ['sb-rpe', 'sandbox-auth'],
  ])('reads the pool id and domain from SSM in %s', (env, pool) => {
    const t = template({ env })
    t.hasParameter('*', { Type: 'AWS::SSM::Parameter::Value<String>', Default: `/dev/platform-infra/${pool}/user-pool-id` })
    t.hasParameter('*', { Type: 'AWS::SSM::Parameter::Value<String>', Default: `/dev/platform-infra/${pool}/domain` })
  })

  it('reads the preview pool from SSM in a preview', () => {
    const t = template({ env: 'pr-1' })
    t.hasParameter('*', { Type: 'AWS::SSM::Parameter::Value<String>', Default: '/dev/platform-infra/preview-auth/user-pool-id' })
    t.hasParameter('*', { Type: 'AWS::SSM::Parameter::Value<String>', Default: '/dev/platform-infra/preview-auth/domain' })
  })

  it('names the preview pool of the web app client by SSM dynamic reference, which the preview Guard Hook reads', () => {
    template({ env: 'pr-1' }).hasResourceProperties('AWS::Cognito::UserPoolClient', {
      UserPoolId: '{{resolve:ssm:/dev/platform-infra/preview-auth/user-pool-id}}',
    })
  })

  it('creates a web app client named <env>-hikers-web-client on the CD user pool', () => {
    const t = template()
    t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      ClientName: 'dev-hikers-web-client',
      UserPoolId: { Ref: parameterId(t, '/dev/platform-infra/auth/user-pool-id') },
      SupportedIdentityProviders: ['COGNITO'],
    })
  })

  it('creates the web app client without a client secret', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      GenerateSecret: false,
    })
  })

  it('enables USER_SRP auth flow on the web app client', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      ExplicitAuthFlows: Match.arrayWith(['ALLOW_USER_SRP_AUTH']),
    })
  })

  it('enables refresh token rotation with a 30s grace period and omits legacy refresh flow', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      ExplicitAuthFlows: ['ALLOW_USER_SRP_AUTH'],
      RefreshTokenRotation: { Feature: 'ENABLED', RetryGracePeriodSeconds: 30 },
    })
  })

  it('allows only OAuth authorization code grant on the web app client', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      AllowedOAuthFlowsUserPoolClient: true,
      AllowedOAuthFlows: ['code'],
    })
  })

  it('requests only openid and email OAuth scopes on the web app client', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      AllowedOAuthScopes: ['openid', 'email'],
    })
  })

  it('registers the API endpoint and localCallbackUrls as OAuth callback URLs', () => {
    const t = template({ localCallbackUrls: ['http://localhost:5173'] })
    const [apiId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Api'))
    t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      CallbackURLs: [{ 'Fn::GetAtt': [apiId, 'ApiEndpoint'] }, 'http://localhost:5173'],
    })
  })

  it('registers the API endpoint and localCallbackUrls as OAuth logout URLs', () => {
    const t = template({ localCallbackUrls: ['http://localhost:5173'] })
    const [apiId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Api'))
    t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      LogoutURLs: [{ 'Fn::GetAtt': [apiId, 'ApiEndpoint'] }, 'http://localhost:5173'],
    })
  })

  it('sets access token validity to 15 minutes', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      AccessTokenValidity: 15,
      TokenValidityUnits: { AccessToken: 'minutes' },
    })
  })

  it('sets ID token validity to 15 minutes', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      IdTokenValidity: 15,
      TokenValidityUnits: { IdToken: 'minutes' },
    })
  })

  it('sets refresh token validity to 7 days', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      RefreshTokenValidity: 10080,
      TokenValidityUnits: { RefreshToken: 'minutes' },
    })
  })

  it('enables token revocation on the web app client', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      EnableTokenRevocation: true,
    })
  })

  it('prevents user existence errors on the web app client', () => {
    template().hasResourceProperties('AWS::Cognito::UserPoolClient', {
      PreventUserExistenceErrors: 'ENABLED',
    })
  })

  it('creates Managed Login branding with Cognito defaults for the web app client', () => {
    const t = template()
    const [clientId] = Object.keys(t.findResources('AWS::Cognito::UserPoolClient'))
    t.hasResourceProperties('AWS::Cognito::ManagedLoginBranding', {
      UseCognitoProvidedValues: true,
      UserPoolId: { Ref: parameterId(t, '/dev/platform-infra/auth/user-pool-id') },
      ClientId: { Ref: clientId },
    })
  })

  it('creates a JWT authorizer for the CD Cognito user pool and web app client', () => {
    const t = template()
    const [apiId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Api'))
    const [clientId] = Object.keys(t.findResources('AWS::Cognito::UserPoolClient'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
      ApiId: { Ref: apiId },
      AuthorizerType: 'JWT',
      IdentitySource: ['$request.header.Authorization'],
      JwtConfiguration: {
        Issuer: {
          'Fn::Join': [
            '',
            [
              'https://cognito-idp.ca-central-1.amazonaws.com/',
              { Ref: parameterId(t, '/dev/platform-infra/auth/user-pool-id') },
            ],
          ],
        },
        Audience: [{ Ref: clientId }],
      },
    })
  })

  it('attaches the JWT authorizer to GET /api/trails', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    expect(authorizerId).toBeDefined()
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'GET /api/trails',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
    })
  })

  it('leaves the $default route unauthenticated', () => {
    template().hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: '$default',
      AuthorizationType: 'NONE',
      AuthorizerId: Match.absent(),
    })
  })

  it('passes COGNITO_USER_POOL_ID to the web function', () => {
    const t = template()
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
      Environment: {
        Variables: {
          COGNITO_USER_POOL_ID: { Ref: parameterId(t, '/dev/platform-infra/auth/user-pool-id') },
        },
      },
    })
  })

  it('passes COGNITO_CLIENT_ID to the web function', () => {
    const t = template()
    const [clientId] = Object.keys(t.findResources('AWS::Cognito::UserPoolClient'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
      Environment: {
        Variables: {
          COGNITO_CLIENT_ID: { Ref: clientId },
        },
      },
    })
  })

  it('passes COGNITO_DOMAIN to the web function', () => {
    const t = template()
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
      Environment: {
        Variables: {
          COGNITO_DOMAIN: { Ref: parameterId(t, '/dev/platform-infra/auth/domain') },
        },
      },
    })
  })

  it('passes COGNITO_REGION to the web function', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-web',
      Environment: {
        Variables: {
          COGNITO_REGION: 'ca-central-1',
        },
      },
    })
  })

  it('creates a DynamoDB table named <env>-hikers-data', () => {
    template().hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'dev-hikers-data',
    })
  })

  it('uses pk and sk string keys on the DynamoDB table', () => {
    template().hasResourceProperties('AWS::DynamoDB::Table', {
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'sk', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'pk', AttributeType: 'S' },
        { AttributeName: 'sk', AttributeType: 'S' },
      ],
    })
  })

  it('uses on-demand billing for the DynamoDB table', () => {
    template().hasResourceProperties('AWS::DynamoDB::Table', {
      BillingMode: 'PAY_PER_REQUEST',
    })
  })

  it('disables point-in-time recovery on the DynamoDB table', () => {
    template().hasResourceProperties('AWS::DynamoDB::Table', {
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: false },
    })
  })

  it.each(['sb-rpe', 'pr-1'])('destroys the DynamoDB table on stack deletion in %s', (env) => {
    template({ env }).hasResource('AWS::DynamoDB::Table', {
      DeletionPolicy: 'Delete',
      UpdateReplacePolicy: 'Delete',
    })
  })

  it('retains the DynamoDB table on stack deletion in dev', () => {
    template({ env: 'dev' }).hasResource('AWS::DynamoDB::Table', {
      DeletionPolicy: 'Retain',
    })
  })

  function expectTableAccess(t: Template, fnName: string, required: string[], forbidden: string[]): void {
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    const fn = t.toJSON().Resources[functionId(t, fnName)]
    const roleId = fn.Properties.Role['Fn::GetAtt'][0]
    const policies = Object.values(
      t.findResources('AWS::IAM::Policy', { Properties: { Roles: [{ Ref: roleId }] } }),
    )
    const statements = policies.flatMap((p) => p.Properties.PolicyDocument.Statement)
    const actions = statements.flatMap((s) => (Array.isArray(s.Action) ? s.Action : [s.Action]))
    const resources = statements.flatMap((s) =>
      Array.isArray(s.Resource) ? s.Resource : [s.Resource],
    )
    expect(actions).toEqual(expect.arrayContaining(required))
    for (const action of forbidden) expect(actions).not.toContain(action)
    expect(resources).toContainEqual({ 'Fn::GetAtt': [tableId, 'Arn'] })
  }

  const READ = ['dynamodb:Query', 'dynamodb:GetItem']
  const WRITE = ['dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem']

  // Each API endpoint: its function's purpose, its route, and whether it may write to the data table.
  describe.each([
    ['get-trails', 'GET /api/trails', 'read'],
    ['create-trail', 'POST /api/trails', 'read-write'],
    ['get-trail', 'GET /api/trails/{id}', 'read'],
    ['update-trail', 'PUT /api/trails/{id}', 'read-write'],
    ['delete-trail', 'DELETE /api/trails/{id}', 'read-write'],
    ['get-parks', 'GET /api/parks', 'read'],
    ['create-park', 'POST /api/parks', 'read-write'],
    ['update-park', 'PUT /api/parks/{id}', 'read-write'],
    ['delete-park', 'DELETE /api/parks/{id}', 'read-write'],
    ['get-hikers', 'GET /api/hikers', 'read'],
    ['create-hiker', 'POST /api/hikers', 'read-write'],
    ['delete-hiker', 'DELETE /api/hikers/{id}', 'read-write'],
    ['rename-hiker', 'PUT /api/hikers/{id}', 'read-write'],
    ['set-hiker-occasional', 'PUT /api/hikers/{id}/occasional', 'read-write'],
    ['claim-hiker', 'POST /api/hikers/{id}/claim', 'read-write'],
    ['unlink-hiker', 'DELETE /api/hikers/{id}/claim', 'read-write'],
    ['get-my-hiker', 'GET /api/me/hiker', 'read'],
  ] as const)('the %s endpoint', (purpose, routeKey, access) => {
    const fnName = `dev-hikers-${purpose}`
    let t: Template
    beforeAll(() => {
      t = template()
    })

    it(`creates a function named <env>-hikers-${purpose}`, () => {
      t.hasResourceProperties('AWS::Lambda::Function', { FunctionName: fnName })
    })

    it('passes TABLE_NAME referencing the data table to the function', () => {
      const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
      t.hasResourceProperties('AWS::Lambda::Function', {
        FunctionName: fnName,
        Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
      })
    })

    it(`wires ${routeKey} to the function's integration with the JWT authorizer`, () => {
      const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
      t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
        RouteKey: routeKey,
        AuthorizationType: 'JWT',
        AuthorizerId: { Ref: authorizerId },
        Target: { 'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, fnName) }]] },
      })
    })

    it(`grants ${access} DynamoDB permissions on the data table`, () => {
      if (access === 'read') expectTableAccess(t, fnName, READ, ['dynamodb:PutItem', 'dynamodb:DeleteItem'])
      else expectTableAccess(t, fnName, [...READ, ...WRITE], [])
    })
  })
})

describe.each([
  ['dev', 'dev-hikers', '/cd/hikers/dev/', 'dev-hikers-boundary', 'dev-platform-infra-cd-assets-111111111111-cac1', 'dev-hikers-cdk-deploy'],
  ['sb-rpe', 'sb-rpe-hikers', '/sandbox/hikers/sb-rpe/', 'sandbox-hikers-boundary', 'dev-platform-infra-sandbox-assets-111111111111-cac1', 'sandbox-hikers-cdk-deploy'],
  ['pr-1', 'pr-1-hikers', '/preview/hikers/pr-1/', 'preview-hikers-boundary', 'dev-platform-infra-preview-assets-111111111111-cac1', 'preview-hikers-cdk-deploy'],
])('tier of %s', (env, stack, rolePath, boundary, bucket, deployRole) => {
  const disposable = env !== 'dev'

  it('names the stack', () => {
    expect(createStack({ env }).stackName).toBe(stack)
  })

  it('puts every role under the tier path and boundary', () => {
    const roles = Object.values(template({ env }).findResources('AWS::IAM::Role'))
    expect(roles.length).toBeGreaterThan(0)
    for (const role of roles) {
      expect(role.Properties.Path).toBe(rolePath)
      expect(JSON.stringify(role.Properties.PermissionsBoundary)).toContain(`policy/${boundary}`)
    }
  })

  it('publishes to the tier bucket under hikers/ with the tier chain', () => {
    const assembly = (createStack({ env }).node.root as App).synth()
    const artifact = assembly.getStackByName(stack)
    const properties = artifact.manifest.properties as unknown as Record<string, string | undefined>
    expect(properties.stackTemplateAssetObjectUrl).toContain(`s3://${bucket}/hikers/`)
    expect(properties.cloudFormationExecutionRoleArn).toContain(`:role/${deployRole.replace('cdk-deploy', 'cfn-exec')}`)
    expect(properties.assumeRoleArn).toContain(`:role/${deployRole}`)
    expect(properties.lookupRole).toBeUndefined()
  })

  it(disposable ? 'has no Retain resource' : 'retains the data table and log groups', () => {
    const resources = Object.values(template({ env }).toJSON().Resources) as { DeletionPolicy?: string; UpdateReplacePolicy?: string }[]
    const retained = resources.some((r) => r.DeletionPolicy === 'Retain' || r.UpdateReplacePolicy === 'Retain')
    expect(retained).toBe(!disposable)
  })
})

describe('preview stack', () => {
  // The preview Guard Hook refuses every type that is not on the repo's allowlist.
  it('holds no CDK metadata resource, even when the CLI turns version reporting on', () => {
    const app = new App({ context: { ...context, 'aws:cdk:bundling-stacks': [] }, analyticsReporting: true })
    const stack = new HikersStack(app, 'Test', { config: { ...config, env: 'pr-1' }, webAssetPath })

    Template.fromStack(stack).resourceCountIs('AWS::CDK::Metadata', 0)
  })
})
