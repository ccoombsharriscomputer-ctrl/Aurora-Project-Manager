import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import type { Project } from "../api/types";
import { extractErrorMessage, useAuth } from "../context/AuthContext";
import { formatDueDate } from "../utils/format";

interface Milestone {
  subProjectId: string;
  name: string;
  date: string;
  totalTasks: number;
  doneTasks: number;
  complete: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Due dates are stored as UTC midnight, so "today" has to be UTC midnight too for the day count
// to come out whole.
function daysFromToday(iso: string): number {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((new Date(iso).getTime() - today) / DAY_MS);
}

// A strip across the top of the project page: one dot per sub-project that has dated tasks, at
// its last task due date. Built by the server from the tasks themselves, so there's nothing to
// keep up to date by hand. Click a dot to open that sub-project.
export function ScheduleStrip({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  // Keyed under project-sub-projects so a realtime project update refreshes it with the progress bars.
  const { data: milestones } = useQuery({
    queryKey: ["project-sub-projects", projectId, "schedule"],
    queryFn: () => api.get<Milestone[]>(`/projects/${projectId}/schedule`),
  });

  if (!milestones || milestones.length === 0) return null;

  const nextId = milestones.find((m) => !m.complete)?.subProjectId;
  const next = milestones.find((m) => m.subProjectId === nextId);

  function status(m: Milestone): "complete" | "overdue" | "next" | "future" {
    if (m.complete) return "complete";
    if (daysFromToday(m.date) < 0) return "overdue";
    return m.subProjectId === nextId ? "next" : "future";
  }

  function when(m: Milestone): string {
    if (m.complete) return t("schedule.done");
    const days = daysFromToday(m.date);
    if (days === 0) return t("schedule.today");
    return days > 0 ? t("schedule.inDays", { count: days }) : t("schedule.daysOverdue", { count: -days });
  }

  return (
    <div className="card schedule-strip">
      <div className="flex-between" style={{ gap: 12, flexWrap: "wrap" }}>
        <div className="section-title" style={{ marginBottom: 0 }}>
          {t("schedule.title")}
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          {next ? t("schedule.nextUp", { name: next.name, date: formatDueDate(next.date) }) : t("schedule.allDone")}
        </div>
      </div>
      <div className="schedule-track">
        {milestones.map((m) => (
          <Link
            key={m.subProjectId}
            to={`/projects/${projectId}/sub-projects/${m.subProjectId}`}
            className={`schedule-milestone schedule-${status(m)}`}
            title={t("schedule.tasksDone", { done: m.doneTasks, total: m.totalTasks })}
          >
            <span className="schedule-dot" />
            <span className="schedule-name">{m.name}</span>
            <span className="schedule-date">{formatDueDate(m.date)}</span>
            <span className="schedule-when">{when(m)}</span>
          </Link>
        ))}
      </div>
      <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
        {t("schedule.hint")}
      </div>
    </div>
  );
}

// Free text that dates can't say: onsite visits, blackout weeks, who's on the customer's side.
// Anyone who can edit the project (everyone but Read Only) can change it.
export function ScheduleNotesCard({ project }: { project: Project }) {
  const { t } = useTranslation();
  const { canWrite } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (text: string) => api.patch(`/projects/${project.id}`, { scheduleNotes: text.trim() === "" ? null : text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      setEditing(false);
      setError(null);
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  return (
    <div className="card">
      <div className="flex-between">
        <div className="section-title" style={{ marginBottom: 0 }}>
          {t("schedule.notesTitle")}
        </div>
        {canWrite && !editing && (
          <button
            className="btn btn-sm"
            onClick={() => {
              setDraft(project.scheduleNotes ?? "");
              setError(null);
              setEditing(true);
            }}
          >
            {t("common.edit")}
          </button>
        )}
      </div>
      {editing ? (
        <div style={{ marginTop: 12 }}>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={6}
            maxLength={4000}
            placeholder={t("schedule.notesPlaceholder")}
            autoFocus
          />
          {error && <div className="error-text">{error}</div>}
          <div className="gap-8" style={{ marginTop: 8 }}>
            <button className="btn btn-sm btn-primary" onClick={() => save.mutate(draft)} disabled={save.isPending}>
              {t("common.save")}
            </button>
            <button className="btn btn-sm" onClick={() => setEditing(false)} disabled={save.isPending}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      ) : project.scheduleNotes ? (
        <p className="schedule-notes">{project.scheduleNotes}</p>
      ) : (
        <p className="muted" style={{ marginTop: 12 }}>
          {t("schedule.notesEmpty")}
        </p>
      )}
    </div>
  );
}
