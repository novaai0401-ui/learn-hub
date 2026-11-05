---
title: Segments, offsets and indexes
description: How a partition is stored on disk as segment files with sparse offset and time indexes, and how a fetch finds its starting byte.
minutes: 14
objectives:
  - Describe the files in a partition directory
  - Explain how sparse offset indexes locate a record
  - Explain segment rolling and why retention works per segment
---

## Explain it like I'm 10

On disk, each partition is not one giant file. Kafka chops it into segment files, and keeps small index files so it can jump quickly to any offset or time instead of reading from the start.

Think of a long encyclopedia split into volumes A to C, D to F, and so on. Each volume's spine says the first word inside. To find "dolphin" you pick volume D to F, then use the index at the back that lists a few page numbers, like "D starts page 1, Do starts page 120", and flip close to it.

Tiny example: a partition has segments starting at offsets 0, 1000 and 2000. To read offset 1500, Kafka opens the segment starting at 1000, checks the sparse index ("1480 is at byte 70,000"), jumps there and reads forward a few records.

Words to know:
- **Segment**: one file holding a range of a partition's records.
- **Active segment**: the newest segment, still being written.
- **Offset index**: maps some offsets to byte positions in the segment.
- **Time index**: maps timestamps to offsets.
- **Sparse index**: an index with entries only every so often, not for every record.
- **Log end offset / committed offset**: the next offset to be written / where a group will resume.

## On disk

Each partition replica is a directory `<topic>-<partition>` under `log.dirs`, containing **segments**. A segment is a set of files named by its **base offset** (the first offset it contains), zero-padded to 20 digits.

```text
/var/lib/kafka/data/orders-0/
  00000000000000000000.log        record batches, offsets 0..41999
  00000000000000000000.index      sparse offset -> byte position
  00000000000000000000.timeindex  sparse timestamp -> offset
  00000000000000042000.log        active segment (only this one is appended to)
  00000000000000042000.index
  00000000000000042000.timeindex
  00000000000000042000.snapshot   producer state (for idempotence)
  leader-epoch-checkpoint
  partition.metadata
```

Key configs:

| Config | Default | Meaning |
|---|---|---|
| `log.segment.bytes` / `segment.bytes` | 1 GiB | Roll a new segment when the active one reaches this size |
| `log.roll.ms` / `segment.ms` | 7 days | Roll after this age even if small |
| `log.index.interval.bytes` | 4096 | Add an index entry roughly every 4 KiB of log |
| `retention.ms` | 7 days | Delete segments whose newest record is older |
| `retention.bytes` | -1 (unlimited) | Per-partition size cap |

**Retention and compaction operate on closed segments only.** The active segment is never deleted, so a topic with `retention.ms=60000` but low traffic can keep data far longer than a minute until `segment.ms` rolls it.

## Finding offset N

1. Binary-search the segment list for the largest base offset ≤ N.
2. Binary-search that segment's `.index` for the largest indexed offset ≤ N, giving a byte position.
3. Scan the `.log` forward from that position to offset N.

The index is **sparse** (one entry per ~4 KiB), memory-mapped, and small. `offsetsForTimes` uses `.timeindex` the same way to turn a timestamp into an offset, which is how "reset to 2 hours ago" works.

```js run
// Simulated partition: 3 segments; each index entry is [relativeOffset, bytePosition].
const segments = [
  { base: 0,    index: [[0, 0], [40, 4100], [85, 8230]] },
  { base: 120,  index: [[0, 0], [37, 4096], [80, 8200]] },
  { base: 250,  index: [[0, 0], [30, 4000]] },            // active
];
function floorBy(arr, key, target) {           // binary search: last element with key <= target
  let lo = 0, hi = arr.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (key(arr[mid]) <= target) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}
function locate(offset) {
  const s = segments[floorBy(segments, x => x.base, offset)];
  const e = s.index[floorBy(s.index, x => x[0], offset - s.base)];
  return `offset ${offset}: segment ${String(s.base).padStart(20, "0")}.log, start scan at byte ${e[1]} (indexed offset ${s.base + e[0]})`;
}
[0, 100, 200, 281].forEach(o => console.log(locate(o)));
```

