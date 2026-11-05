---
title: Interval problems
description: Merge and insert intervals, interval scheduling by earliest end, minimum meeting rooms with a heap or sweep line, and intersection of interval lists.
minutes: 15
objectives:
  - Merge and insert intervals after sorting by start
  - Maximise non-overlapping intervals by sorting by end, and prove it
  - Count the rooms needed with a sweep line or a min-heap of end times
---

## Explain it like I'm 10

Interval problems are about ranges with a start and end, like meetings. The trick is usually to sort them, either by start or by end, then sweep through once.

**Picture it:** a timetable of club meetings. To merge overlapping ones, sort by start time and join any meeting that starts before the previous one ends. To fit the most meetings in one room, keep choosing the one that finishes earliest, leaving the most time for the rest. To count how many rooms you need, walk through time adding one at each start and removing one at each end.

**Tiny example:** meetings [1, 3], [2, 6], [8, 10]. Merged: [1, 6], [8, 10]. Rooms needed: at time 2, two meetings overlap, so 2 rooms.

**Words to know:**
- **Interval**: a range with a start and end.
- **Overlap**: two intervals sharing some time.
- **Merge intervals**: combine overlapping ranges.
- **Interval scheduling**: pick the most non-overlapping intervals, by earliest end.
- **Sweep line**: process start and end events in time order.
- **Meeting rooms**: the minimum rooms for all meetings, the maximum overlap.
- **Intersection**: the ranges two lists have in common.

## Two sort orders

| Goal | Sort by | Why |
|---|---|---|
| Merge overlapping intervals | **start** | overlaps become adjacent |
| Keep the most non-overlapping | **end** | finishing earliest leaves the most room (exchange argument) |
| Rooms or maximum concurrency | events (start +1, end −1) | sweep line |

Agree the boundary convention with the interviewer: does `[1,2]` overlap `[2,3]`? For meetings, usually not (end is exclusive). For merging, usually yes.

```js run
function merge(iv) {
  const a = [...iv].sort((x, y) => x[0] - y[0]), out = [];
  for (const [s, e] of a) {
    if (out.length && s <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], e);
    else out.push([s, e]);
  }
  return out;
}
console.log(JSON.stringify(merge([[1, 3], [2, 6], [8, 10], [15, 18]])), JSON.stringify(merge([[1, 4], [4, 5]])), JSON.stringify(merge([[1, 4], [2, 3]])));
```

O(n log n) for the sort plus an O(n) scan.

## Exercise: insert interval

Insert `newIv` into a sorted, non-overlapping list and merge as needed. Do it in O(n) without re-sorting: copy the intervals ending before it, merge the overlapping ones, then copy the rest.

```js exercise id=dsa-insert-interval
function insert(ivs, newIv) {
  return ivs;
}
console.log(JSON.stringify(insert([[1, 3], [6, 9]], [2, 5])));
console.log(JSON.stringify(insert([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8])));
console.log(JSON.stringify(insert([], [5, 7])));
console.log(JSON.stringify(insert([[1, 5]], [6, 8])));
```

```text expect id=dsa-insert-interval
[[1,5],[6,9]]
[[1,2],[3,10],[12,16]]
[[5,7]]
[[1,5],[6,8]]
```

```js solution id=dsa-insert-interval
function insert(ivs, newIv) {
  const out = [];
  let i = 0, [s, e] = newIv;
  while (i < ivs.length && ivs[i][1] < s) out.push(ivs[i++]);
  while (i < ivs.length && ivs[i][0] <= e) { s = Math.min(s, ivs[i][0]); e = Math.max(e, ivs[i][1]); i++; }
  out.push([s, e]);
  while (i < ivs.length) out.push(ivs[i++]);
  return out;
}
console.log(JSON.stringify(insert([[1, 3], [6, 9]], [2, 5])));
console.log(JSON.stringify(insert([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8])));
console.log(JSON.stringify(insert([], [5, 7])));
console.log(JSON.stringify(insert([[1, 5]], [6, 8])));
```

## Exercise: non-overlapping intervals

