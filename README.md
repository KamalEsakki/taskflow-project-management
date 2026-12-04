# TaskFlow — Project & Team Management Platform

A full-stack project, ticket, and team management platform built with **Next.js (React, HTML5, CSS3, JavaScript)**, **FastAPI (Python)**, **PostgreSQL**, and **JWT authentication**.

---

## Demo Login Credentials

After running the seed script (`python -m app.seed`), use these accounts to test each role:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@taskflow.com` | `Admin@123` |
| **Project Manager** | `pm@taskflow.com` | `Manager@123` |
| **Developer** | `arjun@taskflow.com` | `Dev@12345` |
| **Developer (2)** | `sneha@taskflow.com` | `Dev@12345` |

---

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, JavaScript, HTML5, CSS3
- **Backend**: Python 3.11+, FastAPI, SQLAlchemy 2.0, Pydantic v2
- **Database**: PostgreSQL (`psycopg2-binary`)
- **Authentication**: JWT (`PyJWT`) + `bcrypt` password hashing
- **Testing**: `pytest` + FastAPI `TestClient`

---

## Implemented Features & Role Permissions

Role-based access control (RBAC) and ownership/IDOR checks are enforced on the FastAPI backend—not only on the frontend.

### Admin
- Register, edit, deactivate, and delete users (`/users`).
- Create, edit, and delete projects, and assign Project Managers and Developers (`/projects`).
- View all projects, all tickets/tasks, and organization-wide analytics (`/dashboard/admin`).
- Monitor developer workload, completion rates, logged vs. estimated hours, and recent developer activity.

### Project Manager
- View assigned projects and project progress (`/dashboard/manager`, `/projects`).
- Create and assign GitLab-style tickets (`TKT-1001`, `TKT-1002`, ...) to developers with **time estimation (`estimated_hours`)**, **priority** (`low`, `medium`, `high`, `critical`), and **deadlines**.
- Review tasks submitted as `in_review` directly from the dashboard (Approve to `completed` or Request Changes back to `in_progress`).
- View recent developer updates and comments across managed projects.

### Developer
- View only assigned projects and assigned tickets (strict backend IDOR protection prevents accessing other developers' tasks by ID).
- Update ticket status (`pending` → `in_progress` → `in_review`), add **progress descriptions**, and log **hours worked today** (accumulated into `logged_hours`).
- Post comments on assigned tickets and track personal task statistics (`/dashboard/developer`).

### Collaboration, Analytics & API
- **Comments & Activity History**: Every ticket tracks creation, status changes, assignment changes, estimation updates, progress notes, logged hours, and comments with actor name and timestamp.
- **Dashboards & Charts**: Live database-calculated metrics, overdue detection, SVG Status Donut Chart, and Priority Bar Chart.
- **REST API**: Pagination, search (by title or ticket key), status/priority/overdue filtering, due-date sorting, centralized exception handling, and Swagger/OpenAPI docs at `/docs`.

---

## Project Structure

```text
├── backend/
│   ├── app/
│   │   ├── routers/          # auth, users, projects, tasks, comments, dashboard
│   │   ├── auth.py           # bcrypt hashing, JWT creation/verification, RBAC
│   │   ├── config.py         # Environment settings (DB_HOST, DB_PORT, etc.)
│   │   ├── database.py       # SQLAlchemy engine & session management
│   │   ├── main.py           # FastAPI app, CORS, exception handlers, startup
│   │   ├── models.py         # SQLAlchemy ORM models & indexes
│   │   ├── schemas.py        # Pydantic v2 request/response schemas
│   │   └── seed.py           # Demo users, projects, and tickets seeder
│   ├── tests/                # Automated pytest suite
│   ├── requirements.txt      # Pinned Python dependencies
│   └── .env.example
├── database/
│   └── schema.sql            # PostgreSQL DDL (tables, constraints, indexes)
├── frontend/
│   ├── src/app/              # Login, Register, Dashboards, Projects, Tasks, Users, Profile
│   ├── src/components/       # AppShell, ProtectedRoute, Charts, Modal, ActivityFeed, etc.
│   ├── src/context/          # AuthContext
│   ├── src/lib/              # API client
│   ├── package.json
│   └── package-lock.json
├── start.sh                  # Starts backend & frontend (Bash/WSL)
├── stop.sh                   # Stops both services & cleans up PID files
└── .env.example
```

---

## Prerequisites

- **Python** 3.11+
- **Node.js** 18+ and **npm**
- **PostgreSQL** 14+

---

## Database Setup & Indexing Decisions

1. Create the PostgreSQL database:
   ```sql
   CREATE DATABASE project_mgmt;
   ```
2. Tables are defined in [`database/schema.sql`](database/schema.sql) and are also created automatically by SQLAlchemy on application startup.
3. *(Optional)* Seed demo users, projects, and tickets:
   ```bash
   cd backend
   python -m app.seed
   ```

### Indexing Decisions

- **`users(email)` & `users(role)`**: `email` is indexed (unique) for fast login lookups; `role` is indexed for role-filtered team assignment dropdowns.
- **`projects(manager_id)` & `projects(status)`**: Speeds up Project Manager dashboard scoping (`manager_id = current_user.id`) and project status filtering.
- **`project_developers(user_id)`**: The composite primary key `(project_id, user_id)` covers project-to-developer joins, while the secondary index on `user_id` accelerates developer project scoping.
- **`tasks(ticket_key)`, `tasks(project_id)`, `tasks(assigned_to)`, `tasks(status)`, `tasks(priority)`, `tasks(due_date)`**: Supports unique ticket lookup (`TKT-...`), role-scoped task queries, status/priority filtering, overdue detection (`due_date < CURRENT_DATE`), and due-date sorting without full table scans.
- **`comments(task_id)` & `activity_logs(task_id, created_at)`**: Keeps ticket detail pages and recent activity feeds fast when loading chronological history.

---

## Environment Setup

1. Create `backend/.env` (copy from `backend/.env.example`) and set your PostgreSQL credentials:
   ```env
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=project_mgmt
   DB_USER=postgres
   DB_PASSWORD=your_postgres_password

   JWT_SECRET_KEY=replace-with-a-long-random-secret-key
   JWT_ALGORITHM=HS256
   ACCESS_TOKEN_EXPIRE_MINUTES=1440
   CORS_ORIGINS=http://localhost:3000
   ```
2. Create `frontend/.env.local` (copy from `frontend/.env.example`):
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8000
   ```

