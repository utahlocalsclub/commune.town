import React from "react";
import { Link } from "react-router-dom";
import { User, Users, Phone, Mail, MapPin, Building2 } from "lucide-react";
import { Section, Field } from "./ClientField";

const CHANNELS = [
  { value: "", label: "Not set" },
  { value: "phone", label: "Phone" },
  { value: "text", label: "Text" },
  { value: "email", label: "Email" },
];

export default function ClientOverviewTab({ account, update, contacts }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Section title="Primary Contact">
        <div className="space-y-3">
          <Field label="Name" value={account.primary_contact_name} onChange={(v) => update({ primary_contact_name: v })} placeholder="Who you work with day to day" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Email" value={account.primary_contact_email} onChange={(v) => update({ primary_contact_email: v })} placeholder="email@business.com" />
            <Field label="Phone" value={account.primary_contact_phone} onChange={(v) => update({ primary_contact_phone: v })} placeholder="801-555-0100" />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Prefers</label>
            <div className="flex gap-1.5">
              {CHANNELS.map((c) => (
                <button
                  key={c.value}
                  onClick={() => update({ primary_contact_preferred_channel: c.value })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    (account.primary_contact_preferred_channel || "") === c.value
                      ? "bg-primary text-white border-primary"
                      : "border-border text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {account.primary_contact_phone && (
              <a href={`tel:${account.primary_contact_phone}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20">
                <Phone className="w-3.5 h-3.5" /> Call
              </a>
            )}
            {account.primary_contact_email && (
              <a href={`mailto:${account.primary_contact_email}`} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20">
                <Mail className="w-3.5 h-3.5" /> Email
              </a>
            )}
          </div>
        </div>
      </Section>

      <Section title="Your Team On This Account">
        <div className="space-y-3">
          <Field label="Sales Rep" value={account.sales_rep} onChange={(v) => update({ sales_rep: v })} placeholder="Who sold it" />
          <Field label="Account Manager" value={account.account_manager} onChange={(v) => update({ account_manager: v })} placeholder="Who owns the relationship" />
          <Field label="Onboarding Specialist" value={account.onboarding_specialist} onChange={(v) => update({ onboarding_specialist: v })} placeholder="Who set them up" />
        </div>
      </Section>

      <Section title="Location & Contact Details">
        <div className="space-y-3">
          <Field label="Street" value={account.street} onChange={(v) => update({ street: v })} placeholder="Street address" />
          <Field label="Street 2" value={account.street2} onChange={(v) => update({ street2: v })} placeholder="Suite / unit" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="City" value={account.city} onChange={(v) => update({ city: v })} />
            <Field label="State" value={account.state} onChange={(v) => update({ state: v })} />
            <Field label="Zip" value={account.zip} onChange={(v) => update({ zip: v })} />
            <Field label="Country" value={account.country} onChange={(v) => update({ country: v })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Main Phone" value={account.phone} onChange={(v) => update({ phone: v })} />
            <Field label="Mobile" value={account.mobile} onChange={(v) => update({ mobile: v })} />
          </div>
          <Field label="Main Email" value={account.email} onChange={(v) => update({ email: v })} />
          <div className="flex flex-wrap gap-2 pt-1">
            {[account.street, account.city, account.state, account.zip].filter(Boolean).length > 0 && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([account.street, account.city, account.state, account.zip].filter(Boolean).join(", "))}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 bg-muted rounded-lg text-xs font-medium hover:bg-muted/70"
              >
                <MapPin className="w-3.5 h-3.5" /> Open in Maps
              </a>
            )}
            {account.website && (
              <a href={account.website} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 bg-muted rounded-lg text-xs font-medium hover:bg-muted/70">
                <Building2 className="w-3.5 h-3.5" /> Website
              </a>
            )}
          </div>
        </div>
      </Section>

      <Section title="Linked Contacts">
        {contacts.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No contacts linked yet. Add this client's people from the Contacts page.</p>
        ) : (
          <div className="space-y-2">
            {contacts.map((c) => (
              <Link key={c.id} to={`/add-lead?id=${c.id}`} className="flex items-center gap-2 p-2 rounded-lg border border-border hover:bg-muted/50">
                <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  {c.is_company ? <Building2 className="w-3.5 h-3.5 text-primary" /> : <User className="w-3.5 h-3.5 text-primary" />}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{c.name}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{c.email || c.phone || "—"}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
        <Link to="/contacts" className="flex items-center gap-1 text-xs text-primary hover:underline mt-3">
          <Users className="w-3 h-3" /> Manage all contacts
        </Link>
      </Section>

      <Section title="Client Notes" className="lg:col-span-2">
        <Field
          label="Notes"
          multiline
          rows={5}
          value={account.notes}
          onChange={(v) => update({ notes: v })}
          placeholder="Anything you need to remember about this client — preferences, history, who to talk to, what not to do."
        />
      </Section>
    </div>
  );
}