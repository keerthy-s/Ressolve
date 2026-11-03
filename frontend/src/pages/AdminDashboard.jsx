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

function AdminDashboard({ onLogout }) {
  const [users, setUsers] = useState([]);
  const [professionalRoles, setProfessionalRoles] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [archivedTickets, setArchivedTickets] = useState([]);
  const [archiveModal, setArchiveModal] = useState(null);
  const [archiveProcessing, setArchiveProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [auditLogs, setAuditLogs] = useState([]);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [searchTerm, setSearchTerm] = useState("");
  // Dedicated search for the Admin User Management table
  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  // Admin-created account form in User Management
  const [showCreateUserForm, setShowCreateUserForm] = useState(false);
  const [createUserLoading, setCreateUserLoading] = useState(false);
  const [newUser, setNewUser] = useState({
    name: "",
    username: "",
    email: "",
    role: "Employee",
    professional_role_id: "",
    password: "",
  });
  const [newUserConfirmPassword, setNewUserConfirmPassword] = useState("");

  // Ticket details and conversation
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [ticketMessages, setTicketMessages] = useState([]);
  const [ticketMessageText, setTicketMessageText] = useState("");
  const [ticketAttachment, setTicketAttachment] = useState(null);
  const [ticketAttachmentPreview, setTicketAttachmentPreview] = useState(null);
  const [zoomedImage, setZoomedImage] = useState(null);
  const ticketFileInputRef = useRef(null);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    onLogout();
  };

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

  // -------------------------------------------------
  // NOTIFICATIONS
  // -------------------------------------------------

  const fetchNotifications = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/notifications/",
        { headers: getHeaders() }
      );
      setNotifications(response.data);

      const unreadResponse = await axios.get(
        "http://127.0.0.1:8000/notifications/unread-count",
        { headers: getHeaders() }
      );
      setUnreadCount(unreadResponse.data.unread_count || 0);
    } catch (error) {
      console.error("Unable to load notifications:", error);
    }
  };

  const markNotificationAsRead = async (notificationId) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/notifications/${notificationId}/read`,
        {},
        { headers: getHeaders() }
      );
      await fetchNotifications();
    } catch (error) {
      console.error("Unable to mark notification as read:", error);
    }
  };

  const markAllNotificationsAsRead = async () => {
    try {
      await axios.put(
        "http://127.0.0.1:8000/notifications/read-all",
        {},
        { headers: getHeaders() }
      );
      await fetchNotifications();
    } catch (error) {
      console.error("Unable to mark notifications as read:", error);
    }
  };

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
      const ticketIdMatch = notificationText.match(/ticket\s*#\s*(\d+)/i);

      if (ticketIdMatch) {
        const ticketId = Number(ticketIdMatch[1]);
        await openTicketById(ticketId);
      }
    } catch (error) {
      console.error("Unable to open notification:", error);
      setMessage(
        error.response?.data?.detail || "Unable to open notification."
      );
    }
  };

  const currentRole = (localStorage.getItem("role") || "").toLowerCase();
  const canManageArchive = currentRole === "admin" || currentRole === "manager";

  const fetchUsers = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/users/",
        { headers: getHeaders() }
      );

      setUsers(response.data);
    } catch (error) {
      console.error(error);
      setMessage(
        error.response?.data?.detail ||
          "Unable to load users."
      );
    }
  };

  const handleCreateUser = async (event) => {
    event.preventDefault();
    setMessage("");

    const cleanedUser = {
      name: newUser.name.trim(),
      username: newUser.username.trim(),
      email: newUser.email.trim(),
      role: newUser.role,
      professional_role_id: newUser.professional_role_id
        ? Number(newUser.professional_role_id)
        : null,
      password: newUser.password,
    };

    if (!cleanedUser.name || !cleanedUser.username || !cleanedUser.email) {
      setMessage("Please complete the name, username and email fields.");
      return;
    }

    if (cleanedUser.password.length < 8) {
      setMessage("The initial password must contain at least 8 characters.");
      return;
    }

    if (cleanedUser.password !== newUserConfirmPassword) {
      setMessage("The password and confirmation do not match.");
      return;
    }

    setCreateUserLoading(true);

    try {
      await axios.post(
        "http://127.0.0.1:8000/users/",
        cleanedUser,
        { headers: getHeaders() }
      );

      setNewUser({
        name: "",
        username: "",
        email: "",
        role: "Employee",
        professional_role_id: "",
        password: "",
      });
      setNewUserConfirmPassword("");
      setShowCreateUserForm(false);
      setMessage(`Account created successfully for ${cleanedUser.name}.`);
      await fetchUsers();
    } catch (error) {
      console.error("Unable to create user:", error);
      setMessage(
        error.response?.data?.detail ||
          "Unable to create account. Please check the entered details."
      );
    } finally {
      setCreateUserLoading(false);
    }
  };

  const updateNewUserField = (field, value) => {
    setNewUser((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const fetchProfessionalRoles = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/users/professional-roles",
        { headers: getHeaders() }
      );
      setProfessionalRoles(response.data);
    } catch (error) {
      console.error(error);
      setMessage(
        error.response?.data?.detail ||
          "Unable to load professional roles."
      );
    }
  };

  const fetchTickets = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/tickets/",
        { headers: getHeaders() }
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
  // OPEN TICKET DETAILS AND CONVERSATION
  // -------------------------------------------------

  const fetchTicketMessages = async (ticketId) => {
    try {
      const response = await axios.get(
        `http://127.0.0.1:8000/tickets/${ticketId}/messages`,
        { headers: getHeaders() }
      );
      setTicketMessages(response.data);
    } catch (error) {
      console.error("Unable to load ticket conversation:", error);
      setMessage(
        error.response?.data?.detail ||
          "Unable to load this ticket conversation."
      );
    }
  };

  const openTicket = async (ticket) => {
    if (!ticket?.id) {
      setMessage("Unable to open this ticket.");
      return;
    }

    setSelectedTicket(ticket);
    setTicketMessages([]);
    setTicketMessageText("");
    setTicketAttachment(null);
    setTicketAttachmentPreview(null);
    setMessage("");
    setActiveSection("ticket-detail");

    await fetchTicketMessages(ticket.id);
  };

  const openTicketById = async (ticketId) => {
    const id = Number(ticketId);
    if (!Number.isInteger(id) || id <= 0) {
      setMessage("Invalid ticket reference.");
      return;
    }

    let ticket = tickets.find((item) => Number(item.id) === id);

    if (!ticket) {
      try {
        const [activeResponse, archivedResponse] = await Promise.all([
          axios.get("http://127.0.0.1:8000/tickets/", { headers: getHeaders() }),
          axios.get("http://127.0.0.1:8000/tickets/archived", { headers: getHeaders() }),
        ]);
        setTickets(activeResponse.data);
        setArchivedTickets(archivedResponse.data);
        ticket = [...activeResponse.data, ...archivedResponse.data].find(
          (item) => Number(item.id) === id
        );
      } catch (error) {
        console.error("Unable to find referenced ticket:", error);
      }
    }

    if (!ticket) {
      setMessage(`Ticket #${id} could not be found or is not accessible.`);
      return;
    }

    await openTicket(ticket);
  };

  const returnToTicketList = () => {
    setSelectedTicket(null);
    setTicketMessages([]);
    setTicketMessageText("");
    if (ticketAttachmentPreview) {
      URL.revokeObjectURL(ticketAttachmentPreview);
    }
    setTicketAttachment(null);
    setTicketAttachmentPreview(null);
    setActiveSection("tickets");
  };

  const handleTicketAttachmentChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      setMessage("Only image and video files are allowed.");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessage("Attachments must be 10 MB or smaller.");
      event.target.value = "";
      return;
    }

    if (ticketAttachmentPreview) {
      URL.revokeObjectURL(ticketAttachmentPreview);
    }
    setTicketAttachment(file);
    setTicketAttachmentPreview(URL.createObjectURL(file));
    setMessage("");
  };

  const removeTicketAttachment = () => {
    if (ticketAttachmentPreview) {
      URL.revokeObjectURL(ticketAttachmentPreview);
    }
    setTicketAttachment(null);
    setTicketAttachmentPreview(null);
    if (ticketFileInputRef.current) {
      ticketFileInputRef.current.value = "";
    }
  };

  const sendTicketMessage = async (event) => {
    event.preventDefault();
    if (!selectedTicket || (!ticketMessageText.trim() && !ticketAttachment)) {
      return;
    }

    try {
      const formData = new FormData();
      formData.append("content", ticketMessageText.trim());
      if (ticketAttachment) {
        formData.append("attachment", ticketAttachment);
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

      setTicketMessageText("");
      removeTicketAttachment();
      await fetchTicketMessages(selectedTicket.id);
      await fetchNotifications();
    } catch (error) {
      console.error("Unable to send ticket message:", error);
      setMessage(
        error.response?.data?.detail || "Unable to send ticket message."
      );
    }
  };

  const fetchArchivedTickets = async () => {
    try {
      const response = await axios.get(
        "http://127.0.0.1:8000/tickets/archived",
        { headers: getHeaders() }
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

  const requestArchiveAction = (type, ticket) => {
    if (!canManageArchive) {
      setMessage("Only Managers and Admins can archive or restore tickets.");
      return;
    }

    if (type === "archive" && !["Resolved", "Closed"].includes(ticket.status)) {
      setMessage("Only resolved or closed tickets can be archived.");
      return;
    }

    setMessage("");
    setArchiveModal({ type, ticket });
  };

  const confirmArchiveAction = async () => {
    if (!archiveModal || archiveProcessing) return;

    const { type, ticket } = archiveModal;
    setArchiveProcessing(true);

    try {
      const endpoint =
        type === "archive"
          ? `http://127.0.0.1:8000/tickets/${ticket.id}/archive`
          : `http://127.0.0.1:8000/tickets/${ticket.id}/restore`;

      await axios.put(endpoint, {}, { headers: getHeaders() });

      setArchiveModal(null);
      setMessage(
        type === "archive"
          ? `Ticket #${ticket.id} archived successfully.`
          : `Ticket #${ticket.id} restored successfully.`
      );

      await fetchTickets();
      await fetchArchivedTickets();
      await fetchAuditLogs();
    } catch (error) {
      console.error(`Unable to ${type} ticket:`, error);
      setArchiveModal(null);
      setMessage(
        error.response?.data?.detail ||
          `Unable to ${type} this ticket. Please try again.`
      );
    } finally {
      setArchiveProcessing(false);
    }
  };

  const fetchAuditLogs = async () => {
  try {
    const response = await axios.get(
      "http://127.0.0.1:8000/audit-logs/",
      {
        headers: getHeaders(),
      }
    );

    setAuditLogs(response.data);
  } catch (error) {
    console.error(error);
    setMessage(
      error.response?.data?.detail ||
        "Unable to load audit logs."
    );
  }
};

  useEffect(() => {
    fetchUsers();
    fetchProfessionalRoles();
    fetchTickets();
    fetchAuditLogs();
    fetchNotifications();

    const notificationInterval = setInterval(
      fetchNotifications,
      10000
    );

    return () => clearInterval(notificationInterval);
  }, []);

  const updateStatus = async (userId, isActive) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/users/${userId}/status`,
        null,
        {
          params: { is_active: isActive },
          headers: getHeaders(),
        }
      );

      setMessage(
        isActive
          ? "User activated successfully."
          : "User deactivated successfully."
      );

      fetchUsers();
    } catch (error) {
      setMessage(
        error.response?.data?.detail ||
          "Unable to update user status."
      );
    }
  };

  const updateRole = async (userId, role) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/users/${userId}/role`,
        null,
        {
          params: { role },
          headers: getHeaders(),
        }
      );

      setMessage("User role updated successfully.");
      fetchUsers();
    } catch (error) {
      setMessage(
        error.response?.data?.detail ||
          "Unable to update user role."
      );
    }
  };

  const updateProfessionalRole = async (userId, professionalRoleId) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/users/${userId}/professional-role`,
        null,
        {
          params: {
            professional_role_id:
              professionalRoleId === "" ? null : Number(professionalRoleId),
          },
          headers: getHeaders(),
        }
      );

      setMessage("Professional role updated successfully.");
      fetchUsers();
    } catch (error) {
      setMessage(
        error.response?.data?.detail ||
          "Unable to update professional role."
      );
    }
  };

  const updateTicketStatus = async (ticketId, status) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/tickets/${ticketId}/status`,
        null,
        {
          params: { status },
          headers: getHeaders(),
        }
      );

      setMessage("Ticket status updated successfully.");
      if (selectedTicket && Number(selectedTicket.id) === Number(ticketId)) {
        setSelectedTicket((previous) => ({ ...previous, status }));
      }
      fetchTickets();
    } catch (error) {
      setMessage(
        error.response?.data?.detail ||
          "Unable to update ticket status."
      );
    }
  };

  const updateTicketPriority = async (
    ticketId,
    priority
  ) => {
    try {
      await axios.put(
        `http://127.0.0.1:8000/tickets/${ticketId}/priority`,
        null,
        {
          params: { priority },
          headers: getHeaders(),
        }
      );

      setMessage("Ticket priority updated successfully.");
      if (selectedTicket && Number(selectedTicket.id) === Number(ticketId)) {
        setSelectedTicket((previous) => ({ ...previous, priority }));
      }
      fetchTickets();
    } catch (error) {
      setMessage(
        error.response?.data?.detail ||
          "Unable to update ticket priority."
      );
    }
  };

  const filteredUsers = users.filter((user) => {
    // Prefer the dedicated User Management search. The global search remains
    // available as a fallback when the local search field is empty.
    const search = (userSearchTerm.trim() || searchTerm.trim()).toLowerCase();

    if (!search) return true;

    return (
      String(user.name || "").toLowerCase().includes(search) ||
      String(user.username || "").toLowerCase().includes(search) ||
      String(user.email || "").toLowerCase().includes(search) ||
      String(user.role || "").toLowerCase().includes(search) ||
      String(user.professional_role || "").toLowerCase().includes(search) ||
      String(user.id || "").includes(search)
    );
  });

  const filteredTickets = tickets.filter((ticket) => {
    const search = searchTerm.toLowerCase();

    return (
      ticket.title.toLowerCase().includes(search) ||
      String(ticket.id).includes(search) ||
      String(ticket.employee_id).includes(search) ||
      (ticket.category || "")
        .toLowerCase()
        .includes(search)
    );
  });

  const filteredArchivedTickets = archivedTickets.filter((ticket) => {
    const search = searchTerm.toLowerCase();

    return (
      String(ticket.id).includes(search) ||
      (ticket.title || "").toLowerCase().includes(search) ||
      String(ticket.employee_id ?? "").toLowerCase().includes(search) ||
      (ticket.category || "").toLowerCase().includes(search) ||
      (ticket.status || "").toLowerCase().includes(search) ||
      (ticket.priority || "").toLowerCase().includes(search)
    );
  });

  const totalUsers = users.length;

  const activeUsers = users.filter(
    (user) => user.is_active
  ).length;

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

  const employeeCount = users.filter(
    (user) => user.role === "Employee"
  ).length;

  const supportCount = users.filter(
    (user) => user.role === "Support Staff"
  ).length;

  const managerCount = users.filter(
    (user) => user.role === "Manager"
  ).length;

  const adminCount = users.filter(
    (user) => user.role === "Admin"
  ).length;

  const getInitials = (name) => {
    if (!name) return "U";

    return name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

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

  const renderDashboard = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Overview of the Ressolve support system</p>
        </div>

        <div className="date-display">
          <span>▣</span>
          {new Date().toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })}
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">♟</div>
          <div className="stat-content">
            <span>Total Users</span>
            <strong>{totalUsers}</strong>
            <small>Registered users</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">▱</div>
          <div className="stat-content">
            <span>Total Tickets</span>
            <strong>{totalTickets}</strong>
            <small>All support tickets</small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">●</div>
          <div className="stat-content">
            <span>Active Users</span>
            <strong>{activeUsers}</strong>
            <small>
              {totalUsers > 0
                ? `${Math.round(
                    (activeUsers / totalUsers) * 100
                  )}% of users`
                : "0% of users"}
            </small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">◷</div>
          <div className="stat-content">
            <span>Open Tickets</span>
            <strong>{openTickets}</strong>
            <small>
              {resolvedTickets} resolved / closed
            </small>
          </div>
        </div>
      </div>

      <div className="dashboard-columns">
        <div className="glass-card ticket-overview-card">
          <div className="card-heading">
            <div>
              <h2>Ticket Overview</h2>
              <p>Current ticket status distribution</p>
            </div>
          </div>

          <div className="ticket-chart">
            <div className="chart-y-labels">
              <span>{totalTickets}</span>
              <span>
                {Math.ceil(totalTickets / 2)}
              </span>
              <span>0</span>
            </div>

            <div className="chart-area">
              <div className="chart-grid-line line-one"></div>
              <div className="chart-grid-line line-two"></div>
              <div className="chart-grid-line line-three"></div>

              <div className="chart-bars">
                <div className="chart-bar-group">
                  <div
                    className="chart-bar open-bar"
                    style={{
                      height: `${Math.max(
                        12,
                        totalTickets
                          ? (tickets.filter(
                              (t) =>
                                !t.status ||
                                t.status === "Open"
                            ).length /
                              totalTickets) *
                              150
                          : 0
                      )}px`,
                    }}
                  ></div>
                  <span>Open</span>
                </div>

                <div className="chart-bar-group">
                  <div
                    className="chart-bar progress-bar"
                    style={{
                      height: `${Math.max(
                        12,
                        totalTickets
                          ? (tickets.filter(
                              (t) =>
                                t.status ===
                                "In Progress"
                            ).length /
                              totalTickets) *
                              150
                          : 0
                      )}px`,
                    }}
                  ></div>
                  <span>Progress</span>
                </div>

                <div className="chart-bar-group">
                  <div
                    className="chart-bar resolved-bar"
                    style={{
                      height: `${Math.max(
                        12,
                        totalTickets
                          ? (tickets.filter(
                              (t) =>
                                t.status ===
                                "Resolved"
                            ).length /
                              totalTickets) *
                              150
                          : 0
                      )}px`,
                    }}
                  ></div>
                  <span>Resolved</span>
                </div>

                <div className="chart-bar-group">
                  <div
                    className="chart-bar closed-bar"
                    style={{
                      height: `${Math.max(
                        12,
                        totalTickets
                          ? (tickets.filter(
                              (t) =>
                                t.status === "Closed"
                            ).length /
                              totalTickets) *
                              150
                          : 0
                      )}px`,
                    }}
                  ></div>
                  <span>Closed</span>
                </div>
              </div>
            </div>
          </div>

          <div className="chart-legend">
            <span>
              <i className="legend-dot open"></i>
              Open
            </span>
            <span>
              <i className="legend-dot progress"></i>
              In Progress
            </span>
            <span>
              <i className="legend-dot resolved"></i>
              Resolved
            </span>
            <span>
              <i className="legend-dot closed"></i>
              Closed
            </span>
          </div>
        </div>

        <div className="glass-card role-card">
          <div className="card-heading">
            <div>
              <h2>User Role Distribution</h2>
              <p>Users by assigned role</p>
            </div>
          </div>

          <div className="role-content">
            <div
              className="donut-chart"
              style={{
                background: `conic-gradient(
                  #d12d91 0deg ${adminCount * 360 / Math.max(totalUsers, 1)}deg,
                  #ec78b8 ${adminCount * 360 / Math.max(totalUsers, 1)}deg ${(adminCount + managerCount) * 360 / Math.max(totalUsers, 1)}deg,
                  #f4b4d5 ${(adminCount + managerCount) * 360 / Math.max(totalUsers, 1)}deg ${(adminCount + managerCount + supportCount) * 360 / Math.max(totalUsers, 1)}deg,
                  #f5e7ef ${(adminCount + managerCount + supportCount) * 360 / Math.max(totalUsers, 1)}deg 360deg
                )`,
              }}
            >
              <div>
                <strong>{totalUsers}</strong>
                <span>Users</span>
              </div>
            </div>

            <div className="role-list">
              <div>
                <span>
                  <i className="role-dot admin"></i>
                  Admin
                </span>
                <strong>{adminCount}</strong>
              </div>

              <div>
                <span>
                  <i className="role-dot manager"></i>
                  Manager
                </span>
                <strong>{managerCount}</strong>
              </div>

              <div>
                <span>
                  <i className="role-dot support"></i>
                  Support Staff
                </span>
                <strong>{supportCount}</strong>
              </div>

              <div>
                <span>
                  <i className="role-dot employee"></i>
                  Employee
                </span>
                <strong>{employeeCount}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="dashboard-columns lower">
        <div className="glass-card">
          <div className="section-heading">
            <div>
              <h2>Recent Tickets</h2>
              <p>Latest support requests</p>
            </div>

            <button
              className="view-all"
              onClick={() => setActiveSection("tickets")}
            >
              View All →
            </button>
          </div>

          {tickets.length === 0 ? (
            <div className="empty-mini">
              No tickets available.
            </div>
          ) : (
            <div className="mini-table">
              <div className="mini-table-head">
                <span>ID</span>
                <span>Title</span>
                <span>Priority</span>
                <span>Status</span>
              </div>

              {tickets.slice(0, 5).map((ticket) => (
                <div
                  className="mini-table-row"
                  key={ticket.id}
                >
                  <span>#{ticket.id}</span>
                  <span>{ticket.title}</span>

                  <span>
                    <b
                      className={getPriorityClass(
                        ticket.priority
                      )}
                    >
                      {ticket.priority || "Medium"}
                    </b>
                  </span>

                  <span>
                    <b
                      className={getStatusClass(
                        ticket.status
                      )}
                    >
                      {ticket.status || "Open"}
                    </b>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card">
          <div className="section-heading">
            <div>
              <h2>Recent Users</h2>
              <p>Recently registered users</p>
            </div>

            <button
              className="view-all"
              onClick={() => setActiveSection("users")}
            >
              View All →
            </button>
          </div>

          {users.length === 0 ? (
            <div className="empty-mini">
              No users available.
            </div>
          ) : (
            <div className="recent-users">
              {users.slice(-5).reverse().map((user) => (
                <div
                  className="recent-user"
                  key={user.id}
                >
                  <div className="user-avatar">
                    {getInitials(user.name)}
                  </div>

                  <div className="user-details">
                    <strong>{user.name}</strong>
                    <span>{user.role}</span>
                  </div>

                  <span
                    className={
                      user.is_active
                        ? "small-status active"
                        : "small-status inactive"
                    }
                  >
                    {user.is_active
                      ? "Active"
                      : "Inactive"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const renderUsers = () => (
    <>
      <div className="page-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h1>User Management</h1>
          <p>Manage registered users and access levels</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowCreateUserForm((previous) => !previous);
            setMessage("");
          }}
          style={{
            border: "none",
            borderRadius: "9px",
            padding: "11px 17px",
            background: "#687744",
            color: "#ffffff",
            cursor: "pointer",
            fontWeight: "700",
            boxShadow: "0 4px 12px rgba(69, 82, 45, 0.14)",
          }}
        >
          {showCreateUserForm ? "Close Form" : "+ Create Account"}
        </button>
      </div>

      <div
        className="glass-card"
        style={{
          marginBottom: "18px",
          padding: "14px 16px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            flex: "1 1 280px",
            maxWidth: "560px",
            minWidth: "220px",
            position: "relative",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "13px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "#8b887a",
              fontSize: "18px",
              pointerEvents: "none",
            }}
          >
            ⌕
          </span>
          <input
            type="search"
            value={userSearchTerm}
            onChange={(event) => setUserSearchTerm(event.target.value)}
            placeholder="Search users by name, username, email or role..."
            aria-label="Search users by name, username, email or role"
            style={{
              width: "100%",
              height: "43px",
              boxSizing: "border-box",
              padding: "0 42px 0 38px",
              border: "1px solid #e3ddcf",
              borderRadius: "10px",
              outline: "none",
              background: "#faf9f5",
              color: "#34352d",
              fontSize: "13px",
            }}
            onFocus={(event) => {
              event.currentTarget.style.borderColor = "#89966b";
              event.currentTarget.style.background = "#ffffff";
            }}
            onBlur={(event) => {
              event.currentTarget.style.borderColor = "#e3ddcf";
              event.currentTarget.style.background = "#faf9f5";
            }}
          />
          {userSearchTerm && (
            <button
              type="button"
              onClick={() => setUserSearchTerm("")}
              aria-label="Clear user search"
              title="Clear search"
              style={{
                position: "absolute",
                right: "9px",
                top: "50%",
                transform: "translateY(-50%)",
                width: "26px",
                height: "26px",
                border: "none",
                borderRadius: "7px",
                background: "#eeeadd",
                color: "#686653",
                cursor: "pointer",
                fontSize: "16px",
              }}
            >
              ×
            </button>
          )}
        </div>
        <span
          style={{
            marginLeft: "auto",
            color: "#898575",
            fontSize: "12px",
            fontWeight: "600",
          }}
        >
          Showing {filteredUsers.length} of {users.length} users
        </span>
      </div>

      {showCreateUserForm && (
        <div className="glass-card" style={{ marginBottom: "20px", padding: "24px" }}>
          <div style={{ marginBottom: "18px" }}>
            <h2 style={{ margin: 0, fontSize: "19px", color: "#34352d" }}>Create New Account</h2>
            <p style={{ margin: "6px 0 0", color: "#888575", fontSize: "13px" }}>
              Create a login account and assign its system and professional roles.
            </p>
          </div>

          <form onSubmit={handleCreateUser}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "15px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#555548" }}>
                Full Name
                <input
                  type="text"
                  value={newUser.name}
                  onChange={(e) => updateNewUserField("name", e.target.value)}
                  placeholder="Enter full name"
                  autoComplete="name"
                  required
                  maxLength={150}
                  style={{ padding: "11px 12px", border: "1px solid #e3ddcf", borderRadius: "9px", background: "#fff", font: "inherit", fontWeight: "400" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#555548" }}>
                Username
                <input
                  type="text"
                  value={newUser.username}
                  onChange={(e) => updateNewUserField("username", e.target.value)}
                  placeholder="Choose a username"
                  autoComplete="username"
                  required
                  maxLength={100}
                  style={{ padding: "11px 12px", border: "1px solid #e3ddcf", borderRadius: "9px", background: "#fff", font: "inherit", fontWeight: "400" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#555548" }}>
                Email Address
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(e) => updateNewUserField("email", e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                  maxLength={254}
                  style={{ padding: "11px 12px", border: "1px solid #e3ddcf", borderRadius: "9px", background: "#fff", font: "inherit", fontWeight: "400" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#555548" }}>
                System Role
                <select
                  value={newUser.role}
                  onChange={(e) => updateNewUserField("role", e.target.value)}
                  required
                  style={{ padding: "11px 12px", border: "1px solid #e3ddcf", borderRadius: "9px", background: "#fff", font: "inherit", fontWeight: "400" }}
                >
                  <option value="Employee">Employee</option>
                  <option value="Support Staff">Support Staff</option>
                  <option value="Manager">Manager</option>
                  <option value="Admin">Admin</option>
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#555548" }}>
                Professional Role (Optional)
                <select
                  value={newUser.professional_role_id}
                  onChange={(e) => updateNewUserField("professional_role_id", e.target.value)}
                  style={{ padding: "11px 12px", border: "1px solid #e3ddcf", borderRadius: "9px", background: "#fff", font: "inherit", fontWeight: "400" }}
                >
                  <option value="">Not assigned</option>
                  {professionalRoles.map((professionalRole) => (
                    <option key={professionalRole.id} value={professionalRole.id}>
                      {professionalRole.name}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#555548" }}>
                Initial Password
                <input
                  type="password"
                  value={newUser.password}
                  onChange={(e) => updateNewUserField("password", e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  style={{ padding: "11px 12px", border: "1px solid #e3ddcf", borderRadius: "9px", background: "#fff", font: "inherit", fontWeight: "400" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#555548" }}>
                Confirm Password
                <input
                  type="password"
                  value={newUserConfirmPassword}
                  onChange={(e) => setNewUserConfirmPassword(e.target.value)}
                  placeholder="Re-enter initial password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  style={{ padding: "11px 12px", border: "1px solid #e3ddcf", borderRadius: "9px", background: "#fff", font: "inherit", fontWeight: "400" }}
                />
              </label>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => {
                  setShowCreateUserForm(false);
                  setNewUser({ name: "", username: "", email: "", role: "Employee", professional_role_id: "", password: "" });
                  setNewUserConfirmPassword("");
                }}
                disabled={createUserLoading}
                style={{ border: "1px solid #ded8ca", borderRadius: "9px", padding: "10px 16px", background: "#fff", color: "#555548", cursor: "pointer", fontWeight: "600" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createUserLoading}
                style={{ border: "none", borderRadius: "9px", padding: "10px 18px", background: "#687744", color: "#fff", cursor: createUserLoading ? "wait" : "pointer", fontWeight: "700", opacity: createUserLoading ? 0.7 : 1 }}
              >
                {createUserLoading ? "Creating Account..." : "Create Account"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="glass-card">
        {filteredUsers.length === 0 ? (
          <div className="empty-state">
            <div>♟</div>
            <h2>No users found</h2>
            <p>There are no users matching your search.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>System Role</th>
                  <th>Professional Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="table-user">
                        <div className="user-avatar">
                          {getInitials(user.name)}
                        </div>

                        <strong>{user.name}</strong>
                      </div>
                    </td>

                    <td>{user.username}</td>
                    <td>{user.email}</td>

                    <td>
                      <select
                        value={user.role}
                        onChange={(e) =>
                          updateRole(
                            user.id,
                            e.target.value
                          )
                        }
                        disabled={
                          user.username === "admin"
                        }
                      >
                        <option value="Employee">
                          Employee
                        </option>
                        <option value="Support Staff">
                          Support Staff
                        </option>
                        <option value="Manager">
                          Manager
                        </option>
                        <option value="Admin">
                          Admin
                        </option>
                      </select>
                    </td>

                    <td>
                      <select
                        value={user.professional_role_id ?? ""}
                        onChange={(e) =>
                          updateProfessionalRole(
                            user.id,
                            e.target.value
                          )
                        }
                      >
                        <option value="">Not assigned</option>
                        {professionalRoles.map((professionalRole) => (
                          <option
                            key={professionalRole.id}
                            value={professionalRole.id}
                          >
                            {professionalRole.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td>
                      <span
                        className={
                          user.is_active
                            ? "small-status active"
                            : "small-status inactive"
                        }
                      >
                        {user.is_active
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                    <td>
                      {user.username === "admin" ? (
                        <span className="protected">
                          Protected
                        </span>
                      ) : (
                        <button
                          className={
                            user.is_active
                              ? "table-action deactivate"
                              : "table-action activate"
                          }
                          onClick={() =>
                            updateStatus(
                              user.id,
                              !user.is_active
                            )
                          }
                        >
                          {user.is_active
                            ? "Deactivate"
                            : "Activate"}
                        </button>
                      )}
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

  const renderTickets = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Ticket Management</h1>
          <p>Monitor and manage support tickets</p>
        </div>
      </div>

      <div className="glass-card">
        {filteredTickets.length === 0 ? (
          <div className="empty-state">
            <div>▱</div>
            <h2>No tickets found</h2>
            <p>There are no tickets matching your search.</p>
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
                  <th>Description</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredTickets.map((ticket) => (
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

                    <td>{ticket.employee_id}</td>

                    <td>
                      {ticket.category || "Not assigned"}
                    </td>

                    <td>
                      <select
                        value={
                          ticket.priority || "Medium"
                        }
                        onChange={(e) =>
                          updateTicketPriority(
                            ticket.id,
                            e.target.value
                          )
                        }
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">
                          Medium
                        </option>
                        <option value="High">
                          High
                        </option>
                        <option value="Critical">
                          Critical
                        </option>
                      </select>
                    </td>

                    <td>
                      <select
                        value={
                          ticket.status || "Open"
                        }
                        onChange={(e) =>
                          updateTicketStatus(
                            ticket.id,
                            e.target.value
                          )
                        }
                      >
                        <option value="Open">Open</option>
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
                      <span className="description-cell">
                        {ticket.description}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={() => openTicket(ticket)}
                          style={{
                            border: "none",
                            borderRadius: "7px",
                            padding: "8px 12px",
                            cursor: "pointer",
                            background: "#e8eddf",
                            color: "#53633a",
                            fontWeight: "700",
                          }}
                        >
                          Open Ticket
                        </button>
                        {canManageArchive &&
                          ["Resolved", "Closed"].includes(ticket.status) && (
                            <button
                              type="button"
                              onClick={() => requestArchiveAction("archive", ticket)}
                              style={{
                                border: "none",
                                borderRadius: "7px",
                                padding: "8px 12px",
                                cursor: "pointer",
                                background: "#fff0d5",
                                color: "#8a4b08",
                                fontWeight: "600",
                              }}
                            >
                              Archive
                            </button>
                          )}
                      </div>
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
  // -------------------------------------------------
  // TICKET DETAILS AND CONVERSATION
  // -------------------------------------------------

  const renderTicketDetails = () => {
    if (!selectedTicket) {
      return (
        <div className="glass-card">
          <p>No ticket selected.</p>
          <button type="button" onClick={() => navigate("tickets")}>Back to Tickets</button>
        </div>
      );
    }

    return (
      <>
        <div className="page-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "15px" }}>
          <div>
            <h1>Ticket #{selectedTicket.id}</h1>
            <p>{selectedTicket.title}</p>
          </div>
          <button
            type="button"
            onClick={returnToTicketList}
            style={{ border: "1px solid #ded8ca", borderRadius: "9px", padding: "10px 16px", background: "#fff", color: "#4b493f", cursor: "pointer", fontWeight: "650" }}
          >
            ← Back to Tickets
          </button>
        </div>

        <div className="glass-card" style={{ marginBottom: "18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "15px", flexWrap: "wrap" }}>
            <div style={{ minWidth: "220px", flex: 1 }}>
              <h2 style={{ margin: "0 0 8px", color: "#302f28" }}>{selectedTicket.title}</h2>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", marginBottom: "12px" }}>
                <span className={getPriorityClass(selectedTicket.priority)}>{selectedTicket.priority || "Medium"}</span>
                <span className={getStatusClass(selectedTicket.status)}>{selectedTicket.status || "Open"}</span>
                <EscalationBadge ticket={selectedTicket} />
              </div>
              <p style={{ margin: 0, color: "#625f53", lineHeight: 1.65, whiteSpace: "pre-wrap" }}>
                {selectedTicket.description || "No description provided."}
              </p>
            </div>
            <div style={{ minWidth: "210px", display: "grid", gap: "8px", fontSize: "12px", color: "#666456" }}>
              <div><strong>Employee ID:</strong> {selectedTicket.employee_id}</div>
              <div><strong>Support Staff ID:</strong> {selectedTicket.support_staff_id || "Not assigned"}</div>
              <div><strong>Category:</strong> {selectedTicket.category || "Not assigned"}</div>
              <div><strong>Created:</strong> {selectedTicket.created_at ? new Date(selectedTicket.created_at).toLocaleString("en-IN") : "—"}</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px", paddingTop: "15px", borderTop: "1px solid #eee8da" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#666456" }}>
              Status
              <select
                value={selectedTicket.status || "Open"}
                onChange={(event) => updateTicketStatus(selectedTicket.id, event.target.value)}
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12px", fontWeight: "650", color: "#666456" }}>
              Priority
              <select
                value={selectedTicket.priority || "Medium"}
                onChange={(event) => updateTicketPriority(selectedTicket.id, event.target.value)}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </label>
          </div>
        </div>

        <div className="glass-card">
          <div className="section-heading">
            <div>
              <h2>Ticket Conversation</h2>
              <p>Messages between the employee, assigned support staff, management and Admin.</p>
            </div>
            <button type="button" className="view-all" onClick={() => fetchTicketMessages(selectedTicket.id)}>↻ Refresh</button>
          </div>

          <div style={{ minHeight: "260px", maxHeight: "480px", overflowY: "auto", padding: "16px", background: "#f7f5ee", border: "1px solid #e8e2d5", borderRadius: "12px", marginBottom: "14px" }}>
            {ticketMessages.length === 0 ? (
              <div style={{ textAlign: "center", padding: "75px 15px", color: "#888575", fontSize: "13px" }}>
                No messages in this ticket yet.
              </div>
            ) : (
              ticketMessages.map((chatMessage) => {
                const isMine = Number(chatMessage.user_id) === Number(localStorage.getItem("user_id"));
                const attachmentUrl = chatMessage.attachment_url
                  ? `http://127.0.0.1:8000${chatMessage.attachment_url}`
                  : null;
                return (
                  <div key={chatMessage.id} style={{ display: "flex", justifyContent: isMine ? "flex-end" : "flex-start", marginBottom: "12px" }}>
                    <div style={{ maxWidth: "75%", minWidth: "90px", padding: "11px 14px", borderRadius: isMine ? "13px 4px 13px 13px" : "4px 13px 13px 13px", background: isMine ? "#e9eddf" : "#ffffff", border: "1px solid #e8e2d7", boxShadow: "0 1px 4px rgba(0,0,0,0.04)" }}>
                      <strong style={{ display: "block", fontSize: "11px", color: "#53633a", marginBottom: "5px" }}>{chatMessage.sender_name || "User"}</strong>
                      {chatMessage.content && (
                        <div style={{ fontSize: "13px", color: "#424238", lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{chatMessage.content}</div>
                      )}
                      {attachmentUrl && chatMessage.attachment_type === "image" && (
                        <img
                          src={attachmentUrl}
                          alt="Ticket attachment"
                          onClick={() => setZoomedImage(attachmentUrl)}
                          style={{ display: "block", maxWidth: "280px", maxHeight: "260px", objectFit: "contain", marginTop: "8px", borderRadius: "8px", cursor: "zoom-in" }}
                        />
                      )}
                      {attachmentUrl && chatMessage.attachment_type === "video" && (
                        <video src={attachmentUrl} controls style={{ display: "block", maxWidth: "300px", maxHeight: "260px", marginTop: "8px", borderRadius: "8px" }} />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={sendTicketMessage} style={{ display: "flex", gap: "9px", alignItems: "flex-end", flexWrap: "wrap" }}>
            <textarea
              value={ticketMessageText}
              onChange={(event) => setTicketMessageText(event.target.value)}
              placeholder="Write a message in this ticket..."
              rows={2}
              style={{ flex: "1 1 280px", minHeight: "48px", padding: "12px 14px", border: "1px solid #e3ddcf", borderRadius: "10px", background: "#faf9f5", resize: "vertical", fontFamily: "inherit", fontSize: "13px" }}
            />
            <input
              ref={ticketFileInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleTicketAttachmentChange}
              style={{ display: "none" }}
            />
            <button
              type="button"
              onClick={() => ticketFileInputRef.current?.click()}
              style={{ border: "1px solid #ded8ca", borderRadius: "9px", padding: "12px 14px", background: "#fff", color: "#53633a", cursor: "pointer", fontWeight: "650" }}
            >
              + Attach
            </button>
            <button
              type="submit"
              disabled={!ticketMessageText.trim() && !ticketAttachment}
              style={{ border: "none", borderRadius: "9px", padding: "13px 20px", background: "#687744", color: "#fff", cursor: "pointer", fontWeight: "700", opacity: (!ticketMessageText.trim() && !ticketAttachment) ? 0.55 : 1 }}
            >
              Send
            </button>
          </form>

          {ticketAttachmentPreview && (
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "12px", padding: "10px", background: "#f7f5ee", borderRadius: "9px" }}>
              {ticketAttachment?.type.startsWith("image/") ? (
                <img src={ticketAttachmentPreview} alt="Attachment preview" style={{ width: "70px", height: "60px", objectFit: "cover", borderRadius: "7px" }} />
              ) : (
                <span style={{ fontSize: "12px", color: "#666456" }}>{ticketAttachment?.name}</span>
              )}
              <button type="button" onClick={removeTicketAttachment} style={{ border: "none", background: "transparent", color: "#a33f31", cursor: "pointer", fontWeight: "650" }}>Remove attachment</button>
            </div>
          )}
        </div>

        {zoomedImage && (
          <div
            onClick={() => setZoomedImage(null)}
            style={{ position: "fixed", inset: 0, zIndex: 4000, background: "rgba(0,0,0,0.82)", display: "flex", alignItems: "center", justifyContent: "center", padding: "25px", cursor: "zoom-out" }}
          >
            <img src={zoomedImage} alt="Full-size ticket attachment" style={{ maxWidth: "92vw", maxHeight: "92vh", objectFit: "contain", borderRadius: "10px" }} />
          </div>
        )}
      </>
    );
  };

  const renderArchive = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Archived Tickets</h1>
          <p>Review and restore resolved or closed tickets.</p>
        </div>
        <button
          type="button"
          onClick={fetchArchivedTickets}
          style={{
            border: "none",
            borderRadius: "8px",
            padding: "10px 15px",
            background: "#0f7a4a",
            color: "#fff",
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
            <div>▣</div>
            <h2>
              {archivedTickets.length === 0
                ? "Archive is empty"
                : "No archived tickets found"}
            </h2>
            <p>Archived resolved or closed tickets will appear here.</p>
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
                        onClick={() => requestArchiveAction("restore", ticket)}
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
    </>
  );

  const renderAuditLogs = () => (
  <>
    <div className="page-heading">
      <div>
        <h1>Audit Logs</h1>
        <p>Track important activities in the Ressolve system</p>
      </div>
    </div>

    <div className="glass-card">
      {auditLogs.length === 0 ? (
        <div className="empty-state">
          <div>▤</div>
          <h2>No audit logs</h2>
          <p>No activities have been recorded yet.</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>User ID</th>
                <th>Action</th>
                <th>Details</th>
                <th>Date & Time</th>
              </tr>
            </thead>

            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td>#{log.id}</td>
                  <td>{log.user_id || "System"}</td>
                  <td>
                    <strong>{log.action}</strong>
                  </td>
                  <td>
                    {log.details || "No details"}
                  </td>
                  <td>
                    {log.created_at
                      ? new Date(
                          log.created_at
                        ).toLocaleString("en-IN")
                      : "-"}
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
  const renderPlaceholder = (title, icon) => (
    <>
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>Manage the Ressolve platform</p>
        </div>
      </div>

      <div className="glass-card empty-state">
        <div className="empty-large-icon">
          {icon}
        </div>
        <h2>{title}</h2>
        <p>
          This section will be developed as we continue
          building Ressolve.
        </p>
      </div>
    </>
  );

  const renderContent = () => {
    switch (activeSection) {
      case "users":
        return renderUsers();

      case "tickets":
        return renderTickets();

      case "ticket-detail":
        return renderTicketDetails();

      case "archive":
        return renderArchive();

      case "audit":
        return renderAuditLogs();

      case "management-chat":
        return (
          <ManagementGroupChat
            onTicketClick={(ticketId) => openTicketById(ticketId)}
          />
        );

      case "settings":
        return renderPlaceholder("Settings", "⚙");

      default:
        return renderDashboard();
    }
  };

  const navigate = (section) => {
    setActiveSection(section);
    setMessage("");
    setSearchTerm("");
  };

  return (
    <div className="admin-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">R</div>

          <div>
            <h1>Ressolve</h1>
            <span>Admin Panel</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <button
            className={
              activeSection === "dashboard"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("dashboard")}
          >
            <span className="nav-icon">▦</span>
            Dashboard
          </button>

          <button
            className={
              activeSection === "users"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("users")}
          >
            <span className="nav-icon">♟</span>
            Users
          </button>

          <button
            className={
              activeSection === "tickets"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("tickets")}
          >
            <span className="nav-icon">▱</span>
            Tickets
          </button>

          <button
            className={
              activeSection === "management-chat"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("management-chat")}
          >
            <span className="nav-icon">✉</span>
            Management Chat
          </button>

          {canManageArchive && (
            <button
              className={
                activeSection === "archive"
                  ? "nav-item active"
                  : "nav-item"
              }
              onClick={async () => {
                navigate("archive");
                await fetchArchivedTickets();
              }}
            >
              <span className="nav-icon">▣</span>
              Archive
            </button>
          )}

          <button
            className={
              activeSection === "audit"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("audit")}
          >
            <span className="nav-icon">▤</span>
            Audit Logs
          </button>

          <button
            className={
              activeSection === "settings"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("settings")}
          >
            <span className="nav-icon">⚙</span>
            Settings
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-divider"></div>

          <button
            className="logout-button"
            onClick={handleLogout}
          >
            <span className="nav-icon">↪</span>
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
              placeholder="Search users, tickets, or anything..."
              value={searchTerm}
              onChange={(e) =>
                setSearchTerm(e.target.value)
              }
            />
          </div>

          <div className="topbar-right">
            <div style={{ position: "relative" }}>
              <button
                type="button"
                className="notification-button"
                title="Notifications"
                onClick={() => setShowNotifications((current) => !current)}
                style={{ position: "relative" }}
              >
                ♧
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: "-5px",
                      right: "-5px",
                      minWidth: "18px",
                      height: "18px",
                      padding: "0 4px",
                      borderRadius: "20px",
                      background: "#dc2626",
                      color: "#ffffff",
                      fontSize: "10px",
                      fontWeight: "700",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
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
                    top: "48px",
                    right: "0",
                    width: "350px",
                    maxHeight: "420px",
                    overflowY: "auto",
                    background: "#ffffff",
                    border: "1px solid #e5e6eb",
                    borderRadius: "14px",
                    boxShadow: "0 15px 40px rgba(20,22,30,0.15)",
                    zIndex: 5000,
                  }}
                >
                  <div
                    style={{
                      padding: "15px 17px",
                      borderBottom: "1px solid #eeeeee",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <strong style={{ fontSize: "14px", color: "#171923" }}>
                      Notifications
                    </strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsAsRead}
                        style={{
                          border: "none",
                          background: "none",
                          color: "#0f7a4a",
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
                    <div style={{ padding: "35px 20px", textAlign: "center", color: "#8a8d96", fontSize: "12px" }}>
                      No notifications
                    </div>
                  ) : (
                    notifications.map((notification) => {
                      const notificationType = notification.notification_type || "";
                      const isEscalationNotification = notificationType.startsWith("ticket_escalated_");
                      const isSlaNotification = notificationType.startsWith("sla_") || isEscalationNotification;
                      return (
                        <button
                          type="button"
                          key={notification.id}
                          onClick={() => handleNotificationClick(notification)}
                          style={{
                            display: "block",
                            width: "100%",
                            textAlign: "left",
                            padding: "14px 17px",
                            border: "none",
                            borderBottom: "1px solid #f0f0f2",
                            cursor: "pointer",
                            background: notification.is_read ? "#ffffff" : "#f0fdf4",
                          }}
                        >
                          <strong style={{ display: "block", fontSize: "12px", color: isSlaNotification ? "#b45309" : "#252832" }}>
                            {isSlaNotification ? "⚠ " : ""}{notification.title}
                          </strong>
                          <p style={{ margin: "6px 0 0", fontSize: "11px", lineHeight: "1.5", color: "#777b85" }}>
                            {notification.message}
                          </p>
                          {notification.created_at && (
                            <small style={{ display: "block", marginTop: "6px", color: "#999" }}>
                              {new Date(notification.created_at).toLocaleString("en-IN")}
                            </small>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="profile">
              <div className="profile-avatar">
                {getInitials(
                  localStorage.getItem("name") ||
                    localStorage.getItem("username") ||
                    "Admin"
                )}
              </div>

              <div className="profile-info">
                <strong>
                  {localStorage.getItem("name") ||
                    localStorage.getItem("username") ||
                    "Admin"}
                </strong>
                <span>
                  {localStorage.getItem("professional_role") ||
                    "Administrator"}
                </span>
              </div>

              <span className="profile-arrow">⌄</span>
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

        {archiveModal && (
          <div
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !archiveProcessing) {
                setArchiveModal(null);
              }
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 3000,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "20px",
              background: "rgba(25, 27, 22, 0.48)",
              backdropFilter: "blur(3px)",
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="archive-modal-title"
              style={{
                width: "100%",
                maxWidth: "440px",
                background: "#fffdf8",
                border: "1px solid #e8e0d0",
                borderRadius: "18px",
                boxShadow: "0 24px 70px rgba(0,0,0,0.22)",
                padding: "28px",
                color: "#302f28",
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
                  background: archiveModal.type === "archive" ? "#fff0d5" : "#dcfce7",
                  color: archiveModal.type === "archive" ? "#8a4b08" : "#166534",
                  fontSize: "23px",
                  marginBottom: "18px",
                }}
              >
                {archiveModal.type === "archive" ? "▣" : "↩"}
              </div>

              <h2
                id="archive-modal-title"
                style={{ margin: "0 0 10px", fontSize: "22px", fontWeight: 750 }}
              >
                {archiveModal.type === "archive" ? "Archive ticket?" : "Restore ticket?"}
              </h2>

              <p style={{ margin: "0 0 10px", color: "#666456", lineHeight: 1.6 }}>
                {archiveModal.type === "archive"
                  ? "This ticket will be moved from active tickets to the Archive section. You can restore it later."
                  : "This ticket will be moved back to the active tickets list."}
              </p>

              <div
                style={{
                  background: "#f4f0e6",
                  borderRadius: "10px",
                  padding: "12px 14px",
                  margin: "16px 0 24px",
                }}
              >
                <strong>Ticket #{archiveModal.ticket.id}</strong>
                <div style={{ marginTop: "4px", color: "#666456", overflowWrap: "anywhere" }}>
                  {archiveModal.ticket.title}
                </div>
                <div style={{ marginTop: "7px", fontSize: "12px", color: "#777363" }}>
                  Status: {archiveModal.ticket.status || "Unknown"}
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  disabled={archiveProcessing}
                  onClick={() => setArchiveModal(null)}
                  style={{
                    border: "1px solid #ded8ca",
                    borderRadius: "9px",
                    padding: "10px 16px",
                    background: "#ffffff",
                    color: "#4b493f",
                    cursor: archiveProcessing ? "not-allowed" : "pointer",
                    fontWeight: "600",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={archiveProcessing}
                  onClick={confirmArchiveAction}
                  style={{
                    border: "none",
                    borderRadius: "9px",
                    padding: "10px 16px",
                    background: archiveModal.type === "archive" ? "#6b7545" : "#287448",
                    color: "#ffffff",
                    cursor: archiveProcessing ? "wait" : "pointer",
                    fontWeight: "700",
                    opacity: archiveProcessing ? 0.75 : 1,
                  }}
                >
                  {archiveProcessing
                    ? "Please wait..."
                    : archiveModal.type === "archive"
                      ? "Yes, Archive"
                      : "Yes, Restore"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AdminDashboard;