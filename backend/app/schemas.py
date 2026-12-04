from datetime import date, datetime
from typing import Generic, Literal, TypeVar
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


RoleType = Literal["admin", "project_manager", "developer"]
ProjectStatusType = Literal["planning", "active", "on_hold", "completed"]
TaskPriorityType = Literal["low", "medium", "high", "critical"]
TaskStatusType = Literal["pending", "in_progress", "in_review", "completed"]

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int
    total_pages: int


# --- Auth & Users ---

class UserBase(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr


class UserRegister(UserBase):
    password: str = Field(..., min_length=6, max_length=128)


class UserCreateByAdmin(UserBase):
    password: str = Field(..., min_length=6, max_length=128)
    role: RoleType = "developer"
    is_active: bool = True


class UserUpdateByAdmin(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    role: RoleType | None = None
    is_active: bool | None = None


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    current_password: str | None = None
    new_password: str | None = Field(default=None, min_length=6, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr
    role: RoleType
    is_active: bool
    created_at: datetime


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr
    role: RoleType


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Projects ---

class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=180)
    description: str = Field(default="", max_length=4000)
    status: ProjectStatusType = "planning"
    start_date: date
    end_date: date
    manager_id: int | None = None
    developer_ids: list[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("Project end_date cannot be earlier than start_date")
        return self


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=180)
    description: str | None = Field(default=None, max_length=4000)
    status: ProjectStatusType | None = None
    start_date: date | None = None
    end_date: date | None = None
    manager_id: int | None = None
    developer_ids: list[int] | None = None


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    status: ProjectStatusType
    start_date: date
    end_date: date
    manager_id: int | None
    manager: UserSummary | None = None
    developers: list[UserSummary] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


# --- Tasks ---

class TaskCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str = Field(default="", max_length=4000)
    project_id: int
    assigned_to: int | None = None
    priority: TaskPriorityType = "medium"
    status: TaskStatusType = "pending"
    estimated_hours: float = Field(default=0.0, ge=0.0, le=1000.0)
    start_date: date
    due_date: date

    @model_validator(mode="after")
    def check_dates(self):
        if self.due_date < self.start_date:
            raise ValueError("Task due_date cannot be earlier than start_date")
        return self


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    assigned_to: int | None = None
    priority: TaskPriorityType | None = None
    status: TaskStatusType | None = None
    estimated_hours: float | None = Field(default=None, ge=0.0, le=1000.0)
    start_date: date | None = None
    due_date: date | None = None


class TaskStatusUpdate(BaseModel):
    status: TaskStatusType


class TaskProgressUpdate(BaseModel):
    status: TaskStatusType | None = None
    progress_notes: str | None = Field(default=None, max_length=4000)
    hours_worked_today: float | None = Field(default=None, gt=0.0, le=24.0)


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_key: str
    title: str
    description: str
    progress_notes: str
    project_id: int
    project_name: str | None = None
    assigned_to: int | None
    assignee: UserSummary | None = None
    priority: TaskPriorityType
    status: TaskStatusType
    estimated_hours: float
    logged_hours: float
    start_date: date
    due_date: date
    is_overdue: bool = False
    created_at: datetime
    updated_at: datetime


# --- Comments & Activity Logs ---

class CommentCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    user_id: int
    author: UserSummary
    content: str
    created_at: datetime


class ActivityLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    user_id: int | None
    actor: UserSummary | None = None
    action: str
    details: str
    created_at: datetime


# --- Dashboard Analytics ---

class LabelCount(BaseModel):
    label: str
    count: int


class ProjectProgressItem(BaseModel):
    project_id: int
    project_name: str
    total_tasks: int
    completed_tasks: int
    completion_rate: float


class TeamMemberPerformance(BaseModel):
    user_id: int
    full_name: str
    role: RoleType
    assigned_tasks: int
    completed_tasks: int
    overdue_tasks: int
    estimated_hours: float = 0.0
    logged_hours: float = 0.0
    completion_rate: float


class RecentActivityItem(BaseModel):
    id: int
    task_id: int
    ticket_key: str
    task_title: str
    actor_name: str
    actor_role: str
    action: str
    details: str
    created_at: datetime


class DashboardStats(BaseModel):
    total_projects: int
    total_tasks: int
    pending_tasks: int
    in_progress_tasks: int
    in_review_tasks: int
    completed_tasks: int
    overdue_tasks: int
    total_estimated_hours: float = 0.0
    total_logged_hours: float = 0.0
    completion_percentage: float
    status_breakdown: list[LabelCount]
    priority_breakdown: list[LabelCount]
    project_progress: list[ProjectProgressItem] = Field(default_factory=list)
    total_users: int | None = None
    team_performance: list[TeamMemberPerformance] = Field(default_factory=list)
    action_tasks: list[TaskOut] = Field(default_factory=list)
    recent_activities: list[RecentActivityItem] = Field(default_factory=list)
