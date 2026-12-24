import { describe, expect, it } from 'vitest'
import { cdNaming, parseTier, previewNaming, sandboxNaming, tierNaming } from './tier.ts'

const target = { app: 'hikers', account: '111111111111', region: 'ca-central-1' }
const arn = (name: string) => `arn:\${AWS::Partition}:iam::\${AWS::AccountId}:role/${name}`

describe('parseTier', () => {
  it.each([
    ['dev', 'cd'],
    ['staging', 'cd'],
    ['sb-rpe', 'sandbox'],
    ['sb-a1', 'sandbox'],
    ['pr-1', 'preview'],
    ['pr-123', 'preview'],
  ])('reads %s as %s', (env, tier) => {
    expect(parseTier(env)).toBe(tier)
  })

  it.each(['', 'rpe-sandbox', 'Dev', 'sb-', 'sb-toolongname', 'sb-UP', 'pr-', 'pr-x', 'pr-1a', 'sandbox', 'preview', 'dev-x'])(
    'rejects "%s"',
    (env) => {
      expect(() => parseTier(env)).toThrow('Invalid environment')
    },
  )
})

describe('cdNaming', () => {
  const naming = cdNaming({ ...target, env: 'dev' })

  it('names the stack, role path and boundary', () => {
    expect(naming.tier).toBe('cd')
    expect(naming.stackName).toBe('dev-hikers')
    expect(naming.rolePath).toBe('/cd/hikers/dev/')
    expect(naming.boundaryName).toBe('dev-hikers-boundary')
  })

  it('synthesizes with the CD chain, bucket and hikers/ prefix', () => {
    expect(naming.synthesizer).toEqual({
      deployRoleArn: arn('dev-hikers-cdk-deploy'),
      cloudFormationExecutionRole: arn('dev-hikers-cfn-exec'),
      fileAssetPublishingRoleArn: arn('dev-hikers-file-publish'),
      fileAssetsBucketName: 'dev-platform-infra-cd-assets-111111111111-cac1',
      bucketPrefix: 'hikers/',
      useLookupRoleForStackOperations: false,
      generateBootstrapVersionRule: false,
    })
  })

  it('reads the CD pool', () => {
    expect(naming.userPoolIdParameter).toBe('/dev/platform-infra/auth/user-pool-id')
    expect(naming.domainParameter).toBe('/dev/platform-infra/auth/domain')
  })

  it('destroys nothing on deletion', () => {
    expect(naming.disposable).toBe(false)
  })
})

describe('sandboxNaming', () => {
  const naming = sandboxNaming({ ...target, env: 'sb-rpe' })

  it('names the stack, role path and boundary', () => {
    expect(naming.tier).toBe('sandbox')
    expect(naming.stackName).toBe('sb-rpe-hikers')
    expect(naming.rolePath).toBe('/sandbox/hikers/sb-rpe/')
    expect(naming.boundaryName).toBe('sandbox-hikers-boundary')
  })

  it('synthesizes with the sandbox chain and bucket', () => {
    expect(naming.synthesizer).toMatchObject({
      deployRoleArn: arn('sandbox-hikers-cdk-deploy'),
      cloudFormationExecutionRole: arn('sandbox-hikers-cfn-exec'),
      fileAssetPublishingRoleArn: arn('sandbox-hikers-file-publish'),
      fileAssetsBucketName: 'dev-platform-infra-sandbox-assets-111111111111-cac1',
      bucketPrefix: 'hikers/',
      useLookupRoleForStackOperations: false,
    })
  })

  it('reads the sandbox pool', () => {
    expect(naming.userPoolIdParameter).toBe('/dev/platform-infra/sandbox-auth/user-pool-id')
    expect(naming.domainParameter).toBe('/dev/platform-infra/sandbox-auth/domain')
  })

  it('is disposable', () => {
    expect(naming.disposable).toBe(true)
  })
})

describe('previewNaming', () => {
  const naming = previewNaming({ ...target, env: 'pr-1' })

  it('names the stack, role path and boundary', () => {
    expect(naming.tier).toBe('preview')
    expect(naming.stackName).toBe('pr-1-hikers')
    expect(naming.rolePath).toBe('/preview/hikers/pr-1/')
    expect(naming.boundaryName).toBe('preview-hikers-boundary')
  })

  it('synthesizes with the preview chain and bucket', () => {
    expect(naming.synthesizer).toMatchObject({
      deployRoleArn: arn('preview-hikers-cdk-deploy'),
      cloudFormationExecutionRole: arn('preview-hikers-cfn-exec'),
      fileAssetPublishingRoleArn: arn('preview-hikers-file-publish'),
      fileAssetsBucketName: 'dev-platform-infra-preview-assets-111111111111-cac1',
      bucketPrefix: 'hikers/',
    })
  })

  it('checks the preview bootstrap version, the only one the preview deploy role may read', () => {
    expect(naming.synthesizer.bootstrapStackVersionSsmParameter).toBe('/dev/platform-infra/preview/bootstrap-version')
  })

  it('reads the preview pool', () => {
    expect(naming.userPoolIdParameter).toBe('/dev/platform-infra/preview-auth/user-pool-id')
    expect(naming.domainParameter).toBe('/dev/platform-infra/preview-auth/domain')
  })

  it('is disposable', () => {
    expect(naming.disposable).toBe(true)
  })
})

describe('tierNaming', () => {
  it('dispatches on the env', () => {
    expect(tierNaming({ ...target, env: 'dev' }).tier).toBe('cd')
    expect(tierNaming({ ...target, env: 'sb-rpe' }).tier).toBe('sandbox')
    expect(tierNaming({ ...target, env: 'pr-7' }).stackName).toBe('pr-7-hikers')
  })

  it('maps other regions to a short code', () => {
    expect(cdNaming({ ...target, region: 'us-east-1', env: 'dev' }).synthesizer.fileAssetsBucketName).toBe(
      'dev-platform-infra-cd-assets-111111111111-use1',
    )
  })
})
