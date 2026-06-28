from abc import ABC, abstractmethod
from typing import AsyncIterator


class BaseProvider(ABC):
    @abstractmethod
    async def stream(
        self,
        messages: list[dict],
        system: str,
        model: str,
    ) -> AsyncIterator[str]:
        pass
