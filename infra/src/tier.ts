// What each privilege tier (ADR 0001 in platform-infra) means for Hikers: names, roles, bucket and pool.
// The names mirror platform-infra's tier profiles; config never sets one.
import type { DefaultStackSynthesizerProps } from 'aws-cdk-lib'
import type { HikersConfig } from './types/config.ts'

export type Tier = 'cd' | 'sandbox' | 'preview'

/** The platform-infra environment that owns the sandbox and preview buckets and pools. */
export const PLATFORM_ENV = 'dev'

const CD_ENV = /^[a-z][a-z0-9]*$/
const SANDBOX_ENV = /^sb-[a-z0-9]{1,8}$/
const PREVIEW_ENV = /^pr-[0-9]+$/
// A CD name that reads as another tier's chain would collide with its roles.
const RESERVED = ['preview', 'sandbox']

/** `dev` (no dash) is CD, `sb-<user>` a sandbox, `pr-<n>` a preview. Anything else throws. */
export function parseTier(env: string): Tier {
  if (SANDBOX_ENV.test(env)) return 'sandbox'
  if (PREVIEW_ENV.test(env)) return 'preview'
  if (CD_ENV.test(env) && !RESERVED.includes(env)) return 'cd'
  throw new Error(`Invalid environment "${env}": expected a CD name like dev, sb-<user> (up to 8 letters or digits) or pr-<number>`)
}

type NamingConfig = Pick<HikersConfig, 'env' | 'app' | 'account' | 'region'>

export interface TierNaming {
  readonly tier: Tier
  readonly stackName: string
  /** Props of the stack's synthesizer: the tier's chain roles, asset bucket and `<app>/` prefix. */
  readonly synthesizer: DefaultStackSynthesizerProps & { fileAssetsBucketName: string }
  /** Path of every role the stack creates, `/<tier>/<app>/<env>/`. */
  readonly rolePath: string
  /** Name of the permissions boundary policy every created role carries. */
  readonly boundaryName: string
  /** SSM parameters of the Cognito pool the tier signs in against. */
  readonly userPoolIdParameter: string
  readonly domainParameter: string
  /** Disposable stacks (sandbox, preview) retain nothing and are not deletion protected. */
  readonly disposable: boolean
}

const DIRECTIONS: Record<string, string> = {
  northeast: 'ne',
  southeast: 'se',
  northwest: 'nw',
  southwest: 'sw',
  north: 'n',
  south: 's',
  east: 'e',
  west: 'w',
  central: 'c',
}

/** `ca-central-1` -> `cac1`, the suffix of the asset bucket names. */
function regionShortCode(region: string): string {
  const match = /^([a-z]{2})-(northeast|southeast|northwest|southwest|north|south|east|west|central)-([0-9]+)$/.exec(region)
  if (!match) throw new Error(`Cannot map region "${region}" to a short code`)
  const [, country, direction = '', number] = match
  return `${country}${DIRECTIONS[direction]}${number}`
}

function chainSynthesizer(chain: string, bucket: string, { app, account, region }: NamingConfig): TierNaming['synthesizer'] {
  const role = (name: string) => `arn:\${AWS::Partition}:iam::\${AWS::AccountId}:role/${chain}-${name}`
  return {
    deployRoleArn: role('cdk-deploy'),
    cloudFormationExecutionRole: role('cfn-exec'),
    fileAssetPublishingRoleArn: role('file-publish'),
    fileAssetsBucketName: `${bucket}-${account}-${regionShortCode(region)}`,
    bucketPrefix: `${app}/`,
    useLookupRoleForStackOperations: false,
    // The chain roles cannot read the hnb659fds version parameter.
    generateBootstrapVersionRule: false,
  }
}

type AuthPool = 'auth' | 'sandbox-auth' | 'preview-auth'

/** The pool parameters platform-infra publishes under `/<platform env>/platform-infra/<pool>/`. */
function poolParameters(pool: AuthPool): Pick<TierNaming, 'userPoolIdParameter' | 'domainParameter'> {
  const prefix = `/${PLATFORM_ENV}/platform-infra/${pool}`
  return { userPoolIdParameter: `${prefix}/user-pool-id`, domainParameter: `${prefix}/domain` }
}

/** Tier 1a: `<env>-<app>`, deployed by the CD chain `<env>-<app>-*`. */
export function cdNaming(config: NamingConfig): TierNaming {
  const chain = `${config.env}-${config.app}`
  return {
    tier: 'cd',
    stackName: chain,
    synthesizer: chainSynthesizer(chain, `${config.env}-platform-infra-cd-assets`, config),
    rolePath: `/cd/${config.app}/${config.env}/`,
    boundaryName: `${chain}-boundary`,
    ...poolParameters('auth'),
    disposable: false,
  }
}

/** Tier 1b: `sb-<user>-<app>`, deployed by the repo's sandbox chain `sandbox-<app>-*` under the admin SSO session. */
export function sandboxNaming(config: NamingConfig): TierNaming {
  const chain = `sandbox-${config.app}`
  return {
    tier: 'sandbox',
    stackName: `${config.env}-${config.app}`,
    synthesizer: chainSynthesizer(chain, `${PLATFORM_ENV}-platform-infra-sandbox-assets`, config),
    rolePath: `/sandbox/${config.app}/${config.env}/`,
    boundaryName: `${chain}-boundary`,
    ...poolParameters('sandbox-auth'),
    disposable: true,
  }
}

/** Tier 2: `pr-<n>-<app>`, deployed by the repo's preview chain `preview-<app>-*`. */
export function previewNaming(config: NamingConfig): TierNaming {
  const chain = `preview-${config.app}`
  return {
    tier: 'preview',
    stackName: `${config.env}-${config.app}`,
    synthesizer: {
      ...chainSynthesizer(chain, `${PLATFORM_ENV}-platform-infra-preview-assets`, config),
      // The preview deploy role may read this parameter only, not the hnb659fds one.
      bootstrapStackVersionSsmParameter: `/${PLATFORM_ENV}/platform-infra/preview/bootstrap-version`,
    },
    rolePath: `/preview/${config.app}/${config.env}/`,
    boundaryName: `${chain}-boundary`,
    ...poolParameters('preview-auth'),
    disposable: true,
  }
}

export function tierNaming(config: NamingConfig): TierNaming {
  switch (parseTier(config.env)) {
    case 'cd':
      return cdNaming(config)
    case 'sandbox':
      return sandboxNaming(config)
    case 'preview':
      return previewNaming(config)
  }
}
