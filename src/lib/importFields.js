// Shared field definitions for both Contact Import and Call List Paste Import.
// Keeping these in sync ensures imported contacts have the same fields regardless of entry point.

export const IMPORT_FIELDS = [
  { key: "name", label: "Full Name", aliases: ["contact", "person", "contact name", "full name"] },
  { key: "company", label: "Company", aliases: ["organization", "business", "business name", "account"] },
  { key: "job_position", label: "Job Position", aliases: ["position", "title", "job title", "job"] },
  { key: "role", label: "Role / Title", aliases: ["role", "job role"] },
  { key: "email", label: "Email", aliases: ["email address", "e-mail", "email 1"] },
  { key: "email_secondary", label: "Secondary Email", aliases: ["email 2", "alt email", "alternate email", "secondary email address"] },
  { key: "phone", label: "Phone", aliases: ["phone number", "telephone", "tel", "work phone", "office phone", "phone 1", "business phone"] },
  { key: "phone_secondary", label: "Secondary Phone", aliases: ["phone 2", "alt phone", "alternate phone", "second phone", "secondary phone number"] },
  { key: "mobile", label: "Mobile", aliases: ["cell", "cell phone", "cellular", "mobile number", "cell number"] },
  { key: "street", label: "Street", aliases: ["address", "street address", "address 1", "address line 1", "address1"] },
  { key: "street2", label: "Street 2", aliases: ["address 2", "address line 2", "unit", "suite"] },
  { key: "city", label: "City", aliases: ["town", "locality"] },
  { key: "state", label: "State", aliases: ["province", "region", "state province"] },
  { key: "zip", label: "ZIP", aliases: ["zip code", "postal", "postal code", "postcode", "zip"] },
  { key: "country", label: "Country", aliases: ["nation"] },
  { key: "website", label: "Website", aliases: ["url", "web", "domain", "homepage", "web address"] },
  { key: "linkedin", label: "LinkedIn", aliases: ["linkedin url", "li"] },
  { key: "twitter", label: "Twitter", aliases: ["x", "twitter handle"] },
  { key: "instagram", label: "Instagram", aliases: ["ig", "insta"] },
  { key: "facebook", label: "Facebook", aliases: ["fb"] },
  { key: "call_list_industry", label: "Industry", aliases: ["sector", "business type", "industry type", "business sector"] },
  { key: "sub_industry", label: "Sub Industry", aliases: ["sub-industry", "sub sector", "subcategory", "sub category", "niche", "specialty", "specialization"] },
  { key: "category", label: "Category", aliases: ["type", "contact type", "contact category"] },
  { key: "priority", label: "Priority", aliases: ["priority level", "importance"] },
  { key: "source", label: "Source", aliases: ["lead source", "origin", "lead origin"] },
  { key: "pipeline_phase", label: "Pipeline Phase", aliases: ["phase", "stage", "pipeline stage", "status", "pipeline"] },
  { key: "notes", label: "Notes", aliases: ["comments", "description", "remarks", "comment"] },
  { key: "vat", label: "VAT / Tax ID", aliases: ["tax id", "tax number", "vat number", "tax"] },
  { key: "star_rating", label: "Google Rating", aliases: ["rating", "google rating", "star rating", "stars"], type: "number" },
  { key: "google_rating_count", label: "Google Rating Count", aliases: ["rating count", "review count", "google rating count", "number of reviews", "reviews count", "review count google"], type: "number" },
  { key: "google_maps_url", label: "Google Maps Link", aliases: ["google maps url", "maps link", "google map link", "google maps", "google maps business link", "google maps page", "google maps listing"] },
  { key: "google_business_url", label: "Google Business Profile URL", aliases: ["google business profile", "google business profile url", "business profile url", "gbp url", "google business url", "google my business", "google business", "google business listing"] },
];

const normalize = (s) => (s || "").toLowerCase().trim().replace(/[\s/_-]/g, "");

/**
 * Auto-map spreadsheet column headers to contact fields.
 * Sorts fields by key length descending so "email_secondary" matches before "email",
 * preventing the bug where "Email Secondary" column gets mapped to plain "email".
 */
export function autoMapFields(headers) {
  const map = {};
  const sorted = [...IMPORT_FIELDS].sort((a, b) => b.key.length - a.key.length);

  headers.forEach(header => {
    const normHeader = normalize(header);
    if (!normHeader) return;

    // 1. Try exact match on key or label
    let match = sorted.find(f =>
      normalize(f.key) === normHeader || normalize(f.label) === normHeader
    );

    // 2. Try exact match on aliases
    if (!match) {
      match = sorted.find(f =>
        (f.aliases || []).some(a => normalize(a) === normHeader)
      );
    }

    // 3. Try includes (header contains key, or key contains header)
    if (!match) {
      match = sorted.find(f => {
        const normKey = normalize(f.key);
        const normLabel = normalize(f.label);
        const aliases = (f.aliases || []).map(normalize);
        return (
          (normKey.length >= 3 && (normHeader.includes(normKey) || normKey.includes(normHeader))) ||
          (normLabel.length >= 3 && (normHeader.includes(normLabel) || normLabel.includes(normHeader))) ||
          aliases.some(a => a.length >= 3 && (normHeader.includes(a) || a.includes(normHeader)))
        );
      });
    }

    if (match) map[header] = match.key;
  });

  return map;
}

/** Build a JSON schema object for ExtractDataFromUploadedFile / InvokeLLM from IMPORT_FIELDS */
export function buildImportJsonSchema() {
  const properties = {};
  IMPORT_FIELDS.forEach(f => { properties[f.key] = { type: f.type || "string" }; });
  return { type: "object", properties };
}