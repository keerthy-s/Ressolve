# Ressolve
### Smart Support Ticket Management System

Ressolve is a web-based Support Ticket Management System designed to simplify and streamline organizational support operations. It provides a centralized platform for managing support requests, assigning tickets, monitoring Service Level Agreements (SLAs), and facilitating communication between employees, support staff, managers, and administrators.

Developed collaboratively by **Keerthana Santhosh** and **Rishab M.**, Ressolve combines structured ticket management, automated SLA monitoring, role-based access control, real-time communication, and activity tracking into a unified application.

The system aims to improve support workflow efficiency, enhance accountability, and provide better visibility into ticket resolution processes.

---

### Project Scope

Ressolve is a conventional full-stack web application developed using React, FastAPI, and PostgreSQL. The project focuses on backend development, database management, authentication, workflow automation, and real-time communication.

It does not currently incorporate Artificial Intelligence (AI), Machine Learning (ML), or Deep Learning (DL) models. Its core functionalities are implemented through application logic, predefined rules, and automated processes.


---

## Key Features

- **Ticket Management:** Create, assign, track, and resolve support tickets.
- **SLA Management:** Monitor response and resolution deadlines with automated alerts and ticket escalation.
- **User Management:** Manage users with role-based access control and authentication.
- **Communication:** Support ticket comments, direct messaging, and management group chat.
- **Notifications:** Receive updates about ticket activities and important events.
- **Audit Logs:** Maintain records of important system activities.
- **Role-Based Dashboards:** Separate dashboards for administrators, managers, employees, and support staff.

---

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Authentication | JWT |
| API Communication | Axios |
| Real-Time Communication | WebSockets |
| Server | Uvicorn |

---

## Application Screenshots

### Login Page

![Login Page](screenshots/login.png)

### Admin Dashboard

![Admin Dashboard](screenshots/admin-dashboard.png)

### Manager Dashboard

![Manager Dashboard](screenshots/manager-dashboard.png)

### Employee Dashboard

![Employee Dashboard](screenshots/employee-dashboard.png)

### Support Dashboard

![Support Dashboard](screenshots/support-dashboard.png)


---

## Installation & Setup

### Prerequisites
- Python
- Node.js and npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/keerthy-s/Ressolve.git
cd Ressolve
```

### 2. Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file inside the backend directory:

```env
DATABASE_URL=postgresql+psycopg://username:password@localhost:5432/ressolve
SECRET_KEY=your_secret_key
```

Configure your PostgreSQL database credentials.

Start the backend:

```bash
uvicorn app.main:app --reload
```

API documentation: `http://127.0.0.1:8000/docs`

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the application at `http://localhost:5173`.

---

## Contributors

This project was collaboratively developed by:

| Name | GitHub Profile |
|---|---|
| Keerthana Santhosh | [@keerthy-s](https://github.com/keerthy-s) |
| Rishab M | [@JOLLYSTAR16](https://github.com/JOLLYSTAR16) |

---