import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { jsPDF } from "jspdf";
import {
  Calculator, MapPin, Car, Utensils, Receipt, Search, FileText, FileSpreadsheet,
  HardDrive, Calendar, Check, X, Edit, Trash2, Plus, Loader2, Download, ChevronRight, Upload
} from "lucide-react";
import TaxRecordModal from "@/components/taxes/TaxRecordModal";

const MILEAGE_RATE = 0.70;

export default function Taxes() {
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const [contacts, setContacts] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [taxYear, setTaxYear] = useState(new Date().getFullYear());
  const [homeAddress, setHomeAddress] = useState(() => localStorage.getItem("tax_home_address") || "");
  const [editRecord, setEditRecord] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [expandedContact, setExpandedContact] = useState(null);

  useEffect(() => { load(); }, []);

  useEffect(() => { localStorage.setItem("tax_home_address", homeAddress); }, [homeAddress]);

  const load = async () => {
    setLoading(true);
    try {
      const [allRecords, allContacts] = await Promise.all([
        base44.entities.TaxRecord.list("-date", 2000),
        base44.entities.Contact.list("-updated_date", 10000),
      ]);
      setRecords(allRecords || []);
      const map = {};
      (allContacts || []).forEach(c => { map[c.id] = c; });
      setContacts(map);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const filtered = useMemo(() => {
    return records.filter(r => {
      if (taxYear && r.tax_year !== taxYear) return false;
      if (search) {
        const cn = (r.contact_name || contacts[r.contact_id]?.name || "").toLowerCase();
        const d = (r.description || "").toLowerCase();
        return cn.includes(search.toLowerCase()) || d.includes(search.toLowerCase());
      }
      return true;
    });
  }, [records, taxYear, search, contacts]);

  const byContact = useMemo(() => {
    const groups = {};
    filtered.forEach(r => {
      const key = r.contact_id || "no-contact";
      if (!groups[key]) groups[key] = { name: r.contact_name || contacts[r.contact_id]?.name || "No Contact", records: [] };
      groups[key].records.push(r);
    });
    return Object.entries(groups).sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [filtered, contacts]);

  const totalMiles = filtered.filter(r => r.type === "mileage").reduce((s, r) => s + (r.miles || 0), 0);
  const totalMileageDeduction = totalMiles * MILEAGE_RATE;
  const totalMeals = filtered.filter(r => r.type === "meals").reduce((s, r) => s + (r.amount || 0), 0);
  const totalMealsDeduction = totalMeals * 0.5;
  const totalExpenses = filtered.filter(r => r.type === "expense").reduce((s, r) => s + (r.amount || 0), 0);
  const grandTotal = totalMileageDeduction + totalMealsDeduction + totalExpenses;
  const pendingCount = filtered.filter(r => r.status === "pending").length;

  const getExportRecords = () => {
    if (selectedIds.size > 0) return filtered.filter(r => selectedIds.has(r.id));
    return filtered;
  };

  const exportPDF = () => {
    setExporting(true);
    try {
      const recs = getExportRecords();
      const doc = new jsPDF();
      let y = 20;
      doc.setFontSize(16); doc.text(`Tax Report ${taxYear}`, 14, y); y += 8;
      doc.setFontSize(10); doc.setTextColor(120);
      doc.text(`Generated: ${new Date().toLocaleDateString()}  |  ${recs.length} records`, 14, y); y += 10;
      doc.setTextColor(0);

      const groups = {};
      recs.forEach(r => {
        const k = r.contact_id || "no-contact";
        if (!groups[k]) groups[k] = { name: r.contact_name || "No Contact", records: [] };
        groups[k].records.push(r);
      });

      Object.entries(groups).sort((a, b) => a[1].name.localeCompare(b[1].name)).forEach(([_, g]) => {
        if (y > 260) { doc.addPage(); y = 20; }
        doc.setFontSize(11); doc.setFont(undefined, "bold");
        doc.text(g.name, 14, y); y += 6;
        doc.setFont(undefined, "normal"); doc.setFontSize(9);
        g.records.forEach(r => {
          if (y > 275) { doc.addPage(); y = 20; }
          const date = r.date ? new Date(r.date).toLocaleDateString() : "";
          const desc = (r.description || r.type).substring(0, 35);
          const miles = r.miles ? `${r.miles} mi` : "";
          const amt = r.amount ? `$${r.amount.toFixed(2)}` : "";
          const ded = r.type === "mileage" && r.miles ? `$${(r.miles * MILEAGE_RATE).toFixed(2)}` : r.type === "meals" && r.amount ? `$${(r.amount * 0.5).toFixed(2)}` : amt;
          doc.text(`${date}  ${desc}`, 18, y);
          doc.text(`${miles}  ${amt}  →  ${ded}`, 150, y);
          y += 5;
        });
        y += 4;
      });

      if (y > 260) { doc.addPage(); y = 20; }
      doc.setFontSize(11); doc.setFont(undefined, "bold");
      doc.text("Summary", 14, y); y += 6;
      doc.setFont(undefined, "normal"); doc.setFontSize(9);
      doc.text(`Total Miles: ${totalMiles.toFixed(1)}`, 14, y); y += 5;
      doc.text(`Mileage Deduction: $${totalMileageDeduction.toFixed(2)}`, 14, y); y += 5;
      doc.text(`Meals (50%): $${totalMealsDeduction.toFixed(2)}`, 14, y); y += 5;
      doc.text(`Expenses: $${totalExpenses.toFixed(2)}`, 14, y); y += 5;
      doc.text(`Grand Total: $${grandTotal.toFixed(2)}`, 14, y); y += 5;

      doc.save(`tax-report-${taxYear}.pdf`);
    } catch (e) { console.error(e); alert("PDF export failed"); }
    finally { setExporting(false); }
  };

  const exportCSV = () => {
    const recs = getExportRecords();
    const rows = [["Date", "Contact", "Type", "Description", "From", "To", "Miles", "Amount", "Deduction", "Status", "Notes"]];
    recs.forEach(r => {
      const ded = r.type === "mileage" && r.miles ? (r.miles * MILEAGE_RATE).toFixed(2) : r.type === "meals" && r.amount ? (r.amount * 0.5).toFixed(2) : (r.amount || 0).toFixed(2);
      rows.push([
        r.date || "", r.contact_name || "", r.type, r.description || "",
        r.from_address || "", r.to_address || "", r.miles || "", r.amount || "",
        ded, r.status || "approved", r.notes || "",
      ]);
    });
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `tax-report-${taxYear}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const exportToGoogleSheets = async () => {
    setExporting(true);
    try {
      const recs = getExportRecords();
      const res = await base44.functions.invoke("taxExport", {
        action: "export_sheets",
        taxYear,
        records: recs.map(r => ({
          date: r.date || "", contact_name: r.contact_name || "", type: r.type || "",
          description: r.description || "", from_address: r.from_address || "",
          to_address: r.to_address || "", miles: r.miles || 0, amount: r.amount || 0,
          status: r.status || "approved", notes: r.notes || "",
        })),
        summary: { totalMiles, totalMileageDeduction, totalMealsDeduction, totalExpenses, grandTotal },
      });
      if (res.data?.url) {
        window.open(res.data.url, "_blank");
      } else {
        alert("Export failed: " + (res.data?.error || "Unknown error"));
      }
    } catch (e) { console.error(e); alert("Google Sheets export failed: " + (e?.message || "")); }
    finally { setExporting(false); }
  };

  const exportToGoogleDrive = async () => {
    setExporting(true);
    try {
      const recs = getExportRecords();
      const res = await base44.functions.invoke("taxExport", {
        action: "export_drive",
        taxYear,
        records: recs.map(r => ({
          date: r.date || "", contact_name: r.contact_name || "", type: r.type || "",
          description: r.description || "", from_address: r.from_address || "",
          to_address: r.to_address || "", miles: r.miles || 0, amount: r.amount || 0,
          status: r.status || "approved", notes: r.notes || "",
        })),
        summary: { totalMiles, totalMileageDeduction, totalMealsDeduction, totalExpenses, grandTotal },
      });
      if (res.data?.url) {
        window.open(res.data.url, "_blank");
      } else {
        alert("Export failed: " + (res.data?.error || "Unknown error"));
      }
    } catch (e) { console.error(e); alert("Google Drive export failed: " + (e?.message || "")); }
    finally { setExporting(false); }
  };

  const syncFromCalendar = async () => {
    setSyncing(true);
    try {
      const events = await base44.entities.CalendarEvent.filter({ traveled: true });
      const eventsWithLocation = (events || []).filter(e => e.location && e.location.trim());
      const existingMeetingIds = new Set(records.filter(r => r.meeting_id).map(r => r.meeting_id));
      const toCreate = eventsWithLocation.filter(e => !existingMeetingIds.has(e.id));
      if (toCreate.length === 0) { alert("No new calendar events with locations to sync."); return; }
      const newRecords = toCreate.map(e => ({
        type: "mileage",
        date: e.date,
        description: `Meeting: ${e.title || ""}`,
        from_address: homeAddress,
        to_address: e.location,
        contact_id: e.contact_id || null,
        contact_name: contacts[e.contact_id]?.name || "",
        meeting_id: e.id,
        traveled: true,
        miles: 0,
        tax_year: e.date ? new Date(e.date).getFullYear() : new Date().getFullYear(),
        status: "pending",
        deductible: true,
        notes: e.description || "",
      }));
      await base44.entities.TaxRecord.bulkCreate(newRecords);
      alert(`Synced ${newRecords.length} pending mileage records from Google Calendar. Review and approve them below.`);
      load();
    } catch (e) { console.error(e); alert("Sync failed: " + (e?.message || "")); }
    finally { setSyncing(false); }
  };

  const handleApprove = async (id) => {
    await base44.entities.TaxRecord.update(id, { status: "approved" });
    setRecords(prev => prev.map(r => r.id === id ? { ...r, status: "approved" } : r));
  };

  const handleReject = async (id) => {
    await base44.entities.TaxRecord.update(id, { status: "rejected" });
    setRecords(prev => prev.map(r => r.id === id ? { ...r, status: "rejected" } : r));
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this tax record?")) return;
    await base44.entities.TaxRecord.delete(id);
    setRecords(prev => prev.filter(r => r.id !== id));
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20";

  const TYPE_ICON = { mileage: Car, meals: Utensils, expense: Receipt };
  const TYPE_COLOR = { mileage: "text-blue-600", meals: "text-amber-600", expense: "text-purple-600" };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Calculator className="w-5 h-5 text-primary" />
        <h1 className="font-syne font-bold text-xl">Taxes</h1>
        <span className="text-xs text-muted-foreground ml-auto">{filtered.length} records · {pendingCount} pending</span>
      </div>

      {/* Home address + tax year */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4">
        <div className="sm:col-span-2">
          <label className="text-[10px] font-semibold text-muted-foreground uppercase flex items-center gap-1 mb-0.5"><MapPin className="w-3 h-3" /> Home Address (default for all contacts)</label>
          <input value={homeAddress} onChange={e => setHomeAddress(e.target.value)} placeholder="123 Main St, Springfield, ST 00000" className={inputCls} />
        </div>
        <div>
          <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Tax Year</label>
          <select value={taxYear} onChange={e => setTaxYear(parseInt(e.target.value))} className={inputCls}>
            {[2026, 2025, 2024].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
        <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-2.5 text-center">
          <p className="text-[9px] text-muted-foreground uppercase">Miles</p>
          <p className="text-sm font-bold text-blue-600">{totalMiles.toFixed(1)}</p>
        </div>
        <div className="bg-green-50 dark:bg-green-950/20 rounded-lg p-2.5 text-center">
          <p className="text-[9px] text-muted-foreground uppercase">Mileage $</p>
          <p className="text-sm font-bold text-green-600">${totalMileageDeduction.toFixed(2)}</p>
        </div>
        <div className="bg-amber-50 dark:bg-amber-950/20 rounded-lg p-2.5 text-center">
          <p className="text-[9px] text-muted-foreground uppercase">Meals 50%</p>
          <p className="text-sm font-bold text-amber-600">${totalMealsDeduction.toFixed(2)}</p>
        </div>
        <div className="bg-purple-50 dark:bg-purple-950/20 rounded-lg p-2.5 text-center">
          <p className="text-[9px] text-muted-foreground uppercase">Expenses</p>
          <p className="text-sm font-bold text-purple-600">${totalExpenses.toFixed(2)}</p>
        </div>
        <div className="bg-primary/10 rounded-lg p-2.5 text-center">
          <p className="text-[9px] text-muted-foreground uppercase">Total</p>
          <p className="text-sm font-bold text-primary">${grandTotal.toFixed(2)}</p>
        </div>
      </div>

      {/* Search + Actions */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by contact or description..." className={inputCls + " pl-9"} />
        </div>
        <button onClick={syncFromCalendar} disabled={syncing} className="px-3 py-2 border border-border rounded-lg text-xs font-medium hover:bg-muted disabled:opacity-50 flex items-center justify-center gap-1.5">
          {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calendar className="w-3.5 h-3.5" />} Sync Calendar
        </button>
        <button onClick={() => { setEditRecord(null); setShowModal(true); }} className="px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex items-center justify-center gap-1.5">
          <Plus className="w-3.5 h-3.5" /> Add Record
        </button>
      </div>

      {/* Export buttons */}
      <div className="flex flex-wrap gap-2 mb-4">
        <span className="text-[10px] text-muted-foreground self-center">{selectedIds.size > 0 ? `${selectedIds.size} selected` : "Exporting all"}</span>
        <button onClick={exportPDF} disabled={exporting} className="px-3 py-1.5 bg-red-50 dark:bg-red-950/20 text-red-600 border border-red-200 dark:border-red-900/40 rounded-lg text-xs font-medium hover:bg-red-100 dark:hover:bg-red-950/40 disabled:opacity-50 flex items-center gap-1.5">
          {exporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />} PDF
        </button>
        <button onClick={exportCSV} className="px-3 py-1.5 bg-green-50 dark:bg-green-950/20 text-green-600 border border-green-200 dark:border-green-900/40 rounded-lg text-xs font-medium hover:bg-green-100 flex items-center gap-1.5">
          <Download className="w-3 h-3" /> CSV
        </button>
        <button onClick={exportToGoogleSheets} disabled={exporting} className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 border border-emerald-200 dark:border-emerald-900/40 rounded-lg text-xs font-medium hover:bg-emerald-100 disabled:opacity-50 flex items-center gap-1.5">
          {exporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileSpreadsheet className="w-3 h-3" />} Google Sheets
        </button>
        <button onClick={exportToGoogleDrive} disabled={exporting} className="px-3 py-1.5 bg-yellow-50 dark:bg-yellow-950/20 text-yellow-600 border border-yellow-200 dark:border-yellow-900/40 rounded-lg text-xs font-medium hover:bg-yellow-100 disabled:opacity-50 flex items-center gap-1.5">
          {exporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <HardDrive className="w-3 h-3" />} Google Drive
        </button>
      </div>

      {/* Records grouped by contact */}
      {loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : byContact.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm">No tax records found for {taxYear}.</div>
      ) : (
        <div className="space-y-2">
          {byContact.map(([contactId, group]) => {
            const contactTotal = group.records.reduce((s, r) => {
              if (r.type === "mileage") return s + (r.miles || 0) * MILEAGE_RATE;
              if (r.type === "meals") return s + (r.amount || 0) * 0.5;
              return s + (r.amount || 0);
            }, 0);
            const contactMiles = group.records.filter(r => r.type === "mileage").reduce((s, r) => s + (r.miles || 0), 0);
            const isExpanded = expandedContact === contactId || byContact.length === 1 || search;
            return (
              <div key={contactId} className="border border-border rounded-xl overflow-hidden bg-card">
                <button onClick={() => setExpandedContact(isExpanded ? null : contactId)} className="w-full flex items-center gap-2 p-3 hover:bg-muted/30 transition-colors">
                  <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                  <span className="font-medium text-sm flex-1 text-left truncate">{group.name}</span>
                  <span className="text-xs text-muted-foreground">{group.records.length} records · {contactMiles.toFixed(1)} mi</span>
                  <span className="text-xs font-bold text-primary">${contactTotal.toFixed(2)}</span>
                </button>
                {isExpanded && (
                  <div className="border-t border-border divide-y divide-border">
                    {group.records.map(r => {
                      const Icon = TYPE_ICON[r.type] || Receipt;
                      const ded = r.type === "mileage" && r.miles ? (r.miles * MILEAGE_RATE) : r.type === "meals" && r.amount ? (r.amount * 0.5) : (r.amount || 0);
                      const isPending = r.status === "pending";
                      const isRejected = r.status === "rejected";
                      return (
                        <div key={r.id} className={`flex items-center gap-2 p-2.5 ${isRejected ? "opacity-50" : ""}`}>
                          <input type="checkbox" checked={selectedIds.has(r.id)} onChange={() => toggleSelect(r.id)} className="w-3.5 h-3.5 flex-shrink-0" />
                          <Icon className={`w-3.5 h-3.5 ${TYPE_COLOR[r.type] || "text-muted-foreground"} flex-shrink-0`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-medium truncate">{r.description || r.type}</p>
                              {isPending && <span className="text-[9px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">Pending</span>}
                              {isRejected && <span className="text-[9px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">Rejected</span>}
                              {r.status === "approved" && <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">Approved</span>}
                            </div>
                            <p className="text-[10px] text-muted-foreground">
                              {r.date ? new Date(r.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}
                              {r.miles ? ` · ${r.miles} mi` : ""}
                              {r.amount ? ` · $${r.amount.toFixed(2)}` : ""}
                              {r.from_address ? ` · ${r.from_address.substring(0, 20)}→${(r.to_address || "").substring(0, 20)}` : ""}
                            </p>
                          </div>
                          <span className="text-xs font-bold text-green-600 flex-shrink-0">${ded.toFixed(2)}</span>
                          <div className="flex items-center gap-0.5 flex-shrink-0">
                            {isPending && <button onClick={() => handleApprove(r.id)} className="p-1 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/20 rounded" title="Approve"><Check className="w-3.5 h-3.5" /></button>}
                            {isPending && <button onClick={() => handleReject(r.id)} className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded" title="Reject"><X className="w-3.5 h-3.5" /></button>}
                            {r.contact_id && <button onClick={() => navigate(`/add-lead?id=${r.contact_id}`)} className="p-1 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/20 rounded" title="View Contact"><MapPin className="w-3.5 h-3.5" /></button>}
                            <button onClick={() => { setEditRecord(r); setShowModal(true); }} className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded" title="Edit"><Edit className="w-3.5 h-3.5" /></button>
                            <button onClick={() => handleDelete(r.id)} className="p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <TaxRecordModal
          record={editRecord}
          homeAddress={homeAddress}
          contacts={contacts}
          onClose={() => { setShowModal(false); setEditRecord(null); }}
          onSaved={load}
        />
      )}
    </div>
  );
}