// CloudFront Function (cloudfront-js-2.0) source. Plain JS so it is deployed
// exactly as written, independently of the TypeScript transpiler.
// Routes without a file extension (SPA routes) are rewritten to /index.html.
export const spaRewriteFunctionCode = `function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var lastSegment = uri.slice(uri.lastIndexOf('/') + 1);
  if (uri !== '/' && lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}`
