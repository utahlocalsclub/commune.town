import { Building2, User, X, Film } from "lucide-react";

// The whole profile photo is one button: clicking it opens the contact's
// media box (profile photo, logo, cover photo, promo video, other media).
export default function ContactPhotoButton({ photoUrl, isCompany, name, mediaCount = 0, onOpen, onDelete }) {
  return (
    <div className="relative w-24 h-24 sm:w-40 sm:h-40 flex-shrink-0">
      <button type="button" onClick={onOpen} title="Open media"
        className="group w-full h-full rounded-xl bg-muted border border-border flex items-center justify-center text-muted-foreground overflow-hidden relative hover:border-primary">
        {photoUrl ? <img src={photoUrl} alt={name} className="w-full h-full object-cover" /> : isCompany ? <Building2 className="w-10 h-10 sm:w-12 sm:h-12" /> : <User className="w-10 h-10 sm:w-12 sm:h-12" />}
        <span className="absolute inset-0 bg-black/50 text-white text-xs font-medium flex flex-col items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <Film className="w-5 h-5" /> Media{mediaCount ? ` (${mediaCount})` : ""}
        </span>
      </button>
      {photoUrl && onDelete && (
        <button type="button" onClick={onDelete} title="Remove photo" className="absolute top-1 right-1 p-0.5 bg-destructive text-white rounded-full"><X className="w-2.5 h-2.5" /></button>
      )}
    </div>
  );
}