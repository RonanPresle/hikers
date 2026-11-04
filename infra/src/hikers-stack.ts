import { CfnOutput, Stack, Tags, type StackProps } from 'aws-cdk-lib'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import * as s3 from 'aws-cdk-lib/aws-s3'
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment'
import type { Construct } from 'constructs'
import type { HikersConfig } from './types/config.ts'
import { resourceName, stackName } from './naming.ts'
import { spaRewriteFunctionCode } from './spa-rewrite.ts'

export interface HikersStackProps extends StackProps {
  config: HikersConfig
  /** Directory of the built web app (web/dist). */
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

    const bucket = new s3.Bucket(this, 'WebBucket', {
      bucketNamePrefix: resourceName(props.config, 'web'),
      bucketNamespace: s3.BucketNamespace.ACCOUNT_REGIONAL,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
    })

    const spaRewrite = new cloudfront.Function(this, 'WebSpaRewrite', {
      functionName: resourceName(props.config, 'web-spa-rewrite'),
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(spaRewriteFunctionCode),
    })

    const distribution = new cloudfront.Distribution(this, 'WebDistribution', {
      comment: resourceName(props.config, 'web'),
      defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [
          { function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
    })

    new s3deploy.BucketDeployment(this, 'WebDeployment', {
      sources: [s3deploy.Source.asset(props.webAssetPath)],
      destinationBucket: bucket,
      distribution,
      distributionPaths: ['/*'],
    })

    new CfnOutput(this, 'WebUrl', { value: `https://${distribution.distributionDomainName}` })
  }
}
