import os
from pathlib import Path
from typing import AsyncIterator

from claude_agent_sdk import query, ClaudeAgentOptions
from claude_agent_sdk.types import AssistantMessage, TextBlock

from .base import BaseProvider


class AnthropicSubscriptionProvider(BaseProvider):
    """Uses the Claude subscription (local OAuth token) instead of a per-token API key."""

    def _cli_path(self) -> Path | None:
        p = os.getenv("CLAUDE_CLI_PATH")
        return Path(p) if p else None

    async def stream(
        self,
        messages: list[dict],
        system: str,
        model: str,
    ) -> AsyncIterator[str]:
        user_message = messages[-1]["content"] if messages else ""

        options = ClaudeAgentOptions(
            system_prompt=system,
            model=model,
            allowed_tools=[],
            cli_path=self._cli_path(),
        )

        async for msg in query(prompt=user_message, options=options):
            if isinstance(msg, AssistantMessage):
                for block in msg.content:
                    if isinstance(block, TextBlock):
                        yield block.text
