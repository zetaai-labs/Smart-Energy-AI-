"""AI Copilot endpoints (owner: Kuheli). Contract: docs/api.md section 4.13.

Heavy imports (embedding model, ChromaDB, Gemini) happen inside the handlers, so the
rest of the API starts and tests run even without requirements-copilot.txt installed.
"""
import json
import logging
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/copilot", tags=["copilot"])
logger = logging.getLogger("petrosense.copilot")

DEFAULT_SUGGESTIONS = [
    "What is happening in the plant right now?",
    "Which machine is most likely to fail next?",
    "What should I do if a pipeline leak is detected?",
    "How can we reduce energy use?",
]


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class LiveContext(BaseModel):
    """What the dashboard shows when its data is simulated in the browser."""
    source: Literal["simulator", "demo_fault"] = "demo_fault"
    readings: list[dict] = Field(default_factory=list, max_length=12)
    alerts: list[dict] = Field(default_factory=list, max_length=10)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    asset_id: str | None = Field(default=None, description="Focus on one asset, e.g. PL-3")
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)
    live_context: LiveContext | None = None
    stream: bool = True


def _copilot_unavailable(exc: Exception) -> HTTPException:
    return HTTPException(status_code=503, detail=f"Copilot unavailable: {exc}")


def _sse(event: dict) -> str:
    return f"event: {event['type']}\ndata: {json.dumps(event, default=str, ensure_ascii=False)}\n\n"


@router.get("/status")
def copilot_status():
    from copilot import config

    try:
        from copilot.store import index_size

        chunks = index_size()
    except ImportError:
        chunks = 0
    return {
        "llm_provider": "gemini",
        "model": config.GEMINI_MODEL,
        "llm_configured": bool(config.GEMINI_API_KEY),
        "knowledge_base_ready": chunks > 0,
        "chunks": chunks,
    }


@router.get("/suggestions")
def suggestions():
    """Suggested questions: the newest serious alerts first, then general ones."""
    from copilot.tools import active_alerts

    items: list[str] = []
    try:
        for alert in active_alerts(limit=5)["alerts"]:
            q = f"What happened at {alert['asset_id']} and what should we do?"
            if alert["severity"] in ("critical", "high") and q not in items:
                items.append(q)
    except Exception:  # suggestions must never break the chat panel
        logger.exception("Could not build alert-based suggestions")
    return {"suggestions": (items[:2] + DEFAULT_SUGGESTIONS)[:5]}


@router.post("/chat")
def chat(request: ChatRequest):
    """Ask the Copilot. `stream=true` (default) returns Server-Sent Events:
    `sources`, `tool`, `token`..., `done`. `stream=false` returns the final JSON."""
    try:
        from copilot import agent, tools

        tools._check_asset(request.asset_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ImportError as exc:
        raise _copilot_unavailable(exc) from exc

    history = [t.model_dump() for t in request.history]
    asset_id = request.asset_id.upper() if request.asset_id else None
    live = request.live_context.model_dump() if request.live_context else None
    events = agent.chat_events(request.question, asset_id, history, live)

    try:
        first = next(events)  # runs retrieval now, so a missing index is a clean 503
    except Exception as exc:
        raise _copilot_unavailable(exc) from exc

    if not request.stream:
        result = None
        for event in [first, *events]:
            if event["type"] == "done":
                result = {k: v for k, v in event.items() if k != "type"}
        return result

    def stream():
        yield _sse(first)
        try:
            for event in events:
                yield _sse(event)
        except Exception as exc:  # stream already started: report in-band
            logger.exception("Copilot stream failed")
            yield _sse({"type": "error", "message": str(exc)})

    return StreamingResponse(
        stream(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class AdHocAlert(BaseModel):
    """An alert that is not in the database (raised by a browser-simulated Demo Mode fault)."""
    id: int | None = None
    asset_id: str = Field(max_length=32)
    severity: Literal["low", "medium", "high", "critical"]
    status: str = "open"
    alert_type: str = Field(default="generic", max_length=64)
    title: str = Field(max_length=160)
    message: str = Field(max_length=1000)
    recommended_action: str | None = Field(default=None, max_length=500)
    readings: dict | None = Field(default=None, description="On-screen values for the asset")


@router.post("/explain-alert")
def explain_adhoc_alert(alert: AdHocAlert):
    """Same answer as /explain-alert/{id}, for an alert sent in the body (not cached)."""
    try:
        from copilot.explain import explain_payload
    except ImportError as exc:
        raise _copilot_unavailable(exc) from exc
    data = alert.model_dump()
    data["type"] = data.pop("alert_type")
    readings = data.pop("readings")
    try:
        return explain_payload(data, readings)
    except Exception as exc:
        logger.exception("explain-alert (ad hoc) failed")
        raise _copilot_unavailable(exc) from exc


@router.post("/explain-alert/{alert_id}")
def explain_alert(alert_id: int, refresh: bool = False):
    """Cause, risk and 3 steps to fix for one alert. Cached per alert; `refresh=true`
    asks Gemini again."""
    try:
        from copilot.explain import AlertNotFound, explain_alert as run_explain
    except ImportError as exc:
        raise _copilot_unavailable(exc) from exc
    try:
        return run_explain(alert_id, use_cache=not refresh)
    except AlertNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("explain-alert failed")
        raise _copilot_unavailable(exc) from exc


def warm_up() -> None:
    """Load the embedding model and build the index if it is missing, so the first
    question in the demo is fast. Runs in a background thread at startup."""
    try:
        from copilot import store
        from copilot.ingest import build_index

        if store.index_size() == 0:
            logger.info("Copilot index missing, building it now")
            build_index()
        store.embed_query("warm up")
        logger.info("Copilot ready (%s chunks)", store.index_size())
    except ImportError:
        logger.warning("Copilot extras not installed (pip install -r requirements-copilot.txt)")
    except Exception:
        logger.exception("Copilot warm-up failed; it will retry on first question")
