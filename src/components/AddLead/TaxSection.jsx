import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Car, Utensils, Receipt, Upload, MapPin, Plus, Trash2, Loader2, X, Calculator } from "lucide-react";

const MILEAGE_RATE_2026 = 0.70; // IRS standard mileage rate

export default function TaxSection({ contactId, contactName, contactAddress }) {
  const [homeAddress, setHomeAddress] = useState(() => localStorage.getItem("tax_home_address") || "");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("mileage");
  const [adding, setAdding] = useState(false);
  const [newRecord, setNewRecord] = useState({ date: new Date().toISOString().split("T")[0], description: "", amount: "", miles: "", from_address: "", to_address: "", notes: "" });
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const all = await base44.entities.TaxRecord.list("-date", 500);
      const filtered = (all || []).filter(r => !contactId || r.contact_id === contactId);
      setRecords(filtered);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [contactId]);

  useEffect(() => {
    if (homeAddress !== undefined) localStorage.setItem("tax_home_address", homeAddress);
  }, [homeAddress]);

  const handleUploadReceipt = async (recordId, file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      if (recordId) {
        const rec = records.find(r => r.id === recordId);
        const urls = [...(rec?.receipt_urls || []), file_url];
        await base44.entities.TaxRecord.update(recordId, { receipt_urls: urls });
        setRecords(prev => prev.map(r => r.id === recordId ? { ...r, receipt_urls: urls } : r));
      }
    } catch (e) { console.error(e); }
    finally { setUploading(false); }
  };

  const handleAddRecord = async () => {
    const payload = {
      type: activeTab,
      date: newRecord.date,
      description: newRecord.description || (activeTab === "mileage" ? "Business travel" : activeTab === "meals" ? "Business meal" : "Expense"),
      amount: activeTab !== "mileage" ? parseFloat(newRecord.amount) || 0 : 0,
      miles: activeTab === "mileage" ? parseFloat(newRecord.miles) || 0 : 0,
      from_address: activeTab === "mileage" ? (newRecord.from_address || homeAddress) : "",
      to_address: activeTab === "mileage" ? newRecord.to_address : "",
      contact_id: contactId || null,
      contact_name: contactName || null,
      notes: newRecord.notes || "",
      tax_year: new Date(newRecord.date).getFullYear(),
    };
    await base44.entities.TaxRecord.create(payload);
    setNewRecord({ date: new Date().toISOString().split("T")[0], description: "", amount: "", miles: "", from_address: "", to_address: "", notes: "" });
    setAdding(false);
    load();
  };

  const handleDelete = async (id) => {
    await base44.entities.TaxRecord.delete(id);
    setRecords(prev => prev.filter(r => r.id !== id));
  };

  const mileageRecords = records.filter(r => r.type === "mileage");
  const mealRecords = records.filter(r => r.type === "meals");
  const expenseRecords = records.filter(r => r.type === "expense");

  const totalMiles = mileageRecords.reduce((s, r) => s + (r.miles || 0), 0);
  const totalMileageDeduction = totalMiles * MILEAGE_RATE_2026;
  const totalMeals = mealRecords.reduce((s, r) => s + (r.amount || 0), 0);
  const totalMealsDeduction = totalMeals * 0.5;
  const totalExpenses = expenseRecords.reduce((s, r) => s + (r.amount || 0), 0);
  const grandTotal = totalMileageDeduction + totalMealsDeduction + totalExpenses;

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <div className="border border-border rounded-xl bg-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center gap-2">
        <Calculator className="w-4 h-4 text-primary" />
        <h3 className="font-syne font-bold text-sm">Taxes</h3>
        <span className="text-xs text-muted-foreground ml-auto">{new Date().getFullYear()} Tax Year</span>
      </div>

      {/* Home address */}
      <div className="p-4 border-b border-border">
        <label className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1 mb-1"><MapPin className="w-3 h-3" /> Home Address (for mileage calc)</label>
        <input value={homeAddress} onChange={e => setHomeAddress(e.target.value)} placeholder="123 Main St, Springfield, ST 00000" className={inputCls} />
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-4 border-b border-border">
        <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-2 text-center">
          <p className="text-[10px] text-muted-foreground uppercase">Miles</p>
          <p className="text-sm font-bold text-blue-600">{totalMiles.toFixed(1)}</p>
        </div>
        <div className="bg-green-50 dark:bg-green-950/20 rounded-lg p-2 text-center">
          <p className="text-[10px] text-muted-foreground uppercase">Mileage $</p>
          <p className="text-sm font-bold text-green-600">${totalMileageDeduction.toFixed(2)}</p>
        </div>
        <div className="bg-amber-50 dark:bg-amber-950/20 rounded-lg p-2 text-center">
          <p className="text-[10px] text-muted-foreground uppercase">Meals (50%)</p>
          <p className="text-sm font-bold text-amber-600">${totalMealsDeduction.toFixed(2)}</p>
        </div>
        <div className="bg-purple-50 dark:bg-purple-950/20 rounded-lg p-2 text-center">
          <p className="text-[10px] text-muted-foreground uppercase">Total</p>
          <p className="text-sm font-bold text-purple-600">${grandTotal.toFixed(2)}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-muted p-1 m-4 rounded-lg">
        <button onClick={() => setActiveTab("mileage")} className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 ${activeTab === "mileage" ? "bg-card shadow-sm" : "text-muted-foreground"}`}><Car className="w-3 h-3" /> Mileage</button>
        <button onClick={() => setActiveTab("meals")} className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 ${activeTab === "meals" ? "bg-card shadow-sm" : "text-muted-foreground"}`}><Utensils className="w-3 h-3" /> Meals</button>
        <button onClick={() => setActiveTab("expense")} className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 ${activeTab === "expense" ? "bg-card shadow-sm" : "text-muted-foreground"}`}><Receipt className="w-3 h-3" /> Expenses</button>
      </div>

      {/* Add new record */}
      {adding ? (
        <div className="p-4 border-t border-border space-y-2 bg-muted/20">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">New {activeTab}</p>
            <button onClick={() => setAdding(false)}><X className="w-3.5 h-3.5 text-muted-foreground" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={newRecord.date} onChange={e => setNewRecord(p => ({ ...p, date: e.target.value }))} className={inputCls} />
            <input value={newRecord.description} onChange={e => setNewRecord(p => ({ ...p, description: e.target.value }))} placeholder="Description..." className={inputCls} />
          </div>
          {activeTab === "mileage" ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <input value={newRecord.from_address || homeAddress} onChange={e => setNewRecord(p => ({ ...p, from_address: e.target.value }))} placeholder="From address..." className={inputCls} />
                <input value={newRecord.to_address} onChange={e => setNewRecord(p => ({ ...p, to_address: e.target.value }))} placeholder="To address..." className={inputCls} />
              </div>
              <input type="number" step="0.1" value={newRecord.miles} onChange={e => setNewRecord(p => ({ ...p, miles: e.target.value }))} placeholder="Miles (round trip)" className={inputCls} />
            </>
          ) : (
            <input type="number" step="0.01" value={newRecord.amount} onChange={e => setNewRecord(p => ({ ...p, amount: e.target.value }))} placeholder="Amount $" className={inputCls} />
          )}
          <textarea value={newRecord.notes} onChange={e => setNewRecord(p => ({ ...p, notes: e.target.value }))} placeholder="Notes..." rows={2} className={inputCls + " resize-none"} />
          <button onClick={handleAddRecord} className="w-full px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Add Record</button>
        </div>
      ) : (
        <div className="px-4 pb-2">
          <button onClick={() => setAdding(true)} className="w-full px-3 py-2 border border-dashed border-border rounded-lg text-xs font-medium text-muted-foreground hover:bg-muted/30 flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add {activeTab === "mileage" ? "Mileage" : activeTab === "meals" ? "Meal" : "Expense"}
          </button>
        </div>
      )}

      {/* Records list */}
      <div className="px-4 pb-4 space-y-1.5 max-h-60 overflow-y-auto">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground p-2"><Loader2 className="w-3 h-3 animate-spin" /> Loading...</div>
        ) : (
          (activeTab === "mileage" ? mileageRecords : activeTab === "meals" ? mealRecords : expenseRecords).map(rec => (
            <div key={rec.id} className="border border-border rounded-lg p-2 bg-muted/20">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-medium truncate">{rec.description}</p>
                    {rec.traveled && <span className="text-[9px] bg-blue-100 text-blue-700 px-1 rounded">Traveled</span>}
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    {new Date(rec.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    {rec.miles ? ` · ${rec.miles} mi · $${(rec.miles * MILEAGE_RATE_2026).toFixed(2)}` : ""}
                    {rec.amount ? ` · $${rec.amount.toFixed(2)}` : ""}
                  </p>
                  {rec.from_address && <p className="text-[10px] text-muted-foreground truncate"><MapPin className="w-2.5 h-2.5 inline" /> {rec.from_address} → {rec.to_address}</p>}
                  {rec.notes && <p className="text-[10px] text-muted-foreground mt-0.5">{rec.notes}</p>}
                  {rec.receipt_urls?.length > 0 && (
                    <div className="flex gap-1 mt-1">
                      {rec.receipt_urls.map((url, i) => (
                        <a key={i} href={url} target="_blank" rel="noreferrer" className="w-8 h-8 rounded border border-border overflow-hidden">
                          <img src={url} alt="Receipt" className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-center gap-1 flex-shrink-0">
                  <label className="cursor-pointer p-1 text-muted-foreground hover:text-primary" title="Upload receipt">
                    {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleUploadReceipt(rec.id, f); }} />
                  </label>
                  <button onClick={() => handleDelete(rec.id)} className="p-1 text-muted-foreground hover:text-destructive" title="Delete">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}