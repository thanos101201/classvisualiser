using System.Text.Json.Serialization;
using Microsoft.CodeAnalysis;

namespace Forest;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum DeclarationKind
{
    Unknown = 0,
    Class = 1,
    Interface = 2,
    Record = 3,
    AbstractClass = 4,
}

public static class TypeDeclarationKinds
{
    public static DeclarationKind FromSymbol(INamedTypeSymbol symbol)
    {
        if (symbol.TypeKind == TypeKind.Interface)
            return DeclarationKind.Interface;
        if (symbol.IsRecord)
            return DeclarationKind.Record;
        // Static classes are abstract and sealed in metadata; they are still classes.
        if (symbol.TypeKind == TypeKind.Class && symbol.IsAbstract && !symbol.IsStatic)
            return DeclarationKind.AbstractClass;
        return DeclarationKind.Class;
    }
}
