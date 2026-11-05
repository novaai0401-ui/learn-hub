# Coverage scoreboard

The measured interview-coverage scores for every LearnHub track, at the end of the gap-filling rounds (late October 2026).

## How the scores are measured

- An independent auditor grades each track against a researched checklist. It does not rely on the author's own self-report.
- Each item is graded:
  - **Covered**: a real explanation, read in full.
  - **Partial**: mentioned, but shallow.
  - **Missing**: not there at all.
- Score per area = (Covered + 0.5 × Partial) / total.
- The audit rounds repeat until every area reaches 100%.

## New tracks

Each new track has a researched checklist in `audit/topics/<track>.md` and an audit report in `audit/tracks/<track>.md`. The report has per-item evidence, fact corrections, hand-checked exercise outputs and the run-cell-vs-prose check.

| Track | Lessons | Exercises | Core | Senior | Top-20 | Hands-on | Rounds |
|---|---|---|---|---|---|---|---|
| Data Structures & Algorithms (`dsa`) | 48 | 110 | 41/41 | 20/20 | 20/20 | 13/13 | 2 |
| Design Principles & Patterns (`design-principles`) | 50 | 78 | 28/28 | 30/30 | 20/20 | 25/25 | 2 |
| System Design & Architecture (`system-design`) | 66 | 91 | 29/29 | 22/22 | 34/34 | 28/28 | 2 |
| React & Redux (`react`) | 50 | 69 | 30/30 | 28/28 | 20/20 | 16/16 | 2 |
| Next.js (`nextjs`) | 42 | 49 | 33/33 | 28/28 | 20/20 | 15/15 | 2 |
| Node.js (`nodejs`) | 40 | 46 | 31/31 | 21/21 | 20/20 | 20/20 | 2 |
| Front-end Architecture & Tooling (`frontend-architecture`) | 46 | 58 | 32/32 | 23/23 | 20/20 | 23/23 | 2 |
| Docker & Containers (`docker`) | 34 | 44 | 27/27 | 16/16 | 20/20 | 11/11 | 2 + prose check |
| Kubernetes (`kubernetes`) | 50 | 55 | 27/27 | 25/25 | 22/22 | 24/24 | 2 + fact pass |
| OpenShift & Lightspeed (`openshift`) | 36 | 38 | 24/24 | 22/22 | 20/20 | 10/10 | 3 |
| CI/CD with Harness & Tekton (`cicd`) | 42 | 45 | 36/36 | 24/24 | 20/20 | 18/18 | 2 |
| Apache Kafka (`kafka`) | 37 | 39 | 25/25 | 21/21 | 20/20 | 13/13 | 3 |
| Engineering Leadership & Interview Craft (`leadership`) | 48 | 50 | 24/24 | 20/20 | 20/20 | 16/16 | 2 + prose check |
| FastAPI (`fastapi`) | 46 | 51 | 27/27 | 21/21 | 20/20 | 15/15 | 2 |
| REST API design (`rest`) | 47 | 63 | 24/24 | 23/23 | 20/20 | 26/26 | 2 |
| gRPC and Protocol Buffers (`grpc`) | 48 | 63 | 28/28 | 23/23 | 20/20 | 27/27 | 2 |
| Agile and Scrum Master (`agile`) | 45 | 49 | 23/23 | 21/21 | 20/20 | 10/10 | 2 |
| PMP certification (`pmp`) | 47 | 59 | 20/20 | 13/13 | 20/20 | 14/14 | 2 |
| Microservices and design principles (`microservices`) | 50 | 64 | 21/21 | 25/25 | 20/20 | 22/22 | 2 |
| Clean code principles (`clean-code`) | 42 | 52 | 25/25 | 17/17 | 20/20 | 11/11 | 2 |
| UX design (`ux-design`) | 49 | 60 | 28/28 | 18/18 | 20/20 | 18/18 | 2 |
| Deployment design principles (`deployment-design`) | 42 | 69 | 20/20 | 30/30 | 20/20 | 20/20 | 2 |
| Testing fundamentals, TDD and BDD (`testing-fundamentals`) | 54 | 62 | 27/27 | 20/20 | 23/23 | 15/15 | 2 |
| Front-end and automation testing (`testing-automation`) | 51 | 57 | 37/37 | 22/22 | 20/20 | 21/21 | 2 |
| AI 9: Testing AI and AI-assisted testing (`testing-ai`) | 46 | 71 | 34/34 | 16/16 | 20/20 | 15/15 | 2 |
| AI 0: Mathematics for ML and AI (`math-for-ai`) | 49 | 65 | 34/34 | 22/22 | 20/20 | 22/22 | 2 |
| NumPy and pandas in depth (`numpy-pandas`) | 41 | 74 | 27/27 | 15/15 | 20/20 | 16/16 | 2 |
| AI 10: AI history and today's research (`ai-history-research`) | 45 | 52 | 29/29 | 21/21 | 20/20 | 24/24 | 2 |
| AI 11: The Python AI stack and AI UIs (`ai-libraries`) | 42 | 52 | 27/27 | 17/17 | 20/20 | 24/24 | 2 |
| Bash & shell scripting (`bash`) | 49 | 52 | 31/31 | 18/18 | 20/20 | 20/20 | 2 |
| PowerShell scripting (`powershell`) | 45 | 84 | 34/34 | 15/15 | 20/20 | 27/27 | 2 |
| Git & GitHub (`git-github`) | 50 | 59 | 32/32 | 21/21 | 20/20 | 31/31 | 2 |
| AI 1: Machine learning from scratch (`ml-foundations`) | 48 | 77 | 46/46 | 23/23 | 20/20 | 23/23 | 2 |
| AI 2: Transformers and LLMs from scratch (`llm-internals`) | 42 | 68 | 29/29 | 22/22 | 20/20 | 20/20 | 2 + full read |
| AI 3: Fine-tuning and aligning models (`fine-tuning`) | 42 | 55 | 25/25 | 18/18 | 20/20 | 14/14 | 2 |
| AI 4: Retrieval-augmented generation (`rag`) | 43 | 85 | 23/23 | 24/24 | 21/21 | 25/25 | 2 |
| AI 5: LangChain and LangSmith (`langchain`) | 46 | 76 | 30/30 | 20/20 | 20/20 | 19/19 | 2 |
| AI 6: LangGraph, state and persistence (`langgraph`) | 42 | 48 | 28/28 | 27/27 | 20/20 | 32/32 | 2 |
| AI 7: Model Context Protocol (`mcp`) | 49 | 65 | 26/26 | 19/19 | 20/20 | 15/15 | 2 + full read |
| AI 8: Building agents and agentic AI (`agents`) | 45 | 50 | 27/27 | 20/20 | 20/20 | 23/23 | 2 |

