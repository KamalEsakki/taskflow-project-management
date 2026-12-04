from datetime import date
from fastapi import APIRouter, Depends
from sqlalchemy import case, func
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import ActivityLog, Project, Task, User
from app.routers.tasks import serialize_task
from app.schemas import (
    DashboardStats,
    LabelCount,
    ProjectProgressItem,
    RecentActivityItem,
    TeamMemberPerformance,
)


router = APIRouter(prefix="/api/dashboard", tags=["Dashboard Analytics"])


def _build_dashboard_stats(
    db: Session,
    project_query,
    task_query,
    include_users: bool = False,
) -> DashboardStats:
    today = date.today()

    total_projects = project_query.distinct().count()

    agg = task_query.with_entities(
        func.count(Task.id).label("total"),
        func.sum(case((Task.status == "pending", 1), else_=0)).label("pending"),
        func.sum(case((Task.status == "in_progress", 1), else_=0)).label("in_progress"),
        func.sum(case((Task.status == "in_review", 1), else_=0)).label("in_review"),
        func.sum(case((Task.status == "completed", 1), else_=0)).label("completed"),
        func.sum(
            case(((Task.status != "completed") & (Task.due_date < today), 1), else_=0)
        ).label("overdue"),
        func.coalesce(func.sum(Task.estimated_hours), 0.0).label("est_hours"),
        func.coalesce(func.sum(Task.logged_hours), 0.0).label("log_hours"),
    ).first()

    total_tasks = int(agg.total or 0)
    pending_tasks = int(agg.pending or 0)
    in_progress_tasks = int(agg.in_progress or 0)
    in_review_tasks = int(agg.in_review or 0)
    completed_tasks = int(agg.completed or 0)
    overdue_tasks = int(agg.overdue or 0)
    total_estimated_hours = round(float(agg.est_hours or 0.0), 2)
    total_logged_hours = round(float(agg.log_hours or 0.0), 2)

    completion_percentage = round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0

    status_breakdown = [
        LabelCount(label="Pending", count=pending_tasks),
        LabelCount(label="In Progress", count=in_progress_tasks),
        LabelCount(label="In Review", count=in_review_tasks),
        LabelCount(label="Completed", count=completed_tasks),
    ]

    priority_rows = (
        task_query.with_entities(Task.priority, func.count(Task.id))
        .group_by(Task.priority)
        .all()
    )
    priority_map = {row[0]: int(row[1]) for row in priority_rows}
    priority_breakdown = [
        LabelCount(label="Low", count=priority_map.get("low", 0)),
        LabelCount(label="Medium", count=priority_map.get("medium", 0)),
        LabelCount(label="High", count=priority_map.get("high", 0)),
        LabelCount(label="Critical", count=priority_map.get("critical", 0)),
    ]

    projects = project_query.distinct().order_by(Project.created_at.desc()).limit(6).all()
    project_progress: list[ProjectProgressItem] = []
    for proj in projects:
        p_agg = (
            task_query.filter(Task.project_id == proj.id)
            .with_entities(
                func.count(Task.id).label("total"),
                func.sum(case((Task.status == "completed", 1), else_=0)).label("completed"),
            )
            .first()
        )
        p_total = int(p_agg.total or 0)
        p_completed = int(p_agg.completed or 0)
        p_rate = round((p_completed / p_total) * 100, 1) if p_total > 0 else 0.0
        project_progress.append(
            ProjectProgressItem(
                project_id=proj.id,
                project_name=proj.name,
                total_tasks=p_total,
                completed_tasks=p_completed,
                completion_rate=p_rate,
            )
        )

    total_users = db.query(User).count() if include_users else None

    return DashboardStats(
        total_projects=total_projects,
        total_tasks=total_tasks,
        pending_tasks=pending_tasks,
        in_progress_tasks=in_progress_tasks,
        in_review_tasks=in_review_tasks,
        completed_tasks=completed_tasks,
        overdue_tasks=overdue_tasks,
        total_estimated_hours=total_estimated_hours,
        total_logged_hours=total_logged_hours,
        completion_percentage=completion_percentage,
        status_breakdown=status_breakdown,
        priority_breakdown=priority_breakdown,
        project_progress=project_progress,
        total_users=total_users,
    )


