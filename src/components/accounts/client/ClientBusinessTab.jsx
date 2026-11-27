import React from "react";
import { Globe } from "lucide-react";
import { Section, Field, TagEditor } from "./ClientField";

export default function ClientBusinessTab({ account, update }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Section title="Business Profile">
        <div className="space-y-3">
          <Field label="Business Type" value={account.business_type} onChange={(v) => update({ business_type: v })} placeholder="Industry: Specialty (e.g. Home and Home Services: Roofing)" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Industry" value={account.industry} onChange={(v) => update({ industry: v })} />
            <Field label="Market / Publication" value={account.publication} onChange={(v) => update({ publication: v })} placeholder="Example Living Magazine" />
          </div>
          <Field label="Website" value={account.website} onChange={(v) => update({ website: v })} placeholder="https://" />
          {account.website && (
            <a href={account.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
              <Globe className="w-3.5 h-3.5" /> Open website
            </a>
          )}
        </div>
      </Section>

      <Section title="Services We Deliver">
        <p className="text-xs text-muted-foreground mb-2">What this client is paying for — used as the reference for their monthly deliverables.</p>
        <TagEditor
          values={account.services || []}
          onChange={(v) => update({ services: v })}
          placeholder="Print ad, Google listings, Reputation, Social..."
        />
      </Section>

      <Section title="About The Business" className="lg:col-span-2">
        <Field
          label="Description"
          multiline
          rows={6}
          value={account.description}
          onChange={(v) => update({ description: v })}
          placeholder="What they do, who their customers are, seasonal patterns, service area, anything that shapes their marketing."
        />
      </Section>
    </div>
  );
}