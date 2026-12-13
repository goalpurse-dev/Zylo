// A page only the owner accounts may open (src/lib/ownerAccess.js: the server's answer). Anyone else (signed out,
// a normal account, an error) is sent to the home page (owner 2026-12-13).
import { Navigate } from "react-router-dom";
import { useOwnerAccess } from "../lib/ownerAccess";

export default function OwnerOnly({ children }) {
  const { owner, ready } = useOwnerAccess();
  if (owner) return children;
  if (!ready) return <div className="min-h-[60vh]" aria-busy="true" />;
  return <Navigate replace to="/" />;
}
