using System.Text.Json;
using Data;
using Forest;
using Forest.Methods;
using Microsoft.Build.Locator;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.MSBuild;

namespace Analyzation;

public class AnalyzationClient(
    NodeManager nodeManager,
    FileRepository repository,
    MethodShardStore shardStore,
    AnalyzeManifestStore analyzeManifestStore)
{
    private Dictionary<string, HashSet<string>> _projectNodeMap = new();

    public async Task AnalyzeAsync(string slnPath)
    {
        MSBuildLocator.RegisterDefaults();
        using var workspace = MSBuildWorkspace.Create();
        var solution = await workspace.OpenSolutionAsync(slnPath);
        var solutionPath = solution.FilePath ?? slnPath;
        var solutionName = Path.GetFileNameWithoutExtension(solutionPath);
        shardStore.ClearSolutionShards(solutionName);

        var nodeFiles = new List<string>();
        var methodIndexFiles = new List<string>();

        foreach (var project in solution.Projects)  
        {
            // if (repository.CheckFileExistence(project.Name))
            // {
            //     continue;
            // }

            var compilation = await project.GetCompilationAsync();
            _projectNodeMap.Add(project.Name, new());
            repository.CreateDirectory(project.Name);

            foreach (var tree in compilation?.SyntaxTrees ?? [])
            {
                var model = compilation?.GetSemanticModel(tree);
                var root = await tree.GetRootAsync();

                foreach (var declaration in root.DescendantNodes())
                {
                    if (declaration is not (ClassDeclarationSyntax or RecordDeclarationSyntax or InterfaceDeclarationSyntax))
                        continue;

                    if (model?.GetDeclaredSymbol(declaration) is not INamedTypeSymbol symbol)
                        continue;

                    var paths = GetSourceFiles(symbol);
                    var childNode = CreateNode(
                        NodeType.Leave,
                        symbol.Name,
                        symbol.ContainingNamespace.ToDisplayString(),
                        paths,
                        TypeDeclarationKinds.FromSymbol(symbol));
                    _projectNodeMap[project.Name].Add(childNode.HashName);

                    for (var t = symbol.BaseType; t != null; t = t.BaseType)
                    {
                        if (t.Name == "Object" || t.Name == "Window")
                            continue;

                        var parentNode = CreateNode(
                            NodeType.Leave,
                            t.Name,
                            $"{project.Name}.{t.ContainingNamespace.ToDisplayString()}",
                            GetSourceFiles(t),
                            TypeDeclarationKinds.FromSymbol(t));
                        nodeManager.AddRelation(childNode, parentNode);
                    }

                    foreach (var item in symbol.AllInterfaces)
                    {
                        var parentNode = CreateNode(
                            NodeType.Leave,
                            item.Name,
                            $"{project.Name}.{item.ContainingNamespace.ToDisplayString()}",
                            GetSourceFiles(item),
                            DeclarationKind.Interface);
                        nodeManager.AddRelation(childNode, parentNode);
                    }
                }
            }

            var node = nodeManager.GetSerializedNodes();
            await repository.WriteContentAsync(node, @$"{solutionName}/{project.Name}Nodes");
            nodeFiles.Add($"{project.Name}Nodes.json");

            if (compilation != null)
            {
                var shards = MethodCallAnalyzer.AnalyzeCompilation(compilation);
                await shardStore.WriteManyAsync(solutionName, shards.Values);
                var methodIndex = shards.ToDictionary(kv => kv.Key, kv => kv.Value.Method);
                var methodJson = JsonSerializer.Serialize(methodIndex, new JsonSerializerOptions { WriteIndented = true });
                await repository.WriteContentAsync(methodJson, @$"{solutionName}/{project.Name}MethodIndex");
                methodIndexFiles.Add($"{project.Name}MethodIndex.json");
            }
        }

        var relations = nodeManager.GetRelations();
        await repository.WriteContentAsync(relations, @$"{solutionName}/{solutionName}");
        await repository.WriteContentAsync(JsonSerializer.Serialize(_projectNodeMap, new JsonSerializerOptions{WriteIndented=true}), @$"{solutionName}/{solutionName}.sln");

        var commitSha = GitMetadata.TryGetCommitSha(solutionPath);
        var analyzeManifest = new SolutionAnalyzeManifest(
            SolutionAnalyzeManifest.CurrentSchemaVersion,
            solutionName,
            solutionName,
            solutionPath,
            DateTime.UtcNow,
            commitSha,
            GitMetadata.ShortSha(commitSha),
            _projectNodeMap.Keys.OrderBy(n => n).ToList(),
            $"{solutionName}.json",
            $"{solutionName}.sln.json",
            nodeFiles.OrderBy(f => f).ToList(),
            methodIndexFiles.OrderBy(f => f).ToList(),
            MethodShardStore.ShardDirectoryName);

        await analyzeManifestStore.WriteAsync(analyzeManifest);
    }

    private TreeNode CreateNode(
        NodeType nodeType,
        string name,
        string nameSpace,
        List<string> filePaths,
        DeclarationKind declarationKind)
    {
        return new TreeNode()
        {
            Type = nodeType,
            DeclarationKind = declarationKind,
            Name = name,
            HashName = TreeNode.GenerateMD5($"{nameSpace}.{name}"),
            NameSpace = nameSpace,
            FilePaths = filePaths
        };
    }

    private static List<string> GetSourceFiles(INamedTypeSymbol symbol) =>
    symbol.Locations
        .Where(l => l.IsInSource)
        .Select(l => l.SourceTree!.FilePath)
        .Distinct()
        .ToList();
}