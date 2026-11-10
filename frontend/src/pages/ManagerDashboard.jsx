import { useEffect, useRef, useState } from "react";
import axios from "axios";
import ManagementGroupChat from "../ManagementGroupChat";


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

function ManagerDashboard({ onLogout }) {
  const [tickets, setTickets] = useState([]);
  const [archivedTickets, setArchivedTickets] = useState([]);
  const [team, setTeam] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [activeSection, setActiveSection] = useState("dashboard");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [messages, setMessages] = useState([]);

  const [selectedTeamMember, setSelectedTeamMember] = useState(null);
  const [directMessages, setDirectMessages] = useState([]);
  const [directMessageText, setDirectMessageText] = useState("");

  const [newMessage, setNewMessage] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [message, setMessage] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);

  const [zoomedImage, setZoomedImage] = useState(null);
  const [archiveAction, setArchiveAction] = useState(null);
  const [archiveActionLoading, setArchiveActionLoading] = useState(false);

  const fileInputRef = useRef(null);

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

  const currentRole = (localStorage.getItem("role") || "").toLowerCase();
  const canManageArchive = currentRole === "manager" || currentRole === "admin";

  // -------------------------------------------------
  // LOGOUT
  // -------------------------------------------------

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    localStorage.removeItem("user_id");
    localStorage.removeItem("username");
    localStorage.removeItem("name");
    localStorage.removeItem("professional_role_id");
    localStorage.removeItem("professional_role");

    onLogout();
  };

  // -------------------------------------------------
  // FETCH TICKETS
  // -------------------------------------------------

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

  // -------------------------------------------------
  // ARCHIVE TICKETS
  // -------------------------------------------------

  const fetchArchivedTickets = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/tickets/archived",
        {
          headers: getHeaders(),
        }
      );

      setArchivedTickets(response.data);
    } catch (error) {
      console.error("Unable to load archived tickets:", error);
      setMessage(
        error.response?.data?.detail ||
          "Unable to load archived tickets."
      );
    }
  };

  const archiveTicket = (ticket) => {
    if (!canManageArchive) {
      setMessage("Only Managers and Admins can archive tickets.");
      return;
    }

    if (!["Resolved", "Closed"].includes(ticket.status)) {
      setMessage("Only resolved or closed tickets can be archived.");
      return;
    }

    setArchiveAction({ type: "archive", ticket });
  };

  const restoreTicket = (ticket) => {
    if (!canManageArchive) {
      setMessage("Only Managers and Admins can restore tickets.");
      return;
    }

    setArchiveAction({ type: "restore", ticket });
  };

  const closeArchiveModal = () => {
    if (archiveActionLoading) return;
    setArchiveAction(null);
  };

  const confirmArchiveAction = async () => {
    if (!archiveAction || archiveActionLoading) return;

    if (!canManageArchive) {
      setArchiveAction(null);
      setMessage("Only Managers and Admins can manage archived tickets.");
      return;
    }

    const { type, ticket } = archiveAction;
    const isArchiving = type === "archive";
    setArchiveActionLoading(true);

    try {
      await axios.put(
        `http://127.0.0.1:8000/tickets/${ticket.id}/${isArchiving ? "archive" : "restore"}`,
        {},
        { headers: getHeaders() }
      );

      setArchiveAction(null);
      setMessage(
        isArchiving
          ? `Ticket #${ticket.id} archived successfully.`
          : `Ticket #${ticket.id} restored successfully.`
      );

      await fetchTickets();
      await fetchArchivedTickets();
      await fetchNotifications();
    } catch (error) {
      console.error(
        isArchiving ? "Unable to archive ticket:" : "Unable to restore ticket:",
        error
      );
      setArchiveAction(null);
      setMessage(
        error.response?.data?.detail ||
          (isArchiving
            ? "Unable to archive this ticket."
            : "Unable to restore this ticket.")
      );
    } finally {
      setArchiveActionLoading(false);
    }
  };

  // -------------------------------------------------
  // FETCH TEAM
  // -------------------------------------------------

  const fetchTeam = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/users/support-team",
        {
          headers: getHeaders(),
        }
      );

      setTeam(response.data);
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to load support team."
      );
    }
  };

  // -------------------------------------------------
  // ASSIGN / REASSIGN TICKET

  const assignTicket = async (ticketId, supportStaffId) => {
    if (!supportStaffId) return;

    try {
      await axios.put(
        `http://127.0.0.1:8000/tickets/${ticketId}/assign`,
        null,
        {
          params: {
            support_staff_id: Number(supportStaffId),
          },
          headers: getHeaders(),
        }
      );

      setMessage("Ticket assigned successfully.");
      await fetchTickets();
      await fetchNotifications();
    } catch (error) {
      console.error(error);
      setMessage(
        error.response?.data?.detail ||
          "Unable to assign ticket."
      );
    }
  };

  // FETCH NOTIFICATIONS
  // -------------------------------------------------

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
      console.error(
        "Unable to load notifications:",
        error
      );
    }
  };

  // -------------------------------------------------
  // MARK NOTIFICATION AS READ
  // -------------------------------------------------

  const markNotificationAsRead = async (
    notificationId
  ) => {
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

  // -------------------------------------------------
  // MARK ALL NOTIFICATIONS AS READ
  // -------------------------------------------------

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

  // -------------------------------------------------
  // FETCH MESSAGES
  // -------------------------------------------------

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

  // -------------------------------------------------
  // OPEN TICKET CHAT
  // -------------------------------------------------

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
  // ATTACHMENT
  // -------------------------------------------------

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

  // -------------------------------------------------
  // SEND MESSAGE
  // -------------------------------------------------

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
      await fetchNotifications();
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to send message."
      );
    }
  };

  // -------------------------------------------------
  // UPDATE TICKET STATUS
  // -------------------------------------------------

  const updateTicketStatus = async (
    ticketId,
    status
  ) => {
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

      setMessage(
        "Ticket status updated successfully."
      );

      await fetchTickets();

      if (selectedTicket?.id === ticketId) {
        const updatedTicket = tickets.find(
          (ticket) => ticket.id === ticketId
        );

        if (updatedTicket) {
          setSelectedTicket({
            ...updatedTicket,
            status,
          });
        }
      }
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to update ticket status."
      );
    }
  };

  // -------------------------------------------------
  // UPDATE TICKET PRIORITY
  // -------------------------------------------------

  const updateTicketPriority = async (
    ticketId,
    priority
  ) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/tickets/${ticketId}/priority`,
        null,
        {
          params: {
            priority,
          },
          headers: getHeaders(),
        }
      );

      setMessage(
        "Ticket priority updated successfully."
      );

      await fetchTickets();

      if (selectedTicket?.id === ticketId) {
        const updatedTicket = tickets.find(
          (ticket) => ticket.id === ticketId
        );

        if (updatedTicket) {
          setSelectedTicket({
            ...updatedTicket,
            priority,
          });
        }
      }
    } catch (error) {
      console.error(error);

      setMessage(
        error.response?.data?.detail ||
          "Unable to update ticket priority."
      );
    }
  };

  // -------------------------------------------------
  // NOTIFICATION CLICK
  // -------------------------------------------------

  const handleNotificationClick = async (notification) => {
    try {
      if (!notification.is_read) {
        await markNotificationAsRead(notification.id);
      }

      setShowNotifications(false);

      const notificationText = [
        notification.title || "",
        notification.message || "",
      ].join(" ");

      // Ticket notifications, including SLA warnings and breaches,
      // contain a ticket reference such as "Ticket #8".
      const ticketIdMatch = notificationText.match(/ticket\s*#\s*(\d+)/i);

      if (ticketIdMatch) {
        const ticketId = Number(ticketIdMatch[1]);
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
        } else {
          setActiveSection("tickets");
          setMessage(`Ticket #${ticketId} was not found in your ticket list.`);
        }
        return;
      }

      // Keep support for older notifications that identify a ticket by title.
      const titleMatch = notificationText.match(/ticket:\s*(.+)$/i);
      if (titleMatch) {
        const ticketTitle = titleMatch[1].trim().toLowerCase();
        const ticket = tickets.find(
          (item) => (item.title || "").toLowerCase().trim() === ticketTitle
        );
        if (ticket) {
          await openTicketChat(ticket);
        } else {
          setActiveSection("tickets");
        }
      }
    } catch (error) {
      console.error("Unable to open notification:", error);
      setMessage(
        error.response?.data?.detail || "Unable to open notification."
      );
    }
  };

  // -------------------------------------------------
  // INITIAL LOAD
  // -------------------------------------------------

  useEffect(() => {
    fetchTickets();
    fetchTeam();
    fetchNotifications();

    const interval = setInterval(() => {
      fetchNotifications();
      fetchTickets();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  // -------------------------------------------------
  // INITIALS
  // -------------------------------------------------

  const getInitials = (name) => {
    if (!name) return "M";

    return name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  // -------------------------------------------------
  // STATUS CLASS
  // -------------------------------------------------

  const getStatusClass = (status) => {
    switch (status) {
      case "Resolved":
        return "ticket-status resolved";

      case "Closed":
        return "ticket-status closed";

      case "In Progress":
        return "ticket-status progress";

      default:
        return "ticket-status open";
    }
  };

  // -------------------------------------------------
  // PRIORITY CLASS
  // -------------------------------------------------

  const getPriorityClass = (priority) => {
    switch (priority) {
      case "Critical":
        return "priority critical";

      case "High":
        return "priority high";

      case "Low":
        return "priority low";

      default:
        return "priority medium";
    }
  };

  // -------------------------------------------------
  // FILTER TICKETS
  // -------------------------------------------------

  const filteredTickets = tickets.filter(
    (ticket) => {
      const search =
        searchTerm.toLowerCase();

      return (
        String(ticket.id).includes(search) ||
        (ticket.title || "")
          .toLowerCase()
          .includes(search) ||
        (ticket.category || "")
          .toLowerCase()
          .includes(search) ||
        (ticket.status || "Open")
          .toLowerCase()
          .includes(search) ||
        (ticket.priority || "Medium")
          .toLowerCase()
          .includes(search)
      );
    }
  );

  const totalTickets = tickets.length;

  const openTickets = tickets.filter(
    (ticket) =>
      !ticket.status ||
      ticket.status === "Open" ||
      ticket.status === "In Progress"
  ).length;

  const resolvedTickets = tickets.filter(
    (ticket) =>
      ticket.status === "Resolved" ||
      ticket.status === "Closed"
  ).length;

  const criticalTickets = tickets.filter(
    (ticket) =>
      ticket.priority === "Critical"
  ).length;

  // -------------------------------------------------
  // SIDEBAR
  // -------------------------------------------------

  const renderSidebar = () => (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark">R</div>

        <div>
          <h1>Ressolve</h1>
          <span>Manager Panel</span>
        </div>
      </div>

      <nav className="sidebar-nav">

        <button
          className={`nav-item ${
            activeSection === "dashboard"
              ? "active"
              : ""
          }`}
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
          className={`nav-item ${
            activeSection === "tickets"
              ? "active"
              : ""
          }`}
          onClick={() =>
            setActiveSection("tickets")
          }
        >
          <span className="nav-icon">
            ▱
          </span>
          Tickets
        </button>

        {canManageArchive && (
          <button
            className={`nav-item ${
              activeSection === "archive" ? "active" : ""
            }`}
            onClick={async () => {
              setActiveSection("archive");
              await fetchArchivedTickets();
            }}
          >
            <span className="nav-icon">▣</span>
            Archive
          </button>
        )}

        <button
          className={`nav-item ${
            activeSection === "team"
              ? "active"
              : ""
          }`}
          onClick={() =>
            setActiveSection("team")
          }
        >
          <span className="nav-icon">
            ♟
          </span>
          Team
        </button>

        <button
          className={`nav-item ${
            activeSection === "chat"
              ? "active"
              : ""
          }`}
          onClick={() =>
            setActiveSection("chat")
          }
        >
          <span className="nav-icon">
            ✉
          </span>
          Chat
        </button>

        <button
          className={`nav-item ${
            activeSection === "team-chat"
              ? "active"
              : ""
          }`}
          onClick={() =>
            setActiveSection("team-chat")
          }
        >
          <span className="nav-icon">
            💬
          </span>
          Team Chat
        </button>

        <button
          className={`nav-item ${
            activeSection === "management-chat"
              ? "active"
              : ""
          }`}
          onClick={() =>
            setActiveSection("management-chat")
          }
        >
          <span className="nav-icon">
            ✉
          </span>
          Management Chat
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
  );

  // -------------------------------------------------
  // TOPBAR
  // -------------------------------------------------

  const renderTopbar = () => (
    <header className="topbar">

      <div className="search-box">
        <span>⌕</span>

        <input
          type="text"
          placeholder="Search tickets..."
          value={searchTerm}
          onChange={(e) =>
            setSearchTerm(e.target.value)
          }
        />
      </div>

      <div className="topbar-right">

        <div
          style={{
            position: "relative",
          }}
        >
          <button
            className="notification-button"
            onClick={() =>
              setShowNotifications(
                !showNotifications
              )
            }
          >
            ✉

            {unreadCount > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: "-4px",
                  right: "-4px",
                  minWidth: "18px",
                  height: "18px",
                  borderRadius: "50%",
                  background: "#dc2626",
                  color: "white",
                  fontSize: "10px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: "700",
                  padding: "0 4px",
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div
              style={{
                position: "absolute",
                top: "45px",
                right: "0",
                width: "360px",
                maxHeight: "430px",
                overflowY: "auto",
                background: "white",
                borderRadius: "12px",
                boxShadow:
                  "0 10px 30px rgba(0,0,0,0.15)",
                zIndex: 1000,
                padding: "10px",
              }}
            >

              <div
                style={{
                  display: "flex",
                  justifyContent:
                    "space-between",
                  alignItems: "center",
                  padding: "10px",
                }}
              >
                <strong>
                  Notifications
                </strong>

                {unreadCount > 0 && (
                  <button
                    onClick={
                      markAllNotificationsAsRead
                    }
                    style={{
                      border: "none",
                      background: "none",
                      cursor: "pointer",
                      fontSize: "12px",
                    }}
                  >
                    Mark all read
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div
                  style={{
                    padding: "25px",
                    textAlign: "center",
                    color: "#777",
                  }}
                >
                  No notifications
                </div>
              ) : (
                notifications.map(
                  (notification) => {
                    const isEscalationNotification = (notification.notification_type || "").startsWith("ticket_escalated_");
                    return (
                    <button
                      key={notification.id}
                      onClick={() =>
                        handleNotificationClick(
                          notification
                        )
                      }
                      style={{
                        width: "100%",
                        textAlign: "left",
                        border: "none",
                        borderRadius: "8px",
                        padding: "12px",
                        marginBottom: "5px",
                        cursor: "pointer",
                        background:
                          notification.is_read
                            ? "#f8fafc"
                            : isEscalationNotification ? "#fff7ed" : "#eef6ff",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          marginBottom: "4px",
                        }}
                      >
                        {isEscalationNotification ? "⚠ " : ""}{notification.title}
                      </strong>

                      <span
                        style={{
                          fontSize: "13px",
                          color: "#555",
                        }}
                      >
                        {notification.message}
                      </span>
                    </button>
                    );
                  }
                )
              )}
            </div>
          )}
        </div>

        <div className="profile">

          <div className="profile-avatar">
            {getInitials(
              localStorage.getItem("name") ||
                "Manager"
            )}
          </div>

          <div className="profile-info">
            <strong>
              {localStorage.getItem("name") ||
                "Manager"}
            </strong>

            <span>
              {localStorage.getItem(
                "professional_role"
              ) ||
                "Professional Role not assigned"}
            </span>
          </div>

          <span className="profile-arrow">
            ⌄
          </span>

        </div>

      </div>
    </header>
  );

  // -------------------------------------------------
  // DASHBOARD
  // -------------------------------------------------

  const renderDashboard = () => (
    <div className="content-area">

      <div className="page-heading">
        <div>
          <h1>
            Manager Dashboard
          </h1>

          <p>
            Monitor support tickets and team
            workload
          </p>
        </div>

        <div className="date-display">
          <span>▣</span>

          {new Date().toLocaleDateString(
            "en-IN",
            {
              day: "2-digit",
              month: "short",
              year: "numeric",
            }
          )}
        </div>
      </div>

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-icon">
            ▱
          </div>

          <div className="stat-content">
            <span>
              Total Tickets
            </span>

            <strong>
              {totalTickets}
            </strong>

            <small>
              All support tickets
            </small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            ◷
          </div>

          <div className="stat-content">
            <span>
              Open Tickets
            </span>

            <strong>
              {openTickets}
            </strong>

            <small>
              Open or in progress
            </small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            ✓
          </div>

          <div className="stat-content">
            <span>
              Resolved
            </span>

            <strong>
              {resolvedTickets}
            </strong>

            <small>
              Resolved or closed
            </small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            !
          </div>

          <div className="stat-content">
            <span>
              Critical
            </span>

            <strong>
              {criticalTickets}
            </strong>

            <small>
              Needs attention
            </small>
          </div>
        </div>

      </div>

      <div className="glass-card">

        <div className="section-heading">
          <div>
            <h2>
              Ticket Overview
            </h2>

            <p>
              Monitor all support tickets
            </p>
          </div>

          <button
            className="nav-item"
            onClick={() =>
              setActiveSection("tickets")
            }
          >
            View All Tickets
          </button>
        </div>

        {filteredTickets.length === 0 ? (
          <div className="empty-state">
            <div>▱</div>

            <h2>
              No tickets found
            </h2>

            <p>
              There are no tickets matching
              your search.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="admin-table">

              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Employee</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredTickets
                  .slice(0, 8)
                  .map((ticket) => (
                    <tr key={ticket.id}>

                      <td>
                        <strong>
                          #{ticket.id}
                        </strong>

                        <br />

                        <span className="ticket-title">
                          {ticket.title}
                        </span>
                        <br />
                        <EscalationBadge ticket={ticket} />
                      </td>

                      <td>
                        {ticket.employee_id}
                      </td>

                      <td>
                        {ticket.category ||
                          "Not assigned"}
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
                          onClick={() =>
                            openTicketChat(
                              ticket
                            )
                          }
                          style={{
                            border: "none",
                            borderRadius: "7px",
                            padding:
                              "7px 12px",
                            cursor: "pointer",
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
    </div>
  );

  // -------------------------------------------------
  // TICKETS
  // -------------------------------------------------

  const renderTickets = () => (
    <div className="content-area">

      <div className="page-heading">
        <div>
          <h1>
            Tickets
          </h1>

          <p>
            Manage support tickets and conversations
          </p>
        </div>
      </div>

      <div className="glass-card">

        <div className="section-heading">
          <div>
            <h2>
              All Tickets
            </h2>

            <p>
              Manage ticket priority, status
              and chat
            </p>
          </div>
        </div>

        {filteredTickets.length === 0 ? (
          <div className="empty-state">
            <h2>
              No tickets found
            </h2>
          </div>
        ) : (
          <div className="table-wrapper">

            <table className="admin-table">

              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Employee</th>
                  <th>Category</th>
                  <th>Assigned Support</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredTickets.map(
                  (ticket) => (
                    <tr key={ticket.id}>

                      <td>
                        <strong>
                          #{ticket.id}
                        </strong>

                        <br />

                        <span className="ticket-title">
                          {ticket.title}
                        </span>
                        <br />
                        <EscalationBadge ticket={ticket} />
                      </td>

                      <td>
                        {ticket.employee_id}
                      </td>

                      <td>
                        {ticket.category ||
                          "Not assigned"}
                      </td>

                      <td>
                        <select
                          value={
                            ticket.support_staff_id ||
                            ""
                          }
                          onChange={(e) =>
                            assignTicket(
                              ticket.id,
                              e.target.value
                            )
                          }
                          style={{
                            minWidth: "150px",
                          }}
                        >
                          <option value="" disabled>
                            Select Support Staff
                          </option>

                          {team.map((member) => (
                            <option
                              key={member.id}
                              value={member.id}
                            >
                              {member.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td>

                        <select
                          value={
                            ticket.priority ||
                            "Medium"
                          }
                          onChange={(e) =>
                            updateTicketPriority(
                              ticket.id,
                              e.target.value
                            )
                          }
                        >
                          <option>
                            Low
                          </option>

                          <option>
                            Medium
                          </option>

                          <option>
                            High
                          </option>

                          <option>
                            Critical
                          </option>
                        </select>

                      </td>

                      <td>

                        <select
                          value={
                            ticket.status ||
                            "Open"
                          }
                          onChange={(e) =>
                            updateTicketStatus(
                              ticket.id,
                              e.target.value
                            )
                          }
                        >
                          <option>
                            Open
                          </option>

                          <option>
                            In Progress
                          </option>

                          <option>
                            Resolved
                          </option>

                          <option>
                            Closed
                          </option>
                        </select>

                      </td>

                      <td>

                        <button
                          onClick={() =>
                            openTicketChat(
                              ticket
                            )
                          }
                          style={{
                            border: "none",
                            borderRadius: "7px",
                            padding:
                              "7px 12px",
                            cursor: "pointer",
                          }}
                        >
                          Chat
                        </button>

                        {canManageArchive &&
                          ["Resolved", "Closed"].includes(ticket.status) && (
                            <button
                              type="button"
                              onClick={() => archiveTicket(ticket)}
                              style={{
                                marginLeft: "7px",
                                border: "none",
                                borderRadius: "7px",
                                padding: "7px 12px",
                                cursor: "pointer",
                                background: "#fff0d5",
                                color: "#8a4b08",
                                fontWeight: "600",
                              }}
                            >
                              Archive
                            </button>
                          )}

                      </td>

                    </tr>
                  )
                )}

              </tbody>

            </table>

          </div>
        )}

      </div>
    </div>
  );

  // -------------------------------------------------
  // ARCHIVE
  // -------------------------------------------------

  const filteredArchivedTickets = archivedTickets.filter((ticket) => {
    const search = searchTerm.toLowerCase();

    return (
      String(ticket.id).includes(search) ||
      (ticket.title || "").toLowerCase().includes(search) ||
      (ticket.category || "").toLowerCase().includes(search) ||
      (ticket.status || "").toLowerCase().includes(search) ||
      (ticket.priority || "").toLowerCase().includes(search)
    );
  });

  const renderArchive = () => (
    <div className="content-area">
      <div className="page-heading">
        <div>
          <h1>Archived Tickets</h1>
          <p>View and restore resolved or closed tickets.</p>
        </div>

        <button
          type="button"
          onClick={fetchArchivedTickets}
          style={{
            border: "none",
            borderRadius: "8px",
            padding: "10px 15px",
            background: "#0f7a4a",
            color: "#ffffff",
            cursor: "pointer",
            fontWeight: "600",
          }}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="glass-card">
        <div className="section-heading">
          <div>
            <h2>Archive</h2>
            <p>
              {archivedTickets.length} archived ticket
              {archivedTickets.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        {filteredArchivedTickets.length === 0 ? (
          <div className="empty-state">
            <div style={{ fontSize: "35px" }}>▣</div>
            <h2>
              {archivedTickets.length === 0
                ? "Archive is empty"
                : "No archived tickets found"}
            </h2>
            <p>
              Resolved or closed tickets that you archive will appear here.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Employee</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Archived At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredArchivedTickets.map((ticket) => (
                  <tr key={ticket.id}>
                    <td>
                      <strong>#{ticket.id}</strong>
                      <br />
                      <span className="ticket-title">{ticket.title}</span>
                    </td>
                    <td>{ticket.employee_id}</td>
                    <td>{ticket.category || "Not assigned"}</td>
                    <td>
                      <b className={getPriorityClass(ticket.priority)}>
                        {ticket.priority || "Medium"}
                      </b>
                    </td>
                    <td>
                      <b className={getStatusClass(ticket.status)}>
                        {ticket.status || "Closed"}
                      </b>
                    </td>
                    <td>
                      {ticket.archived_at
                        ? new Date(ticket.archived_at).toLocaleString("en-IN")
                        : "—"}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => restoreTicket(ticket)}
                        style={{
                          border: "none",
                          borderRadius: "7px",
                          padding: "8px 12px",
                          cursor: "pointer",
                          background: "#dcfce7",
                          color: "#166534",
                          fontWeight: "600",
                        }}
                      >
                        ↩ Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  // -------------------------------------------------
  // TEAM
  // -------------------------------------------------

  const renderTeam = () => (
    <div className="content-area">

      <div className="page-heading">
        <div>
          <h1>
            Support Team
          </h1>

          <p>
            View your active support staff
          </p>
        </div>
      </div>

      <div className="glass-card">

        <div className="section-heading">
          <div>
            <h2>
              Team Members
            </h2>

            <p>
              Support Staff and professional roles
            </p>
          </div>
        </div>

        {team.length === 0 ? (
          <div className="empty-state">

            <h2>
              No Support Staff found
            </h2>

            <p>
              There are currently no active
              Support Staff members.
            </p>

          </div>
        ) : (
          <div className="table-wrapper">

            <table className="admin-table">

              <thead>
                <tr>
                  <th>Member</th>
                  <th>Username</th>
                  <th>Professional Role</th>
                  <th>Status</th>
                  <th>Assigned Tickets</th>
                  <th>Chat</th>
                </tr>
              </thead>

              <tbody>

                {team.map(
                  (member) => {

                    const assignedTickets =
                      tickets.filter(
                        (ticket) =>
                          ticket.support_staff_id ===
                          member.id
                      ).length;

                    return (
                      <tr key={member.id}>

                        <td>
                          <strong>
                            {member.name}
                          </strong>
                        </td>

                        <td>
                          {member.username}
                        </td>

                        <td>
                          {member.professional_role ||
                            "Professional Role not assigned"}
                        </td>

                        <td>
                          <b
                            className={
                              member.is_active
                                ? "ticket-status resolved"
                                : "ticket-status closed"
                            }
                          >
                            {member.is_active
                              ? "Active"
                              : "Inactive"}
                          </b>
                        </td>

                        <td>
                          {assignedTickets}
                        </td>

                        <td>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSection("team-chat");
                              openTeamChat(member);
                            }}
                            style={{
                              border: "none",
                              borderRadius: "8px",
                              padding: "8px 14px",
                              background: "#0f7a4a",
                              color: "white",
                              cursor: "pointer",
                              fontWeight: "600",
                            }}
                          >
                            💬 Chat
                          </button>
                        </td>

                      </tr>
                    );
                  }
                )}

              </tbody>

            </table>

          </div>
        )}

      </div>
    </div>
  );

  // -------------------------------------------------
  // DIRECT TEAM CHAT
  // -------------------------------------------------

  const fetchDirectMessages = async (userId) => {
    if (!userId) return;

    try {
      const response = await axios.get(
        `http://127.0.0.1:8000/direct-messages/${userId}`,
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

  const openTeamChat = async (member) => {
    if (!member?.id) {
      setMessage("Invalid Support Staff member.");
      return;
    }

    setSelectedTeamMember(member);
    setDirectMessages([]);
    setDirectMessageText("");
    setMessage("");
    setActiveSection("team-chat");

    await fetchDirectMessages(member.id);
  };

  const sendDirectMessage = async (event) => {
    event.preventDefault();

    if (!selectedTeamMember) return;

    const content = directMessageText.trim();

    if (!content) return;

    try {
      await axios.post(
        `http://127.0.0.1:8000/direct-messages/${selectedTeamMember.id}`,
        {
          content: content,
        },
        {
          headers: {
            ...getHeaders(),
            "Content-Type": "application/json",
          },
        }
      );

      setDirectMessageText("");
      await fetchDirectMessages(selectedTeamMember.id);
    } catch (error) {
      console.error(error);
      setMessage(
        error.response?.data?.detail ||
          "Unable to send team message."
      );
    }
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

const renderTeamChat = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Team Chat</h1>

          <p>
            Chat directly with your Support Staff
          </p>
        </div>
      </div>

      <div
        className="glass-card"
        style={{
          maxWidth: "1050px",
        }}
      >
        {!selectedTeamMember ? (
          <>
            <div className="card-heading">
              <h2>Support Staffs</h2>

              <p>
                Select a Support Staff to start a private
                conversation.
              </p>
            </div>

            {team.length === 0 ? (
              <div className="empty-state">
                <div style={{ fontSize: "35px" }}>
                  💬
                </div>

                <h2>No Support Staffs available</h2>

                <p>
                  No active Support Staff accounts were found.
                </p>
              </div>
            ) : (
              <div className="recent-users">
                {team.map((member) => (
                  <div
                    className="recent-user"
                    key={member.id}
                    onClick={() =>
                      openTeamChat(member)
                    }
                    style={{
                      cursor: "pointer",
                      padding: "14px 0",
                    }}
                  >
                    <div className="user-avatar">
                      {member.name?.charAt(0)?.toUpperCase() ||
                        "M"}
                    </div>

                    <div className="user-details">
                      <strong>
                        {member.name}
                      </strong>

                      <span>
                        {member.username}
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
                  {selectedTeamMember.name}
                </h2>

                <p
                  style={{
                    margin: "4px 0 0",
                    color: "#9aa7b8",
                    fontSize: "12px",
                  }}
                >
                  {selectedTeamMember.username}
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
                  setSelectedTeamMember(null); Staff(null);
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
                                    "#0f7a4a",
                                  marginBottom:
                                    "2px",
                                }}
                              >
                                {selectedTeamMember.name}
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
                                        "#0f8a5a",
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
                  background: "#1558c9",
                  color: "#ffffff",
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

  // -------------------------------------------------
  // CHAT
  // -------------------------------------------------

  const renderChat = () => (
    <div className="content-area">

      <div className="page-heading">
        <div>
          <h1>
            Ticket Chat
          </h1>

          <p>
            Communicate with employees and support staff
          </p>
        </div>
      </div>

      {!selectedTicket ? (
        <div className="glass-card">

          <div className="section-heading">
            <div>
              <h2>
                Select a Ticket
              </h2>

              <p>
                Choose a ticket to open its
                conversation.
              </p>
            </div>
          </div>

          {tickets.length === 0 ? (
            <div className="empty-state">
              <h2>
                No tickets available
              </h2>
            </div>
          ) : (
            <div className="table-wrapper">

              <table className="admin-table">

                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Employee</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>

                  {tickets.map(
                    (ticket) => (
                      <tr key={ticket.id}>

                        <td>
                          <strong>
                            #{ticket.id}
                          </strong>

                          <br />

                          <span className="ticket-title">
                            {ticket.title}
                          </span>
                          <br />
                          <EscalationBadge ticket={ticket} />
                        </td>

                        <td>
                          {ticket.employee_id}
                        </td>

                        <td>
                          {ticket.status ||
                            "Open"}
                        </td>

                        <td>
                          {ticket.priority ||
                            "Medium"}
                        </td>

                        <td>
                          <button
                            onClick={() =>
                              openTicketChat(
                                ticket
                              )
                            }
                            style={{
                              border: "none",
                              borderRadius: "7px",
                              padding:
                                "8px 14px",
                              cursor: "pointer",
                            }}
                          >
                            Open Chat
                          </button>
                        </td>

                      </tr>
                    )
                  )}

                </tbody>

              </table>

            </div>
          )}

        </div>
      ) : (

        <div className="glass-card">

          <div
            className="section-heading"
            style={{
              display: "flex",
              justifyContent:
                "space-between",
              alignItems: "center",
            }}
          >

            <div>
              <h2>
                #{selectedTicket.id}{" "}
                {selectedTicket.title}
                    <EscalationBadge ticket={selectedTicket} />
              </h2>

              <p>
                Employee ID:{" "}
                {selectedTicket.employee_id}
                {" • "}
                Support Staff ID:{" "}
                {selectedTicket.support_staff_id ||
                  "Not assigned"}
              </p>
            </div>

            <button
              onClick={() =>
                setSelectedTicket(null)
              }
              style={{
                border: "none",
                borderRadius: "7px",
                padding: "8px 14px",
                cursor: "pointer",
              }}
            >
              Back
            </button>

          </div>

          <div
            style={{
              display: "flex",
              gap: "10px",
              marginBottom: "15px",
            }}
          >

            <select
              value={
                selectedTicket.status ||
                "Open"
              }
              onChange={(e) =>
                updateTicketStatus(
                  selectedTicket.id,
                  e.target.value
                )
              }
            >
              <option>
                Open
              </option>

              <option>
                In Progress
              </option>

              <option>
                Resolved
              </option>

              <option>
                Closed
              </option>
            </select>

            <select
              value={
                selectedTicket.priority ||
                "Medium"
              }
              onChange={(e) =>
                updateTicketPriority(
                  selectedTicket.id,
                  e.target.value
                )
              }
            >
              <option>
                Low
              </option>

              <option>
                Medium
              </option>

              <option>
                High
              </option>

              <option>
                Critical
              </option>
            </select>

          </div>

          <div
            style={{
              minHeight: "350px",
              maxHeight: "500px",
              overflowY: "auto",
              padding: "15px",
              background: "#080c13",
              borderRadius: "12px",
              marginBottom: "15px",
            }}
          >

            {messages.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "80px 20px",
                  color: "#9aa7b8",
                }}
              >
                No messages yet.
              </div>
            ) : (

              messages.map(
                (chatMessage) => {

                  const isMine =
                    Number(
                      chatMessage.user_id
                    ) ===
                    Number(
                      localStorage.getItem(
                        "user_id"
                      )
                    );

                  return (
                    <div
                      key={
                        chatMessage.id
                      }
                      style={{
                        display: "flex",
                        justifyContent:
                          isMine
                            ? "flex-end"
                            : "flex-start",
                        marginBottom: "12px",
                      }}
                    >

                      <div
                        style={{
                          maxWidth: "70%",
                          padding: "10px 14px",
                          borderRadius: "12px",
                          background:
                            isMine
                              ? "linear-gradient(135deg, #1558c9, #2878f0)"
                              : "#151e2b",
                          color: isMine ? "#ffffff" : "#f4f7fb",
                          boxShadow:
                            "0 1px 4px rgba(0,0,0,0.35)",
                        }}
                      >

                        <strong
                          style={{
                            display: "block",
                            fontSize: "12px",
                            marginBottom:
                              "5px",
                            color: isMine ? "#ffffff" : "#d4ff24",
                          }}
                        >
                          {
                            chatMessage.sender_name
                          }
                        </strong>

                        {chatMessage.content && (
                          <div>
                            {
                              chatMessage.content
                            }
                          </div>
                        )}

                        {chatMessage.attachment_url &&
                          chatMessage.attachment_type ===
                            "image" && (
                            <img
                              src={`http://127.0.0.1:8000${chatMessage.attachment_url}`}
                              alt="attachment"
                              onClick={() =>
                                setZoomedImage(
                                  `http://127.0.0.1:8000${chatMessage.attachment_url}`
                                )
                              }
                              style={{
                                maxWidth:
                                  "250px",
                                maxHeight:
                                  "250px",
                                marginTop:
                                  "8px",
                                borderRadius:
                                  "8px",
                                cursor:
                                  "pointer",
                              }}
                            />
                          )}

                        {chatMessage.attachment_url &&
                          chatMessage.attachment_type ===
                            "video" && (
                            <video
                              src={`http://127.0.0.1:8000${chatMessage.attachment_url}`}
                              controls
                              style={{
                                maxWidth:
                                  "300px",
                                marginTop:
                                  "8px",
                                borderRadius:
                                  "8px",
                              }}
                            />
                          )}

                      </div>

                    </div>
                  );
                }
              )

            )}

          </div>

          <form
            onSubmit={sendMessage}
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "center",
            }}
          >

            <input
              type="text"
              value={newMessage}
              onChange={(e) =>
                setNewMessage(
                  e.target.value
                )
              }
              placeholder="Type your message..."
              style={{
                flex: 1,
                padding: "12px",
                borderRadius: "8px",
                border:
                  "1px solid #29364a",
                background: "#0d121c",
                color: "#f4f7fb",
              }}
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={
                handleAttachmentChange
              }
              style={{
                display: "none",
              }}
            />

            <button
              type="button"
              onClick={() =>
                fileInputRef.current?.click()
              }
              style={{
                border: "none",
                borderRadius: "8px",
                padding: "10px 14px",
                cursor: "pointer",
              }}
            >
              +
            </button>

            <button
              type="submit"
              style={{
                border: "none",
                borderRadius: "8px",
                padding: "10px 18px",
                cursor: "pointer",
              }}
            >
              Send
            </button>

          </form>

          {attachmentPreview && (
            <div
              style={{
                marginTop: "10px",
              }}
            >
              <span>
                Attachment selected
              </span>

              <button
                type="button"
                onClick={
                  removeAttachment
                }
                style={{
                  marginLeft: "10px",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Remove
              </button>
            </div>
          )}

        </div>
      )}

    </div>
  );

  // -------------------------------------------------
  // MAIN RENDER
  // -------------------------------------------------

  return (
    <div className="admin-layout">

      {renderSidebar()}

      <main className="admin-main">

        {renderTopbar()}

        {message && (
          <div className="alert-message">
            <span>!</span>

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

        {activeSection ===
          "dashboard" &&
          renderDashboard()}

        {activeSection ===
          "tickets" &&
          renderTickets()}

        {activeSection ===
          "archive" &&
          canManageArchive &&
          renderArchive()}

        {activeSection ===
          "team" &&
          renderTeam()}

        {activeSection ===
          "chat" &&
          renderChat()}

        {activeSection ===
          "team-chat" &&
          renderTeamChat()}


        {activeSection === "management-chat" && (
          <ManagementGroupChat
            onTicketClick={(ticketId) => {
              setActiveSection("tickets");
              setSearchTerm(String(ticketId));
            }}
          />
        )}

      </main>

      {archiveAction && (
        <div
          role="presentation"
          onClick={closeArchiveModal}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeArchiveModal();
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 3000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            background: "rgba(25, 29, 22, 0.48)",
            backdropFilter: "blur(3px)",
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-modal-title"
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "440px",
              background: "#fffefa",
              border: "1px solid #eee8da",
              borderRadius: "18px",
              boxShadow: "0 24px 70px rgba(27, 35, 20, 0.25)",
              padding: "28px",
              color: "#292b24",
              animation: "archiveModalIn 180ms ease-out",
            }}
          >
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: archiveAction.type === "archive" ? "#fff0d5" : "#e3f3e5",
                color: archiveAction.type === "archive" ? "#9a5b12" : "#276738",
                fontSize: "23px",
                marginBottom: "18px",
              }}
            >
              {archiveAction.type === "archive" ? "▣" : "↩"}
            </div>

            <h2
              id="archive-modal-title"
              style={{
                margin: "0 0 10px",
                fontSize: "22px",
                fontWeight: "750",
                letterSpacing: "-0.4px",
              }}
            >
              {archiveAction.type === "archive" ? "Archive this ticket?" : "Restore this ticket?"}
            </h2>

            <p style={{ margin: "0 0 8px", color: "#55594e", lineHeight: 1.6 }}>
              {archiveAction.type === "archive"
                ? "Are you sure you want to move this ticket to the Archive?"
                : "Are you sure you want to move this ticket back to active tickets?"}
            </p>

            <div
              style={{
                background: "#f5f2e9",
                border: "1px solid #ebe5d7",
                borderRadius: "10px",
                padding: "12px 14px",
                margin: "16px 0 22px",
              }}
            >
              <strong style={{ display: "block", fontSize: "13px", color: "#777b6b", marginBottom: "4px" }}>
                TICKET #{archiveAction.ticket.id}
              </strong>
              <span style={{ fontSize: "14px", fontWeight: "650", overflowWrap: "anywhere" }}>
                {archiveAction.ticket.title || "Untitled ticket"}
              </span>
              <span style={{ display: "block", fontSize: "12px", color: "#777b6b", marginTop: "5px" }}>
                Current status: {archiveAction.ticket.status || "Unknown"}
              </span>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={closeArchiveModal}
                disabled={archiveActionLoading}
                style={{
                  border: "1px solid #dedbcf",
                  borderRadius: "9px",
                  padding: "10px 17px",
                  background: "#ffffff",
                  color: "#4c4d43",
                  cursor: archiveActionLoading ? "not-allowed" : "pointer",
                  fontWeight: "650",
                  opacity: archiveActionLoading ? 0.65 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmArchiveAction}
                disabled={archiveActionLoading}
                style={{
                  border: "none",
                  borderRadius: "9px",
                  padding: "10px 17px",
                  background: archiveAction.type === "archive" ? "#6b7843" : "#267343",
                  color: "#ffffff",
                  cursor: archiveActionLoading ? "wait" : "pointer",
                  fontWeight: "700",
                  minWidth: "125px",
                  boxShadow: "0 4px 10px rgba(30, 45, 20, 0.12)",
                  opacity: archiveActionLoading ? 0.75 : 1,
                }}
              >
                {archiveActionLoading
                  ? "Please wait..."
                  : archiveAction.type === "archive"
                    ? "Yes, Archive"
                    : "Yes, Restore"}
              </button>
            </div>
          </div>
          <style>
            {`@keyframes archiveModalIn {
              from { opacity: 0; transform: translateY(8px) scale(0.98); }
              to { opacity: 1; transform: translateY(0) scale(1); }
            }`}
          </style>
        </div>
      )}

      {zoomedImage && (
        <div
          onClick={() => setZoomedImage(null)}
          style={{
            position: "fixed",
            inset: 0,
            background:
              "rgba(0,0,0,0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 2000,
            cursor: "zoom-out",
          }}
        >
          <img
            src={zoomedImage}
            alt="Zoomed attachment"
            style={{
              maxWidth: "90%",
              maxHeight: "90%",
              objectFit: "contain",
            }}
          />
        </div>
      )}

    </div>
  );
}

export default ManagerDashboard;