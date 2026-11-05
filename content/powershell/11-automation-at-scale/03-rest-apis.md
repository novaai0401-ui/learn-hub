---
title: Calling REST APIs
description: Invoke-RestMethod vs Invoke-WebRequest, headers and auth, JSON bodies, pagination, retries with backoff, error handling for HTTP status codes, and the 5.1 vs 7 differences.
minutes: 15
objectives:
  - Call REST APIs with Invoke-RestMethod and correct JSON bodies
  - Handle pagination, retries and HTTP errors
  - Know the 5.1 vs 7 web cmdlet differences
---

## Explain it like I'm 10

Web services offer REST APIs: you send an HTTP request to a web address and get data back, usually JSON. PowerShell's Invoke-RestMethod sends the request and turns the JSON answer into objects for you.

Think of ordering by post from a catalogue. You write an order (request), address it, include a password if needed (headers), and the shop sends back a parcel (response). A big order may come in several parcels (pages), and if the post office is busy, you wait and try again.

Tiny example: Invoke-RestMethod https://api.example.com/users/1 returns an object with .name. To send data: Invoke-RestMethod -Method Post -Body ($obj | ConvertTo-Json) -ContentType 'application/json'. Invoke-WebRequest gives the full response, including status code and headers.

Words to know:
- **REST API**: a web service you talk to with HTTP requests.
- **Invoke-RestMethod**: sends a request and returns parsed data.
- **Invoke-WebRequest**: returns the full response object.
- **Header**: extra information sent with a request, like an auth token.
- **Body**: the data sent with a POST or PUT.
- **Pagination**: results split across several pages.
- **Retry with backoff**: trying again with growing waits.
- **Status code**: a number like 200 (ok) or 429 (too many requests).

> The cells cannot reach the network, so the real calls are in static fences, and the runnable cells test the logic (body building, pagination, retry/backoff) against a fake transport function with the same shape.

## The two cmdlets

| | `Invoke-RestMethod` (`irm`) | `Invoke-WebRequest` (`iwr`) |
|---|---|---|
| Returns | The **parsed body**: JSON to PSCustomObject, XML to XmlDocument | A response object: `StatusCode`, `Headers`, `Content`, `RawContent` |
| Use for | APIs | Status codes, headers, downloads, HTML |

```powershell
$base = 'https://api.github.com'
$headers = @{ Authorization = "Bearer $env:GITHUB_TOKEN"; Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28' }

# GET with query parameters
$repos = Invoke-RestMethod -Uri "$base/orgs/contoso/repos?per_page=100" -Headers $headers

# POST a JSON body: always ConvertTo-Json -Depth, and set the content type
$body = @{ title = 'Deploy failed'; labels = @('ci', 'urgent') } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri "$base/repos/contoso/app/issues" -Headers $headers -Body $body -ContentType 'application/json; charset=utf-8'

# Status code and headers
$r = Invoke-WebRequest -Uri "$base/rate_limit" -Headers $headers -UseBasicParsing
$r.StatusCode; $r.Headers['X-RateLimit-Remaining']

# Download a file
Invoke-WebRequest -Uri $url -OutFile .\tool.zip
```

### PowerShell 7 additions

```powershell
Invoke-RestMethod -Uri $u -Authentication Bearer -Token (ConvertTo-SecureString $env:TOKEN -AsPlainText)   # 7: -Token is a SecureString
Invoke-RestMethod -Uri $u -StatusCodeVariable code -ResponseHeadersVariable hdrs -SkipHttpErrorCheck
Invoke-RestMethod -Uri $u -FollowRelLink -MaximumFollowRelLink 10     # follows Link: rel="next" pagination
Invoke-RestMethod -Uri $u -MaximumRetryCount 3 -RetryIntervalSec 2    # built-in retries (7.0+; retries on 304 and 400-599, honours Retry-After on 429)
Invoke-RestMethod -Uri $u -Form @{ file = Get-Item .\report.csv }     # multipart upload
```

On **5.1**: add `-UseBasicParsing` to `Invoke-WebRequest` (it otherwise uses the Internet Explorer engine, which may be missing or prompt); non-2xx responses always **throw** (`WebException`); TLS 1.2 may need enabling on old .NET Framework setups: `[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12`. 7 throws `HttpResponseException` unless `-SkipHttpErrorCheck`.

### Handling HTTP errors

```powershell
try {
    Invoke-RestMethod -Uri "$base/repos/contoso/missing" -Headers $headers -ErrorAction Stop
} catch {
    $status = [int]$_.Exception.Response.StatusCode      # works on 5.1 (WebException) and 7 (HttpResponseException)
    $detail = $_.ErrorDetails.Message                     # response body text, if any
    if ($status -eq 404) { Write-Warning 'not found' } else { throw }
}
```

## Building bodies correctly

The two classic bugs: a missing `-Depth` (nested data becomes `"System.Collections.Hashtable"`), and a single-item array becoming a scalar.

```powershell run
$labels = @('ci')
$bad = @{ title = 'x'; labels = $labels; meta = @{ a = @{ b = @{ c = 1 } } } } | ConvertTo-Json -Compress -WarningAction SilentlyContinue
$good = [ordered]@{ title = 'x'; labels = @($labels); meta = @{ a = @{ b = @{ c = 1 } } } } | ConvertTo-Json -Compress -Depth 10
$bad -match 'System.Collections'
$good
```

`@($labels)` inside a hashtable stays an array (`["ci"]`); the problem appears only when a single-item array is **piped** into `ConvertTo-Json`.

