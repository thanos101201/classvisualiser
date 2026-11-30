import { readDeclarationKind } from './nodeDetails'
import type { MethodMetadata } from '../types/method'
import type {
  DeclarationKindName,
  NodeStore,
  RelationsMap,
} from '../types/treeNode'

export type SearchKind =
  | 'class'
  | 'interface'
  | 'record'
  | 'abstract'
  | 'method'

export type NameSearchResult =
  | { status: 'empty' }
  | { status: 'none'; message: string }
  | {
      status: 'ok'
      visibleIds: string[]
      matchIds: string[]
      focusId: string
      message: string
    }

const KIND_PLURAL: Record<Exclude<SearchKind, 'method'>, string> = {
  class: 'classes',
  interface: 'interfaces',
  record: 'records',
  abstract: 'abstract classes',
}

const KIND_SINGULAR: Record<Exclude<SearchKind, 'method'>, string> = {
  class: 'class',
  interface: 'interface',
  record: 'record',
  abstract: 'abstract class',
}

function includesName(name: string | undefined, query: string): boolean {
  return !!name && name.toLowerCase().includes(query)
}

function cacheHasDeclarationKinds(nodeStore: NodeStore): boolean {
  return Object.values(nodeStore).some((node) => readDeclarationKind(node) != null)
}

function matchesTypeKind(
  kind: DeclarationKindName | null,
  search: Exclude<SearchKind, 'method'>,
  legacyCache: boolean,
): boolean {
  if (search === 'class') {
    if (kind == null) return legacyCache
    return kind === 'Class'
  }
  if (kind == null) return false
  if (search === 'interface') return kind === 'Interface'
  if (search === 'record') return kind === 'Record'
  return kind === 'AbstractClass'
}

/** The matched type plus its direct parents and children. */
export function typeNeighborhood(
  typeHash: string,
  relations: RelationsMap,
  nodeStore: NodeStore,
): Set<string> {
  const ids = new Set<string>([typeHash])
  const node = nodeStore[typeHash]

  for (const child of relations[typeHash] ?? []) ids.add(child)
  for (const child of node?.Children ?? []) ids.add(child)

  for (const [parent, children] of Object.entries(relations)) {
    if (children.includes(typeHash)) ids.add(parent)
  }
  for (const parent of node?.Parents ?? []) ids.add(parent)

  return ids
}

export function searchGraphByName(input: {
  query: string
  kind: SearchKind
  nodeStore: NodeStore
  relations: RelationsMap
  methods: MethodMetadata[]
}): NameSearchResult {
  const query = input.query.trim().toLowerCase()
  if (!query) return { status: 'empty' }

  const legacyCache = !cacheHasDeclarationKinds(input.nodeStore)
  const seeds = new Set<string>()

  if (input.kind === 'method') {
    if (!input.methods.length) {
      return {
        status: 'none',
        message:
          'No method index is loaded. Re-run analyze so *MethodIndex.json exists, then reload.',
      }
    }

    const matchedNames = new Set<string>()
    for (const method of input.methods) {
      if (!includesName(method.name, query)) continue
      seeds.add(method.typeHash)
      matchedNames.add(method.name)
    }

    if (!seeds.size) {
      return { status: 'none', message: `No methods match "${input.query.trim()}".` }
    }

    return finish(seeds, input.relations, input.nodeStore, describeMethods(seeds.size, matchedNames.size))
  }

  if (legacyCache && input.kind !== 'class') {
    return {
      status: 'none',
      message:
        'This cache has no declaration kinds. Re-run analyze to search interfaces, records, and abstract classes. Classes can still be searched by name.',
    }
  }

  for (const node of Object.values(input.nodeStore)) {
    if (!node.HashName || !includesName(node.Name, query)) continue
    if (!matchesTypeKind(readDeclarationKind(node), input.kind, legacyCache))
      continue
    seeds.add(node.HashName)
  }

  if (!seeds.size) {
    return {
      status: 'none',
      message: `No ${KIND_PLURAL[input.kind]} match "${input.query.trim()}".`,
    }
  }

  const message =
    seeds.size === 1
      ? `1 ${KIND_SINGULAR[input.kind]} matches. Showing it with its parents and children.`
      : `${seeds.size} ${KIND_PLURAL[input.kind]} match. Showing them with their parents and children.`

  return finish(seeds, input.relations, input.nodeStore, message)
}

function describeMethods(typeCount: number, methodCount: number): string {
  const methodLabel = methodCount === 1 ? 'method' : 'methods'
  const typeLabel = typeCount === 1 ? 'type' : 'types'
  return `${methodCount} ${methodLabel} on ${typeCount} ${typeLabel}. Showing those types with their parents and children.`
}

function finish(
  seeds: Set<string>,
  relations: RelationsMap,
  nodeStore: NodeStore,
  message: string,
): NameSearchResult {
  const visible = new Set<string>()
  for (const seed of seeds) {
    for (const id of typeNeighborhood(seed, relations, nodeStore)) visible.add(id)
  }
  const matchIds = [...seeds]
  return {
    status: 'ok',
    visibleIds: [...visible],
    matchIds,
    focusId: matchIds[0],
    message,
  }
}
