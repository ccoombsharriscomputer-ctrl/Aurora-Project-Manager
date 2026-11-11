import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import type { ChecklistItem, ContractLineDraft, ExtractedProjectDetails, Project, ProjectType, TeamSupportCustomer, UserSummary } from "../api/types";
import { ContractLinesDraftEditor } from "../components/ContractLines";
import { TeamSupportCustomerPicker } from "../components/TeamSupportCustomerPicker";
import { TicketOptionsPanel, type TicketChoices } from "../components/TicketOptionsPanel";
import { extractErrorMessage, useAuth } from "../context/AuthContext";
import { ticketCreatedMessage } from "../utils/ticketMessage";

type ProjectsView = "grid" | "list";
const VIEW_STORAGE_KEY = "aurora-projects-view";

// Same shape as the sortable header on the Dashboard's "Completed this week" drill-down
// (DashboardDrilldowns.tsx) — kept local rather than shared since that's the existing
// convention in this codebase (TimeEntriesThisWeekPage doesn't reuse it either).
type ProjectSortKey = "name" | "type" | "description" | "progress" | "members" | "assignee";
type ProjectSortState = { key: ProjectSortKey; direction: "asc" | "desc" };

function projectPercent(p: Project): number {
  return p.totalTasks === 0 ? 0 : Math.round((p.doneTasks / p.totalTasks) * 100);
}

