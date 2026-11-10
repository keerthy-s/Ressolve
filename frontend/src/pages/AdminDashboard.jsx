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
  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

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

  const [selectedTicket, setSelectedTicket] = useState(null);
  const [ticketMessages, setTicketMessages] = useState([]);
  const [ticketMessageText, setTicketMessageText] = useState("");
  const [ticketAttachment, setTicketAttachment] = useState(null);
  const [ticketAttachmentPreview, setTicketAttachmentPreview] = useState(null);
  const [zoomedImage, setZoomedImage] = useState(null);
  const ticketFileInputRef = useRef(null);
  const ticketConversationRef = useRef(null);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    onLogout();
  };

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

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
        await openTicketById(Number(ticketIdMatch[1]));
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
      setMessage(error.response?.data?.detail || "Unable to load users.");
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
        error.response?.data?.detail || "Unable to load professional roles."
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
      setMessage(error.response?.data?.detail || "Unable to load tickets.");
    }
  };

  useEffect(() => {
    if (activeSection !== "ticket-detail") return;

    const frame = requestAnimationFrame(() => {
      const conversation = ticketConversationRef.current;
      if (conversation) {
        conversation.scrollTop = conversation.scrollHeight;
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [ticketMessages, activeSection]);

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
          axios.get("http://127.0.0.1:8000/tickets/", {
            headers: getHeaders(),
          }),
          axios.get("http://127.0.0.1:8000/tickets/archived", {
            headers: getHeaders(),
          }),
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
        error.response?.data?.detail || "Unable to load archived tickets."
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
        { headers: getHeaders() }
      );
      setAuditLogs(response.data);
    } catch (error) {
      console.error(error);
      setMessage(error.response?.data?.detail || "Unable to load audit logs.");
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchProfessionalRoles();
    fetchTickets();
    fetchAuditLogs();
    fetchNotifications();

    const notificationInterval = setInterval(fetchNotifications, 10000);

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
        error.response?.data?.detail || "Unable to update user status."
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
        error.response?.data?.detail || "Unable to update user role."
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
        error.response?.data?.detail || "Unable to update ticket status."
      );
    }
  };

  const updateTicketPriority = async (ticketId, priority) => {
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
        error.response?.data?.detail || "Unable to update ticket priority."
      );
    }
  };

  const filteredUsers = users.filter((user) => {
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
      String(ticket.title || "").toLowerCase().includes(search) ||
      String(ticket.id).includes(search) ||
      String(ticket.employee_id).includes(search) ||
      String(ticket.category || "").toLowerCase().includes(search)
    );
  });

  const filteredArchivedTickets = archivedTickets.filter((ticket) => {
    const search = searchTerm.toLowerCase();

    return (
      String(ticket.id).includes(search) ||
      String(ticket.title || "").toLowerCase().includes(search) ||
      String(ticket.employee_id ?? "").toLowerCase().includes(search) ||
      String(ticket.category || "").toLowerCase().includes(search) ||
      String(ticket.status || "").toLowerCase().includes(search) ||
      String(ticket.priority || "").toLowerCase().includes(search)
    );
  });

  const totalUsers = users.length;
  const activeUsers = users.filter((user) => user.is_active).length;
  const totalTickets = tickets.length;

  const openTickets = tickets.filter(
    (ticket) =>
      !ticket.status ||
      ticket.status === "Open" ||
      ticket.status === "In Progress"
  ).length;

  const resolvedTickets = tickets.filter(
    (ticket) => ticket.status === "Resolved" || ticket.status === "Closed"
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
                ? `${Math.round((activeUsers / totalUsers) * 100)}% of users`
                : "0% of users"}
            </small>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">◷</div>
          <div className="stat-content">
            <span>Open Tickets</span>
            <strong>{openTickets}</strong>
            <small>{resolvedTickets} resolved / closed</small>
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
              <span>{Math.ceil(totalTickets / 2)}</span>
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
                              (ticket) =>
                                !ticket.status || ticket.status === "Open"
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
                              (ticket) => ticket.status === "In Progress"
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
                              (ticket) => ticket.status === "Resolved"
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
                              (ticket) => ticket.status === "Closed"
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
                  #2878f0 0deg ${(adminCount * 360) / Math.max(totalUsers, 1)}deg,
                  #d4ff24 ${(adminCount * 360) / Math.max(totalUsers, 1)}deg ${((adminCount + managerCount) * 360) / Math.max(totalUsers, 1)}deg,
                  #35c98a ${((adminCount + managerCount) * 360) / Math.max(totalUsers, 1)}deg ${((adminCount + managerCount + supportCount) * 360) / Math.max(totalUsers, 1)}deg,
                  #8493a8 ${((adminCount + managerCount + supportCount) * 360) / Math.max(totalUsers, 1)}deg 360deg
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
            <div className="empty-mini">No tickets available.</div>
          ) : (
            <div className="mini-table">
              <div className="mini-table-head">
                <span>ID</span>
                <span>Title</span>
                <span>Priority</span>
                <span>Status</span>
              </div>

              {tickets.slice(0, 5).map((ticket) => (
                <div className="mini-table-row" key={ticket.id}>
                  <span>#{ticket.id}</span>
                  <span>{ticket.title}</span>

                  <span>
                    <b className={getPriorityClass(ticket.priority)}>
                      {ticket.priority || "Medium"}
                    </b>
                  </span>

                  <span>
                    <b className={getStatusClass(ticket.status)}>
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
            <div className="empty-mini">No users available.</div>
          ) : (
            <div className="recent-users">
              {users.slice(-5).reverse().map((user) => (
                <div className="recent-user" key={user.id}>
                  <div className="user-avatar">{getInitials(user.name)}</div>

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
                    {user.is_active ? "Active" : "Inactive"}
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
      <div
        className="page-heading"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "16px",
          flexWrap: "wrap",
        }}
      >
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
        <div
          className="glass-card"
          style={{ marginBottom: "20px", padding: "24px" }}
        >
          <div style={{ marginBottom: "18px" }}>
            <h2 style={{ margin: 0, fontSize: "19px", color: "#34352d" }}>
              Create New Account
            </h2>
            <p style={{ margin: "6px 0 0", color: "#888575", fontSize: "13px" }}>
              Create a login account and assign its system and professional roles.
            </p>
          </div>

          <form onSubmit={handleCreateUser}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: "15px",
              }}
            >
              <label className="admin-form-label">
                Full Name
                <input
                  type="text"
                  value={newUser.name}
                  onChange={(event) =>
                    updateNewUserField("name", event.target.value)
                  }
                  placeholder="Enter full name"
                  autoComplete="name"
                  required
                  maxLength={150}
                />
              </label>

              <label className="admin-form-label">
                Username
                <input
                  type="text"
                  value={newUser.username}
                  onChange={(event) =>
                    updateNewUserField("username", event.target.value)
                  }
                  placeholder="Choose a username"
                  autoComplete="username"
                  required
                  maxLength={100}
                />
              </label>

              <label className="admin-form-label">
                Email Address
                <input
                  type="email"
                  value={newUser.email}
                  onChange={(event) =>
                    updateNewUserField("email", event.target.value)
                  }
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </label>

              <label className="admin-form-label">
                System Role
                <select
                  value={newUser.role}
                  onChange={(event) =>
                    updateNewUserField("role", event.target.value)
                  }
                  required
                >
                  <option value="Employee">Employee</option>
                  <option value="Support Staff">Support Staff</option>
                  <option value="Manager">Manager</option>
                  <option value="Admin">Admin</option>
                </select>
              </label>

              <label className="admin-form-label">
                Professional Role (Optional)
                <select
                  value={newUser.professional_role_id}
                  onChange={(event) =>
                    updateNewUserField(
                      "professional_role_id",
                      event.target.value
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
              </label>

              <label className="admin-form-label">
                Initial Password
                <input
                  type="password"
                  value={newUser.password}
                  onChange={(event) =>
                    updateNewUserField("password", event.target.value)
                  }
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                />
              </label>

              <label className="admin-form-label">
                Confirm Password
                <input
                  type="password"
                  value={newUserConfirmPassword}
                  onChange={(event) =>
                    setNewUserConfirmPassword(event.target.value)
                  }
                  placeholder="Re-enter initial password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                />
              </label>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                marginTop: "20px",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setShowCreateUserForm(false);
                  setNewUser({
                    name: "",
                    username: "",
                    email: "",
                    role: "Employee",
                    professional_role_id: "",
                    password: "",
                  });
                  setNewUserConfirmPassword("");
                }}
                disabled={createUserLoading}
              >
                Cancel
              </button>

              <button type="submit" disabled={createUserLoading}>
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
                        onChange={(event) =>
                          updateRole(user.id, event.target.value)
                        }
                        disabled={user.username === "admin"}
                      >
                        <option value="Employee">Employee</option>
                        <option value="Support Staff">Support Staff</option>
                        <option value="Manager">Manager</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </td>

                    <td>
                      <select
                        value={user.professional_role_id ?? ""}
                        onChange={(event) =>
                          updateProfessionalRole(user.id, event.target.value)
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
                        {user.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      {user.username === "admin" ? (
                        <span className="protected">Protected</span>
                      ) : (
                        <button
                          className={
                            user.is_active
                              ? "table-action deactivate"
                              : "table-action activate"
                          }
                          onClick={() =>
                            updateStatus(user.id, !user.is_active)
                          }
                        >
                          {user.is_active ? "Deactivate" : "Activate"}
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
                      <strong>#{ticket.id}</strong>
                      <br />
                      <span className="ticket-title">{ticket.title}</span>
                      <br />
                      <EscalationBadge ticket={ticket} />
                    </td>

                    <td>{ticket.employee_id}</td>
                    <td>{ticket.category || "Not assigned"}</td>

                    <td>
                      <select
                        value={ticket.priority || "Medium"}
                        onChange={(event) =>
                          updateTicketPriority(ticket.id, event.target.value)
                        }
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Critical">Critical</option>
                      </select>
                    </td>

                    <td>
                      <select
                        value={ticket.status || "Open"}
                        onChange={(event) =>
                          updateTicketStatus(ticket.id, event.target.value)
                        }
                      >
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Resolved">Resolved</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </td>

                    <td>
                      <span className="description-cell">
                        {ticket.description}
                      </span>
                    </td>

                    <td>
                      <div
                        style={{
                          display: "flex",
                          gap: "7px",
                          flexWrap: "wrap",
                        }}
                      >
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
                              onClick={() =>
                                requestArchiveAction("archive", ticket)
                              }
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

  const renderTicketDetails = () => {
    if (!selectedTicket) {
      return (
        <div className="glass-card">
          <p>No ticket selected.</p>
          <button
            type="button"
            onClick={() => setActiveSection("tickets")}
          >
            Back to Tickets
          </button>
        </div>
      );
    }

    return (
      <div
        className="admin-ticket-detail-layout"
        style={{
          height: "calc(100vh - 105px)",
          minHeight: "0",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          overflow: "hidden",
        }}
      >
        <div
          className="page-heading"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "15px",
            marginBottom: 0,
            flex: "0 0 auto",
          }}
        >
          <div>
            <h1>Ticket #{selectedTicket.id}</h1>
            <p>{selectedTicket.title}</p>
          </div>

          <button
            type="button"
            onClick={returnToTicketList}
            style={{
              border: "1px solid #ded8ca",
              borderRadius: "9px",
              padding: "10px 16px",
              background: "#fff",
              color: "#4b493f",
              cursor: "pointer",
              fontWeight: "650",
            }}
          >
            ← Back to Tickets
          </button>
        </div>

        <div
          className="glass-card"
          style={{
            marginBottom: 0,
            padding: "10px 18px",
            flex: "0 0 auto",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ minWidth: "220px", flex: 1 }}>
              <h2 style={{ margin: "0 0 5px", color: "#f4f7fb", fontSize: "19px" }}>
                {selectedTicket.title}
              </h2>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "9px",
                  flexWrap: "wrap",
                  marginBottom: 0,
                  color: "#d4ff24",
                  fontSize: "13px",
                  fontWeight: "700",
                }}
              >
                <span>
                  Employee: {selectedTicket.employee_name || selectedTicket.employee?.name || users.find((user) => Number(user.id) === Number(selectedTicket.employee_id))?.name || `User #${selectedTicket.employee_id}`}
                </span>
              </div>
            </div>

            <div
              style={{
                flex: "0 0 auto",
                color: "#9aa7b8",
                fontSize: "12px",
                textAlign: "right",
                whiteSpace: "nowrap",
              }}
            >
              <strong style={{ color: "#cbd5e1" }}>Created:</strong>{" "}
              {selectedTicket.created_at
                ? new Date(selectedTicket.created_at).toLocaleString("en-IN")
                : "—"}
            </div>
          </div>
        </div>

        <div
          className="glass-card"
          style={{
            flex: "1 1 auto",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            padding: "16px 18px",
            overflow: "hidden",
          }}
        >
          <div
            className="section-heading"
            style={{ marginBottom: "8px", flex: "0 0 auto" }}
          >
            <div>
              <h2>Ticket Conversation</h2>
              <p>
                Messages between the employee, assigned support staff,
                management and Admin.
              </p>
            </div>

            <button
              type="button"
              className="view-all"
              onClick={() => fetchTicketMessages(selectedTicket.id)}
            >
              ↻ Refresh
            </button>
          </div>

          <div
            ref={ticketConversationRef}
            style={{
              flex: "1 1 auto",
              minHeight: 0,
              overflowY: "auto",
              padding: "28px",
              background: "#080c13",
              border: "1px solid #29364a",
              borderRadius: "12px",
              marginBottom: "12px",
              overscrollBehavior: "contain",
            }}
          >
            {ticketMessages.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "75px 15px",
                  color: "#9aa7b8",
                  fontSize: "13px",
                }}
              >
                No messages in this ticket yet.
              </div>
            ) : (
              ticketMessages.map((chatMessage) => {
                const isMine =
                  Number(chatMessage.user_id) ===
                  Number(localStorage.getItem("user_id"));

                const attachmentUrl = chatMessage.attachment_url
                  ? `http://127.0.0.1:8000${chatMessage.attachment_url}`
                  : null;

                const senderName = chatMessage.sender_name || "User";
                const senderInitials = senderName
                  .split(/\\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase())
                  .join("");

                const messageDate = chatMessage.created_at || chatMessage.sent_at;
                const messageTime = messageDate
                  ? new Date(messageDate).toLocaleString([], {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "";

                return (
                  <div
                    key={chatMessage.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "12px",
                      width: "100%",
                      marginBottom: "16px",
                      padding: "2px 4px",
                      textAlign: "left",
                      boxSizing: "border-box",
                    }}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        flex: "0 0 38px",
                        width: "38px",
                        height: "38px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: "50%",
                        background: isMine ? "#18365d" : "#192536",
                        border: "1px solid #2b405b",
                        color: isMine ? "#d4ff24" : "#9fc4ff",
                        fontSize: "13px",
                        fontWeight: 750,
                        marginTop: "2px",
                      }}
                    >
                      {senderInitials || "U"}
                    </div>

                    <div style={{ minWidth: 0, flex: "1 1 auto" }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          flexWrap: "wrap",
                          columnGap: "9px",
                          rowGap: "2px",
                          marginBottom: "3px",
                        }}
                      >
                        <strong
                          style={{
                            color: isMine ? "#d4ff24" : "#eaf1fb",
                            fontSize: "14px",
                            fontWeight: 700,
                          }}
                        >
                          {senderName}
                        </strong>
                        {messageTime && (
                          <span
                            style={{
                              color: "#8493a8",
                              fontSize: "11px",
                              fontWeight: 400,
                            }}
                          >
                            {messageTime}
                          </span>
                        )}
                      </div>

                      {chatMessage.content && (
                        <div
                          style={{
                            display: "inline-block",
                            width: "fit-content",
                            maxWidth: "min(620px, 100%)",
                            marginTop: "4px",
                            padding: "8px 11px",
                            borderRadius: "4px 12px 12px 12px",
                            background: isMine ? "linear-gradient(135deg, #1558c9, #216de0)" : "#182231",
                            border: isMine ? "1px solid #2878f0" : "1px solid #29364a",
                            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
                            fontSize: "13px",
                            fontWeight: 400,
                            color: "#f4f7fb",
                            lineHeight: 1.45,
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                            boxSizing: "border-box",
                            verticalAlign: "top",
                          }}
                        >
                          {chatMessage.content}
                        </div>
                      )}

                      {attachmentUrl &&
                        chatMessage.attachment_type === "image" && (
                          <img
                            src={attachmentUrl}
                            alt="Ticket attachment"
                            onClick={() => setZoomedImage(attachmentUrl)}
                            style={{
                              display: "block",
                              maxWidth: "420px",
                              maxHeight: "360px",
                              objectFit: "contain",
                              marginTop: "8px",
                              borderRadius: "8px",
                              cursor: "zoom-in",
                            }}
                          />
                        )}

                      {attachmentUrl &&
                        chatMessage.attachment_type === "video" && (
                          <video
                            src={attachmentUrl}
                            controls
                            style={{
                              display: "block",
                              maxWidth: "440px",
                              maxHeight: "360px",
                              marginTop: "8px",
                              borderRadius: "8px",
                            }}
                          />
                        )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={sendTicketMessage}
            style={{
              display: "flex",
              gap: "9px",
              alignItems: "flex-end",
              flexWrap: "nowrap",
              flex: "0 0 auto",
            }}
          >
            <textarea
              value={ticketMessageText}
              onChange={(event) => setTicketMessageText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="Write a message in this ticket..."
              rows={2}
              style={{
                flex: "1 1 280px",
                minHeight: "48px",
                padding: "12px 14px",
                border: "1px solid #29364a",
                borderRadius: "10px",
                background: "#0d121c",
                color: "#f4f7fb",
                resize: "none",
                fontFamily: "inherit",
                fontSize: "13px",
              }}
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
              style={{
                border: "1px solid #2878f0",
                borderRadius: "9px",
                padding: "12px 14px",
                background: "#151e2b",
                color: "#d4ff24",
                cursor: "pointer",
                fontWeight: "650",
              }}
            >
              + Attach
            </button>

            <button
              type="submit"
              disabled={!ticketMessageText.trim() && !ticketAttachment}
              style={{
                border: "none",
                borderRadius: "9px",
                padding: "13px 20px",
                background: "linear-gradient(135deg, #1558c9, #2878f0)",
                color: "#ffffff",
                cursor: "pointer",
                fontWeight: "700",
                opacity:
                  !ticketMessageText.trim() && !ticketAttachment ? 0.55 : 1,
              }}
            >
              Send
            </button>
          </form>

          {ticketAttachmentPreview && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginTop: "12px",
                padding: "10px",
                background: "#151e2b",
                border: "1px solid #29364a",
                borderRadius: "9px",
              }}
            >
              {ticketAttachment?.type.startsWith("image/") ? (
                <img
                  src={ticketAttachmentPreview}
                  alt="Attachment preview"
                  style={{
                    width: "70px",
                    height: "60px",
                    objectFit: "cover",
                    borderRadius: "7px",
                  }}
                />
              ) : (
                <span style={{ fontSize: "12px", color: "#cbd5e1" }}>
                  {ticketAttachment?.name}
                </span>
              )}

              <button
                type="button"
                onClick={removeTicketAttachment}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#d4ff24",
                  cursor: "pointer",
                  fontWeight: "650",
                }}
              >
                Remove attachment
              </button>
            </div>
          )}
        </div>

        {zoomedImage && (
          <div
            onClick={() => setZoomedImage(null)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 4000,
              background: "rgba(0,0,0,0.82)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "25px",
              cursor: "zoom-out",
            }}
          >
            <img
              src={zoomedImage}
              alt="Full-size ticket attachment"
              style={{
                maxWidth: "92vw",
                maxHeight: "92vh",
                objectFit: "contain",
                borderRadius: "10px",
              }}
            />
          </div>
        )}
      </div>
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
            <div>◷</div>
            <h2>No audit logs available</h2>
            <p>System activities will appear here.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Action</th>
                  <th>Details</th>
                  <th>Date and Time</th>
                </tr>
              </thead>

              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      {log.user_name || log.username || log.user_id || "System"}
                    </td>
                    <td>{log.action || "Activity"}</td>
                    <td>{log.details || log.description || "—"}</td>
                    <td>
                      {log.created_at
                        ? new Date(log.created_at).toLocaleString("en-IN")
                        : "—"}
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

  const renderNotifications = () => (
    <>
      <div className="page-heading">
        <div>
          <h1>Notifications</h1>
          <p>Stay updated on activity across Ressolve.</p>
        </div>

        <button
          type="button"
          onClick={markAllNotificationsAsRead}
          disabled={unreadCount === 0}
        >
          Mark all as read
        </button>
      </div>

      <div className="glass-card">
        {notifications.length === 0 ? (
          <div className="empty-state">
            <div>♧</div>
            <h2>No notifications</h2>
            <p>You are all caught up.</p>
          </div>
        ) : (
          <div className="notification-list">
            {notifications.map((notification) => (
              <button
                type="button"
                key={notification.id}
                onClick={() => handleNotificationClick(notification)}
                className={`notification-item ${
                  notification.is_read ? "read" : "unread"
                }`}
              >
                <div>
                  <strong>{notification.title || "Notification"}</strong>
                  <p>{notification.message}</p>
                  <small>
                    {notification.created_at
                      ? new Date(notification.created_at).toLocaleString(
                          "en-IN"
                        )
                      : ""}
                  </small>
                </div>
                {!notification.is_read && <span>New</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );

  const renderManagementChat = () => (
    <div className="management-chat-section">
      <div className="page-heading">
        <div>
          <h1>Management Group Chat</h1>
          <p>Communication between Admins and Managers.</p>
        </div>
      </div>
      <ManagementGroupChat />
    </div>
  );

  const renderContent = () => {
    switch (activeSection) {
      case "dashboard":
        return renderDashboard();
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
      case "notifications":
        return renderNotifications();
      case "management-chat":
        return renderManagementChat();
      default:
        return renderDashboard();
    }
  };

  return (
    <div className="admin-dashboard">
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <h2>Ressolve</h2>
          <span>ADMIN PANEL</span>
        </div>

        <nav className="sidebar-nav">
          <button
            className={activeSection === "dashboard" ? "active" : ""}
            onClick={() => setActiveSection("dashboard")}
          >
            <span>▦</span>
            Dashboard
          </button>

          <button
            className={activeSection === "users" ? "active" : ""}
            onClick={() => setActiveSection("users")}
          >
            <span>♟</span>
            User Management
          </button>

          <button
            className={activeSection === "tickets" ? "active" : ""}
            onClick={() => {
              setActiveSection("tickets");
              fetchTickets();
            }}
          >
            <span>▱</span>
            Ticket Management
          </button>

          <button
            className={activeSection === "archive" ? "active" : ""}
            onClick={() => {
              setActiveSection("archive");
              fetchArchivedTickets();
            }}
          >
            <span>▣</span>
            Archived Tickets
          </button>

          <button
            className={activeSection === "audit" ? "active" : ""}
            onClick={() => {
              setActiveSection("audit");
              fetchAuditLogs();
            }}
          >
            <span>◷</span>
            Audit Logs
          </button>

          <button
            className={activeSection === "notifications" ? "active" : ""}
            onClick={() => {
              setActiveSection("notifications");
              fetchNotifications();
            }}
          >
            <span>♧</span>
            Notifications
            {unreadCount > 0 && (
              <span className="sidebar-notification-count">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            className={activeSection === "management-chat" ? "active" : ""}
            onClick={() => setActiveSection("management-chat")}
          >
            <span>▤</span>
            Management Chat
          </button>
        </nav>

        <div className="sidebar-bottom">
          <button onClick={handleLogout}>
            <span>↪</span>
            Logout
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="topbar-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search tickets..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="notification-button"
              onClick={() => setShowNotifications((previous) => !previous)}
              aria-label="Toggle notifications"
            >
              ♧
              {unreadCount > 0 && (
                <span className="notification-count">{unreadCount}</span>
              )}
            </button>

            <div className="topbar-user">
              <div className="user-avatar">A</div>
              <div>
                <strong>Administrator</strong>
                <span>Admin</span>
              </div>
            </div>
          </div>

          {showNotifications && (
            <div className="notification-dropdown">
              <div className="notification-dropdown-heading">
                <strong>Notifications</strong>
                <button type="button" onClick={markAllNotificationsAsRead}>
                  Mark all read
                </button>
              </div>

              {notifications.length === 0 ? (
                <p className="notification-empty">No notifications.</p>
              ) : (
                notifications.slice(0, 6).map((notification) => (
                  <button
                    type="button"
                    key={notification.id}
                    className={`notification-dropdown-item ${
                      notification.is_read ? "read" : "unread"
                    }`}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <strong>{notification.title || "Notification"}</strong>
                    <span>{notification.message}</span>
                  </button>
                ))
              )}

              <button
                type="button"
                className="notification-view-all"
                onClick={() => {
                  setShowNotifications(false);
                  setActiveSection("notifications");
                }}
              >
                View all notifications
              </button>
            </div>
          )}
        </header>

        {message && (
          <div className="admin-message" role="status">
            <span>{message}</span>
            <button type="button" onClick={() => setMessage("")}>
              ×
            </button>
          </div>
        )}

        <section
          className="admin-content"
          style={
            activeSection === "ticket-detail"
              ? {
                  height: message
                    ? "calc(100vh - 132px)"
                    : "calc(100vh - 88px)",
                  minHeight: 0,
                  boxSizing: "border-box",
                  padding: "14px 34px 16px",
                  overflow: "hidden",
                }
              : undefined
          }
        >
          {renderContent()}
        </section>
      </main>

      {archiveModal && (
        <div className="modal-overlay">
          <div className="confirmation-modal">
            <h2>
              {archiveModal.type === "archive"
                ? "Archive Ticket?"
                : "Restore Ticket?"}
            </h2>

            <p>
              {archiveModal.type === "archive"
                ? `Are you sure you want to archive ticket #${archiveModal.ticket.id}?`
                : `Are you sure you want to restore ticket #${archiveModal.ticket.id}?`}
            </p>

            <div className="modal-actions">
              <button
                type="button"
                onClick={() => setArchiveModal(null)}
                disabled={archiveProcessing}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmArchiveAction}
                disabled={archiveProcessing}
              >
                {archiveProcessing
                  ? "Please wait..."
                  : archiveModal.type === "archive"
                    ? "Archive Ticket"
                    : "Restore Ticket"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;