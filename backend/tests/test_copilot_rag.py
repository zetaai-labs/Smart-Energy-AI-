"""RAG chain logic with a fake retriever and fake LLM: no Gemini quota, no model download."""
import pytest

pytest.importorskip("chromadb")  # needs requirements-copilot.txt

from langchain_core.language_models.fake_chat_models import FakeListChatModel  # noqa: E402

from copilot import llm, rag, store  # noqa: E402


def hit(score, doc_id="SOP-PL-01"):
    return store.SearchResult(
        text=f"Pipeline Leak Response ({doc_id}) > Immediate actions\n\nIsolate the segment.",
        doc_id=doc_id, title="Pipeline Leak Response", section="Immediate actions",
        source="pipeline_leak_response.md", score=score,
    )


@pytest.fixture()
def fake_llm(monkeypatch):
    model = FakeListChatModel(responses=["Possible leak on PL-3. 1. Isolate the segment [1]."])
    monkeypatch.setattr(llm, "get_llm", lambda name=None: model)
    return model


def test_answer_cites_retrieved_sources(monkeypatch, fake_llm):
    monkeypatch.setattr(store, "search", lambda q, k, asset_id=None: [hit(0.8), hit(0.3, "SOP-EN-01")])
    result = rag.answer("What happened at PL-3?")
    assert result.used_llm
    assert "[1]" in result.answer
    # the low-score chunk is dropped before it reaches the prompt or the source chips
    assert [s.doc_id for s in result.sources] == ["SOP-PL-01"]


def test_off_topic_question_says_dont_know_without_calling_llm(monkeypatch):
    monkeypatch.setattr(store, "search", lambda q, k, asset_id=None: [hit(0.4)])
    monkeypatch.setattr(llm, "get_llm", lambda name=None: pytest.fail("LLM must not be called"))
    result = rag.answer("What is the capital of France?")
    assert result.answer == rag.DONT_KNOW
    assert not result.used_llm and result.sources == []


def test_stream_returns_sources_then_text(monkeypatch, fake_llm):
    monkeypatch.setattr(store, "search", lambda q, k, asset_id=None: [hit(0.8)])
    sources, text = rag.stream_answer("Leak?")
    assert sources[0].ref == 1
    assert "".join(text).startswith("Possible leak")


def test_prompt_contains_numbered_context_and_question():
    messages = rag._messages("Why is PL-3 red?", [hit(0.8)])
    assert "[1] Pipeline Leak Response (SOP-PL-01)" in messages[0].content
    assert messages[1].content == "Why is PL-3 red?"


def test_missing_key_gives_clear_error(monkeypatch):
    monkeypatch.setattr(llm.config, "GEMINI_API_KEY", "")
    llm.get_llm.cache_clear()
    with pytest.raises(llm.LLMNotConfigured, match="GEMINI_API_KEY"):
        llm.get_llm()
