from datetime import date, timedelta
from tests.conftest import auth_header


def test_register_and_login_flow(client):
    reg_resp = client.post(
        "/api/auth/register",
        json={
            "full_name": "New Developer",
            "email": "newdev@example.com",
            "password": "Password@123",
        },
    )
    assert reg_resp.status_code == 201
    data = reg_resp.json()
    assert data["user"]["role"] == "developer"
    assert "access_token" in data

    bad_login = client.post(
        "/api/auth/login",
        json={"email": "newdev@example.com", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    good_login = client.post(
        "/api/auth/login",
        json={"email": "newdev@example.com", "password": "Password@123"},
    )
    assert good_login.status_code == 200


def test_rbac_blocks_non_admin_from_user_management_and_project_creation(client, seed_users):
    dev_headers = auth_header(client, "dev1@example.com", "Dev@12345")
    pm_headers = auth_header(client, "pm@example.com", "Manager@123")

    assert client.get("/api/users", headers=dev_headers).status_code == 403
    assert client.get("/api/users", headers=pm_headers).status_code == 403

    today = date.today()
    project_payload = {
        "name": "Unauthorized Project",
        "description": "Should fail",
        "status": "planning",
        "start_date": str(today),
        "end_date": str(today + timedelta(days=10)),
    }
    assert client.post("/api/projects", json=project_payload, headers=dev_headers).status_code == 403
    assert client.post("/api/projects", json=project_payload, headers=pm_headers).status_code == 403


def test_project_crud_by_admin(client, seed_users):
    admin_headers = auth_header(client, "admin@example.com", "Admin@123")
    pm = seed_users["pm"]
    dev1 = seed_users["dev1"]
    today = date.today()

    create_resp = client.post(
        "/api/projects",
        json={
            "name": "Platform Migration",
            "description": "Migrate legacy modules",
            "status": "active",
            "start_date": str(today),
            "end_date": str(today + timedelta(days=20)),
            "manager_id": pm.id,
            "developer_ids": [dev1.id],
        },
        headers=admin_headers,
    )
    assert create_resp.status_code == 201
    project = create_resp.json()
    assert project["manager"]["id"] == pm.id
    assert len(project["developers"]) == 1

    update_resp = client.put(
        f"/api/projects/{project['id']}",
        json={"status": "on_hold", "name": "Platform Migration v2"},
        headers=admin_headers,
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["status"] == "on_hold"

    del_resp = client.delete(f"/api/projects/{project['id']}", headers=admin_headers)
    assert del_resp.status_code == 204
    assert client.get(f"/api/projects/{project['id']}", headers=admin_headers).status_code == 404


def test_invalid_input_validation(client, seed_users):
    admin_headers = auth_header(client, "admin@example.com", "Admin@123")
    today = date.today()

    bad_dates_resp = client.post(
        "/api/projects",
        json={
            "name": "Invalid Dates",
            "description": "End date before start date",
            "status": "planning",
            "start_date": str(today),
            "end_date": str(today - timedelta(days=5)),
        },
        headers=admin_headers,
    )
    assert bad_dates_resp.status_code == 422

    bad_task_priority = client.post(
        "/api/tasks",
        json={
            "title": "Bad priority",
            "project_id": 1,
            "priority": "urgent_invalid",
            "start_date": str(today),
            "due_date": str(today + timedelta(days=1)),
        },
        headers=admin_headers,
    )
    assert bad_task_priority.status_code == 422


def test_task_assignment_idor_protection_and_activity_logs(client, seed_users):
    admin_headers = auth_header(client, "admin@example.com", "Admin@123")
    pm_headers = auth_header(client, "pm@example.com", "Manager@123")
    pm2_headers = auth_header(client, "pm2@example.com", "Manager@123")
    dev1_headers = auth_header(client, "dev1@example.com", "Dev@12345")
    dev2_headers = auth_header(client, "dev2@example.com", "Dev@12345")

    pm = seed_users["pm"]
    dev1 = seed_users["dev1"]
    dev2 = seed_users["dev2"]
    today = date.today()

    proj = client.post(
        "/api/projects",
        json={
            "name": "Core API",
            "description": "Backend service",
            "status": "active",
            "start_date": str(today - timedelta(days=10)),
            "end_date": str(today + timedelta(days=20)),
            "manager_id": pm.id,
            "developer_ids": [dev1.id, dev2.id],
        },
        headers=admin_headers,
    ).json()

    # PM creates and assigns overdue task to dev1 with time estimation
    task_resp = client.post(
        "/api/tasks",
        json={
            "title": "Build auth middleware",
            "description": "Protect API routes",
            "project_id": proj["id"],
            "assigned_to": dev1.id,
            "priority": "high",
            "status": "pending",
            "estimated_hours": 6.0,
            "start_date": str(today - timedelta(days=5)),
            "due_date": str(today - timedelta(days=1)),
        },
        headers=pm_headers,
    )
    assert task_resp.status_code == 201
    task = task_resp.json()
    assert task["ticket_key"].startswith("TKT-")
    assert task["estimated_hours"] == 6.0
    assert task["is_overdue"] is True

    # IDOR: dev2 cannot view, update progress, or comment on dev1's task by guessing task_id
    assert client.get(f"/api/tasks/{task['id']}", headers=dev2_headers).status_code == 403
    assert (
        client.patch(
            f"/api/tasks/{task['id']}/progress",
            json={"hours_worked_today": 2.0, "progress_notes": "Hijack"},
            headers=dev2_headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/tasks/{task['id']}/comments",
            json={"content": "Sneaky comment"},
            headers=dev2_headers,
        ).status_code
        == 403
    )

    # Unrelated PM2 cannot modify tasks in PM1's project
    assert (
        client.put(
            f"/api/tasks/{task['id']}",
            json={"priority": "low"},
            headers=pm2_headers,
        ).status_code
        == 403
    )

    # Dev1 cannot mark their own task completed directly; must submit for review
    assert (
        client.patch(
            f"/api/tasks/{task['id']}/status",
            json={"status": "completed"},
            headers=dev1_headers,
        ).status_code
        == 403
    )

    # Dev1 logs work hours today, updates progress description, and submits for review
    progress_resp = client.patch(
        f"/api/tasks/{task['id']}/progress",
        json={
            "status": "in_review",
            "progress_notes": "Implemented JWT dependency and tested 401/403 responses.",
            "hours_worked_today": 3.5,
        },
        headers=dev1_headers,
    )
    assert progress_resp.status_code == 200
    prog_data = progress_resp.json()
    assert prog_data["status"] == "in_review"
    assert prog_data["logged_hours"] == 3.5
    assert "JWT dependency" in prog_data["progress_notes"]

    # Dev1 adds a comment
    comment_resp = client.post(
        f"/api/tasks/{task['id']}/comments",
        json={"content": "Ready for review"},
        headers=dev1_headers,
    )
    assert comment_resp.status_code == 201

    # PM approves task to completed
    complete_resp = client.patch(
        f"/api/tasks/{task['id']}/status",
        json={"status": "completed"},
        headers=pm_headers,
    )
    assert complete_resp.status_code == 200
    assert complete_resp.json()["is_overdue"] is False

    # Activity logs capture creation, status changes, and comment
    logs_resp = client.get(f"/api/tasks/{task['id']}/activity", headers=pm_headers)
    assert logs_resp.status_code == 200
    actions = [entry["action"] for entry in logs_resp.json()]
    assert "task_created" in actions
    assert "status_changed" in actions
    assert "comment_added" in actions

    # Dashboard analytics reflect actual database records
    dash_resp = client.get("/api/dashboard/admin", headers=admin_headers)
    assert dash_resp.status_code == 200
    stats = dash_resp.json()
    assert stats["total_projects"] == 1
    assert stats["total_tasks"] == 1
    assert stats["completed_tasks"] == 1
    assert stats["completion_percentage"] == 100.0


def test_security_headers_httponly_cookie_and_rate_limiting(client, seed_users):
    login_resp = client.post(
        "/api/auth/login",
        json={"email": "dev1@example.com", "password": "Dev@12345"},
    )
    assert login_resp.status_code == 200
    assert login_resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert login_resp.headers.get("X-Frame-Options") == "DENY"
    assert "taskflow_token" in login_resp.cookies

    # Cookie-only authentication (no Authorization header)
    me_resp = client.get("/api/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "dev1@example.com"

    # Logout clears cookie
    logout_resp = client.post("/api/auth/logout")
    assert logout_resp.status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    # Exceed login rate limit (10 per minute)
    for _ in range(9):
        client.post(
            "/api/auth/login",
            json={"email": "dev1@example.com", "password": "wrong"},
        )
    throttled = client.post(
        "/api/auth/login",
        json={"email": "dev1@example.com", "password": "wrong"},
    )
    assert throttled.status_code == 429
