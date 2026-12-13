"""The one request the Copilot makes: the model's next message, from OpenRouter's chat
completions API, with Python's standard library (J25). Its errors become J20's words,
and nothing else from OpenRouter's reply, or the key, is passed on."""

import json
import urllib.error
import urllib.request
from typing import Any

from accountable.settings import Copilot

WAIT_SECONDS = 60

LIMIT_REACHED = (
    "OpenRouter's limit for this key has been reached. "
    "Try again in a minute, or tomorrow if today's free requests are used up."
)
KEY_REFUSED = "OpenRouter refused the key. Check OPENROUTER_API_KEY."
MODEL_UNUSABLE = "The model can't be used. Check OPENROUTER_MODEL."
UNREACHABLE = "Can't reach OpenRouter. Check the internet connection."
NO_ANSWER = "The Copilot couldn't get an answer. Try again."

_BY_STATUS = {429: LIMIT_REACHED, 401: KEY_REFUSED, 403: KEY_REFUSED, 404: MODEL_UNUSABLE, 400: MODEL_UNUSABLE}


class Failure(Exception):
    """OpenRouter gave no usable message. The message is J20's words for why."""


Message = dict[str, Any]


def next_message(settings: Copilot, messages: list[Message], tools: list[dict[str, Any]]) -> Message:
    """The model's next message, its words or the tools it asks for, in the shape the conversation keeps."""
    request = urllib.request.Request(
        f"{settings.base_url}/chat/completions",
        data=json.dumps({"model": settings.model, "messages": messages, "tools": tools}).encode(),
        headers={"Authorization": f"Bearer {settings.api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    return _message(_reply(request))


def _reply(request: urllib.request.Request) -> Any:
    try:
        with urllib.request.urlopen(request, timeout=WAIT_SECONDS) as response:
            body = response.read()
    except urllib.error.HTTPError as error:
        raise Failure(_BY_STATUS.get(error.code, NO_ANSWER)) from None
    except (urllib.error.URLError, OSError):
        # Includes a time-out, which is an OSError.
        raise Failure(UNREACHABLE) from None
    try:
        return json.loads(body)
    except ValueError:
        raise Failure(NO_ANSWER) from None


def _message(reply: Any) -> Message:
    if not isinstance(reply, dict):
        raise Failure(NO_ANSWER)
    error = reply.get("error")
    if isinstance(error, dict):
        # OpenRouter can answer 200 with an error, such as a provider's own limit.
        raise Failure(_BY_STATUS.get(error.get("code"), NO_ANSWER))
    try:
        message = reply["choices"][0]["message"]
    except (KeyError, IndexError, TypeError):
        raise Failure(NO_ANSWER) from None
    return _kept(message)


def _kept(message: Any) -> Message:
    """Only what the conversation needs: the words and the tool calls, each with an id."""
    if not isinstance(message, dict):
        raise Failure(NO_ANSWER)
    content = message.get("content")
    text = content.strip() if isinstance(content, str) else ""
    calls = [_call(call, index) for index, call in enumerate(message.get("tool_calls") or [])]
    if not text and not calls:
        raise Failure(NO_ANSWER)
    kept: Message = {"role": "assistant", "content": text or None}
    if calls:
        kept["tool_calls"] = calls
    return kept


def _call(call: Any, index: int) -> Message:
    function = call.get("function") if isinstance(call, dict) else None
    if not isinstance(function, dict) or not isinstance(function.get("name"), str):
        raise Failure(NO_ANSWER)
    arguments = function.get("arguments")
    if not isinstance(arguments, str):
        # Some providers send the arguments as an object rather than as JSON text.
        arguments = json.dumps(arguments if arguments is not None else {})
    call_id = call.get("id")
    return {
        "id": call_id if isinstance(call_id, str) and call_id else f"call_{index}",
        "type": "function",
        "function": {"name": function["name"], "arguments": arguments},
    }
