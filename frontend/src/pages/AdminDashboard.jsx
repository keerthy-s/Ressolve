import { useEffect, useState } from "react";
import axios from "axios";

function AdminDashboard({ onLogout }) {
  const [users, setUsers] = useState([]);
  const [professionalRoles, setProfessionalRoles] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [message, setMessage] = useState("");
  const [auditLogs, setAuditLogs] = useState([]);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [searchTerm, setSearchTerm] = useState("");

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    onLogout();
  };

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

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
      fetchTickets();
    } catch (error) {
      setMessage(
        error.response?.data?.detail ||
          "Unable to update ticket priority."
      );
    }
  };

  const filteredUsers = users.filter((user) => {
    const search = searchTerm.toLowerCase();

    return (
      user.name.toLowerCase().includes(search) ||
      user.username.toLowerCase().includes(search) ||
      user.email.toLowerCase().includes(search) ||
      user.role.toLowerCase().includes(search) ||
      (user.professional_role || "").toLowerCase().includes(search)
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
      <div className="page-heading">
        <div>
          <h1>User Management</h1>
          <p>Manage registered users and access levels</p>
        </div>
      </div>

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

      case "audit":
        return renderAuditLogs();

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
            <button className="notification-button">
              ♧
              <span></span>
            </button>

            <div className="profile">
              <div className="profile-avatar">A</div>

              <div className="profile-info">
                <strong>Admin</strong>
                <span>Administrator</span>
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
      </main>
    </div>
  );
}

export default AdminDashboard;