# Graph viewer (React)

Interactive 3D type hierarchy and method call graph for caches produced by the ProjectExplorer analyzer.

**Full documentation:** [root README](../README.md).

## Quick run

From the repository root, start the API first so analyze and the viewer share one cache:

```bash
dotnet run --project server/ExplorerServer
```

Then:

```bash
cd graph-viewer
npm install
npm run dev
```

Open `http://localhost:5173`.

| Piece | Default |
|-------|---------|
| API | `http://localhost:5243` (`launchSettings.json`) |
| Vite proxy | `/api` → `http://localhost:5243` (`vite.config.ts`) |
| Cache | `../ProjectExploration/repository` (repo path `ProjectExploration/repository/`) |

`vite.config.ts` serves that cache at `/repository`. With the API up, the UI prefers `GET /api/solutions` and `GET /api/solutions/{folder}/bundle`. If the API is down, it falls back to those static JSON files. Optional override: `VITE_API_BASE_URL=http://localhost:5243`.

Analyze (folder name = solution name without `.sln`):

```bash
curl -X POST "http://localhost:5243/api/solutions/Aimmy2/analyze?slnPath=/absolute/path/to/Aimmy2.sln"
```

## Solution bundle

Each analyzed solution is a folder under `ProjectExploration/repository/{Name}/`. The type graph merges these on **HashName**:

- `{Name}.json` — edges (parent hash → child hashes)
- `{Name}.sln.json` — project → hashes
- `{Project}Nodes.json` — hash → `TreeNode` metadata

Use **Browse…** to load the same file set from disk.

Details: [root README — Repository layout](../README.md#repository-layout-solution-bundle).

## Method index and call graph

The call graph is a separate overlay from the 3D type view. Open a type, pick a method, and the overlay shows that method’s body. Green lines are calls; click one to add the callee and draw an edge from that line.

The viewer loads this through the API, which reads the [method bundle files](../README.md#method-bundle-files):

| API | Cache file |
|-----|------------|
| `GET /api/solutions/{folder}/types/{typeHash}/methods` | [`{Project}MethodIndex.json`](../README.md#method-bundle-files) — `methodHash`, signature, `calls[]` |
| `GET /api/solutions/{folder}/methods/{methodHash}/source` | [`MethodShards/{methodHash}.json`](../README.md#method-bundle-files) — metadata plus body lines |

Those files appear after analyze. The call graph needs ExplorerServer; the static `/repository` fallback covers the type graph only.

## Scripts

```bash
npm run dev       # Vite dev server
npm run build     # copies ProjectExploration/repository into dist/repository
npm run preview
```
