import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./SupportTeam.css";

const API_URL = "http://127.0.0.1:8000";

function SupportTeam() {
  const navigate = useNavigate();

  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchSupportTeam();
  }, []);

  const fetchSupportTeam = async () => {
    try {
      setLoading(true);
      setError("");

      const token =
        localStorage.getItem("access_token") ||
        localStorage.getItem("token");

      if (!token) {
        setError("You are not logged in.");
        return;
      }

      const response = await fetch(
        `${API_URL}/users/support-team`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({}));

        throw new Error(
          errorData.detail ||
            "Failed to load support team"
        );
      }

      const data = await response.json();

      setTeam(data);
    } catch (error) {
      console.error(
        "Error loading support team:",
        error
      );

      setError(
        error.message ||
          "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  };

  // -----------------------------------------
  // OPEN CHAT
  // -----------------------------------------

  const openChat = (member) => {
    navigate(`/chat/${member.id}`);
  };

  // -----------------------------------------
  // GO BACK
  // -----------------------------------------

  const goBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/manager");
    }
  };

  return (
    <div className="support-team-page">

      {/* ================= TOP BAR ================= */}

      <div className="top-bar">

        <div className="search-box">
          <span className="search-icon">
            ⌕
          </span>

          <input
            type="text"
            placeholder="Search tickets..."
          />
        </div>

        <div className="top-right">

          <button
            className="mail-button"
            onClick={() =>
              navigate("/notifications")
            }
            title="Notifications"
          >
            ✉
          </button>

          <div className="profile-section">

            <div className="profile-avatar">
              PM
            </div>

            <div className="profile-info">
              <strong>
                Project Manager
              </strong>

              <span>
                Project Manager
              </span>
            </div>

            <span className="profile-arrow">
              ˅
            </span>

          </div>

        </div>

      </div>

      {/* ================= MAIN ================= */}

      <main className="support-team-content">

        <div className="page-header">

          <div>
            <h1>
              Support Team
            </h1>

            <p>
              View your active support staff
            </p>
          </div>

          <button
            className="back-btn"
            onClick={goBack}
          >
            ← Back
          </button>

        </div>

        {/* ================= TEAM CARD ================= */}

        <section className="team-card">

          <div className="team-card-header">

            <div>
              <h2>
                Team Members
              </h2>

              <p>
                Support Staff and professional roles
              </p>
            </div>

            <span className="member-total">
              {team.length} Members
            </span>

          </div>

          {/* ================= LOADING ================= */}

          {loading && (
            <div className="team-message">
              Loading support team...
            </div>
          )}

          {/* ================= ERROR ================= */}

          {!loading && error && (
            <div className="team-error">
              {error}
            </div>
          )}

          {/* ================= EMPTY ================= */}

          {!loading &&
            !error &&
            team.length === 0 && (
              <div className="team-message">
                No support staff available.
              </div>
            )}

          {/* ================= TABLE ================= */}

          {!loading &&
            !error &&
            team.length > 0 && (
              <div className="table-wrapper">

                <table className="team-table">

                  <thead>
                    <tr>
                      <th>
                        MEMBER
                      </th>

                      <th>
                        USERNAME
                      </th>

                      <th>
                        PROFESSIONAL ROLE
                      </th>

                      <th>
                        STATUS
                      </th>

                      <th>
                        ASSIGNED TICKETS
                      </th>

                      <th>
                        CHAT
                      </th>
                    </tr>
                  </thead>

                  <tbody>

                    {team.map((member) => (

                      <tr key={member.id}>

                        {/* MEMBER */}

                        <td>
                          <div className="member-cell">

                            <div className="member-avatar">
                              {member.name
                                ? member.name
                                    .charAt(0)
                                    .toUpperCase()
                                : "?"}
                            </div>

                            <div>
                              <div className="member-name">
                                {member.name}
                              </div>

                              <div className="member-role">
                                Support Staff
                              </div>
                            </div>

                          </div>
                        </td>

                        {/* USERNAME */}

                        <td>
                          <span className="username">
                            {member.username}
                          </span>
                        </td>

                        {/* PROFESSIONAL ROLE */}

                        <td>
                          <span className="professional-role">
                            {member.professional_role_name ||
                              member.professional_role ||
                              "Not assigned"}
                          </span>
                        </td>

                        {/* STATUS */}

                        <td>

                          <span
                            className={
                              member.is_active
                                ? "status-badge active"
                                : "status-badge inactive"
                            }
                          >
                            <span className="status-dot">
                              ●
                            </span>

                            {member.is_active
                              ? "Active"
                              : "Inactive"}
                          </span>

                        </td>

                        {/* ASSIGNED TICKETS */}

                        <td>
                          <span className="assigned-count">
                            {member.assigned_tickets ??
                              member.ticket_count ??
                              0}
                          </span>
                        </td>

                        {/* CHAT */}

                        <td>

                          <button
                            className="team-chat-btn"
                            onClick={() =>
                              openChat(member)
                            }
                          >
                            <span className="chat-icon">
                              💬
                            </span>

                            <span>
                              Chat
                            </span>

                            <span className="chat-arrow">
                              →
                            </span>
                          </button>

                        </td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>
            )}

        </section>

      </main>

    </div>
  );
}

export default SupportTeam;