Return the minimum number of intervals to remove so that the rest don't overlap. Touching intervals (`[1,2]`, `[2,3]`) are fine. Sort by end, and keep each interval whose start is ≥ the last kept end.

```js exercise id=dsa-erase-overlap
function eraseOverlapIntervals(iv) {
  return 0;
}
console.log(eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]]));
console.log(eraseOverlapIntervals([[1, 2], [1, 2], [1, 2]]));
console.log(eraseOverlapIntervals([[1, 2], [2, 3]]));
console.log(eraseOverlapIntervals([[1, 100], [11, 22], [1, 11], [2, 12]]));
```

```text expect id=dsa-erase-overlap
1
2
0
2
```

```js solution id=dsa-erase-overlap
function eraseOverlapIntervals(iv) {
  const a = [...iv].sort((x, y) => x[1] - y[1]);
  let kept = 0, lastEnd = -Infinity;
  for (const [s, e] of a) if (s >= lastEnd) { kept++; lastEnd = e; }
  return iv.length - kept;
}
console.log(eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]]));
console.log(eraseOverlapIntervals([[1, 2], [1, 2], [1, 2]]));
console.log(eraseOverlapIntervals([[1, 2], [2, 3]]));
console.log(eraseOverlapIntervals([[1, 100], [11, 22], [1, 11], [2, 12]]));
```

## Exercise: meeting rooms II (sweep line)

What is the minimum number of rooms such that no two overlapping meetings share one (end is exclusive)? Sort the starts and the ends separately and walk both: a start before the next end needs a new room. Otherwise a room frees up. O(n log n).

```js exercise id=dsa-meeting-rooms
function minRooms(iv) {
  return 0;
}
console.log(minRooms([[0, 30], [5, 10], [15, 20]]), minRooms([[7, 10], [2, 4]]), minRooms([[1, 5], [5, 10]]), minRooms([[1, 10], [2, 9], [3, 8], [4, 7]]), minRooms([]));
```

```text expect id=dsa-meeting-rooms
2 1 1 4 0
```

```js solution id=dsa-meeting-rooms
function minRooms(iv) {
  const starts = iv.map((x) => x[0]).sort((a, b) => a - b);
  const ends = iv.map((x) => x[1]).sort((a, b) => a - b);
  let rooms = 0, best = 0, j = 0;
  for (let i = 0; i < starts.length; i++) {
    while (j < ends.length && ends[j] <= starts[i]) { rooms--; j++; }
    rooms++;
    best = Math.max(best, rooms);
  }
  return best;
}
console.log(minRooms([[0, 30], [5, 10], [15, 20]]), minRooms([[7, 10], [2, 4]]), minRooms([[1, 5], [5, 10]]), minRooms([[1, 10], [2, 9], [3, 8], [4, 7]]), minRooms([]));
```

## Interview check

**Q: Why sort by end for maximum non-overlapping intervals?**
> Exchange argument: the interval that ends first leaves the most room for the rest. Replacing the first interval of any optimal schedule with the earliest-ending one keeps it valid and keeps the count. Sorting by start fails when a long interval starts first.

**Q: Meeting rooms with a heap instead?**
> Sort by start and keep a min-heap of end times. For each meeting, pop if the earliest end is ≤ its start, then push its end. The heap's maximum size is the answer. O(n log n), and it also tells you which room becomes free, which is useful for assigning rooms.

**Q: Intersection of two sorted interval lists?**
> Two pointers. The overlap is `[max(s1, s2), min(e1, e2)]` when it is non-empty. Advance whichever interval ends first. O(m + n).

**Q: What front-end problems are interval problems?**
> Calendar layouts (overlapping events in columns, Google Calendar style), text highlight ranges (merging selections or search-hit spans), and virtualised list windows. Time-range filtering and merging video buffered ranges (`TimeRanges`) are others.

**Q: Maximum concurrent users given login/logout times?**
> A sweep line over the events: +1 at login and −1 at logout. Sort, putting logouts before logins at equal times if the end is exclusive. The running maximum is the answer. O(n log n), or O(n + T) with counting over a bounded time range.
