import { Route, Routes } from "react-router";
import { Shell } from "./ui/Shell";
import { Arena } from "./screens/Arena";
import { Console } from "./screens/Console";
import { Placeholder } from "./screens/Placeholder";

export function App() {
  return (
    <Routes>
      {/* Phones get the Arena on its own, without the presenter's navigation. */}
      <Route path="arena" element={<Arena />} />
      <Route element={<Shell />}>
        <Route index element={<Console />} />
        <Route path="audit" element={<Placeholder title="Audit trail" note="Hash-chained receipts with chain verification. Arrives in Phase 4." />} />
        <Route path="bench" element={<Placeholder title="Bench" note="Evaluation results: attacks stopped, false blocks, ablations. Arrives in Phase 4." />} />
        <Route path="how" element={<Placeholder title="How it works" note="Architecture of the four-layer firewall. Arrives in Phase 5." />} />
        <Route path="*" element={<Placeholder title="Page not found" note="Use the navigation above to get back to the console." />} />
      </Route>
    </Routes>
  );
}
