import type { Reporter, TestCase, TestError, TestResult, TestStep } from '@playwright/test/reporter'

/** Replaces the e2e password, bearer headers and JWTs (three or five parts) with `***`. */
export const redact = (text: string, password: string): string =>
  [JSON.stringify(password).slice(1, -1), password]
    .reduce((result, secret) => (secret ? result.replaceAll(secret, '***') : result), text)
    .replace(/Bearer\s+(?!\*)[\w.~+/=-]+/g, 'Bearer ***')
    .replace(/eyJ[\w-]+(?:\.[\w-]*)+[\w-]/g, '***')

/**
 * Keeps secrets out of the report and logs, which are public: CI uploads the HTML report. List it first:
 * the reporters after it receive the same objects, already redacted.
 */
export default class RedactingReporter implements Reporter {
  private readonly clean = (text: string): string => redact(text, process.env.E2E_USER_PASSWORD ?? '')

  printsToStdio(): boolean {
    return false
  }

  onTestEnd(_test: TestCase, result: TestResult): void {
    if (result.error) this.cleanError(result.error)
    for (const error of result.errors) this.cleanError(error)
    for (const step of result.steps) this.cleanStep(step)
    result.stdout = result.stdout.map((chunk) => this.clean(String(chunk)))
    result.stderr = result.stderr.map((chunk) => this.clean(String(chunk)))
    // Page snapshots (`error-context`) hold what was typed in every field: only screenshots, which mask it, stay.
    result.attachments = result.attachments.filter(({ contentType }) => contentType === 'image/png')
  }

  onError(error: TestError): void {
    this.cleanError(error)
  }

  private cleanError(error: TestError): void {
    if (error.message !== undefined) error.message = this.clean(error.message)
    if (error.stack !== undefined) error.stack = this.clean(error.stack)
    if (error.value !== undefined) error.value = this.clean(error.value)
    if (error.snippet !== undefined) error.snippet = this.clean(error.snippet)
    if (error.cause) this.cleanError(error.cause)
  }

  private cleanStep(step: TestStep): void {
    step.title = this.clean(step.title)
    if (step.error) this.cleanError(step.error)
    step.attachments = step.attachments.filter(({ contentType }) => contentType === 'image/png')
    for (const child of step.steps) this.cleanStep(child)
  }
}
