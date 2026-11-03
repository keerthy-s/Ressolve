import os
import asyncio

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import Base, engine


# =====================================================
# MODELS
# =====================================================

from app.models.notification import Notification
from app.models.direct_message import DirectMessage

from app.models.management_group_chat import (
    ManagementGroupMessage,
    ManagementGroupReadState
)


# =====================================================
# ROUTES
# =====================================================

from app.routes.direct_messages import router as direct_messages_router
from app.routes.auth import router as auth_router
from app.routes.users import router as users_router
from app.routes.tickets import router as tickets_router
from app.routes.audit_logs import router as audit_logs_router
from app.routes.comments import router as comments_router
from app.routes.notifications import router as notifications_router

from app.routes.management_group_chat import (
    router as management_group_chat_router
)

from app.routes.management_group_chat_ws import (
    router as management_group_chat_ws_router
)


# =====================================================
# UTILITIES
# =====================================================

from app.utils.sla_monitor import sla_monitor


# =====================================================
# CREATE DATABASE TABLES
# =====================================================

Base.metadata.create_all(bind=engine)


# =====================================================
# APPLICATION LIFESPAN
# =====================================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    # Start SLA monitor
    monitor_task = asyncio.create_task(
        sla_monitor()
    )

    print("Automatic SLA monitoring started.")

    yield

    # Stop SLA monitor
    monitor_task.cancel()

    try:
        await monitor_task

    except asyncio.CancelledError:
        print("Automatic SLA monitoring stopped.")


# =====================================================
# CREATE FASTAPI APPLICATION
# =====================================================

app = FastAPI(
    title="Ressolve API",
    description="Secure Support Ticket Management System",
    version="1.0.0",
    lifespan=lifespan
)


# =====================================================
# CORS CONFIGURATION
# =====================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================================
# UPLOADS DIRECTORY
# =====================================================

os.makedirs("uploads", exist_ok=True)

app.mount(
    "/uploads",
    StaticFiles(directory="uploads"),
    name="uploads"
)


# =====================================================
# INCLUDE API ROUTERS
# =====================================================

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(tickets_router)
app.include_router(audit_logs_router)
app.include_router(comments_router)
app.include_router(notifications_router)

# Existing direct messages
app.include_router(direct_messages_router)

# Management Group Chat REST API
app.include_router(management_group_chat_router)

# Management Group Chat WebSocket
app.include_router(management_group_chat_ws_router)


# =====================================================
# ROOT ENDPOINT
# =====================================================

@app.get("/")
def root():

    return {
        "message": "Ressolve API is running"
    }