---
title: "Interview problems: strings, arrays and linked lists"
description: Two pointers, sliding window, hashing for O(n), anagram and palindrome checks, two-sum, and reversing a linked list iteratively and recursively.
minutes: 15
objectives:
  - Apply two-pointer, sliding-window and hash-map techniques
  - Reverse a singly linked list in O(1) extra space
  - State time and space complexity for each solution
---

## Explain it like I'm 10

Interviewers ask small puzzles about text, number lists and linked chains. A few tricks solve most, each by avoiding repeated work.

The tricks:
- A lookup table (hash map): remember what you have already seen, so you never search twice. Two-sum asks "which two numbers add up to 9?" In [2, 7, 11, 15], when you reach 7 you ask "have I seen 2?" Yes, so the answer is the first two numbers.
- Two pointers: one finger at each end of a word, moving inward, checking that letters match. That tests a palindrome, like "racecar".
- Sliding window: a magnifying glass sliding along text, growing and shrinking, to find the longest stretch with no repeated letter. In "abcabcbb" that is "abc", length 3.

A linked list is a chain of paper clips where each clip points to the next. To reverse it, walk along and turn each clip to point backwards, remembering the next clip before you turn the current one.

Also say how the work grows: checking every pair grows far faster than one pass.

Words to know:
- **Two pointers**: two positions moving through the data together.
- **Sliding window**: a moving range over a sequence.
- **Hash map lookup**: finding a value by key in about constant time.
- **Linked list**: nodes where each one points to the next.
- **Time / space complexity**: how running time and memory grow with input size.
- **Anagram / palindrome**: same letters rearranged / reads the same backwards.

## Techniques that solve most warm-up questions

| Technique | Signals | Example |
|---|---|---|
| HashMap / HashSet lookup | "find a pair / duplicate", O(n) wanted | two-sum, first unique char |
| Two pointers | sorted input, palindromes, in-place partition | reverse, remove duplicates |
| Sliding window | "longest/shortest substring with…" | longest substring without repeats |
| Counting array `int[26]` | lower-case letters only | anagram check |
| Prefix sums | range sums | subarray sum equals k |

Narrate as you code: brute force first with its complexity, then the optimisation, then edge
cases (empty, single element, duplicates, negatives, overflow).

```java run
import java.util.*;

public class ClassicProblems {
    static int[] twoSum(int[] nums, int target) {                 // O(n) time, O(n) space
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            Integer j = seen.get(target - nums[i]);
            if (j != null) return new int[] { j, i };
            seen.put(nums[i], i);
        }
        return new int[0];
    }

    static boolean isPalindrome(String s) {                       // two pointers, skip non-alphanumerics
        int i = 0, j = s.length() - 1;
        while (i < j) {
            while (i < j && !Character.isLetterOrDigit(s.charAt(i))) i++;
            while (i < j && !Character.isLetterOrDigit(s.charAt(j))) j--;
            if (Character.toLowerCase(s.charAt(i++)) != Character.toLowerCase(s.charAt(j--))) return false;
        }
        return true;
    }

    static int longestUniqueSubstring(String s) {                 // sliding window, O(n)
        Map<Character, Integer> last = new HashMap<>();
        int best = 0, start = 0;
        for (int end = 0; end < s.length(); end++) {
            char c = s.charAt(end);
            if (last.containsKey(c) && last.get(c) >= start) start = last.get(c) + 1;
            last.put(c, end);
            best = Math.max(best, end - start + 1);
        }
        return best;
    }

    static char firstUnique(String s) {
        Map<Character, Integer> counts = new LinkedHashMap<>();
        for (char c : s.toCharArray()) counts.merge(c, 1, Integer::sum);
        for (Map.Entry<Character, Integer> e : counts.entrySet()) if (e.getValue() == 1) return e.getKey();
        return '_';
    }

    public static void main(String[] args) {
        System.out.println(Arrays.toString(twoSum(new int[] { 2, 7, 11, 15 }, 9)));
        System.out.println(isPalindrome("A man, a plan, a canal: Panama") + " " + isPalindrome("race a car"));
        System.out.println(longestUniqueSubstring("abcabcbb") + " " + longestUniqueSubstring("pwwkew"));
        System.out.println(firstUnique("swiss") + " " + firstUnique("aabb"));
    }
}
```

