using Forest;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace ProjectExplorer.IntegrationTests;

public class TypeDeclarationKindTests
{
    [Fact]
    public void FromSymbol_classifies_class_interface_record_and_abstract_class()
    {
        const string source = """
            public interface IGate { }
            public abstract class BaseWorker { }
            public class Worker : BaseWorker, IGate { }
            public static class Tools { }
            public record Job(int Id);
            public abstract record Shape;
            """;

        var tree = CSharpSyntaxTree.ParseText(source);
        var compilation = CSharpCompilation.Create(
            "Kinds",
            [tree],
            [MetadataReference.CreateFromFile(typeof(object).Assembly.Location)],
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        var model = compilation.GetSemanticModel(tree);

        var kinds = tree.GetRoot()
            .DescendantNodes()
            .Where(n => n is BaseTypeDeclarationSyntax)
            .Select(n => (INamedTypeSymbol)model.GetDeclaredSymbol(n)!)
            .ToDictionary(s => s.Name, TypeDeclarationKinds.FromSymbol);

        Assert.Equal(DeclarationKind.Interface, kinds["IGate"]);
        Assert.Equal(DeclarationKind.AbstractClass, kinds["BaseWorker"]);
        Assert.Equal(DeclarationKind.Class, kinds["Worker"]);
        Assert.Equal(DeclarationKind.Class, kinds["Tools"]);
        Assert.Equal(DeclarationKind.Record, kinds["Job"]);
        Assert.Equal(DeclarationKind.Record, kinds["Shape"]);
    }
}
