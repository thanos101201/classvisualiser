using Data;

namespace ProjectExplorer.IntegrationTests;

public class RepositoryLayoutTests
{
    [Fact]
    public void Resolve_blank_configuration_uses_repo_ProjectExploration_repository()
    {
        var resolved = RepositoryLayout.Resolve(AppContext.BaseDirectory, configured: "  ");

        Assert.EndsWith(
            Path.Combine("ProjectExploration", "repository"),
            resolved,
            StringComparison.Ordinal);
        var repoRoot = Directory.GetParent(Directory.GetParent(resolved)!.FullName)!.FullName;
        Assert.True(File.Exists(Path.Combine(repoRoot, "ProjectExplorer.sln")));
    }

    [Fact]
    public void Resolve_absolute_configuration_overrides_the_default()
    {
        var custom = Path.Combine(Path.GetTempPath(), "pe-cache-" + Guid.NewGuid().ToString("N"));

        var resolved = RepositoryLayout.Resolve(AppContext.BaseDirectory, custom);

        Assert.Equal(Path.GetFullPath(custom), resolved);
    }

    [Fact]
    public void Resolve_relative_configuration_is_based_on_the_start_directory()
    {
        var start = Path.Combine(Path.GetTempPath(), "pe-start-" + Guid.NewGuid().ToString("N"));

        var resolved = RepositoryLayout.Resolve(start, "custom-cache");

        Assert.Equal(Path.GetFullPath(Path.Combine(start, "custom-cache")), resolved);
    }
}
