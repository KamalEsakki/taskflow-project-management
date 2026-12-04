"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";

export default function TaskDetailPage() {
  return (
    <ProtectedRoute>
      <TaskDetailContent />
    </ProtectedRoute>
  );
}

function TaskDetailContent() {
  const { id } = useParams();
  const { user } = useAuth();
  const canComplete = user?.role === "admin" || user?.role === "project_manager";

  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [commentText, setCommentText] = useState("");

  const [statusInput, setStatusInput] = useState("pending");
  const [progressNotes, setProgressNotes] = useState("");
  const [hoursToday, setHoursToday] = useState("");
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [posting, setPosting] = useState(false);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [t, c, a] = await Promise.all([
        apiRequest(`/api/tasks/${id}`),
        apiRequest(`/api/tasks/${id}/comments`),
        apiRequest(`/api/tasks/${id}/activity`),
      ]);
      setTask(t);
      setStatusInput(t.status);
      setProgressNotes(t.progress_notes || "");
      setComments(c);
      setActivity(a);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleProgressSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setProgressMsg("");
    setSavingProgress(true);
    try {
      const payload = {
        status: statusInput,
        progress_notes: progressNotes,
      };
      if (hoursToday && Number(hoursToday) > 0) {
        payload.hours_worked_today = Number(hoursToday);
      }
      await apiRequest(`/api/tasks/${id}/progress`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setHoursToday("");
      setProgressMsg("Progress and work log saved.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProgress(false);
    }
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPosting(true);
    setError("");
    try {
      await apiRequest(`/api/tasks/${id}/comments`, {
        method: "POST",
        body: JSON.stringify({ content: commentText.trim() }),
      });
      setCommentText("");
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  };

  if (loading) return <div className="loading-state">Loading ticket details...</div>;
  if (error && !task) return <div className="alert alert-error">{error}</div>;
  if (!task) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <Link href="/tasks" style={{ fontSize: "0.85rem" }}>
            &larr; Back to Tasks
          </Link>
          <h1 className="page-title" style={{ marginTop: "0.3rem" }}>
            <span style={{ fontFamily: "monospace", color: "var(--primary)", marginRight: "0.5rem" }}>
              {task.ticket_key}
            </span>
            {task.title}
          </h1>
          <p className="page-subtitle">
            Project: <Link href={`/projects/${task.project_id}`}>{task.project_name}</Link>
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <StatusBadge value={task.priority} />
          <StatusBadge value={task.status} />
          {task.is_overdue && <StatusBadge value="overdue" />}
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {progressMsg && (
        <div className="alert alert-success" role="status">
          {progressMsg}
        </div>
      )}

      <div className="two-col-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <section className="card">
            <h2 className="card-title">Ticket Details</h2>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{task.description || "No description provided."}</p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                gap: "0.75rem",
                marginTop: "1.25rem",
                paddingTop: "1rem",
                borderTop: "1px solid var(--border)",
                fontSize: "0.88rem",
              }}
            >
              <div>
                <strong>Assigned Developer</strong>
                <div>{task.assignee ? task.assignee.full_name : "Unassigned"}</div>
              </div>
              <div>
                <strong>Estimated Time</strong>
                <div>{task.estimated_hours} hrs</div>
              </div>
              <div>
                <strong>Logged Time</strong>
                <div>{task.logged_hours} hrs</div>
              </div>
              <div>
                <strong>Start / Due Date</strong>
                <div>
                  {task.start_date} &rarr; {task.due_date}
                </div>
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">Update Progress &amp; Log Today&apos;s Work</h2>
            <form onSubmit={handleProgressSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="detail-status">Status</label>
                  <select
                    id="detail-status"
                    value={statusInput}
                    onChange={(e) => setStatusInput(e.target.value)}
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="in_review">In Review (Submit)</option>
                    {(canComplete || task.status === "completed") && (
                      <option value="completed">Completed</option>
                    )}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="detail-hours">Hours Worked Today</label>
                  <input
                    id="detail-hours"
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
                <label htmlFor="detail-progress-notes">Progress Description</label>
                <textarea
                  id="detail-progress-notes"
                  placeholder="Describe what you implemented or updated today..."
                  value={progressNotes}
                  onChange={(e) => setProgressNotes(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={savingProgress}>
                {savingProgress ? "Saving..." : "Save Progress & Time"}
              </button>
            </form>
          </section>

          <section className="card">
            <h2 className="card-title">Comments ({comments.length})</h2>
            <div className="comment-list" style={{ marginBottom: "1rem" }}>
              {comments.length === 0 ? (
                <div className="empty-state" style={{ padding: "1.25rem 0" }}>
                  No comments yet. Add a progress update or question below.
                </div>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="comment-item">
                    <div className="meta-line">
                      <span className="meta-author">
                        {c.author.full_name} ({c.author.role.replace("_", " ")})
                      </span>
                      <span>{new Date(c.created_at).toLocaleString()}</span>
                    </div>
                    <div>{c.content}</div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleCommentSubmit}>
              <div className="form-group">
                <label htmlFor="comment-input">Add Comment</label>
                <textarea
                  id="comment-input"
                  placeholder="Write a progress update or review feedback..."
                  required
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={posting}>
                {posting ? "Posting..." : "Post Comment"}
              </button>
            </form>
          </section>
        </div>

        <section className="card">
          <h2 className="card-title">Activity History</h2>
          {activity.length === 0 ? (
            <div className="empty-state">No activity recorded yet.</div>
          ) : (
            <div className="activity-list">
              {activity.map((entry) => (
                <div key={entry.id} className="activity-item">
                  <div className="meta-line">
                    <span className="meta-author">{entry.actor ? entry.actor.full_name : "System"}</span>
                    <span>{new Date(entry.created_at).toLocaleString()}</span>
                  </div>
                  <div style={{ fontSize: "0.88rem" }}>{entry.details}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