function SortableHeader({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string;
  sortKey: ProjectSortKey;
  sort: ProjectSortState | null;
  onSort: (key: ProjectSortKey) => void;
}) {
  const active = sort?.key === sortKey;
  return (
    <th onClick={() => onSort(sortKey)} style={{ cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}>
      {label}
      {active && <span style={{ marginLeft: 4 }}>{sort!.direction === "asc" ? "▲" : "▼"}</span>}
    </th>
  );
}

export function ProjectsPage() {
  const { t } = useTranslation();
  const { user, canWrite } = useAuth();
  const queryClient = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [filterProjectTypeId, setFilterProjectTypeId] = useState("");
  const [filterAssigneeId, setFilterAssigneeId] = useState("");
  const [sort, setSort] = useState<ProjectSortState | null>(null);
  // Remembered per-browser rather than per-user — it's a display preference, not data
  // worth round-tripping to the server the way theme/locale are.
  const [view, setView] = useState<ProjectsView>(
    () => (localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "grid")
  );

  function changeView(next: ProjectsView) {
    setView(next);
    localStorage.setItem(VIEW_STORAGE_KEY, next);
  }
  const { data: projects, isLoading } = useQuery({
    queryKey: ["projects", showArchived],
    queryFn: () => api.get<Project[]>(`/projects${showArchived ? "?includeArchived=true" : ""}`),
  });

  const { data: projectTypes } = useQuery({
    queryKey: ["project-types"],
    queryFn: () => api.get<ProjectType[]>("/project-types"),
  });

  const { data: products } = useQuery({
    queryKey: ["checklist-items"],
    queryFn: () => api.get<ChecklistItem[]>("/checklist-items"),
  });

  const { data: users } = useQuery({
    queryKey: ["users"],
    queryFn: () => api.get<UserSummary[]>("/users"),
  });

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [teamSupportTicketNumber, setTeamSupportTicketNumber] = useState("");
  const [customer, setCustomer] = useState<TeamSupportCustomer | null>(null);
  const [projectTypeId, setProjectTypeId] = useState("");
  const [checklistItemIds, setChecklistItemIds] = useState<string[]>([]);
  const [contractLines, setContractLines] = useState<ContractLineDraft[]>([]);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [contractError, setContractError] = useState<string | null>(null);
  const [contractNotes, setContractNotes] = useState<string | null>(null);
  const contractInputRef = useRef<HTMLInputElement>(null);

  const activeTypes = (projectTypes ?? []).filter((t) => t.active);
  const activeProducts = (products ?? []).filter((p) => p.active);
  const otherUsers = (users ?? []).filter((u) => u.id !== user?.id);
  const filteredProjects = (projects ?? []).filter(
    (p) =>
      (!showArchived || p.archivedAt) &&
      // Completed projects stay out of the list until the box is ticked (which then shows only them),
      // except under "archived only", where a completed-and-archived project is still archived.
      (showCompleted ? p.completedAt : showArchived || !p.completedAt) &&
      (!filterProjectTypeId || p.projectType.id === filterProjectTypeId) &&
      (!filterAssigneeId || p.assignee?.id === filterAssigneeId)
  );

  function handleSort(key: ProjectSortKey) {
    setSort((prev) => {
      if (prev?.key !== key) return { key, direction: "asc" };
      return { key, direction: prev.direction === "asc" ? "desc" : "asc" };
    });
  }

  // List view only — the grid view has no headers to sort by, so it keeps using
  // filteredProjects directly.
  const sortedProjects = useMemo(() => {
    if (!sort) return filteredProjects;
    const dir = sort.direction === "asc" ? 1 : -1;

    function value(p: Project): string | number {
      switch (sort!.key) {
        case "name":
          return p.name.toLowerCase();
        case "type":
          return p.projectType.name.toLowerCase();
        case "description":
          return (p.description ?? "").toLowerCase();
        case "progress":
          return projectPercent(p);
        case "members":
          return p.members.length;
        case "assignee":
          return p.assignee?.name.toLowerCase() ?? "";
      }
    }

    return [...filteredProjects].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (av === bv) return 0;
      return av < bv ? -1 * dir : 1 * dir;
    });
  }, [filteredProjects, sort]);

  function toggleProduct(id: string) {
    setChecklistItemIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  }

  function toggleMember(id: string) {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  }

  const allMembersSelected = otherUsers.length > 0 && otherUsers.every((u) => memberIds.includes(u.id));

  function toggleAllMembers() {
    setMemberIds(allMembersSelected ? [] : otherUsers.map((u) => u.id));
  }

  const createProject = useMutation({
    mutationFn: () =>
      api.post<Project>("/projects", {
        name,
        description: description || undefined,
        teamSupportTicketNumber: teamSupportTicketNumber || undefined,
        teamSupportCustomerId: customer?.id,
        teamSupportCustomerName: customer?.name,
        projectTypeId,
        checklistItemIds,
        contractLines,
        memberIds,
        assigneeId: assigneeId || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setName("");
      setDescription("");
      setTeamSupportTicketNumber("");
      setCustomer(null);
      setShowTicketOptions(false);
      setProjectTypeId("");
      setChecklistItemIds([]);
      setContractLines([]);
      setMemberIds([]);
      setAssigneeId("");
      setShowForm(false);
      setError(null);
      setContractNotes(null);
      setContractError(null);
      setTicketMessage(null);
    },
    onError: (err) => setError(extractErrorMessage(err)),
  });

  const [ticketMessage, setTicketMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [showTicketOptions, setShowTicketOptions] = useState(false);
  const createTicket = useMutation({
    mutationFn: (choices: TicketChoices) =>
      api.post<{ ticketNumber: string; descriptionSet: boolean; customerSet: boolean | null }>("/projects/teamsupport-ticket", {
        name,
        description: description || undefined,
        assigneeId: assigneeId || undefined,
        customerId: customer?.id,
        ...choices,
      }),
    onSuccess: (result) => {
      setShowTicketOptions(false);
      setTeamSupportTicketNumber(result.ticketNumber);
      setTicketMessage(ticketCreatedMessage(t, result));
    },
    onError: (err) => setTicketMessage({ text: extractErrorMessage(err), isError: true }),
  });

  const parseContract = useMutation({
    mutationFn: async (form: FormData) => {
      // The server starts its answer before Claude has finished (to keep Cloudflare from timing
      // out on a long contract), so a failure arrives as { error } with HTTP 200.
      const result = await api.postForm<ExtractedProjectDetails | { error: string }>("/projects/parse-contract", form);
      if ("error" in result) throw new Error(result.error);
      return result;
    },
    onSuccess: (result) => {
      if (result.name) setName(result.name);
      if (result.description) setDescription(result.description);
      if (result.teamSupportTicketNumber) setTeamSupportTicketNumber(result.teamSupportTicketNumber);
      if (result.projectTypeId) setProjectTypeId(result.projectTypeId);
      if (result.checklistItemIds.length > 0) setChecklistItemIds(result.checklistItemIds);
      setContractLines(result.contractLines ?? []);
      setContractNotes(result.notes);
      setContractError(null);
    },
    onError: (err) => setContractError(extractErrorMessage(err)),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!projectTypeId) return;
    createProject.mutate();
  }

  return (
    <div>
      <div className="page-header">
        <h1>{t("layout.projects")}</h1>
        <div className="gap-8">
          <div className="calendar-view-toggle">
            <button
              className={`btn btn-sm${view === "grid" ? " btn-primary" : ""}`}
              onClick={() => changeView("grid")}
            >
              {t("projects.gridView")}
            </button>
            <button
              className={`btn btn-sm${view === "list" ? " btn-primary" : ""}`}
              onClick={() => changeView("list")}
            >
              {t("projects.listView")}
            </button>
          </div>
          <select value={filterProjectTypeId} onChange={(e) => setFilterProjectTypeId(e.target.value)}>
            <option value="">{t("projects.allProjectTypes")}</option>
            {(projectTypes ?? []).map((pt) => (
              <option key={pt.id} value={pt.id}>
                {pt.name}
              </option>
            ))}
          </select>
          <select value={filterAssigneeId} onChange={(e) => setFilterAssigneeId(e.target.value)}>
            <option value="">{t("projects.allAssignees")}</option>
            {(users ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <label className="gap-8" style={{ cursor: "pointer" }}>
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            <span>{t("projects.showArchived")}</span>
          </label>
          <label className="gap-8" style={{ cursor: "pointer" }}>
            <input type="checkbox" checked={showCompleted} onChange={(e) => setShowCompleted(e.target.checked)} />
            <span>{t("projects.showCompleted")}</span>
          </label>
          {canWrite && (
            <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
              {showForm ? t("common.cancel") : t("projects.newProject")}
            </button>
          )}
        </div>
      </div>

      {showForm && canWrite && (
        <form className="card" style={{ marginBottom: 20 }} onSubmit={handleSubmit}>
          <div className="field" style={{ paddingBottom: 16, marginBottom: 20, borderBottom: "1px solid var(--border)" }}>
            <label>{t("projects.fillFromContract")}</label>
            <p className="muted" style={{ fontSize: 12, margin: "2px 0 8px" }}>
              {t("projects.fillFromContractHint")}
            </p>
            <input
              ref={contractInputRef}
              type="file"
              accept="application/pdf"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const form = new FormData();
                  form.append("file", file);
                  parseContract.mutate(form);
                }
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => contractInputRef.current?.click()}
              disabled={parseContract.isPending}
            >
              {parseContract.isPending ? t("projects.extractingContract") : t("projects.uploadContract")}
            </button>
            {contractError && (
              <div className="error-text" style={{ marginTop: 8 }}>
                {contractError}
              </div>
            )}
            {contractNotes && (
              <p className="muted" style={{ fontSize: 12, marginTop: 8, fontStyle: "italic" }}>
                {contractNotes}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="name">{t("common.name")}</label>
            <input id="name" type="text" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="projectType">{t("projects.projectType")}</label>
            <select
              id="projectType"
              required
              value={projectTypeId}
              onChange={(e) => setProjectTypeId(e.target.value)}
            >
              <option value="">{t("projects.selectProjectType")}</option>
              {activeTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {activeTypes.length === 0 && (
              <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                {t("projects.noProjectTypesYet")}
              </p>
            )}
          </div>
          <div className="gap-8" style={{ display: "flex", alignItems: "flex-start" }}>
            <div className="field" style={{ flex: 1 }}>
              <label>{t("projects.productsToInclude")}</label>
              {activeProducts.length === 0 && (
                <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                  {t("projects.noProductsYet")}
                </p>
              )}
              {activeProducts.map((p) => (
                <label key={p.id} className="gap-8" style={{ display: "flex", margin: "4px 0", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={checklistItemIds.includes(p.id)}
                    onChange={() => toggleProduct(p.id)}
                  />
                  <span>{p.name}</span>
                </label>
              ))}
            </div>
            <div className="field" style={{ flex: 1 }}>
              <div className="flex-between">
                <label>{t("projects.membersToAdd")}</label>
                {otherUsers.length > 0 && (
                  <button type="button" className="btn btn-sm" onClick={toggleAllMembers}>
                    {allMembersSelected ? t("projects.clearAll") : t("projects.selectAll")}
                  </button>
                )}
              </div>
              {otherUsers.length === 0 && (
                <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                  {t("projects.noOtherUsersYet")}
                </p>
              )}
              {otherUsers.map((u) => (
                <label key={u.id} className="gap-8" style={{ display: "flex", margin: "4px 0", cursor: "pointer" }}>
                  <input type="checkbox" checked={memberIds.includes(u.id)} onChange={() => toggleMember(u.id)} />
                  <span>{u.name}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="field" style={{ maxWidth: 360 }}>
            <label htmlFor="assignee">{t("projects.assignProject")}</label>
            <select id="assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">{t("subProjectDetail.unassigned")}</option>
              {(users ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              {t("projects.assignProjectHint")}
            </p>
          </div>
          <ContractLinesDraftEditor lines={contractLines} products={activeProducts} onChange={setContractLines} />
          <div className="field">
            <label htmlFor="description">{t("common.description")}</label>
            <textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="field">
            <label>{t("projects.teamSupportCustomer")}</label>
            <TeamSupportCustomerPicker value={customer} onChange={setCustomer} />
            <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              {t("projectDetail.customerHint")}
            </p>
          </div>
          <div className="field">
            <label htmlFor="teamSupportTicketNumber">{t("projects.teamSupportTicketNumber")}</label>
            <input
              id="teamSupportTicketNumber"
              type="text"
              value={teamSupportTicketNumber}
              onChange={(e) => setTeamSupportTicketNumber(e.target.value)}
            />
            {!teamSupportTicketNumber && !showTicketOptions && (
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="btn"
                  disabled={!name.trim()}
                  title={!name.trim() ? t("projects.createTicketNeedsName") : undefined}
                  onClick={() => {
                    setTicketMessage(null);
                    setShowTicketOptions(true);
                  }}
                >
                  {t("projectDetail.createTeamSupportTicket")}
                </button>
              </div>
            )}
            {!teamSupportTicketNumber && showTicketOptions && (
              <TicketOptionsPanel
                pending={createTicket.isPending}
                onCreate={(choices) => createTicket.mutate(choices)}
                onCancel={() => setShowTicketOptions(false)}
              />
            )}
            {ticketMessage && (
              <p className={ticketMessage.isError ? "error-text" : "muted"} style={{ fontSize: 12, marginTop: 6 }}>
                {ticketMessage.text}
              </p>
            )}
          </div>
          {error && <div className="error-text">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={createProject.isPending || !projectTypeId}>
            {t("projects.createProject")}
          </button>
        </form>
      )}

      {isLoading && <p className="muted">{t("projects.loadingProjects")}</p>}
      {!isLoading && projects?.length === 0 && <p className="muted">{t("projects.noProjectsYet")}</p>}
      {!isLoading && (projects?.length ?? 0) > 0 && filteredProjects.length === 0 && (
        <p className="muted">
          {t(showCompleted ? "projects.noCompletedProjects" : showArchived ? "projects.noArchivedProjects" : "projects.noProjectsMatchFilter")}
        </p>
      )}

      {view === "grid" ? (
        <div className="project-grid">
          {filteredProjects.map((p) => {
            const percent = p.totalTasks === 0 ? 0 : Math.round((p.doneTasks / p.totalTasks) * 100);
            return (
              <Link key={p.id} to={`/projects/${p.id}`} className="card project-card">
                <div className="flex-between">
                  <h3>{p.name}</h3>
                  {p.completedAt && <span className="badge badge-completed">{t("projects.completed")}</span>}
                  {p.archivedAt && <span className="badge badge-archived">{t("projects.archived")}</span>}
                </div>
                <p className="muted" style={{ fontSize: 12, margin: "-4px 0 8px" }}>
                  {p.projectType.name}
                </p>
                <p>{p.description || t("projects.noDescription")}</p>
                <div className="progress-row-top">
                  <span className="muted">{t("dashboard.tasksCount", { done: p.doneTasks, total: p.totalTasks })}</span>
                  <span className="muted">{percent}%</span>
                </div>
                <div className="progress-bar-track">
                  <div className="progress-bar-fill" style={{ width: `${percent}%` }} />
                </div>
                <div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
                  {t("projects.memberCount", { count: p.members.length })}
                  {p.assignee && ` · ${t("projects.assignedTo", { name: p.assignee.name })}`}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        filteredProjects.length > 0 && (
          <div className="card" style={{ padding: 0, overflowX: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <SortableHeader label={t("common.name")} sortKey="name" sort={sort} onSort={handleSort} />
                  <SortableHeader label={t("projects.type")} sortKey="type" sort={sort} onSort={handleSort} />
                  <SortableHeader
                    label={t("common.description")}
                    sortKey="description"
                    sort={sort}
                    onSort={handleSort}
                  />
                  <SortableHeader label={t("projects.progress")} sortKey="progress" sort={sort} onSort={handleSort} />
                  <SortableHeader label={t("projects.members")} sortKey="members" sort={sort} onSort={handleSort} />
                  <SortableHeader label={t("subProjectDetail.assignee")} sortKey="assignee" sort={sort} onSort={handleSort} />
                </tr>
              </thead>
              <tbody>
                {sortedProjects.map((p) => {
                  const percent = projectPercent(p);
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link to={`/projects/${p.id}`}>{p.name}</Link>
                        {p.completedAt && (
                          <span className="badge badge-completed" style={{ marginLeft: 8 }}>
                            {t("projects.completed")}
                          </span>
                        )}
                        {p.archivedAt && (
                          <span className="badge badge-archived" style={{ marginLeft: 8 }}>
                            {t("projects.archived")}
                          </span>
                        )}
                      </td>
                      <td className="muted">{p.projectType.name}</td>
                      <td className="muted" style={{ maxWidth: 320 }}>
                        {p.description || t("projects.noDescription")}
                      </td>
                      <td style={{ minWidth: 160 }}>
                        <div className="gap-8" style={{ alignItems: "center" }}>
                          <div className="progress-bar-track" style={{ flex: 1 }}>
                            <div className="progress-bar-fill" style={{ width: `${percent}%` }} />
                          </div>
                          <span className="muted" style={{ whiteSpace: "nowrap" }}>
                            {t("dashboard.tasksCount", { done: p.doneTasks, total: p.totalTasks })} · {percent}%
                          </span>
                        </div>
                      </td>
                      <td className="muted">{p.members.length}</td>
                      <td className="muted">{p.assignee?.name ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
