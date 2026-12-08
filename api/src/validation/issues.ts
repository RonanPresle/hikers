import type { z } from 'zod'
import type { ValidationIssue } from '../http/responses.ts'

type ZodIssue = z.core.$ZodIssue

// A string's bound is a length; any other bound is a value.
const lowerBound = (path: string, issue: z.core.$ZodIssueTooSmall): ValidationIssue => issue.origin === 'string'
  ? { path, code: 'too_short', min: Number(issue.minimum) }
  : { path, code: 'too_small', min: Number(issue.minimum), inclusive: issue.inclusive ?? true }
const upperBound = (path: string, issue: z.core.$ZodIssueTooBig): ValidationIssue => issue.origin === 'string'
  ? { path, code: 'too_long', max: Number(issue.maximum) }
  : { path, code: 'too_big', max: Number(issue.maximum), inclusive: issue.inclusive ?? true }

const toIssues = (issue: ZodIssue): ValidationIssue[] => {
  const path = issue.path.join('.')
  switch (issue.code) {
    case 'too_small': return [lowerBound(path, issue)]
    case 'too_big': return [upperBound(path, issue)]
    case 'unrecognized_keys':
      return issue.keys.map((key) => ({ path: [...issue.path, key].join('.'), code: 'unknown_field' }))
    case 'invalid_type':
    case 'invalid_format':
      return [{ path, code: issue.code }]
    case 'not_multiple_of':
    case 'invalid_union':
    case 'invalid_key':
    case 'invalid_element':
    case 'invalid_value':
    case 'custom':
      return [{ path, code: 'invalid' }]
  }
}

/** The API's validation contract: a code per refused field, never wording (the web owns it). */
export const validationIssues = (error: z.ZodError): ValidationIssue[] => error.issues.flatMap(toIssues)
