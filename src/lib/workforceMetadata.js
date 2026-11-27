import {
  Crown, TrendingUp, Megaphone, Palette, DollarSign, Settings,
  Cpu, Users, Shield, GraduationCap, Bot
} from "lucide-react";

export const DEPARTMENTS = {
  executive: { label: "Executive", color: "purple", bg: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400", icon: Crown },
  sales: { label: "Sales", color: "blue", bg: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400", icon: TrendingUp },
  marketing: { label: "Marketing", color: "pink", bg: "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400", icon: Megaphone },
  creative: { label: "Creative", color: "orange", bg: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400", icon: Palette },
  finance: { label: "Finance", color: "green", bg: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", icon: DollarSign },
  operations: { label: "Operations", color: "teal", bg: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400", icon: Settings },
  technology: { label: "Technology", color: "indigo", bg: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400", icon: Cpu },
  community: { label: "Community", color: "cyan", bg: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400", icon: Users },
  admin: { label: "Administration", color: "slate", bg: "bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-400", icon: Shield },
  training: { label: "Training", color: "amber", bg: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400", icon: GraduationCap },
  general: { label: "General", color: "gray", bg: "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400", icon: Bot },
};

export const AUTONOMY_LEVELS = {
  1: { label: "Consultative", desc: "Analyzes and recommends", color: "text-gray-500" },
  2: { label: "Drafting", desc: "Creates drafts, cannot execute", color: "text-blue-500" },
  3: { label: "Approval Required", desc: "Stages actions for approval", color: "text-amber-500" },
  4: { label: "Limited Autonomy", desc: "Executes approved task types", color: "text-orange-500" },
  5: { label: "Autonomous", desc: "Independently executes workflows", color: "text-green-500" },
};

export const ORG_LEVELS = {
  owner: { label: "Owner", bg: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  executive: { label: "Executive", bg: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400" },
  specialist: { label: "Specialist", bg: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  coordinator: { label: "Coordinator", bg: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400" },
};

export const ALL_PERMISSIONS = [
  { value: "website_access", label: "Website Access" },
  { value: "read_files", label: "Read Files" },
  { value: "send_messages", label: "Send Messages" },
  { value: "write_emails", label: "Write Emails" },
  { value: "start_automations", label: "Start Automations" },
  { value: "create_content", label: "Create Content" },
  { value: "manage_calendar", label: "Manage Calendar" },
  { value: "access_crm", label: "Access CRM" },
  { value: "delegate_tasks", label: "Delegate Tasks" },
  { value: "approve_workflows", label: "Approve Workflows" },
  { value: "manage_ai_employees", label: "Manage AI Employees" },
  { value: "access_analytics", label: "Access Analytics" },
  { value: "manage_api_connections", label: "Manage API Connections" },
  { value: "access_financials", label: "Access Financials" },
];

export const AVAILABLE_TOOLS = [
  "gmail", "googlecalendar", "googlesheets", "googledrive", "googledocs",
  "googleforms", "facebook_pages", "meta_ads", "instagram", "google_contacts",
  "google_analytics", "googlemeet", "google_photos", "linkedin", "github",
];