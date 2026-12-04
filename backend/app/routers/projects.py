import math
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import Project, User
from app.schemas import PaginatedResponse, ProjectCreate, ProjectOut, ProjectStatusType, ProjectUpdate


router = APIRouter(prefix="/api/projects", tags=["Projects"])


def _resolve_manager(db: Session, manager_id: int | None) -> User | None:
    if manager_id is None:
        return None
    manager = db.query(User).filter(User.id == manager_id, User.is_active.is_(True)).first()
    if not manager:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project manager not found")
    if manager.role not in ("project_manager", "admin"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assigned manager must have the project_manager or admin role",
        )
    return manager


def _resolve_developers(db: Session, developer_ids: list[int]) -> list[User]:
    if not developer_ids:
        return []
    unique_ids = list(dict.fromkeys(developer_ids))
    devs = db.query(User).filter(User.id.in_(unique_ids), User.is_active.is_(True)).all()
    if len(devs) != len(unique_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more selected developers were not found or are inactive",
        )
    return devs


def _ensure_project_access(project: Project, user: User) -> None:
    if user.role == "admin":
        return
    if user.role == "project_manager" and project.manager_id == user.id:
        return
    if user.role == "developer" and any(dev.id == user.id for dev in project.developers):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have access to this project",
    )


@router.get("", response_model=PaginatedResponse[ProjectOut])
def list_projects(
    search: str | None = Query(default=None, max_length=120),
    status_filter: ProjectStatusType | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List projects visible to the current user with search, status filter, and pagination."""
    query = db.query(Project).options(joinedload(Project.manager), joinedload(Project.developers))

    if current_user.role == "project_manager":
        query = query.filter(Project.manager_id == current_user.id)
    elif current_user.role == "developer":
        query = query.filter(Project.developers.any(User.id == current_user.id))

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(or_(Project.name.ilike(pattern), Project.description.ilike(pattern)))
    if status_filter:
        query = query.filter(Project.status == status_filter)

    total = query.distinct().count()
    items = (
        query.distinct()
        .order_by(Project.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    total_pages = max(1, math.ceil(total / page_size))
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    """Admin-only endpoint to create a project and assign a manager and developers."""
    _resolve_manager(db, payload.manager_id)
    developers = _resolve_developers(db, payload.developer_ids)

    project = Project(
        name=payload.name.strip(),
        description=payload.description.strip(),
        status=payload.status,
        start_date=payload.start_date,
        end_date=payload.end_date,
        manager_id=payload.manager_id,
        created_by=current_user.id,
        developers=developers,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return (
        db.query(Project)
        .options(joinedload(Project.manager), joinedload(Project.developers))
        .filter(Project.id == project.id)
        .first()
    )


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch a single project if the current user is authorized to view it."""
    project = (
        db.query(Project)
        .options(joinedload(Project.manager), joinedload(Project.developers))
        .filter(Project.id == project_id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    _ensure_project_access(project, current_user)
    return project


@router.put("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    """Admin-only endpoint to update a project's metadata, manager, or developers."""
    project = (
        db.query(Project)
        .options(joinedload(Project.manager), joinedload(Project.developers))
        .filter(Project.id == project_id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    new_start = payload.start_date or project.start_date
    new_end = payload.end_date or project.end_date
    if new_end < new_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project end_date cannot be earlier than start_date",
        )

    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description.strip()
    if payload.status is not None:
        project.status = payload.status
    if payload.start_date is not None:
        project.start_date = payload.start_date
    if payload.end_date is not None:
        project.end_date = payload.end_date
    if "manager_id" in payload.model_fields_set:
        _resolve_manager(db, payload.manager_id)
        project.manager_id = payload.manager_id
    if payload.developer_ids is not None:
        project.developers = _resolve_developers(db, payload.developer_ids)

    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    """Admin-only endpoint to delete a project."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    db.delete(project)
    db.commit()
