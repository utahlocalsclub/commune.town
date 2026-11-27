import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  Presentation, Users, Zap, BarChart3, Bot, Phone, Mail, CalendarDays,
  Workflow, Star, Facebook, Check, ArrowRight, Sparkles, Lock,
  Building2, FileText, TrendingUp, Shield, MessageCircle, Target,
  DollarSign, Clock, Rocket, Gift, Users2, Globe, Smartphone, CheckCircle2
} from "lucide-react";
import { PLANS } from "@/lib/plans";

export default function Landing() {
  const { isAuthenticated } = useAuth();
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [waitlistName, setWaitlistName] = useState("");
  const [waitlistPlan, setWaitlistPlan] = useState("starter");
  const [waitlistStatus, setWaitlistStatus] = useState(null);
  const [waitlistLoading, setWaitlistLoading] = useState(false);

  const joinWaitlist = async (e) => {
    e.preventDefault();
    if (!waitlistEmail) return;
    setWaitlistLoading(true);
    try {
      await base44.entities.WaitingList.create({
        email: waitlistEmail,
        name: waitlistName,
        plan_interest: waitlistPlan,
        source: "landing_page",
        status: "waiting",
      });
      setWaitlistStatus("success");
      setWaitlistEmail("");
      setWaitlistName("");
    } catch (err) {
      setWaitlistStatus("error");
    } finally {
      setWaitlistLoading(false);
    }
  };

  const signIn = () => base44.auth.redirectToLogin(window.location.href);

  return (
    <div className="min-h-screen bg-background">
      {/* Nav bar */}
      <nav className="sticky top-0 z-50 bg-card/95 backdrop-blur-md border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="Commune.town" className="w-8 h-8 rounded-lg" />
            <span className="font-syne font-extrabold text-xl">Commune.town</span>
          </div>
          <div className="flex items-center gap-3">
            <a href="#features" className="text-sm text-muted-foreground hover:text-foreground hidden sm:block">Features</a>
            <a href="#pricing" className="text-sm text-muted-foreground hover:text-foreground hidden sm:block">Pricing</a>
            <Link to="/legal" className="text-sm text-muted-foreground hover:text-foreground hidden sm:block">Legal</Link>
            {isAuthenticated ? (
              <Link to="/dashboard" className="flex items-center gap-1.5 bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90">
                Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <button onClick={signIn} className="flex items-center gap-1.5 bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90">
                Sign In / Sign Up <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-purple-500/5 to-transparent" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-medium mb-6">
            <Rocket className="w-4 h-4" /> Alpha Tester Program — Limited Spots Available
          </div>
          <h1 className="font-syne font-extrabold text-4xl sm:text-5xl lg:text-6xl leading-tight mb-6">
            Enterprise Sales Tools.
            <br />
            <span className="text-primary">Small Business Prices.</span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-4">
            Dynamic slide decks, AI-powered CRM, social media management, automated follow-ups,
            and a digital AI workforce — all in one platform.
          </p>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto mb-8">
            Competitors charge <span className="line-through font-semibold text-foreground">$2,000+/month</span> per user.
            We're offering it starting at <span className="font-bold text-primary">$19/month</span> for Alpha Testers.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button onClick={signIn} className="flex items-center gap-2 bg-primary text-white px-8 py-3.5 rounded-xl text-base font-semibold hover:bg-primary/90 transition-all shadow-lg shadow-primary/20">
              Get Started Free <ArrowRight className="w-5 h-5" />
            </button>
            <a href="#pricing" className="flex items-center gap-2 border border-border bg-card px-8 py-3.5 rounded-xl text-base font-semibold hover:bg-muted transition-all">
              View Pricing
            </a>
          </div>
          <div className="flex items-center justify-center gap-6 mt-8 text-sm text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" /> No credit card required</span>
            <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" /> Free plan forever</span>
            <span className="flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-500" /> Cancel anytime</span>
          </div>
        </div>
      </section>

      {/* The Problem */}
      <section className="py-12 bg-muted/20 border-y border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="font-syne font-bold text-2xl sm:text-3xl mb-4">The Problem With Sales Software Today</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8">
            {[
              { icon: DollarSign, stat: "$2,000+", label: "per user / month", desc: "Enterprise CRM platforms like Salesforce + HubSpot + Outreach cost a fortune when combined." },
              { icon: Users2, stat: "5+ Tools", label: "you're paying for", desc: "Decks, CRM, email automation, social media, AI — each as a separate subscription." },
              { icon: Lock, stat: "Locked Out", label: "of automation", desc: "AI and automation features are reserved for the most expensive tiers." },
            ].map(({ icon: Icon, stat, label, desc }) => (
              <div key={label} className="bg-card rounded-xl border border-border p-5 text-left">
                <Icon className="w-8 h-8 text-destructive mb-3" />
                <p className="text-2xl font-syne font-bold">{stat}</p>
                <p className="text-sm font-medium text-muted-foreground mb-2">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 px-5 py-2.5 rounded-full text-sm font-medium">
            <CheckCircle2 className="w-4 h-4" /> Commune.town gives you ALL of this starting at $19/mo
          </div>
        </div>
      </section>

      {/* What is Commune.town */}
      <section className="py-16 sm:py-20 bg-card border-y border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="font-syne font-bold text-3xl sm:text-4xl text-center mb-4">What is Commune.town?</h2>
          <p className="text-center text-muted-foreground text-lg max-w-3xl mx-auto mb-12">
            Commune.town is a comprehensive business operating system that combines sales enablement,
            customer relationship management, and AI-powered automation into a single, unified platform —
            at a price any small business can afford.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { icon: Presentation, title: "Dynamic Slide Decks", desc: "Create personalized, trackable presentation decks that capture viewer info and sync follow-ups automatically. Every deck view becomes a lead." },
              { icon: Users, title: "Smart CRM & Pipeline", desc: "Manage contacts, accounts, and pipelines with activity tracking, call sessions, automated nurturing, and visual Kanban boards." },
              { icon: Bot, title: "AI Workforce", desc: "Deploy specialized AI employees that handle research, content creation, follow-ups, and admin tasks autonomously — your 24/7 digital team." },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="text-center p-6 rounded-2xl border border-border bg-background">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                  <Icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-syne font-bold text-lg mb-2">{title}</h3>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features grid */}
      <section id="features" className="py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="font-syne font-bold text-3xl sm:text-4xl text-center mb-4">Everything You Need to Grow</h2>
          <p className="text-center text-muted-foreground text-lg max-w-2xl mx-auto mb-12">
            One platform replaces 5+ separate tools — and costs less than any single one of them.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { icon: Presentation, title: "Dynamic Slide Decks", desc: "Create personalized, trackable decks that capture viewer info and auto-sync follow-ups." },
              { icon: Phone, title: "Call List & Sessions", desc: "Dial through contact lists with one-tap outcomes, session tracking, and auto-sync." },
              { icon: Mail, title: "Email Automation", desc: "Build multi-step email sequences with AI-generated content and smart reply handling." },
              { icon: CalendarDays, title: "Calendar Sync", desc: "Book meetings that sync to Google Calendar with conflict detection and outcomes." },
              { icon: Workflow, title: "Workflow Builder", desc: "Visual automation builder for deck views, form submits, pipeline changes, and more." },
              { icon: Star, title: "Listings & Reviews", desc: "Manage Google, Yelp, and Facebook listings. Collect and respond to reviews." },
              { icon: Facebook, title: "Social Media", desc: "Schedule and publish to Facebook, Instagram, and other platforms from one place." },
              { icon: BarChart3, title: "Analytics & Tracking", desc: "Track deck views, lead sources, sales metrics, and campaign performance." },
              { icon: MessageCircle, title: "Communication Hub", desc: "Unified inbox for email, text, and social messages with AI triage." },
              { icon: Bot, title: "AI Workforce", desc: "Specialized AI employees that handle research, content, follow-ups, and admin." },
              { icon: Target, title: "Sales Pipeline", desc: "Visual Kanban pipeline with drag-and-drop stages and opportunity tracking." },
              { icon: TrendingUp, title: "Lead Scoring & AI", desc: "AI-powered lead ranking, email triage, and smart follow-up suggestions." },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3 p-4 rounded-xl border border-border bg-card hover:shadow-md transition-shadow">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm mb-1">{title}</h3>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 sm:py-20 bg-card border-y border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <h2 className="font-syne font-bold text-3xl sm:text-4xl text-center mb-12">How It Works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            {[
              { step: "1", title: "Capture", desc: "Import contacts, create slide decks, share trackable links. Every viewer becomes a tracked lead automatically." },
              { step: "2", title: "Nurture", desc: "Automated follow-ups, call sessions, AI-generated emails, and workflow automations keep every lead warm." },
              { step: "3", title: "Close", desc: "Track pipeline stages, book meetings, deploy your AI workforce to close deals — then collect reviews." },
            ].map(({ step, title, desc }) => (
              <div key={step} className="text-center">
                <div className="w-12 h-12 rounded-full bg-primary text-white font-syne font-bold text-xl flex items-center justify-center mx-auto mb-4">{step}</div>
                <h3 className="font-syne font-bold text-lg mb-2">{title}</h3>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-medium mb-4">
              <Gift className="w-4 h-4" /> Alpha Tester Pricing — Save Up to 90%
            </div>
            <h2 className="font-syne font-bold text-3xl sm:text-4xl mb-4">Simple, Transparent Pricing</h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Start free. Upgrade when you're ready. Every paid plan includes referral commissions —
              refer enough people and your plan pays for itself.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {PLANS.map((plan) => (
              <div key={plan.key} className={`relative rounded-2xl border-2 ${plan.color} bg-card p-5 flex flex-col ${plan.badge ? "ring-2 ring-primary/30" : ""}`}>
                {plan.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-white text-[10px] font-bold px-3 py-1 rounded-full whitespace-nowrap">
                    {plan.badge}
                  </div>
                )}
                <div className="text-center mb-4">
                  <span className="text-3xl mb-2 block">{plan.icon}</span>
                  <h3 className="font-syne font-bold text-lg">{plan.name}</h3>
                  <div className="mt-2">
                    <span className="text-3xl font-syne font-extrabold">${plan.monthlyPrice}</span>
                    <span className="text-sm text-muted-foreground">/mo</span>
                  </div>
                </div>
                <ul className="space-y-2 flex-1 mb-4">
                  {plan.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs">
                      <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {plan.monthlyPrice === 0 ? (
                  <button onClick={signIn} className="w-full py-2.5 border border-border rounded-lg text-sm font-semibold hover:bg-muted transition-all">
                    {plan.cta}
                  </button>
                ) : (
                  <Link to={`/pricing?plan=${plan.key}`} className="w-full py-2.5 bg-primary text-white rounded-lg text-sm font-semibold hover:bg-primary/90 transition-all text-center">
                    {plan.cta}
                  </Link>
                )}
              </div>
            ))}
          </div>

          <p className="text-center text-sm text-muted-foreground mt-8">
            All plans include a 14-day money-back guarantee. No contracts, cancel anytime.
          </p>
        </div>
      </section>

      {/* Referral Program */}
      <section className="py-16 sm:py-20 bg-gradient-to-br from-primary/5 to-purple-500/5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-medium mb-4">
            <Gift className="w-4 h-4" /> Earn While You Grow
          </div>
          <h2 className="font-syne font-bold text-3xl sm:text-4xl mb-4">Referral Commissions That Pay Your Plan</h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto mb-10">
            Refer other businesses to Commune.town and earn monthly commissions for as long as they stay subscribed.
            Hit $100 in earnings and get paid out.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { plan: "Bronze", pct: "19%", color: "from-amber-400 to-amber-600" },
              { plan: "Silver", pct: "30%", color: "from-slate-400 to-slate-600" },
              { plan: "Gold", pct: "50%", color: "from-yellow-400 to-yellow-600" },
              { plan: "Team", pct: "50%", color: "from-primary to-purple-500" },
            ].map((r) => (
              <div key={r.plan} className="bg-card rounded-xl border border-border p-5 text-center">
                <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${r.color} flex items-center justify-center mx-auto mb-3`}>
                  <DollarSign className="w-7 h-7 text-white" />
                </div>
                <p className="text-3xl font-syne font-bold">{r.pct}</p>
                <p className="text-sm text-muted-foreground">{r.plan} Plan</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-6 max-w-xl mx-auto">
            Example: On the Gold plan ($99/mo), refer 2 people on Gold and you earn $99/mo in commissions — your plan is free.
            Refer more and you profit.
          </p>
        </div>
      </section>

      {/* Alpha Tester Waitlist */}
      <section className="py-16 sm:py-20 bg-card border-y border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <div className="inline-flex items-center gap-2 bg-purple-500/10 text-purple-600 dark:text-purple-400 px-4 py-1.5 rounded-full text-sm font-medium mb-4">
            <Sparkles className="w-4 h-4" /> Limited Alpha Tester Spots
          </div>
          <h2 className="font-syne font-bold text-3xl sm:text-4xl mb-4">Join the Alpha Tester Program</h2>
          <div className="inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 px-4 py-1.5 rounded-full text-sm font-semibold mb-5">
            <Gift className="w-4 h-4" /> 50% Off Any Plan — Grandfathered For Life
          </div>
          <p className="text-muted-foreground text-lg mb-8">
            We're accepting a limited number of Alpha Testers to use the full product <span className="font-semibold text-foreground">for free</span> during our Alpha phase.
            Test everything, give feedback, and lock in <span className="font-semibold text-primary">grandfathered pricing at 50% off any plan</span> when we launch —
            yours to keep for as long as you stay subscribed. Spots are limited, so join the waitlist today.
          </p>

          {waitlistStatus === "success" ? (
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-8 text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h3 className="font-syne font-bold text-xl mb-2">You're on the list!</h3>
              <p className="text-muted-foreground text-sm">We'll reach out when your Alpha spot opens up. Check your email for confirmation.</p>
            </div>
          ) : (
            <form onSubmit={joinWaitlist} className="bg-background rounded-2xl border border-border p-6 text-left max-w-lg mx-auto">
              <div className="space-y-3">
                <input
                  type="email"
                  required
                  value={waitlistEmail}
                  onChange={(e) => setWaitlistEmail(e.target.value)}
                  placeholder="Your email address"
                  className="w-full px-4 py-3 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <input
                  type="text"
                  value={waitlistName}
                  onChange={(e) => setWaitlistName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="w-full px-4 py-3 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <select
                  value={waitlistPlan}
                  onChange={(e) => setWaitlistPlan(e.target.value)}
                  className="w-full px-4 py-3 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="starter">Interested in Bronze ($19/mo)</option>
                  <option value="pro">Interested in Silver ($49/mo)</option>
                  <option value="unlimited">Interested in Gold ($99/mo)</option>
                  <option value="team">Interested in Team ($499/mo)</option>
                </select>
                {waitlistStatus === "error" && (
                  <p className="text-xs text-destructive">Something went wrong. Please try again or sign up directly.</p>
                )}
                <button
                  type="submit"
                  disabled={waitlistLoading}
                  className="w-full flex items-center justify-center gap-2 bg-primary text-white px-6 py-3 rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50"
                >
                  {waitlistLoading ? "Joining..." : <>Join the Waitlist <ArrowRight className="w-4 h-4" /></>}
                </button>
                <p className="text-[10px] text-muted-foreground text-center">
                  By joining, you agree to receive emails about Commune.town. Unsubscribe anytime.
                </p>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Comparison */}
      <section className="py-16 sm:py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <h2 className="font-syne font-bold text-3xl sm:text-4xl text-center mb-12">How We Compare</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-border">
                  <th className="text-left py-3 px-2 font-semibold text-muted-foreground">Feature</th>
                  <th className="text-center py-3 px-2 font-bold text-primary">Commune.town</th>
                  <th className="text-center py-3 px-2 font-medium text-muted-foreground">Salesforce + HubSpot + Outreach</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { feature: "Starting Price", us: "$19/mo", them: "$2,000+/mo" },
                  { feature: "Slide Decks", us: "✓ Included", them: "$50+/mo extra" },
                  { feature: "AI Workforce", us: "✓ Included", them: "$100+/mo extra" },
                  { feature: "Email Automation", us: "✓ Included", them: "✓ Included" },
                  { feature: "Social Media", us: "✓ Included", them: "✗ Separate tool" },
                  { feature: "Call List", us: "✓ Included", them: "$75+/mo extra" },
                  { feature: "Referral Commissions", us: "Up to 50%", them: "✗ None" },
                  { feature: "Setup Time", us: "5 minutes", them: "Weeks of onboarding" },
                ].map((row, i) => (
                  <tr key={i} className="border-b border-border">
                    <td className="py-3 px-2 text-muted-foreground">{row.feature}</td>
                    <td className="py-3 px-2 text-center font-semibold text-emerald-600 dark:text-emerald-400">{row.us}</td>
                    <td className="py-3 px-2 text-center text-muted-foreground">{row.them}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16 sm:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <div className="bg-gradient-to-br from-primary to-purple-500/70 rounded-3xl p-8 sm:p-12 text-white">
            <h2 className="font-syne font-bold text-3xl sm:text-4xl mb-4">Ready to Transform Your Sales?</h2>
            <p className="text-white/80 text-lg mb-8 max-w-2xl mx-auto">
              Join Commune.town today. Start free, upgrade when you're ready, and earn commissions by referring others.
              This is your chance to get enterprise tools at small business prices.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button onClick={signIn} className="inline-flex items-center gap-2 bg-white text-primary px-8 py-3.5 rounded-xl text-base font-semibold hover:bg-white/90 transition-all">
                Get Started Free <ArrowRight className="w-5 h-5" />
              </button>
              <a href="#pricing" className="inline-flex items-center gap-2 border border-white/30 text-white px-8 py-3.5 rounded-xl text-base font-semibold hover:bg-white/10 transition-all">
                View Plans
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 border-t border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2">
              <img src="/logo.svg" alt="Commune.town" className="w-6 h-6 rounded" />
              <span className="font-syne font-bold text-sm">Commune.town</span>
            </div>
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <a href="#features" className="hover:text-foreground">Features</a>
              <a href="#pricing" className="hover:text-foreground">Pricing</a>
              <Link to="/legal" className="hover:text-foreground">Privacy Policy</Link>
              <Link to="/legal?tab=terms" className="hover:text-foreground">Terms of Service</Link>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-6 border-t border-border">
            <p className="text-xs text-muted-foreground">© 2026 Commune.town — All-in-one sales enablement for small businesses.</p>
            <p className="text-xs text-muted-foreground">Enterprise tools. Small business prices.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}