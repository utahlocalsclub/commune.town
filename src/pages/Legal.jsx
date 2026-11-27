import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Shield, FileText, Trash2 } from "lucide-react";

export default function Legal({ initialTab }) {
  const [params, setParams] = useSearchParams();
  const q = params.get("tab");
  const tab = ["privacy", "terms", "data"].includes(q) ? q : (initialTab || "privacy");

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="flex items-center gap-2 mb-6">
          <Link to="/" className="text-sm text-primary hover:underline">← Back to app</Link>
        </div>

        <h1 className="text-3xl font-syne font-bold mb-2">Legal</h1>
        <p className="text-muted-foreground mb-6">Last updated: August 4, 2026</p>

        <div className="flex gap-1 bg-muted rounded-xl p-1 w-fit mb-8">
          <button onClick={() => setParams({ tab: "privacy" })} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium ${tab === "privacy" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>
            <Shield className="w-4 h-4" /> Privacy Policy
          </button>
          <button onClick={() => setParams({ tab: "terms" })} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium ${tab === "terms" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>
            <FileText className="w-4 h-4" /> Terms of Service
          </button>
          <button onClick={() => setParams({ tab: "data" })} className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium ${tab === "data" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>
            <Trash2 className="w-4 h-4" /> Data
          </button>
        </div>

        {tab === "privacy" ? <PrivacyPolicy /> : tab === "data" ? <DataDeletion /> : <TermsOfService />}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="mb-6">
      <h2 className="text-lg font-semibold mb-2">{title}</h2>
      <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
    </section>
  );
}

function PrivacyPolicy() {
  return (
    <div className="prose prose-sm max-w-none text-foreground">
      <Section title="1. Introduction">
        <p>This Privacy Policy explains how Commune.town ("we," "us," or "the Service") collects, uses, and protects your information when you use our sales-enablement platform. By using the Service, you agree to the practices described here.</p>
      </Section>
      <Section title="2. Information We Collect">
        <p><strong>Account information:</strong> name, email address, and role when you register or are invited.</p>
        <p><strong>Business data you enter:</strong> contacts, companies, opportunities, call lists, tasks, calendar events, emails, and media you upload or import.</p>
        <p><strong>Usage data:</strong> pages visited, features used, and device/browser information, used to improve the Service.</p>
      </Section>
      <Section title="3. How We Use Your Information">
        <p>We use your data to provide and improve the Service, to power features like CRM, scheduling, automations, and AI assistance, to communicate with you about your account, and to keep the Service secure.</p>
      </Section>
      <Section title="4. AI Features">
        <p>When you use AI agents, the prompts and documents you provide may be sent to our AI providers to generate responses. We do not use your data to train third-party models. Conversations and training files you save are stored with your account.</p>
      </Section>
      <Section title="5. Integrations">
        <p>The Service may connect to third-party accounts you authorize (e.g., Google, Gmail, Meta). These connections use OAuth and your credentials are never stored by us. Data accessed through integrations is governed by those providers' policies as well as this one.</p>
      </Section>
      <Section title="6. Data Sharing">
        <p>We do not sell your data. We share it only with service providers that help run the platform (hosting, AI, email delivery) under confidentiality obligations, or when required by law.</p>
      </Section>
      <Section title="7. Data Retention & Deletion">
        <p>Your data is kept while your account is active. You can delete individual records at any time. Deleting your account removes your personal data within 30 days, except where retention is legally required.</p>
      </Section>
      <Section title="8. Security">
        <p>We use row-level access controls, encryption in transit, and secure authentication. No method is perfectly secure, but we work to protect your data.</p>
      </Section>
      <Section title="9. Your Rights">
        <p>You can access, correct, or delete your personal data. To request deletion of your data, follow our <Link to="/data-deletion" className="text-primary hover:underline">Data Deletion Instructions</Link>, or contact us using the details on that page.</p>
      </Section>
      <Section title="10. Contact">
        <p>For privacy questions, contact Base44 support through the in-app help.</p>
      </Section>
    </div>
  );
}

function DataDeletion() {
  return (
    <div className="prose prose-sm max-w-none text-foreground">
      <Section title="1. Overview">
        <p>This page explains how you can request the deletion of your personal data from Commune.town, including any data we may have received through your connection to Facebook or Instagram. You do not need a Facebook account to request deletion — the options below are available to everyone.</p>
      </Section>
      <Section title="2. What data we hold">
        <p>Depending on how you use the Service, we may hold: your account information (name, email, role), the business data you enter or import (contacts, notes, tasks, calendar events, emails, media), and limited data obtained through integrations you authorize (for example, your Facebook Page or Instagram business profile details).</p>
      </Section>
      <Section title="3. How to request deletion">
        <p><strong>In the app:</strong> you can delete individual records (contacts, notes, tasks, etc.) at any time. Deleting your account removes your personal data within 30 days.</p>
        <p><strong>By email:</strong> send a request to <strong>owner@example.com</strong> with the subject line "Data Deletion Request", from the email address on your account (or include it in the message). We will reply with a confirmation number you can use to check the status of your request at any time.</p>
        <p><strong>Facebook / Instagram users:</strong> you can also remove the Commune.town app from your Facebook settings (Settings &amp; Privacy → Settings → Apps and Websites), then send us a deletion request so we remove any data we obtained through that connection.</p>
      </Section>
      <Section title="4. What happens next">
        <p>We confirm receipt of your request within 3 business days and complete verified deletion requests within 30 days. You will receive a confirmation when your data has been deleted. We may retain limited records where required by law (for example, billing records), and we will tell you if any part of your request is refused and why.</p>
      </Section>
      <Section title="5. Checking the status of a request">
        <p>To check the status of a deletion request, reply to your confirmation email or contact us at owner@example.com with your confirmation number.</p>
      </Section>
    </div>
  );
}

function TermsOfService() {
  return (
    <div className="prose prose-sm max-w-none text-foreground">
      <Section title="1. Acceptance of Terms">
        <p>By creating an account or using Commune.town, you agree to these Terms of Service. If you do not agree, do not use the Service.</p>
      </Section>
      <Section title="2. Your Account">
        <p>You are responsible for keeping your credentials secure and for all activity under your account. You must be at least 18 years old. Inviting users is limited to admins per your team's settings.</p>
      </Section>
      <Section title="3. Acceptable Use">
        <p>You agree not to misuse the Service, including uploading unlawful content, harassing others, attempting to breach security, or using the Service to send spam. Contacts and communications you import must be done in compliance with applicable laws and consent rules.</p>
      </Section>
      <Section title="4. Subscriptions & Billing">
        <p>Paid plans are billed through our payment provider. Charges are non-refundable except where required by law. You can cancel at any time; access continues until the end of the current billing period.</p>
      </Section>
      <Section title="5. AI-Generated Content">
        <p>AI features generate content based on your inputs. You are responsible for reviewing AI output before relying on or sending it. We do not guarantee the accuracy of AI-generated content.</p>
      </Section>
      <Section title="6. Intellectual Property">
        <p>The Service and its software are owned by us and our licensors. You retain ownership of the data you upload and grant us a limited license to process it to provide the Service.</p>
      </Section>
      <Section title="7. Termination">
        <p>You can stop using the Service at any time. We can suspend or terminate accounts that violate these Terms or for any reason with notice.</p>
      </Section>
      <Section title="8. Disclaimers">
        <p>The Service is provided "as is" without warranties of any kind. We do not guarantee uninterrupted or error-free service.</p>
      </Section>
      <Section title="9. Limitation of Liability">
        <p>To the extent permitted by law, our liability is limited to the amount you paid in the past 12 months.</p>
      </Section>
      <Section title="10. Changes">
        <p>We may update these Terms. Continued use after changes means you accept the updated Terms.</p>
      </Section>
      <Section title="11. Contact">
        <p>For questions about these Terms, contact Base44 support through the in-app help.</p>
      </Section>
    </div>
  );
}