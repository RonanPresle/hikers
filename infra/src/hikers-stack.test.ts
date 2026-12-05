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
  authEnv: 'dev',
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

  it('reads the shared user pool id from SSM using authEnv', () => {
    template({ authEnv: 'rpesandbox' }).hasParameter('*', {
      Type: 'AWS::SSM::Parameter::Value<String>',
      Default: '/rpesandbox/shared/auth/user-pool-id',
    })
  })

  it('reads the shared Cognito domain from SSM using authEnv', () => {
    template({ authEnv: 'rpesandbox' }).hasParameter('*', {
      Type: 'AWS::SSM::Parameter::Value<String>',
      Default: '/rpesandbox/shared/auth/domain',
    })
  })

  it('creates a web app client named <env>-hikers-web-client on the shared user pool', () => {
    const t = template()
    t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      ClientName: 'dev-hikers-web-client',
      UserPoolId: { Ref: parameterId(t, '/dev/shared/auth/user-pool-id') },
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
      UserPoolId: { Ref: parameterId(t, '/dev/shared/auth/user-pool-id') },
      ClientId: { Ref: clientId },
    })
  })

  it('creates a JWT authorizer for the shared Cognito user pool and web app client', () => {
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
              { Ref: parameterId(t, '/dev/shared/auth/user-pool-id') },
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
          COGNITO_USER_POOL_ID: { Ref: parameterId(t, '/dev/shared/auth/user-pool-id') },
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
          COGNITO_DOMAIN: { Ref: parameterId(t, '/dev/shared/auth/domain') },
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

  it('destroys the DynamoDB table on stack deletion in rpesandbox', () => {
    template({ env: 'rpesandbox' }).hasResource('AWS::DynamoDB::Table', {
      DeletionPolicy: 'Delete',
    })
  })

  it('retains the DynamoDB table on stack deletion in dev', () => {
    template({ env: 'dev' }).hasResource('AWS::DynamoDB::Table', {
      DeletionPolicy: 'Retain',
    })
  })

  it('creates a get-parks function named <env>-hikers-get-parks', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-parks',
    })
  })

  it('passes TABLE_NAME referencing the data table to the get-parks function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-parks',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires GET /api/parks to the get-parks integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'GET /api/parks',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: {
        'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-get-parks') }]],
      },
    })
  })

  function expectTableAccess(fnName: string, required: string[], forbidden: string[] = []): void {
    const t = template()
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

  const expectReadOnlyTableAccess = (fnName: string) =>
    expectTableAccess(fnName, ['dynamodb:Query', 'dynamodb:GetItem'], ['dynamodb:PutItem', 'dynamodb:DeleteItem'])

  it('grants get-parks read-only DynamoDB permissions on the data table', () => expectReadOnlyTableAccess('dev-hikers-get-parks'))

  it('passes TABLE_NAME referencing the data table to the get-trails function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-trails',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('grants get-trails read-only DynamoDB permissions on the data table', () => expectReadOnlyTableAccess('dev-hikers-get-trails'))

  it('creates a get-trail function named <env>-hikers-get-trail', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-trail',
    })
  })

  it('passes TABLE_NAME referencing the data table to the get-trail function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-get-trail',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires GET /api/trails/{id} to the get-trail integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'GET /api/trails/{id}',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: {
        'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-get-trail') }]],
      },
    })
  })

  it('grants get-trail read-only DynamoDB permissions on the data table', () => expectReadOnlyTableAccess('dev-hikers-get-trail'))

  it('creates a create-trail function named <env>-hikers-create-trail', () => {
    template().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-create-trail',
    })
  })

  it('passes TABLE_NAME referencing the data table to the create-trail function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-create-trail',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires POST /api/trails to the create-trail integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'POST /api/trails',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: {
        'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-create-trail') }]],
      },
    })
  })

  it('grants create-trail read-write DynamoDB permissions on the data table', () =>
    expectTableAccess('dev-hikers-create-trail', [
      'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:GetItem', 'dynamodb:Query',
    ]))

  it('creates an update-trail function named <env>-hikers-update-trail', () => {
    template().hasResourceProperties('AWS::Lambda::Function', { FunctionName: 'dev-hikers-update-trail' })
  })

  it('passes TABLE_NAME referencing the data table to the update-trail function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-update-trail',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires PUT /api/trails/{id} to the update-trail integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'PUT /api/trails/{id}',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: { 'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-update-trail') }]] },
    })
  })

  it('grants update-trail read-write DynamoDB permissions on the data table', () =>
    expectTableAccess('dev-hikers-update-trail', [
      'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:GetItem', 'dynamodb:Query',
    ]))

  it('creates a delete-trail function named <env>-hikers-delete-trail', () => {
    template().hasResourceProperties('AWS::Lambda::Function', { FunctionName: 'dev-hikers-delete-trail' })
  })

  it('passes TABLE_NAME referencing the data table to the delete-trail function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-delete-trail',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires DELETE /api/trails/{id} to the delete-trail integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'DELETE /api/trails/{id}',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: { 'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-delete-trail') }]] },
    })
  })

  it('grants delete-trail read-write DynamoDB permissions on the data table', () =>
    expectTableAccess('dev-hikers-delete-trail', [
      'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:GetItem', 'dynamodb:Query',
    ]))

  it('creates a create-park function named <env>-hikers-create-park', () => {
    template().hasResourceProperties('AWS::Lambda::Function', { FunctionName: 'dev-hikers-create-park' })
  })

  it('passes TABLE_NAME referencing the data table to the create-park function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-create-park',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires POST /api/parks to the create-park integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'POST /api/parks',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: { 'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-create-park') }]] },
    })
  })

  it('grants create-park read-write DynamoDB permissions on the data table', () =>
    expectTableAccess('dev-hikers-create-park', [
      'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:GetItem', 'dynamodb:Query',
    ]))

  it('creates an update-park function named <env>-hikers-update-park', () => {
    template().hasResourceProperties('AWS::Lambda::Function', { FunctionName: 'dev-hikers-update-park' })
  })

  it('passes TABLE_NAME referencing the data table to the update-park function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-update-park',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires PUT /api/parks/{id} to the update-park integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'PUT /api/parks/{id}',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: { 'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-update-park') }]] },
    })
  })

  it('grants update-park read-write DynamoDB permissions on the data table', () =>
    expectTableAccess('dev-hikers-update-park', [
      'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:GetItem', 'dynamodb:Query',
    ]))

  it('creates a delete-park function named <env>-hikers-delete-park', () => {
    template().hasResourceProperties('AWS::Lambda::Function', { FunctionName: 'dev-hikers-delete-park' })
  })

  it('passes TABLE_NAME referencing the data table to the delete-park function', () => {
    const t = template()
    const [tableId] = Object.keys(t.findResources('AWS::DynamoDB::Table'))
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'dev-hikers-delete-park',
      Environment: { Variables: { TABLE_NAME: { Ref: tableId } } },
    })
  })

  it('wires DELETE /api/parks/{id} to the delete-park integration with the JWT authorizer', () => {
    const t = template()
    const [authorizerId] = Object.keys(t.findResources('AWS::ApiGatewayV2::Authorizer'))
    t.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'DELETE /api/parks/{id}',
      AuthorizationType: 'JWT',
      AuthorizerId: { Ref: authorizerId },
      Target: { 'Fn::Join': ['', ['integrations/', { Ref: integrationId(t, 'dev-hikers-delete-park') }]] },
    })
  })

  it('grants delete-park read-write DynamoDB permissions on the data table', () =>
    expectTableAccess('dev-hikers-delete-park', [
      'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:GetItem', 'dynamodb:Query',
    ]))
})
