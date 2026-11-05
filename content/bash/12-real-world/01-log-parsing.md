---
title: Log parsing pipelines
description: Answering real questions from access logs - top IPs and URLs, status code distribution, error rates per endpoint, time-window filtering, latency percentiles, and when to stop at one awk program.
minutes: 16
objectives:
  - Build top-N and distribution pipelines from raw logs
  - Compute rates and percentiles with awk and sort
  - Filter by time window and avoid common log-parsing mistakes
---

## Explain it like I'm 10

Web servers write a line to a log for every request. With a few shell tools you can answer real questions from those logs, such as "who visits most?" or "how many errors were there in the last hour?".

Think of a shop's visitor book where each line says time, visitor, page and result. You can count who came most, how many pages broke, and how long people waited, just by reading and tallying the lines.

Tiny example: three lines from visitors 1.1.1.1, 2.2.2.2 and 1.1.1.1. Pulling the first column, sorting and counting gives 1.1.1.1 twice. If 2 of 10 requests return status 500, the error rate is 20 percent.

Percentiles tell you "90 out of 100 requests were faster than this", which is more useful than an average.

Words to know:
- **Access log**: a file with one line per web request.
- **Status code**: a number like 200 (ok) or 500 (server error).
- **Top N**: the N most frequent values.
- **Error rate**: errors divided by all requests.
- **Time window**: only lines between two times.
- **Percentile (p95)**: the value below which 95 percent of samples fall.

Every cell in this lesson starts with this nginx-style access log (created by a hidden setup step). Fields:
IP, -, user, [time zone], "method path proto", status, bytes, latency in ms.

```bash setup
cat > access.log <<'EOF'
10.0.0.1 - - [01/May/2024:10:00:01 +0000] "GET /api/users HTTP/1.1" 200 512 34
10.0.0.2 - - [01/May/2024:10:00:02 +0000] "GET /api/orders HTTP/1.1" 500 128 1200
10.0.0.1 - - [01/May/2024:10:00:05 +0000] "POST /api/orders HTTP/1.1" 201 64 88
10.0.0.3 - - [01/May/2024:10:01:10 +0000] "GET /api/users HTTP/1.1" 200 512 41
10.0.0.1 - - [01/May/2024:10:01:15 +0000] "GET /health HTTP/1.1" 200 2 1
10.0.0.4 - - [01/May/2024:10:02:00 +0000] "GET /api/orders HTTP/1.1" 502 0 3000
10.0.0.2 - - [01/May/2024:10:02:30 +0000] "GET /api/users?page=2 HTTP/1.1" 200 480 52
10.0.0.1 - - [01/May/2024:10:03:00 +0000] "GET /api/orders HTTP/1.1" 200 256 95
10.0.0.5 - - [01/May/2024:10:03:45 +0000] "GET /admin HTTP/1.1" 403 0 3
10.0.0.2 - - [01/May/2024:10:04:10 +0000] "GET /api/orders HTTP/1.1" 200 256 110
EOF
```

```text
10.0.0.1 - - [01/May/2024:10:00:01 +0000] "GET /api/users HTTP/1.1" 200 512 34
...  (10 lines; full content in the first cell's setup)
```

With default whitespace splitting: `$1` IP, `$4` `[01/May/2024:10:00:01`, `$6` `"GET`, `$7` path, `$9` status,
`$10` bytes, `$11` latency.

## Top N

```bash run
echo "== top IPs"
awk '{ print $1 }' access.log | sort | uniq -c | sort -k1,1nr -k2,2 | head -3
echo "== top paths (query string stripped)"
awk '{ sub(/\?.*/, "", $7); print $7 }' access.log | sort | uniq -c | sort -k1,1nr -k2,2 | head -3
echo "== unique IPs: $(awk '{ print $1 }' access.log | sort -u | wc -l)"
```

## Status distribution and error rate

