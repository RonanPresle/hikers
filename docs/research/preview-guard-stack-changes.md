# What the Hikers stack must change for the preview Guard Hook and exec role

Research for [#224](https://github.com/RonanPresle/hikers/issues/224). Facts only: the design choices go to the config ticket.

Sources, read at:

- Hikers `origin/main` `938358a`: `infra/src/hikers-stack.ts`, `infra/bin/hikers.ts`, `infra/src/naming.ts`, `infra/src/types/config.ts`, `infra/config/*.json5`, `infra/cdk.json`.
- platform-infra `main` `aad8ede`: `infra/src/preview/README.md`, `guard-rules.ts`, `chain.ts`, `naming.ts`, `catalog/*.ts`, `infra/config/preview/config.dev.json5`, `infra/src/auth/stack.ts`, `infra/bin/platform.ts`.

All platform-infra paths below are relative to `infra/src/` unless they start with `infra/`.

## Method

1. A throwaway CDK app (not committed) built `HikersStack` as `pr-1-hikers`: config `{ env: 'pr-1', app: 'hikers', authEnv: 'dev', localCallbackUrls: ['http://localhost:5173'], account: '288497659558', region: 'ca-central-1' }`, cast past the zod schema, with the `DefaultStackSynthesizer` block from the README (`README.md:92-103`). The stack code was not edited.
2. The rules file was generated with `generatePreviewRules` (`guard-rules.ts:19`) from the hikers entry of `infra/config/preview/config.dev.json5`, as `stack.ts:155` does.
3. Inputs were shaped like the test inputs in `guard-rules.test.ts:47-56`: one STACK input (template plus `HookContext` with `TargetName: STACK`, `TargetLogicalId: pr-1-hikers`, `InvocationPoint: CREATE_PRE_PROVISION`), and one RESOURCE input per `AWS::IAM::Role`.
4. `cfn-guard validate` (cfn-guard 3.4.0) ran on the template as is, then on a second synth with the fixes applied through CDK Aspects (role `Path` and `PermissionsBoundary`, table `RemovalPolicy.DESTROY`, SSM parameter default switched to the preview pool), and `new App({ analyticsReporting: false })`.
5. Exec-role and boundary findings come from reading the generated statements (`chain.ts:66-80`, `catalog/*.ts`). Nothing was deployed and no AWS API was called, so IAM findings are not runtime-tested.

## Template as it stands

Resource types of the synthesized `pr-1-hikers`: `ApiGatewayV2::Api` 1, `Authorizer` 1, `Integration` 10, `Route` 10, `Stage` 1, `CDK::Metadata` 1, `Cognito::ManagedLoginBranding` 1, `Cognito::UserPoolClient` 1, `DynamoDB::Table` 1, `IAM::Policy` 9, `IAM::Role` 10, `Lambda::Function` 10, `Lambda::Permission` 10, `Logs::LogGroup` 10. No custom resource and no `Custom::LogRetention` (each function gets an explicit `LogGroup`, `hikers-stack.ts:209-212`).

`cfn-guard validate` results:

| Rule | Input | Before | After fixes |
|---|---|---|---|
| `stack_name` | stack | PASS | PASS |
| `allowed_types_0` | stack | FAIL (`CDKMetadata`) | PASS |
| `lambda_function_named` | stack | PASS | PASS |
| `lambda_permission_principal` | stack | PASS | PASS |
| `log_group_named` | stack | PASS | PASS |
| `apigwv2_api_owned` | stack | PASS | PASS |
| `cognito_branding_client_owned` | stack | PASS | PASS |
| `dynamodb_table_removable` | stack | FAIL (`DeletionPolicy: Retain`) | PASS |
| `cognito_client_properties` | stack | FAIL (`UserPoolId`, `CallbackURLs[0]`, `LogoutURLs[0]`) | FAIL (`CallbackURLs[0]`, `LogoutURLs[0]`) |
| `role_path` | each of 10 roles | FAIL (no `Path`) | PASS |
| `iam_role_boundary` | each of 10 roles | FAIL (no `PermissionsBoundary`) | PASS |

With the callback and logout URLs also set to literal strings, all 11 inputs pass. A `DELETE_PRE_PROVISION` STACK input of the template as it stands gives SKIP on every rule.

## Required changes

### 1. Stack name and resource names: `pr-<n>-hikers`, `pr-<n>-hikers-*`

- Refused by: `stack_name`, `^pr-[0-9]+-(hikers)$` on `HookContext.TargetLogicalId` (`guard-rules.ts:25-28`); `allowed_types_0` only applies to that name (`guard-rules.ts:36-37`). The cdk-deploy role only acts on `stack/pr-*-hikers/*` (`chain-statements.ts:14-15`, `deploy-roles.ts:71`). The exec role scopes functions, log groups and tables by `pr-*-hikers-*` (`catalog/lambda-logs.ts:3-4`, `catalog/dynamodb-table.ts:32-35`, `naming.ts:64-66`). The Guard rules check the `pr-<n>-` prefix of `FunctionName` and `/aws/lambda/pr-<n>-` of `LogGroupName` (`catalog/lambda-logs.ts:44-49`, `96-101`).
- In Hikers: `stackName()` is `<env>-<app>` and `resourceName()` is `<stackName>-<purpose>` (`infra/src/naming.ts:5-11`); `HikersStack` sets `stackName: stackName(props.config)` (`infra/src/hikers-stack.ts:36`); `env` must be one of `dev`, `rpesandbox` (`infra/src/types/config.ts:3`, `infra/src/config.ts` rejects anything else); `bin/hikers.ts:9-10` reads `env` from context. Nothing today yields `pr-<n>-hikers`. Once the stack name is `pr-<n>-hikers`, `resourceName()` already gives `pr-<n>-hikers-<purpose>` for functions, log groups (`/aws/lambda/pr-<n>-hikers-<purpose>`), the table, the API and the client, and those pass. Lives in: config and/or naming, and bin.

### 2. Synthesizer

- Required by: the consumer contract (`README.md:90-103`): asset bucket `dev-platform-infra-preview-assets-${AWS::AccountId}-cac1`, prefix `hikers/`, the `preview-hikers-file-publish`, `-cdk-deploy`, `-cfn-exec` roles, `/dev/platform-infra/preview/bootstrap-version`, `generateBootstrapVersionRule: false`, `useLookupRoleForStackOperations: false`. The exec role reads assets only under `hikers/*` (`chain.ts:75`).
- In Hikers: `bin/hikers.ts:10` passes no synthesizer, so the default bootstrap roles and bucket are used. `HikersStackProps extends StackProps` and the constructor spreads `props` into `super` (`hikers-stack.ts:23-39`), so a `synthesizer` given in bin reaches the stack without a stack change. Verified: with the block above, every function's `Code.S3Key` is `hikers/<hash>.zip` and the asset manifest targets the preview bucket with the file-publish role. Lives in: bin.

### 3. No `AWS::CDK::Metadata`

- Refused by: `allowed_types_0` (`guard-rules.ts:30-39`); `AWS::CDK::Metadata` is not exempt (`README.md:13`, `105`).
- Observed: passing `context: { 'aws:cdk:version-reporting': false }` to `new App()` still emits `CDKMetadata` under `cdk synth` (the CLI's context wins). These remove it: `new App({ analyticsReporting: false })`, or `cdk synth --no-version-reporting` (CLI option, same as `"versionReporting": false` in `cdk.json`). Today `infra/cdk.json` sets neither. Lives in: bin or `cdk.json`/CLI flags.

### 4. Lambda roles: path `/preview/hikers/pr-<n>/` and boundary `preview-hikers-boundary`

- Refused by:
  - Guard `role_path`: `Path` equals `/preview/<repo>/pr-<n>/`, both parts read from the stack ID (`guard-rules.ts:44-51`).
  - Guard `iam_role_boundary`: `PermissionsBoundary` minus `arn:<partition>:iam::<account>:policy/` equals `preview-hikers-boundary` (`catalog/iam.ts:42-47`).
  - Exec role: `iam:CreateRole`, `AttachRolePolicy`, `UpdateAssumeRolePolicy`, `PutRolePolicy`, `DeleteRolePolicy` only on `role/preview/hikers/*` with `iam:PermissionsBoundary` set to the boundary (`catalog/iam.ts:12-19`, `24`, `53`); `iam:PassRole` to Lambda only on `role/preview/hikers/*` (`catalog/iam.ts:31-36`, `catalog/lambda-logs.ts:26-31`).
- In Hikers: the 10 roles are the implicit `ServiceRole`s of the `NodejsFunction`s (`hikers-stack.ts:213-223`), with no `Path` and no `PermissionsBoundary`. The 9 `AWS::IAM::Policy` resources are the `DefaultPolicy`s from `dataTable.grant*` (`hikers-stack.ts:180-197`); they attach to those roles. Verified: setting `CfnRole.path` and `CfnRole.permissionsBoundary` through an Aspect makes all 10 role inputs pass. The PR number must reach the stack to build the path. Lives in: stack (or an Aspect applied from bin), fed by config.
- Not refused: each role also attaches the AWS managed `AWSLambdaBasicExecutionRole` (allowed by `AttachRolePolicy` under the boundary condition). At runtime the boundary allows only log writes on `/aws/lambda/pr-*-hikers-*` and DynamoDB data actions on `table/pr-*-hikers-*` (`catalog/lambda-logs.ts:35-41`, `catalog/dynamodb-table.ts:56`), which covers what the functions do today (`TABLE_NAME` grants).

### 5. DynamoDB table: no `Retain`

- Refused by: `dynamodb_table_removable`: no `DeletionProtectionEnabled: true` and no `DeletionPolicy: Retain` (`catalog/dynamodb-table.ts:41-49`).
- In Hikers: `removalPolicy` is `DESTROY` only for `env === 'rpesandbox'`, otherwise `RETAIN` (`hikers-stack.ts:177-178`), so the template carries `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain`. Deletion protection is not set (passes). Point-in-time recovery off (no rule). Lives in: stack, keyed on config.

### 6. Cognito client: the preview pool

- Refused by:
  - Guard `cognito_client_properties`: `UserPoolId` must be `{{resolve:ssm:/<env>/platform-infra/preview-auth/user-pool-id}}` or a `Ref` to a parameter whose `Default` is `/<env>/platform-infra/preview-auth/user-pool-id` (`catalog/cognito-client.ts:8-9`, `25-27`).
  - Exec role: client and branding actions only on `userpool/{{resolve:ssm:/dev/platform-infra/preview-auth/user-pool-id}}` (`catalog/cognito-client.ts:3`, `60-75`, `naming.ts:43-50`). The shared pool's client calls would be denied.
- In Hikers: the pool id is read from `/${authEnv}/shared/auth/user-pool-id` (`hikers-stack.ts:71-74`). Verified: `StringParameter.valueForStringParameter` emits a `Ref` to an `AWS::SSM::Parameter::Value<String>` parameter whose `Default` is the path, so switching the path to `/dev/platform-infra/preview-auth/user-pool-id` passes. The same `userPoolId` feeds the branding (`hikers-stack.ts:99-103`), the JWT authorizer issuer (`hikers-stack.ts:108-115`) and `COGNITO_USER_POOL_ID` (`hikers-stack.ts:104`), so they follow. The preview pool is `<env>-platform-infra-preview-auth`, which publishes `/<env>/platform-infra/preview-auth/user-pool-id` and `/<env>/platform-infra/preview-auth/domain` (`infra/bin/platform.ts:36-43`, `auth/stack.ts:57-64`). Lives in: stack (path is hard-coded under `shared/auth`), fed by config.

### 7. Cognito client: callback and logout URLs

- Refused by: `cognito_client_properties`: every `CallbackURLs` and `LogoutURLs` item must match `^(https://<host>.execute-api.<region>.amazonaws.com(/...)?|http://localhost(:port)?(/...)?)$` (`catalog/cognito-client.ts:6`, `33-34`).
- In Hikers: item 0 of both lists is `api.apiEndpoint` (`hikers-stack.ts:80`, `88-89`), which synthesizes to `{"Fn::GetAtt": ["Api…", "ApiEndpoint"]}`. cfn-guard 3.4.0 cannot compare a map to a regex (`PathAwareValues are not comparable map, Regex`), so the item fails. The STACK input holds unresolved intrinsics (`catalog/cognito-client.ts:12-13`, `catalog/apigatewayv2.ts:7-8`). Also tested and also FAIL: `Fn::Sub "https://${Api}.execute-api.ca-central-1.amazonaws.com"`, `Fn::Sub` with `${AWS::Region}.${AWS::URLSuffix}`, and the equivalent `Fn::Join`. Only a literal string passed. The comment "A `Fn::Sub` string is judged on its literal text" (`catalog/cognito-client.ts:5`) does not hold under cfn-guard 3.4.0 offline; whether the Hook service pre-resolves anything could not be checked without AWS. No `Fn::Sub` case exists in `catalog/cognito-client.test.ts`. As written, a client whose URLs reference the in-template API is refused. Lives in: stack, and possibly platform-infra (the rule).
- `http://localhost:5173` (`infra/config/config.dev.json5`) passes. The Hikers schema also accepts `127.0.0.1` and `[::1]` loopback URLs (`infra/src/types/config.ts:5-10`); the Guard pattern accepts only `localhost`.
- Not refused: `ClientName` `pr-1-hikers-web-client`; `GenerateSecret: false`; flows `code`; scopes `openid`, `email`; providers `COGNITO`; `ExplicitAuthFlows` `ALLOW_USER_SRP_AUTH`; token validity, revocation, refresh-token rotation and `PreventUserExistenceErrors` (no rule on them, `catalog/cognito-client.ts:16-38`); no `AnalyticsConfiguration`. Branding `ClientId` is a `Ref` to the in-template client (passes `cognito_branding_client_owned`).

## Checked, nothing to change for the Hook or exec role

- API Gateway: every `Integration`, `Route`, `Authorizer`, `Stage` has `ApiId: {"Ref": "Api…"}` to the in-template `AWS::ApiGatewayV2::Api` (`apigwv2_api_owned` PASS, `catalog/apigatewayv2.ts:10-17`). The exec role allows `apigateway:*` verbs on `/apis`, `/apis/*`, `/tags/*` (`catalog/apigatewayv2.ts:25`).
- `AWS::Lambda::Permission`: all 10 have `Principal: apigateway.amazonaws.com` (PASS, `catalog/lambda-logs.ts:67-71`; exec role condition `catalog/lambda-logs.ts:58-61`).
- Log groups: explicit `/aws/lambda/<function name>` with one-month retention (`hikers-stack.ts:209-212`); the exec role has `PutRetentionPolicy` (`catalog/lambda-logs.ts:80-89`).
- SSM reads at deploy time: the exec role has `ssm:GetParameters` on `/dev/platform-infra/*` and `/dev/shared/*` (`chain.ts:71`, `77`), so both `/dev/shared/auth/domain` (`hikers-stack.ts:75-78`) and `/dev/platform-infra/preview-auth/*` resolve. No Guard rule reads template `Parameters` except the client's pool parameter.
- Delete: every rule SKIPs on `DELETE_PRE_PROVISION`.

## Related facts, not refusals

- Domain: `COGNITO_DOMAIN` comes from `/<authEnv>/shared/auth/domain` (`hikers-stack.ts:75-78`, `106`), the shared pool's domain. The preview pool's domain is at `/<env>/platform-infra/preview-auth/domain` (`auth/stack.ts:62-64` with the prefix from `infra/bin/platform.ts:41`). Neither the Hook nor the exec role refuses the shared read; only the pool id is checked.
- Log groups keep CDK's default `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain` (no rule on it). After teardown they stay; a later `pr-<n>-hikers` with the same number creates log groups of the same names. The exec role has `logs:DeleteLogGroup` (`catalog/lambda-logs.ts:87`), so `DESTROY` would be allowed.
- platform-infra, outside Hikers: the boundary condition is `StringEquals` with `arn:*:iam::*:policy/preview-hikers-boundary` (`catalog/iam.ts:17`, asserted in `catalog/iam.test.ts:16`, `31`). IAM `StringEquals` does not expand `*` (wildcards need `StringLike`), and the request value is the concrete ARN `arn:aws:iam::288497659558:policy/preview-hikers-boundary`. Read as written, `CreateRole`, `AttachRolePolicy`, `UpdateAssumeRolePolicy`, `PutRolePolicy` and `DeleteRolePolicy` would be denied for any Hikers role, whatever Hikers changes. Not verified against AWS.
