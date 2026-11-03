from typing import Dict, Set

from fastapi import WebSocket


class ManagementChatConnectionManager:

    def __init__(self):

        # Stores active WebSocket connections.
        # One user can have multiple browser tabs/devices.

        self.active_connections: Dict[int, Set[WebSocket]] = {}


    # =================================================
    # CONNECT USER
    # =================================================

    async def connect(
        self,
        user_id: int,
        websocket: WebSocket
    ):

        was_offline = not self.is_online(user_id)

        await websocket.accept()

        if user_id not in self.active_connections:

            self.active_connections[user_id] = set()

        self.active_connections[user_id].add(websocket)

        return was_offline


    # =================================================
    # DISCONNECT USER
    # =================================================

    def disconnect(
        self,
        user_id: int,
        websocket: WebSocket
    ):

        connections = self.active_connections.get(user_id)

        if not connections:
            return False

        connections.discard(websocket)

        if not connections:

            self.active_connections.pop(user_id, None)

            return True

        return False


    # =================================================
    # CHECK ONLINE STATUS
    # =================================================

    def is_online(self, user_id: int):

        return bool(
            self.active_connections.get(user_id)
        )


    # =================================================
    # GET ONLINE USERS
    # =================================================

    def get_online_users(self):

        return list(
            self.active_connections.keys()
        )


    # =================================================
    # SEND MESSAGE TO ONE USER
    # =================================================

    async def send_personal_message(
        self,
        user_id: int,
        data: dict
    ):

        connections = list(
            self.active_connections.get(user_id, set())
        )

        for websocket in connections:

            try:

                await websocket.send_json(data)

            except Exception:

                self.disconnect(
                    user_id,
                    websocket
                )


    # =================================================
    # BROADCAST TO ALL CONNECTED USERS
    # =================================================

    async def broadcast(self, data: dict):

        for user_id in list(self.active_connections.keys()):

            connections = list(
                self.active_connections.get(user_id, set())
            )

            for websocket in connections:

                try:

                    await websocket.send_json(data)

                except Exception:

                    self.disconnect(
                        user_id,
                        websocket
                    )


# =====================================================
# SHARED CONNECTION MANAGER
# =====================================================

management_chat_manager = ManagementChatConnectionManager()