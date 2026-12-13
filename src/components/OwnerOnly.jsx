// A page only the owner accounts may open (src/lib/ownerAccess.js: the server's answer). Anyone else gets exactly
// what an unknown address gives (NotFoundRedirect), the same as StudioV2Only.
import NotFoundRedirect from "./NotFoundRedirect";
import { useOwnerAccess } from "../lib/ownerAccess";

export default function OwnerOnly({ children }) {
  const { owner, ready } = useOwnerAccess();
  if (owner) return children;
  if (!ready) return <div className="min-h-[60vh]" aria-busy="true" />;
  return <NotFoundRedirect />;
}
