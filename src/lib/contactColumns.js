// Column definitions for the Contacts table
// Each column: key, label, sortable, defaultWidth, removable, render(c) => JSX

export const ALL_COLUMNS = [
  { key: "select", label: "", sortable: false, defaultWidth: 40, removable: false },
  { key: "type", label: "Type", sortable: true, defaultWidth: 70, removable: true },
  { key: "company_location_type", label: "HQ/Branch", sortable: true, defaultWidth: 90, removable: true },
  { key: "name", label: "Contact", sortable: true, defaultWidth: 160, removable: false },
  { key: "phone", label: "Phone", sortable: true, defaultWidth: 130, removable: true },
  { key: "email", label: "Email", sortable: true, defaultWidth: 180, removable: true },
  { key: "location", label: "Location", sortable: true, defaultWidth: 140, removable: true },
  { key: "industry", label: "Industry", sortable: true, defaultWidth: 150, removable: true },
  { key: "source", label: "Source", sortable: false, defaultWidth: 110, removable: true },
  { key: "website", label: "Website", sortable: false, defaultWidth: 80, removable: true },
  { key: "priority", label: "Priority", sortable: false, defaultWidth: 100, removable: true },
  { key: "pipeline_phase", label: "Pipeline", sortable: true, defaultWidth: 110, removable: true },
  { key: "tags", label: "Tags", sortable: false, defaultWidth: 160, removable: true },
  { key: "stats", label: "Stats", sortable: false, defaultWidth: 190, removable: true },
  { key: "relationship", label: "Relationships", sortable: false, defaultWidth: 150, removable: true },
  { key: "company", label: "Company", sortable: false, defaultWidth: 140, removable: true },
  { key: "last_activity", label: "Last Activity", sortable: true, defaultWidth: 120, removable: true },
  { key: "created_date", label: "Created", sortable: true, defaultWidth: 120, removable: true },
  { key: "created_method", label: "Source", sortable: true, defaultWidth: 110, removable: true },
  { key: "actions", label: "Actions", sortable: false, defaultWidth: 90, removable: false },
  { key: "email_secondary", label: "Email 2", sortable: true, defaultWidth: 170, removable: true },
  { key: "phone_secondary", label: "Phone 2", sortable: true, defaultWidth: 120, removable: true },
  { key: "mobile", label: "Mobile", sortable: true, defaultWidth: 120, removable: true },
  { key: "job_position", label: "Job Title", sortable: true, defaultWidth: 120, removable: true },
  { key: "street", label: "Street", sortable: true, defaultWidth: 160, removable: true },
  { key: "city", label: "City", sortable: true, defaultWidth: 110, removable: true },
  { key: "state", label: "State", sortable: true, defaultWidth: 90, removable: true },
  { key: "zip", label: "ZIP", sortable: true, defaultWidth: 80, removable: true },
  { key: "country", label: "Country", sortable: true, defaultWidth: 100, removable: true },
  { key: "sub_industry", label: "Sub Industry", sortable: true, defaultWidth: 150, removable: true },
  { key: "services", label: "Services", sortable: true, defaultWidth: 160, removable: true },
  { key: "category", label: "Category", sortable: true, defaultWidth: 120, removable: true },
  { key: "google_category", label: "Google Category", sortable: true, defaultWidth: 140, removable: true },
  { key: "star_rating", label: "Rating", sortable: true, defaultWidth: 80, removable: true },
  { key: "google_rating_count", label: "Reviews", sortable: true, defaultWidth: 80, removable: true },
  { key: "google_maps_url", label: "Maps Link", sortable: false, defaultWidth: 90, removable: true },
  { key: "google_business_url", label: "GBP Link", sortable: false, defaultWidth: 90, removable: true },
  { key: "linkedin", label: "LinkedIn", sortable: false, defaultWidth: 110, removable: true },
  { key: "twitter", label: "X.com", sortable: false, defaultWidth: 110, removable: true },
  { key: "social_facebook", label: "Facebook", sortable: false, defaultWidth: 110, removable: true },
  { key: "social_instagram", label: "Instagram", sortable: false, defaultWidth: 110, removable: true },
  { key: "assigned_to", label: "Assigned To", sortable: true, defaultWidth: 120, removable: true },
  { key: "call_list_status", label: "Call Status", sortable: true, defaultWidth: 110, removable: true },
  { key: "do_not_call", label: "DNC", sortable: true, defaultWidth: 70, removable: true },
  { key: "is_poc", label: "POC", sortable: true, defaultWidth: 70, removable: true },
  { key: "expected_value", label: "Expected Value", sortable: true, defaultWidth: 120, removable: true },
  { key: "call_count", label: "Calls", sortable: true, defaultWidth: 70, removable: true },
  { key: "spoken_to_count", label: "Spoke To", sortable: true, defaultWidth: 80, removable: true },
  { key: "left_vm_count", label: "VMs", sortable: true, defaultWidth: 70, removable: true },
  { key: "texts_sent_count", label: "Texts", sortable: true, defaultWidth: 70, removable: true },
  { key: "meetings_count", label: "Meetings", sortable: true, defaultWidth: 90, removable: true },
  { key: "emails_count", label: "Emails", sortable: true, defaultWidth: 80, removable: true },
  { key: "followup_date", label: "Follow-Up", sortable: true, defaultWidth: 120, removable: true },
  { key: "last_call_date", label: "Last Call", sortable: true, defaultWidth: 120, removable: true },
  { key: "notes", label: "Notes", sortable: false, defaultWidth: 200, removable: true },
  { key: "business_description", label: "Description", sortable: false, defaultWidth: 200, removable: true },
];

export const DEFAULT_VIEW = {
  columns: ["select", "type", "name", "phone", "email", "location", "industry", "source", "website", "priority", "pipeline_phase", "tags", "stats", "last_activity", "created_date", "created_method", "actions"],
  widths: {},
};

const STORAGE_KEY = "contactsTableViews_v1";

export function loadViews() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

export function saveViews(views) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(views));
}

export function getActiveView() {
  const views = loadViews();
  return views._active || "Standard";
}

export function setActiveView(name) {
  const views = loadViews();
  views._active = name;
  saveViews(views);
}

export function getViewConfig(name) {
  if (name === "Standard" || !name) return DEFAULT_VIEW;
  const views = loadViews();
  return views[name] || DEFAULT_VIEW;
}

export function saveViewConfig(name, config) {
  const views = loadViews();
  views[name] = config;
  views._active = name;
  saveViews(views);
}

export function deleteView(name) {
  const views = loadViews();
  delete views[name];
  saveViews(views);
}

export function getSavedViewNames() {
  const views = loadViews();
  return Object.keys(views).filter(k => k !== "_active");
}

// Auto-persist current column layout (columns + widths) so adjustments survive reloads
// without requiring an explicit "Save View" click.
const CURRENT_LAYOUT_KEY = "contactsTable_currentLayout";

export function saveCurrentLayout(columns, widths) {
  try { localStorage.setItem(CURRENT_LAYOUT_KEY, JSON.stringify({ columns, widths })); } catch {}
}

export function getCurrentLayout() {
  try { return JSON.parse(localStorage.getItem(CURRENT_LAYOUT_KEY)); } catch { return null; }
}