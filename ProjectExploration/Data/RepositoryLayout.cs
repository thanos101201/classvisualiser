namespace Data;

/// <summary>
/// Single cache location for the console analyzer, ExplorerServer, and the graph viewer.
/// Default directory is <c>{repo}/ProjectExploration/repository</c>.
/// </summary>
public static class RepositoryLayout
{
    public const string SolutionFileName = "ProjectExplorer.sln";
    public const string RelativeRepositoryPath = "ProjectExploration/repository";

    /// <summary>
    /// Resolves the graph-cache directory.
    /// A blank <paramref name="configured"/> value means the default next to this repo.
    /// A relative configured path is resolved from <paramref name="startDirectory"/> (the host content root), not the process working directory.
    /// </summary>
    public static string Resolve(string startDirectory, string? configured)
    {
        if (!string.IsNullOrWhiteSpace(configured))
        {
            var full = Path.IsPathRooted(configured)
                ? configured
                : Path.Combine(startDirectory, configured);
            return Path.GetFullPath(full);
        }

        var discovered = TryFindRepository(startDirectory);
        if (discovered != null)
            return discovered;

        return Path.GetFullPath(Path.Combine(startDirectory, RelativeRepositoryPath));
    }

    /// <summary>
    /// Walks parents of <paramref name="startDirectory"/> for <see cref="SolutionFileName"/>
    /// and returns that repo's <c>ProjectExploration/repository</c> folder.
    /// </summary>
    public static string? TryFindRepository(string startDirectory)
    {
        var dir = new DirectoryInfo(Path.GetFullPath(startDirectory));
        while (dir != null)
        {
            if (File.Exists(Path.Combine(dir.FullName, SolutionFileName)))
                return Path.Combine(dir.FullName, "ProjectExploration", "repository");
            dir = dir.Parent;
        }

        return null;
    }
}
