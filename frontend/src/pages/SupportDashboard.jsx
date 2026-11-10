import { useEffect, useRef, useState } from "react";
import axios from "axios";


function EscalationBadge({ ticket }) {
  const level = Number(ticket?.escalation_level || 0);

  if (level <= 0) return null;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        marginTop: "6px",
        padding: "4px 8px",
        borderRadius: "999px",
        background: level >= 2 ? "#fee2e2" : "#ffedd5",
        color: level >= 2 ? "#991b1b" : "#9a3412",
        fontSize: "10px",
        fontWeight: "700",
        lineHeight: 1.2,
        whiteSpace: "nowrap",
      }}
      title={`This ticket has been escalated to Level ${level}`}
    >
      ⚠ Escalated · Level {level}
    </span>
  );
}

function SupportDashboard({ onLogout }) {
  const [tickets, setTickets] = useState([]);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [selectedTicket, setSelectedTicket] = useState(null);

  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");

  // Direct Manager <-> Support Staff chat
  const [managers, setManagers] = useState([]);
  const [selectedManager, setSelectedManager] = useState(null);
  const [directMessages, setDirectMessages] = useState([]);
  const [directMessageText, setDirectMessageText] = useState("");

  const [attachment, setAttachment] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState(null);

  const [message, setMessage] = useState("");

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  const [zoomedImage, setZoomedImage] = useState(null);
  const [imageZoom, setImageZoom] = useState(1);

  const fileInputRef = useRef(null);

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    localStorage.removeItem("user_id");
    localStorage.removeItem("username");
    localStorage.removeItem("name");

    onLogout();
  };

  const fetchNotifications = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/notifications/",
        {
          headers: getHeaders(),
        }
      );

      setNotifications(response.data);

      const unreadResponse = await axios.get(
        "http://127.0.0.1:8000/notifications/unread-count",
        {
          headers: getHeaders(),
        }
      );

      setUnreadCount(
        unreadResponse.data.unread_count || 0
      );
    } catch (error) {
      console.error("Unable to load notifications", error);
    }
  };

  const markNotificationAsRead = async (notificationId) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/notifications/${notificationId}/read`,
        {},
        {
          headers: getHeaders(),
        }
      );

      await fetchNotifications();
    } catch (error) {
      console.error("Unable to mark notification as read", error);
    }
  };

  const markAllNotificationsAsRead = async () => {
    try {
      await axios.put(
        "http://127.0.0.1:8000/notifications/read-all",
        {},
        {
          headers: getHeaders(),
        }
      );

      await fetchNotifications();
    } catch (error) {
      console.error("Unable to mark notifications as read", error);
    }
  };

  const handleNotificationClick = async (notification) => {
    try {
      if (!notification.is_read) {
        await markNotificationAsRead(notification.id);
      }

      setShowNotifications(false);

      const notificationText = notification.message || "";

      // Ticket notifications contain the ticket ID,
      // for example: "Ticket #4 has been assigned to you..."
      const ticketNotificationTypes = [
        "ticket_assigned",
        "new_ticket",
        "chat_message",
        "ticket_status",
        "ticket_priority",
        "sla_response_warning",
        "sla_response_breach",
        "sla_resolution_warning",
        "sla_resolution_breach",
        "ticket_escalated_level_1",
        "ticket_escalated_level_2"
      ];

      if (ticketNotificationTypes.includes(notification.notification_type)) {
        const ticketIdMatch = notificationText.match(/ticket\s*#(\d+)/i);

        if (ticketIdMatch) {
          const ticketId = Number(ticketIdMatch[1]);

          // Refresh tickets because a newly assigned ticket may not
          // yet exist in the current frontend state.
          const response = await axios.get(
            "http://127.0.0.1:8000/tickets/",
            { headers: getHeaders() }
          );

          const latestTickets = response.data;
          setTickets(latestTickets);

          const ticket = latestTickets.find(
            (item) => Number(item.id) === ticketId
          );

          if (ticket) {
            await openTicketChat(ticket);
            return;
          }
        }

        setActiveSection("tickets");
        return;
      }

      // Direct Manager message notification
      if (notification.notification_type === "direct_message") {
        const prefix = "New message from ";
        const prefixIndex = notificationText.indexOf(prefix);

        if (prefixIndex !== -1) {
          const senderName = notificationText
            .substring(prefixIndex + prefix.length)
            .trim();

          const manager = managers.find(
            (item) => item.name === senderName
          );

          if (manager) {
            await openManagerChat(manager);
            return;
          }
        }

        setActiveSection("team-chat");
      }
    } catch (error) {
      console.error("Unable to open notification", error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to open notification."
      );
    }
  };

  const fetchTickets = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/tickets/",
        {
          headers: getHeaders(),
        }
      );

      setTickets(response.data);
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to load tickets."
      );
    }
  };

  const fetchMessages = async (ticketId) => {
    try {
      const response = await axios.get(
        `http://127.0.0.1:8000/tickets/${ticketId}/messages`,
        {
          headers: getHeaders(),
        }
      );

      setMessages(response.data);
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to load messages."
      );
    }
  };

  const openTicketChat = async (ticket) => {
    setSelectedTicket(ticket);
    setActiveSection("chat");
    setMessages([]);
    setNewMessage("");
    setAttachment(null);
    setAttachmentPreview(null);
    setMessage("");

    await fetchMessages(ticket.id);
  };

  // -------------------------------------------------
  // TEAM CHAT
  // -------------------------------------------------

  const formatChatDate = (dateValue) => {
    const date = new Date(dateValue);

    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const formatChatTime = (dateValue) => {
    const date = new Date(dateValue);

    return date.toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const isSameChatDate = (firstDate, secondDate) => {
    const first = new Date(firstDate);
    const second = new Date(secondDate);

    return (
      first.getFullYear() === second.getFullYear() &&
      first.getMonth() === second.getMonth() &&
      first.getDate() === second.getDate()
    );
  };

  const fetchManagers = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/users/managers",
        {
          headers: getHeaders(),
        }
      );

      setManagers(response.data);
    } catch (error) {
      console.error("Unable to load managers", error);
    }
  };

  const fetchDirectMessages = async (managerId) => {
    if (!managerId) return;

    try {
      const response = await axios.get(
        `http://127.0.0.1:8000/direct-messages/${managerId}`,
        {
          headers: getHeaders(),
        }
      );

      setDirectMessages(response.data);
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to load team chat."
      );
    }
  };

  const openManagerChat = async (manager) => {
    setSelectedManager(manager);
    setDirectMessages([]);
    setDirectMessageText("");
    setMessage("");
    setActiveSection("team-chat");

    await fetchDirectMessages(manager.id);
  };

  const sendDirectMessage = async (e) => {
    e.preventDefault();

    if (!selectedManager) return;

    const content = directMessageText.trim();

    if (!content) return;

    try {
      await axios.post(
        `http://127.0.0.1:8000/direct-messages/${selectedManager.id}`,
        {
          content,
        },
        {
          headers: {
            ...getHeaders(),
            "Content-Type": "application/json",
          },
        }
      );

      setDirectMessageText("");
      await fetchDirectMessages(selectedManager.id);
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to send team message."
      );
    }
  };

  const renderTeamChat = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Team Chat</h1>

          <p>
            Chat directly with your Manager
          </p>
        </div>
      </div>

      <div
        className="glass-card"
        style={{
          maxWidth: "1050px",
        }}
      >
        {!selectedManager ? (
          <>
            <div className="card-heading">
              <h2>Managers</h2>

              <p>
                Select a Manager to start a private
                conversation.
              </p>
            </div>

            {managers.length === 0 ? (
              <div className="empty-state">
                <div style={{ fontSize: "35px" }}>
                  💬
                </div>

                <h2>No Managers available</h2>

                <p>
                  No active Manager accounts were found.
                </p>
              </div>
            ) : (
              <div className="recent-users">
                {managers.map((manager) => (
                  <div
                    className="recent-user"
                    key={manager.id}
                    onClick={() =>
                      openManagerChat(manager)
                    }
                    style={{
                      cursor: "pointer",
                      padding: "14px 0",
                    }}
                  >
                    <div className="user-avatar">
                      {manager.name?.charAt(0)?.toUpperCase() ||
                        "M"}
                    </div>

                    <div className="user-details">
                      <strong>
                        {manager.name}
                      </strong>

                      <span>
                        {manager.username}
                      </span>
                    </div>

                    <span
                      style={{
                        marginLeft: "auto",
                        color: "#d4ff24",
                        fontSize: "12px",
                        fontWeight: "600",
                      }}
                    >
                      Chat →
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingBottom: "15px",
                marginBottom: "14px",
                borderBottom: "1px solid #29364a",
              }}
            >
              <div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: "20px",
                    color: "#f4f7fb",
                  }}
                >
                  {selectedManager.name}
                </h2>

                <p
                  style={{
                    margin: "4px 0 0",
                    color: "#9aa7b8",
                    fontSize: "12px",
                  }}
                >
                  {selectedManager.username}
                  {" · "}
                  <span style={{ color: "#d4ff24" }}>
                    ● Online
                  </span>
                </p>
              </div>

              <button
                type="button"
                className="view-all"
                onClick={() => {
                  setSelectedManager(null);
                  setDirectMessages([]);
                  setDirectMessageText("");
                }}
              >
                ← Back
              </button>
            </div>

            <div
              style={{
                height: "390px",
                overflowY: "auto",
                padding: "18px",
                background: "#080c13",
                borderRadius: "14px",
                border: "1px solid #29364a",
                marginBottom: "14px",
              }}
            >
              {directMessages.length === 0 ? (
                <div
                  style={{
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "column",
                    color: "#9aa7b8",
                  }}
                >
                  <div
                    style={{
                      fontSize: "35px",
                      marginBottom: "10px",
                    }}
                  >
                    💬
                  </div>

                  <strong>
                    No messages yet
                  </strong>

                  <span
                    style={{
                      marginTop: "5px",
                      fontSize: "12px",
                    }}
                  >
                    Start a private conversation.
                  </span>
                </div>
              ) : (
                directMessages.map(
                  (chatMessage, index) => {
                    const isMine =
                      Number(
                        chatMessage.sender_id
                      ) ===
                      Number(
                        localStorage.getItem(
                          "user_id"
                        )
                      );

                    const showDate =
                      index === 0 ||
                      !isSameChatDate(
                        directMessages[
                          index - 1
                        ].created_at,
                        chatMessage.created_at
                      );

                    return (
                      <div key={chatMessage.id}>
                        {showDate && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "center",
                              margin:
                                "4px 0 14px",
                            }}
                          >
                            <span
                              style={{
                                background: "#151e2b",
                                color: "#9aa7b8",
                                fontSize: "11px",
                                fontWeight: "600",
                                padding:
                                  "6px 12px",
                                borderRadius: "8px",
                              }}
                            >
                              {formatChatDate(
                                chatMessage.created_at
                              )}
                            </span>
                          </div>
                        )}

                        <div
                          style={{
                            display: "flex",
                            justifyContent:
                              isMine
                                ? "flex-end"
                                : "flex-start",
                            marginBottom: "7px",
                          }}
                        >
                          <div
                            style={{
                              maxWidth: "58%",
                              minWidth: "70px",
                              padding:
                                "7px 9px 5px",
                              borderRadius: isMine
                                ? "10px 10px 3px 10px"
                                : "10px 10px 10px 3px",
                              background:
                                isMine
                                  ? "linear-gradient(135deg, #1558c9, #2878f0)"
                                  : "#151e2b",
                              color: "#f4f7fb",
                              boxShadow:
                                "0 1px 2px rgba(0,0,0,0.10)",
                            }}
                          >
                            {!isMine && (
                              <div
                                style={{
                                  fontSize: "11px",
                                  fontWeight: "600",
                                  color:
                                    "#d4ff24",
                                  marginBottom:
                                    "2px",
                                }}
                              >
                                {selectedManager.name}
                              </div>
                            )}

                            <div
                              style={{
                                display: "flex",
                                alignItems:
                                  "flex-end",
                                gap: "8px",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "13px",
                                  lineHeight:
                                    "1.35",
                                  wordBreak:
                                    "break-word",
                                  flex: 1,
                                }}
                              >
                                {chatMessage.content}
                              </span>

                              <span
                                style={{
                                  flexShrink: 0,
                                  fontSize: "9px",
                                  color: "#9aa7b8",
                                  whiteSpace:
                                    "nowrap",
                                }}
                              >
                                {formatChatTime(
                                  chatMessage.created_at
                                )}

                                {isMine && (
                                  <span
                                    style={{
                                      color:
                                        "#d4ff24",
                                      fontWeight:
                                        "700",
                                      marginLeft:
                                        "3px",
                                    }}
                                  >
                                    ✓✓
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }
                )
              )}
            </div>

            <form
              onSubmit={sendDirectMessage}
              style={{
                display: "flex",
                gap: "8px",
                alignItems: "center",
              }}
            >
              <input
                type="text"
                value={directMessageText}
                onChange={(e) =>
                  setDirectMessageText(
                    e.target.value
                  )
                }
                placeholder="Type a team message..."
                style={{
                  flex: 1,
                  height: "42px",
                  padding: "0 13px",
                  borderRadius: "21px",
                  border:
                    "1px solid #29364a",
                  outline: "none",
                  fontSize: "13px",
                  background: "#0d121c",
                  color: "#f4f7fb",
                }}
              />

              <button
                type="submit"
                aria-label="Send message"
                title="Send message"
                style={{
                  width: "42px",
                  height: "42px",
                  border: "none",
                  borderRadius: "50%",
                  cursor: "pointer",
                  background: "#d4ff24",
                  color: "#151e2b",
                  fontSize: "18px",
                  fontWeight: "700",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ➤
              </button>
            </form>
          </>
        )}
      </div>
    </>
  );

  const handleAttachmentChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    if (
      !file.type.startsWith("image/") &&
      !file.type.startsWith("video/")
    ) {
      setMessage(
        "Only image and video files are allowed."
      );

      e.target.value = "";
      return;
    }

    setAttachment(file);
    setMessage("");

    const previewUrl =
      URL.createObjectURL(file);

    setAttachmentPreview(previewUrl);
  };

  const removeAttachment = () => {
    if (attachmentPreview) {
      URL.revokeObjectURL(attachmentPreview);
    }

    setAttachment(null);
    setAttachmentPreview(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();

    if (
      !selectedTicket ||
      (!newMessage.trim() && !attachment)
    ) {
      return;
    }

    try {
      const formData = new FormData();

      formData.append(
        "content",
        newMessage.trim()
      );

      if (attachment) {
        formData.append(
          "attachment",
          attachment
        );
      }

      await axios.post(
        `http://127.0.0.1:8000/tickets/${selectedTicket.id}/messages`,
        formData,
        {
          headers: {
            ...getHeaders(),
            "Content-Type":
              "multipart/form-data",
          },
        }
      );

      setNewMessage("");
      removeAttachment();

      await fetchMessages(
        selectedTicket.id
      );
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to send message."
      );
    }
  };

  useEffect(() => {
    fetchTickets();
    fetchNotifications();
    fetchManagers();

    const notificationTimer = setInterval(() => {
      fetchNotifications();
    }, 10000);

    return () => {
      clearInterval(notificationTimer);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (attachmentPreview) {
        URL.revokeObjectURL(
          attachmentPreview
        );
      }
    };
  }, [attachmentPreview]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setZoomedImage(null);
        setImageZoom(1);
      }
    };

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, []);

  // -------------------------------------------------
  // UPDATE TICKET STATUS
  // Support Staff can update their assigned tickets
  // -------------------------------------------------
  const updateTicketStatus = async (ticketId, status) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/tickets/${ticketId}/status`,
        null,
        {
          params: {
            status,
          },
          headers: getHeaders(),
        }
      );

      setMessage("Ticket status updated successfully.");

      const response = await axios.get(
        "http://127.0.0.1:8000/tickets/",
        {
          headers: getHeaders(),
        }
      );

      setTickets(response.data);

      const updatedTicket = response.data.find(
        (ticket) => Number(ticket.id) === Number(ticketId)
      );

      if (updatedTicket) {
        setSelectedTicket(updatedTicket);
      }
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to update ticket status."
      );
    }
  };

  const getStatusClass = (status) => {
    if (status === "Resolved") {
      return "ticket-status resolved";
    }

    if (status === "Closed") {
      return "ticket-status closed";
    }

    if (status === "In Progress") {
      return "ticket-status progress";
    }

    return "ticket-status open";
  };

  const getPriorityClass = (priority) => {
    if (priority === "Critical") {
      return "priority critical";
    }

    if (priority === "High") {
      return "priority high";
    }

    if (priority === "Low") {
      return "priority low";
    }

    return "priority medium";
  };

  const getFileUrl = (url) => {
    if (!url) {
      return "";
    }

    if (url.startsWith("http")) {
      return url;
    }

    return `http://127.0.0.1:8000${url}`;
  };

  const openImageViewer = (imageUrl) => {
    setZoomedImage(imageUrl);
    setImageZoom(1);
  };

  const closeImageViewer = () => {
    setZoomedImage(null);
    setImageZoom(1);
  };

  const zoomIn = () => {
    setImageZoom((currentZoom) =>
      Math.min(currentZoom + 0.25, 4)
    );
  };

  const zoomOut = () => {
    setImageZoom((currentZoom) =>
      Math.max(currentZoom - 0.25, 0.5)
    );
  };

  const resetZoom = () => {
    setImageZoom(1);
  };

  const totalTickets = tickets.length;

  const openTickets = tickets.filter(
    (ticket) =>
      !ticket.status ||
      ticket.status === "Open"
  ).length;

  const progressTickets = tickets.filter(
    (ticket) =>
      ticket.status === "In Progress"
  ).length;

  const resolvedTickets = tickets.filter(
    (ticket) =>
      ticket.status === "Resolved" ||
      ticket.status === "Closed"
  ).length;

  const renderDashboard = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Support Staff Dashboard</h1>

          <p>
            Manage support tickets and communicate
            with employees
          </p>
        </div>
      </div>

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-icon">
            ▱
          </div>

          <div className="stat-content">
            <span>Total Tickets</span>
            <strong>{totalTickets}</strong>
            <small>All support requests</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            ●
          </div>

          <div className="stat-content">
            <span>Open</span>
            <strong>{openTickets}</strong>
            <small>Awaiting support</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            ◷
          </div>

          <div className="stat-content">
            <span>In Progress</span>
            <strong>{progressTickets}</strong>
            <small>Currently being handled</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            ✓
          </div>

          <div className="stat-content">
            <span>Resolved</span>
            <strong>{resolvedTickets}</strong>
            <small>Completed tickets</small>
          </div>
        </div>

      </div>

      <div className="glass-card">

        <div className="card-heading">
          <h2>Recent Support Tickets</h2>

          <p>
            Select a ticket to communicate with
            the employee
          </p>
        </div>

        {tickets.length === 0 ? (
          <div className="empty-state">

            <div>▱</div>

            <h2>No tickets available</h2>

            <p>
              There are currently no support
              tickets.
            </p>

          </div>
        ) : (
          <div className="recent-users">

            {tickets.slice(0, 10).map(
              (ticket) => (
                <div
                  className="recent-user"
                  key={ticket.id}
                  onClick={() =>
                    openTicketChat(ticket)
                  }
                  style={{
                    cursor: "pointer",
                    padding: "12px 0",
                  }}
                >

                  <div className="user-avatar">
                    {ticket.id}
                  </div>

                  <div className="user-details">

                    <strong>
                      {ticket.title}
                    </strong>
                    <EscalationBadge ticket={ticket} />

                    <span>
                      Ticket #{ticket.id}
                    </span>

                  </div>

                  <b
                    className={getStatusClass(
                      ticket.status
                    )}
                  >
                    {ticket.status ||
                      "Open"}
                  </b>

                </div>
              )
            )}

          </div>
        )}

      </div>
    </>
  );

  const renderTickets = () => (
    <>
      <div className="page-heading">

        <div>
          <h1>Support Tickets</h1>

          <p>
            View and manage employee support
            requests
          </p>
        </div>

      </div>

      <div className="glass-card">

        {tickets.length === 0 ? (
          <div className="empty-state">

            <div>▱</div>

            <h2>No tickets found</h2>

            <p>
              No employee tickets are currently
              available.
            </p>

          </div>
        ) : (
          <div className="table-wrapper">

            <table className="admin-table">

              <thead>
                <tr>
                  <th>ID</th>
                  <th>Employee ID</th>
                  <th>Title</th>
                  <th>Description</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Chat</th>
                </tr>
              </thead>

              <tbody>

                {tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                  >

                    <td>
                      <strong>
                        #{ticket.id}
                      </strong>
                    </td>

                    <td>
                      {ticket.employee_id}
                    </td>

                    <td>
                      {ticket.title}
                      <br />
                      <EscalationBadge ticket={ticket} />
                    </td>

                    <td>
                      <span className="description-cell">
                        {ticket.description}
                      </span>
                    </td>

                    <td>
                      <b
                        className={getPriorityClass(
                          ticket.priority
                        )}
                      >
                        {ticket.priority ||
                          "Medium"}
                      </b>
                    </td>

                    <td>
                      <select
                        value={ticket.status || "Open"}
                        onChange={(e) =>
                          updateTicketStatus(
                            ticket.id,
                            e.target.value
                          )
                        }
                        style={{
                          padding: "7px 10px",
                          border: "1px solid #d9dbe0",
                          borderRadius: "8px",
                          background: "#151e2b",
                          fontSize: "12px",
                          cursor: "pointer",
                          outline: "none",
                        }}
                      >
                        <option value="Open">
                          Open
                        </option>
                        <option value="In Progress">
                          In Progress
                        </option>
                        <option value="Resolved">
                          Resolved
                        </option>
                        <option value="Closed">
                          Closed
                        </option>
                      </select>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="table-action activate"
                        onClick={() =>
                          openTicketChat(
                            ticket
                          )
                        }
                      >
                        Open Chat
                      </button>
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>
        )}

      </div>
    </>
  );

  const renderChat = () => (
    <>
      <div className="page-heading">

        <div>
          <h1>Ticket Chat</h1>

          <p>
            Communicate directly with the
            employee
          </p>
        </div>

        <button
          className="view-all"
          onClick={() => {
            setSelectedTicket(null);
            setMessages([]);
            setActiveSection("tickets");
          }}
        >
          ← Back to Tickets
        </button>

      </div>

      {selectedTicket && (
        <div className="glass-card">

          <div
            style={{
              paddingBottom: "18px",
              borderBottom:
                "1px solid #29364a",
              marginBottom: "18px",
            }}
          >

            <div
              style={{
                display: "flex",
                justifyContent:
                  "space-between",
                alignItems: "flex-start",
                gap: "20px",
              }}
            >

              <div>

                <h2
                  style={{
                    color: "#f4f7fb",
                    fontSize: "20px",
                    marginBottom: "7px",
                  }}
                >
                  #{selectedTicket.id}{" "}
                  {selectedTicket.title}
                </h2>

                <p
                  style={{
                    color: "#9aa7b8",
                    fontSize: "12px",
                    lineHeight: "1.6",
                  }}
                >
                  {selectedTicket.description}
                </p>

              </div>

              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexShrink: 0,
                }}
              >

                <b
                  className={getPriorityClass(
                    selectedTicket.priority
                  )}
                >
                  {selectedTicket.priority ||
                    "Medium"}
                </b>

                <b
                  className={getStatusClass(
                    selectedTicket.status
                  )}
                >
                  {selectedTicket.status ||
                    "Open"}
                </b>

              </div>

            </div>

          </div>

          <div
            style={{
              minHeight: "380px",
              maxHeight: "500px",
              overflowY: "auto",
              padding: "10px 5px",
              background: "#080c13",
              borderRadius: "12px",
            }}
          >

            {messages.length === 0 ? (
              <div
                style={{
                  height: "350px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "column",
                  color: "#9aa7b8",
                }}
              >

                <div
                  style={{
                    fontSize: "38px",
                    color: "#d4ff24",
                    marginBottom: "12px",
                  }}
                >
                  💬
                </div>

                <strong>
                  No messages yet
                </strong>

                <span
                  style={{
                    marginTop: "6px",
                    fontSize: "12px",
                  }}
                >
                  Start the conversation
                  with the employee.
                </span>

              </div>
            ) : (
              messages.map((msg) => {

                const currentUserId =
                  Number(
                    localStorage.getItem(
                      "user_id"
                    )
                  );

                const isMine =
                  Number(msg.user_id) ===
                  currentUserId;

                return (
                  <div
                    key={msg.id}
                    style={{
                      display: "flex",
                      justifyContent:
                        isMine
                          ? "flex-end"
                          : "flex-start",
                      marginBottom: "14px",
                      padding: "0 12px",
                    }}
                  >

                    <div
                      style={{
                        maxWidth: "70%",
                        padding: "11px 15px",
                        borderRadius:
                          isMine
                            ? "16px 16px 4px 16px"
                            : "16px 16px 16px 4px",
                        background:
                          isMine
                            ? "linear-gradient(135deg, #1558c9, #2878f0)"
                            : "#151e2b",
                        color:
                          isMine
                            ? "#ffffff"
                            : "#f4f7fb",
                        boxShadow:
                          "0 3px 10px rgba(25,27,35,0.06)",
                      }}
                    >

                      <div
                        style={{
                          fontSize: "10px",
                          opacity: 0.7,
                          marginBottom: "5px",
                        }}
                      >
                        {isMine
                          ? "You"
                          : msg.sender_name}
                      </div>

                      {msg.content && (
                        <div
                          style={{
                            fontSize: "13px",
                            lineHeight: "1.5",
                            marginBottom:
                              msg.attachment_url
                                ? "10px"
                                : "0",
                          }}
                        >
                          {msg.content}
                        </div>
                      )}

                      {msg.attachment_url &&
                        msg.attachment_type ===
                          "image" && (
                          <img
                            src={getFileUrl(
                              msg.attachment_url
                            )}
                            alt="Chat attachment"
                            onClick={() =>
                              openImageViewer(
                                getFileUrl(
                                  msg.attachment_url
                                )
                              )
                            }
                            title="Click to view full screen"
                            style={{
                              display: "block",
                              maxWidth: "280px",
                              maxHeight: "280px",
                              borderRadius: "10px",
                              objectFit:
                                "contain",
                              cursor: "zoom-in",
                            }}
                          />
                        )}

                      {msg.attachment_url &&
                        msg.attachment_type ===
                          "video" && (
                          <video
                            src={getFileUrl(
                              msg.attachment_url
                            )}
                            controls
                            style={{
                              display: "block",
                              maxWidth: "320px",
                              maxHeight: "300px",
                              borderRadius: "10px",
                            }}
                          />
                        )}

                    </div>

                  </div>
                );
              })
            )}

          </div>

          {attachment && (
            <div
              style={{
                marginTop: "12px",
                padding: "12px",
                border:
                  "1px solid #29364a",
                borderRadius: "10px",
                background: "#0d121c",
                position: "relative",
              }}
            >

              <button
                type="button"
                onClick={removeAttachment}
                style={{
                  position: "absolute",
                  right: "8px",
                  top: "8px",
                  width: "25px",
                  height: "25px",
                  border: "none",
                  borderRadius: "50%",
                  background: "#29364a",
                  color: "#f4f7fb",
                  cursor: "pointer",
                  fontSize: "16px",
                }}
              >
                ×
              </button>

              {attachment.type.startsWith(
                "image/"
              ) ? (
                <img
                  src={attachmentPreview}
                  alt="Attachment preview"
                  style={{
                    maxWidth: "180px",
                    maxHeight: "140px",
                    borderRadius: "8px",
                  }}
                />
              ) : (
                <video
                  src={attachmentPreview}
                  controls
                  style={{
                    maxWidth: "220px",
                    maxHeight: "140px",
                    borderRadius: "8px",
                  }}
                />
              )}

              <p
                style={{
                  marginTop: "6px",
                  fontSize: "11px",
                  color: "#9aa7b8",
                }}
              >
                {attachment.name}
              </p>

            </div>
          )}

          <form
            onSubmit={sendMessage}
            style={{
              display: "flex",
              gap: "10px",
              marginTop: "18px",
              alignItems: "center",
            }}
          >

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleAttachmentChange}
              style={{
                display: "none",
              }}
            />

            <button
              type="button"
              onClick={() =>
                fileInputRef.current?.click()
              }
              title="Attach image or video"
              style={{
                width: "45px",
                height: "45px",
                flexShrink: 0,
                border:
                  "1px solid #29364a",
                borderRadius: "50%",
                background: "#151e2b",
                color: "#d4ff24",
                fontSize: "20px",
                cursor: "pointer",
              }}
            >
              📎
            </button>

            <input
              type="text"
              value={newMessage}
              onChange={(e) =>
                setNewMessage(
                  e.target.value
                )
              }
              placeholder="Type a message..."
              style={{
                flex: 1,
                padding: "13px 15px",
                border:
                  "1px solid #29364a",
                borderRadius: "24px",
                outline: "none",
                fontSize: "13px",
                background: "#0d121c",
                color: "#f4f7fb",
              }}
            />

            <button
              type="submit"
              style={{
                padding: "0 23px",
                height: "45px",
                border: "none",
                borderRadius: "24px",
                background:
                  "linear-gradient(135deg, #1558c9, #2878f0)",
                color: "#ffffff",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              Send
            </button>

          </form>

        </div>
      )}
    </>
  );

  const renderContent = () => {
    if (activeSection === "tickets") {
      return renderTickets();
    }

    if (activeSection === "chat") {
      return renderChat();
    }

    if (activeSection === "team-chat") {
      return renderTeamChat();
    }

    return renderDashboard();
  };

  return (
    <div className="admin-layout">

      <aside className="sidebar">

        <div className="sidebar-brand">

          <div className="brand-mark">
            R
          </div>

          <div>
            <h1>Ressolve</h1>
            <span>Support Staff Portal</span>
          </div>

        </div>

        <nav className="sidebar-nav">

          <button
            className={
              activeSection === "dashboard"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() =>
              setActiveSection(
                "dashboard"
              )
            }
          >
            <span className="nav-icon">
              ▦
            </span>

            Dashboard
          </button>

          <button
            className={
              activeSection === "tickets" ||
              activeSection === "chat"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => {
              setSelectedTicket(null);
              setMessages([]);
              setActiveSection("tickets");
            }}
          >
            <span className="nav-icon">
              ▱
            </span>

            Support Tickets
          </button>

          <button
            className={
              activeSection === "team-chat"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => {
              setSelectedTicket(null);
              setActiveSection("team-chat");
              fetchManagers();
            }}
          >
            <span className="nav-icon">
              💬
            </span>

            Team Chat
          </button>

        </nav>

        <div className="sidebar-footer">

          <div className="sidebar-divider"></div>

          <button
            className="logout-button"
            onClick={handleLogout}
          >
            <span className="nav-icon">
              ↪
            </span>

            Logout
          </button>

          <p className="sidebar-slogan">
            Resolve Today
            <br />
            for a Better Tomorrow
          </p>

        </div>

      </aside>

      <main className="admin-main">

        <header className="topbar">

          <div className="search-box">

            <span>⌕</span>

            <input
              type="text"
              placeholder="Search support tickets..."
            />

          </div>

          <div className="topbar-right">

            <div
              style={{
                position: "relative",
                marginRight: "16px",
              }}
            >
              <button
                type="button"
                onClick={() =>
                  setShowNotifications((current) => !current)
                }
                title="Notifications"
                style={{
                  position: "relative",
                  width: "42px",
                  height: "42px",
                  border: "1px solid #e2e3e8",
                  borderRadius: "50%",
                  background: "#ffffff",
                  cursor: "pointer",
                  fontSize: "20px",
                }}
              >
                ✉

                {unreadCount > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: "-3px",
                      right: "-3px",
                      minWidth: "19px",
                      height: "19px",
                      padding: "0 5px",
                      borderRadius: "20px",
                      background: "#d12d91",
                      color: "#ffffff",
                      fontSize: "10px",
                      fontWeight: "700",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "2px solid #ffffff",
                    }}
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div
                  style={{
                    position: "absolute",
                    top: "52px",
                    right: 0,
                    width: "340px",
                    maxHeight: "420px",
                    overflowY: "auto",
                    background: "#ffffff",
                    border: "1px solid #e5e6eb",
                    borderRadius: "14px",
                    boxShadow: "0 15px 35px rgba(25,27,35,0.15)",
                    zIndex: 5000,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "15px 16px",
                      borderBottom: "1px solid #eeeef2",
                    }}
                  >
                    <strong
                      style={{
                        color: "#151822",
                        fontSize: "14px",
                      }}
                    >
                      Notifications
                    </strong>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsAsRead}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#c21b80",
                          fontSize: "11px",
                          fontWeight: "600",
                          cursor: "pointer",
                        }}
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <div
                      style={{
                        padding: "35px 20px",
                        textAlign: "center",
                        color: "#898c95",
                        fontSize: "12px",
                      }}
                    >
                      <div style={{ fontSize: "28px", marginBottom: "8px" }}>🔔</div>
                      No notifications yet
                    </div>
                  ) : (
                    notifications.map((notification) => {
                      const isEscalationNotification = (notification.notification_type || "").startsWith("ticket_escalated_");
                      return (
                      <div
                        key={notification.id}
                        onClick={() =>
                          handleNotificationClick(notification)
                        }
                        style={{
                          padding: "13px 16px",
                          borderBottom: "1px solid #f0f0f3",
                          background: notification.is_read
                            ? "#ffffff"
                            : isEscalationNotification ? "#fff7ed" : "#fff5fb",
                          cursor: "pointer",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "10px",
                            alignItems: "flex-start",
                          }}
                        >
                          <strong
                            style={{
                              color: "#252833",
                              fontSize: "12px",
                            }}
                          >
                            {isEscalationNotification ? "⚠ " : ""}{notification.title}
                          </strong>

                          {!notification.is_read && (
                            <span
                              style={{
                                width: "7px",
                                height: "7px",
                                borderRadius: "50%",
                                background: "#d12d91",
                                flexShrink: 0,
                                marginTop: "4px",
                              }}
                            ></span>
                          )}
                        </div>

                        <p
                          style={{
                            margin: "5px 0 0",
                            color: "#70737d",
                            fontSize: "11px",
                            lineHeight: "1.5",
                          }}
                        >
                          {notification.message}
                        </p>
                      </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="profile">

              <div className="profile-avatar">
                S
              </div>

             <div className="profile-info">
  <strong>
    {localStorage.getItem("name") || "Support Staff"}
  </strong>

  <span>
    {localStorage.getItem("professional_role") ||
      "Professional Role not assigned"}
  </span>
</div>

            </div>

          </div>

        </header>

        {message && (
          <div className="alert-message">

            <span>✓</span>

            {message}

            <button
              onClick={() =>
                setMessage("")
              }
            >
              ×
            </button>

          </div>
        )}

        <div className="content-area">
          {renderContent()}
        </div>

      </main>

      {/* FULL-SCREEN IMAGE VIEWER */}

      {zoomedImage && (
        <div
          onClick={closeImageViewer}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background:
              "rgba(0, 0, 0, 0.92)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >

          <button
            type="button"
            onClick={closeImageViewer}
            style={{
              position: "absolute",
              top: "20px",
              right: "25px",
              zIndex: 10001,
              width: "45px",
              height: "45px",
              border: "none",
              borderRadius: "50%",
              background:
                "rgba(255,255,255,0.15)",
              color: "#ffffff",
              fontSize: "28px",
              cursor: "pointer",
            }}
          >
            ×
          </button>

          <div
            onClick={(e) =>
              e.stopPropagation()
            }
            style={{
              position: "absolute",
              bottom: "25px",
              left: "50%",
              transform:
                "translateX(-50%)",
              zIndex: 10001,
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 12px",
              borderRadius: "30px",
              background:
                "rgba(255,255,255,0.15)",
              backdropFilter:
                "blur(8px)",
            }}
          >

            <button
              type="button"
              onClick={zoomOut}
              style={{
                width: "40px",
                height: "40px",
                border: "none",
                borderRadius: "50%",
                background: "#ffffff",
                color: "#222222",
                fontSize: "22px",
                cursor: "pointer",
              }}
            >
              −
            </button>

            <button
              type="button"
              onClick={resetZoom}
              style={{
                minWidth: "70px",
                height: "40px",
                padding: "0 12px",
                border: "none",
                borderRadius: "20px",
                background: "#ffffff",
                color: "#222222",
                fontSize: "12px",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              {Math.round(
                imageZoom * 100
              )}
              %
            </button>

            <button
              type="button"
              onClick={zoomIn}
              style={{
                width: "40px",
                height: "40px",
                border: "none",
                borderRadius: "50%",
                background: "#ffffff",
                color: "#222222",
                fontSize: "22px",
                cursor: "pointer",
              }}
            >
              +
            </button>

          </div>

          <div
            onClick={(e) =>
              e.stopPropagation()
            }
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "auto",
              padding:
                "80px 40px",
              boxSizing: "border-box",
            }}
          >

            <img
              src={zoomedImage}
              alt="Full screen attachment"
              onWheel={(e) => {
                e.preventDefault();

                if (e.deltaY < 0) {
                  setImageZoom(
                    (currentZoom) =>
                      Math.min(
                        currentZoom + 0.15,
                        4
                      )
                  );
                } else {
                  setImageZoom(
                    (currentZoom) =>
                      Math.max(
                        currentZoom - 0.15,
                        0.5
                      )
                  );
                }
              }}
              onDoubleClick={() => {
                if (imageZoom === 1) {
                  setImageZoom(2);
                } else {
                  setImageZoom(1);
                }
              }}
              style={{
                maxWidth:
                  imageZoom === 1
                    ? "90%"
                    : "none",
                maxHeight:
                  imageZoom === 1
                    ? "85%"
                    : "none",
                width:
                  imageZoom === 1
                    ? "auto"
                    : `${imageZoom * 100}%`,
                height: "auto",
                objectFit: "contain",
                borderRadius: "8px",
                transition:
                  "width 0.15s ease",
                cursor:
                  imageZoom > 1
                    ? "zoom-out"
                    : "zoom-in",
              }}
            />

          </div>

        </div>
      )}

    </div>
  );
}

export default SupportDashboard;