"""Copilot API + agentic tools, with a scripted fake Gemini: no quota, no model download.
Tools run for real against the test SQLite database seeded by conftest."""
import json
from typing import Any

import pytest
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from copilot import explain, llm, store, tools


class ScriptedChatModel(BaseChatModel):
    """Returns the scripted messages in order; records what it was sent."""
    script: list[AIMessage]
    calls: list[Any] = []

    @property
    def _llm_type(self) -> str:
        return "scripted"

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.calls.append(messages)
        return ChatResult(generations=[ChatGeneration(message=self.script.pop(0))])


def sop_hit(score=0.8):
    return store.SearchResult(
        text="Pipeline Leak Response (SOP-PL-01) > Immediate actions\n\n1. Acknowledge the alert.\n2. Isolate the segment.",
        doc_id="SOP-PL-01", title="Pipeline Leak Response", section="Immediate actions",
        source="pipeline_leak_response.md", score=score,
    )


@pytest.fixture(autouse=True)
def fake_search(monkeypatch):
    monkeypatch.setattr(store, "search", lambda q, k, asset_id=None: [sop_hit()])
    explain._cache.clear()


@pytest.fixture()
def pl3_alert(client):
    r = client.post("/api/demo/inject-fault", json={"asset_id": "PL-3", "fault_type": "high_pressure"})
    assert r.status_code == 200
    return r.json()["alert_id"]


def use_model(monkeypatch, *messages):
    model = ScriptedChatModel(script=list(messages), calls=[])
    monkeypatch.setattr(llm, "get_llm", lambda name=None: model)
    return model


# ---- tools ---------------------------------------------------------------------

def test_latest_readings_tool_has_units_and_normal_values(client):
    data = tools.latest_readings("PL-3")
    assert data["count"] == 1
    reading = data["assets"][0]["readings"]
    assert reading["outlet_flow"]["unit"] == "m³/h"
    assert "flow_imbalance_pct" in reading


def test_latest_readings_tool_status_follows_the_newest_reading(client):
    """It used to return the columns in `assets`, which always say normal / 100."""
    client.post("/api/demo/reset", params={"asset_id": "P-101"})
    normal = tools.latest_readings("P-101")["assets"][0]
    client.post("/api/demo/inject-fault", json={"asset_id": "P-101", "fault_type": "high_vibration"})
    faulty = tools.latest_readings("P-101")["assets"][0]
    client.post("/api/demo/reset", params={"asset_id": "P-101"})

    assert normal["status"] == "normal"
    assert faulty["status"] == "critical"
    assert faulty["health_score"] < normal["health_score"]


def test_tools_reject_unknown_asset(client):
    with pytest.raises(ValueError, match="Unknown asset_id"):
        tools.latest_readings("X-999")


def test_active_alerts_tool_lists_injected_fault(client, pl3_alert):
    ids = [a["id"] for a in tools.active_alerts("PL-3")["alerts"]]
    assert pl3_alert in ids


def test_predictions_are_honest_when_model_not_running(client):
    preds = tools.predictions()
    assert preds["count"] == 0 and "No predictive-maintenance output" in preds["note"]


def test_forecast_tool_without_model_says_not_available(monkeypatch):
    import sys

    monkeypatch.setitem(sys.modules, "ml.forecasting.service", None)  # import fails
    assert tools.energy_forecast()["available"] is False


def test_forecast_tool_is_compact(monkeypatch):
    import types
    import sys

    points = [{"ds": f"2026-12-10T{h:02d}:00:00Z", "yhat": 2400.0 + h, "yhat_lower": 2300.0,
               "yhat_upper": 2500.0} for h in range(24)]
    fake = types.SimpleNamespace(get_energy_forecast=lambda horizon_hours: {
        "horizon_hours": horizon_hours, "points": points, "summary": {"peak_kw": 2423.0},
        "peak_threshold_kw": 2480.0, "peak_warnings": [], "mape": 1.4, "data_source": "simulated"})
    monkeypatch.setitem(sys.modules, "ml.forecasting.service", fake)
    out = tools.energy_forecast(24)
    assert out["available"] is True and len(out["every_3h"]) == 8
    assert "points" not in out


