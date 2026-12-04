"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ActivityFeed } from "@/components/ActivityFeed";
import { BarChart, DonutChart } from "@/components/Charts";
import { Modal } from "@/components/Modal";
import { StatusBadge } from "@/components/StatusBadge";
import { apiRequest } from "@/lib/api";

export default function ManagerDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["project_manager", "admin"]}>
      <ManagerDashboardContent />
    </ProtectedRoute>
  );
}

function ManagerDashboardContent() {
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    title: "",
    description: "",
    project_id: "",
    assigned_to: "",
    priority: "medium",
    estimated_hours: "4",
    start_date: "",
    due_date: "",
  });

  const loadStats = useCallback(async () => {
    setError("");
    try {
      const [data, projRes, devs] = await Promise.all([
        apiRequest("/api/dashboard/manager"),
        apiRequest("/api/projects?page_size=50"),
        apiRequest("/api/users/team?role=developer"),
      ]);
      setStats(data);
      setProjects(projRes.items || []);
      setDevelopers(devs);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const openTicketModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setTicketForm({
      title: "",
      description: "",
      project_id: projects[0]?.id ? String(projects[0].id) : "",
      assigned_to: developers[0]?.id ? String(developers[0].id) : "",
      priority: "medium",
      estimated_hours: "4",
      start_date: today,
      due_date: today,
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    setFormError("");
    if (ticketForm.due_date < ticketForm.start_date) {
      setFormError("Due date cannot be earlier than start date.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: ticketForm.title,
          description: ticketForm.description,
          project_id: Number(ticketForm.project_id),
          assigned_to: ticketForm.assigned_to ? Number(ticketForm.assigned_to) : null,
          priority: ticketForm.priority,
          status: "pending",
          estimated_hours: Number(ticketForm.estimated_hours || 0),
          start_date: ticketForm.start_date,
          due_date: ticketForm.due_date,
        }),
      });
      setModalOpen(false);
      await loadStats();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReviewDecision = async (taskId, newStatus) => {
    setError("");
    try {
      await apiRequest(`/api/tasks/${taskId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      await loadStats();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <div className="loading-state">Loading manager workspace...</div>;
  if (error && !stats) return <div className="alert alert-error">{error}</div>;
  if (!stats) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Project Manager Workspace</h1>
          <p className="page-subtitle">
            Create &amp; assign tickets with time estimates, monitor progress, and review completed tasks.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-primary" onClick={openTicketModal}>
            + Create Ticket
          </button>
          <Link href="/tasks" className="btn btn-secondary">
            All Tasks
          </Link>
          <Link href="/projects" className="btn btn-secondary">
            Assigned Projects
          </Link>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {stats.in_review_tasks > 0 && (
        <div className="alert alert-info" role="status">
          Review Queue: <strong>{stats.in_review_tasks}</strong> ticket(s) submitted by developers are waiting for your review.
        </div>
      )}

      <section className="stats-grid" aria-label="Manager metrics">
        <div className="stat-card">
          <div className="stat-label">Assigned Projects</div>
          <div className="stat-value">{stats.total_projects}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Team Tasks</div>
          <div className="stat-value">{stats.total_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Awaiting Review</div>
          <div className="stat-value">{stats.in_review_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overdue</div>
          <div className="stat-value danger">{stats.overdue_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Hours (Logged / Est)</div>
          <div className="stat-value">
            {stats.total_logged_hours}h / {stats.total_estimated_hours}h
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completion Rate</div>
          <div className="stat-value success">{stats.completion_percentage}%</div>
        </div>
      </section>

      <section className="card" style={{ marginBottom: "1.5rem" }}>
        <h2 className="card-title">Tasks Awaiting Review ({stats.action_tasks.length})</h2>
        {stats.action_tasks.length === 0 ? (
          <div className="empty-state">No tasks are currently waiting for your review.</div>
        ) : (
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Tasks awaiting review">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Task</th>
                  <th>Developer</th>
                  <th>Logged / Est</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                  <th>Review Action</th>
                </tr>
              </thead>
              <tbody>
                {stats.action_tasks.map((t) => (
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
                      {t.progress_notes && (
                        <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
                          {t.progress_notes}
                        </div>
                      )}
                    </td>
                    <td data-label="Developer">{t.assignee ? t.assignee.full_name : "Unassigned"}</td>
                    <td data-label="Logged / Est">
                      {t.logged_hours}h / {t.estimated_hours}h
                    </td>
                    <td data-label="Priority">
                      <StatusBadge value={t.priority} />
                    </td>
                    <td data-label="Due Date">
                      <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                        <span>{t.due_date}</span>
                        {t.is_overdue && <StatusBadge value="overdue" />}
                      </div>
                    </td>
                    <td data-label="Review Action">
                      <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleReviewDecision(t.id, "completed")}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleReviewDecision(t.id, "in_progress")}
                        >
                          Request Changes
                        </button>
                        <Link href={`/tasks/${t.id}`} className="btn btn-secondary btn-sm">
                          Comment
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="charts-grid" aria-label="Manager charts">
        <DonutChart title="Managed Tasks by Status" data={stats.status_breakdown} />
        <BarChart title="Managed Tasks by Priority" data={stats.priority_breakdown} />
      </section>

      <section className="card">
        <h2 className="card-title">Assigned Projects Progress</h2>
        {stats.project_progress.length === 0 ? (
          <div className="empty-state">No projects assigned to you yet.</div>
        ) : (
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Managed project progress">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Completed Tasks</th>
                  <th>Total Tasks</th>
                  <th>Completion</th>
                </tr>
              </thead>
              <tbody>
                {stats.project_progress.map((item) => (
                  <tr key={item.project_id}>
                    <td data-label="Project">
                      <Link href={`/projects/${item.project_id}`}>{item.project_name}</Link>
                    </td>
                    <td data-label="Completed">{item.completed_tasks}</td>
                    <td data-label="Total">{item.total_tasks}</td>
                    <td data-label="Completion">{item.completion_rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ActivityFeed
        title="Recent Developer Updates &amp; Comments"
        items={stats.recent_activities}
      />

      <Modal open={modalOpen} title="Create &amp; Assign Ticket" onClose={() => setModalOpen(false)}>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <form onSubmit={handleCreateTicket}>
          <div className="form-group">
            <label htmlFor="pm-ticket-title">Ticket Title</label>
            <input
              id="pm-ticket-title"
              type="text"
              required
              minLength={2}
              value={ticketForm.title}
              onChange={(e) => setTicketForm((s) => ({ ...s, title: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label htmlFor="pm-ticket-desc">Description</label>
            <textarea
              id="pm-ticket-desc"
              value={ticketForm.description}
              onChange={(e) => setTicketForm((s) => ({ ...s, description: e.target.value }))}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="pm-ticket-proj">Project</label>
              <select
                id="pm-ticket-proj"
                required
                value={ticketForm.project_id}
                onChange={(e) => setTicketForm((s) => ({ ...s, project_id: e.target.value }))}
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="pm-ticket-dev">Assign Developer</label>
              <select
                id="pm-ticket-dev"
                value={ticketForm.assigned_to}
                onChange={(e) => setTicketForm((s) => ({ ...s, assigned_to: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {developers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} ({d.email})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="pm-ticket-prio">Priority</label>
              <select
                id="pm-ticket-prio"
                value={ticketForm.priority}
                onChange={(e) => setTicketForm((s) => ({ ...s, priority: e.target.value }))}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="pm-ticket-est">Estimated Hours</label>
              <input
                id="pm-ticket-est"
                type="number"
                step="0.5"
                min="0"
                max="1000"
                required
                value={ticketForm.estimated_hours}
                onChange={(e) => setTicketForm((s) => ({ ...s, estimated_hours: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="pm-ticket-start">Start Date</label>
              <input
                id="pm-ticket-start"
                type="date"
                required
                value={ticketForm.start_date}
                onChange={(e) => setTicketForm((s) => ({ ...s, start_date: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label htmlFor="pm-ticket-due">Due Date</label>
              <input
                id="pm-ticket-due"
                type="date"
                required
                value={ticketForm.due_date}
                onChange={(e) => setTicketForm((s) => ({ ...s, due_date: e.target.value }))}
              />
            </div>
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Creating..." : "Create Ticket"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
