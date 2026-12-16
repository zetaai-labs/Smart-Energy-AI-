"""Google Gemini chat model through LangChain."""
from __future__ import annotations

from functools import lru_cache

from copilot import config


class LLMNotConfigured(RuntimeError):
    pass


@lru_cache(maxsize=4)
def get_llm(model: str | None = None):
    if not config.GEMINI_API_KEY:
        raise LLMNotConfigured(
            "GEMINI_API_KEY is not set. Create a free key at https://aistudio.google.com/apikey "
            "and add GEMINI_API_KEY=... to backend/.env"
        )
    from langchain_google_genai import ChatGoogleGenerativeAI

    return ChatGoogleGenerativeAI(
        model=model or config.GEMINI_MODEL,
        api_key=config.GEMINI_API_KEY,
        temperature=config.GEMINI_TEMPERATURE,
        max_output_tokens=1024,
        max_retries=2,  # free tier returns 429 when the per-minute limit is hit
        timeout=30,
    )


def model_chain() -> list[str]:
    """Main model first, then the fallbacks (no duplicates)."""
    chain = [config.GEMINI_MODEL]
    for m in config.GEMINI_FALLBACK_MODELS:
        if m not in chain:
            chain.append(m)
    return chain


def is_transient(exc: Exception) -> bool:
    """Busy / rate-limited / network errors worth retrying on another model."""
    text = f"{type(exc).__name__} {exc}".lower()
    return any(k in text for k in ("503", "unavailable", "high demand", "429", "resource_exhausted",
                                   "500", "internal", "timeout", "timed out", "remoteprotocol",
                                   "connection", "overloaded"))


def call_with_fallback(fn):
    """fn(model) -> result, tried on each model of the chain while errors are transient."""
    import time

    chain = model_chain()
    for attempt, name in enumerate(chain):
        try:
            return fn(get_llm(name))
        except Exception as exc:
            if not is_transient(exc) or attempt == len(chain) - 1:
                raise
            time.sleep(0.6 * (attempt + 1))


def list_models() -> list[str]:
    """Gemini models this key can call for text generation."""
    if not config.GEMINI_API_KEY:
        raise LLMNotConfigured("GEMINI_API_KEY is not set in backend/.env")
    from google import genai

    client = genai.Client(api_key=config.GEMINI_API_KEY)
    return sorted(
        m.name.removeprefix("models/")
        for m in client.models.list()
        if "generateContent" in (m.supported_actions or [])
    )
