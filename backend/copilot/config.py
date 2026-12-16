"""Copilot settings.

Kept separate from app.config so the knowledge base can be built without a database
connection. Every value can be overridden with an environment variable.
"""
import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]

try:  # read backend/.env when run as a script (python -m copilot.ask); real env vars win
    from dotenv import load_dotenv

    load_dotenv(BACKEND_DIR / ".env", override=False)
except ImportError:
    pass


def _env(name, default):
    """Env var, treating an empty value (e.g. `CHROMA_DIR=` copied from .env.example) as unset."""
    return os.getenv(name) or default


KNOWLEDGE_BASE_DIR = Path(
    _env("COPILOT_KB_DIR", Path(__file__).resolve().parent / "knowledge_base")
)
# On Render this points at the persistent disk (see deployment plan, Day 12).
CHROMA_DIR = Path(_env("CHROMA_DIR", BACKEND_DIR / "chroma_db"))
COLLECTION_NAME = _env("CHROMA_COLLECTION", "petrosense_sops")

# bge-small: 384-dim, 512-token input limit, runs on CPU. all-MiniLM-L6-v2 would cut
# chunks off at 256 tokens, which is shorter than our 500-token chunks.
EMBEDDING_MODEL = _env("EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")
# Recommended query prefix for bge models (documents are embedded without it).
QUERY_INSTRUCTION = "Represent this sentence for searching relevant passages: "

CHUNK_SIZE_TOKENS = int(_env("CHUNK_SIZE_TOKENS", "500"))
CHUNK_OVERLAP_TOKENS = int(_env("CHUNK_OVERLAP_TOKENS", "50"))

# --- LLM: Google Gemini (free tier from https://aistudio.google.com/apikey) ---
GEMINI_API_KEY = _env("GEMINI_API_KEY", "")
# "-latest" aliases follow Google's current release, so the code survives model renames.
# Flash-Lite has the most free requests per day; switch to gemini-flash-latest for
# better answers in the demo if the quota allows (python -m copilot.ask --list-models).
GEMINI_MODEL = _env("GEMINI_MODEL", "gemini-flash-lite-latest")
GEMINI_TEMPERATURE = float(_env("GEMINI_TEMPERATURE", "0.2"))
# Tried in order when the main model answers 503 "high demand" / 429 / times out
GEMINI_FALLBACK_MODELS = [m.strip() for m in _env("GEMINI_FALLBACK_MODELS", "gemini-2.5-flash-lite,gemini-2.5-flash").split(",") if m.strip()]

# Retrieval: chunks sent to the LLM, and the similarity below which the Copilot says
# "I don't know" without calling Gemini (saves free-tier quota). Measured on Day 2:
# on-topic questions scored >= 0.67, off-topic <= 0.49.
RETRIEVAL_K = int(_env("COPILOT_RETRIEVAL_K", "4"))
MIN_RELEVANCE = float(_env("COPILOT_MIN_RELEVANCE", "0.58"))

# Saved answers for the 5 demo questions (copilot/demo_cache.py). Next to the index, so on
# Render it lands on the persistent disk too.
DEMO_CACHE_FILE = Path(_env("COPILOT_DEMO_CACHE", CHROMA_DIR / "demo_answers.json"))

# Demo plant assets. "assets: all" in a document expands to this list.
PLANT_ASSETS = ["P-101", "P-102", "C-201", "H-301", "M-401", "PL-1", "PL-2", "PL-3"]
