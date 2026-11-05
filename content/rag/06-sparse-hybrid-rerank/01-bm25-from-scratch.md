---
title: BM25 from scratch
description: Okapi BM25 derived term by term (IDF, saturation k1, length normalization b), implemented, tuned on the golden set, and compared with learned sparse models like SPLADE.
minutes: 18
objectives:
  - Derive and implement BM25 including IDF, k1 and b
  - Explain why lexical retrieval still matters next to embeddings
  - Know the production options (Elasticsearch/OpenSearch, Tantivy, SPLADE, BGE-M3 sparse)
---

## Explain it like I'm 10

BM25 is a classic keyword search formula. It scores a document by how well its words match the question's words. Meaning-based search is weak at exact codes and names, and BM25 is great at them, so it is still widely used.

Think of searching a stack of letters for the word "E1043". BM25 gives points when a letter contains your words, with three sensible rules:
- **Rare words count more**: "E1043" appears in one letter, so it is a strong clue; "the" is everywhere and worth almost nothing.
- **Repeats help, but only up to a point**: saying "refund" 10 times should not beat a letter that says it twice and actually explains refunds.
- **Long letters get a handicap**: a 50-page letter contains many words just by chance.

Tiny example: with 30 documents, a word found in only 1 of them gets a weight of about 3.0, a word in 15 of them about 0.7, and a word in all 30 almost 0.

Where the picture stops working: BM25 only sees the words themselves, so "money back" still finds nothing about "refund".

Words to know:
- **Lexical search**: matching on the actual words.
- **IDF (inverse document frequency)**: a weight that is high for rare words.
- **TF (term frequency)**: how often a word appears in a document.
- **k1**: how quickly repeated words stop adding score.
- **b**: how strongly long documents are handicapped.
- **SPLADE**: a learned keyword search that also adds related words like "refund" for "money back".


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

## Why lexical search still matters

Dense embeddings match meaning; they are weak on **exact tokens**: error codes (E1043), SKUs, names, version numbers,
acronyms, legal citations, code identifiers, and words the embedding model never saw. Users of internal tools type
exactly these. BM25 is also cheap, needs no GPU or model, is explainable ("matched on these words") and is a strong
baseline on BEIR: many dense models only beat it in-domain.

## The formula, one piece at a time

For a query with terms `t` and a document `D`:

```text
score(D, Q) = Σ_t  IDF(t) · f(t,D)·(k1 + 1) / ( f(t,D) + k1·(1 − b + b·|D|/avgdl) )
IDF(t) = ln( 1 + (N − n(t) + 0.5) / (n(t) + 0.5) )
```

* **IDF**: a term in few documents (`n(t)` small) is informative; "the" is not. The `1 +` keeps it positive
  (Lucene's variant).
* **Term-frequency saturation (k1)**: plain TF-IDF grows linearly with repeats, so a keyword-stuffed page wins.
  BM25's TF part rises quickly then flattens toward `k1 + 1`. Typical `k1` is 1.2 to 2.0.
* **Length normalization (b)**: long documents contain more words by chance; `b` (typically 0.75) scales the TF
  part by length relative to the average. `b = 0` turns it off, `b = 1` normalizes fully.

Defaults: Lucene, Elasticsearch and OpenSearch use **k1 = 1.2, b = 0.75**; the `rank_bm25` package (and our setup
class) uses k1 = 1.5, b = 0.75. Since Lucene 8 the `(k1 + 1)` numerator factor is dropped: a constant per term, so
rankings are unchanged but raw scores differ. `rank_bm25`'s `BM25Okapi` uses a different IDF (no `1 +`, negative
IDFs floored by `epsilon`), so its scores will not match Lucene's either.

```python run
def bm25_tf(f, dl, avgdl, k1=1.5, b=0.75):
    return f * (k1 + 1) / (f + k1 * (1 - b + b * dl / avgdl))

print("tf  saturating BM25 part (k1=1.5, average length)")
for f in (1, 2, 3, 5, 10, 50):
    print(f"{f:3}  {bm25_tf(f, 10, 10):.3f}")
print("same tf=2, doc twice as long:", round(bm25_tf(2, 20, 10), 3), "| b=0:", round(bm25_tf(2, 20, 10, b=0), 3))
```

## Implementation

The `BM25` class in setup is exactly this (tokenize, document frequencies, average length, score per query term).
Here it is used on the golden set, sweeping `k1` and `b`:

```python run
print("k1    b    recall@3   mrr    ndcg@3")
for k1 in (0.5, 1.2, 2.0):
    for b in (0.0, 0.75, 1.0):
        bm = BM25(TEXT, k1=k1, b=b)
        r = evaluate(lambda q: bm.search(q, 10))
        print(f"{k1:<5} {b:<4} {r['recall@3']:8.3f} {r['mrr']:6.3f} {r['ndcg@3']:8.3f}")
miss = [q for q, rel in GOLD if not set(BM.search(q, 3)) & rel]
print("BM25 misses:", miss)
```

Our documents are short and similar in length, so `b` barely matters and lower `k1` slightly helps. On a corpus mixing
one-line FAQs with 50-page manuals, `b` matters a lot. The miss is the vocabulary mismatch we keep meeting: no word in
"How do I get my money back?" appears in the refund documents.

## In production

```json
PUT /kb
{ "settings": { "index": { "similarity": { "default": { "type": "BM25", "k1": 1.2, "b": 0.75 } } } },
  "mappings": { "properties": { "content": { "type": "text", "analyzer": "english" },
                                "tenant_id": { "type": "keyword" } } } }
```

