---
title: Reranking with cross-encoders
description: Bi-encoders vs cross-encoders vs late interaction, a two-stage retrieve-then-rerank pipeline on a corpus full of look-alike distractors, and the latency budget that decides k.
minutes: 18
objectives:
  - Explain why a cross-encoder ranks better than a bi-encoder and why it cannot be the first stage
  - Build a retrieve-then-rerank pipeline and measure the gain at rank 1
  - Size the candidate set against a latency budget and know the real reranker APIs
---

## Explain it like I'm 10

Fast search finds maybe 50 possible answers but often puts a so-so one first. A reranker is a slower, smarter judge that reads the question and each candidate together and reorders them so the best answer is on top.

Think of a talent show. In the first round, judges glance at hundreds of short videos and quickly pick 20 (fast search). In the final round, a careful judge watches each of those 20 performers live and ranks them properly (reranker). The careful judge cannot watch all hundreds, there is not enough time.

Tiny example: for "How much does Pro cost?", fast search ranks first a page that says "Questions about how much Pro costs? See the pricing page", which mentions the question but does not answer it. The reranker notices the real pricing page actually contains "25 dollars" and moves it to first place.

Where the picture stops working: the careful judge can only rank who reached the final. If the right answer was not in the first 20, reranking cannot rescue it.

Words to know:
- **Bi-encoder**: turns question and passage into vectors separately, then compares them; fast.
- **Cross-encoder (reranker)**: reads question and passage together; accurate but slow.
- **Two-stage retrieval**: fast search for candidates, then a reranker for the final order.
- **Distractor**: a page that looks relevant but does not answer.
- **ColBERT / late interaction**: a middle option that keeps one vector per word and matches word by word.


