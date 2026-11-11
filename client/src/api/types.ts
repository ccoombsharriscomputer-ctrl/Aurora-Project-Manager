// TICKET_SEARCH accounts only use the Ticket Finder desktop program; they can't sign in here.
export type UserRole = "ADMIN" | "PROJECT_LEAD" | "MEMBER" | "READ_ONLY" | "TICKET_SEARCH";
export type ProjectMemberRole = "OWNER" | "MEMBER";
export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE" | "NA";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";
export type ThemeMode = "LIGHT" | "DARK" | "SYSTEM" | "MIDNIGHT" | "AURORA" | "SUNSET" | "OCEAN" | "FOREST" | "PASTEL" | "SLATE" | "CONTRAST" | "GOTHAM" | "METROPOLIS" | "EMPIRE" | "TATOOINE" | "HOTH" | "GALAXY";
export type AccentColor = "BLUE" | "GREEN" | "PURPLE" | "ORANGE" | "RED" | "TEAL" | "INDIGO" | "PINK" | "CYAN" | "GOLD" | "LIME" | "GRAPHITE";
export type Locale = "EN" | "ES" | "FR_CA";
export type ActivityType =
  | "PROJECT_CREATED"
  | "PROJECT_UPDATED"
  | "PROJECT_ASSIGNED"
  | "PROJECT_ARCHIVED"
  | "PROJECT_UNARCHIVED"
  | "PROJECT_DELETED"
  | "SUBPROJECT_DELETED"
  | "TASK_CREATED"
  | "TASK_DELETED"
  | "TASK_STATUS_CHANGED"
  | "TASK_ASSIGNED"
  | "COMMENT_ADDED"
  | "COMMENT_DELETED"
  | "ATTACHMENT_ADDED"
  | "ATTACHMENT_DELETED"
  | "TIME_LOGGED"
  | "FOLLOW_UP_SCHEDULED";

export interface SoftwareLine {
  id: string;
  name: string;
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  theme: ThemeMode;
  accentColor: AccentColor;
  locale: Locale;
  softwareLineId: string;
  activeSoftwareLineId: string | null;
  // Lines this user can switch into: every line for an admin, or home + granted for
  // everyone else. Length 1 means there's nothing to switch between.
  accessibleSoftwareLines: SoftwareLine[];
  // Can open the Fix Playbooks page: always true for admins.
  canEditPlaybooks: boolean;
  // Can use the Knowledge Base import on Fix Playbooks (never automatic for admins).
  canImportKb: boolean;
  // Owns the Knowledge Base import: the only one who can give it to others (Users page).
  canGrantKbImport: boolean;
  // Support-line people (and Ticket Search accounts): APM shows them only Fix Playbooks,
  // Settings and the playbook help.
  supportOnly: boolean;
  // Already resolved server-side to what actually renders — default-filled if this user has
  // never customized, and filtered to widgets their role can see either way. See
  // dashboardWidgets.ts for the widget catalog and per-role availability.
  dashboardLayout: DashboardWidgetEntry[];
}

// The Dashboard's customizable sections — kept in sync by hand with the server's
// lib/dashboardWidgets.ts, matching how ActivityType is already duplicated between client and
// server in this codebase rather than shared through a package.
//
// The 3 stat tiles used to be one fused "statTiles" widget; they're independently
// sizeable/orderable now, since sizing only makes sense per-tile.
export const DASHBOARD_WIDGET_KEYS = [
  "totalProjects",
  "completedThisWeek",
  "hoursLogged",
  "deadlines",
  "projectProgress",
  "recentActivity",
  "myTasks",
  "myProjects",
] as const;
export type DashboardWidgetKey = (typeof DASHBOARD_WIDGET_KEYS)[number];

// Width via CSS grid-column span (see index.css) and, for the list-style widgets, how many
// items show before "Show more".
export const DASHBOARD_WIDGET_SIZES = ["S", "M", "L"] as const;
export type DashboardWidgetSize = (typeof DASHBOARD_WIDGET_SIZES)[number];

