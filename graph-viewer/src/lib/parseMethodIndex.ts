import type { MethodMetadata } from '../types/method'

function stringField(
  row: Record<string, unknown>,
  camel: string,
  pascal: string,
): string | null {
  const value = row[camel] ?? row[pascal]
  return typeof value === 'string' && value.length > 0 ? value : null
}

/** Method index files are a hash → metadata map (PascalCase on disk, camelCase from the API). */
export function parseMethodIndex(raw: unknown): MethodMetadata[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []

  const methods: MethodMetadata[] = []
  for (const value of Object.values(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const row = value as Record<string, unknown>
    const methodHash = stringField(row, 'methodHash', 'MethodHash')
    const typeHash = stringField(row, 'typeHash', 'TypeHash')
    const name = stringField(row, 'name', 'Name')
    if (!methodHash || !typeHash || !name) continue
    methods.push({
      methodHash,
      typeHash,
      name,
      filePath: stringField(row, 'filePath', 'FilePath') ?? '',
      bodySpan: { startLine: 0, startColumn: 0, endLine: 0, endColumn: 0 },
      calls: [],
    })
  }
  return methods
}
