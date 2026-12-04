"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/api";
import { BarChart, DonutChart } from "@/components/Charts";

export function DashboardView({ endpoint, title, subtitle }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(endpoint)
      .then((data) => {
        if (active) setStats(data);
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
  }, [endpoint]);

  if (loading) return <div className="loading-state">Loading dashboard metrics...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!stats) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <div style={{ display: "flex", gap: "0.6rem" }}>
          <Link href="/projects" className="btn btn-secondary">
            View Projects
          </Link>
          <Link href="/tasks" className="btn btn-primary">
            View Tasks
          </Link>
        </div>
      </div>

      <section className="stats-grid" aria-label="Key metrics">
        {stats.total_users !== null && stats.total_users !== undefined && (
          <div className="stat-card">
            <div className="stat-label">Team Members</div>
            <div className="stat-value">{stats.total_users}</div>
          </div>
        )}
        <div className="stat-card">
          <div className="stat-label">Projects</div>
          <div className="stat-value">{stats.total_projects}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Tasks</div>
          <div className="stat-value">{stats.total_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending</div>
          <div className="stat-value">{stats.pending_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">In Progress</div>
          <div className="stat-value">{stats.in_progress_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completed</div>
          <div className="stat-value success">{stats.completed_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overdue</div>
          <div className="stat-value danger">{stats.overdue_tasks}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completion Rate</div>
          <div className="stat-value">{stats.completion_percentage}%</div>
        </div>
      </section>

      <section className="charts-grid" aria-label="Visual reports">
        <DonutChart title="Tasks by Status" data={stats.status_breakdown} />
        <BarChart title="Tasks by Priority" data={stats.priority_breakdown} />
      </section>

      <section className="card">
        <h2 className="card-title">Project Progress</h2>
        {stats.project_progress.length === 0 ? (
          <div className="empty-state">No projects found for your scope.</div>
        ) : (
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Project progress table">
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
    </div>
  );
}
