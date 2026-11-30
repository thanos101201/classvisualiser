using Analyzation;
using Data;
using Forest;

if (args.Length == 0 || args[0] is "-h" or "--help")
{
    Console.WriteLine(
        """
        ProjectExplorer analyzer

        Usage:
          dotnet run -- <path-to.sln>

        Writes the graph cache to ProjectExploration/repository/{SolutionName}/.
        ExplorerServer and the graph viewer read that same directory by default.
        To analyze and serve in one process, run:
          dotnet run --project server/ExplorerServer
        then POST /api/solutions/{folder}/analyze?slnPath=...
        """);
    return args.Length == 0 ? 1 : 0;
}

var slnPath = Path.GetFullPath(args[0]);
if (!File.Exists(slnPath))
{
    Console.Error.WriteLine($"Solution file not found: {slnPath}");
    return 1;
}

var repositoryPath = RepositoryLayout.Resolve(
    RepositoryLayout.TryFindRepository(Directory.GetCurrentDirectory()) != null
        ? Directory.GetCurrentDirectory()
        : AppContext.BaseDirectory,
    configured: null);

Console.WriteLine($"Repository: {repositoryPath}");
Console.WriteLine($"Solution:   {slnPath}");

var repository = new FileRepository(repositoryPath);
var client = new AnalyzationClient(
    new NodeManager(),
    repository,
    new MethodShardStore(repositoryPath),
    new AnalyzeManifestStore(repositoryPath));

await client.AnalyzeAsync(slnPath);
return 0;
