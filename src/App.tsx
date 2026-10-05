import { lazy, Suspense, type ReactNode } from "react";
import { Route, Routes } from "react-router";
import { Shell } from "./ui/Shell";
import { Placeholder } from "./screens/Placeholder";

// Pages load on demand, so a phone opening the Arena doesn't download the presenter console.
const Arena = lazy(() => import("./screens/Arena").then((m) => ({ default: m.Arena })));
const Audit = lazy(() => import("./screens/Audit").then((m) => ({ default: m.Audit })));
const Bench = lazy(() => import("./screens/Bench").then((m) => ({ default: m.Bench })));
const Console = lazy(() => import("./screens/Console").then((m) => ({ default: m.Console })));
const How = lazy(() => import("./screens/How").then((m) => ({ default: m.How })));
const MandateSetup = lazy(() => import("./screens/MandateSetup").then((m) => ({ default: m.MandateSetup })));
const ReceiptPage = lazy(() => import("./screens/ReceiptPage").then((m) => ({ default: m.ReceiptPage })));

const page = (el: ReactNode) => <Suspense fallback={<div className="px-4 py-16 text-center text-muted">Loading…</div>}>{el}</Suspense>;

export function App() {
  return (
    <Routes>
      {/* Phones get the Arena and receipt pages on their own, without the presenter's navigation. */}
      <Route path="arena" element={page(<Arena />)} />
      <Route path="receipt/:id" element={page(<ReceiptPage />)} />
      <Route element={<Shell />}>
        <Route index element={page(<Console />)} />
        <Route path="mandate" element={page(<MandateSetup />)} />
        <Route path="audit" element={page(<Audit />)} />
        <Route path="bench" element={page(<Bench />)} />
        <Route path="how" element={page(<How />)} />
        <Route path="*" element={<Placeholder title="Page not found" note="Use the navigation above to get back to the console." />} />
      </Route>
    </Routes>
  );
}
