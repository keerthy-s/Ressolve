import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import Base, engine
from app.models.notification import Notification
from app.models.direct_message import DirectMessage
from app.routes.direct_messages import router as direct_messages_router

from app.routes.auth import router as auth_router
from app.routes.users import router as users_router
from app.routes.tickets import router as tickets_router
from app.routes.audit_logs import router as audit_logs_router
from app.routes.comments import router as comments_router
from app.routes.notifications import router as notifications_router

# Create database tables
Base.metadata.create_all(bind=engine)


# Create FastAPI application
app = FastAPI(
    title="Ressolve API",
    description="Secure Support Ticket Management System",
    version="1.0.0"
)


# CORS configuration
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


# Create uploads directory
os.makedirs("uploads", exist_ok=True)


# Serve uploaded files
app.mount(
    "/uploads",
    StaticFiles(directory="uploads"),
    name="uploads"
)


# Include API routers
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(tickets_router)
app.include_router(audit_logs_router)
app.include_router(comments_router)
app.include_router(notifications_router)
app.include_router(direct_messages_router)


# Root endpoint
@app.get("/")
def root():
    return {
        "message": "Ressolve API is running"
    }