```python setup
# Shared lab kit: a tiny knowledge base for "Nimbus" (a fictional project-management SaaS),
# a golden set of questions, and the helper functions every lesson builds on.
import math, re, random
from collections import Counter, defaultdict
import numpy as np
from html.parser import HTMLParser

DOCS = {
 "d01": ("billing", "public", "Refunds are available within 30 days of purchase for annual plans. Monthly plans are not refundable after the billing date."),
 "d02": ("billing", "public", "To request a reimbursement, open Billing > Invoices and click Request refund. Finance reviews requests within 5 business days."),
 "d03": ("errors", "public", "Error E1042 means the API key has expired. Generate a new key under Settings > API keys."),
 "d04": ("errors", "public", "Error E1043 means the API key lacks the required scope. Add the scope to the key and retry."),
 "d05": ("errors", "public", "Error E2001 indicates the upload exceeded the 50 MB file size limit."),
 "d06": ("account", "public", "Password reset: click Forgot password on the sign-in page and follow the link sent to your email. The link expires after 1 hour."),
 "d07": ("account", "public", "Two-factor authentication can be enabled under Settings > Security using an authenticator app."),
 "d08": ("account", "public", "Single sign-on with SAML is available on the Enterprise plan. Okta and Azure AD are supported identity providers."),
 "d09": ("plans", "public", "The Starter plan costs 10 dollars per user per month and includes 5 projects."),
 "d10": ("plans", "public", "The Pro plan costs 25 dollars per user per month and includes unlimited projects and priority support."),
 "d11": ("plans", "public", "The Enterprise plan has custom pricing, single sign-on, audit logs and a 99.95% uptime SLA."),
 "d12": ("data", "public", "Data is stored in the EU (Frankfurt) or US (Virginia) region, chosen when the workspace is created. The region cannot be changed later."),
 "d13": ("data", "public", "Backups run every 6 hours and are kept for 30 days. Restores are requested through support."),
 "d14": ("security", "public", "All data is encrypted at rest with AES-256 and in transit with TLS 1.3."),
 "d15": ("api", "public", "The REST API is rate limited to 100 requests per minute per key. Exceeding the limit returns HTTP 429."),
 "d16": ("api", "public", "Webhooks retry failed deliveries with exponential backoff for up to 24 hours."),
 "d17": ("data", "public", "To export your data, go to Settings > Export and choose CSV or JSON. Large exports are emailed as a download link."),
 "d18": ("data", "public", "Deleting a workspace becomes permanent after a 14 day grace period, during which it can be restored."),
 "d19": ("support", "public", "Support is available by email for all plans and by phone for Enterprise customers, 24/7."),
 "d20": ("product", "public", "The mobile app is available for iOS 16+ and Android 12+. Offline mode syncs changes when you reconnect."),
 "d21": ("product", "public", "Guests can view and comment on projects but cannot edit them. Guests are free and do not count as seats."),
 "d22": ("product", "public", "Admins can transfer project ownership from the member profile page before removing the member."),
 "d23": ("integrations", "public", "The Slack integration posts task updates to a channel. Connect it under Integrations > Slack."),
 "d24": ("integrations", "public", "The GitHub integration links commits to tasks when the commit message contains the task ID."),
 "d25": ("company", "public", "Nimbus was founded in 2019 and is headquartered in Lisbon."),
 "d26": ("company", "public", "Maria Costa is the CEO of Nimbus. She previously led engineering at Orbital."),
 "d27": ("company", "public", "Orbital is a satellite analytics company acquired by Nimbus in 2023."),
 "d28": ("company", "internal", "The Lisbon office hosts the support team and the data platform team."),
 "d29": ("billing", "public", "Invoices are issued on the first day of each billing cycle and can be paid by card or bank transfer."),
 "d30": ("billing", "internal", "Seats are billed pro rata when members are added in the middle of a billing cycle."),
}
IDS = list(DOCS)
TEXT = {i: DOCS[i][2] for i in IDS}
META = {i: {"category": DOCS[i][0], "acl": DOCS[i][1]} for i in IDS}

# Golden set: question -> ids of the documents that contain the answer.
GOLD = [
 ("How do I get my money back?", {"d01", "d02"}),
 ("What does error E1042 mean?", {"d03"}),
 ("I forgot my password", {"d06"}),
 ("How much does the Pro plan cost?", {"d10"}),
 ("Is my data encrypted?", {"d14"}),
 ("Can I move my workspace to another region?", {"d12"}),
 ("What happens if I send too many API requests?", {"d15"}),
 ("Which identity providers work with SAML login?", {"d08"}),
 ("How long are backups retained?", {"d13"}),
 ("Do guests cost extra?", {"d21"}),
 ("How do I download all my data?", {"d17"}),
 ("What is error E2001?", {"d05"}),
 ("How do I fix E1043?", {"d04"}),
 ("Who is the CEO of the company that acquired Orbital?", {"d26", "d27"}),
 ("Can I undo deleting a workspace?", {"d18"}),
]

STOP = set("a an the is are was were be to of and or in on for with by at as it its this that do does did i my me you your we our can how what which who when where why from into than then there their them they not no".split())

def stem(w):
    for suf in ("ing", "ed", "es", "s"):
        if len(w) > 4 and w.endswith(suf):
            return w[: -len(suf)]
    return w

def tokenize(text, stop=True):
    toks = re.findall(r"[a-z0-9]+", text.lower())
    return [stem(t) for t in toks if not (stop and t in STOP)]

# --- sparse: BM25 (Okapi) ---------------------------------------------------------
class BM25:
    def __init__(self, texts, k1=1.5, b=0.75):
        self.ids = list(texts)
        self.docs = [tokenize(texts[i]) for i in self.ids]
        self.k1, self.b = k1, b
        self.N = len(self.docs)
        self.avgdl = sum(map(len, self.docs)) / self.N
        self.df = Counter(t for d in self.docs for t in set(d))
        self.tf = [Counter(d) for d in self.docs]
    def idf(self, t):
        n = self.df.get(t, 0)
        return math.log(1 + (self.N - n + 0.5) / (n + 0.5))
    def scores(self, query):
        q = tokenize(query)
        out = {}
        for i, (tf, d) in enumerate(zip(self.tf, self.docs)):
            s = 0.0
            for t in q:
                f = tf.get(t, 0)
                if f:
                    s += self.idf(t) * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * len(d) / self.avgdl))
            out[self.ids[i]] = s
        return out
    def search(self, query, k=5):
        sc = self.scores(query)
        return [i for i, s in sorted(sc.items(), key=lambda x: (-x[1], x[0]))[:k] if s > 0]

# --- "dense": a deterministic stand-in for a neural embedding model ---------------
# A real model learns that "money back" ~ "refund". We fake that knowledge with a small
# concept lexicon, plus hashed character trigrams (which, like real models, blur exact codes).
CONCEPTS = {
 "refund": "refund", "reimbursement": "refund", "money": "refund", "back": "refund", "refundable": "refund",
 "cost": "price", "costs": "price", "pricing": "price", "price": "price", "dollar": "price", "much": "price", "extra": "price", "free": "price",
 "forgot": "reset", "forgotten": "reset", "reset": "reset", "password": "password",
 "encrypted": "encrypt", "encryption": "encrypt", "encrypt": "encrypt", "aes": "encrypt", "tls": "encrypt",
 "move": "change", "change": "change", "changed": "change", "migrate": "change",
 "many": "rate", "limit": "rate", "limited": "rate", "429": "rate", "rate": "rate", "throttle": "rate",
 "retained": "retain", "kept": "retain", "retain": "retain", "retention": "retain",
 "download": "export", "export": "export", "exports": "export",
 "undo": "restore", "restore": "restore", "restored": "restore", "recover": "restore",
 "login": "login", "sign": "login", "sso": "login", "single": "login", "saml": "login",
 "ceo": "lead", "led": "lead", "runs": "lead", "head": "lead",
 "acquired": "acquire", "bought": "acquire", "acquisition": "acquire",
 "guests": "guest", "guest": "guest", "seats": "seat", "seat": "seat",
}
DIM = 384

def _h(s, mod=DIM):
    # stable hash (Python's hash() is salted per process, so never use it for vectors)
    v = 2166136261
    for ch in s.encode():
        v = ((v ^ ch) * 16777619) & 0xFFFFFFFF
    return v % mod

def embed(text):
    v = np.zeros(DIM)
    for w in re.findall(r"[a-z0-9]+", text.lower()):
        if w in STOP:
            continue
        if not any(ch.isdigit() for ch in w):   # codes like e1042 only survive as sub-word pieces
            c = CONCEPTS.get(w) or CONCEPTS.get(stem(w))
            v[_h("c:" + (c or stem(w)))] += 1.0
        p = f"#{w}#"
        for j in range(len(p) - 2):
            v[_h("g:" + p[j:j + 3])] += 0.25
    n = np.linalg.norm(v)
    return v / n if n else v

EMB = np.array([embed(TEXT[i]) for i in IDS])

def dense_search(query, k=5, ids=None):
    pool = IDS if ids is None else ids
    M = np.array([EMB[IDS.index(i)] for i in pool])
    s = M @ embed(query)
    order = sorted(range(len(pool)), key=lambda j: (-round(float(s[j]), 9), pool[j]))
    return [pool[j] for j in order[:k]]

BM = BM25(TEXT)

def rrf(rankings, k=60):
    sc = defaultdict(float)
    for r in rankings:
        for rank, d in enumerate(r, 1):
            sc[d] += 1.0 / (k + rank)
    return [d for d, _ in sorted(sc.items(), key=lambda x: (-x[1], x[0]))]

def hybrid_search(query, k=5, depth=10):
    return rrf([BM.search(query, depth), dense_search(query, depth)])[:k]

# --- metrics -------------------------------------------------------------------------
def recall_at_k(ret, rel, k): return len(set(ret[:k]) & rel) / len(rel)
def precision_at_k(ret, rel, k): return len(set(ret[:k]) & rel) / k
def hit_at_k(ret, rel, k): return 1.0 if set(ret[:k]) & rel else 0.0
def mrr(ret, rel):
    for i, d in enumerate(ret, 1):
        if d in rel: return 1.0 / i
    return 0.0
def ndcg_at_k(ret, rel, k):
    dcg = sum(1 / math.log2(i + 1) for i, d in enumerate(ret[:k], 1) if d in rel)
    idcg = sum(1 / math.log2(i + 1) for i in range(1, min(len(rel), k) + 1))
    return dcg / idcg

def evaluate(search_fn, k=3, gold=GOLD):
    rows = [(search_fn(q), rel) for q, rel in gold]
    n = len(rows)
    return {"recall@%d" % k: round(sum(recall_at_k(r, g, k) for r, g in rows) / n, 3),
            "mrr": round(sum(mrr(r, g) for r, g in rows) / n, 3),
            "ndcg@%d" % k: round(sum(ndcg_at_k(r, g, k) for r, g in rows) / n, 3)}

# --- a deterministic fake LLM ---------------------------------------------------------
def split_sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]

def fake_llm(question, contexts):
    """Extractive 'LLM': answers with the context sentence that best overlaps the question,
    citing its source. contexts = list of (doc_id, text). Returns "I don't know" when nothing overlaps."""
    q = set(tokenize(question)) | {CONCEPTS.get(t, t) for t in tokenize(question)}
    best, best_s = None, 0
    for did, text in contexts:
        for s in split_sentences(text):
            toks = set(tokenize(s)) | {CONCEPTS.get(t, t) for t in tokenize(s)}
            score = len(q & toks)
            if score > best_s:
                best, best_s = f"{s} [{did}]", score
    return best if best else "I don't know based on the provided context."

# A longer structured document for chunking experiments.
HANDBOOK = """# Nimbus Security Handbook

## Access control
Every employee gets a laptop with full-disk encryption. Access to production requires a hardware security key. Production access is reviewed every quarter by the security team. Contractors never receive production access.

## Passwords
Passwords must be at least 14 characters long. Password managers are mandatory for all staff. Shared accounts are forbidden; each person uses an individual login. Passwords are never sent over chat or email.

## Incident response
Report a suspected incident in the #security channel within 15 minutes of noticing it. The on-call engineer acknowledges within 30 minutes. Customer-impacting incidents are disclosed to affected customers within 72 hours. A blameless postmortem is written within 5 business days.

## Data retention
Customer data is deleted 30 days after a workspace is closed. Audit logs are retained for 400 days. Application logs are retained for 14 days and never contain passwords or tokens.

## Vendors
New vendors that process customer data need a security review before signing. The review checks SOC 2 reports and data processing agreements. Vendor access is revoked within 24 hours of contract end.

## Travel
Laptops must never be left unattended in vehicles. Use the company VPN on public Wi-Fi. Lost devices are reported to IT within one hour so they can be wiped remotely.
"""
HB_GOLD = [
 ("How long are audit logs retained?", "Audit logs are retained for 400 days"),
 ("What is the minimum password length?", "at least 14 characters long"),
 ("How quickly must I report a security incident?", "within 15 minutes of noticing it"),
 ("When are customers told about incidents?", "disclosed to affected customers within 72 hours"),
 ("What does production access require?", "requires a hardware security key"),
 ("What happens to vendor access when a contract ends?", "revoked within 24 hours of contract end"),
 ("What should I do if I lose my laptop?", "reported to IT within one hour"),
 ("Do contractors get production access?", "Contractors never receive production access"),
]

def chunk_hit_rate(chunks, k=1, gold=HB_GOLD):
    """Fraction of handbook questions whose answer phrase sits entirely inside one of the top-k chunks (BM25)."""
    bm = BM25({str(i): c for i, c in enumerate(chunks)})
    hits = 0
    for q, ans in gold:
        top = bm.search(q, k)
        hits += any(ans.lower() in " ".join(chunks[int(t)].split()).lower() for t in top)
    return round(hits / len(gold), 3)

# Chunkers (built in module 02)
def fixed_chunks(text, size, overlap=0):
    step = size - overlap
    return [text[i:i + size] for i in range(0, max(len(text) - overlap, 1), step)]

def sentence_chunks(text, max_chars):
    out, cur = [], ""
    for s in split_sentences(" ".join(text.split())):
        if cur and len(cur) + 1 + len(s) > max_chars:
            out.append(cur); cur = s
        else:
            cur = (cur + " " + s).strip()
    return out + [cur] if cur else out

def recursive_chunks(text, size, seps=("\n## ", "\n\n", "\n", ". ", " ")):
    """LangChain-style: split on the coarsest separator present, recurse into pieces that are
    still too big, then greedily merge neighbours back up to `size`."""
    def rec(text, seps):
        if len(text) <= size: return [text]
        sep = next((s for s in seps if s in text), None)
        if sep is None: return fixed_chunks(text, size)
        parts = text.split(sep)
        parts = [parts[0]] + [sep + p for p in parts[1:]]    # keep the separator with what follows it
        pieces = []
        for p in parts:
            pieces += [p] if len(p) <= size else rec(p, seps[seps.index(sep) + 1:])
        out, cur = [], ""
        for p in pieces:
            if cur and len(cur) + len(p) > size:
                out.append(cur); cur = p
            else:
                cur += p
        return out + [cur]
    return [c.strip() for c in rec(text, seps) if c.strip()]

# Synthetic vectors for the ANN lessons (module 04): clustered, unit-normalized, seeded.
def make_vectors(n=2000, d=32, clusters=20, seed=0):
    rng = np.random.default_rng(seed)
    centers = rng.normal(size=(clusters, d))
    X = centers[rng.integers(0, clusters, n)] + 0.6 * rng.normal(size=(n, d))
    return X / np.linalg.norm(X, axis=1, keepdims=True)

def exact_topk(X, q, k=10):
    return [int(i) for i in np.argsort(-(X @ q), kind="stable")[:k]]

def kmeans(X, k, iters=10, seed=0):
    rng = np.random.default_rng(seed)
    C = X[rng.choice(len(X), k, replace=False)].copy()
    for _ in range(iters):
        a = np.argmin(((X[:, None, :] - C[None]) ** 2).sum(-1), axis=1)
        for j in range(k):
            if np.any(a == j): C[j] = X[a == j].mean(0)
    return C, a

# HNSW (built in module 04)
import heapq

class HNSW:
    """Hierarchical Navigable Small World graph (Malkov and Yashunin, 2016), inner-product similarity."""
    def __init__(self, M=8, ef_construction=32, seed=0, heuristic=True):
        self.heuristic = heuristic
        self.M, self.M0, self.efc = M, 2 * M, ef_construction
        self.mL = 1 / math.log(M)                    # level multiplier: P(level >= l) = M^-l
        self.rng = random.Random(seed)
        self.vecs, self.links, self.entry, self.top = [], [], None, -1
        self.dist_count = 0
    def sim(self, q, i):
        self.dist_count += 1
        return float(self.vecs[i] @ q)
    def search_layer(self, q, entry_points, ef, layer):
        visited = set(entry_points)
        cand = [(-self.sim(q, e), e) for e in entry_points]   # max-heap on similarity
        heapq.heapify(cand)
        best = [(-s, e) for s, e in cand]                      # min-heap of the ef best found
        heapq.heapify(best)
        while cand:
            s, c = heapq.heappop(cand)
            if -s < best[0][0] and len(best) >= ef: break      # closest candidate is worse than our worst
            for n in self.links[c].get(layer, []):
                if n in visited: continue
                visited.add(n)
                sn = self.sim(q, n)
                if len(best) < ef or sn > best[0][0]:
                    heapq.heappush(cand, (-sn, n)); heapq.heappush(best, (sn, n))
                    if len(best) > ef: heapq.heappop(best)
        return sorted(best, reverse=True)                       # [(sim, id)] best first
    def add(self, v):
        i = len(self.vecs); self.vecs.append(v)
        level = int(-math.log(1 - self.rng.random()) * self.mL)
        self.links.append({l: [] for l in range(level + 1)})
        if self.entry is None:
            self.entry, self.top = i, level; return
        ep = [self.entry]
        for l in range(self.top, level, -1):                    # greedy descent through upper layers
            ep = [self.search_layer(v, ep, 1, l)[0][1]]
        for l in range(min(level, self.top), -1, -1):
            found = self.search_layer(v, ep, self.efc, l)
            m = self.M0 if l == 0 else self.M
            neigh = self.select(v, found, m)
            self.links[i][l] = neigh
            for n in neigh:                                     # bidirectional links, pruned to m
                self.links[n][l].append(i)
                if len(self.links[n][l]) > m:
                    cands = sorted(((float(self.vecs[x] @ self.vecs[n]), x) for x in self.links[n][l]), reverse=True)
                    self.links[n][l] = self.select(self.vecs[n], cands, m)
            ep = [n for _, n in found]
        if level > self.top: self.entry, self.top = i, level
    def select(self, v, found, m):
        """found = [(sim, id)] best first. The simple rule keeps the m closest. The HNSW heuristic keeps a
        candidate only if it is closer to v than to every neighbour already kept, which preserves links
        in many directions (including bridges between clusters)."""
        if not self.heuristic: return [n for _, n in found[:m]]
        kept = []
        for s, e in found:
            if all(s > float(self.vecs[e] @ self.vecs[r]) for r in kept):
                kept.append(e)
                if len(kept) == m: break
        return kept
    def search(self, q, k=10, ef=32):
        ep = [self.entry]
        for l in range(self.top, 0, -1):
            ep = [self.search_layer(q, ep, 1, l)[0][1]]
        return [n for _, n in self.search_layer(q, ep, max(ef, k), 0)[:k]]

# A harder corpus: the 30 docs plus keyword-stuffed "pointer" pages that mention the question but do not answer it,
# and a simulated cross-encoder (module 06).
DISTRACTORS = {
 "x01": "Questions about how much the Pro plan costs? Compare the Pro plan cost with the Starter plan on the pricing page.",
 "x02": "Error E1042, error E1043 and error E2001 are common errors. See the error reference for what each error code means.",
 "x03": "Backups FAQ: how long backups are retained and how backup restores work is explained in the data guide.",
 "x04": "Password help: forgot password, password reset and password rules are covered in the account guide.",
 "x05": "Refund FAQ: money back questions and refund requests are covered in the billing guide.",
 "x06": "Encryption overview: whether your data is encrypted and how is described in the security whitepaper.",
 "x07": "Region FAQ: questions about moving a workspace to another region are answered by support.",
 "x08": "API guide: what happens if you send too many API requests is covered in the API limits page.",
 "x09": "Guests FAQ: do guests cost extra? See the seats and guests article.",
 "x10": "Workspace FAQ: can I undo deleting a workspace? The deletion article explains it.",
}
BIG = {**TEXT, **DISTRACTORS}
BIG_BM = BM25(BIG)
BIG_IDS = list(BIG)
BIG_EMB = np.array([embed(BIG[i]) for i in BIG_IDS])
def big_dense(q, k=10):
    s = BIG_EMB @ embed(q)
    return [BIG_IDS[j] for j in sorted(range(len(BIG_IDS)), key=lambda j: (-round(float(s[j]), 9), j))[:k]]
def big_hybrid(q, k=10):
    return rrf([BIG_BM.search(q, 20), big_dense(q, 20)])[:k]

def concepts(text):
    out = set()
    for w in re.findall(r"[a-z0-9]+", text.lower()):
        if w in STOP: continue
        out.add(CONCEPTS.get(w) or CONCEPTS.get(stem(w)) or stem(w))
    return out

POINTER = re.compile(r"\b(see the|covered in|explained in|described in|answered by|explains it|faq)\b", re.I)
def cross_encoder(q, d):
    """Simulated cross-encoder: reads query and passage TOGETHER. Scores (1) how many of the query's concepts the
    passage covers, (2) whether the passage contains the kind of answer the question asks for, and (3) penalises
    passages that only point elsewhere. A trained cross-encoder learns these signals from labelled pairs."""
    qc, dc = concepts(q), concepts(d)
    s = len(qc & dc) / max(len(qc), 1)
    ql = q.lower()
    if re.search(r"how (much|long|many|often)", ql) and re.search(r"\d", d): s += 0.5
    if re.search(r"\b(mean|what is)\b", ql) and re.search(r"\b(means|indicates)\b", d): s += 0.5
    if POINTER.search(d): s -= 0.6
    return round(s, 4)

def rerank(q, cand, k=None):
    ranked = sorted(cand, key=lambda d: (-cross_encoder(q, BIG[d]), cand.index(d)))
    return ranked[:k] if k else ranked

# What an LLM returns when asked "write 3 alternative phrasings of this search query" (scripted, deterministic).
MULTI_QUERY = {
 "How do I get my money back?": ["request a refund", "refund policy for my plan", "reimbursement of a payment"],
 "What does error E1042 mean?": ["E1042 error meaning", "API key expired error", "fix error E1042"],
 "I forgot my password": ["reset my password", "password reset link", "cannot sign in forgot password"],
 "How much does the Pro plan cost?": ["Pro plan price per user", "Pro plan pricing", "cost of Pro subscription"],
 "Is my data encrypted?": ["data encryption at rest", "encryption in transit TLS", "how is data protected"],
 "Can I move my workspace to another region?": ["change workspace data region", "migrate workspace region", "data residency region"],
 "What happens if I send too many API requests?": ["API rate limit", "HTTP 429 too many requests", "requests per minute limit"],
 "Which identity providers work with SAML login?": ["SAML single sign-on providers", "Okta Azure AD SSO", "SSO identity provider support"],
 "How long are backups retained?": ["backup retention period", "how long backups are kept", "backup schedule"],
 "Do guests cost extra?": ["are guests free", "do guests count as seats", "guest pricing"],
 "How do I download all my data?": ["export data CSV JSON", "data export settings", "download workspace export"],
 "What is error E2001?": ["E2001 error meaning", "upload size limit error", "file too large error"],
 "How do I fix E1043?": ["E1043 missing scope", "API key scope error", "add scope to API key"],
 "Who is the CEO of the company that acquired Orbital?": ["company that acquired Orbital", "Nimbus CEO", "who leads Nimbus"],
 "Can I undo deleting a workspace?": ["restore deleted workspace", "workspace deletion grace period", "recover a deleted workspace"],
}

# What an LLM writes when asked to "write a short passage that answers the question" (HyDE). Facts may be wrong.
HYDE = {
 "How do I get my money back?": "You can request a refund from the billing page. Refunds for annual plans are processed within a few days.",
 "What does error E1042 mean?": "Error E1042 means your API key is invalid or has expired. Create a new API key in settings.",
 "I forgot my password": "Click Forgot password on the sign-in page and we will email you a password reset link.",
 "How much does the Pro plan cost?": "The Pro plan costs 20 dollars per user per month.",
 "Is my data encrypted?": "Yes, all customer data is encrypted at rest and in transit using industry standard encryption.",
 "Can I move my workspace to another region?": "The data region of a workspace is chosen at creation and usually cannot be changed.",
 "What happens if I send too many API requests?": "The API enforces a rate limit; requests over the limit receive HTTP 429 Too Many Requests.",
 "Which identity providers work with SAML login?": "SAML single sign-on supports identity providers such as Okta, Azure AD and Google.",
 "How long are backups retained?": "Backups are kept for 30 days and run daily.",
 "Do guests cost extra?": "Guests are free and do not count toward paid seats.",
 "How do I download all my data?": "Go to Settings and export your data as a CSV or JSON download.",
 "What is error E2001?": "Error E2001 indicates the uploaded file is larger than the maximum file size.",
 "How do I fix E1043?": "Error E1043 means the API key is missing a required scope; add the scope and retry.",
 "Who is the CEO of the company that acquired Orbital?": "Orbital was acquired by a larger company whose CEO previously led engineering at Orbital.",
 "Can I undo deleting a workspace?": "Deleted workspaces can be restored during a grace period before deletion becomes permanent.",
}

# What an LLM writes at INDEX time for "list 2 questions this passage answers" (scripted, deterministic).
DOC_QUESTIONS = {
 "d01": ["Can I get a refund on an annual plan?", "Are monthly plans refundable?"],
 "d02": ["How do I ask for my money back?", "How long does a refund request take?"],
 "d03": ["What does error E1042 mean?", "What do I do when my API key expired?"],
 "d04": ["What does error E1043 mean?", "How do I fix a missing API key scope?"],
 "d05": ["What is error E2001?", "What is the maximum upload size?"],
 "d06": ["How do I reset a forgotten password?", "How long is a password reset link valid?"],
 "d07": ["How do I turn on two-factor authentication?", "Which authenticator apps work?"],
 "d08": ["Is SAML single sign-on supported?", "Which identity providers can I use?"],
 "d09": ["How much is the Starter plan?", "How many projects does Starter include?"],
 "d10": ["How much is the Pro plan?", "Which plan has priority support?"],
 "d11": ["What does the Enterprise plan include?", "What is the uptime SLA?"],
 "d12": ["Where is my data stored?", "Can I change my workspace region?"],
 "d13": ["How often are backups taken?", "How long are backups kept?"],
 "d14": ["Is my data encrypted?", "Which encryption is used?"],
 "d15": ["What is the API rate limit?", "Why do I get HTTP 429?"],
 "d16": ["Do webhooks retry?", "What happens when a webhook delivery fails?"],
 "d17": ["How do I export my data?", "Which export formats are available?"],
 "d18": ["Can a deleted workspace be restored?", "When is workspace deletion permanent?"],
 "d19": ["How do I contact support?", "Is phone support available?"],
 "d20": ["Is there a mobile app?", "Does the app work offline?"],
 "d21": ["Do guests count as paid seats?", "Can guests edit projects?"],
 "d22": ["How do I transfer project ownership?", "What happens to projects when a member is removed?"],
 "d23": ["How do I connect Slack?", "Can task updates be posted to Slack?"],
 "d24": ["How do I link GitHub commits to tasks?", "Does Nimbus integrate with GitHub?"],
 "d25": ["When was Nimbus founded?", "Where is Nimbus headquartered?"],
 "d26": ["Who is the CEO of Nimbus?", "Where did the CEO work before?"],
 "d27": ["What is Orbital?", "Who acquired Orbital?"],
 "d28": ["Which teams work in the Lisbon office?", "Where is the support team?"],
 "d29": ["When are invoices issued?", "How can I pay an invoice?"],
 "d30": ["How are seats billed mid-cycle?", "Are added members billed pro rata?"],
}
```

