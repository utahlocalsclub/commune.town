import React, { useState } from "react";
import { Plus, Trash2, FileSignature } from "lucide-react";
import { Section, Field, Stat } from "./ClientField";

const money = (n) => (n || n === 0 ? `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—");

export default function ClientContractTab({ account, update }) {
  const items = account.contract_items || [];
  const amendments = account.amendments || [];
  const [newNote, setNewNote] = useState("");
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));

  const setItem = (idx, key, value) => {
    const next = items.map((it, i) => (i === idx ? { ...it, [key]: value } : it));
    update({ contract_items: next });
  };
  const addItem = () => update({ contract_items: [...items, { description: "", gross: 0, discount: 0, subtotal: 0, monthly: 0, editions: "", notes: "" }] });
  const removeItem = (idx) => update({ contract_items: items.filter((_, i) => i !== idx) });

  const addAmendment = () => {
    const note = newNote.trim();
    if (!note) return;
    update({ amendments: [...amendments, { date: newDate, note }] });
    setNewNote("");
  };
  const removeAmendment = (idx) => update({ amendments: amendments.filter((_, i) => i !== idx) });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Monthly" value={money(account.monthly_amount)} />
        <Stat label="Contract Total" value={money(account.contract_total)} />
        <Stat label="Term" value={account.duration_months ? `${account.duration_months} mo` : "—"} hint={[account.contract_start_date, account.contract_end_date].filter(Boolean).join(" → ")} />
        <Stat label="Discount" value={account.discount_percent ? `${account.discount_percent}%` : "—"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title="Agreement">
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Agreement #" value={account.agreement_number} onChange={(v) => update({ agreement_number: v })} placeholder="E-000000" />
              <Field label="Sale Date" type="date" value={account.sale_date} onChange={(v) => update({ sale_date: v })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Payment Terms" value={account.payment_terms} onChange={(v) => update({ payment_terms: v })} placeholder="ACH Monthly / Credit Card Monthly" />
              <Field label="Renewal" value={account.renewal_status} onChange={(v) => update({ renewal_status: v })} placeholder="Renewable" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Client Since" type="date" value={account.client_since} onChange={(v) => update({ client_since: v })} />
              <Field label="Start" type="date" value={account.contract_start_date} onChange={(v) => update({ contract_start_date: v })} />
              <Field label="End" type="date" value={account.contract_end_date} onChange={(v) => update({ contract_end_date: v })} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Field label="Monthly $" type="number" value={account.monthly_amount} onChange={(v) => update({ monthly_amount: v })} />
              <Field label="Total $" type="number" value={account.contract_total} onChange={(v) => update({ contract_total: v })} />
              <Field label="Months" type="number" value={account.duration_months} onChange={(v) => update({ duration_months: v })} />
              <Field label="Discount %" type="number" value={account.discount_percent} onChange={(v) => update({ discount_percent: v })} />
            </div>
          </div>
        </Section>

        <Section title="Billing Details">
          <div className="space-y-3">
            <button
              onClick={() => update({ billing_same_as_mailing: !account.billing_same_as_mailing })}
              className={`w-full text-left p-2.5 rounded-xl border flex items-center gap-2 ${account.billing_same_as_mailing ? "border-primary bg-primary/5" : "border-border"}`}
            >
              <span className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${account.billing_same_as_mailing ? "bg-primary border-primary text-white" : "border-border"}`}>
                {account.billing_same_as_mailing && <span className="text-[10px] leading-none">✓</span>}
              </span>
              <span className="text-sm">Billing address same as mailing address</span>
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Invoice Delivery Email" value={account.billing_email} onChange={(v) => update({ billing_email: v })} />
              <Field label="Invoice Format" value={account.invoice_format} onChange={(v) => update({ invoice_format: v })} placeholder="Invoice - Edition per PDF" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Receipt Preference" value={account.receipt_preference} onChange={(v) => update({ receipt_preference: v })} placeholder="Send DETAILED receipt" />
              <Field label="PO Number" value={account.po_number} onChange={(v) => update({ po_number: v })} />
            </div>
            <Field label="Tax Exempt ID" value={account.tax_exempt_id} onChange={(v) => update({ tax_exempt_id: v })} />
          </div>
        </Section>
      </div>

      <Section
        title="Contract Line Items"
        action={<button onClick={addItem} className="flex items-center gap-1 text-xs text-primary font-medium hover:underline"><Plus className="w-3.5 h-3.5" /> Add item</button>}
      >
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No line items yet.</p>
        ) : (
          <div className="space-y-3">
            {items.map((it, idx) => (
              <div key={idx} className="border border-border rounded-xl p-3 space-y-2 bg-muted/20">
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <input
                      value={it.description || ""}
                      onChange={(e) => setItem(idx, "description", e.target.value)}
                      placeholder="Item, e.g. Print Ad — 1/2H Standard"
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <button onClick={() => removeItem(idx)} className="p-2 text-muted-foreground hover:text-destructive" title="Remove item">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[["Gross", "gross"], ["Discount %", "discount"], ["Subtotal", "subtotal"], ["Monthly", "monthly"]].map(([label, key]) => (
                    <div key={key}>
                      <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold block mb-0.5">{label}</label>
                      <input
                        type="number"
                        value={it[key] ?? ""}
                        onChange={(e) => setItem(idx, key, e.target.value === "" ? "" : Number(e.target.value))}
                        className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
                <input
                  value={it.editions || ""}
                  onChange={(e) => setItem(idx, "editions", e.target.value)}
                  placeholder="Editions / run dates"
                  className="w-full px-3 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none"
                />
                <input
                  value={it.notes || ""}
                  onChange={(e) => setItem(idx, "notes", e.target.value)}
                  placeholder="Notes"
                  className="w-full px-3 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none"
                />
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Amendments & Contract History">
        <div className="space-y-2 mb-3">
          {amendments.length === 0 && <p className="text-xs text-muted-foreground italic">No amendments recorded.</p>}
          {amendments.map((a, idx) => (
            <div key={idx} className="flex items-start gap-2 p-2.5 border border-border rounded-xl bg-muted/20">
              <FileSignature className="w-3.5 h-3.5 text-primary mt-0.5 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-semibold text-muted-foreground">{a.date || "—"}</p>
                <p className="text-xs whitespace-pre-wrap">{a.note}</p>
              </div>
              <button onClick={() => removeAmendment(idx)} className="text-muted-foreground hover:text-destructive" title="Remove">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none sm:w-40"
          />
          <input
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAmendment(); } }}
            placeholder="What changed on the agreement?"
            className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <button onClick={addAmendment} className="px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex-shrink-0">
            Add amendment
          </button>
        </div>
      </Section>
    </div>
  );
}