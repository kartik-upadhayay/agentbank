import { Route, Routes } from "react-router";
import { Shell } from "./ui/Shell";
import { Arena } from "./screens/Arena";
import { Audit } from "./screens/Audit";
import { Bench } from "./screens/Bench";
import { Console } from "./screens/Console";
import { How } from "./screens/How";
import { MandateSetup } from "./screens/MandateSetup";
import { Placeholder } from "./screens/Placeholder";
import { ReceiptPage } from "./screens/ReceiptPage";

export function App() {
  return (
    <Routes>
      {/* Phones get the Arena and receipt pages on their own, without the presenter's navigation. */}
      <Route path="arena" element={<Arena />} />
      <Route path="receipt/:id" element={<ReceiptPage />} />
      <Route element={<Shell />}>
        <Route index element={<Console />} />
        <Route path="mandate" element={<MandateSetup />} />
        <Route path="audit" element={<Audit />} />
        <Route path="bench" element={<Bench />} />
        <Route path="how" element={<How />} />
        <Route path="*" element={<Placeholder title="Page not found" note="Use the navigation above to get back to the console." />} />
      </Route>
    </Routes>
  );
}
