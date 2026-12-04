"use client";

import Link from "next/link";

export function ActivityFeed({ title, items }) {
  return (
    <section className="card" style={{ marginTop: "1.5rem" }}>
      <h2 className="card-title">{title}</h2>
      {!items || items.length === 0 ? (
        <div className="empty-state">No developer updates or comments recorded yet.</div>
      ) : (
        <div className="activity-list">
          {items.map((item) => (
            <div key={item.id} className="activity-item">
              <div className="meta-line">
                <span className="meta-author">
                  {item.actor_name}{" "}
                  <span style={{ fontWeight: 400, color: "var(--text-subtle)", textTransform: "capitalize" }}>
                    ({item.actor_role.replace("_", " ")})
                  </span>
                </span>
                <span>{new Date(item.created_at).toLocaleString()}</span>
              </div>
              <div style={{ fontSize: "0.9rem" }}>
                <Link
                  href={`/tasks/${item.task_id}`}
                  style={{ fontWeight: 700, fontFamily: "monospace", marginRight: "0.45rem" }}
                >
                  {item.ticket_key}
                </Link>
                <span style={{ fontWeight: 600, marginRight: "0.45rem" }}>{item.task_title}:</span>
                <span>{item.details}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
