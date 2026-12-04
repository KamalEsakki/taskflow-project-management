"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { BarChart, DonutChart } from "@/components/Charts";
import { Modal } from "@/components/Modal";
import { StatusBadge } from "@/components/StatusBadge";
import { apiRequest } from "@/lib/api";

export default function DeveloperDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={["developer", "project_manager", "admin"]}>
      <DeveloperDashboardContent />
    </ProtectedRoute>
  );
}

function DeveloperDashboardContent() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeTask, setActiveTask] = useState(null);
  const [statusInput, setStatusInput] = useState("in_progress");
  const [progressNotes, setProgressNotes] = useState("");
  const [hoursToday, setHoursToday] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadStats = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest("/api/dashboard/developer");
      setStats(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const openProgressModal = (task) => {
    setActiveTask(task);
    setStatusInput(task.status);
    setProgressNotes(task.progress_notes || "");
    setHoursToday("");
    setFormError("");
  };

  const handleProgressSave = async (e) => {
    e.preventDefault();
    if (!activeTask) return;
    setFormError("");
    setSaving(true);
    try {
      const payload = {
        status: statusInput,
        progress_notes: progressNotes,
      };
      if (hoursToday && Number(hoursToday) > 0) {
        payload.hours_worked_today = Number(hoursToday);
      }
      await apiRequest(`/api/tasks/${activeTask.id}/progress`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setActiveTask(null);
      await loadStats();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="loading-state">Loading your tasks...</div>;
  if (error && !stats) return <div className="alert alert-error">{error}</div>;
  if (!stats) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Developer Workspace</h1>
          <p className="page-subtitle">
            Update ticket status, log today&apos;s work hours, add progress notes, and submit for review.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <Link href="/tasks" className="btn btn-primary">
            All My Tasks
          </Link>
          <Link href="/projects" className="btn btn-secondary">
            My Projects
          </Link>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {stats.overdue_tasks > 0 && (
        <div className="alert alert-warning" role="status">
          Attention: You have <strong>{stats.overdue_tasks}</strong> overdue ticket(s) that need an update.
        </div>
      )}

      <section className="stats-grid" aria-label="Personal task metrics">
        <div className="stat-card">
          <div className="stat-label">My Projects</div>
          <div className="stat-value">{stats.total_projects}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Assigned Tickets</div>
          <div className="stat-value">{stats.total_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">In Progress</div>
          <div className="stat-value">{stats.in_progress_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">In Review</div>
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
          <div className="stat-label">My Completion</div>
          <div className="stat-value success">{stats.completion_percentage}%</div>
        </div>
      </section>

      <section className="card" style={{ marginBottom: "1.5rem" }}>
        <h2 className="card-title">My Active Tickets ({stats.action_tasks.length})</h2>
        {stats.action_tasks.length === 0 ? (
          <div className="empty-state">You have no open tickets right now.</div>
        ) : (
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="My active tickets">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Task &amp; Latest Progress</th>
                  <th>Est / Logged</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Due Date</th>
                  <th>Actions</th>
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
                    <td data-label="Est / Logged">
                      {t.estimated_hours}h / {t.logged_hours}h
                    </td>
                    <td data-label="Priority">
                      <StatusBadge value={t.priority} />
                    </td>
                    <td data-label="Status">
                      <StatusBadge value={t.status} />
                    </td>
                    <td data-label="Due Date">
                      <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                        <span>{t.due_date}</span>
                        {t.is_overdue && <StatusBadge value="overdue" />}
                      </div>
                    </td>
                    <td data-label="Actions">
                      <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => openProgressModal(t)}
                        >
                          Update Progress
                        </button>
                        <Link href={`/tasks/${t.id}`} className="btn btn-secondary btn-sm">
                          Comments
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

      <section className="charts-grid" aria-label="Personal task charts">
        <DonutChart title="My Tasks by Status" data={stats.status_breakdown} />
        <BarChart title="My Tasks by Priority" data={stats.priority_breakdown} />
      </section>

      <Modal
        open={Boolean(activeTask)}
        title={activeTask ? `Update ${activeTask.ticket_key}: ${activeTask.title}` : "Update Progress"}
        onClose={() => setActiveTask(null)}
      >
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        {activeTask && (
          <form onSubmit={handleProgressSave}>
            <div style={{ fontSize: "0.86rem", color: "var(--text-muted)", marginBottom: "1rem" }}>
              Estimated: <strong>{activeTask.estimated_hours}h</strong> &middot; Logged so far:{" "}
              <strong>{activeTask.logged_hours}h</strong>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="dev-status">Status</label>
                <select
                  id="dev-status"
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value)}
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="in_review">In Review (Submit for Review)</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="dev-hours">Hours Worked Today</label>
                <input
                  id="dev-hours"
                  type="number"
                  step="0.25"
                  min="0"
                  max="24"
                  placeholder="e.g. 2.5"
                  value={hoursToday}
                  onChange={(e) => setHoursToday(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="dev-notes">Progress Description</label>
              <textarea
                id="dev-notes"
                placeholder="What did you complete or update today?"
                value={progressNotes}
                onChange={(e) => setProgressNotes(e.target.value)}
              />
            </div>

            <div className="dialog-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setActiveTask(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving..." : "Save Progress"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
