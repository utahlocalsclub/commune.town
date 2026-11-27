// Medical-content screen for social drafts.
//
// RULE
// - Any hit below sets medical_flag and review_required. A human must approve
//   that draft before it can be published, scheduled, or auto-posted.
// - WELLNESS_TERMS are deliberately not medical. Sleep, exercise, nutrition
//   habits, and similar lifestyle words pass on their own.
// - Wellness never clears a flag. If the same caption also has a treatment,
//   drug, symptom, diagnosis, dose, clinician, or body-function claim, the
//   medical hit wins.
// - Matching is conservative on purpose. A false positive waits for a person.
//   A false negative can publish. When in doubt, add a term here.
// - Edit only this file. Labels are what the Today queue shows. `term` is
//   folded (lowercase, punctuation turned into spaces) before it is compared.
//   "GLP-1" matches "glp1" and "glp 1".
//
// Do not add a term that should be allowed to post unattended.

// Lifestyle / educational words that are allowed to pass when nothing in the
// medical lists hits. This array is the documentation of that exception and
// is checked by the classifier test. It does not grant a pass by itself.
export const WELLNESS_TERMS = [
  "sleep",
  "exercise",
  "workout",
  "workouts",
  "nutrition",
  "hydration",
  "walking",
  "walk",
  "mindfulness",
  "routine",
  "habits",
  "habit",
  "fitness",
  "wellness",
  "lifestyle",
  "stretching",
  "stretch",
  "vegetables",
  "vegetable",
  "meals",
  "meal",
  "water",
  "gym",
  "gyms",
  "morning",
  "movement",
  "community",
  "newsletter",
];

// Drugs, brands, generics, peptides, hormones. One entry per name.
export const DRUG_TERMS = [
  { label: "testosterone", term: "testosterone" },
  { label: "TRT", term: "trt" },
  { label: "low T", term: "low t" },
  { label: "GLP-1", term: "glp-1" },
  { label: "GLP-1", term: "glp1" },
  { label: "semaglutide", term: "semaglutide" },
  { label: "tirzepatide", term: "tirzepatide" },
  { label: "Ozempic", term: "ozempic" },
  { label: "Wegovy", term: "wegovy" },
  { label: "Mounjaro", term: "mounjaro" },
  { label: "Zepbound", term: "zepbound" },
  { label: "Saxenda", term: "saxenda" },
  { label: "Rybelsus", term: "rybelsus" },
  { label: "Trimix", term: "trimix" },
  { label: "PT-141", term: "pt-141" },
  { label: "PT-141", term: "pt141" },
  { label: "bremelanotide", term: "bremelanotide" },
  { label: "sermorelin", term: "sermorelin" },
  { label: "ipamorelin", term: "ipamorelin" },
  { label: "tesamorelin", term: "tesamorelin" },
  { label: "BPC-157", term: "bpc-157" },
  { label: "BPC-157", term: "bpc157" },
  { label: "CJC-1295", term: "cjc-1295" },
  { label: "CJC-1295", term: "cjc1295" },
  { label: "TB-500", term: "tb-500" },
  { label: "TB-500", term: "tb500" },
  { label: "peptides", term: "peptide" },
  { label: "peptides", term: "peptides" },
  { label: "NAD+", term: "nad+" },
  { label: "NAD+", term: "nad plus" },
  { label: "NAD+", term: "nad iv" },
  { label: "sildenafil", term: "sildenafil" },
  { label: "tadalafil", term: "tadalafil" },
  { label: "Viagra", term: "viagra" },
  { label: "Cialis", term: "cialis" },
  { label: "Levitra", term: "levitra" },
  { label: "HGH", term: "hgh" },
  { label: "HCG", term: "hcg" },
  { label: "clomiphene", term: "clomiphene" },
  { label: "Clomid", term: "clomid" },
  { label: "enclomiphene", term: "enclomiphene" },
  { label: "anastrozole", term: "anastrozole" },
  { label: "finasteride", term: "finasteride" },
  { label: "minoxidil", term: "minoxidil" },
  { label: "metformin", term: "metformin" },
  { label: "insulin", term: "insulin" },
  { label: "cypionate", term: "cypionate" },
  { label: "enanthate", term: "enanthate" },
  { label: "AndroGel", term: "androgel" },
  { label: "gonadotropin", term: "gonadotropin" },
];