@router.get("/admin", response_model=DashboardStats)
def admin_dashboard(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    """Organization-wide project, task, and team performance statistics for Admins."""
    stats = _build_dashboard_stats(
        db=db,
        project_query=db.query(Project),
        task_query=db.query(Task),
        include_users=True,
    )

    today = date.today()
    developers = db.query(User).filter(User.role == "developer", User.is_active.is_(True)).all()
    team_perf: list[TeamMemberPerformance] = []
    for dev in developers:
        d_agg = (
            db.query(Task)
            .filter(Task.assigned_to == dev.id)
            .with_entities(
                func.count(Task.id).label("total"),
                func.sum(case((Task.status == "completed", 1), else_=0)).label("completed"),
                func.sum(
                    case(((Task.status != "completed") & (Task.due_date < today), 1), else_=0)
                ).label("overdue"),
                func.coalesce(func.sum(Task.estimated_hours), 0.0).label("est_hours"),
                func.coalesce(func.sum(Task.logged_hours), 0.0).label("log_hours"),
            )
            .first()
        )
        d_total = int(d_agg.total or 0)
        d_completed = int(d_agg.completed or 0)
        d_overdue = int(d_agg.overdue or 0)
        d_est = round(float(d_agg.est_hours or 0.0), 2)
        d_log = round(float(d_agg.log_hours or 0.0), 2)
        d_rate = round((d_completed / d_total) * 100, 1) if d_total > 0 else 0.0
        team_perf.append(
            TeamMemberPerformance(
                user_id=dev.id,
                full_name=dev.full_name,
                role=dev.role,
                assigned_tasks=d_total,
                completed_tasks=d_completed,
                overdue_tasks=d_overdue,
                estimated_hours=d_est,
                logged_hours=d_log,
                completion_rate=d_rate,
            )
        )
    stats.team_performance = team_perf

    recent_logs = (
        db.query(ActivityLog)
        .options(joinedload(ActivityLog.task), joinedload(ActivityLog.actor))
        .order_by(ActivityLog.created_at.desc())
        .limit(12)
        .all()
    )
    stats.recent_activities = [
        RecentActivityItem(
            id=log.id,
            task_id=log.task_id,
            ticket_key=log.task.ticket_key if log.task else f"#{log.task_id}",
            task_title=log.task.title if log.task else "Deleted task",
            actor_name=log.actor.full_name if log.actor else "System",
            actor_role=log.actor.role if log.actor else "system",
            action=log.action,
            details=log.details,
            created_at=log.created_at,
        )
        for log in recent_logs
    ]
    return stats


@router.get("/manager", response_model=DashboardStats)
def manager_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("project_manager", "admin")),
):
    """Project Manager dashboard scoped to managed projects and tasks awaiting review."""
    project_query = db.query(Project).filter(Project.manager_id == current_user.id)
    task_query = db.query(Task).join(Project).filter(Project.manager_id == current_user.id)
    stats = _build_dashboard_stats(db=db, project_query=project_query, task_query=task_query)

    review_tasks = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .join(Project)
        .filter(Project.manager_id == current_user.id, Task.status == "in_review")
        .order_by(Task.due_date.asc())
        .limit(8)
        .all()
    )
    stats.action_tasks = [serialize_task(t) for t in review_tasks]

    recent_logs = (
        db.query(ActivityLog)
        .options(joinedload(ActivityLog.task), joinedload(ActivityLog.actor))
        .join(Task, ActivityLog.task_id == Task.id)
        .join(Project, Task.project_id == Project.id)
        .filter(Project.manager_id == current_user.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(12)
        .all()
    )
    stats.recent_activities = [
        RecentActivityItem(
            id=log.id,
            task_id=log.task_id,
            ticket_key=log.task.ticket_key if log.task else f"#{log.task_id}",
            task_title=log.task.title if log.task else "Deleted task",
            actor_name=log.actor.full_name if log.actor else "System",
            actor_role=log.actor.role if log.actor else "system",
            action=log.action,
            details=log.details,
            created_at=log.created_at,
        )
        for log in recent_logs
    ]
    return stats


@router.get("/developer", response_model=DashboardStats)
def developer_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Personal task statistics and active work queue for the authenticated developer."""
    project_query = db.query(Project).filter(Project.developers.any(User.id == current_user.id))
    task_query = db.query(Task).filter(Task.assigned_to == current_user.id)
    stats = _build_dashboard_stats(db=db, project_query=project_query, task_query=task_query)

    active_tasks = (
        db.query(Task)
        .options(joinedload(Task.project), joinedload(Task.assignee))
        .filter(Task.assigned_to == current_user.id, Task.status != "completed")
        .order_by(Task.due_date.asc())
        .limit(10)
        .all()
    )
    stats.action_tasks = [serialize_task(t) for t in active_tasks]
    return stats
