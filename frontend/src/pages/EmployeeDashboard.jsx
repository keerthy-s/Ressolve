import { useEffect, useRef, useState } from "react";
import axios from "axios";

function EmployeeDashboard({ onLogout }) {
  const [tickets, setTickets] = useState([]);
  const [activeSection, setActiveSection] = useState("dashboard");

  const [selectedTicket, setSelectedTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState("");

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  const fileInputRef = useRef(null);

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    localStorage.removeItem("user_id");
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
        unreadResponse.data.unread_count
      );
    } catch (error) {
      console.error("Unable to load notifications:", error);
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
      console.error(error);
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
      console.error(error);
    }
  };

  const handleNotificationClick = async (notification) => {
    try {
      // Close the notification panel immediately.
      setShowNotifications(false);

      // Mark it as read without blocking the ticket opening.
      if (!notification.is_read) {
        try {
          await axios.put(
            `http://127.0.0.1:8000/notifications/${notification.id}/read`,
            {},
            {
              headers: getHeaders(),
            }
          );
        } catch (readError) {
          console.error("Unable to mark notification as read:", readError);
        }
      }

      // Look for the ticket number in BOTH title and message.
      // Example:
      // "Ticket Status Updated"
      // "Ticket #4 status changed to In Progress"
      const notificationText = [
        notification.title || "",
        notification.message || "",
      ].join(" ");

      const ticketIdMatch = notificationText.match(
        /ticket\s*#\s*(\d+)/i
      );

      if (!ticketIdMatch) {
        console.log("No ticket ID found in notification:", notification);
        return;
      }

      const ticketId = Number(ticketIdMatch[1]);

      // Always refresh the employee's tickets so we use the latest data.
      const response = await axios.get(
        "http://127.0.0.1:8000/tickets/",
        {
          headers: getHeaders(),
        }
      );

      const latestTickets = response.data;
      setTickets(latestTickets);

      const ticket = latestTickets.find(
        (item) => Number(item.id) === ticketId
      );

      if (!ticket) {
        setMessage(`Ticket #${ticketId} was not found.`);
        console.error(
          `Ticket #${ticketId} was not found in /tickets/ response.`,
          latestTickets
        );
        return;
      }

      // Open the exact ticket.
      setSelectedTicket(ticket);
      setActiveSection("chat");
      setMessages([]);
      setNewMessage("");
      setAttachment(null);
      setAttachmentPreview(null);
      setMessage("");

      // Load the ticket chat.
      try {
        const messagesResponse = await axios.get(
          `http://127.0.0.1:8000/tickets/${ticket.id}/messages`,
          {
            headers: getHeaders(),
          }
        );

        setMessages(messagesResponse.data);
      } catch (messageError) {
        console.error(
          "Ticket opened, but messages could not be loaded:",
          messageError
        );

        setMessage(
          messageError.response?.data?.detail ||
            "Ticket opened, but messages could not be loaded."
        );
      }
    } catch (error) {
      console.error(
        "Unable to open notification:",
        error
      );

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

  const handleAttachmentChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    if (
      !file.type.startsWith("image/") &&
      !file.type.startsWith("video/")
    ) {
      setMessage("Only image and video files are allowed.");
      e.target.value = "";
      return;
    }

    setAttachment(file);
    setMessage("");

    const previewUrl = URL.createObjectURL(file);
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
            "Content-Type": "multipart/form-data",
          },
        }
      );

      setNewMessage("");
      removeAttachment();

      await fetchMessages(selectedTicket.id);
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

    const notificationInterval =
      setInterval(fetchNotifications, 10000);

    return () => {
      clearInterval(notificationInterval);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (attachmentPreview) {
        URL.revokeObjectURL(attachmentPreview);
      }
    };
  }, [attachmentPreview]);

  const createTicket = async (e) => {
    e.preventDefault();
    setMessage("");

    try {
      await axios.post(
        "http://127.0.0.1:8000/tickets/",
        {
          title: title,
          description: description,
        },
        {
          headers: getHeaders(),
        }
      );

      setTitle("");
      setDescription("");

      setMessage("Ticket created successfully.");

      await fetchTickets();
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to create ticket."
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

  const renderDashboard = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Employee Dashboard</h1>
          <p>
            Create and track your support tickets
          </p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">▱</div>

          <div className="stat-content">
            <span>My Tickets</span>
            <strong>{tickets.length}</strong>
            <small>Total submitted</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">●</div>

          <div className="stat-content">
            <span>Open</span>
            <strong>
              {
                tickets.filter(
                  (ticket) =>
                    !ticket.status ||
                    ticket.status === "Open"
                ).length
              }
            </strong>
            <small>Awaiting support</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">◷</div>

          <div className="stat-content">
            <span>In Progress</span>
            <strong>
              {
                tickets.filter(
                  (ticket) =>
                    ticket.status === "In Progress"
                ).length
              }
            </strong>
            <small>Being handled</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">✓</div>

          <div className="stat-content">
            <span>Resolved</span>
            <strong>
              {
                tickets.filter(
                  (ticket) =>
                    ticket.status === "Resolved" ||
                    ticket.status === "Closed"
                ).length
              }
            </strong>
            <small>Completed tickets</small>
          </div>
        </div>
      </div>

      <div className="dashboard-columns">
        <div className="glass-card">
          <div className="card-heading">
            <h2>Create Ticket</h2>
            <p>
              Submit a new support request
            </p>
          </div>

          <form onSubmit={createTicket}>
            <label>Title</label>

            <input
              type="text"
              value={title}
              onChange={(e) =>
                setTitle(e.target.value)
              }
              placeholder="Enter ticket title"
              required
              style={{
                width: "100%",
                padding: "12px",
                margin: "10px 0 18px",
                border: "1px solid #d9dbe0",
                borderRadius: "8px",
                outline: "none",
              }}
            />

            <label>Description</label>

            <textarea
              value={description}
              onChange={(e) =>
                setDescription(e.target.value)
              }
              placeholder="Describe your issue"
              required
              rows="6"
              style={{
                width: "100%",
                padding: "12px",
                margin: "10px 0 18px",
                border: "1px solid #d9dbe0",
                borderRadius: "8px",
                resize: "vertical",
                outline: "none",
              }}
            />

            <button
              type="submit"
              style={{
                padding: "12px 22px",
                border: "none",
                borderRadius: "8px",
                background:
                  "linear-gradient(135deg, #b91978, #df2c96)",
                color: "white",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              Create Ticket
            </button>
          </form>
        </div>

        <div className="glass-card">
          <div className="card-heading">
            <h2>Recent Tickets</h2>
            <p>
              Click a ticket to open its chat
            </p>
          </div>

          {tickets.length === 0 ? (
            <div className="empty-mini">
              No tickets created yet.
            </div>
          ) : (
            <div className="recent-users">
              {tickets.slice(0, 5).map((ticket) => (
                <div
                  className="recent-user"
                  key={ticket.id}
                  onClick={() =>
                    openTicketChat(ticket)
                  }
                  style={{
                    cursor: "pointer",
                    padding: "8px 0",
                  }}
                >
                  <div className="user-avatar">
                    {ticket.id}
                  </div>

                  <div className="user-details">
                    <strong>
                      {ticket.title}
                    </strong>

                    <span>
                      Ticket #{ticket.id}
                    </span>
                  </div>

                  <b
                    className={getStatusClass(
                      ticket.status
                    )}
                  >
                    {ticket.status || "Open"}
                  </b>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const renderTickets = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>My Tickets</h1>
          <p>
            View and chat about your support tickets
          </p>
        </div>
      </div>

      <div className="glass-card">
        {tickets.length === 0 ? (
          <div className="empty-state">
            <div>▱</div>

            <h2>No tickets found</h2>

            <p>
              You have not created any tickets yet.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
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
                    onClick={() =>
                      openTicketChat(ticket)
                    }
                    style={{
                      cursor: "pointer",
                    }}
                  >
                    <td>
                      <strong>
                        #{ticket.id}
                      </strong>
                    </td>

                    <td>
                      {ticket.title}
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
                      <b
                        className={getStatusClass(
                          ticket.status
                        )}
                      >
                        {ticket.status ||
                          "Open"}
                      </b>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="table-action activate"
                        onClick={(e) => {
                          e.stopPropagation();
                          openTicketChat(ticket);
                        }}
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
            Communicate with the support team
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
          ← Back to My Tickets
        </button>
      </div>

      {selectedTicket && (
        <div className="glass-card">
          <div
            style={{
              paddingBottom: "18px",
              borderBottom: "1px solid #29364a",
              marginBottom: "18px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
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
                  Start the conversation with support.
                </span>
              </div>
            ) : (
              messages.map((msg) => {
                const currentUserId = Number(
                  localStorage.getItem("user_id")
                );

                const isMine =
                  msg.user_id === currentUserId;

                return (
                  <div
                    key={msg.id}
                    style={{
                      display: "flex",
                      justifyContent: isMine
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
                        borderRadius: isMine
                          ? "16px 16px 4px 16px"
                          : "16px 16px 16px 4px",
                        background: isMine
                          ? "linear-gradient(135deg, #1558c9, #2878f0)"
                          : "#151e2b",
                        color: isMine
                          ? "#ffffff"
                          : "#f4f7fb",
                        boxShadow:
                          "0 3px 10px rgba(0,0,0,0.25)",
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
                            style={{
                              display: "block",
                              maxWidth: "280px",
                              maxHeight: "280px",
                              borderRadius: "10px",
                              objectFit: "contain",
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
                border: "1px solid #29364a",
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
                border: "1px solid #29364a",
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
                setNewMessage(e.target.value)
              }
              placeholder="Type a message..."
              style={{
                flex: 1,
                padding: "13px 15px",
                border: "1px solid #29364a",
                borderRadius: "24px",
                outline: "none",
                background: "#0d121c",
                color: "#f4f7fb",
                fontSize: "13px",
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
            <span>Employee Portal</span>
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
              setActiveSection("dashboard")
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

            My Tickets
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
              placeholder="Search your tickets..."
            />
          </div>

          <div className="topbar-right">

            <div
              style={{
                position: "relative",
                marginRight: "18px",
              }}
            >
              <button
                type="button"
                onClick={() =>
                  setShowNotifications(
                    !showNotifications
                  )
                }
                title="Notifications"
                style={{
                  width: "42px",
                  height: "42px",
                  border: "1px solid #e2e3e8",
                  borderRadius: "50%",
                  background: "#ffffff",
                  cursor: "pointer",
                  fontSize: "20px",
                  position: "relative",
                }}
              >
                ✉

                {unreadCount > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: "-4px",
                      right: "-4px",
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
                    }}
                  >
                    {unreadCount > 99
                      ? "99+"
                      : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div
                  style={{
                    position: "absolute",
                    top: "52px",
                    right: "0",
                    width: "340px",
                    maxHeight: "420px",
                    overflowY: "auto",
                    background: "#ffffff",
                    border: "1px solid #e5e6eb",
                    borderRadius: "14px",
                    boxShadow:
                      "0 15px 40px rgba(20,22,30,0.15)",
                    zIndex: 5000,
                  }}
                >
                  <div
                    style={{
                      padding: "15px 17px",
                      borderBottom:
                        "1px solid #eeeeee",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <strong
                      style={{
                        fontSize: "14px",
                        color: "#171923",
                      }}
                    >
                      Notifications
                    </strong>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={
                          markAllNotificationsAsRead
                        }
                        style={{
                          border: "none",
                          background: "none",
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
                        color: "#8a8d96",
                        fontSize: "12px",
                      }}
                    >
                      No notifications
                    </div>
                  ) : (
                    notifications.map(
                      (notification) => (
                        <div
                          key={notification.id}
                          onClick={() =>
                            handleNotificationClick(
                              notification
                            )
                          }
                          style={{
                            padding: "14px 17px",
                            borderBottom:
                              "1px solid #f0f0f2",
                            background:
                              notification.is_read
                                ? "#ffffff"
                                : "#fff5fb",
                            cursor: "pointer",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent:
                                "space-between",
                              gap: "10px",
                            }}
                          >
                            <strong
                              style={{
                                fontSize: "12px",
                                color: "#252832",
                              }}
                            >
                              {notification.title}
                            </strong>

                            {!notification.is_read && (
                              <span
                                style={{
                                  width: "7px",
                                  height: "7px",
                                  borderRadius: "50%",
                                  background:
                                    "#d12d91",
                                  marginTop: "4px",
                                  flexShrink: 0,
                                }}
                              />
                            )}
                          </div>

                          <p
                            style={{
                              margin:
                                "6px 0 0",
                              fontSize: "11px",
                              lineHeight: "1.5",
                              color: "#777b85",
                            }}
                          >
                            {notification.message}
                          </p>
                        </div>
                      )
                    )
                  )}
                </div>
              )}
            </div>

            <div className="profile">

              <div className="profile-avatar">
                E
              </div>

              <div className="profile-info">
  <strong>
    {localStorage.getItem("name") || "Employee"}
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
              onClick={() => setMessage("")}
            >
              ×
            </button>
          </div>
        )}

        <div className="content-area">
          {renderContent()}
        </div>

      </main>
    </div>
  );
}

export default EmployeeDashboard;