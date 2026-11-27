import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Star, Loader2, CheckCircle2, Upload, X } from "lucide-react";

export default function ReviewCollector() {
  const { token } = useParams();
  const [req, setReq] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [mediaUrls, setMediaUrls] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    setDone(null); setRating(0); setHover(0); setText(""); setFiles([]); setMediaUrls([]);
    setLoading(true);
    (async () => {
      try {
        const res = await base44.functions.invoke("publicShare", { action: "review", token });
        const r = res?.data?.request || null;
        setReq(r);
        if (r && r.status && r.status !== "pending") {
          setDone("already");
        }
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [token]);

  const uploadFiles = async (fileList) => {
    const urls = [];
    for (const f of Array.from(fileList).slice(0, 3)) {
      try {
        const res = await base44.integrations.Core.UploadFile({ file: f });
        if (res && res.file_url) urls.push(res.file_url);
      } catch (e) { console.error("upload failed", e); }
    }
    return urls;
  };

  const submit = async () => {
    if (rating === 0 || submitting) return;
    setSubmitting(true);
    try {
      let urls = mediaUrls;
      if (files.length) urls = await uploadFiles(files);
      const isFive = rating >= 5;
      const res = await base44.functions.invoke("publicShare", {
        action: "review_submit",
        token,
        rating,
        text,
        media_urls: urls,
      });
      const outcome = res?.data?.outcome;
      setDone(outcome === "five" || isFive ? "five" : "internal");
    } catch (e) {
      console.error(e);
      setDone("error");
    }
    setSubmitting(false);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!req) return <div className="min-h-screen flex items-center justify-center text-center px-6"><div><p className="text-lg font-semibold">This review link isn't valid.</p><p className="text-muted-foreground text-sm mt-1">Please ask the business for a new link.</p></div></div>;
  if (done === "already") return <div className="min-h-screen flex items-center justify-center text-center px-6"><div><CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-3" /><p className="text-lg font-semibold">Thanks — we already received your feedback.</p></div></div>;

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted/30 px-6">
        <div className="max-w-md text-center bg-card border border-border rounded-2xl p-8 shadow-sm">
          <CheckCircle2 className="w-14 h-14 text-green-600 mx-auto mb-4" />
          <h1 className="text-2xl font-bold mb-2">Thank you! 🎉</h1>
          {done === "five"
            ? <p className="text-muted-foreground">Your 5-star review has been received and is being published to {req.platform === "google" ? "Google" : "the listing"}.</p>
            : <p className="text-muted-foreground">Thank you for your feedback. The business has been notified and will use it to improve.</p>}
        </div>
      </div>
    );
  }

  const business = req.listing_name || "our business";

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/30 flex items-center justify-center px-4 py-10">
      <div className="max-w-lg w-full bg-card border border-border rounded-2xl shadow-sm p-6 sm:p-8">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold">How was your experience with {business}?</h1>
          <p className="text-sm text-muted-foreground mt-1">Your rating takes just a moment.</p>
        </div>

        <div className="flex justify-center gap-2 mb-6">
          {[1, 2, 3, 4, 5].map(n => (
            <button
              key={n}
              type="button"
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setRating(n)}
              className="p-1"
            >
              <Star className={`w-10 h-10 transition-colors ${(hover || rating) >= n ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} />
            </button>
          ))}
        </div>

        {rating > 0 && rating < 5 && (
          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-lg p-3 text-xs text-amber-700 dark:text-amber-400 mb-4 text-center">
            We're sorry we didn't earn 5 stars. Share what went wrong and we'll make it right — this goes straight to the team.
          </div>
        )}
        {rating === 5 && (
          <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900 rounded-lg p-3 text-xs text-green-700 dark:text-green-400 mb-4 text-center">
            Awesome! Your review will be published to {req.platform === "google" ? "Google" : "the listing"} for others to see.
          </div>
        )}

        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Tell us about your experience..."
          rows={4}
          className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
        />

        <div className="mt-3">
          <label className="text-xs font-medium text-muted-foreground">Add photos (optional, up to 3)</label>
          <div className="mt-1.5 flex items-center gap-2">
            <label className="flex items-center gap-1.5 px-3 py-2 border border-dashed border-border rounded-lg cursor-pointer hover:bg-muted text-xs text-muted-foreground">
              <Upload className="w-3.5 h-3.5" /> Choose files
              <input type="file" accept="image/*" multiple className="hidden" onChange={e => setFiles(Array.from(e.target.files || []))} />
            </label>
            <span className="text-xs text-muted-foreground">{files.length} selected</span>
          </div>
          {files.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {files.map((f, i) => (
                <span key={i} className="text-[10px] bg-muted px-2 py-1 rounded flex items-center gap-1 max-w-[140px]">
                  <span className="truncate">{f.name}</span>
                  <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive"><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={submit}
          disabled={rating === 0 || submitting}
          className="w-full mt-5 py-2.5 bg-primary text-white rounded-lg text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          Submit {rating === 5 ? "Review" : "Feedback"}
        </button>
      </div>
    </div>
  );
}