"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StatusBadge } from "@/components/StatusBadge";
import { apiRequest } from "@/lib/api";

export default function ProjectDetailPage() {
  return (
    <ProtectedRoute>
      <ProjectDetailContent />
    </ProtectedRoute>
  );
}

function ProjectDetailContent() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest(`/api/projects/${id}`),
      apiRequest(`/api/tasks?project_id=${id}&page_size=50`),
    ])
      .then(([proj, taskRes]) => {
        if (!active) return;
        setProject(proj);
        setTasks(taskRes.items || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <div className="loading-state">Loading project details...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!project) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <Link href="/projects" style={{ fontSize: "0.85rem" }}>
            &larr; Back to Projects
          </Link>
          <h1 className="page-title" style={{ marginTop: "0.3rem" }}>
            {project.name}
          </h1>
          <p className="page-subtitle">{project.description || "No description provided."}</p>
        </div>
        <StatusBadge value={project.status} />
      </div>

      <div className="two-col-grid" style={{ marginBottom: "1.5rem" }}>
        <section className="card">
          <h2 className="card-title">Project Tasks ({tasks.length})</h2>
          {tasks.length === 0 ? (
            <div className="empty-state">No tasks have been created for this project yet.</div>
          ) : (
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Project tasks">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Assignee</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((t) => (
                    <tr key={t.id}>
                      <td data-label="Title">
                        <Link href={`/tasks/${t.id}`}>{t.title}</Link>
                      </td>
                      <td data-label="Assignee">{t.assignee ? t.assignee.full_name : "Unassigned"}</td>
                      <td data-label="Priority">
                        <StatusBadge value={t.priority} />
                      </td>
                      <td data-label="Status">
                        <StatusBadge value={t.status} />
                      </td>
                      <td data-label="Due Date">{t.due_date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Team &amp; Timeline</h2>
          <p style={{ fontSize: "0.9rem", margin: "0 0 0.75rem" }}>
            <strong>Timeline:</strong> {project.start_date} to {project.end_date}
          </p>
          <p style={{ fontSize: "0.9rem", margin: "0 0 0.75rem" }}>
            <strong>Project Manager:</strong> {project.manager ? project.manager.full_name : "Unassigned"}
          </p>
          <div>
            <strong style={{ fontSize: "0.9rem" }}>Assigned Developers:</strong>
            {project.developers.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}>No developers assigned.</p>
            ) : (
              <ul style={{ paddingLeft: "1.1rem", margin: "0.4rem 0 0", fontSize: "0.9rem" }}>
                {project.developers.map((dev) => (
                  <li key={dev.id}>{dev.full_name}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