## Bi-encoder vs cross-encoder

| | Bi-encoder (embedding) | Cross-encoder (reranker) | Late interaction (ColBERT) |
|---|---|---|---|
| Input | query and passage encoded **separately** | query and passage **concatenated**, one forward pass | separate, one vector **per token** |
| Interaction | one dot product at the end | full attention between every query and passage token | MaxSim over token vectors |
| Precompute docs | yes, index once | no, must run per (query, passage) pair | yes, but many vectors per doc |
| Cost per query | one embedding + ANN lookup | N model passes for N candidates | moderate, large index |
| Quality | good recall | best precision at the top | between |

A cross-encoder sees "how much" in the question *and* "25 dollars" in the passage in the same attention pass, so it
can judge "does this passage **answer** this question", not just "is it about the same topic". It is too slow to run
over millions of documents, so it re-scores the top 20 to 100 candidates from a fast first stage: **two-stage
retrieval**.

## The distractor problem

Real knowledge bases are full of pages that *mention* the question without answering it: FAQ indexes, "see the
pricing page" stubs, navigation pages, outdated duplicates. Setup adds ten such pages (`DISTRACTORS`) to the 30 docs
(`BIG`, with its own BM25 and dense index). They are keyword-stuffed, so first-stage retrievers love them.

```python run
for i in ("x01", "x05"): print(i, BIG[i])
print()
q = "How much does the Pro plan cost?"
print("hybrid  :", big_hybrid(q, 3))
print("reranked:", rerank(q, big_hybrid(q, 10), 3))
for d in big_hybrid(q, 3): print(f"  cross_encoder({d}) = {cross_encoder(q, BIG[d])}")
```