## Pagination and retries against a fake API

```powershell run
# Fake transport: same contract as Invoke-RestMethod for a cursor-paginated API
$script:calls = 0
function Invoke-FakeApi([string] $Uri) {
    $script:calls++
    $pages = @{
        '/items'          = @{ items = @(1, 2); next = '/items?cursor=b' }
        '/items?cursor=b' = @{ items = @(3, 4); next = '/items?cursor=c' }
        '/items?cursor=c' = @{ items = @(5);    next = $null }
    }
    [pscustomobject]$pages[$Uri]
}
function Get-AllItems([string] $Start) {
    $uri = $Start
    while ($uri) {
        $page = Invoke-FakeApi -Uri $uri
        $page.items                    # stream each page's items
        $uri = $page.next
    }
}
$all = Get-AllItems '/items'
"items: $($all -join ',') in $script:calls calls"
```

```powershell run
# Retry with exponential backoff for transient failures (429/503); fake clock instead of Start-Sleep
$script:attempt = 0
function Invoke-Flaky { $script:attempt++; if ($script:attempt -lt 3) { throw [System.Net.WebException]::new('503 Service Unavailable') }; 'ok' }
function Invoke-WithRetry([scriptblock] $Action, [int] $MaxAttempts = 5, [int] $BaseDelayMs = 200) {
    for ($i = 1; $i -le $MaxAttempts; $i++) {
        try { return & $Action }
        catch [System.Net.WebException] {
            if ($i -eq $MaxAttempts) { throw }
            $delay = $BaseDelayMs * [math]::Pow(2, $i - 1)
            "attempt $i failed, would sleep $delay ms"     # real code: Start-Sleep -Milliseconds ($delay + jitter)
        }
    }
}
Invoke-WithRetry { Invoke-Flaky }
```

In real code, honour `Retry-After` headers, add jitter, retry only idempotent requests or ones with an idempotency key, and never retry 4xx other than 408/429.

## Exercise: aggregate across pages

Using `Invoke-FakeApi` (defined in the starter), follow `next` links and print the total of all `amount` values and the number of pages fetched.

```powershell exercise id=pages
function Invoke-FakeApi([string] $Uri) {
    $pages = @{
        'p1' = @{ data = @(@{ amount = 10 }, @{ amount = 5 }); next = 'p2' }
        'p2' = @{ data = @(@{ amount = 7 }); next = 'p3' }
        'p3' = @{ data = @(); next = $null }
    }
    [pscustomobject]$pages[$Uri]
}
# TODO: loop from 'p1' until next is $null
```

```text expect id=pages
total=22 pages=3
```

```powershell solution id=pages
function Invoke-FakeApi([string] $Uri) {
    $pages = @{
        'p1' = @{ data = @(@{ amount = 10 }, @{ amount = 5 }); next = 'p2' }
        'p2' = @{ data = @(@{ amount = 7 }); next = 'p3' }
        'p3' = @{ data = @(); next = $null }
    }
    [pscustomobject]$pages[$Uri]
}
$uri = 'p1'; $total = 0; $pages = 0
while ($uri) {
    $page = Invoke-FakeApi -Uri $uri
    $pages++
    foreach ($row in $page.data) { $total += $row.amount }
    $uri = $page.next
}
"total=$total pages=$pages"
```

## Exercise: request body

Build the JSON body for creating a deployment: `ref` = `main`, `environments` an array with only `prod`, and `payload` = `@{ replicas = 3; strategy = @{ type = 'rolling'; maxSurge = 1 } }`. Keep key order with `[ordered]` and print it compressed.

```powershell exercise id=body
$envs = @('prod')
# TODO
```

```text expect id=body
{"ref":"main","environments":["prod"],"payload":{"replicas":3,"strategy":{"type":"rolling","maxSurge":1}}}
```

```powershell solution id=body
$envs = @('prod')
[ordered]@{
    ref          = 'main'
    environments = @($envs)
    payload      = [ordered]@{ replicas = 3; strategy = [ordered]@{ type = 'rolling'; maxSurge = 1 } }
} | ConvertTo-Json -Compress -Depth 10
```

## Interview check

**Q: Invoke-RestMethod vs Invoke-WebRequest?**
> `Invoke-RestMethod` returns the deserialized body (objects from JSON/XML), ideal for APIs. `Invoke-WebRequest` returns the full response (status, headers, raw content), needed for status checks, headers, downloads and HTML.

**Q: How do you send JSON correctly?**
> Build a hashtable/object, `ConvertTo-Json -Depth N`, pass it as `-Body` with `-ContentType 'application/json'`. Watch single-item arrays and the default depth of 2.

**Q: How do you get the status code of a failed request?**
> In `catch`, `[int]$_.Exception.Response.StatusCode`, with the body in `$_.ErrorDetails.Message`. In 7, `-SkipHttpErrorCheck -StatusCodeVariable code` avoids exceptions entirely.

**Q: How do you handle pagination?**
> Loop on the API's cursor/next link (or `Link` header), emitting each page's items, until there is no next. In 7, `-FollowRelLink` handles RFC 5988 `Link` headers.

**Q: What 5.1 web gotchas do you know?**
> `Invoke-WebRequest` needs `-UseBasicParsing` (IE engine), TLS 1.2 may need enabling via `ServicePointManager`, non-2xx always throws, no built-in retries, no `-Authentication`/`-Token`, and JSON dates/escaping differ.
