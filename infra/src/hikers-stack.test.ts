import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { App } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { afterAll, describe, expect, it } from 'vitest'
import type { HikersConfig } from './types/config.ts'
import { HikersStack } from './hikers-stack.ts'

const config: HikersConfig = {
  env: 'dev',
  app: 'hikers',
  account: '111111111111',
  region: 'ca-central-1',
}

// Same feature flags as `cdk synth`, so tests see the real behavior.
const { context } = JSON.parse(readFileSync(new URL('../cdk.json', import.meta.url), 'utf8'))

const webAssetPath = mkdtempSync(join(tmpdir(), 'hikers-web-'))
writeFileSync(join(webAssetPath, 'index.html'), '<html></html>')
afterAll(() => rmSync(webAssetPath, { recursive: true, force: true }))

function createStack(): HikersStack {
  return new HikersStack(new App({ context }), 'Test', { config, webAssetPath })
}

function template(): Template {
  return Template.fromStack(createStack())
}

function stackTags(): Record<string, string> {
  return createStack().tags.tagValues()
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

  it('names the web bucket in the account regional namespace', () => {
    template().hasResourceProperties('AWS::S3::Bucket', {
      BucketNamePrefix: 'dev-hikers-web',
      BucketNamespace: 'account-regional',
    })
  })

  it('blocks all public access to the web bucket', () => {
    template().hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    })
  })

  it('encrypts the web bucket with s3 managed keys', () => {
    template().hasResourceProperties('AWS::S3::Bucket', {
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [
          { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
        ],
      },
    })
  })

  it('denies non-tls requests to the web bucket', () => {
    template().hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Deny',
            Condition: { Bool: { 'aws:SecureTransport': 'false' } },
          }),
        ]),
      },
    })
  })

  it('comments the distribution with its name', () => {
    template().hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ Comment: 'dev-hikers-web' }),
    })
  })

  it('lets only cloudfront read the web bucket', () => {
    template().hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: 's3:GetObject',
            Principal: { Service: 'cloudfront.amazonaws.com' },
            Condition: { StringEquals: { 'AWS:SourceArn': Match.anyValue() } },
          }),
        ]),
      },
    })
  })

  it('serves index.html at the distribution root', () => {
    template().hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ DefaultRootObject: 'index.html' }),
    })
  })

  it('rewrites spa routes on viewer request', () => {
    template().hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({
          FunctionAssociations: [Match.objectLike({ EventType: 'viewer-request' })],
        }),
      }),
    })
  })

  it('redirects http viewers to https', () => {
    template().hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
      }),
    })
  })

  it('uses the cheapest price class', () => {
    template().hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({ PriceClass: 'PriceClass_100' }),
    })
  })

  it('deploys the web app and invalidates the distribution', () => {
    template().hasResourceProperties('Custom::CDKBucketDeployment', {
      DestinationBucketName: { Ref: Match.stringLikeRegexp('^WebBucket') },
      DistributionId: { Ref: Match.stringLikeRegexp('^WebDistribution') },
      DistributionPaths: ['/*'],
    })
  })

  it('outputs the cloudfront url', () => {
    template().hasOutput('WebUrl', {
      Value: {
        'Fn::Join': ['', ['https://', { 'Fn::GetAtt': [Match.anyValue(), 'DomainName'] }]],
      },
    })
  })

  it('tags the web bucket and distribution with env and app', () => {
    const tags = Match.arrayWith([
      { Key: 'app', Value: 'hikers' },
      { Key: 'env', Value: 'dev' },
    ])
    template().hasResourceProperties('AWS::S3::Bucket', { Tags: tags })
    template().hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.anyValue(),
      Tags: tags,
    })
  })
})
