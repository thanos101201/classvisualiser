# ExplorerServer

ASP.NET Core API that analyzes a solution and serves the graph cache to the React viewer.

The cache directory is `ProjectExploration/repository/` at the repository root. The console analyzer (`dotnet run -- path/to.sln`) and `graph-viewer/vite.config.ts` use that same path.

## Run

From the repository root:

```bash
dotnet run --project server/ExplorerServer
```

Default URL: `http://localhost:5243` (see `Properties/launchSettings.json`). On startup the process logs `Graph cache directory:`.

`RepositoryLocation` in `appsettings.json` and `appsettings.Development.json` is empty on purpose. An empty value means `ProjectExploration/repository`, resolved by walking up from this project to `ProjectExplorer.sln` (`Data/RepositoryLayout`). Set `RepositoryLocation` to an absolute path only when the cache should live somewhere else. A relative value is resolved from this project's content root (`server/ExplorerServer`), not from your shell directory.

`SourceRoots` is the allowlist for reading source when a method shard is missing. Leave it empty to use the defaults next to the cache. Point it at the analyzed solution's directory if backfill must open files outside this repo.

## Analyze

```bash
curl -X POST "http://localhost:5243/api/solutions/Aimmy2/analyze?slnPath=/absolute/path/to/Aimmy2.sln"
```

`Aimmy2` is the folder created under `ProjectExploration/repository/`. You can also set `Solutions:{folder}:SlnPath` in configuration and omit the query string.

## API (for graph-viewer)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/solutions` | List solution bundle manifests |
| GET | `/api/solutions/{folder}/manifest` | Bundle file manifest (discovered JSON names) |
| GET | `/api/solutions/{folder}/analyze-manifest` | Last analyze run: UTC time, Git commit, cache paths |
| GET | `/api/solutions/{folder}/bundle` | Relations + project index + merged nodes (main graph load) |
| GET | `/api/solutions/{folder}/nodes/{nodeHash}` | Single `TreeNode` for detail panel |
| GET | `/api/solutions/{folder}/types/{typeHash}/methods` | Methods for a type, from `{Project}MethodIndex.json` |
| GET | `/api/solutions/{folder}/methods/{methodHash}/source` | Method metadata + body lines (shard, else source file) |
| POST | `/api/solutions/{folder}/analyze?slnPath=...` | Re-run Roslyn analysis into the cache |

CORS allows `http://localhost:5173` (Vite dev server).

## Client

```bash
cd graph-viewer
npm run dev
```

Vite proxies `/api` → `http://localhost:5243`. The viewer uses the API when `/api/solutions` responds; otherwise it falls back to static JSON under `/repository`, which Vite serves from `ProjectExploration/repository`.

Optional: `VITE_API_BASE_URL=http://localhost:5243` if not using the proxy.

Method call graph files: [method bundle files](../../README.md#method-bundle-files).