```bash run
echo "== by status"
awk '{ c[$9]++ } END { for (s in c) print s, c[s] }' access.log | sort
echo "== by class"
awk '{ c[substr($9, 1, 1) "xx"]++ } END { for (k in c) print k, c[k] }' access.log | sort
echo "== 5xx rate per path"
awk '{ p = $7; sub(/\?.*/, "", p); n[p]++; if ($9 >= 500) e[p]++ }
     END { for (p in n) printf "%-12s %d/%d %.0f%%\n", p, e[p] + 0, n[p], 100 * e[p] / n[p] }' access.log | sort
```

`e[p] + 0` prints 0 instead of an empty string for paths with no errors.

## Time windows

The timestamp format sorts correctly as a string only within one day/month. For a window within a day, compare the
`HH:MM:SS` part:

```bash run
awk '{ t = substr($4, 14, 8) } t >= "10:01:00" && t < "10:03:00" { print t, $9, $7 }' access.log
```

For real date ranges, convert to epoch (GNU awk: `mktime("2024 05 01 10 00 00")`) or use the log system's query
language. Tip: `tac access.log | awk '... { exit }'` stops early when reading recent entries from the end of huge
files.

## Latency percentiles

Nearest-rank percentile: sort the values, take the value at rank `ceil(p/100 * N)`.

```bash run
sort -n <(awk '{ print $11 }' access.log) | awk '
  { v[NR] = $1 }
  END {
    n = NR
    split("50 90 99", ps, " ")
    for (i = 1; i <= 3; i++) {
      r = int((ps[i] / 100) * n); if (r < (ps[i] / 100) * n) r++   # ceil
      printf "p%s=%sms ", ps[i], v[r]
    }
    print "(n=" n ")"
  }'
```

Check by hand: sorted latencies are 1 3 34 41 52 88 95 110 1200 3000. p50 is rank 5 = 52, p90 is rank 9 = 1200, p99
is rank ceil(9.9) = 10 = 3000. The mean (462 ms) would hide that tail, which is why SLOs use percentiles.

## Pitfalls

- Quoted fields with spaces (user agents) break whitespace splitting: use `-F'"'` to split on quotes, or a JSON log
  format plus `jq`.
- `grep 500 access.log` also matches bytes or latencies of 500: match the field (`$9 == 500`).
- Rotated and gzipped logs: `zcat -f access.log* | awk ...` (`-f` passes uncompressed files through).
- `sort | uniq -c` on gigabytes: one awk with a hash is a single pass; use `LC_ALL=C`.

## Exercise

Print the IPs that received at least one 4xx or 5xx response, with the count of such responses, sorted by count
descending then IP.

```bash exercise id=badips
# TODO: awk ... | sort ...
```

```text expect id=badips
10.0.0.2 1
10.0.0.4 1
10.0.0.5 1
```

```bash solution id=badips
awk '$9 >= 400 { c[$1]++ } END { for (ip in c) print ip, c[ip] }' access.log | sort -k2,2nr -k1,1
```

Check: errors are 500 (10.0.0.2), 502 (10.0.0.4), 403 (10.0.0.5): one each.

## Interview check

**Q: Find the top 10 IPs in an access log.**
> `awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -10`. For huge files, `awk '{c[$1]++} END {for (i in c) print c[i], i}' | sort -rn | head` does one pass and sorts only unique IPs.

**Q: How would you compute the error rate per endpoint?**
> One awk pass counting totals and errors per normalised path (strip query strings, maybe IDs), printing errors/total in `END`. Sort the output for determinism.

**Q: How do you compute p99 latency in shell?**
> Extract the latency field, `sort -n`, then pick the value at rank ceil(0.99 × N) in awk. For streaming or large data use a proper tool (Prometheus histograms, a log platform), since exact percentiles need all values.

**Q: Why not `grep 500`?**
> It matches 500 anywhere: bytes, latency, paths, timestamps. Match the status field exactly with awk (`$9 == 500`) or an anchored regex.

**Q: How do you handle rotated, compressed logs?**
> `zcat -f access.log*` or `zgrep`; mind ordering (rotate numbering is newest-first), and process with `LC_ALL=C` for speed.
