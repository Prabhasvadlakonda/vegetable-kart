from __future__ import annotations

import asyncio
from collections import defaultdict
from typing import Any

from fastapi import WebSocket


class ConnectionManager:
    """In-process WebSocket rooms.

    For multi-replica deployments, replace the broadcast methods with Redis
    pub/sub. Routes only depend on these methods, not on the transport.
    """

    def __init__(self) -> None:
        self._order_rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._user_rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect_order(self, order_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._order_rooms[order_id].add(websocket)

    async def connect_user(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._user_rooms[user_id].add(websocket)

    async def disconnect(self, websocket: WebSocket, *, order_id: str | None = None, user_id: str | None = None) -> None:
        async with self._lock:
            if order_id:
                self._order_rooms[order_id].discard(websocket)
            if user_id:
                self._user_rooms[user_id].discard(websocket)
            for room in list(self._order_rooms.values()):
                room.discard(websocket)
            for room in list(self._user_rooms.values()):
                room.discard(websocket)

    async def _broadcast(self, sockets: set[WebSocket], payload: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for socket in list(sockets):
            try:
                await socket.send_json(payload)
            except Exception:
                dead.append(socket)
        for socket in dead:
            sockets.discard(socket)

    async def broadcast_order(self, order_id: str, payload: dict[str, Any]) -> None:
        await self._broadcast(self._order_rooms.get(order_id, set()), payload)

    async def broadcast_user(self, user_id: str, payload: dict[str, Any]) -> None:
        await self._broadcast(self._user_rooms.get(user_id, set()), payload)


manager = ConnectionManager()


def order_event_payload(order_id: str, status: str, note: str | None = None) -> dict[str, Any]:
    return {
        "type": "order.status_changed",
        "order_id": order_id,
        "status": status,
        "note": note,
    }