## Reversing a linked list

Iterative: walk the list with three references (`prev`, `curr`, `next`) and flip each pointer.
O(n) time, **O(1)** space. Recursive is elegant but uses O(n) stack (overflows on long lists).

```java run
class Node {
    int val;
    Node next;
    Node(int val, Node next) { this.val = val; this.next = next; }
}

public class ReverseList {
    static Node reverse(Node head) {
        Node prev = null, curr = head;
        while (curr != null) {
            Node next = curr.next;   // 1. save
            curr.next = prev;        // 2. flip
            prev = curr;             // 3. advance
            curr = next;
        }
        return prev;
    }

    static Node reverseRecursive(Node head) {
        if (head == null || head.next == null) return head;
        Node newHead = reverseRecursive(head.next);
        head.next.next = head;
        head.next = null;
        return newHead;
    }

    static Node middle(Node head) {                // fast/slow pointers
        Node slow = head, fast = head;
        while (fast != null && fast.next != null) { slow = slow.next; fast = fast.next.next; }
        return slow;
    }

    static Node of(int... vals) {
        Node head = null;
        for (int i = vals.length - 1; i >= 0; i--) head = new Node(vals[i], head);
        return head;
    }

    static String str(Node n) {
        StringBuilder sb = new StringBuilder();
        for (; n != null; n = n.next) sb.append(n.val).append(n.next != null ? "->" : "");
        return sb.length() == 0 ? "empty" : sb.toString();
    }

    public static void main(String[] args) {
        System.out.println(str(reverse(of(1, 2, 3, 4, 5))));
        System.out.println(str(reverseRecursive(of(1, 2, 3))));
        System.out.println(str(reverse(of())));
        System.out.println("middle " + middle(of(1, 2, 3, 4, 5)).val);
    }
}
```

## Exercise: anagram groups

Group words that are anagrams of each other. Output groups ordered by their first word's position
in the input, each group in input order.

```java exercise id=anagram-groups
import java.util.*;

public class AnagramGroups {
    static List<List<String>> group(String[] words) {
        // TODO: key = sorted characters; LinkedHashMap keeps first-seen order
        return new ArrayList<>();
    }

    public static void main(String[] args) {
        System.out.println(group(new String[] { "eat", "tea", "tan", "ate", "nat", "bat" }));
    }
}
```

```text expect id=anagram-groups
[[eat, tea, ate], [tan, nat], [bat]]
```

```java solution id=anagram-groups
import java.util.*;

public class AnagramGroups {
    static List<List<String>> group(String[] words) {
        Map<String, List<String>> groups = new LinkedHashMap<>();
        for (String w : words) {
            char[] cs = w.toCharArray();
            Arrays.sort(cs);
            groups.computeIfAbsent(new String(cs), k -> new ArrayList<>()).add(w);
        }
        return new ArrayList<>(groups.values());
    }

    public static void main(String[] args) {
        System.out.println(group(new String[] { "eat", "tea", "tan", "ate", "nat", "bat" }));
    }
}
```

## Exercise: reverse in groups of k

Reverse the linked list in groups of `k` nodes; a final group shorter than `k` stays as is.
Example: `1..8`, k = 3 → `3->2->1->6->5->4->7->8`.

```java exercise id=reverse-k-group
class ListNode {
    int val;
    ListNode next;
    ListNode(int val) { this.val = val; }
}

public class ReverseKGroup {
    static ListNode reverseK(ListNode head, int k) {
        // TODO
        return head;
    }

    static ListNode of(int n) {
        ListNode dummy = new ListNode(0), t = dummy;
        for (int i = 1; i <= n; i++) { t.next = new ListNode(i); t = t.next; }
        return dummy.next;
    }

    static String str(ListNode n) {
        StringBuilder sb = new StringBuilder();
        for (; n != null; n = n.next) sb.append(n.val).append(n.next != null ? "->" : "");
        return sb.toString();
    }

    public static void main(String[] args) {
        System.out.println(str(reverseK(of(8), 3)));
        System.out.println(str(reverseK(of(4), 2)));
        System.out.println(str(reverseK(of(3), 1)));
    }
}
```