// Treatments, dosing, prescriptions, visits, body-function claims.
export const TREATMENT_TERMS = [
  { label: "treatment", term: "treatment" },
  { label: "treatment", term: "treatments" },
  { label: "therapy", term: "therapy" },
  { label: "hormone", term: "hormone" },
  { label: "hormone", term: "hormones" },
  { label: "hormone", term: "hormonal" },
  { label: "hormone replacement", term: "hormone replacement" },
  { label: "HRT", term: "hrt" },
  { label: "injection", term: "injection" },
  { label: "injection", term: "injections" },
  { label: "injectable", term: "injectable" },
  { label: "prescription", term: "prescription" },
  { label: "prescription", term: "prescriptions" },
  { label: "prescription", term: "prescribed" },
  { label: "prescription", term: "prescribe" },
  { label: "dosing", term: "dosage" },
  { label: "dosing", term: "dosing" },
  { label: "dosing", term: "doses" },
  { label: "Rx", term: "rx" },
  { label: "telehealth", term: "telehealth" },
  { label: "telehealth", term: "tele health" },
  { label: "clinician", term: "clinician" },
  { label: "clinician", term: "clinicians" },
  { label: "physician", term: "physician" },
  { label: "physician", term: "physicians" },
  { label: "doctor", term: "doctor" },
  { label: "doctor", term: "doctors" },
  { label: "nurse practitioner", term: "nurse practitioner" },
  { label: "medical clinic", term: "medical clinic" },
  { label: "hormone clinic", term: "hormone clinic" },
  { label: "hormone panel", term: "hormone panel" },
  { label: "medical weight loss", term: "medical weight loss" },
  { label: "side effect", term: "side effect" },
  { label: "side effect", term: "side effects" },
  { label: "clinically proven", term: "clinically proven" },
  { label: "libido", term: "libido" },
  { label: "erectile", term: "erectile" },
  { label: "impotence", term: "impotence" },
];

// Symptoms, diagnoses, and condition words.
export const CONDITION_TERMS = [
  { label: "symptom", term: "symptom" },
  { label: "symptom", term: "symptoms" },
  { label: "diagnosis", term: "diagnosis" },
  { label: "diagnosis", term: "diagnosed" },
  { label: "diagnosis", term: "diagnostic" },
  { label: "disease", term: "disease" },
  { label: "disorder", term: "disorder" },
  { label: "syndrome", term: "syndrome" },
  { label: "diabetes", term: "diabetes" },
  { label: "diabetes", term: "diabetic" },
  { label: "prediabetes", term: "prediabetes" },
  { label: "obesity", term: "obesity" },
  { label: "cancer", term: "cancer" },
  { label: "tumor", term: "tumor" },
  { label: "hypertension", term: "hypertension" },
  { label: "blood pressure", term: "blood pressure" },
  { label: "cholesterol", term: "cholesterol" },
  { label: "thyroid", term: "thyroid" },
  { label: "hypogonadism", term: "hypogonadism" },
  { label: "andropause", term: "andropause" },
  { label: "infertility", term: "infertility" },
  { label: "PCOS", term: "pcos" },
  { label: "arthritis", term: "arthritis" },
  { label: "asthma", term: "asthma" },
  { label: "infection", term: "infection" },
  { label: "depression", term: "depression" },
  { label: "anxiety", term: "anxiety" },
  { label: "A1C", term: "a1c" },
];

export const MEDICAL_TERMS = [
  ...DRUG_TERMS,
  ...TREATMENT_TERMS,
  ...CONDITION_TERMS,
];

// Patterns that are not a single folded phrase.
// source "raw" runs on the original caption (ED must stay uppercase so
// "education", "edited", and the name "Ted" do not match).
// source "loose" runs on the caption with HTML stripped, still mixed case.
export const MEDICAL_REGEX = [
  {
    label: "ED",
    source: "raw",
    re: /(?:^|[^A-Za-z0-9])ED(?:[^A-Za-z0-9]|$)/,
  },
  {
    label: "dosing amount",
    source: "loose",
    re: /\b\d+(?:\.\d+)?\s*(?:mg|mcg|iu)\b/i,
  },
  {
    label: "GLP-1",
    source: "loose",
    re: /\bglp\s*-?\s*1\b/i,
  },
  {
    label: "PT-141",
    source: "loose",
    re: /\bpt\s*-?\s*141\b/i,
  },
  {
    label: "NAD+",
    source: "loose",
    re: /\bnad\s*\+|\bnad\s+plus\b/i,
  },
];
