import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "./ManagementGroupChat.css";

const API_URL = "http://127.0.0.1:8000";
const WS_URL = "ws://127.0.0.1:8000";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function ManagementGroupChat({ onTicketClick }) {
    const [messages, setMessages] = useState([]);
    const [members, setMembers] = useState([]);
    const [tickets, setTickets] = useState([]);
    const [onlineUsers, setOnlineUsers] = useState([]);

    const [newMessage, setNewMessage] = useState("");
    const [loading, setLoading] = useState(true);
    const [connectionStatus, setConnectionStatus] = useState("connecting");
    const [error, setError] = useState("");
    const [unreadCount, setUnreadCount] = useState(0);

    const [editingMessage, setEditingMessage] = useState(null);
    const [editContent, setEditContent] = useState("");
    const [messageContextMenu, setMessageContextMenu] = useState(null);

    const [attachment, setAttachment] = useState(null);
    const [attachmentPreview, setAttachmentPreview] = useState("");
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [showTicketPicker, setShowTicketPicker] = useState(false);
    const [ticketSearch, setTicketSearch] = useState("");
    const [previewImage, setPreviewImage] = useState("");

    const messagesEndRef = useRef(null);
    const contextMenuRef = useRef(null);
    const socketRef = useRef(null);
    const pingIntervalRef = useRef(null);
    const reconnectTimeoutRef = useRef(null);
    const fileInputRef = useRef(null);
    const reconnectAttemptsRef = useRef(0);
    const mountedRef = useRef(false);

    const token = localStorage.getItem("access_token");
    const currentUserId = Number(localStorage.getItem("user_id"));
    const currentUserRole = localStorage.getItem("role");

    const filteredTickets = useMemo(() => {
        const term = ticketSearch.trim().toLowerCase();
        if (!term) return tickets;

        return tickets.filter((ticket) =>
            String(ticket.id).includes(term) ||
            (ticket.title || "").toLowerCase().includes(term) ||
            (ticket.category || "").toLowerCase().includes(term) ||
            (ticket.status || "").toLowerCase().includes(term)
        );
    }, [tickets, ticketSearch]);

    const getHeaders = () => ({
        Authorization: `Bearer ${token}`,
    });

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    const markMessagesAsRead = async (messageId) => {
        if (!messageId || !token) return;

        try {
            await axios.post(
                `${API_URL}/management-group-chat/read`,
                { last_read_message_id: messageId },
                { headers: getHeaders() }
            );
            setUnreadCount(0);
        } catch (requestError) {
            console.error("Unable to mark group messages as read:", requestError);
        }
    };

    const fetchMembers = async () => {
        try {
            const response = await axios.get(
                `${API_URL}/management-group-chat/members`,
                { headers: getHeaders() }
            );
            setMembers(response.data);
        } catch (requestError) {
            console.error("Unable to load group members:", requestError);
            setError(requestError.response?.data?.detail || "Unable to load group members.");
        }
    };

    const fetchTickets = async () => {
        try {
            const response = await axios.get(
                `${API_URL}/tickets/`,
                { headers: getHeaders() }
            );
            setTickets(Array.isArray(response.data) ? response.data : []);
        } catch (requestError) {
            console.error("Unable to load tickets for sharing:", requestError);
            setError(requestError.response?.data?.detail || "Unable to load tickets for sharing.");
        }
    };

    const fetchMessages = async () => {
        try {
            const response = await axios.get(
                `${API_URL}/management-group-chat/messages`,
                { headers: getHeaders() }
            );

            const loadedMessages = Array.isArray(response.data) ? response.data : [];
            setMessages(loadedMessages);

            const latestMessage = loadedMessages[loadedMessages.length - 1];
            if (latestMessage) {
                await markMessagesAsRead(latestMessage.id);
            }
            return loadedMessages;
        } catch (requestError) {
            console.error("Unable to load message history:", requestError);
            setError(requestError.response?.data?.detail || "Unable to load message history.");
            return [];
        } finally {
            setLoading(false);
        }
    };

    const fetchUnreadCount = async () => {
        try {
            const response = await axios.get(
                `${API_URL}/management-group-chat/unread-count`,
                { headers: getHeaders() }
            );
            setUnreadCount(response.data.unread_count || 0);
        } catch (requestError) {
            console.error("Unable to fetch unread count:", requestError);
        }
    };

    const updateMessageList = (message) => {
        if (!message?.id) return;

        setMessages((previousMessages) => {
            const existingIndex = previousMessages.findIndex((item) => item.id === message.id);
            if (existingIndex >= 0) {
                const updated = [...previousMessages];
                updated[existingIndex] = message;
                return updated;
            }
            return [...previousMessages, message].sort((a, b) => a.id - b.id);
        });
    };

    const handleSocketMessage = (event) => {
        try {
            const data = JSON.parse(event.data);

            if (data.type === "connection") {
                setConnectionStatus("connected");
                setOnlineUsers(data.online_users || []);
                setError("");
            } else if (data.type === "presence") {
                setOnlineUsers((previous) => {
                    if (data.status === "online") {
                        return previous.includes(data.user_id)
                            ? previous
                            : [...previous, data.user_id];
                    }
                    return previous.filter((id) => id !== data.user_id);
                });
            } else if (data.type === "new_message") {
                updateMessageList(data.message);
                if (data.message?.sender_id !== currentUserId) {
                    markMessagesAsRead(data.message?.id);
                }
                scrollToBottom();
            } else if (data.type === "message_updated") {
                updateMessageList(data.message);
            } else if (data.type === "message_deleted") {
                setMessages((previous) => previous.map((message) =>
                    message.id === data.message_id
                        ? {
                            ...message,
                            content: "[Message deleted]",
                            attachment_url: null,
                            attachment_type: null,
                            attachment_name: null,
                            is_deleted: true,
                        }
                        : message
                ));
            } else if (data.type === "pong") {
                // Heartbeat response confirms the connection is alive.
            }
        } catch (parseError) {
            console.error("Unable to process WebSocket event:", parseError);
        }
    };

    const connectWebSocket = () => {
        if (!token || !mountedRef.current) return;

        const socket = new WebSocket(
            `${WS_URL}/management-group-chat/ws?token=${encodeURIComponent(token)}`
        );
        socketRef.current = socket;

        socket.onopen = () => {
            reconnectAttemptsRef.current = 0;
            setConnectionStatus("connected");
            setError("");

            if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
            pingIntervalRef.current = setInterval(() => {
                if (socket.readyState === WebSocket.OPEN) {
                    socket.send(JSON.stringify({ type: "ping" }));
                }
            }, 30000);
        };

        socket.onmessage = handleSocketMessage;

        socket.onerror = () => {
            setConnectionStatus("disconnected");
        };

        socket.onclose = () => {
            setConnectionStatus("disconnected");
            if (pingIntervalRef.current) {
                clearInterval(pingIntervalRef.current);
                pingIntervalRef.current = null;
            }

            if (!mountedRef.current) return;

            // Retry briefly if the connection drops unexpectedly.
            if (reconnectAttemptsRef.current < 5) {
                reconnectAttemptsRef.current += 1;
                const delay = Math.min(1000 * (2 ** (reconnectAttemptsRef.current - 1)), 10000);
                reconnectTimeoutRef.current = setTimeout(connectWebSocket, delay);
            }
        };
    };

    useEffect(() => {
        mountedRef.current = true;

        if (!token) {
            setError("Your login session was not found. Please log in again.");
            setLoading(false);
            return () => {
                mountedRef.current = false;
            };
        }

        fetchMembers();
        fetchTickets();
        fetchMessages();
        fetchUnreadCount();
        connectWebSocket();

        const unreadInterval = setInterval(fetchUnreadCount, 15000);

        return () => {
            mountedRef.current = false;
            clearInterval(unreadInterval);

            if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
            if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
            if (socketRef.current) socketRef.current.close();
        };
        // This component establishes one socket for the current login session.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    useEffect(() => {
        return () => {
            if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
        };
    }, [attachmentPreview]);

    const handleAttachmentChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            setError("Only JPG, JPEG, PNG and WEBP images are supported.");
            event.target.value = "";
            return;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            setError("Image size must not exceed 5 MB.");
            event.target.value = "";
            return;
        }

        if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
        setAttachment(file);
        setAttachmentPreview(URL.createObjectURL(file));
        setError("");
    };

    const removeAttachment = () => {
        if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
        setAttachment(null);
        setAttachmentPreview("");
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const sendMessage = async (event) => {
        event.preventDefault();

        const content = newMessage.trim();
        if (!content && !attachment && !selectedTicket) return;
        if (content.length > 10000) {
            setError("Message is too long.");
            return;
        }

        try {
            setError("");
            let response;

            if (attachment) {
                const formData = new FormData();
                formData.append("attachment", attachment);
                formData.append("content", content);
                if (selectedTicket) formData.append("ticket_id", String(selectedTicket.id));

                response = await axios.post(
                    `${API_URL}/management-group-chat/messages/attachment`,
                    formData,
                    { headers: getHeaders() }
                );
            } else {
                response = await axios.post(
                    `${API_URL}/management-group-chat/messages`,
                    {
                        content,
                        ticket_id: selectedTicket ? selectedTicket.id : null,
                    },
                    { headers: getHeaders() }
                );
            }

            updateMessageList(response.data);
            setNewMessage("");
            removeAttachment();
            setSelectedTicket(null);
            await markMessagesAsRead(response.data.id);
            scrollToBottom();
        } catch (requestError) {
            console.error("Unable to send group message:", requestError);
            setError(requestError.response?.data?.detail || "Unable to send message.");
        }
    };

    useEffect(() => {
        if (!messageContextMenu) return undefined;

        const closeMenu = (event) => {
            if (event.type === "keydown" && event.key !== "Escape") return;
            if (event.type === "mousedown" && contextMenuRef.current?.contains(event.target)) return;
            setMessageContextMenu(null);
        };

        document.addEventListener("mousedown", closeMenu);
        document.addEventListener("keydown", closeMenu);
        return () => {
            document.removeEventListener("mousedown", closeMenu);
            document.removeEventListener("keydown", closeMenu);
        };
    }, [messageContextMenu]);

    const openMessageContextMenu = (event, message) => {
        const canEdit = message.sender_id === currentUserId && !message.is_deleted;
        const canDelete = (canEdit || currentUserRole === "Admin") && !message.is_deleted;
        if (!canEdit && !canDelete) return;

        event.preventDefault();
        setMessageContextMenu({
            message,
            x: Math.min(event.clientX, window.innerWidth - 170),
            y: Math.min(event.clientY, window.innerHeight - 110),
            canEdit,
            canDelete,
        });
    };

    const startEditing = (message) => {
        setEditingMessage(message.id);
        setEditContent(message.content || "");
    };

    const saveEditedMessage = async (messageId) => {
        const content = editContent.trim();
        if (!content) {
            setError("Message cannot be empty.");
            return;
        }

        try {
            const response = await axios.put(
                `${API_URL}/management-group-chat/messages/${messageId}`,
                { content },
                { headers: getHeaders() }
            );
            updateMessageList(response.data);
            setEditingMessage(null);
            setEditContent("");
            setError("");
        } catch (requestError) {
            setError(requestError.response?.data?.detail || "Unable to edit message.");
        }
    };

    const deleteMessage = async (message) => {
        if (!window.confirm("Are you sure you want to delete this message?")) return;

        try {
            const endpoint = currentUserRole === "Admin" && message.sender_id !== currentUserId
                ? `${API_URL}/management-group-chat/messages/${message.id}/moderate`
                : `${API_URL}/management-group-chat/messages/${message.id}`;

            await axios.delete(endpoint, { headers: getHeaders() });
            setMessages((previous) => previous.map((item) =>
                item.id === message.id
                    ? {
                        ...item,
                        content: "[Message deleted]",
                        attachment_url: null,
                        attachment_type: null,
                        attachment_name: null,
                        is_deleted: true,
                    }
                    : item
            ));
        } catch (requestError) {
            setError(requestError.response?.data?.detail || "Unable to delete message.");
        }
    };

    const formatTime = (date) => {
        if (!date) return "";
        return new Date(date).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const formatDate = (date) => {
        if (!date) return "";
        return new Date(date).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    const isOnline = (userId) => onlineUsers.includes(userId);

    const openTicket = (ticketId) => {
        if (typeof onTicketClick === "function") onTicketClick(ticketId);
    };

    const getImageUrl = (path) => {
        if (!path) return "";
        if (/^https?:\/\//i.test(path)) return path;
        return `${API_URL}${path.startsWith("/") ? "" : "/"}${path}`;
    };

    return (
        <div className="management-chat-container">
            <div className="management-chat-header">
                <div>
                    <h2>Management Group Chat</h2>
                    <p>Private conversation for Admins and Managers</p>
                </div>
                <div className="management-chat-header-status">
                    <span className={connectionStatus === "connected" ? "chat-connection-dot online" : "chat-connection-dot offline"} />
                    {connectionStatus === "connected"
                        ? "Connected"
                        : connectionStatus === "connecting"
                            ? "Connecting..."
                            : "Disconnected"}
                </div>
            </div>

            {error && (
                <div className="management-chat-error">
                    {error}
                    <button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button>
                </div>
            )}

            <div className="management-chat-body">
                <div className="management-chat-main">
                    <div className="management-chat-messages">
                        {loading ? (
                            <div className="chat-empty">Loading messages...</div>
                        ) : messages.length === 0 ? (
                            <div className="chat-empty">
                                <div className="chat-empty-icon">◇</div>
                                <h3>No messages yet</h3>
                                <p>Start the conversation with your management team.</p>
                            </div>
                        ) : (
                            messages.map((message, index) => {
                                const isOwnMessage = message.sender_id === currentUserId;
                                const showDate = index === 0 ||
                                    formatDate(messages[index - 1].created_at) !== formatDate(message.created_at);

                                return (
                                    <div key={message.id}>
                                        {showDate && (
                                            <div className="chat-date-divider">
                                                <span>{formatDate(message.created_at)}</span>
                                            </div>
                                        )}

                                        <div
                                            className={isOwnMessage ? "chat-message own-message" : "chat-message"}
                                            onContextMenu={(event) => openMessageContextMenu(event, message)}
                                        >
                                            <div className="chat-message-avatar">
                                                {message.sender_name?.charAt(0)?.toUpperCase() || "U"}
                                            </div>

                                            <div className="chat-message-content">
                                                <div className="chat-message-meta">
                                                    <strong>{message.sender_name}</strong>
                                                    <span className={message.sender_role === "Admin" ? "chat-role-badge admin-badge" : "chat-role-badge manager-badge"}>
                                                        {message.sender_role}
                                                    </span>
                                                    <span className="chat-message-time">{formatTime(message.created_at)}</span>
                                                    {message.is_edited && <span className="chat-edited">Edited</span>}
                                                </div>

                                                {editingMessage === message.id ? (
                                                    <div className="chat-edit-box">
                                                        <textarea value={editContent} onChange={(event) => setEditContent(event.target.value)} />
                                                        <div>
                                                            <button type="button" onClick={() => saveEditedMessage(message.id)}>Save</button>
                                                            <button type="button" onClick={() => setEditingMessage(null)}>Cancel</button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    message.content && message.content !== "[Message deleted]" && (
                                                        <div className="chat-message-text">{message.content}</div>
                                                    )
                                                )}

                                                {!message.is_deleted && message.attachment_url && (
                                                    <button
                                                        type="button"
                                                        className="chat-image-attachment"
                                                        onClick={() => setPreviewImage(getImageUrl(message.attachment_url))}
                                                        aria-label={`View image ${message.attachment_name || "attachment"}`}
                                                    >
                                                        <img
                                                            src={getImageUrl(message.attachment_url)}
                                                            alt={message.attachment_name || "Chat attachment"}
                                                            loading="lazy"
                                                        />
                                                        {message.attachment_name && <span>{message.attachment_name}</span>}
                                                    </button>
                                                )}

                                                {!message.is_deleted && message.ticket_id && (
                                                    <button
                                                        type="button"
                                                        className="chat-ticket-card"
                                                        onClick={() => openTicket(message.ticket_id)}
                                                        title="Open this ticket in Ressolve"
                                                    >
                                                        <span className="chat-ticket-icon">▣</span>
                                                        <span className="chat-ticket-details">
                                                            <strong>Ticket #{message.ticket_number || message.ticket_id}</strong>
                                                            <span>{message.ticket_title || "Open ticket details"}</span>
                                                        </span>
                                                        <span className="chat-ticket-arrow">↗</span>
                                                    </button>
                                                )}

                                                {!message.is_deleted && (
                                                    <div className="chat-message-actions">
                                                        {isOwnMessage && (
                                                            <button type="button" onClick={() => startEditing(message)}>Edit</button>
                                                        )}
                                                        {(isOwnMessage || currentUserRole === "Admin") && (
                                                            <button type="button" onClick={() => deleteMessage(message)}>Delete</button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    <form className="management-chat-input-area" onSubmit={sendMessage}>
                        {(attachmentPreview || selectedTicket) && (
                            <div className="chat-pending-attachments">
                                {attachmentPreview && (
                                    <div className="chat-pending-image">
                                        <img src={attachmentPreview} alt="Selected upload preview" />
                                        <button type="button" onClick={removeAttachment} aria-label="Remove selected image">×</button>
                                        <span>{attachment?.name}</span>
                                    </div>
                                )}
                                {selectedTicket && (
                                    <div className="chat-pending-ticket">
                                        <span>▣</span>
                                        <span>Ticket #{selectedTicket.id} · {selectedTicket.title}</span>
                                        <button type="button" onClick={() => setSelectedTicket(null)} aria-label="Remove ticket reference">×</button>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="chat-composer-row">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                onChange={handleAttachmentChange}
                                hidden
                            />
                            <button
                                type="button"
                                className="chat-attach-button"
                                onClick={() => fileInputRef.current?.click()}
                                title="Attach an image"
                                aria-label="Attach an image"
                            >
                                ＋ Image
                            </button>
                            <button
                                type="button"
                                className="chat-attach-button"
                                onClick={() => {
                                    setTicketSearch("");
                                    setShowTicketPicker(true);
                                }}
                                title="Attach a ticket reference"
                            >
                                ▣ Ticket
                            </button>
                            <textarea
                                placeholder="Write a message to the management team..."
                                value={newMessage}
                                onChange={(event) => setNewMessage(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter" && !event.shiftKey) {
                                        event.preventDefault();
                                        sendMessage(event);
                                    }
                                }}
                                maxLength={10000}
                            />
                            <button
                                type="submit"
                                disabled={!newMessage.trim() && !attachment && !selectedTicket}
                            >
                                Send ↑
                            </button>
                        </div>
                    </form>
                </div>

                <aside className="management-chat-members">
                    <div className="members-panel-heading">
                        <h3>Members</h3>
                        <span>{onlineUsers.length} online</span>
                    </div>
                    <div className="members-list">
                        {members.map((member) => (
                            <div className="management-member" key={member.id}>
                                <div className="member-avatar">
                                    {member.name?.charAt(0)?.toUpperCase() || "U"}
                                    <span className={isOnline(member.id) ? "member-status online" : "member-status offline"} />
                                </div>
                                <div className="member-details">
                                    <strong>{member.name}</strong>
                                    <span>{member.role}</span>
                                </div>
                            </div>
                        ))}
                        {members.length === 0 && <p className="members-empty">No members found.</p>}
                    </div>
                </aside>
            </div>

            {messageContextMenu && (
                <div
                    ref={contextMenuRef}
                    role="menu"
                    aria-label="Message actions"
                    style={{
                        position: "fixed",
                        left: messageContextMenu.x,
                        top: messageContextMenu.y,
                        zIndex: 10000,
                        minWidth: "150px",
                        padding: "6px",
                        display: "grid",
                        gap: "4px",
                        background: "#111a28",
                        border: "1px solid #2b405b",
                        borderRadius: "10px",
                        boxShadow: "0 12px 32px rgba(0,0,0,.4)",
                    }}
                    onContextMenu={(event) => event.preventDefault()}
                >
                    {messageContextMenu.canEdit && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                startEditing(messageContextMenu.message);
                                setMessageContextMenu(null);
                            }}
                            style={{ padding: "9px 12px", textAlign: "left", color: "#f4f7fb", background: "transparent", border: 0, borderRadius: "6px", cursor: "pointer" }}
                        >
                            ✎ Edit message
                        </button>
                    )}
                    {messageContextMenu.canDelete && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                const selectedMessage = messageContextMenu.message;
                                setMessageContextMenu(null);
                                deleteMessage(selectedMessage);
                            }}
                            style={{ padding: "9px 12px", textAlign: "left", color: "#ff8585", background: "transparent", border: 0, borderRadius: "6px", cursor: "pointer" }}
                        >
                            ⌫ Delete message
                        </button>
                    )}
                </div>
            )}

            {showTicketPicker && (
                <div className="chat-ticket-modal-backdrop" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setShowTicketPicker(false);
                }}>
                    <div className="chat-ticket-modal" role="dialog" aria-modal="true" aria-labelledby="chat-ticket-modal-title">
                        <div className="chat-ticket-modal-header">
                            <div>
                                <h3 id="chat-ticket-modal-title">Attach a ticket</h3>
                                <p>Select a ticket to share with the management team.</p>
                            </div>
                            <button type="button" onClick={() => setShowTicketPicker(false)} aria-label="Close ticket picker">×</button>
                        </div>
                        <input
                            className="chat-ticket-search"
                            type="search"
                            placeholder="Search by ticket number or title..."
                            value={ticketSearch}
                            onChange={(event) => setTicketSearch(event.target.value)}
                        />
                        <div className="chat-ticket-list">
                            {filteredTickets.length === 0 ? (
                                <div className="chat-ticket-empty">No matching tickets found.</div>
                            ) : filteredTickets.map((ticket) => (
                                <button
                                    type="button"
                                    className="chat-ticket-option"
                                    key={ticket.id}
                                    onClick={() => {
                                        setSelectedTicket(ticket);
                                        setShowTicketPicker(false);
                                        setError("");
                                    }}
                                >
                                    <span className="chat-ticket-option-icon">▣</span>
                                    <span className="chat-ticket-option-details">
                                        <strong>Ticket #{ticket.id} · {ticket.title || "Untitled ticket"}</strong>
                                        <small>
                                            {(ticket.status || "Open")} · {(ticket.priority || "Medium")}
                                            {ticket.category ? ` · ${ticket.category}` : ""}
                                        </small>
                                    </span>
                                    <span className="chat-ticket-option-arrow">＋</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {previewImage && (
                <div className="chat-image-lightbox" onClick={() => setPreviewImage("")} role="presentation">
                    <button type="button" onClick={() => setPreviewImage("")} aria-label="Close image preview">×</button>
                    <img src={previewImage} alt="Full-size chat attachment" onClick={(event) => event.stopPropagation()} />
                </div>
            )}
        </div>
    );
}

export default ManagementGroupChat;