```text expect id=reverse-k-group
3->2->1->6->5->4->7->8
2->1->4->3
1->2->3
```

```java solution id=reverse-k-group
class ListNode {
    int val;
    ListNode next;
    ListNode(int val) { this.val = val; }
}

public class ReverseKGroup {
    static ListNode reverseK(ListNode head, int k) {
        ListNode check = head;
        for (int i = 0; i < k; i++) {
            if (check == null) return head;          // fewer than k left: keep order
            check = check.next;
        }
        ListNode prev = null, curr = head;
        for (int i = 0; i < k; i++) {
            ListNode next = curr.next;
            curr.next = prev;
            prev = curr;
            curr = next;
        }
        head.next = reverseK(curr, k);               // old head is now the group's tail
        return prev;
    }

    static ListNode of(int n) {
        ListNode dummy = new ListNode(0), t = dummy;
        for (int i = 1; i <= n; i++) { t.next = new ListNode(i); t = t.next; }
        return dummy.next;
    }

    static String str(ListNode n) {
        StringBuilder sb = new StringBuilder();
        for (; n != null; n = n.next) sb.append(n.val).append(n.next != null ? "->" : "");
        return sb.toString();
    }

    public static void main(String[] args) {
        System.out.println(str(reverseK(of(8), 3)));
        System.out.println(str(reverseK(of(4), 2)));
        System.out.println(str(reverseK(of(3), 1)));
    }
}
```

## Exercise: move zeroes in place

Move all zeroes to the end while keeping the order of non-zero elements, in place, O(n), using
a write pointer.

```java exercise id=move-zeroes
import java.util.Arrays;

public class MoveZeroes {
    static void moveZeroes(int[] a) {
        // TODO
    }

    public static void main(String[] args) {
        int[] a = { 0, 1, 0, 3, 12 };
        moveZeroes(a);
        System.out.println(Arrays.toString(a));
        int[] b = { 0, 0, 1 };
        moveZeroes(b);
        System.out.println(Arrays.toString(b));
    }
}
```

```text expect id=move-zeroes
[1, 3, 12, 0, 0]
[1, 0, 0]
```

```java solution id=move-zeroes
import java.util.Arrays;

public class MoveZeroes {
    static void moveZeroes(int[] a) {
        int w = 0;
        for (int x : a) if (x != 0) a[w++] = x;
        while (w < a.length) a[w++] = 0;
    }

    public static void main(String[] args) {
        int[] a = { 0, 1, 0, 3, 12 };
        moveZeroes(a);
        System.out.println(Arrays.toString(a));
        int[] b = { 0, 0, 1 };
        moveZeroes(b);
        System.out.println(Arrays.toString(b));
    }
}
```

## Interview check

- **How do you solve two-sum in O(n)?**
  > One pass with a HashMap from value to index: for each element check whether `target - x` was seen, otherwise record `x`. O(n) time and space; sorting plus two pointers is O(n log n) with O(1) extra space but loses original indices.
- **Reverse a linked list: complexity of iterative vs recursive?**
  > Both O(n) time. Iterative uses O(1) extra space; recursive uses O(n) call stack and can overflow on long lists.
- **How do you find the middle of a linked list or detect a cycle?**
  > Fast and slow pointers: fast moves two steps, slow one. When fast reaches the end slow is at the middle; if they ever meet, there is a cycle (Floyd's algorithm).
- **Why use `StringBuilder` when building strings in a loop?**
  > Strings are immutable, so `+=` in a loop copies the whole string each time (O(n²)). `StringBuilder` appends into a growable buffer, amortized O(1) per append.
- **How do you check if two strings are anagrams?**
  > Compare lengths, then count characters with an `int[26]` (or a map for Unicode) incrementing for one string and decrementing for the other; all counts must be zero. O(n). Sorting both is O(n log n).
