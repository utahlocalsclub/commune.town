import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, useLocation, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import Layout from './components/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import { WorkspaceProvider } from '@/lib/WorkspaceContext';
import Dashboard from './pages/Dashboard';
import Landing from './pages/Landing';
import Decks from './pages/Decks';
import DeckEditor from './pages/DeckEditor';
import DeckAnalytics from './pages/DeckAnalytics';
import CRM from './pages/CRM';
import Automations from './pages/Automations';
import Analytics from './pages/Analytics';
import Referrals from './pages/Referrals';
import AICoach from './pages/AICoach';
import Settings from './pages/Settings';
import SuperAdmin from './pages/SuperAdmin';
import DeckViewer from './pages/DeckViewer';
import SharedDeckViewer from './pages/SharedDeckViewer';
import SlideLinks from './pages/SlideLinks';
import Kanban from './pages/Kanban';
import Accounts from './pages/Accounts';
import ClientAccount from './pages/ClientAccount';
import ContactsPage from './pages/Contacts';
import CalendarPage from './pages/CalendarPage';
import Activities from './pages/Activities';
import AIHub from './pages/AIHub';
import AITasks from './pages/AITasks';
import AdminPanel from './pages/AdminPanel';
import TierManagement from './pages/TierManagement';
import SiteAnalyticsPage from './pages/SiteAnalyticsPage';
import AddLead from './pages/AddLead';
import Account from './pages/Account';
import OpportunityDetail from './pages/OpportunityDetail';
import TodoList from './pages/TodoList';
import CallList from './pages/CallList';
import CallSession from './pages/CallSession';
import Groups from './pages/Groups';
import GroupDetail from './pages/GroupDetail';
import TeamPage from './pages/TeamPage';
import Pricing from './pages/Pricing';
import ThankYou from './pages/ThankYou';
import Legal from './pages/Legal';
import HubPage from './pages/HubPage';
import MediaLibrary from './pages/MediaLibrary';
import TrackingData from './pages/TrackingData';
import Taxes from './pages/Taxes';
import SocialMedia from './pages/SocialMedia';
import GoogleForms from './pages/GoogleForms';
import MetaAds from './pages/MetaAds';
import Documents from './pages/Documents';
import TeamChatPage from './pages/TeamChatPage';
import Listings from './pages/Listings';
import ReviewCollector from './pages/ReviewCollector';
import GoogleBusinessCallback from './pages/GoogleBusinessCallback';
import OAuthConsent from './pages/OAuthConsent';
import DiscordIntegration from './pages/DiscordIntegration';
import Today from './pages/Today';
import WeekPlanner from './pages/WeekPlanner';
import Profile from './pages/Profile';
import DeckPresent from './pages/DeckPresent';
import DeckRemote from './pages/DeckRemote';
import LandingPages from './pages/LandingPages';
import LandingPageEditor from './pages/LandingPageEditor';
import PublicLandingPage from './pages/PublicLandingPage';
import DashboardLive from './pages/DashboardLive';
import AddPhoto from './pages/AddPhoto';
import StackService from './pages/StackService';

const PUBLIC_ROUTE_PREFIXES = ["/thank-you", "/view/", "/s/", "/review/", "/legal", "/pricing", "/lp/", "/u/"];
const PUBLIC_EXACT_ROUTES = ["/", "/hub"];

const AuthenticatedApp = () => {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      {/* Auth routes — always accessible */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Public routes — no login required (landing, pricing, shared decks, etc.) */}
      <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Landing />} />
      <Route path="/pricing" element={isAuthenticated ? <Layout><Pricing /></Layout> : <Pricing />} />
      <Route path="/thank-you" element={<ThankYou />} />
      <Route path="/legal" element={<Legal />} />
      <Route path="/privacy" element={<Legal initialTab="privacy" />} />
      <Route path="/terms" element={<Legal initialTab="terms" />} />
      <Route path="/data-deletion" element={<Legal initialTab="data" />} />
      <Route path="/hub" element={<HubPage />} />
      <Route path="/view/:id" element={<DeckViewer />} />
      <Route path="/s/:token" element={<SharedDeckViewer />} />
      <Route path="/lp/:slug" element={<PublicLandingPage />} />
      <Route path="/u/:username/:slug" element={<PublicLandingPage />} />
      <Route path="/review/:token" element={<ReviewCollector />} />
      <Route path="/gbp-callback" element={<GoogleBusinessCallback />} />
      <Route path="/oauth/consent" element={<OAuthConsent />} />
      {/* Protected app routes — login required */}
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/decks" element={<Decks />} />
        <Route path="/decks/:id" element={<DeckEditor />} />
        <Route path="/decks/:id/analytics" element={<DeckAnalytics />} />
        <Route path="/crm" element={<CRM />} />
        <Route path="/automations" element={<Automations />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/referrals" element={<Referrals />} />
        <Route path="/ai-coach" element={<AICoach />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/super-admin" element={<SuperAdmin />} />
        <Route path="/slide-links" element={<SlideLinks />} />
        <Route path="/landing-pages" element={<LandingPages />} />
        <Route path="/landing-pages/:id" element={<LandingPageEditor />} />

        <Route path="/accounts" element={<Accounts />} />
        <Route path="/accounts/:id" element={<ClientAccount />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/groups" element={<Groups />} />
        <Route path="/groups/:groupId" element={<GroupDetail />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/activities" element={<Activities />} />
        <Route path="/email-templates" element={<Navigate to="/automations?tab=templates" replace />} />
        <Route path="/ai" element={<AIHub />} />
        <Route path="/workforce" element={<Navigate to="/ai" replace />} />
        <Route path="/ai-tasks" element={<AITasks />} />
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/admin/tiers" element={<TierManagement />} />
        <Route path="/admin/site-analytics" element={<SiteAnalyticsPage />} />
        <Route path="/add-lead" element={<AddLead />} />
        <Route path="/opportunity" element={<OpportunityDetail />} />
        <Route path="/todos" element={<TodoList />} />
        <Route path="/call-list" element={<CallList />} />
        <Route path="/call-session/:listId" element={<CallSession />} />
        <Route path="/kanban" element={<Kanban />} />
        <Route path="/team" element={<TeamPage />} />
        <Route path="/media-library" element={<MediaLibrary />} />
        <Route path="/tracking-data" element={<TrackingData />} />
        <Route path="/taxes" element={<Taxes />} />
        <Route path="/social" element={<SocialMedia />} />
        <Route path="/forms" element={<GoogleForms />} />
        <Route path="/meta-ads" element={<MetaAds />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/team-chat" element={<TeamChatPage />} />
        <Route path="/listings" element={<Listings />} />
        <Route path="/discord" element={<DiscordIntegration />} />
        <Route path="/stack/social" element={<StackService />} />
        <Route path="/stack/newsletters" element={<StackService />} />
        <Route path="/today" element={<Today />} />
        <Route path="/planner" element={<WeekPlanner />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/account" element={<Account />} />
        </Route>
        {/* Full-screen presentation + remote — no app sidebar/hub chrome */}
        <Route path="/add-photo" element={<AddPhoto />} />
        <Route path="/dashboard-live" element={<DashboardLive />} />
        <Route path="/present/:sessionId" element={<DeckPresent />} />
        <Route path="/remote/:sessionId" element={<DeckRemote />} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <WorkspaceProvider>
            <AuthenticatedApp />
          </WorkspaceProvider>
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App