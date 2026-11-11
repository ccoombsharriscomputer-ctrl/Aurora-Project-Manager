import { ContractLinesCard } from "../components/ContractLines";
import { ScheduleNotesCard, ScheduleStrip } from "../components/ProjectSchedule";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import type { Attachment, ChecklistItem, Project, ProjectFollowUp, SubProject, TeamSupportTicketResponse, UserSummary } from "../api/types";
import { TeamSupportCustomerPicker } from "../components/TeamSupportCustomerPicker";
import { TicketOptionsPanel, type TicketChoices } from "../components/TicketOptionsPanel";
import { extractErrorMessage, useAuth } from "../context/AuthContext";
import { useOpenTabs } from "../context/OpenTabsContext";
import { formatDueDate } from "../utils/format";
import { ticketCreatedMessage } from "../utils/ticketMessage";

function NewSubProjectForm({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const { canWrite } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [checklistItemId, setChecklistItemId] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Products are a shared catalog — any product can become a sub-project on any project,
  // regardless of the project's own type.
  const { data: checklistItems } = useQuery({
    queryKey: ["checklist-items"],
    queryFn: () => api.get<ChecklistItem[]>("/checklist-items"),
    enabled: open,
  });

  const activeItems = (checklistItems ?? []).filter((i) => i.active);

  const createSubProject = useMutation({
    mutationFn: () =>
      api.post<SubProject>(`/projects/${projectId}/sub-projects`, {
        checklistItemId,
        name: name || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-sub-projects", projectId] });
      setChecklistItemId("");
      setName("");
      setOpen(false);
      setError(null);
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  if (!canWrite) {
    return null;
  }

  if (!open) {
    return (
      <button className="btn btn-primary" onClick={() => setOpen(true)}>
        {t("projectDetail.newSubProject")}
      </button>
    );
  }

  return (
    <form
      className="card"
      style={{ marginBottom: 16 }}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!checklistItemId) return;
        createSubProject.mutate();
      }}
    >
      <div className="field">
        <label>{t("projectDetail.product")}</label>
        <select value={checklistItemId} onChange={(e) => setChecklistItemId(e.target.value)} required>
          <option value="">{t("projectDetail.selectProduct")}</option>
          {activeItems.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        {activeItems.length === 0 && (
          <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            {t("projectDetail.noProductsInCatalog")}
          </p>
        )}
      </div>
      <div className="field">
        <label>{t("projectDetail.customNameOptional")}</label>
        <input
          type="text"
          placeholder={t("projectDetail.defaultsToProductName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      {error && <div className="error-text">{error}</div>}
      <div className="gap-8">
        <button className="btn btn-primary" type="submit" disabled={createSubProject.isPending || !checklistItemId}>
          {t("common.create")}
        </button>
        <button className="btn" type="button" onClick={() => setOpen(false)}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );
}

function MembersPanel({ project, allUsers }: { project: Project; allUsers: UserSummary[] }) {
  const { t } = useTranslation();
  const { canWrite } = useAuth();
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState("");

  const addMember = useMutation({
    mutationFn: (userId: string) => api.post(`/projects/${project.id}/members`, { userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", project.id] });
      setSelectedUserId("");
    },
  });

  const removeMember = useMutation({
    mutationFn: (userId: string) => api.delete(`/projects/${project.id}/members/${userId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["project", project.id] }),
  });

  const memberIds = new Set(project.members.map((m) => m.id));
  const nonMembers = allUsers.filter((u) => !memberIds.has(u.id));

  return (
    <div className="card">
      <div className="section-title">{t("projectDetail.members")}</div>
      {project.members.map((m) => (
        <div className="task-list-item" key={m.id}>
          <span>
            {m.name} <span className="muted">({m.role})</span>
          </span>
          {canWrite && (
            <button className="btn btn-sm" onClick={() => removeMember.mutate(m.id)}>
              {t("projectDetail.remove")}
            </button>
          )}
        </div>
      ))}
      {canWrite && nonMembers.length > 0 && (
        <div className="gap-8" style={{ marginTop: 12 }}>
          <select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
            <option value="">{t("projectDetail.addMember")}</option>
            {nonMembers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <button
            className="btn btn-sm"
            disabled={!selectedUserId}
            onClick={() => selectedUserId && addMember.mutate(selectedUserId)}
          >
            {t("common.add")}
          </button>
        </div>
      )}
    </div>
  );
}

function AttachmentsPanel({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const { canWrite } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: attachments } = useQuery({
    queryKey: ["project-attachments", projectId],
    queryFn: () => api.get<Attachment[]>(`/projects/${projectId}/attachments`),
  });

  const uploadAttachment = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.postForm(`/projects/${projectId}/attachments`, form);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["project-attachments", projectId] }),
  });

  const deleteAttachment = useMutation({
    mutationFn: (attachmentId: string) => api.delete(`/attachments/${attachmentId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["project-attachments", projectId] }),
  });

  return (
    <div className="card">
      <div className="flex-between">
        <div className="section-title" style={{ marginBottom: 0 }}>
          {t("projectDetail.attachments")}
        </div>
        {canWrite && (
          <button className="btn btn-sm" onClick={() => fileInputRef.current?.click()} disabled={uploadAttachment.isPending}>
            {t("projectDetail.uploadFile")}
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) uploadAttachment.mutate(file);
            e.target.value = "";
          }}
        />
      </div>
      {attachments?.length === 0 && <p className="muted" style={{ marginTop: 12 }}>{t("projectDetail.noAttachmentsYet")}</p>}
      {attachments?.map((a) => (
        <div className="task-list-item" key={a.id}>
          <span className="gap-8">
            <a href={`/api/attachments/${a.id}`} target="_blank" rel="noopener noreferrer">
              {a.originalName}
            </a>
            <a href={`/api/attachments/${a.id}/download`} className="muted attachment-download-link">
              {t("common.download")}
            </a>
            {canWrite && (
              <button
                className="remove-link"
                onClick={() => {
                  if (confirm(t("projectDetail.confirmDeleteAttachment", { name: a.originalName }))) {
                    deleteAttachment.mutate(a.id);
                  }
                }}
              >
                {t("projectDetail.remove")}
              </button>
            )}
          </span>
          <span className="muted">
            {(a.size / 1024).toFixed(0)} KB · {a.uploader.name}
          </span>
        </div>
      ))}
    </div>
  );
}

// Scheduling a follow-up here works the same way as from a task's comment form — same
// FollowUp row, same calendar entry — except this one isn't tied to any specific task, so
// it's a natural fit for "check in on the whole engagement" reminders. Completing one (or
// reopening it) is restricted to whoever scheduled it, or an admin — see routes/followUps.ts.
function FollowUpsPanel({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const { user, canWrite } = useAuth();
  const queryClient = useQueryClient();
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: followUps } = useQuery({
    queryKey: ["project-follow-ups", projectId],
    queryFn: () => api.get<ProjectFollowUp[]>(`/projects/${projectId}/follow-ups`),
  });

  function invalidateFollowUps() {
    queryClient.invalidateQueries({ queryKey: ["project-follow-ups", projectId] });
    queryClient.invalidateQueries({ queryKey: ["calendar"] });
  }

  const scheduleFollowUp = useMutation({
    mutationFn: () => api.post<ProjectFollowUp>(`/projects/${projectId}/follow-ups`, { dueDate }),
    onSuccess: () => {
      invalidateFollowUps();
      setDueDate("");
      setError(null);
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const setCompleted = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      api.patch(`/follow-ups/${id}`, { completed }),
    onSuccess: invalidateFollowUps,
  });

  return (
    <div className="card">
      <div className="section-title">{t("projectDetail.followUps")}</div>
      {followUps?.length === 0 && (
        <p className="muted" style={{ marginTop: 12 }}>
          {t("projectDetail.noFollowUpsYet")}
        </p>
      )}
      {followUps?.map((f) => {
        const canComplete = user?.id === f.user.id || user?.role === "ADMIN";
        return (
          <div className="task-list-item" key={f.id}>
            <span className={f.completedAt ? "calendar-resolved-text" : undefined}>{formatDueDate(f.dueDate)}</span>
            <span className="gap-8">
              <span className="muted">{f.user.name}</span>
              {canComplete ? (
                <button
                  className="btn btn-sm"
                  onClick={() => setCompleted.mutate({ id: f.id, completed: !f.completedAt })}
                  disabled={setCompleted.isPending}
                >
                  {f.completedAt ? t("calendar.reopen") : t("calendar.markComplete")}
                </button>
              ) : (
                f.completedAt && <span className="muted">{t("projectDetail.completed")}</span>
              )}
            </span>
          </div>
        );
      })}
      {canWrite && (
        <form
          className="gap-8"
          style={{ marginTop: 12, alignItems: "center" }}
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!dueDate) return;
            scheduleFollowUp.mutate();
          }}
        >
          <input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <button className="btn btn-sm btn-primary" type="submit" disabled={scheduleFollowUp.isPending}>
            {t("projectDetail.scheduleFollowUp")}
          </button>
        </form>
      )}
      {error && <div className="error-text">{error}</div>}
    </div>
  );
}

export function ProjectDetailPage() {
  const { t } = useTranslation();
  const { projectId } = useParams<{ projectId: string }>();
  const { user, canWrite } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: project, isLoading: projectLoading } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.get<Project>(`/projects/${projectId}`),
    enabled: !!projectId,
  });

  const { openTab } = useOpenTabs();
  useEffect(() => {
    if (project) openTab(project.id, "project", project.name, `/projects/${project.id}`);
  }, [project, openTab]);

  const { data: subProjects, isLoading: subProjectsLoading } = useQuery({
    queryKey: ["project-sub-projects", projectId],
    queryFn: () => api.get<SubProject[]>(`/projects/${projectId}/sub-projects`),
    enabled: !!projectId,
  });

  const { data: teamSupportTicket, error: teamSupportError } = useQuery({
    queryKey: ["project-teamsupport-ticket", projectId],
    queryFn: () => api.get<TeamSupportTicketResponse>(`/projects/${projectId}/teamsupport-ticket`),
    enabled: !!project?.teamSupportTicketNumber,
    retry: false,
    // This just displays a status badge and subject line — nothing here needs to be
    // second-fresh, and TeamSupport's own API has a daily request quota shared across every
    // project and every viewer. Without this, react-query's default staleTime of 0 means
    // every single visit to this page re-hits TeamSupport, which at any real scale of
    // projects/users adds up fast (this is what actually exhausted the daily quota once).
    // gcTime matches staleTime so navigating away and back within the window reuses the
    // cached result instead of refetching the moment the component remounts.
    staleTime: 10 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const { data: allUsers } = useQuery({
    queryKey: ["users"],
    queryFn: () => api.get<UserSummary[]>("/users"),
  });

  const deleteProject = useMutation({
    mutationFn: () => api.delete(`/projects/${projectId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      navigate("/projects");
    },
  });

  const [editError, setEditError] = useState<string | null>(null);
  const updateProject = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.patch(`/projects/${projectId}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      setEditError(null);
    },
    onError: (err) => setEditError(extractErrorMessage(err)),
  });

  const [ticketMessage, setTicketMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [showTicketOptions, setShowTicketOptions] = useState(false);
  const createTicket = useMutation({
    mutationFn: (choices: TicketChoices) =>
      api.post<{ ticketNumber: string; descriptionSet: boolean; customerSet: boolean | null }>(`/projects/${projectId}/teamsupport-ticket`, choices),
    onSuccess: (result) => {
      setShowTicketOptions(false);
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["project-teamsupport-ticket", projectId] });
      setTicketMessage(ticketCreatedMessage(t, result));
    },
    onError: (err) => setTicketMessage({ text: extractErrorMessage(err), isError: true }),
  });

  const [duplicateError, setDuplicateError] = useState<string | null>(null);
  const duplicateProject = useMutation({
    mutationFn: (name: string) => api.post<Project>(`/projects/${projectId}/duplicate`, { name }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDuplicateError(null);
      navigate(`/projects/${created.id}`);
    },
    onError: (err) => setDuplicateError(extractErrorMessage(err)),
  });

  const removeSubProject = useMutation({
    mutationFn: (subProjectId: string) => api.delete(`/sub-projects/${subProjectId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-sub-projects", projectId] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");

  if (projectLoading || !project) {
    return <div className="muted">{t("projectDetail.loadingProject")}</div>;
  }

  const isAdmin = user?.role === "ADMIN";
  const canRemoveSubProjects = isAdmin || user?.role === "PROJECT_LEAD" || user?.id === project.createdBy.id;

  return (
    <div>
      <div className="page-header page-header-plain">
        <div>
          {editing ? (
            <form
              className="card"
              style={{ marginBottom: 12 }}
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                updateProject.mutate(
                  { name: editName, description: editDescription || null },
                  { onSuccess: () => setEditing(false) }
                );
              }}
            >
              <div className="field">
                <label>{t("common.name")}</label>
                <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div className="field">
                <label>{t("common.description")}</label>
                <textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
              </div>
              {editError && <div className="error-text">{editError}</div>}
              <div className="gap-8">
                <button className="btn btn-primary" type="submit" disabled={updateProject.isPending}>
                  {t("common.save")}
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setEditError(null);
                  }}
                >
                  {t("common.cancel")}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="gap-8">
                <h1 style={{ margin: 0 }}>{project.name}</h1>
                {project.completedAt && <span className="badge badge-completed">{t("projects.completed")}</span>}
                {project.archivedAt && <span className="badge badge-archived">{t("projects.archived")}</span>}
              </div>
              <p className="muted" style={{ margin: "4px 0 0" }}>
                {project.projectType.name}
                {project.description ? ` · ${project.description}` : ""}
              </p>
            </>
          )}
          <div className="gap-8" style={{ marginTop: 8 }}>
            <label style={{ margin: 0 }}>{t("projects.assignProject")}</label>
            {canWrite ? (
              <select
                value={project.assignee?.id ?? ""}
                disabled={updateProject.isPending}
                onChange={(e) => updateProject.mutate({ assigneeId: e.target.value || null })}
                style={{ width: "auto" }}
              >
                <option value="">{t("subProjectDetail.unassigned")}</option>
                {(allUsers ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            ) : (
              <span>{project.assignee?.name ?? t("subProjectDetail.unassigned")}</span>
            )}
          </div>
          {canWrite && (
            <p className="muted" style={{ fontSize: 12, margin: "4px 0 0" }}>
              {t("projects.assignProjectHint")}
            </p>
          )}
          <div className="gap-8" style={{ marginTop: 8 }}>
            <label style={{ margin: 0 }}>{t("projectDetail.teamSupportTicket")}</label>
            {canWrite ? (
              <input
                type="text"
                placeholder="e.g. 255219"
                defaultValue={project.teamSupportTicketNumber ?? ""}
                style={{ width: 140 }}
                onBlur={(e) => {
                  if (e.target.value !== (project.teamSupportTicketNumber ?? "")) {
                    updateProject.mutate({ teamSupportTicketNumber: e.target.value || null });
                  }
                }}
              />
            ) : (
              <span>{project.teamSupportTicketNumber || "—"}</span>
            )}
            {canWrite && !project.teamSupportTicketNumber && !showTicketOptions && (
              <button
                className="btn"
                onClick={() => {
                  setTicketMessage(null);
                  setShowTicketOptions(true);
                }}
              >
                {t("projectDetail.createTeamSupportTicket")}
              </button>
            )}
          </div>
          {canWrite && !project.teamSupportTicketNumber && showTicketOptions && (
            <TicketOptionsPanel
              pending={createTicket.isPending}
              onCreate={(choices) => createTicket.mutate(choices)}
              onCancel={() => setShowTicketOptions(false)}
            />
          )}
          <div className="gap-8" style={{ marginTop: 8 }}>
            <label style={{ margin: 0 }}>{t("projectDetail.teamSupportCustomer")}</label>
            {canWrite ? (
              <TeamSupportCustomerPicker
                value={project.teamSupportCustomerId ? { id: project.teamSupportCustomerId, name: project.teamSupportCustomerName ?? "" } : null}
                disabled={updateProject.isPending}
                onChange={(c) => updateProject.mutate({ teamSupportCustomerId: c?.id ?? null, teamSupportCustomerName: c?.name ?? null })}
              />
            ) : (
              <span>{project.teamSupportCustomerName || "—"}</span>
            )}
          </div>
          {canWrite && !project.teamSupportTicketNumber && (
            <p className="muted" style={{ fontSize: 12, margin: "4px 0 0" }}>
              {t("projectDetail.customerHint")}
            </p>
          )}
          {ticketMessage && (
            <div style={{ marginTop: 4 }}>
              <span className={ticketMessage.isError ? "error-text" : "muted"}>{ticketMessage.text}</span>
            </div>
          )}
          {project.teamSupportTicketNumber && (
            <div className="gap-8" style={{ marginTop: 4 }}>
              {teamSupportError ? (
                <span className="muted">{extractErrorMessage(teamSupportError)}</span>
              ) : !teamSupportTicket ? (
                <span className="muted">{t("projectDetail.teamSupportLoading")}</span>
              ) : teamSupportTicket.linked ? (
                <>
                  <span className={`badge${teamSupportTicket.ticket.status.toLowerCase().includes("closed") ? " badge-archived" : ""}`}>
                    {teamSupportTicket.ticket.status}
                  </span>
                  <span className="muted">{teamSupportTicket.ticket.name}</span>
                </>
              ) : null}
            </div>
          )}
        </div>
        <div className="gap-8">
          <NewSubProjectForm projectId={project.id} />
          {canWrite && (
            <button
              className="btn"
              disabled={duplicateProject.isPending}
              onClick={() => {
                const name = window.prompt(t("projectDetail.duplicatePrompt"), t("projectDetail.duplicateDefaultName", { name: project.name }));
                if (!name || !name.trim()) return;
                duplicateProject.mutate(name.trim());
              }}
            >
              {t("projectDetail.duplicateProject")}
            </button>
          )}
          {canWrite && !editing && (
            <button
              className="btn"
              onClick={() => {
                setEditName(project.name);
                setEditDescription(project.description ?? "");
                setEditError(null);
                setEditing(true);
              }}
            >
              {t("projectDetail.editProject")}
            </button>
          )}
          {canWrite && (
            <button
              className="btn"
              onClick={() => updateProject.mutate({ completed: !project.completedAt })}
              disabled={updateProject.isPending || (!project.completedAt && (project.openTasks ?? 1) > 0)}
              title={
                !project.completedAt && (project.openTasks ?? 1) > 0
                  ? t("projectDetail.completeBlocked", { count: project.openTasks ?? 0 })
                  : undefined
              }
            >
              {project.completedAt ? t("projectDetail.reopenProject") : t("projectDetail.completeProject")}
            </button>
          )}
          {canWrite && (
            <button
              className="btn"
              onClick={() => updateProject.mutate({ archived: !project.archivedAt })}
              disabled={updateProject.isPending}
            >
              {project.archivedAt ? t("projectDetail.unarchiveProject") : t("projectDetail.archiveProject")}
            </button>
          )}
          {isAdmin && (
            <button
              className="btn btn-danger"
              onClick={() => {
                if (confirm(t("projectDetail.confirmDeleteProject", { name: project.name }))) {
                  deleteProject.mutate();
                }
              }}
            >
              {t("projectDetail.deleteProject")}
            </button>
          )}
        </div>
      </div>
      {duplicateError && <div className="error-text">{duplicateError}</div>}

      <ScheduleStrip projectId={project.id} />

      <ContractLinesCard projectId={project.id} />

      <div className="dashboard-grid">
        <div>
          {subProjectsLoading && <p className="muted">{t("projectDetail.loadingSubProjects")}</p>}
          {!subProjectsLoading && subProjects?.length === 0 && (
            <p className="muted">{t("projectDetail.noSubProjectsYet")}</p>
          )}
          <div className="project-grid">
            {subProjects?.map((sp) => {
              const percent = sp.totalTasks === 0 ? 0 : Math.round((sp.doneTasks / sp.totalTasks) * 100);
              return (
                <div key={sp.id} className="card project-card">
                  <Link to={`/projects/${project.id}/sub-projects/${sp.id}`} style={{ display: "block" }}>
                    <h3>{sp.name || sp.checklistItem.name}</h3>
                    <p>{sp.name ? sp.checklistItem.name : " "}</p>
                    <div className="progress-row-top">
                      <span className="muted">{t("dashboard.tasksCount", { done: sp.doneTasks, total: sp.totalTasks })}</span>
                      <span className="muted">{percent}%</span>
                    </div>
                    <div className="progress-bar-track">
                      <div className="progress-bar-fill" style={{ width: `${percent}%` }} />
                    </div>
                  </Link>
                  {canRemoveSubProjects && (
                    <button
                      className="btn btn-sm btn-danger"
                      style={{ marginTop: 12 }}
                      onClick={() => {
                        if (confirm(t("projectDetail.confirmRemoveSubProject", { name: sp.name || sp.checklistItem.name }))) {
                          removeSubProject.mutate(sp.id);
                        }
                      }}
                    >
                      {t("projectDetail.removeSubProject")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <ScheduleNotesCard project={project} />
          <div style={{ marginTop: 16 }}>
            <MembersPanel project={project} allUsers={allUsers ?? []} />
          </div>
          <div style={{ marginTop: 16 }}>
            <AttachmentsPanel projectId={project.id} />
          </div>
          <div style={{ marginTop: 16 }}>
            <FollowUpsPanel projectId={project.id} />
          </div>
        </div>
      </div>
    </div>
  );
}
