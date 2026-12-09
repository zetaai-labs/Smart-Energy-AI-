"""Google Gemini chat model through LangChain."""
from __future__ import annotations

from functools import lru_cache

from copilot import config


class LLMNotConfigured(RuntimeError):
    pass


@lru_cache(maxsize=1)
def get_llm():
    if not config.GEMINI_API_KEY:
        raise LLMNotConfigured(
            "GEMINI_API_KEY is not set. Create a free key at https://aistudio.google.com/apikey "
            "and add GEMINI_API_KEY=... to backend/.env"
        )
    from langchain_google_genai import ChatGoogleGenerativeAI

    return ChatGoogleGenerativeAI(
        model=config.GEMINI_MODEL,
        api_key=config.GEMINI_API_KEY,
        temperature=config.GEMINI_TEMPERATURE,
        max_output_tokens=1024,
        max_retries=2,  # free tier returns 429 when the per-minute limit is hit
        timeout=30,
    )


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
