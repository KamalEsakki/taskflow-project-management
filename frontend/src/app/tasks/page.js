"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Modal } from "@/components/Modal";
import { Pagination } from "@/components/Pagination";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";

export default function TasksPage() {
  return (
    <ProtectedRoute>
      <TasksContent />
    </ProtectedRoute>
  );
}

function TasksContent() {
  const { user } = useAuth();
  const canManage = user?.role === "admin" || user?.role === "project_manager";

  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState("asc");
  const [viewMode, setViewMode] = useState("list");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [projects, setProjects] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState({
    title: "",
    description: "",
    project_id: "",
    assigned_to: "",
    priority: "medium",
    status: "pending",
    estimated_hours: "4",
    start_date: "",
    due_date: "",
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: "10",
        sort_by: "due_date",
        sort_order: sortOrder,
      });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (priorityFilter) params.set("priority", priorityFilter);
      if (overdueOnly) params.set("overdue_only", "true");
      const res = await apiRequest(`/api/tasks?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter, overdueOnly, sortOrder]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (!canManage) return;
    Promise.all([
      apiRequest("/api/projects?page_size=100"),
      apiRequest("/api/users/team?role=developer"),
    ])
      .then(([projRes, devs]) => {
        setProjects(projRes.items || []);
        setDevelopers(devs);
      })
      .catch(() => {});
  }, [canManage]);

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingTask(null);
    setFormState({
      title: "",
      description: "",
      project_id: projects[0]?.id ? String(projects[0].id) : "",
      assigned_to: "",
      priority: "medium",
      status: "pending",
      estimated_hours: "4",
      start_date: today,
      due_date: today,
    });
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setFormState({
      title: task.title,
      description: task.description,
      project_id: String(task.project_id),
      assigned_to: task.assigned_to ? String(task.assigned_to) : "",
      priority: task.priority,
      status: task.status,
      estimated_hours: String(task.estimated_hours ?? 0),
      start_date: task.start_date,
      due_date: task.due_date,
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    if (formState.due_date < formState.start_date) {
      setFormError("Due date cannot be earlier than start date.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: formState.title,
        description: formState.description,
        assigned_to: formState.assigned_to ? Number(formState.assigned_to) : null,
        priority: formState.priority,
        status: formState.status,
        estimated_hours: Number(formState.estimated_hours || 0),
        start_date: formState.start_date,
        due_date: formState.due_date,
      };
      if (editingTask) {
        await apiRequest(`/api/tasks/${editingTask.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/api/tasks", {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            project_id: Number(formState.project_id),
          }),
        });
      }
      setModalOpen(false);
      await loadTasks();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (taskId, newStatus) => {
    setError("");
    try {
      await apiRequest(`/api/tasks/${taskId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (taskId) => {
    if (!window.confirm("Delete this task?")) return;
    try {
      await apiRequest(`/api/tasks/${taskId}`, { method: "DELETE" });
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExportCsv = () => {
    const headers = ["Ticket", "Title", "Project", "Assignee", "Priority", "Status", "Est Hours", "Logged Hours", "Due Date"];
    const escapeCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = data.items.map((t) => [
      t.ticket_key,
      t.title,
      t.project_name || `#${t.project_id}`,
      t.assignee ? t.assignee.full_name : "Unassigned",
      t.priority,
      t.status,
      t.estimated_hours,
      t.logged_hours,
      t.due_date,
    ]);
    const csv = [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tasks-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const boardColumns = [
    { key: "pending", label: "Pending" },
    { key: "in_progress", label: "In Progress" },
    { key: "in_review", label: "In Review" },
    { key: "completed", label: "Completed" },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">Search, filter, prioritize, and track task deadlines.</p>
        </div>
        <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === "list" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setViewMode("list")}
          >
            List View
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === "board" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setViewMode("board")}
          >
            Board View
          </button>
          {canManage && data.items.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
              Export CSV
            </button>
          )}
          {canManage && (
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              + New Task
            </button>
          )}
        </div>
      </div>

      <search>
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadTasks();
          }}
        >
          <input
            type="search"
            className="toolbar-search"
            placeholder="Search tasks by title..."
            aria-label="Search tasks by title"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="toolbar-select"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="in_review">In Review</option>
            <option value="completed">Completed</option>
          </select>
          <select
            className="toolbar-select"
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <select
            className="toolbar-select"
            aria-label="Sort by due date"
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value);
              setPage(1);
            }}
          >
            <option value="asc">Due Date (Earliest)</option>
            <option value="desc">Due Date (Latest)</option>
          </select>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontWeight: 500, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                setPage(1);
              }}
            />
            Overdue only
          </label>
        </form>
      </search>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="loading-state">Loading tasks...</div>
      ) : data.items.length === 0 ? (
        <div className="card empty-state">No tasks match your current filters.</div>
      ) : viewMode === "board" ? (
        <div className="kanban-board" role="region" aria-label="Tasks Kanban board">
          {boardColumns.map((col) => {
            const colTasks = data.items.filter((t) => t.status === col.key);
            return (
              <div key={col.key} className="kanban-col">
                <div className="kanban-col-header">
                  <span>{col.label}</span>
                  <span>{colTasks.length}</span>
                </div>
                {colTasks.length === 0 ? (
                  <div style={{ fontSize: "0.82rem", color: "var(--text-subtle)", padding: "0.5rem 0" }}>
                    No tickets
                  </div>
                ) : (
                  colTasks.map((t) => (
                    <article key={t.id} className="kanban-card">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <Link href={`/tasks/${t.id}`} style={{ fontWeight: 700, fontFamily: "monospace", fontSize: "0.82rem" }}>
                          {t.ticket_key}
                        </Link>
                        <StatusBadge value={t.priority} />
                      </div>
                      <Link href={`/tasks/${t.id}`} style={{ fontWeight: 600, fontSize: "0.92rem" }}>
                        {t.title}
                      </Link>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        {t.assignee ? t.assignee.full_name : "Unassigned"} &middot; {t.logged_hours}h / {t.estimated_hours}h
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.78rem" }}>
                        <span>Due {t.due_date}</span>
                        {t.is_overdue && <StatusBadge value="overdue" />}
                      </div>
                    </article>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Tasks table">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Task</th>
                <th>Project</th>
                <th>Assignee</th>
                <th>Est / Logged</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => (
                <tr key={t.id}>
                  <td data-label="Ticket">
                    <Link href={`/tasks/${t.id}`} style={{ fontWeight: 700, fontFamily: "monospace" }}>
                      {t.ticket_key}
                    </Link>
                  </td>
                  <td data-label="Task">
                    <Link href={`/tasks/${t.id}`} style={{ fontWeight: 600 }}>
                      {t.title}
                    </Link>
                  </td>
                  <td data-label="Project">{t.project_name || `#${t.project_id}`}</td>
                  <td data-label="Assignee">{t.assignee ? t.assignee.full_name : "Unassigned"}</td>
                  <td data-label="Est / Logged">
                    {t.estimated_hours}h / {t.logged_hours}h
                  </td>
                  <td data-label="Priority">
                    <StatusBadge value={t.priority} />
                  </td>
                  <td data-label="Status">
                    <select
                      aria-label={`Change status for ${t.title}`}
                      value={t.status}
                      onChange={(e) => handleQuickStatus(t.id, e.target.value)}
                      style={{ minHeight: 34, padding: "0.25rem 0.5rem", width: "auto" }}
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="in_review">In Review</option>
                      {(canManage || t.status === "completed") && <option value="completed">Completed</option>}
                    </select>
                  </td>
                  <td data-label="Due Date">
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                      <span>{t.due_date}</span>
                      {t.is_overdue && <StatusBadge value="overdue" />}
                    </div>
                  </td>
                  <td data-label="Actions">
                    <div style={{ display: "flex", gap: "0.45rem" }}>
                      <Link href={`/tasks/${t.id}`} className="btn btn-secondary btn-sm">
                        Details
                      </Link>
                      {canManage && (
                        <>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditModal(t)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(t.id)}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.total_pages} total={data.total} onPageChange={setPage} />

      <Modal open={modalOpen} title={editingTask ? "Edit Task" : "Create Task"} onClose={() => setModalOpen(false)}>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave}>
          <div className="form-group">
            <label htmlFor="task-title">Task Title</label>
            <input
              id="task-title"
              type="text"
              required
              minLength={2}
              value={formState.title}
              onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label htmlFor="task-desc">Description</label>
            <textarea
              id="task-desc"
              value={formState.description}
              onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
            />
          </div>

          <div className="form-row">
            {!editingTask && (
              <div className="form-group">
                <label htmlFor="task-project">Project</label>
                <select
                  id="task-project"
                  required
                  value={formState.project_id}
                  onChange={(e) => setFormState((s) => ({ ...s, project_id: e.target.value }))}
                >
                  <option value="">Select a project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="task-assignee">Assign Developer</label>
              <select
                id="task-assignee"
                value={formState.assigned_to}
                onChange={(e) => setFormState((s) => ({ ...s, assigned_to: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {developers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="task-priority">Priority</label>
              <select
                id="task-priority"
                value={formState.priority}
                onChange={(e) => setFormState((s) => ({ ...s, priority: e.target.value }))}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="task-status">Status</label>
              <select
                id="task-status"
                value={formState.status}
                onChange={(e) => setFormState((s) => ({ ...s, status: e.target.value }))}
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="in_review">In Review</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="task-est">Estimated Hours</label>
              <input
                id="task-est"
                type="number"
                step="0.5"
                min="0"
                max="1000"
                required
                value={formState.estimated_hours}
                onChange={(e) => setFormState((s) => ({ ...s, estimated_hours: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="task-start">Start Date</label>
              <input
                id="task-start"
                type="date"
                required
                value={formState.start_date}
                onChange={(e) => setFormState((s) => ({ ...s, start_date: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label htmlFor="task-due">Due Date</label>
              <input
                id="task-due"
                type="date"
                required
                value={formState.due_date}
                onChange={(e) => setFormState((s) => ({ ...s, due_date: e.target.value }))}
              />
            </div>
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editingTask ? "Save Changes" : "Create Task"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
