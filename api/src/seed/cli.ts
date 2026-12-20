import { getDefaultClient } from '../db/client.ts'
import { seedTable } from './seed.ts'

/** Parses `<table>` from the command line arguments; throws a usage error otherwise. */
export const parseTableName = (args: readonly string[]): string => {
  const [tableName, ...rest] = args
  if (!tableName || rest.length > 0) throw new Error('Usage: pnpm seed <table>')
  return tableName
}

const main = async (): Promise<void> => {
  const tableName = parseTableName(process.argv.slice(2))
  const { parks, trails } = await seedTable(getDefaultClient(), tableName)
  process.stdout.write(`Seeded ${parks} parks and ${trails} trails into ${tableName}\n`)
}

// Run only as the entry point, so tests can import parseTableName.
if (process.argv[1] === import.meta.filename) {
  main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
    process.exitCode = 1
  })
}
