import type { ICommandHooks } from 'aws-cdk-lib/aws-lambda-nodejs'

/** Copies the built web app into `web/` next to the bundled handler. */
export function webCommandHooks(webAssetPath: string): ICommandHooks {
  return {
    beforeBundling: () => [],
    beforeInstall: () => [],
    afterBundling: (_inputDir, outputDir) => [
      `mkdir -p "${outputDir}/web"`,
      `cp -R "${webAssetPath}/." "${outputDir}/web"`,
    ],
  }
}
