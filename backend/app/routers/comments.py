from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.models import ActivityLog, Comment, Task, User
from app.routers.tasks import ensure_task_read_access
from app.schemas import ActivityLogOut, CommentCreate, CommentOut


router = APIRouter(prefix="/api/tasks", tags=["Comments & Activity"])


def _get_authorized_task(task_id: int, db: Session, user: User) -> Task:
    task = db.query(Task).options(joinedload(Task.project)).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    ensure_task_read_access(task, user)
    return task


@router.get("/{task_id}/comments", response_model=list[CommentOut])
def list_comments(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List comments for a task (with task-level authorization)."""
    _get_authorized_task(task_id, db, current_user)
    return (
        db.query(Comment)
        .options(joinedload(Comment.author))
        .filter(Comment.task_id == task_id)
        .order_by(Comment.created_at.asc())
        .all()
    )


@router.post("/{task_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
def add_comment(
    task_id: int,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add a comment to a task and record it in the activity history."""
    _get_authorized_task(task_id, db, current_user)

    comment = Comment(
        task_id=task_id,
        user_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(comment)
    db.add(
        ActivityLog(
            task_id=task_id,
            user_id=current_user.id,
            action="comment_added",
            details=f'Commented: "{comment.content[:140]}"',
        )
    )
    db.commit()
    return (
        db.query(Comment)
        .options(joinedload(Comment.author))
        .filter(Comment.id == comment.id)
        .first()
    )


@router.get("/{task_id}/activity", response_model=list[ActivityLogOut])
def list_task_activity(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return chronological activity history for a task."""
    _get_authorized_task(task_id, db, current_user)
    return (
        db.query(ActivityLog)
        .options(joinedload(ActivityLog.actor))
        .filter(ActivityLog.task_id == task_id)
        .order_by(ActivityLog.created_at.desc())
        .all()
    )
