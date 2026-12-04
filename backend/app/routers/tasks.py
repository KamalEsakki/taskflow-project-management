from datetime import date
import math
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import ActivityLog, Project, Task, User
from app.schemas import (
    PaginatedResponse,
    TaskCreate,
    TaskOut,
    TaskPriorityType,
    TaskProgressUpdate,
    TaskStatusType,
    TaskStatusUpdate,
    TaskUpdate,
)


router = APIRouter(prefix="/api/tasks", tags=["Tasks"])


def _next_ticket_key(db: Session) -> str:
    max_id = db.query(func.max(Task.id)).scalar() or 0
    candidate_num = max_id + 1001
    while db.query(Task).filter(Task.ticket_key == f"TKT-{candidate_num}").first() is not None:
        candidate_num += 1
    return f"TKT-{candidate_num}"


def serialize_task(task: Task) -> TaskOut:
    today = date.today()
    is_overdue = task.status != "completed" and task.due_date < today
    return TaskOut(
        id=task.id,
        ticket_key=task.ticket_key,
        title=task.title,
        description=task.description,
        progress_notes=task.progress_notes,
        project_id=task.project_id,
        project_name=task.project.name if task.project else None,
        assigned_to=task.assigned_to,
        assignee=task.assignee,
        priority=task.priority,
        status=task.status,
        estimated_hours=round(task.estimated_hours, 2),
        logged_hours=round(task.logged_hours, 2),
        start_date=task.start_date,
        due_date=task.due_date,
        is_overdue=is_overdue,
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


def ensure_task_read_access(task: Task, user: User) -> None:
    """Enforce strict RBAC and IDOR protection for task reads."""
    if user.role == "admin":
        return
    if user.role == "project_manager" and task.project and task.project.manager_id == user.id:
        return
    if user.role == "developer" and task.assigned_to == user.id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to access this task",
    )


def ensure_task_manage_access(project: Project, user: User) -> None:
    """Only Admin or the project's assigned Project Manager can create/edit/delete tasks."""
    if user.role == "admin":
        return
    if user.role == "project_manager" and project.manager_id == user.id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to manage tasks in this project",
    )


def _record_activity(db: Session, task_id: int, user_id: int, action: str, details: str) -> None:
    db.add(ActivityLog(task_id=task_id, user_id=user_id, action=action, details=details))


