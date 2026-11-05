---
title: XML
description: The [xml] accelerator, dot navigation, XPath with SelectNodes and Select-Xml, namespaces, editing and saving XML config files.
minutes: 12
objectives:
  - Load XML with [xml] and navigate it
  - Query with XPath, including namespaces
  - Modify and save XML safely
---

## Explain it like I'm 10

XML is a text format made of nested tags, common in configuration files. PowerShell's [xml] type loads it so you can walk through it with dots, search it with XPath, change values and save it.

Think of a family tree drawn as nested boxes: a family box holds parent boxes, which hold child boxes. You can say "go to family, then parent, then child" with dots, or use a search like "find every child named Sam".

Tiny example: $x = [xml]'<app><db host="local"/></app>'. $x.app.db.host gives local. $x.SelectNodes('//db') finds every db tag. Change $x.app.db.host = 'server1' and then $x.Save('app.xml').

Namespaces are prefixes that keep tag names from clashing, and searches must name them correctly.

Words to know:
- **XML**: a text format of nested tags and attributes.
- **Element / attribute**: a tag like <db>, and a named value on it like host="local".
- **[xml]**: the type accelerator that parses XML text.
- **XPath**: a query language for finding parts of XML.
- **Select-Xml / SelectNodes**: commands and methods that run XPath.
- **Namespace**: a unique prefix for tag names.

## Loading and navigating

`[xml]$text` creates a `System.Xml.XmlDocument`. PowerShell adapts it so elements and attributes appear as properties.

```powershell run
[xml]$doc = @'
<configuration>
  <appSettings>
    <add key="Env" value="dev" />
    <add key="Timeout" value="30" />
  </appSettings>
  <servers>
    <server name="web01" role="web" />
    <server name="db01" role="db" />
    <server name="web02" role="web" />
  </servers>
</configuration>
'@
$doc.GetType().Name
$doc.configuration.servers.server.Count
($doc.configuration.servers.server | Where-Object role -eq web).name -join ','
($doc.configuration.appSettings.add | Where-Object key -eq Timeout).value
```

For files, prefer `$doc = [xml]::new(); $doc.Load($fullPath)` (or `[xml](Get-Content f -Raw)`): `Load` respects the encoding declared in the XML header.

## XPath

```powershell run
[xml]$doc = '<root><item id="1" price="9.5">a</item><item id="2" price="20">b</item><item id="3" price="4">c</item></root>'
$doc.SelectSingleNode('//item[@id="2"]').InnerText
($doc.SelectNodes('//item[@price > 5]') | ForEach-Object { $_.id }) -join ','
(Select-Xml -Xml $doc -XPath '//item').Count
```

`Select-Xml` works on strings, files (`-Path`) and documents, and returns `SelectXmlInfo` objects whose `.Node` is the match.

## Namespaces

XPath does not see default namespaces without a prefix mapping, which is the most common "my XPath returns nothing" bug with `.csproj`, `web.config` transforms, NuGet, SOAP and Maven files.

```powershell run
[xml]$proj = '<Project xmlns="http://schemas.microsoft.com/developer/msbuild/2003"><PropertyGroup><Version>1.2.3</Version></PropertyGroup></Project>'
@($proj.SelectNodes('//Version')).Count
$ns = [System.Xml.XmlNamespaceManager]::new($proj.NameTable)
$ns.AddNamespace('m', 'http://schemas.microsoft.com/developer/msbuild/2003')
$proj.SelectSingleNode('//m:Version', $ns).InnerText
(Select-Xml -Xml $proj -XPath '//m:Version' -Namespace @{ m = 'http://schemas.microsoft.com/developer/msbuild/2003' }).Node.InnerText
$proj.Project.PropertyGroup.Version          # dot navigation ignores namespaces
```

## Editing and saving

```powershell run
[xml]$doc = '<configuration><appSettings><add key="Env" value="dev" /></appSettings></configuration>'
$node = $doc.SelectSingleNode('//add[@key="Env"]')
$node.SetAttribute('value', 'prod')
$new = $doc.CreateElement('add')
$new.SetAttribute('key', 'Region')
$new.SetAttribute('value', 'eu')
$doc.configuration.appSettings.AppendChild($new) | Out-Null
$doc.OuterXml
$full = Join-Path (Get-Location).ProviderPath 'app.config'
$doc.Save($full)
([xml](Get-Content app.config -Raw)).configuration.appSettings.add.Count
```

`$doc.Save()` needs a **full** path (it is .NET; see the providers lesson). `AppendChild` returns the node, hence `| Out-Null`. Never build XML by string concatenation; values with `&` or `<` will break it. `Export-Clixml`/`Import-Clixml` are a different thing: PowerShell's own object serialization (used for credentials, see module 13).

## Exercise: query servers

Print the names of servers whose `cpu` attribute is at least 4, sorted, using `SelectNodes` with an XPath predicate.

```powershell exercise id=xml-query
[xml]$inv = '<inv><server name="b" cpu="8"/><server name="a" cpu="2"/><server name="c" cpu="4"/></inv>'
# TODO
```

```text expect id=xml-query
b
c
```

```powershell solution id=xml-query
[xml]$inv = '<inv><server name="b" cpu="8"/><server name="a" cpu="2"/><server name="c" cpu="4"/></inv>'
$inv.SelectNodes('//server[@cpu >= 4]') | ForEach-Object { $_.name } | Sort-Object
```

## Exercise: bump a csproj version

Read the namespaced project, change `Version` from `1.2.3` to `1.2.4` by incrementing the build part with `[version]`, and print the new version text.

```powershell exercise id=bump
[xml]$proj = '<Project xmlns="urn:x"><PropertyGroup><Version>1.2.3</Version></PropertyGroup></Project>'
# TODO: namespace manager, [version], InnerText
```

```text expect id=bump
1.2.4
```

```powershell solution id=bump
[xml]$proj = '<Project xmlns="urn:x"><PropertyGroup><Version>1.2.3</Version></PropertyGroup></Project>'
$ns = [System.Xml.XmlNamespaceManager]::new($proj.NameTable)
$ns.AddNamespace('p', 'urn:x')
$node = $proj.SelectSingleNode('//p:Version', $ns)
$v = [version]$node.InnerText
$node.InnerText = '{0}.{1}.{2}' -f $v.Major, $v.Minor, ($v.Build + 1)
$proj.SelectSingleNode('//p:Version', $ns).InnerText
```

## Interview check

**Q: How do you parse XML in PowerShell?**
> Cast to `[xml]` (an `XmlDocument`), navigate with dot notation, or query with `SelectNodes`/`SelectSingleNode`/`Select-Xml` using XPath. Load files with `$doc.Load(fullPath)` to respect declared encoding.

**Q: Why does my XPath return nothing on a .csproj?**
> The document has a default namespace. Register a prefix with `XmlNamespaceManager` (or `Select-Xml -Namespace`) and use it in the XPath (`//m:Version`).

**Q: How do you change an attribute and save?**
> `$node.SetAttribute('value','x')` (or assign `$node.value = 'x'`), then `$doc.Save($fullPath)` with an absolute path.

**Q: What is Export-Clixml?**
> PowerShell's object serializer: writes objects (with type info) to CLIXML so `Import-Clixml` can rehydrate them. It is how `PSCredential` objects are saved with DPAPI encryption on Windows. Not a general XML editing tool.

**Q: Why not use string replace on XML?**
> It ignores escaping, encoding, namespaces and structure; a value containing `&` or `<` breaks the file. Use the DOM API.