```python
from rank_bm25 import BM25Okapi                     # quick in-memory prototype
bm = BM25Okapi([doc.split() for doc in corpus]); bm.get_top_n(query.split(), corpus, n=5)
```

The analyzer (tokenizer, lowercasing, stemming, stop words, synonyms) matters as much as the formula: a stemmer turns
"retained" and "retain" into one term, and a synonym list can fix known vocabulary gaps ("money back => refund").

**Learned sparse retrieval**: SPLADE and the sparse head of BGE-M3 use a transformer to produce a sparse vector over
the vocabulary, with **term expansion** (the vector for "money back" gets weight on "refund") and learned weights,
served from an inverted index like BM25. Elastic's ELSER is the same idea. They often beat BM25 and stay exact-term
friendly.

## Exercise

Implement BM25 scoring for one query against all documents **without** the `BM25` class (use `tokenize`, `TEXT`,
`IDS`, k1=1.5, b=0.75, the IDF above), then print the top 3 `(id, score rounded to 3)` for "error E1043 scope" and
whether your ranking equals `BM.search(..., 3)`.

```python exercise id=bm25-manual
def my_bm25(query, k1=1.5, b=0.75):
    docs = {i: tokenize(TEXT[i]) for i in IDS}
    # TODO: N, avgdl, document frequencies, then the score per doc
    return {}

sc = my_bm25("error E1043 scope")
top = sorted(sc.items(), key=lambda x: (-x[1], x[0]))[:3]
print([(i, round(s, 3)) for i, s in top])
print([i for i, _ in top] == BM.search("error E1043 scope", 3))
```

```text expect id=bm25-manual
[('d04', 9.299), ('d05', 2.297), ('d03', 1.967)]
True
```

```python solution id=bm25-manual
def my_bm25(query, k1=1.5, b=0.75):
    docs = {i: tokenize(TEXT[i]) for i in IDS}
    N = len(docs); avgdl = sum(map(len, docs.values())) / N
    df = Counter(t for d in docs.values() for t in set(d))
    out = {}
    for i, d in docs.items():
        tf = Counter(d); s = 0.0
        for t in tokenize(query):
            if tf[t]:
                idf = math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5))
                s += idf * tf[t] * (k1 + 1) / (tf[t] + k1 * (1 - b + b * len(d) / avgdl))
        out[i] = s
    return out

sc = my_bm25("error E1043 scope")
top = sorted(sc.items(), key=lambda x: (-x[1], x[0]))[:3]
print([(i, round(s, 3)) for i, s in top])
print([i for i, _ in top] == BM.search("error E1043 scope", 3))
```

## Exercise 2: IDF by hand

For N = 30 documents, compute the IDF above for a term in 1, 15 and 30 documents and print the list rounded to 3.
(By hand: ln(1 + 29.5/1.5) = ln 20.667, ln 2, ln(1 + 0.5/30.5).)

```python exercise id=bm25-idf
def idf(N, n):
    pass  # TODO
print([round(idf(30, n), 3) for n in (1, 15, 30)])
```

```text expect id=bm25-idf
[3.029, 0.693, 0.016]
```

```python solution id=bm25-idf
def idf(N, n):
    return math.log(1 + (N - n + 0.5) / (n + 0.5))
print([round(idf(30, n), 3) for n in (1, 15, 30)])
```

## Exercise 3: saturation vs keyword stuffing

At average document length the TF part is `f(k1+1)/(f+k1)`. For k1 = 1.2 and 2.0 print
`k1=<k1> tf1=<3 dec> tf10=<3 dec> ratio=<tf10/tf1, 3 dec> cap=<k1+1>`. Plain TF-IDF would give ratio 10.

```python exercise id=bm25-saturation
def part(f, k1):
    pass  # TODO
for k1 in (1.2, 2.0):
    pass  # TODO
```

```text expect id=bm25-saturation
k1=1.2 tf1=1.000 tf10=1.964 ratio=1.964 cap=2.2
k1=2.0 tf1=1.000 tf10=2.500 ratio=2.500 cap=3.0
```

```python solution id=bm25-saturation
def part(f, k1):
    return f * (k1 + 1) / (f + k1)
for k1 in (1.2, 2.0):
    print(f"k1={k1} tf1={part(1, k1):.3f} tf10={part(10, k1):.3f} ratio={part(10, k1) / part(1, k1):.3f} cap={k1 + 1}")
```

## Interview check

**Q: Explain BM25's parameters.**
> k1 controls term-frequency saturation: how quickly extra occurrences stop adding score (typical 1.2 to 2). b controls document-length normalization from 0 (none) to 1 (full), typically 0.75. IDF weights rare terms up. Tune both on a golden set; defaults are usually close.

**Q: Why use BM25 if we have embeddings?**
> Exact-match strength on identifiers, codes, names and rare jargon where embeddings blur; no model or GPU; explainable matches; strong zero-shot baseline. Combining it with dense retrieval (hybrid) usually beats either alone.

**Q: How does BM25 differ from TF-IDF?**
> TF saturates instead of growing linearly, documents are normalized by length relative to the average with a tunable strength, and IDF uses the probabilistic form. The result resists keyword stuffing and long-document bias.

**Q: What is SPLADE?**
> A learned sparse retriever: a transformer (MLM head) outputs a weight per vocabulary term, including expansion terms not in the text, sparsified with regularization, served by an inverted index. It captures some semantics like dense models while keeping exact-match behaviour and inverted-index efficiency.

**Q: How do analyzers affect lexical retrieval?**
> Tokenization, lowercasing, stemming or lemmatization, stop words, synonyms and language-specific handling decide which strings count as the same term. A wrong analyzer (no stemming, or splitting "E-1043" differently in query and index) causes misses no ranking formula can fix.