## Offsets you will hear about

* **Log start offset**: first offset still on disk (moves forward with retention).
* **Log end offset (LEO)**: next offset to be written on that replica.
* **High watermark (HW)**: highest offset replicated to the whole ISR; consumers read below it (module 03).
* **Last stable offset (LSO)**: for `read_committed` consumers, the first offset of the oldest open transaction (module 06).

If a consumer's committed offset is below the log start offset (data was deleted) or beyond the end, `auto.offset.reset` (`latest` by default, or `earliest`, or `none` to throw) decides where it restarts.

## Exercise: which segments can retention delete?

Each segment has `base` and `maxTimestamp` (newest record in it). The last segment is active. Given `now` and `retentionMs`, return the base offsets of segments that time retention deletes, and the new log start offset.

```js exercise id=retention-segments
function applyRetention(segments, now, retentionMs) {
  // TODO: delete closed segments whose maxTimestamp is older than now - retentionMs
  return { deleted: [], logStartOffset: segments[0].base };
}
const segs = [
  { base: 0,   maxTimestamp: 1000 },
  { base: 500, maxTimestamp: 5000 },
  { base: 900, maxTimestamp: 9000 },
  { base: 1300, maxTimestamp: 2000 }, // active segment (timestamps can be out of order)
];
console.log(applyRetention(segs, 10000, 4000));
console.log(applyRetention(segs, 100000, 4000));
```

```text expect id=retention-segments
{
  "deleted": [
    0,
    500
  ],
  "logStartOffset": 900
}
{
  "deleted": [
    0,
    500,
    900
  ],
  "logStartOffset": 1300
}
```

```js solution id=retention-segments
function applyRetention(segments, now, retentionMs) {
  const deleted = [];
  for (let i = 0; i < segments.length - 1; i++) {      // never the active segment
    if (now - segments[i].maxTimestamp > retentionMs) deleted.push(segments[i].base);
    else break;                                         // deletion is from the head, in order
  }
  const remaining = segments.slice(deleted.length);
  return { deleted, logStartOffset: remaining[0].base };
}
const segs = [
  { base: 0,   maxTimestamp: 1000 },
  { base: 500, maxTimestamp: 5000 },
  { base: 900, maxTimestamp: 9000 },
  { base: 1300, maxTimestamp: 2000 }, // active segment (timestamps can be out of order)
];
console.log(applyRetention(segs, 10000, 4000));
console.log(applyRetention(segs, 100000, 4000));
```

Simplification: real Kafka also deletes by `retention.bytes` and checks segments in order from the oldest; it stops at the first segment that is not eligible, as here.

## Interview check

**Q: Why are Kafka indexes sparse?**
> They only need to get close; a short sequential scan finishes the lookup. Sparse indexes stay tiny and memory-mapped, so lookups are cheap even for huge logs.

**Q: Why can a topic with 1-minute retention keep data for days?**
> Retention deletes whole closed segments. If the active segment has not rolled (size below `segment.bytes`, age below `segment.ms`), its data stays. Lower `segment.ms` for low-traffic topics with short retention.

**Q: How does resetting a group to a timestamp work?**
> The broker looks up the time index for the earliest offset whose timestamp is at least the target, per partition, and the tool commits those offsets for the group.

**Q: What does `auto.offset.reset` do and when does it apply?**
> It applies only when there is no valid committed offset (new group, or the committed offset is out of range). `earliest` starts at log start, `latest` at log end, `none` throws.

**Q: What is the log start offset?**
> The first offset still available on the partition. It advances as retention deletes segments or when `deleteRecords` is called.