@router.get("", response_model=PaginatedResponse[TaskOut])
def list_tasks(
    search: str | None = Query(default=None, max_length=120),
    status_filter: TaskStatusType | None = Query(default=None, alias="status"),
    priority: TaskPriorityType | None = None,
    project_id: int | None = None,
    overdue_only: bool = False,
    sort_by: str = Query(default="due_date", pattern="^(due_date|created_at|priority)$"),
    sort_order: str = Query(default="asc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List tasks scoped by user role, with search (title or ticket key), filters, sorting, and pagination."""
    query = db.query(Task).options(joinedload(Task.project), joinedload(Task.assignee))

    if current_user.role == "project_manager":
        query = query.join(Project).filter(Project.manager_id == current_user.id)
    elif current_user.role == "developer":
        query = query.filter(Task.assigned_to == current_user.id)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(or_(Task.title.ilike(pattern), Task.ticket_key.ilike(pattern)))
    if status_filter:
        query = query.filter(Task.status == status_filter)
    if priority:
        query = query.filter(Task.priority == priority)
    if project_id is not None:
        query = query.filter(Task.project_id == project_id)
    if overdue_only:
        query = query.filter(Task.status != "completed", Task.due_date < date.today())

    sort_col = getattr(Task, sort_by)
    order_expr = sort_col.asc() if sort_order == "asc" else sort_col.desc()

    total = query.count()
    tasks = (
        query.order_by(order_expr, Task.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    total_pages = max(1, math.ceil(total / page_size))
    return PaginatedResponse(
        items=[serialize_task(t) for t in tasks],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "project_manager")),
):
    """Create a ticket/task in a project with time estimation and developer assignment."""
    project = db.query(Project).filter(Project.id == payload.project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    ensure_task_manage_access(project, current_user)

    assignee = None
    if payload.assigned_to is not None:
        assignee = db.query(User).filter(User.id == payload.assigned_to, User.is_active.is_(True)).first()
        if not assignee:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned developer not found")

    ticket_key = _next_ticket_key(db)
    task = Task(
        ticket_key=ticket_key,
        title=payload.title.strip(),
        description=payload.description.strip(),
        progress_notes="",
        project_id=payload.project_id,
        assigned_to=payload.assigned_to,
        created_by=current_user.id,
        priority=payload.priority,
        status=payload.status,
        estimated_hours=payload.estimated_hours,
        logged_hours=0.0,
        start_date=payload.start_date,
        due_date=payload.due_date,
    )
    db.add(task)
    db.flush()

    details = f"Ticket {ticket_key} created (priority '{task.priority}', est. {task.estimated_hours}h)"
    if assignee:
        details += f" and assigned to {assignee.full_name}"
    _record_activity(db, task.id, current_user.id, "task_created", details)

    db.commit()
    task = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.id == task.id)
        .first()
    )
    return serialize_task(task)


@router.get("/{task_id}", response_model=TaskOut)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch task details with strict role and ownership verification."""
    task = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    ensure_task_read_access(task, current_user)
    return serialize_task(task)


@router.put("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "project_manager")),
):
    """Update task fields, assignment, priority, estimation, or status and record activity logs."""
    task = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    ensure_task_manage_access(task.project, current_user)

    new_start = payload.start_date or task.start_date
    new_end = payload.due_date or task.due_date
    if new_end < new_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Task due_date cannot be earlier than start_date",
        )

    if payload.title is not None:
        task.title = payload.title.strip()
    if payload.description is not None:
        task.description = payload.description.strip()
    if payload.start_date is not None:
        task.start_date = payload.start_date
    if payload.due_date is not None:
        task.due_date = payload.due_date
    if payload.estimated_hours is not None and payload.estimated_hours != task.estimated_hours:
        old_est = task.estimated_hours
        task.estimated_hours = payload.estimated_hours
        _record_activity(
            db,
            task.id,
            current_user.id,
            "estimation_changed",
            f"Time estimation updated from {old_est}h to {payload.estimated_hours}h",
        )

    if payload.priority is not None and payload.priority != task.priority:
        old_priority = task.priority
        task.priority = payload.priority
        _record_activity(
            db,
            task.id,
            current_user.id,
            "priority_changed",
            f"Priority changed from '{old_priority}' to '{payload.priority}'",
        )

    if payload.status is not None and payload.status != task.status:
        old_status = task.status
        task.status = payload.status
        _record_activity(
            db,
            task.id,
            current_user.id,
            "status_changed",
            f"Status changed from '{old_status}' to '{payload.status}'",
        )

    if "assigned_to" in payload.model_fields_set and payload.assigned_to != task.assigned_to:
        new_assignee_name = "Unassigned"
        if payload.assigned_to is not None:
            new_assignee = (
                db.query(User).filter(User.id == payload.assigned_to, User.is_active.is_(True)).first()
            )
            if not new_assignee:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Assigned developer not found"
                )
            new_assignee_name = new_assignee.full_name
        task.assigned_to = payload.assigned_to
        _record_activity(
            db,
            task.id,
            current_user.id,
            "assignment_changed",
            f"Task assigned to {new_assignee_name}",
        )

    db.commit()
    task = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.id == task.id)
        .first()
    )
    return serialize_task(task)


@router.patch("/{task_id}/status", response_model=TaskOut)
def update_task_status(
    task_id: int,
    payload: TaskStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update task status. Developers can move their own tasks up to 'in_review'."""
    task = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    ensure_task_read_access(task, current_user)

    if current_user.role == "developer" and payload.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Developers must submit tasks for review; only a Project Manager or Admin can mark a task Completed",
        )

    if payload.status != task.status:
        old_status = task.status
        task.status = payload.status
        _record_activity(
            db,
            task.id,
            current_user.id,
            "status_changed",
            f"Status changed from '{old_status}' to '{payload.status}'",
        )
        db.commit()
        db.refresh(task)

    return serialize_task(task)


@router.patch("/{task_id}/progress", response_model=TaskOut)
def update_task_progress(
    task_id: int,
    payload: TaskProgressUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update task status, developer progress description, and hours worked today."""
    task = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    ensure_task_read_access(task, current_user)

    if current_user.role == "developer" and payload.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Developers must submit tasks for review; only a Project Manager or Admin can mark a task Completed",
        )

    if payload.status is not None and payload.status != task.status:
        old_status = task.status
        task.status = payload.status
        _record_activity(
            db,
            task.id,
            current_user.id,
            "status_changed",
            f"Status changed from '{old_status}' to '{payload.status}'",
        )

    if payload.progress_notes is not None:
        cleaned_notes = payload.progress_notes.strip()
        if cleaned_notes != task.progress_notes:
            task.progress_notes = cleaned_notes
            _record_activity(
                db,
                task.id,
                current_user.id,
                "progress_updated",
                f"Progress notes updated: {cleaned_notes[:160]}",
            )

    if payload.hours_worked_today is not None:
        task.logged_hours = round(task.logged_hours + payload.hours_worked_today, 2)
        _record_activity(
            db,
            task.id,
            current_user.id,
            "time_logged",
            f"Logged {payload.hours_worked_today}h today (total {task.logged_hours}h / {task.estimated_hours}h est.)",
        )

    db.commit()
    db.refresh(task)
    return serialize_task(task)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "project_manager")),
):
    """Delete a task (Admin or managing Project Manager)."""
    task = db.query(Task).options(joinedload(Task.project)).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    ensure_task_manage_access(task.project, current_user)
    db.delete(task)
    db.commit()
