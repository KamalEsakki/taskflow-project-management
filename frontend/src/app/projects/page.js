"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Modal } from "@/components/Modal";
import { Pagination } from "@/components/Pagination";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";

export default function ProjectsPage() {
  return (
    <ProtectedRoute>
      <ProjectsContent />
    </ProtectedRoute>
  );
}

function ProjectsContent() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [managers, setManagers] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState({
    name: "",
    description: "",
    status: "planning",
    start_date: "",
    end_date: "",
    manager_id: "",
    developer_ids: [],
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), page_size: "10" });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      const res = await apiRequest(`/api/projects?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([
      apiRequest("/api/users/team?role=project_manager"),
      apiRequest("/api/users/team?role=developer"),
    ])
      .then(([mgrs, devs]) => {
        setManagers(mgrs);
        setDevelopers(devs);
      })
      .catch(() => {});
  }, [isAdmin]);

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingProject(null);
    setFormState({
      name: "",
      description: "",
      status: "planning",
      start_date: today,
      end_date: today,
      manager_id: "",
      developer_ids: [],
    });
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (project) => {
    setEditingProject(project);
    setFormState({
      name: project.name,
      description: project.description,
      status: project.status,
      start_date: project.start_date,
      end_date: project.end_date,
      manager_id: project.manager_id ? String(project.manager_id) : "",
      developer_ids: project.developers.map((d) => d.id),
    });
    setFormError("");
    setModalOpen(true);
  };

  const toggleDeveloper = (devId) => {
    setFormState((prev) => {
      const exists = prev.developer_ids.includes(devId);
      return {
        ...prev,
        developer_ids: exists
          ? prev.developer_ids.filter((id) => id !== devId)
          : [...prev.developer_ids, devId],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    if (formState.end_date < formState.start_date) {
      setFormError("End date cannot be earlier than start date.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...formState,
        manager_id: formState.manager_id ? Number(formState.manager_id) : null,
      };
      if (editingProject) {
        await apiRequest(`/api/projects/${editingProject.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/api/projects", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadProjects();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (projectId) => {
    if (!window.confirm("Delete this project and all its tasks?")) return;
    try {
      await apiRequest(`/api/projects/${projectId}`, { method: "DELETE" });
      await loadProjects();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">Track project timelines, managers, and assigned developers.</p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            + New Project
          </button>
        )}
      </div>

      <search>
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadProjects();
          }}
        >
          <input
            type="search"
            className="toolbar-search"
            placeholder="Search projects by name or description..."
            aria-label="Search projects"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="toolbar-select"
            aria-label="Filter by project status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
          </select>
        </form>
      </search>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="loading-state">Loading projects...</div>
      ) : data.items.length === 0 ? (
        <div className="card empty-state">No projects found.</div>
      ) : (
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Projects table">
          <table className="data-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th>Manager</th>
                <th>Developers</th>
                <th>Timeline</th>
                {isAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <td data-label="Project">
                    <Link href={`/projects/${p.id}`} style={{ fontWeight: 600 }}>
                      {p.name}
                    </Link>
                  </td>
                  <td data-label="Status">
                    <StatusBadge value={p.status} />
                  </td>
                  <td data-label="Manager">{p.manager ? p.manager.full_name : "Unassigned"}</td>
                  <td data-label="Developers">{p.developers.length}</td>
                  <td data-label="Timeline">
                    {p.start_date} to {p.end_date}
                  </td>
                  {isAdmin && (
                    <td data-label="Actions">
                      <div style={{ display: "flex", gap: "0.45rem" }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditModal(p)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(p.id)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.total_pages} total={data.total} onPageChange={setPage} />

      <Modal open={modalOpen} title={editingProject ? "Edit Project" : "Create Project"} onClose={() => setModalOpen(false)}>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave}>
          <div className="form-group">
            <label htmlFor="proj-name">Project Name</label>
            <input
              id="proj-name"
              type="text"
              required
              minLength={2}
              value={formState.name}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label htmlFor="proj-desc">Description</label>
            <textarea
              id="proj-desc"
              value={formState.description}
              onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="proj-status">Status</label>
              <select
                id="proj-status"
                value={formState.status}
                onChange={(e) => setFormState((s) => ({ ...s, status: e.target.value }))}
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="proj-manager">Project Manager</label>
              <select
                id="proj-manager"
                value={formState.manager_id}
                onChange={(e) => setFormState((s) => ({ ...s, manager_id: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="proj-start">Start Date</label>
              <input
                id="proj-start"
                type="date"
                required
                value={formState.start_date}
                onChange={(e) => setFormState((s) => ({ ...s, start_date: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label htmlFor="proj-end">End Date</label>
              <input
                id="proj-end"
                type="date"
                required
                value={formState.end_date}
                onChange={(e) => setFormState((s) => ({ ...s, end_date: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Assign Developers</label>
            {developers.length === 0 ? (
              <span className="field-hint">No active developers available.</span>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem", maxHeight: 140, overflowY: "auto", padding: "0.5rem", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)" }}>
                {developers.map((dev) => (
                  <label key={dev.id} style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontWeight: 400, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={formState.developer_ids.includes(dev.id)}
                      onChange={() => toggleDeveloper(dev.id)}
                    />
                    {dev.full_name}
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : editingProject ? "Save Changes" : "Create Project"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
