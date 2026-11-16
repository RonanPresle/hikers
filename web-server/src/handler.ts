import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { contentType } from 'mime-types'

export const createHandler =
  (webRoot: string) =>
  async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
    const relativePath = extname(event.rawPath) ? event.rawPath : 'index.html'
    const filePath = join(webRoot, relativePath)
    return {
      statusCode: 200,
      headers: { 'content-type': contentType(extname(filePath)) || 'application/octet-stream' },
      body: await readFile(filePath, 'utf8'),
      isBase64Encoded: false,
    }
  }
