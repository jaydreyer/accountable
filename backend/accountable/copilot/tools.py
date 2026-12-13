"""The Copilot's tools, from shared/copilot-tools.json, which the browser runs (J23)."""

import json
from functools import cache
from pathlib import Path
from typing import Any

TOOLS_FILE = Path(__file__).resolve().parents[3] / "shared" / "copilot-tools.json"

# What the model is told of each argument. The rest, such as where it goes in the
# request or which field it filters, is for the browser alone.
FOR_THE_MODEL = ("type", "items", "enum", "format", "description")


@cache
def listed() -> list[dict[str, Any]]:
    return json.loads(TOOLS_FILE.read_text())


def for_the_model() -> list[dict[str, Any]]:
    """Each tool as OpenRouter's chat completions API takes it, in OpenAI's shape."""
    return [_definition(tool) for tool in listed()]


def _definition(tool: dict[str, Any]) -> dict[str, Any]:
    properties = {
        name: {key: value for key, value in argument.items() if key in FOR_THE_MODEL}
        for name, argument in tool["arguments"].items()
    }
    return {
        "type": "function",
        "function": {
            "name": tool["name"],
            "description": tool["description"],
            "parameters": {
                "type": "object",
                "properties": properties,
                "required": tool["required"],
                "additionalProperties": False,
            },
        },
    }
