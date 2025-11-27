from __future__ import annotations

import asyncio
from typing import Callable, TypeVar

T = TypeVar("T")


def run_sync(func: Callable[[], T]) -> T:
    return func()


async def run_blocking(func: Callable[[], T]) -> T:
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, func)