> `cross_encoder` in setup is a **simulation**: it scores query-concept coverage, whether the passage contains the
> *kind* of answer asked for (a number for "how much", a definition for "what does X mean") and penalises pointer
> pages. A real cross-encoder learns these signals (and many more) from millions of labelled pairs, but the effect
> on ranking is the same shape.

## Experiment: does reranking pay?

```python run
runs = {
    "bm25": lambda q: BIG_BM.search(q, 10),
    "dense": lambda q: big_dense(q, 10),
    "hybrid": lambda q: big_hybrid(q, 10),
    "hybrid top10 + rerank": lambda q: rerank(q, big_hybrid(q, 10)),
    "bm25 top3 + rerank": lambda q: rerank(q, BIG_BM.search(q, 3)),
}
print(f"{'pipeline':24} {'hit@1':>6} {'mrr':>6} {'recall@3':>9}")
for name, fn in runs.items():
    r1, r3 = evaluate(fn, k=1), evaluate(fn, k=3)
    hit1 = sum(hit_at_k(fn(q), rel, 1) for q, rel in GOLD) / len(GOLD)
    print(f"{name:24} {hit1:6.3f} {r1['mrr']:6.3f} {r3['recall@3']:9.3f}")
```

First-stage retrieval already has the answers in the top 3 (recall@3 = 1.0 for hybrid), but at rank 1 it usually
shows a distractor. Reranking the top 10 lifts hit@1 from 0.2 to above 0.9. Reranking BM25's top 3 stops lower:
**a reranker can only reorder what the first stage gave it**, so first-stage recall at the candidate depth (here
BM25's recall@3) is a hard ceiling. Invest in first-stage recall, then let the reranker fix precision.

## Choosing the candidate depth

```python run
# Latency model: reranker cost grows linearly with candidates (batched on GPU it is sub-linear, but still grows)
first_stage_ms, per_pair_ms, budget_ms = 25, 1.8, 120
for n in (10, 25, 50, 100):
    total = first_stage_ms + n * per_pair_ms
    print(f"rerank {n:3} candidates -> {total:6.1f} ms {'OK' if total <= budget_ms else 'over budget'}")
```

Measure recall@N of the first stage for several N: pick the smallest N where it plateaus, then check the reranker
fits the latency budget at that N. Typical: retrieve 50 to 100, rerank to 5 to 10.

## Real rerankers (static)

```python
# Open model, local
from sentence_transformers import CrossEncoder
ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")      # or "BAAI/bge-reranker-v2-m3"
scores = ce.predict([(query, passage) for passage in candidates])

# Cohere
import cohere
co = cohere.ClientV2()
res = co.rerank(model="rerank-v4.0-pro", query=query, documents=candidates, top_n=5)   # also -fast, rerank-v3.5; v5.0 listed in 2026
ranked = [candidates[r.index] for r in res.results]

# Voyage
import voyageai
res = voyageai.Client().rerank(query, candidates, model="rerank-3", top_k=5)      # or rerank-3-lite; rerank-2.5 is legacy
```

Other options: Jina reranker, mixedbread rerankers, ColBERTv2 / Jina-ColBERT late interaction (RAGatouille), and
**LLM rerankers** (ask an LLM to score or order candidates; RankGPT-style listwise) which are strong but slow and
expensive. Rerank scores are also useful as a **relevance threshold**: drop candidates below a cut-off so that the
generator sees fewer distractors, and abstain when nothing passes.

## Exercise

Use the reranker score as a threshold: for each golden question, rerank `big_hybrid(q, 10)` and keep only candidates
with `cross_encoder` score ≥ 0.5 (at most 3). Print the average number of passages kept and the fraction of
questions where at least one kept passage is relevant, both rounded to 3.

```python exercise id=threshold
kept_counts, hits = [], 0
for q, rel in GOLD:
    pass  # TODO
print(round(sum(kept_counts) / len(GOLD), 3), round(hits / len(GOLD), 3))
```

```text expect id=threshold
1.933 0.933
```

```python solution id=threshold
kept_counts, hits = [], 0
for q, rel in GOLD:
    ranked = rerank(q, big_hybrid(q, 10))
    kept = [d for d in ranked if cross_encoder(q, BIG[d]) >= 0.5][:3]
    kept_counts.append(len(kept))
    hits += bool(set(kept) & rel)
print(round(sum(kept_counts) / len(GOLD), 3), round(hits / len(GOLD), 3))
```

## Exercise 2: ColBERT MaxSim by hand

Query token vectors `[[1,0],[0,1]]`. Doc A tokens `[[0.6,0.8],[0.8,0.6]]`, doc B tokens `[[1,0],[0,0.5]]`. MaxSim =
sum over query tokens of the max dot product with any doc token. Print the dict of scores (rounded 3) and the winner.
(By hand: A = 0.8 + 0.8, B = 1 + 0.5.)

```python exercise id=colbert-maxsim
Qt = np.array([[1.0, 0.0], [0.0, 1.0]])
docs = {"A": np.array([[0.6, 0.8], [0.8, 0.6]]), "B": np.array([[1.0, 0.0], [0.0, 0.5]])}
# TODO
```

```text expect id=colbert-maxsim
{'A': 1.6, 'B': 1.5} A
```

```python solution id=colbert-maxsim
Qt = np.array([[1.0, 0.0], [0.0, 1.0]])
docs = {"A": np.array([[0.6, 0.8], [0.8, 0.6]]), "B": np.array([[1.0, 0.0], [0.0, 0.5]])}
sc = {k: round(float((Qt @ D.T).max(axis=1).sum()), 3) for k, D in docs.items()}
print(sc, max(sc, key=sc.get))
```

## Exercise 3: candidate depth vs the ceiling

For N = 1, 3, 5, 10 rerank `big_hybrid(q, N)` and print `N=<N> hit@1=<3 decimals>` over GOLD. Predict N=1 first:
reranking one candidate cannot change anything.

```python exercise id=rerank-depth
for N in (1, 3, 5, 10):
    pass  # TODO
```

```text expect id=rerank-depth
N=1 hit@1=0.200
N=3 hit@1=0.933
N=5 hit@1=0.933
N=10 hit@1=0.933
```

```python solution id=rerank-depth
for N in (1, 3, 5, 10):
    h1 = sum(hit_at_k(rerank(q, big_hybrid(q, N)), rel, 1) for q, rel in GOLD) / len(GOLD)
    print(f"N={N} hit@1={h1:.3f}")
```

## Interview check

**Q: Why is a cross-encoder more accurate than a bi-encoder?**
> It processes query and passage jointly, so attention can match specific query tokens to passage tokens and judge whether the passage answers the question. A bi-encoder compresses each side into one vector independently, losing fine-grained interactions.

**Q: Why not use the cross-encoder for first-stage retrieval?**
> It needs a forward pass per (query, document) pair and nothing can be precomputed, so scoring millions of documents per query is far too slow. Use a cheap first stage (BM25, dense, hybrid) for recall, then rerank the top N for precision.

**Q: How do you pick how many candidates to rerank?**
> Plot first-stage recall@N on a golden set and choose where it plateaus, then confirm the reranker latency at that N fits the budget (p95, at target QPS). Typical values are 20 to 100 candidates reranked down to 3 to 10.

**Q: Your reranker improved offline nDCG but users see no improvement. Why might that be?**
> Possible causes: the first stage did not retrieve the right passages, so there was nothing to reorder; the generator already handled the order; the reranker is out of domain or truncates long passages; eval set mismatch with real queries; or added latency caused timeouts or fallbacks. Look at per-query traces.

**Q: What is ColBERT?**
> Late interaction: encode query and document into one vector per token, and score with the sum over query tokens of the maximum similarity to any document token (MaxSim). Document token vectors are precomputed, so it is much cheaper than a cross-encoder while capturing token-level matching; the cost is a much larger index (mitigated by compression in ColBERTv2 and PLAID).
