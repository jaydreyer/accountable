"""The Copilot's two routes (J19 to J25). Each question's steps go through /copilot/chat:
the browser sends the conversation, and gets back the model's next message."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from accountable import api, auth, settings
from accountable.copilot import instructions, openrouter, tools

router = APIRouter(prefix="/copilot")

NOT_SET_UP = "The Copilot isn't set up. Add an OpenRouter key to turn it on."
MAX_MESSAGES = 40
MAX_QUESTION = 2000


class _Message(BaseModel):
    model_config = ConfigDict(extra="forbid")


class _Function(_Message):
    # Any name, because the model can ask for a tool that isn't in the list, and the
    # conversation has to carry that call back with the browser's refusal of it (J23).
    name: str
    arguments: str


class _ToolCall(_Message):
    id: str
    type: Literal["function"]
    function: _Function


class PersonMessage(_Message):
    role: Literal["user"]
    content: Annotated[str, Field(min_length=1, max_length=MAX_QUESTION)]


class ModelMessage(_Message):
    role: Literal["assistant"]
    content: str | None = None
    tool_calls: list[_ToolCall] | None = None


class ToolResult(_Message):
    role: Literal["tool"]
    tool_call_id: str
    content: str


ConversationMessage = Annotated[PersonMessage | ModelMessage | ToolResult, Field(discriminator="role")]


class Chat(api.Request):
    """Only the conversation. The instructions and the tools are the backend's own (J18)."""

    messages: Annotated[list[ConversationMessage], Field(min_length=1)]


class Status(BaseModel):
    ready: bool
    model: str


@router.get("")
def status() -> Status:
    """Whether a key is set, never the key itself (J19)."""
    copilot = settings.copilot()
    return Status(ready=copilot.api_key is not None, model=copilot.model)


@router.post("/chat")
def chat(body: Chat, name: auth.CurrentName, today: api.Today) -> dict[str, Any]:
    """The model's next message. A plain def, so FastAPI runs it on a worker thread while it
    waits on OpenRouter, holding up no other request. It writes nothing, so takes no lock."""
    copilot = settings.copilot()
    if copilot.api_key is None:
        raise HTTPException(503, NOT_SET_UP)
    system = {"role": "system", "content": instructions.for_today(today, name)}
    conversation = [_for_the_model(message) for message in recent(body.messages)]
    try:
        message = openrouter.next_message(copilot, [system, *conversation], tools.for_the_model())
    except openrouter.Failure as failure:
        raise HTTPException(502, str(failure)) from None
    return {"message": message}


def recent(messages: list[Any]) -> list[Any]:
    """The last 40 messages, starting at one of the person's, so a tool's result never
    comes before the call it answers. A question whose own steps pass 40 keeps the
    question and its latest steps, so the model still knows what it's answering."""
    questions = [index for index, message in enumerate(messages) if message.role == "user"]
    if not questions:
        raise api.FieldError({"messages": "Ask a question first"})
    cut = max(len(messages) - MAX_MESSAGES, 0)
    first_kept_question = next((index for index in questions if index >= cut), None)
    if first_kept_question is not None:
        return messages[first_kept_question:]
    return [messages[questions[-1]], *_latest_steps(messages[questions[-1] + 1 :], MAX_MESSAGES - 1)]


def _latest_steps(steps: list[Any], most: int) -> list[Any]:
    """The last steps that fit, starting at one of the model's messages, so each result follows its call."""
    kept = steps[-most:]
    first_call = next((index for index, message in enumerate(kept) if message.role == "assistant"), len(kept))
    return kept[first_call:]


def _for_the_model(message: PersonMessage | ModelMessage | ToolResult) -> dict[str, Any]:
    sent = message.model_dump(exclude_none=True)
    if isinstance(message, ModelMessage):
        sent.setdefault("content", None)
    if isinstance(message, ToolResult):
        sent["content"] = marked_as_records(message.content)
    return sent


def marked_as_records(content: str) -> str:
    """A tool's result, marked as data from the records (J14). A record can't close the
    marking early, because any marker inside it is taken apart."""
    inside = content.replace(instructions.RECORDS_START, "<records >").replace(instructions.RECORDS_END, "</records >")
    return f"{instructions.RECORDS_START}\n{inside}\n{instructions.RECORDS_END}"
