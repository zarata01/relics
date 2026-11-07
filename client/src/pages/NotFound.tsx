// Ashen Reliquary style note: even the fallback route should read like a quiet archival notice, with one clear route back to the ledger.

import { ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";

export default function NotFound() {
  const [, navigate] = useLocation();

  return (
    <main className="profile-shell not-found-page">
      <div className="not-found-mark">404</div>
      <p className="eyebrow">Uncatalogued passage</p>
      <h1>This page has not been inscribed.</h1>
      <p>The archive only holds the routes that belong to this chapter.</p>
      <button className="return-archive" onClick={() => navigate("/")}><ArrowLeft size={15} /> Return to character archive</button>
    </main>
  );
}
