/**
 * The fixed list of upstream URLs. The only places that fetch these are /api/research and, on Android,
 * MainActivity.java, which keeps an identical list (the unit-test script checks that they match).
 * Nothing about these requests comes from the user.
 */
export type SourceKind = "arxiv" | "hf" | "github";

export interface ResearchSource {
  id: string;
  kind: SourceKind;
  label: string;
  url: string;
}

const github = (id: string, label: string, repo: string): ResearchSource => ({
  id,
  kind: "github",
  label,
  url: `https://api.github.com/repos/${repo}/releases?per_page=5`,
});

export const RESEARCH_SOURCES: ResearchSource[] = [
  {
    id: "arxiv",
    kind: "arxiv",
    label: "arXiv",
    url: "https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL+OR+cat:cs.MA&sortBy=submittedDate&sortOrder=descending&max_results=40",
  },
  { id: "hf", kind: "hf", label: "Hugging Face Daily Papers", url: "https://huggingface.co/api/daily_papers?limit=30" },
  github("gh-langchain", "LangChain", "langchain-ai/langchain"),
  github("gh-langgraph", "LangGraph", "langchain-ai/langgraph"),
  github("gh-mcp-python", "MCP Python SDK", "modelcontextprotocol/python-sdk"),
  github("gh-mcp-ts", "MCP TypeScript SDK", "modelcontextprotocol/typescript-sdk"),
  github("gh-pytorch", "PyTorch", "pytorch/pytorch"),
];

/** What /api/research returns on both platforms: raw upstream text, parsed once in researchParse.ts. */
export interface RawSource {
  id: string;
  ok: boolean;
  /** When this body was fetched; older than the request when the last refresh failed. */
  fetchedAt: number;
  body?: string;
  error?: string;
}

export interface RawResearch {
  fetchedAt: number;
  sources: RawSource[];
}
