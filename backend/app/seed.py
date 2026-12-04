"""Optional seed script to populate demo accounts and sample records."""
from datetime import date, timedelta

from app.auth import hash_password
from app.database import Base, SessionLocal, engine
from app.models import ActivityLog, Comment, Project, Task, User


def run_seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(User).count() > 0:
            print("Database already contains users; skipping seed.")
            return

        admin = User(
            full_name="Karthik Raj",
            email="admin@taskflow.com",
            password_hash=hash_password("Admin@123"),
            role="admin",
        )
        pm = User(
            full_name="Priya Nair",
            email="pm@taskflow.com",
            password_hash=hash_password("Manager@123"),
            role="project_manager",
        )
        dev1 = User(
            full_name="Arjun Kumar",
            email="arjun@taskflow.com",
            password_hash=hash_password("Dev@12345"),
            role="developer",
        )
        dev2 = User(
            full_name="Sneha Iyer",
            email="sneha@taskflow.com",
            password_hash=hash_password("Dev@12345"),
            role="developer",
        )
        db.add_all([admin, pm, dev1, dev2])
        db.flush()

        today = date.today()
        proj1 = Project(
            name="Customer Portal Redesign",
            description="Rebuild the customer self-service portal with role-based access and analytics.",
            status="active",
            start_date=today - timedelta(days=14),
            end_date=today + timedelta(days=30),
            manager_id=pm.id,
            created_by=admin.id,
            developers=[dev1, dev2],
        )
        proj2 = Project(
            name="Internal Billing API",
            description="RESTful billing microservice with automated invoice generation.",
            status="planning",
            start_date=today - timedelta(days=3),
            end_date=today + timedelta(days=45),
            manager_id=pm.id,
            created_by=admin.id,
            developers=[dev1],
        )
        db.add_all([proj1, proj2])
        db.flush()

        tasks = [
            Task(
                ticket_key="TKT-1001",
                title="Implement JWT authentication flow",
                description="Add login, register, and token verification middleware.",
                progress_notes="Completed JWT token issuing and role verification middleware.",
                project_id=proj1.id,
                assigned_to=dev1.id,
                created_by=pm.id,
                priority="high",
                status="completed",
                estimated_hours=6.0,
                logged_hours=5.5,
                start_date=today - timedelta(days=10),
                due_date=today - timedelta(days=2),
            ),
            Task(
                ticket_key="TKT-1002",
                title="Build responsive task board filters",
                description="Support status, priority, and due-date sorting on the task page.",
                progress_notes="Added status and priority dropdowns; working on mobile card view.",
                project_id=proj1.id,
                assigned_to=dev1.id,
                created_by=pm.id,
                priority="medium",
                status="in_progress",
                estimated_hours=5.0,
                logged_hours=2.5,
                start_date=today - timedelta(days=5),
                due_date=today + timedelta(days=5),
            ),
            Task(
                ticket_key="TKT-1003",
                title="Fix overdue notification badge",
                description="Highlight tasks whose due date is in the past and status is not completed.",
                progress_notes="Fixed date comparison and submitted PR for review.",
                project_id=proj1.id,
                assigned_to=dev2.id,
                created_by=pm.id,
                priority="critical",
                status="in_review",
                estimated_hours=3.0,
                logged_hours=3.0,
                start_date=today - timedelta(days=8),
                due_date=today - timedelta(days=1),
            ),
            Task(
                ticket_key="TKT-1004",
                title="Design PostgreSQL invoice schema",
                description="Create normalized tables and indexes for invoices and line items.",
                progress_notes="",
                project_id=proj2.id,
                assigned_to=dev1.id,
                created_by=pm.id,
                priority="high",
                status="pending",
                estimated_hours=8.0,
                logged_hours=0.0,
                start_date=today,
                due_date=today + timedelta(days=7),
            ),
        ]
        db.add_all(tasks)
        db.flush()

        for t in tasks:
            db.add(
                ActivityLog(
                    task_id=t.id,
                    user_id=pm.id,
                    action="task_created",
                    details=f"Task created with priority '{t.priority}'",
                )
            )

        db.add(
            Comment(
                task_id=tasks[2].id,
                user_id=dev2.id,
                content="Submitted the overdue badge fix for review.",
            )
        )
        db.commit()
        print("Seeded demo users, projects, and tasks.")
    finally:
        db.close()


if __name__ == "__main__":
    run_seed()
