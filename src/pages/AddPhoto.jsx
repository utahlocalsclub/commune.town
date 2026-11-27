import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, Image as ImageIcon, Sparkles } from "lucide-react";
import PhotoImportModal from "@/components/PhotoImportModal";

/**
 * AddPhoto — the phone's fast lane for getting a photo into Contacts.
 * Take a picture (or pick from the camera roll) and the scanning/duplicate
 * handling in PhotoImportModal reads every detail off it and files it away.
 */
export default function AddPhoto() {
  const navigate = useNavigate();
  const [files, setFiles] = useState(null);

  const pick = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    if (picked.length) setFiles(picked);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex flex-col">
      <div className="sticky top-0 z-10 bg-card/90 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate("/contacts")} className="p-2 border border-border rounded-lg hover:bg-muted" title="Back to contacts">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-base font-syne font-bold leading-tight">Add Photo</h1>
          <p className="text-[11px] text-muted-foreground">Photo → new contact, automatically</p>
        </div>
      </div>

      <div className="flex-1 p-4 max-w-xl w-full mx-auto space-y-3">
        <div className="bg-card border border-border rounded-2xl p-4">
          <p className="text-sm font-medium mb-1 flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-primary" /> Point at a business card, truck, sign, menu or storefront</p>
          <p className="text-xs text-muted-foreground">
            We read the business name, phone, email, website and address off the photo, then look them up online for their category, rating, hours and socials — and save it all to Contacts.
          </p>
        </div>

        <label className="flex items-center gap-3 p-4 bg-primary text-white rounded-2xl cursor-pointer hover:bg-primary/90 transition-colors">
          <Camera className="w-7 h-7 flex-shrink-0" />
          <span className="flex-1">
            <span className="block text-base font-bold leading-tight">Take a Photo</span>
            <span className="block text-[11px] opacity-90">Opens the camera</span>
          </span>
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
        </label>

        <label className="flex items-center gap-3 p-4 bg-card border-2 border-border rounded-2xl cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors">
          <ImageIcon className="w-7 h-7 text-primary flex-shrink-0" />
          <span className="flex-1">
            <span className="block text-base font-bold leading-tight">Choose from Library</span>
            <span className="block text-[11px] text-muted-foreground">Pick one or many photos already on your phone</span>
          </span>
          <input type="file" accept="image/*" multiple className="hidden" onChange={pick} />
        </label>

        <p className="text-[11px] text-muted-foreground text-center px-2">
          Tip: add this page to your phone's home screen for one-tap access.
        </p>
      </div>

      {files && (
        <PhotoImportModal
          initialFiles={files}
          onImported={() => navigate("/contacts")}
          onClose={() => setFiles(null)}
        />
      )}
    </div>
  );
}