# ---- chat ----------------------------------------------------------------------

def test_chat_calls_tool_then_answers_with_sources(client, monkeypatch, pl3_alert):
    model = use_model(
        monkeypatch,
        AIMessage("", tool_calls=[{"name": "get_active_alerts", "args": {"asset_id": "PL-3"}, "id": "c1"}]),
        AIMessage("High pressure on PL-3 (live). 1. Isolate the segment [1]."),
    )
    r = client.post("/api/copilot/chat", json={"question": "What happened at PL-3?", "stream": False})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["tools_used"] == ["get_active_alerts"]
    assert body["answer"].startswith("High pressure on PL-3")
    assert body["sources"][0]["doc_id"] == "SOP-PL-01"
    assert body["degraded"] is False
    # the tool result (with the real alert) was sent back to the model
    tool_msg = model.calls[1][-1]
    assert json.loads(tool_msg.content)["alerts"][0]["asset_id"] == "PL-3"


def test_chat_streams_server_sent_events(client, monkeypatch):
    use_model(monkeypatch, AIMessage("All assets are normal."))
    with client.stream("POST", "/api/copilot/chat", json={"question": "Plant status?"}) as r:
        assert r.headers["content-type"].startswith("text/event-stream")
        events = [json.loads(line[6:]) for line in r.iter_lines() if line.startswith("data: ")]
    types = [e["type"] for e in events]
    assert types[0] == "sources" and types[-1] == "done"
    assert "token" in types
    assert events[-1]["answer"] == "All assets are normal."


def test_chat_falls_back_when_gemini_fails(client, monkeypatch, pl3_alert):
    def broken(name=None):
        raise RuntimeError("429 RESOURCE_EXHAUSTED")
    monkeypatch.setattr(llm, "get_llm", broken)
    body = client.post("/api/copilot/chat", json={"question": "What happened at PL-3?", "stream": False}).json()
    assert body["degraded"] is True
    assert "quota" in body["answer"]
    assert "PL-3" in body["answer"] and "Isolate the segment" in body["answer"]


def test_off_topic_question_skips_gemini(client, monkeypatch):
    monkeypatch.setattr(store, "search", lambda q, k, asset_id=None: [sop_hit(0.3)])
    monkeypatch.setattr(llm, "get_llm", lambda name=None: pytest.fail("must not call Gemini"))
    body = client.post("/api/copilot/chat", json={"question": "Capital of France?", "stream": False}).json()
    assert body["answer"].startswith("I don't know")


def test_chat_rejects_unknown_asset(client):
    r = client.post("/api/copilot/chat", json={"question": "status?", "asset_id": "ZZ-1"})
    assert r.status_code == 422


# ---- explain-alert -------------------------------------------------------------

class _Structured:
    def __init__(self, result, counter):
        self.result, self.counter = result, counter

    def invoke(self, prompt):
        self.counter.append(prompt)
        return self.result


def test_explain_alert_returns_cause_risk_three_steps_and_caches(client, monkeypatch, pl3_alert):
    prompts = []
    result = explain.Explanation(cause="Pressure 78 bar (live)", risk="Rupture risk",
                                 steps=["Reduce pumping", "Isolate PL-3 [1]", "Call supervisor", "extra"])

    class Fake:
        def with_structured_output(self, schema):
            return _Structured(result, prompts)

    monkeypatch.setattr(llm, "get_llm", lambda name=None: Fake())
    first = client.post(f"/api/copilot/explain-alert/{pl3_alert}").json()
    assert first["steps"] == ["Reduce pumping", "Isolate PL-3 [1]", "Call supervisor"]
    assert first["cached"] is False and first["sources"]
    second = client.post(f"/api/copilot/explain-alert/{pl3_alert}").json()
    assert second["cached"] is True
    assert len(prompts) == 1  # second click cost no Gemini call


