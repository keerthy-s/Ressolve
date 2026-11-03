import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from jose import JWTError, jwt

from app.config import settings
from app.database import SessionLocal
from app.models.user import User

from app.services.management_chat_manager import (
    management_chat_manager
)


router = APIRouter(
    tags=["Management Group Chat WebSocket"]
)


# =====================================================
# MANAGEMENT GROUP CHAT WEBSOCKET
# =====================================================

@router.websocket("/management-group-chat/ws")
async def management_group_chat_websocket(
    websocket: WebSocket,
    token: str = Query(...)
):

    db = SessionLocal()

    current_user = None
    connected = False

    try:

        # =================================================
        # VERIFY JWT TOKEN
        # =================================================

        try:

            payload = jwt.decode(
                token,
                settings.SECRET_KEY,
                algorithms=[settings.ALGORITHM]
            )

            user_id = payload.get("sub")

            if user_id is None:
                raise ValueError("Missing user ID")

            user_id = int(user_id)

        except (JWTError, ValueError, TypeError):

            await websocket.close(
                code=1008,
                reason="Invalid authentication token"
            )

            return

        # =================================================
        # GET USER
        # =================================================

        current_user = (
            db.query(User)
            .filter(User.id == user_id)
            .first()
        )

        if not current_user:

            await websocket.close(
                code=1008,
                reason="User not found"
            )

            return

        if not current_user.is_active:

            await websocket.close(
                code=1008,
                reason="Inactive account"
            )

            return

        # =================================================
        # CHECK ROLE ACCESS
        # =================================================

        allowed_roles = ["Admin", "Manager"]

        if current_user.role not in allowed_roles:

            await websocket.close(
                code=1008,
                reason="Access denied"
            )

            return

        # =================================================
        # CONNECT USER
        # =================================================

        was_offline = await management_chat_manager.connect(
            current_user.id,
            websocket
        )

        connected = True

        # =================================================
        # SEND CONNECTION INFORMATION
        # =================================================

        await websocket.send_json({

            "type": "connection",

            "message": "Connected to Management Group Chat",

            "user": {
                "id": current_user.id,
                "name": current_user.name,
                "role": current_user.role
            },

            "online_users": (
                management_chat_manager.get_online_users()
            )

        })

        # =================================================
        # BROADCAST ONLINE STATUS
        # =================================================

        if was_offline:

            await management_chat_manager.broadcast({

                "type": "presence",

                "user_id": current_user.id,

                "name": current_user.name,

                "role": current_user.role,

                "status": "online"

            })

        # =================================================
        # LISTEN FOR CLIENT EVENTS
        # =================================================

        while True:

            data = await websocket.receive_text()

            try:

                event = json.loads(data)

            except json.JSONDecodeError:

                event = {
                    "type": data
                }

            # Respond to heartbeat requests
            if event.get("type") == "ping":

                await websocket.send_json({

                    "type": "pong"

                })

    except WebSocketDisconnect:

        print(
            f"User {current_user.id if current_user else 'Unknown'} disconnected"
        )

    except Exception as error:

        print(
            "Management Group Chat WebSocket error:",
            error
        )

    finally:

        # =================================================
        # DISCONNECT USER
        # =================================================

        if connected and current_user:

            went_offline = management_chat_manager.disconnect(
                current_user.id,
                websocket
            )

            if went_offline:

                await management_chat_manager.broadcast({

                    "type": "presence",

                    "user_id": current_user.id,

                    "name": current_user.name,

                    "role": current_user.role,

                    "status": "offline"

                })

        db.close()