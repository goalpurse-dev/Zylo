// (owner 2026-11-30) "Show a friendly 'you've hit today's limit' with the upgrade button": Maestro's messages, the Director's
// plans and changes. The words come from the server (free and paying accounts have their own numbers).
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";

export const isLimit = (e) => e?.code === "DAILY_LIMIT";

export default function LimitNotice({ text, upgradeUrl = "/pricing" }) {
  return (
    <div className="mt-3 rounded-2xl border border-amber-300/30 bg-amber-300/[0.07] p-3 text-[13.5px] text-amber-50" role="status" data-testid="limit-notice">
      <p>{text}</p>
      {upgradeUrl && (
        <Link to={upgradeUrl} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-lime-300 px-3 py-1.5 text-[13px] font-black text-[#11150D] hover:bg-lime-200" data-testid="limit-upgrade">
          <Sparkles className="h-3.5 w-3.5" />Upgrade
        </Link>
      )}
    </div>
  );
}
