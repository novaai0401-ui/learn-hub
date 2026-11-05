# AI history and today's research track: topic checklist (acceptance test)

Written as of 2026-11-05. Sources consulted (dates are publication or access dates):
- Primary papers cited in lessons: Turing 1950; Dartmouth proposal 1955; Rosenblatt 1958; Minsky and Papert 1969; Lighthill 1973; Rumelhart, Hinton and Williams 1986; Hochreiter and Schmidhuber 1997; Cortes and Vapnik 1995; Bengio et al. 2003; Krizhevsky et al. 2012; Mikolov et al. 2013; Sutskever et al. 2014; Bahdanau et al. 2014; Vaswani et al. 2017; Devlin et al. 2018; Brown et al. 2020; Kaplan et al. 2020; Hoffmann et al. 2022; Ouyang et al. 2022; Rafailov et al. 2023; DeepSeek-R1 2025; Shumailov et al. (Nature, July 2024); Jones and Bergen, arXiv 2503.23674 (March 2025)
- EU AI Act Digital Omnibus: secureprivacy.ai "EU AI Act Digital Omnibus: the new high-risk AI deadlines" (2026), Gibson Dunn "EU AI Act Omnibus agreement" (2026), mondaq "EU Digital Omnibus on AI enters into force" (2026), Euronews (19 Nov 2025) (https://secureprivacy.ai/blog/eu-ai-act-digital-omnibus-the-new-high-risk-ai-deadlines-after-council-approval, https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/, https://www.mondaq.com/eu-digital-omnibus-on-ai-enters-into-force/1825722)
- US state and federal AI law: privacyworld.blog "The Colorado AI Act hits a wall" (May 2026), JD Supra US AI law update (2026), Clark Hill on the December 2025 executive order (https://www.privacyworld.blog/2026/05/the-colorado-ai-act-hits-a-wall-litigation-legislative-uncertainty-and-an-enforcement-standstill/, https://www.clarkhill.com/news-events/news/what-does-trumps-ai-executive-order-mean-for-colorados-ai-act/)
- MCP governance: Linux Foundation Agentic AI Foundation announcement coverage (9 Dec 2025) (https://rcpmag.com/Articles/2025/12/09/Linux-Foundation-Unites-Major-Tech-Firms.aspx, https://modelcontextprotocol.info/blog/joins-agentic-ai-foundation/); spec revisions per the in-repo MCP track
- Stanford HAI AI Index 2026 (13 April 2026), via coverage (https://starkinsider.com/2026/04/stanford-2026-ai-index-report.html, https://www.burges-salmon.com/articles/102mpq6/ai-in-2026-what-does-stanfords-ai-index-tell-us/)
- International AI Safety Report 2026 (3 Feb 2026) (https://internationalaisafetyreport.org/publication/2026-report-extended-summary-policymakers)
- METR time horizons and Time Horizon 1.1 (Jan 2026), via Wikipedia and LessWrong coverage (https://en.wikipedia.org/wiki/METR, https://www.lesswrong.com/posts/EYb2K9acKfyG2bome/metr-time-horizons-now-10x-year)
- Interview-question lists: letsdatascience "50 LLM and AI engineer interview questions for 2026", interviewquery AI engineer guide, techinterview.org RLHF and post-training topics 2026 (https://letsdatascience.com/blog/50-llm-and-ai-engineer-interview-questions-for-2026, https://www.interviewquery.com/p/ai-engineer-interview-questions, https://www.techinterview.org/post/3233475333/rlhf-post-training-interview-topics-2026/)
- Note: a search for "frontier models released October 2026" returned only low-quality, conflicting aggregator pages, so the track deliberately avoids naming specific late-2026 model versions.

Status legend: Covered = real explanation with an "Explain it like I'm 10" opener plus a runnable example or exercise. Paths are `content/ai-history-research/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Eras of AI and the hype-limit-winter cycle | 01/01 | Covered |
| 2 | Evidence ladder: established vs claims | 01/02 | Covered |
| 3 | Turing 1950 imitation game, ELIZA and the ELIZA effect | 02/01 | Covered |
| 4 | Dartmouth 1956, Logic Theorist, GPS, Lisp | 02/02 | Covered |
| 5 | Search: BFS, A*, heuristics, combinatorial explosion | 02/02 | Covered |
| 6 | Expert systems, forward chaining, certainty factors | 02/03 | Covered |
| 7 | Perceptron rule and convergence theorem | 03/01 | Covered |
| 8 | XOR failure, proof, Minsky and Papert 1969 | 03/02 | Covered |
| 9 | AI winters: ALPAC, Lighthill, DARPA, Lisp machines, Fifth Generation | 03/03 | Covered |
| 10 | Backprop history and XOR solved | 04/01 | Covered |
| 11 | CNNs, weight sharing, LeNet | 04/02 | Covered |
| 12 | RNNs, vanishing gradient, LSTM | 04/03 | Covered |
| 13 | SVMs, margin, kernel trick | 05/01 | Covered |
| 14 | Statistical NLP, n-grams, smoothing, perplexity | 05/02 | Covered |
| 15 | Ensembles, boosting, Deep Blue, Netflix Prize, 2006 DBNs | 05/03 | Covered |
| 16 | ImageNet and AlexNet; data, GPUs, ReLU; ResNet; AlphaGo | 06/01 | Covered |
| 17 | word2vec and the distributional hypothesis | 06/02 | Covered |
| 18 | n-gram vs neural LM experiment | 06/03 | Covered |
| 19 | Seq2seq and the bottleneck | 07/01 | Covered |
| 20 | Bahdanau and Luong attention | 07/02 | Covered |
| 21 | Transformer, self-attention, sqrt(d) scaling | 07/03 | Covered |
| 22 | BERT vs GPT, in-context learning, GPT-3 | 08/01 | Covered |
| 23 | Scaling laws, Kaplan vs Chinchilla, C = 6ND | 08/02 | Covered |
| 24 | RLHF, InstructGPT, ChatGPT | 08/03 | Covered |
| 25 | Multimodal (CLIP), open-weight models, open vs open source | 08/04 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Reasoning models, CoT, self-consistency, test-time compute | 09/01 | Covered |
| 2 | RLVR and GRPO, verifier hacking, sharpening debate | 09/02 | Covered |
| 3 | Agents, tool use and MCP history and governance | 09/03 | Covered |
| 4 | Long context, KV cache, efficient inference | 10/01 | Covered |
| 5 | MoE trade-offs and small models | 10/01 | Covered |
| 6 | Agent time horizons (METR) with uncertainty | 10/01 | Covered |
| 7 | Multimodal, world models, robotics VLAs | 10/02 | Covered |
| 8 | Synthetic data and model collapse | 10/02 | Covered |
| 9 | Interpretability: probes, superposition, SAEs, circuit tracing | 10/03 | Covered |
| 10 | Alignment and safety research, International AI Safety Report 2026 | 10/03 | Covered |
| 11 | The evaluation crisis and benchmark noise | 10/03, 12/03 | Covered |
| 12 | How teams ship AI products, cost model, caching, routing | 11/01 | Covered |
| 13 | Model selection, open vs closed, break-even | 11/02 | Covered |
| 14 | EU AI Act tiers and post-Omnibus timeline | 11/03 | Covered |
| 15 | US federal/state, China, UK, Korea, international | 11/03 | Covered |
| 16 | Reading papers: three passes, baselines, ablations | 12/01 | Covered |
| 17 | Tracking research; in-app Research feed (/research) | 12/02 | Covered |
| 18 | Judging hype; paired bootstrap | 12/03 | Covered |

## Top 20 interview questions
All twenty are answered in 13/01 with follow-ups: one-minute history; 1960s failure vs 2012; winters; backprop; vanishing gradient; SVMs; n-gram vs neural LM; word2vec; attention; Transformer; BERT vs GPT; scaling laws; RLHF; ChatGPT; reasoning models; RLVR/GRPO; MCP; research directions; open vs closed; EU AI Act. Status: Covered (20/20).

## Common hands-on tasks
| Task | Where | Status |
|---|---|---|
| Train a perceptron (AND/OR) | 03/01 run + exercise | Covered |
| Show the XOR failure; wire a hidden layer | 03/02 run + exercise | Covered |
| Backprop on XOR with gradient check | 04/01 run + exercise | Covered |
| n-gram vs neural LM perplexity | 06/03 run + exercise | Covered |
| Attention by hand (dot-product and additive) | 07/02 run + exercise | Covered |
| Causal self-attention, sqrt(d) scaling | 07/03 run + exercise | Covered |
| Fit a power law; Chinchilla sizing | 08/02 run + exercise | Covered |
| Bradley-Terry reward model | 08/03 run + exercise | Covered |
| Majority voting / test-time scaling | 09/01 run + exercise | Covered |
| RLVR toy policy, GRPO advantages | 09/02 run + exercise | Covered |
| Agent loop with JSON-RPC tool server | 09/03 run | Covered |
| KV-cache and MoE sizing | 10/01 run + exercise | Covered |
| Model collapse experiment | 10/02 run + exercise | Covered |
| Linear probe; benchmark noise floor | 10/03 run + exercise | Covered |
| Cost model and routing | 11/01 run + exercise | Covered |
| EU AI Act deadline calculator | 11/03 run + exercise | Covered |
| Paired bootstrap significance | 12/03 run + exercise | Covered |

Counts (author, before independent audit): core 25/25, senior 18/18, top-20 20/20, hands-on 17/17 Covered. See the auditor additions below for the post-audit totals.

## Auditor additions

Added 2026-11-05 by the independent audit (see `audit/tracks/ai-history-research.md`). Extra sources checked: Aalto
"Introduction to LLMs" course summary of AI eras and generative models (https://fitech101.aalto.fi/en/courses/introduction-to-large-language-models/part-1/5-summary),
Stanford CARS on the emergence "mirage" result (https://cars.stanford.edu/news/ais-ostensible-emergent-abilities-are-mirage),
METR Time Horizon 1.1 post, 29 Jan 2026 (https://metr.org/blog/2026-01-29-time-horizon-1-1/),
Stanford HAI AI Index 2026 technical-performance chapter (https://hai.stanford.edu/ai-index/2026-ai-index-report/technical-performance),
Mondaq / National Law Review on the AI Omnibus entering into force (https://www.mondaq.com/eu-digital-omnibus-on-ai-enters-into-force/1825722),
Baker McKenzie on the Colorado stay and rewrite (https://connectontech.bakermckenzie.com/colorado-two-step-already-facing-potential-amendments-a-federal-court-pauses-enforcement-of-colorados-forthcoming-ai-law/),
plus the interview lists already cited above (letsdatascience, interviewquery, techinterview.org).

### Core additions
| # | Topic | Lesson | Status |
|---|---|---|---|
| 26 | Hopfield networks, energy, Hebbian learning, Boltzmann machines, 2024 Physics Nobel | 04/04 | Covered |
| 27 | Deep RL milestones: TD-Gammon, Q-learning, DQN, AlphaGo/Zero/AlphaZero, AlphaFold | 06/04 | Covered |
| 28 | Generative models: VAE, GAN, diffusion (DDPM, latent diffusion), why diffusion won | 06/05 | Covered |
| 29 | Tokenisation history: BPE (Gage 1994, Sennrich 2016), WordPiece, SentencePiece, byte-level BPE | 08/05 | Covered |

### Senior additions
| # | Topic | Lesson | Status |
|---|---|---|---|
| 19 | Emergent abilities vs metric artefact (Wei 2022, Schaeffer 2023) | 08/06 | Covered |
| 20 | Hallucination causes and the grading-incentive argument (Kalai et al., 2025) | 08/06 | Covered |
| 21 | Measuring progress: AI Index 2026, METR TH 1.1, Epoch compute trends, International AI Safety Report 2026, trend fitting with uncertainty | 10/04 | Covered |

### Hands-on additions
| Task | Where | Status |
|---|---|---|
| Hopfield recall of a corrupted pattern; Hebbian weights | 04/04 run + 2 exercises | Covered |
| Tabular Q-learning; Bellman update by hand | 06/04 run + 2 exercises | Covered |
| Diffusion forward process and noise schedule; GAN optimal discriminator | 06/05 run + 2 exercises | Covered |
| Learn and apply BPE merges | 08/05 run + 2 exercises | Covered |
| Exact-match vs per-token metric; abstain vs guess scoring | 08/06 run + 2 exercises | Covered |
| Fit a doubling time with a bootstrap interval | 10/04 run + 2 exercises | Covered |
| Kernel trick without a library (dual SVM in numpy); RBF kernel value | 05/01 run + exercise | Covered |

Post-audit counts: core 29/29, senior 21/21, top-20 20/20, hands-on 24/24 Covered.
