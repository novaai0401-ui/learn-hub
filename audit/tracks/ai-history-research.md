# Independent audit: ai-history-research

Auditor: independent pass, 2026-11-05. Every one of the 39 original lessons was read in full, plus the 6 added lessons.
The author's self-audit (all Covered) was not taken on trust; grades below come from reading the passages.

## Final scores

| Area | Round 1 (author's 39 lessons, strengthened checklist) | Round 2 (after fill) |
|---|---|---|
| Core | 25 Covered, 2 Partial, 2 Missing of 29 = 86.2% | 29/29 Covered = 100% |
| Senior | 18 Covered, 2 Partial, 1 Missing of 21 = 85.7% | 21/21 Covered = 100% |
| Top-20 questions | 20/20 Covered = 100% | 20/20 Covered = 100% |
| Hands-on | 17 Covered, 0 Partial, 7 Missing of 24 = 70.8% | 24/24 Covered = 100% |

Rounds: 2 (audit, fill, verify, re-grade). Final verify line:
`45 lessons, 52 exercises, 52 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

Round-1 Partial/Missing items: Hopfield/Boltzmann (Partial: one Nobel table row in 06/01), deep RL milestones
(Partial: AlphaGo row only), generative models (Missing: diffusion named in 08/04 table only), tokenisation (Missing),
emergence (Partial: one Q&A in 01/02), hallucination (Missing), measuring progress (Missing as a topic; figures scattered).

## Per-item grades (final)

Core 1 to 25 (author's list): all Covered, evidence in the lesson named in `audit/topics/ai-history-research.md`; each
was read in full. Notable checks: 02/02 A* (run cell gives 14 cost, 54 vs 15 expansions, matching the prose); 03/02 XOR
proof section; 04/01 history table (Linnainmaa 1970, Werbos 1974, RHW 1986); 06/01 AlexNet 15.3% vs 26.2%; 07/03 paper
table (28.4 / 41.8 BLEU, 3.5 days on 8 P100); 08/02 Chinchilla 5.76e23 FLOPs, 70B / 1.4T.
Core 26 Hopfield: 04/04 "The history", "A Hopfield net, live", "Capacity". Core 27 deep RL: 06/04 timeline and Q-learning
sections. Core 28 generative: 06/05 timeline, forward process, GAN exercise. Core 29 tokenisation: 08/05.
Senior 1 to 18: Covered, lessons per checklist (09/01 to 12/03). Senior 19 and 20: 08/06 "Emergence" and "Hallucination".
Senior 21: 10/04 "Headline figures" and trend fit.
Top-20: 13/01, all 20 read; each answer is consistent with the corrected lesson facts (Q19 and Q20 re-checked after edits).
Hands-on: every task maps to a run cell plus an exercise (table in the topics file).

## Fact corrections made

1. 11/02 and its Interview check: AI Index 2026 open-closed gap. Was "a few points, after it nearly closed in early
   2025". Now 3.3 points on Arena as of March 2026, up from 0.5 in August 2024 (closed briefly in 2024, reopened in 2025),
   per the HAI technical-performance chapter.
2. 11/03 Digital Omnibus: added the Commission proposal date (19 Nov 2025), Council approval (29 Jun 2026), Official
   Journal publication 24 Jul 2026 as Regulation (EU) 2026/1744, in force 27 Jul 2026, labelled as from agreeing secondary
   sources not checked against EUR-Lex. Milestone dates (2 Dec 2027, 2 Aug 2028) confirmed.
3. 11/03 Colorado: was "stayed in April 2026 and reported as rewritten; in flux". Now: delayed to 30 Jun 2026; xAI suit
   and federal-court stay of enforcement (late April 2026, DOJ intervened); SB 26-189 signed 14 May 2026, repeal and
   re-enactment in narrower form, compliance from 1 Jan 2027; AG rulemaking hearing reported for 26 Oct 2026; labelled
   unconfirmed against docket and legislature. Interview-check answer updated to match.
4. 10/01 and 13/03 METR: was "faster doubling since 2024 ... unreliable beyond about 16 hours" (the 16-hour figure is not
   in METR's TH1.1 post). Now: TH1.1 blog 29 Jan 2026, suite 170 to 228 tasks, about 196 days per doubling long-run,
   131 days since 2023, 89 days since 2024, only 5 of 31 8h+ tasks with human baselines; single-model press figures
   labelled unconfirmed.
5. 08/01 timeline order: ULMFiT (Jan 2018) now before ELMo (Feb 2018 arXiv; NAACL June 2018 added).
6. 09/01 timeline order: self-consistency (Mar 2022) now before zero-shot CoT (May 2022).
7. 05/01, 05/03, 10/03: scikit-learn removed from run cells (slow import; not the point of the lessons). Replaced with a
   numpy dual SVM (projected gradient ascent, bias folded into the kernel, labelled a simplification vs SMO), numpy CART
   trees / random forest / AdaBoost, and a numpy logistic-regression probe. Prose numbers updated to the new outputs
   (ensemble: stump 0.79/0.77, tree 1.00/0.90, forest 0.99/0.90, AdaBoost 0.96/0.91; the conclusion changed: boosting is
   best here, and the forest barely beats one tree with only two features). Production sklearn/xgboost code kept in
   static fences.

Verified unchanged (primary or reliable sources): International AI Safety Report 2026, 3 Feb 2026, chaired by Bengio,
100+ experts; MCP spec revision 2026-07-28 removed the initialize handshake and session IDs (stateless); Agentic AI
Foundation 9 Dec 2025; SB 53 in force 1 Jan 2026; DeepSeek-R1 in Nature Sep 2025; Lighthill 1973 for the SRC; ALPAC 1966;
AlexNet, ResNet (3.57%), Transformer, Chinchilla and GPT-3 figures; Nobel 2024 citations.

## Expected outputs checked by hand (not by running the author's solution)

era-lookup, evidence, explosion (35^d), cf (0.6, 0.8, 0.88), perceptron-or (traced all four epochs: [1,1], b 0, epoch 4),
xnor, horizon (ln 1e-3 / ln f), feature-map, uniform-ppl, crowd (n = 11 gives 0.7535), sigmoid-ceiling, fraction,
additive (softmax of 1.367, 0, 0.443), signal (rounding of 0.15 n), chinchilla, bt, vote-exact, grpo-adv, shrink,
m-plus-n, moe-ratio, noise-floor, routing (2673 and 1126.8 worked by hand), breakeven, applicable, verdict, topk, drill,
assess. New exercises worked by hand before writing the expect: hebb, capacity, q-update, disc-return, dstar, alphabar
(exp(-0.645) check), top-pair, apply-merges, exact-match, guess, yearly, work-week, rbf-value. No wrong expects found in
the original track.

## Run cells checked against prose

All 43 original run cells were executed with system Python from a scratchpad script and compared with the surrounding
text (for example A* 54 vs 15 expansions, word2vec cosines, n-gram vs neural 0.438 / 0.201 / 0.176 and cos 0.862,
seq2seq errors 0.489 / 0.738 / 0.864, KV cache 327.7 GB, Q-learning values 0.9^k). No mismatches in unchanged lessons;
the changed and new lessons' cells were re-run and their prose written from the actual output.

## Explain-it-like-I'm-10 openers

Every lesson, including the six new ones, opens with a child-level on-ramp with an everyday example and defined words.
None of the original openers needed rewriting: each was read and found plain-language (the most technical, 10/01 and
11/01, define every term they use). The three interview-prep lessons use a practice-oriented opener, which fits their role.

## Lessons added (39 to 45)

04-connectionism/04-hopfield-and-boltzmann, 06-deep-learning/04-deep-rl-alphago-alphafold,
06-deep-learning/05-generative-models-gans-diffusion, 08-llm-era/05-tokenization-bpe,
08-llm-era/06-emergence-and-hallucination, 10-research-today/04-measuring-progress. Exercises 39 to 52 (13 new,
including one added to 05/01).

## Still labelled unconfirmed in the content

Omnibus regulation number and OJ dates (secondary sources only), Colorado court and rulemaking status, single-model METR
horizons from press. These are labelled in the lessons rather than stated as fact.