---

## Ports & URLs

- **Frontend (Next.js)**: `http://localhost:3000`
- **Backend (FastAPI)**: `http://localhost:8000`
- **Swagger / OpenAPI Docs**: `http://localhost:8000/docs`

---

## Running & Stopping the Application

### Linux / macOS / Git Bash (`start.sh` & `stop.sh`)

```bash
chmod +x start.sh stop.sh
./start.sh
```

To stop both services cleanly (including child processes and PID cleanup):

```bash
./stop.sh
```

### Windows PowerShell (Two Terminals)

**Terminal 1 — Backend:**
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Frontend:**
```powershell
cd frontend
npm run build
npm run start
```

---

## API Endpoints

Interactive Swagger/OpenAPI documentation is available at `http://localhost:8000/docs` when the backend is running.

### Health
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check | Public |

### Authentication
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Register a new developer account | Public |
| `POST` | `/api/auth/login` | Login and receive JWT access token | Public |
| `GET` | `/api/auth/me` | Get current authenticated user profile | Authenticated |
| `PUT` | `/api/auth/profile` | Update display name or password | Authenticated |

### Users
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users/team` | List active team members (optional `?role=`) | Admin, Project Manager |
| `GET` | `/api/users` | Paginated user list (`?search=`, `?role=`, `?page=`, `?page_size=`) | Admin |
| `POST` | `/api/users` | Create a user with an explicit role | Admin |
| `PATCH` | `/api/users/{user_id}` | Update user name, role, or active status | Admin |
| `DELETE` | `/api/users/{user_id}` | Delete a user account | Admin |

### Projects
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/projects` | Paginated projects (`?search=`, `?status=`, `?page=`, `?page_size=`) | Role-scoped |
| `POST` | `/api/projects` | Create project and assign manager & developers | Admin |
| `GET` | `/api/projects/{project_id}` | Get project details | Role-scoped |
| `PUT` | `/api/projects/{project_id}` | Update project details, manager, or developers | Admin |
| `DELETE` | `/api/projects/{project_id}` | Delete a project | Admin |

### Tasks / Tickets
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tasks` | Paginated tasks (`?search=`, `?status=`, `?priority=`, `?project_id=`, `?overdue_only=`, `?sort_by=`, `?sort_order=`) | Role-scoped |
| `POST` | `/api/tasks` | Create ticket (`TKT-...`) with time estimation & assignment | Admin, Project Manager |
| `GET` | `/api/tasks/{task_id}` | Get ticket details (IDOR protected) | Role-scoped |
| `PUT` | `/api/tasks/{task_id}` | Update ticket fields, assignment, estimation, or status | Admin, Project Manager |
| `PATCH` | `/api/tasks/{task_id}/status` | Update status (developers up to `in_review`) | Role-scoped |
| `PATCH` | `/api/tasks/{task_id}/progress` | Update status, progress notes, and `hours_worked_today` | Role-scoped |
| `DELETE` | `/api/tasks/{task_id}` | Delete a ticket | Admin, Project Manager |

### Comments & Activity History
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tasks/{task_id}/comments` | List comments on a ticket | Role-scoped |
| `POST` | `/api/tasks/{task_id}/comments` | Add a comment and log activity | Role-scoped |
| `GET` | `/api/tasks/{task_id}/activity` | Get chronological activity history for a ticket | Role-scoped |

### Dashboard Analytics
| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/admin` | Organization stats, charts, team performance, recent activity | Admin |
| `GET` | `/api/dashboard/manager` | Managed project stats, review queue, recent activity | Project Manager, Admin |
| `GET` | `/api/dashboard/developer` | Personal stats, hours logged vs. estimated, active ticket queue | Authenticated |

---

## Running Backend Tests

```bash
cd backend
pytest -v
```

The automated test suite (`backend/tests/test_api.py`) verifies:
- User registration & login (`401` on invalid credentials)
- Role-based access control (`403` for non-admins on user/project management)
- Project CRUD and manager/developer assignment
- Input validation (`422` on invalid dates or enum values)
- Task creation with ticket IDs, IDOR protection (`403` when accessing another developer's task), developer progress/time logging, PM review approval, activity log recording, and dashboard analytics.