// x/y/w/h place the card on the Dashboard's 12-column grid once it's been dragged or resized;
// older saved entries have only a size and get laid out automatically (see utils/dashboardGrid).
export interface DashboardWidgetEntry {
  key: DashboardWidgetKey;
  size: DashboardWidgetSize;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

// Every widget is open to every role today — the Dashboard has never had an admin-only
// section — but this is a real per-widget rule, not a placeholder: a future widget needing
// narrower data declares a narrower list here, and the customize panel and the render filter
// both pick it up automatically.
const ALL_ROLES: UserRole[] = ["ADMIN", "PROJECT_LEAD", "MEMBER", "READ_ONLY"];
export const DASHBOARD_WIDGET_ROLES: Record<DashboardWidgetKey, UserRole[]> = {
  totalProjects: ALL_ROLES,
  completedThisWeek: ALL_ROLES,
  hoursLogged: ALL_ROLES,
  deadlines: ALL_ROLES,
  projectProgress: ALL_ROLES,
  recentActivity: ALL_ROLES,
  myTasks: ALL_ROLES,
  myProjects: ALL_ROLES,
};

export function widgetsAllowedForRole(role: UserRole): DashboardWidgetKey[] {
  return DASHBOARD_WIDGET_KEYS.filter((key) => DASHBOARD_WIDGET_ROLES[key].includes(role));
}

export const DASHBOARD_DEFAULT_LAYOUT: DashboardWidgetEntry[] = [
  { key: "totalProjects", size: "S" },
  { key: "completedThisWeek", size: "S" },
  { key: "hoursLogged", size: "S" },
  { key: "deadlines", size: "L" },
  { key: "projectProgress", size: "L" },
  { key: "recentActivity", size: "L" },
  { key: "myTasks", size: "L" },
  { key: "myProjects", size: "L" },
];

export const DASHBOARD_COLLAPSED_COUNT_BY_SIZE: Record<DashboardWidgetSize, number> = { S: 1, M: 2, L: 5 };

export interface UserSummary {
  id: string;
  name: string;
  email: string;
}

export interface AdminUser extends UserSummary {
  role: UserRole;
  active: boolean;
  createdAt: string;
  softwareLine: SoftwareLine;
  // Extra lines this user can switch into beyond their home softwareLine — only ever
  // non-empty for PROJECT_LEAD/MEMBER roles.
  grantedSoftwareLines: SoftwareLine[];
  teamSupportUserId: string | null;
  // Fix playbook access for a non-admin (admins always have it).
  canEditPlaybooks: boolean;
  // Knowledge Base import access; only its owner sees or changes this.
  canImportKb: boolean;
  // Only meaningful for role ADMIN. If true, this admin gets emailed for every access
  // request regardless of software line; if false, only for lines in accessRequestLines.
  accessRequestNotifyAllLines: boolean;
  accessRequestLines: SoftwareLine[];
}

export interface TeamSupportUser {
  id: string;
  name: string;
}

export interface TeamSupportCustomer {
  id: string;
  name: string;
}

// preferred = belongs to the current software line (its name starts with the line's name).
export interface TeamSupportProductOption {
  id: string;
  name: string;
  preferred: boolean;
}

export interface TicketOptionsResponse {
  // Set for software lines whose tickets always go to the same Group and Type (read-only in the
  // panel); null for the rest, which choose from `groups` and `ticketTypes`.
  routing: { groupName: string; typeName: string } | null;
  groups: { id: string; name: string }[];
  ticketTypes: { id: string; name: string }[];
  natures: string[];
  products: TeamSupportProductOption[];
}

export interface AccessRequest {
  id: string;
  name: string;
  email: string;
  message: string | null;
  status: "PENDING" | "APPROVED" | "DENIED";
  createdAt: string;
  decidedAt: string | null;
  softwareLine: SoftwareLine;
}

export interface ProjectMember extends UserSummary {
  role: ProjectMemberRole;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  teamSupportTicketNumber: string | null;
  teamSupportCustomerId: string | null;
  teamSupportCustomerName: string | null;
  scheduleNotes: string | null;
  projectType: { id: string; name: string };
  createdBy: UserSummary;
  // Whoever's on the hook for the project as a whole — a lighter-weight alternative to
  // assigning every task individually. Purely informational; doesn't require them to be a
  // task assignee, though assigning a project does add them as a Member if they weren't one.
  assignee: { id: string; name: string } | null;
  createdAt: string;
  archivedAt: string | null;
  // Set once someone clicks "Project completed".
  completedAt: string | null;
  // Tasks not yet Done or N/A (sent with a single project, not the list).
  openTasks?: number;
  members: ProjectMember[];
  totalTasks: number;
  doneTasks: number;
}

export interface ProjectType {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string;
}

export interface TaskTemplate {
  id: string;
  checklistItemId: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  active: boolean;
  order: number;
  createdAt: string;
}

export interface SubProject {
  id: string;
  projectId: string;
  name: string | null;
  checklistItem: ChecklistItem;
  createdBy: UserSummary;
  createdAt: string;
  totalTasks: number;
  doneTasks: number;
}

export interface SubProjectDetail {
  id: string;
  name: string | null;
  checklistItem: ChecklistItem;
  createdAt: string;
  project: {
    id: string;
    name: string;
    createdById: string;
    members: ProjectMember[];
  };
}

export interface Task {
  id: string;
  projectId: string;
  subProjectId: string;
  projectTypeId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  order: number;
  assignee: UserSummary | null;
  createdBy: UserSummary;
  dueDate: string | null;
  completedAt: string | null;
  naReason: string | null;
  // Also shown on the Aurora Calendar.
  onCalendar: boolean;
  // Sent only right after saving: set when the calendar part failed (the task itself saved).
  calendarError?: string | null;
  createdAt: string;
  updatedAt: string;
  project?: { id: string; name: string };
  subProject?: { id: string; name: string | null; checklistItem: { name: string } };
  _count?: { comments: number; attachments: number };
  // Total time logged on the task, in minutes (sent with a sub-project's task list).
  loggedMinutes?: number;
}

export interface FollowUpItem {
  id: string;
  // Null for a project-level follow-up — scheduled directly on a project rather than from a
  // task's comment form. Exactly one of task/project context is ever present.
  taskId: string | null;
  taskTitle: string | null;
  dueDate: string;
  completedAt: string | null;
  user: UserSummary;
  project: { id: string; name: string } | null;
}

export interface CalendarResponse {
  tasks: Task[];
  followUps: FollowUpItem[];
}

// A project's own follow-ups list (Inside a project page) — same underlying row as
// FollowUpItem, just without the task/project context fields since they're implied by
// whichever project's list you're looking at.
export interface ProjectFollowUp {
  id: string;
  dueDate: string;
  completedAt: string | null;
  user: UserSummary;
}

export interface Comment {
  id: string;
  taskId: string;
  body: string;
  author: UserSummary;
  createdAt: string;
  teamSupportActionType: string | null;
  teamSupportIsPublic: boolean;
  timeEntry: { id: string; durationMinutes: number | null } | null;
  attachments: { id: string; originalName: string; size: number; mimeType: string }[];
}

export interface TeamSupportActionType {
  id: string;
  name: string;
}

export interface Attachment {
  id: string;
  taskId: string | null;
  projectId: string | null;
  originalName: string;
  mimeType: string;
  size: number;
  uploader: UserSummary;
  createdAt: string;
}

export interface TimeEntry {
  id: string;
  taskId: string;
  userId: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  note: string | null;
  user: UserSummary;
  task?: { id: string; title: string; project: { id: string; name: string } };
}

export interface TaskDetail extends Task {
  project: { id: string; name: string };
  subProject: { id: string; name: string | null; checklistItem: { id: string; name: string } };
  comments: Comment[];
  attachments: Attachment[];
  timeEntries: TimeEntry[];
}

export interface Activity {
  id: string;
  type: ActivityType;
  message: string;
  createdAt: string;
  user: UserSummary;
  project: { id: string; name: string } | null;
  task: { id: string; title: string } | null;
}

export interface DashboardSummary {
  totalProjects: number;
  tasksCompletedThisWeek: number;
  projectProgress: { id: string; name: string; totalTasks: number; doneTasks: number; percent: number }[];
  myProjects: { id: string; name: string; totalTasks: number; doneTasks: number; percent: number }[];
  myTasks: Task[];
  recentActivity: Activity[];
}

export interface HoursLoggedResponse {
  hours: number;
}

interface ReportStats {
  totalTasks: number;
  doneTasks: number;
  openTasks: number;
  naTasks: number;
  overdueOpen: number;
  completedLate: number;
  onTimeRate: number | null;
  avgCompletionDays: number | null;
  hoursLogged: number;
}

export interface UserReportRow extends ReportStats {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  projects: { id: string; name: string }[];
  assignedProjects: { id: string; name: string }[];
}

export interface ProjectReportRow extends ReportStats {
  id: string;
  name: string;
  projectType: { id: string; name: string };
  assignee: { id: string; name: string } | null;
  members: UserSummary[];
  totalSubProjects: number;
}

export interface ProjectTypeReportRow extends ReportStats {
  id: string;
  name: string;
  totalProjects: number;
}

export interface OverdueTaskRow {
  id: string;
  title: string;
  status: TaskStatus;
  project: { id: string; name: string };
  subProject: { id: string; name: string };
  assignee: UserSummary | null;
  dueDate: string;
  completedAt: string | null;
  daysLate: number;
}

export interface ActivityReport {
  activities: Activity[];
  truncated: boolean;
}

// Which columns to show, and in what order, is a purely client-side rendering choice — the
// query itself always computes every column (see server's reportBuilder.ts), so toggling a
// column on/off never needs a re-fetch.
export type TaskReportColumnKey =
  | "title"
  | "project"
  | "projectType"
  | "subProject"
  | "assignee"
  | "status"
  | "priority"
  | "dueDate"
  | "completedAt"
  | "daysLate"
  | "naReason"
  | "createdBy"
  | "createdAt"
  | "hoursLogged";

export const UNASSIGNED_SENTINEL = "UNASSIGNED";

export interface TaskReportFilters {
  statuses?: TaskStatus[];
  priorities?: TaskPriority[];
  assigneeIds?: string[];
  projectIds?: string[];
  projectTypeIds?: string[];
  dueFrom?: string;
  dueTo?: string;
  completedFrom?: string;
  completedTo?: string;
  overdueOnly?: boolean;
}

export interface TaskReportRow {
  id: string;
  title: string;
  project: { id: string; name: string };
  projectType: { id: string; name: string };
  subProject: { id: string; name: string };
  assignee: { id: string; name: string } | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
  daysLate: number | null;
  naReason: string | null;
  createdBy: { id: string; name: string };
  createdAt: string;
  hoursLogged: number;
}

export interface TaskReportResult {
  rows: TaskReportRow[];
  truncated: boolean;
}

export interface SavedReport {
  id: string;
  name: string;
  description: string | null;
  columns: TaskReportColumnKey[];
  filters: TaskReportFilters;
  sortBy: TaskReportColumnKey | null;
  sortDir: "asc" | "desc" | null;
  createdBy: UserSummary;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedProjectDetails {
  name: string | null;
  description: string | null;
  teamSupportTicketNumber: string | null;
  projectTypeId: string | null;
  checklistItemIds: string[];
  contractLines: ContractLineDraft[];
  notes: string | null;
}

// A billable services line from a contract (not yet saved when it comes from reading a contract).
export interface ContractLineDraft {
  category: string;
  description: string;
  checklistItemId: string | null;
  hours: number | null;
  amount: number | null;
}

export interface ContractLine extends ContractLineDraft {
  id: string;
  checklistItem: { id: string; name: string } | null;
  hoursUsed: number;
}

export interface TeamSupportTicket {
  ticketNumber: string;
  name: string;
  status: string;
  severity: string | null;
  groupName: string | null;
  assigneeName: string | null;
}

export type TeamSupportTicketResponse = { linked: false } | { linked: true; ticket: TeamSupportTicket };
