# Dump every method body of a .NET assembly as decoded IL.
#
# The OEM UDS tool is a WinForms assembly whose DID table and protocol frames are
# built in IL rather than stored as strings, so a string dump is not enough.  This
# loads the assembly (reflection only would forbid method bodies, so it uses
# LoadFrom) and prints a human-readable IL listing with string / method / field
# tokens resolved, which is enough to reconstruct what it sends on the bus.

param(
    [Parameter(Mandatory = $true)][string]$AssemblyPath,
    [Parameter(Mandatory = $true)][string]$OutFile
)

$code = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Reflection.Emit;
using System.Text;

public static class IlDump
{
    private static readonly Dictionary<short, OpCode> Ops = new Dictionary<short, OpCode>();

    static IlDump()
    {
        foreach (var field in typeof(OpCodes).GetFields(BindingFlags.Public | BindingFlags.Static))
        {
            var op = (OpCode)field.GetValue(null);
            Ops[op.Value] = op;
        }
    }

    private static string OperandSize(OpCode op)
    {
        switch (op.OperandType)
        {
            case OperandType.InlineNone: return "none";
            case OperandType.ShortInlineBrTarget:
            case OperandType.ShortInlineI:
            case OperandType.ShortInlineVar: return "i1";
            case OperandType.InlineVar: return "i2";
            case OperandType.InlineBrTarget:
            case OperandType.InlineField:
            case OperandType.InlineMethod:
            case OperandType.InlineSig:
            case OperandType.InlineString:
            case OperandType.InlineTok:
            case OperandType.InlineType:
            case OperandType.ShortInlineR:
            case OperandType.InlineI: return "i4";
            case OperandType.InlineI8:
            case OperandType.InlineR: return "i8";
            case OperandType.InlineSwitch: return "switch";
            default: return "none";
        }
    }

    private static string Resolve(Module module, int token, OpCode op)
    {
        try
        {
            switch (op.OperandType)
            {
                case OperandType.InlineString:
                    return "\"" + module.ResolveString(token).Replace("\r", "\\r").Replace("\n", "\\n") + "\"";
                case OperandType.InlineMethod:
                {
                    var m = module.ResolveMethod(token);
                    return m.DeclaringType != null ? m.DeclaringType.Name + "::" + m.Name : m.Name;
                }
                case OperandType.InlineField:
                {
                    var f = module.ResolveField(token);
                    return f.DeclaringType != null ? f.DeclaringType.Name + "::" + f.Name : f.Name;
                }
                case OperandType.InlineType:
                case OperandType.InlineTok:
                {
                    var t = module.ResolveMember(token);
                    if (t is Type) return ((Type)t).FullName;
                    return t.Name;
                }
                default:
                    return "0x" + token.ToString("X8");
            }
        }
        catch (Exception)
        {
            return "0x" + token.ToString("X8") + "?";
        }
    }

    public static void Dump(string path, string outFile)
    {
        Assembly assembly = Assembly.LoadFrom(path);
        var builder = new StringBuilder();
        var modules = assembly.GetModules(false);

        foreach (var module in modules)
        {
            Type[] types;
            try { types = module.GetTypes(); }
            catch (ReflectionTypeLoadException ex) { types = ex.Types.Where(t => t != null).ToArray(); }

            foreach (var type in types.OrderBy(t => t.FullName))
            {
                foreach (var method in type.GetMethods(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly)
                                             .Cast<MethodBase>()
                                             .Concat(type.GetConstructors(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static)))
                {
                    MethodBody body;
                    try { body = method.GetMethodBody(); }
                    catch (Exception) { continue; }
                    if (body == null) continue;

                    builder.AppendLine();
                    builder.AppendLine("### " + type.FullName + "::" + method.Name);
                    byte[] il = body.GetILAsByteArray();
                    if (il == null || il.Length == 0) { builder.AppendLine("  (no body)"); continue; }

                    int pos = 0;
                    while (pos < il.Length)
                    {
                        int start = pos;
                        short value = il[pos++];
                        if (value == 0xFE) { value = (short)(0xFE00 | il[pos++]); }
                        OpCode op;
                        if (!Ops.TryGetValue(value, out op))
                        {
                            builder.AppendLine("  IL_" + start.ToString("X4") + ": <unknown 0x" + value.ToString("X4") + ">");
                            break;
                        }
                        string operand = "";
                        switch (OperandSize(op))
                        {
                            case "i1":
                                operand = "0x" + il[pos].ToString("X2") + " (" + (sbyte)il[pos] + ")";
                                pos += 1;
                                break;
                            case "i2":
                                operand = "0x" + BitConverter.ToUInt16(il, pos).ToString("X4");
                                pos += 2;
                                break;
                            case "i4":
                            {
                                int raw = BitConverter.ToInt32(il, pos);
                                if (op.OperandType == OperandType.InlineString
                                    || op.OperandType == OperandType.InlineMethod
                                    || op.OperandType == OperandType.InlineField
                                    || op.OperandType == OperandType.InlineType
                                    || op.OperandType == OperandType.InlineTok)
                                {
                                    operand = Resolve(module, raw, op);
                                }
                                else if (op.OperandType == OperandType.ShortInlineR)
                                {
                                    operand = BitConverter.ToSingle(il, pos).ToString("R");
                                }
                                else
                                {
                                    operand = raw.ToString();
                                    if (raw > 9 || raw < -1) operand += " (0x" + raw.ToString("X") + ")";
                                }
                                pos += 4;
                                break;
                            }
                            case "i8":
                                operand = BitConverter.ToInt64(il, pos).ToString();
                                pos += 8;
                                break;
                            case "switch":
                            {
                                int count = BitConverter.ToInt32(il, pos);
                                pos += 4 + count * 4;
                                operand = "[" + count + " targets]";
                                break;
                            }
                        }
                        builder.AppendLine("  IL_" + start.ToString("X4") + ": " + op.Name.PadRight(12) + " " + operand);
                    }
                }
            }
        }

        File.WriteAllText(outFile, builder.ToString(), new UTF8Encoding(true));
    }
}
'@

Add-Type -TypeDefinition $code -Language CSharp | Out-Null
[IlDump]::Dump($AssemblyPath, $OutFile)
Write-Host ("wrote {0}" -f $OutFile)
