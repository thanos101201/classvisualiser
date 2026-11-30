import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { GraphViewer3D } from './components/GraphViewer3D'
import { MethodCallGraphPanel } from './components/MethodCallGraphPanel'
import { NodeDetailPanel } from './components/NodeDetailPanel'
import { buildGraphData, listProjects } from './lib/buildGraphData'
import { readGraphFromJsonFile } from './lib/loadGraphFromFile'
import { loadSolutionFromBrowsedFiles } from './lib/loadSolutionFromFiles'
import { findNodeByHash } from './lib/findNodeByHash'
import {
  searchGraphByName,
  type SearchKind,
} from './lib/searchNeighborhood'
import {
  listSolutionBundles,
  loadSolutionBundle,
  type SolutionBundleManifest,
} from './lib/solutionBundle'
import type { MethodMetadata } from './types/method'
import type {
  GraphNode,
  NodeStore,
  ProjectsNodeIndex,
  RelationsMap,
} from './types/treeNode'
import './App.css'

const REPO_BASE = `${import.meta.env.BASE_URL}repository`.replace(/\/$/, '')

function App() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [projectsIndex, setProjectsIndex] = useState<ProjectsNodeIndex | null>(
    null,
  )
  const [relations, setRelations] = useState<RelationsMap | null>(null)
  const [nodeStore, setNodeStore] = useState<NodeStore | null>(null)
  const [bundleLabel, setBundleLabel] = useState<string>('')
  const [project, setProject] = useState<string>('')
  const [selected, setSelected] = useState<GraphNode | null>(null)
  const [hashQuery, setHashQuery] = useState('')
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null)
  const [showOrphanNodes, setShowOrphanNodes] = useState(false)
  const [solutionBundles, setSolutionBundles] = useState<
    SolutionBundleManifest[]
  >([])
  const [activeBundleFolder, setActiveBundleFolder] = useState<string>('')
  const [graphSource, setGraphSource] = useState<'repository' | 'local'>(
    'repository',
  )
  const [activeMethodHash, setActiveMethodHash] = useState<string | null>(null)
  const [methods, setMethods] = useState<MethodMetadata[]>([])
  const [searchKind, setSearchKind] = useState<SearchKind>('class')
  const [nameQuery, setNameQuery] = useState('')
  const [nameFeedback, setNameFeedback] = useState<string | null>(null)
  const [nameFeedbackTone, setNameFeedbackTone] = useState<'ok' | 'error'>('error')
  const [visibleIds, setVisibleIds] = useState<string[] | null>(null)
  const [matchIds, setMatchIds] = useState<string[]>([])
  const [focusNonce, setFocusNonce] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const clearSelection = useCallback(() => {
    setSelected(null)
    setHighlightId(null)
    setSearchFeedback(null)
  }, [])

  const applySolution = useCallback(
    (
      data: {
        relations: RelationsMap
        projectsIndex: ProjectsNodeIndex
        nodeStore: NodeStore
        label: string
        methods?: MethodMetadata[]
      },
      source: 'repository' | 'local',
    ) => {
      setRelations(data.relations)
      setProjectsIndex(data.projectsIndex)
      setNodeStore(data.nodeStore)
      setBundleLabel(data.label)
      setMethods(data.methods ?? [])
      setVisibleIds(null)
      setMatchIds([])
      setNameFeedback(null)
      setGraphSource(source)
      const projects = listProjects(data.projectsIndex)
      setProject((prev) =>
        prev && projects.includes(prev) ? prev : (projects[0] ?? ''),
      )
      clearSelection()
    },
    [clearSelection],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const bundles = await listSolutionBundles(REPO_BASE)
        if (cancelled) return

        setSolutionBundles(bundles)

        if (!bundles.length) {
          setError(
            'No solution folder in repository/ (expected e.g. Aimmy2/Aimmy2.json + Aimmy2.sln.json). Use Browse to load files.',
          )
          return
        }

        const initial = bundles[0]
        setActiveBundleFolder(initial.folder)
        const bundle = await loadSolutionBundle(REPO_BASE, initial)
        if (cancelled) return

        applySolution(
          {
            relations: bundle.relations,
            projectsIndex: bundle.projectsIndex,
            nodeStore: bundle.nodeStore,
            label: `${initial.folder}/`,
            methods: bundle.methods,
          },
          'repository',
        )
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load graph data')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applySolution])

  const loadRepositoryBundle = useCallback(
    async (folder: string) => {
      const manifest = solutionBundles.find((b) => b.folder === folder)
      if (!manifest) return

      setLoading(true)
      setError(null)
      setActiveBundleFolder(folder)
      try {
        const bundle = await loadSolutionBundle(REPO_BASE, manifest)
        applySolution(
          {
            relations: bundle.relations,
            projectsIndex: bundle.projectsIndex,
            nodeStore: bundle.nodeStore,
            label: `${folder}/`,
            methods: bundle.methods,
          },
          'repository',
        )
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load solution')
      } finally {
        setLoading(false)
      }
    },
    [applySolution, solutionBundles],
  )

  const graphData = useMemo(() => {
    if (!relations) {
      return { nodes: [], links: [] }
    }
    const hashes =
      projectsIndex && project ? (projectsIndex[project] ?? []) : []
    return buildGraphData(relations, hashes, nodeStore, {
      includeOrphanProjectNodes: showOrphanNodes,
      onlyNodeIds: visibleIds ? new Set(visibleIds) : undefined,
    })
  }, [projectsIndex, relations, project, nodeStore, showOrphanNodes, visibleIds])

  const projects = useMemo(
    () => (projectsIndex ? listProjects(projectsIndex) : []),
    [projectsIndex],
  )

  const matchIdSet = useMemo(() => new Set(matchIds), [matchIds])

  const focusNode = useCallback((hash: string) => {
    const graphNode = graphData.nodes.find((n) => n.id === hash)
    if (graphNode) {
      setSelected(graphNode)
      setHighlightId(hash)
      setHashQuery(hash)
      setSearchFeedback(null)
      return
    }
    const meta = nodeStore?.[hash]
    setSelected({
      id: hash,
      label: meta?.Name ?? hash.slice(0, 8),
      nameSpace: meta?.NameSpace,
      filePaths: meta?.FilePaths,
      type: meta?.Type,
      val: 1,
    })
    setHighlightId(hash)
    setHashQuery(hash)
  }, [graphData.nodes, nodeStore])

  const handleNodeClick = useCallback(
    (node: GraphNode | null) => {
      if (!node) {
        setSelected(null)
        setHighlightId(null)
        return
      }
      setActiveMethodHash(null)
      focusNode(node.id)
    },
    [focusNode],
  )

  const handleHashSearch = useCallback(
    (e: FormEvent) => {
      e.preventDefault()
      const result = findNodeByHash(graphData.nodes, hashQuery)
      switch (result.status) {
        case 'empty':
          setHighlightId(null)
          setSearchFeedback(null)
          break
        case 'found':
          focusNode(result.node.id)
          break
        case 'not_found':
          setHighlightId(null)
          setSearchFeedback('No node with that hash in this project.')
          break
        case 'ambiguous':
          setHighlightId(null)
          setSearchFeedback(
            `${result.count} nodes match — enter a longer or full hash.`,
          )
          break
      }
    },
    [graphData.nodes, hashQuery, focusNode],
  )

  const handleNameSearch = useCallback(
    (e: FormEvent) => {
      e.preventDefault()
      if (!nodeStore || !relations) return

      const result = searchGraphByName({
        query: nameQuery,
        kind: searchKind,
        nodeStore,
        relations,
        methods,
      })

      if (result.status === 'empty') {
        setNameFeedbackTone('error')
        setNameFeedback('Enter a name to search.')
        return
      }
      if (result.status === 'none') {
        setNameFeedbackTone('error')
        setNameFeedback(result.message)
        return
      }

      setVisibleIds(result.visibleIds)
      setMatchIds(result.matchIds)
      setNameFeedbackTone('ok')
      setNameFeedback(result.message)
      setFocusNonce((n) => n + 1)
      focusNode(result.focusId)
    },
    [focusNode, methods, nameQuery, nodeStore, relations, searchKind],
  )

  const clearNameSearch = useCallback(() => {
    setVisibleIds(null)
    setMatchIds([])
    setNameFeedback(null)
    setHighlightId(null)
  }, [])

  return (
    <div className="app-shell">
      <header className="toolbar">
        <div className="toolbar-title">
          <h1>ProjectExplorer</h1>
          <p className="subtitle">
            Solution bundle: relations + project index + node metadata
          </p>
        </div>
        <form className="name-search" onSubmit={handleNameSearch}>
          <label>
            Search
            <select
              value={searchKind}
              onChange={(e) => setSearchKind(e.target.value as SearchKind)}
            >
              <option value="class">Classes</option>
              <option value="interface">Interfaces</option>
              <option value="record">Records</option>
              <option value="abstract">Abstract classes</option>
              <option value="method">Methods</option>
            </select>
          </label>
          <label>
            Name
            <input
              type="search"
              value={nameQuery}
              placeholder="Name contains…"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => {
                setNameQuery(e.target.value)
                if (nameFeedback) setNameFeedback(null)
              }}
            />
          </label>
          <button type="submit">Search</button>
          {visibleIds && (
            <button type="button" onClick={clearNameSearch}>
              Clear
            </button>
          )}
        </form>
        {nameFeedback && (
          <p
            className={`search-feedback ${nameFeedbackTone === 'ok' ? 'ok' : ''}`}
            role="status"
          >
            {nameFeedback}
          </p>
        )}
        <label className="project-picker graph-file-picker">
          Solution
          <div className="graph-file-row">
            <select
              value={
                graphSource === 'repository' ? activeBundleFolder : ''
              }
              disabled={!solutionBundles.length || graphSource === 'local'}
              onChange={(e) => {
                const folder = e.target.value
                if (folder) loadRepositoryBundle(folder)
              }}
            >
              {solutionBundles.map((b) => (
                <option key={b.folder} value={b.folder}>
                  repository/{b.folder}/
                </option>
              ))}
            </select>
            <button
              type="button"
              className="browse-btn"
              title="Select Aimmy2.json, Aimmy2.sln.json, and *Nodes.json together"
              onClick={() => fileInputRef.current?.click()}
            >
              Browse…
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              multiple
              hidden
              onChange={async (e) => {
                const picked = [...(e.target.files ?? [])]
                e.target.value = ''
                if (!picked.length) return

                setLoading(true)
                setError(null)
                try {
                  if (picked.length >= 2) {
                    const bundle = await loadSolutionFromBrowsedFiles(picked)
                    applySolution(
                      {
                        relations: bundle.relations,
                        projectsIndex: bundle.projectsIndex,
                        nodeStore: bundle.nodeStore,
                        label: bundle.manifest.solutionName,
                        methods: bundle.methods,
                      },
                      'local',
                    )
                  } else {
                    const payload = await readGraphFromJsonFile(picked[0])
                    applySolution(
                      {
                        relations: payload.relations,
                        projectsIndex: {},
                        nodeStore: payload.nodeStore ?? {},
                        label: payload.fileName,
                      },
                      'local',
                    )
                  }
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Could not read files',
                  )
                } finally {
                  setLoading(false)
                }
              }}
            />
          </div>
          {graphSource === 'local' && bundleLabel && (
            <span className="local-file-hint">Local: {bundleLabel}</span>
          )}
        </label>
        <label className="project-picker">
          Project
          <select
            value={project}
            disabled={!projects.length}
            onChange={(e) => {
              setProject(e.target.value)
              clearSelection()
            }}
          >
            {projects.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="orphan-toggle">
          <input
            type="checkbox"
            checked={showOrphanNodes}
            onChange={(e) => {
              setShowOrphanNodes(e.target.checked)
              clearSelection()
            }}
          />
          Show classes without edges
        </label>
        <form className="hash-search" onSubmit={handleHashSearch}>
          <label>
            Hash
            <input
              type="search"
              value={hashQuery}
              placeholder="HashName (full or prefix)"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => {
                setHashQuery(e.target.value)
                if (searchFeedback) setSearchFeedback(null)
              }}
            />
          </label>
          <button type="submit">Find</button>
        </form>
        {searchFeedback && (
          <p className="search-feedback" role="status">
            {searchFeedback}
          </p>
        )}
        <div className="stats">
          {bundleLabel && <span className="graph-file">{bundleLabel}</span>}
          <span>{graphData.nodes.length} nodes</span>
          <span>{graphData.links.length} edges</span>
        </div>
      </header>

      <main className="main">
        {loading && <div className="overlay-msg">Loading repository JSON…</div>}
        {error && <div className="overlay-msg error">{error}</div>}
        {!loading && !error && (
          <GraphViewer3D
            data={graphData}
            selectedId={selected?.id ?? null}
            highlightId={highlightId}
            matchIds={matchIdSet}
            focusNonce={focusNonce}
            onNodeClick={handleNodeClick}
          />
        )}

        {activeMethodHash && activeBundleFolder && (
          <div className="method-graph-overlay">
            <MethodCallGraphPanel
              solutionFolder={activeBundleFolder}
              rootMethodHash={activeMethodHash}
              onClose={() => setActiveMethodHash(null)}
            />
          </div>
        )}

        <aside
          className={`detail-panel ${selected || activeMethodHash ? 'open' : ''}`}
        >
          {activeMethodHash ? (
            <p className="hint panel-idle">
              Method call graph is open on the canvas. Click highlighted call
              lines to add callees; use ← Type details to close.
            </p>
          ) : selected ? (
            <NodeDetailPanel
              selected={selected}
              nodeStore={nodeStore}
              graphData={graphData}
              projectsIndex={projectsIndex}
              solutionFolder={activeBundleFolder}
              onNavigate={focusNode}
              onMethodSelect={setActiveMethodHash}
              onClose={() => {
                setSelected(null)
                setHighlightId(null)
              }}
            />
          ) : (
            <p className="hint panel-idle">
              Click a node for class details, parents, children, and source
              paths. Drag to orbit, scroll to zoom.
            </p>
          )}
        </aside>
      </main>
    </div>
  )
}

export default App
