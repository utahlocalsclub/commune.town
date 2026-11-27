import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Plus, Presentation, Search, Lock, Folder } from "lucide-react";
import CreateSlideLinkModal from "../components/CreateSlideLinkModal";
import DeckLinksModal from "../components/decks/DeckLinksModal";
import DeckCard from "../components/decks/DeckCard";

const PLAN_LIMITS = { free: 1, starter: 5, pro: 20, unlimited: Infinity, team: Infinity };
const PLAN_DISPLAY = { free: "Free", starter: "Bronze", pro: "Silver", unlimited: "Gold", team: "Team" };

export default function Decks() {
  const { user } = useAuth();
  const ws = useWorkspaceEntities();
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sendDeckId, setSendDeckId] = useState(null);
  const [linksDeck, setLinksDeck] = useState(null);

  const planLimit = PLAN_LIMITS[user?.plan || "free"];
  const canCreate = decks.length < planLimit;

  useEffect(() => {
    ws.list("Deck", "-updated_date", 200).then(d => {
      setDecks(d);
      setLoading(false);
    });
  }, [ws.isTeamMode]);

  const handleDelete = async (id) => {
    if (!confirm("Delete this deck? This cannot be undone.")) return;
    await ws.delete("Deck", id);
    setDecks(d => d.filter(x => x.id !== id));
  };

  const handleDuplicate = async (deck) => {
    const newDeck = await ws.create("Deck", {
      ...deck, id: undefined, title: `${deck.title} (Copy)`, status: "draft", total_views: 0, total_leads: 0
    });
    setDecks(d => [newDeck, ...d]);
  };

  const filtered = decks.filter(d => {
    const matchesSearch = d.title?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || d.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const statusCounts = {
    all: decks.length,
    draft: decks.filter(d => d.status === "draft").length,
    active: decks.filter(d => d.status === "active").length,
    archived: decks.filter(d => d.status === "archived").length,
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-syne font-bold">My Decks</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {decks.length} / {planLimit === Infinity ? "∞" : planLimit} decks used
          </p>
        </div>
        {canCreate ? (
          <Link
            to="/decks/new"
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 self-start"
          >
            <Plus className="w-4 h-4" />
            Create Deck
          </Link>
        ) : (
          <Link
            to="/settings"
            className="flex items-center gap-2 bg-muted text-foreground px-4 py-2.5 rounded-xl font-medium border border-border self-start"
          >
            <Lock className="w-4 h-4" />
            Upgrade to create more
          </Link>
        )}
      </div>

      {/* Search + filter tabs */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search decks..."
            className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <div className="flex gap-1 bg-muted rounded-xl p-1">
          {["all", "draft", "active", "archived"].map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${statusFilter === s ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {s} {statusCounts[s] > 0 && `(${statusCounts[s]})`}
            </button>
          ))}
        </div>
      </div>

      {/* Deck grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1,2,3,4,5,6].map(i => <div key={i} className="h-48 bg-muted rounded-xl animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
            {search ? <Search className="w-8 h-8 text-primary" /> : <Presentation className="w-8 h-8 text-primary" />}
          </div>
          <h2 className="font-syne font-bold text-xl mb-2">{search ? "No matching decks" : "No decks yet"}</h2>
          <p className="text-muted-foreground text-sm mb-5 max-w-sm mx-auto">
            {search ? "Try a different search term." : "Create your first deck and start sharing your story."}
          </p>
          {!search && (
            <Link
              to="/decks/new"
              className="inline-flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all"
            >
              <Plus className="w-4 h-4" />
              Create your first deck
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(deck => (
            <DeckCard
              key={deck.id}
              deck={deck}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
              onSend={setSendDeckId}
              onLinks={setLinksDeck}
            />
          ))}
        </div>
      )}

      {sendDeckId && (
        <CreateSlideLinkModal
          preselectedDeckId={sendDeckId}
          onClose={() => setSendDeckId(null)}
          onCreated={() => setSendDeckId(null)}
        />
      )}

      {linksDeck && (
        <DeckLinksModal
          deckId={linksDeck.id}
          deckTitle={linksDeck.title}
          onClose={() => setLinksDeck(null)}
          onSend={(id) => { setLinksDeck(null); setSendDeckId(id); }}
        />
      )}
    </div>
  );
}