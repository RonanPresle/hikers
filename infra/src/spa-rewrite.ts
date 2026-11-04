export function rewriteUri(uri: string): string {
  const lastSegment = uri.slice(uri.lastIndexOf('/') + 1)
  return uri === '/' || lastSegment.includes('.') ? uri : '/index.html'
}

// CloudFront Function (cloudfront-js-2.0) source, embedding rewriteUri as single source of truth.
export const spaRewriteFunctionCode = `${rewriteUri.toString()}
function handler(event) {
  var request = event.request;
  request.uri = rewriteUri(request.uri);
  return request;
}`
