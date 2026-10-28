# LangChain workbench

Real-library versions of the LearnHub `langchain` track's runnable cells.

```bash
python -m venv .venv && . .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export MODEL=openai:gpt-5.4-mini                 # or anthropic:claude-sonnet-4-6, or ollama:llama3.1 (no key)
export OPENAI_API_KEY=...                        # for the provider you picked
export LANGSMITH_TRACING=true LANGSMITH_API_KEY=...   # optional tracing
```

| Script | Lesson |
|---|---|
| `01_lcel_chain.py` | LCEL: prompt, model, parser, batch, stream, parallel, assign |
| `02_structured_output.py` | with_structured_output with Pydantic |
| `03_tools_loop.py` | @tool, bind_tools and a hand-written tool loop |
| `04_rag_citations.py` | RAG chain with citations (in-memory vector store; needs an embeddings provider) |
| `05_agent_middleware.py` | create_agent with summarization, PII and human-in-the-loop |
| `06_langsmith_eval.py` | LangSmith dataset and evaluate() (needs LANGSMITH_API_KEY) |

`minilc.py` is the from-scratch simulation the lesson cells run on (pure Python, no dependencies). Read it
to see how Runnables, prompts, parsers, tools, the agent loop and tracing work inside.

Model names change often; check your provider's current list. Embeddings in `04` use OpenAI by default;
set `EMBEDDINGS=ollama:nomic-embed-text` to use Ollama.