## Original tracks

Core, senior and top-20 history is in `audit/coverage-audit-v1.md` (v1) and `audit/coverage-audit.md` (v2 and v3).

A finishing audit then ran four checks on each original track: hands-on scoring, example cells checked against their prose, hand-checked expected outputs, and fact checks. Each track's report is in `audit/tracks/<track>.md`.

| Track | Lessons | Exercises | Core | Senior | Top-20 | Hands-on (first → final) |
|---|---|---|---|---|---|---|
| Python (`python`) | 62 | 144 | 100% | 100% | 100% | 64% → 14/14 |
| JavaScript (`javascript`) | 51 | 106 | 100% | 100% | 100% | 73% → 15/15 |
| TypeScript (`typescript`) | 41 | 81 | 100% | 100% | 100% | 69% → 13/13 |
| Java (`java`) | 48 | 76 | 100% | 100% | 100% | 53% → 15/15 |
| Spring Boot (`spring-boot`) | 37 | 52 | 100% | 100% | 100% | 60% → 15/15 |
| Hibernate & JPA (`hibernate-jpa`) | 36 | 61 | 100% | 100% | 100% | 69% → 13/13 |
| JSP & Servlets (`jsp`) | 31 | 39 | 100% | 100% | 100% | 50% → 12/12 |
| PostgreSQL (`postgres`) | 46 | 100 | 100% | 100% | 100% | 64% → 14/14 |
| MySQL (`mysql`) | 31 | 48 | 100% | 100% | 100% | 60% → 15/15 |
| MongoDB (`mongodb`) | 34 | 63 | 100% | 100% | 100% | 67% → 15/15 |
| Redis (`redis`) | 42 | 78 | 100% | 100% | 100% | 60% → 15/15 |

The hand checks found wrong expected answers in Hibernate (`pooled-calls`), JSP (`jsp-spring-form-row`), Java (`switch-status`) and Spring Boot (`cors-preflight`). The example-cell checks found wrong statements in every track except Java's original lessons.

## Caveats

- **Simulations instead of the real tools.** LangChain, LangGraph, MCP SDKs, real LLMs and GPUs can't run in the app either: the AI tracks teach the real APIs in static code, run faithful from-scratch Python versions with a scripted fake LLM, and keep real scripts in `workbench/ai-lab/`. PowerShell cells are verified on both Windows PowerShell 5.1 and PowerShell 7.6.9 (84/84 exercises, 0 run-cell warnings on each). Docker, Kubernetes, OpenShift, Kafka, Harness and Tekton can't run in a browser. Those tracks teach the real commands and YAML as static examples. Their exercises are JavaScript simulations of how each tool behaves, and every simulation says where it simplifies.
- **Version-specific facts were checked against primary sources where possible.** The few that rest on secondary sources are flagged in that track's audit report.
- **Fast-moving products.** Lightspeed, Harness, Next.js and Kubernetes change quickly, so re-check those tracks' version facts every few months.
