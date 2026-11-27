import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";

export default function OpportunityDetail() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const oppId = urlParams.get("id");
  const contactIdParam = urlParams.get("contact_id");

  useEffect(() => {
    if (contactIdParam) {
      navigate(`/add-lead?id=${contactIdParam}${oppId ? `&opp=${oppId}` : ""}`, { replace: true });
      return;
    }
    if (oppId) {
      base44.entities.Opportunity.filter({ id: oppId }).then(results => {
        if (results?.[0]) {
          const opp = results[0];
          const cid = opp.contact_id || opp.lead_id;
          if (cid) {
            navigate(`/add-lead?id=${cid}&opp=${oppId}`, { replace: true });
          } else {
            navigate(`/add-lead?opp=${oppId}`, { replace: true });
          }
        } else {
          navigate("/crm", { replace: true });
        }
      }).catch(() => navigate("/crm", { replace: true }));
    } else {
      navigate("/crm", { replace: true });
    }
  }, [oppId, contactIdParam]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
    </div>
  );
}