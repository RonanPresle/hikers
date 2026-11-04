export function rewriteUri(uri: string): string {
  const lastSegment = uri.slice(uri.lastIndexOf('/') + 1)
  return uri === '/' || lastSegment.includes('.') ? uri : '/index.html'
}