def test_explain_alert_fallback_and_404(client, monkeypatch, pl3_alert):
    monkeypatch.setattr(llm, "get_llm", lambda name=None: (_ for _ in ()).throw(RuntimeError("no key")))
    body = client.post(f"/api/copilot/explain-alert/{pl3_alert}").json()
    assert body["degraded"] is True and 1 <= len(body["steps"]) <= 3
    assert client.post("/api/copilot/explain-alert/999999").status_code == 404


# ---- status + suggestions ------------------------------------------------------

def test_status_and_suggestions(client, pl3_alert):
    status = client.get("/api/copilot/status").json()
    assert status["llm_provider"] == "gemini"
    suggestions = client.get("/api/copilot/suggestions").json()["suggestions"]
    assert "What happened at PL-3 and what should we do?" in suggestions


def test_numbered_steps_join_wrapped_lines():
    body = "1. Acknowledge the alert. Check the\n   pressure profile.\n2. Open valves.\n\nNot a step."
    assert explain.numbered_steps(body) == ["Acknowledge the alert. Check the pressure profile.", "Open valves."]


def test_chat_moves_to_fallback_model_when_gemini_is_busy(client, monkeypatch, pl3_alert):
    """503 "high demand" on the main model: the next model in the chain answers."""
    from langchain_core.messages import AIMessage
    from copilot import config

    class Busy:
        def bind_tools(self, _tools):
            return self

        def stream(self, _messages):
            raise RuntimeError("503 UNAVAILABLE. This model is currently experiencing high demand.")
            yield  # pragma: no cover

    class Ok(Busy):
        def stream(self, _messages):
            yield AIMessage(content="PL-3 has an open leak alert.")

    monkeypatch.setattr(config, "GEMINI_FALLBACK_MODELS", ["backup-model"])
    monkeypatch.setattr(llm, "get_llm", lambda name=None: Ok() if name == "backup-model" else Busy())
    monkeypatch.setattr("time.sleep", lambda _s: None)
    body = client.post("/api/copilot/chat", json={"question": "What happened at PL-3?", "stream": False}).json()
    assert body["degraded"] is False
    assert body["answer"] == "PL-3 has an open leak alert."


def test_chat_uses_on_screen_simulated_data(client, monkeypatch):
    """A Demo Mode fault simulated in the browser: the prompt carries the on-screen values."""
    model = use_model(monkeypatch, AIMessage(content="PL-3 outlet flow 602 m³/h, 14% below inlet (simulated)."))
    body = client.post("/api/copilot/chat", json={
        "question": "What happened at PL-3?", "stream": False,
        "live_context": {"source": "demo_fault",
                         "readings": [{"asset_id": "PL-3", "inlet_flow": 700, "outlet_flow": 602}],
                         "alerts": [{"asset_id": "PL-3", "severity": "critical", "title": "Possible leak", "alert_type": "pipeline_leak"}]},
    }).json()
    assert body["degraded"] is False
    system_prompt = model.calls[0][0].content
    assert "ON-SCREEN DATA (Demo Mode fault simulation)" in system_prompt
    assert '"outlet_flow": 602' in system_prompt


def test_explain_adhoc_alert(client, monkeypatch):
    prompts = []
    result = explain.Explanation(cause="Outlet flow 14% below inlet", risk="Product loss", steps=["Isolate [1]", "Dispatch crew", "Log it"])

    class Fake:
        def with_structured_output(self, schema):
            return _Structured(result, prompts)

    monkeypatch.setattr(llm, "get_llm", lambda name=None: Fake())
    body = client.post("/api/copilot/explain-alert", json={
        "id": 900001, "asset_id": "PL-3", "severity": "critical", "alert_type": "pipeline_leak",
        "title": "Possible leak", "message": "Outlet flow 14% lower than inlet",
        "readings": {"inlet_flow": 700, "outlet_flow": 602},
    }).json()
    assert body["steps"] == ["Isolate [1]", "Dispatch crew", "Log it"]
    assert body["alert_id"] == 900001
    assert "602" in str(prompts)
