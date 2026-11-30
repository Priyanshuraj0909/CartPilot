import { StoreManagement } from "./components/StoreManagement";
import { AccountGate } from "./components/AccountGate";
import { useEffect, useState } from "react";
import { StoreProvider, useStore } from "./hooks/useStore";
import { Shell } from "./components/layout/Shell";
import { ProductDrawer } from "./components/ProductDrawer";
import { EmptyState } from "./components/common";
import { Dashboard } from "./pages/Dashboard";
import { Products } from "./pages/Products";
import { InventoryPage } from "./pages/Inventory";
import { AIManager } from "./pages/AIManager";
import { Recommendations } from "./pages/Recommendations";
import { AgentActivity } from "./pages/AgentActivity";
import { Approvals } from "./pages/Approvals";
import { ActionHistory } from "./pages/ActionHistory";
import { Integrations } from "./pages/Integrations";
import { Buyer } from "./pages/Buyer";
import { GrowthConsole } from "./pages/GrowthConsole";
import { MarginAnalysis } from "./pages/MarginAnalysis";
import { AccountSettings } from "./pages/AccountSettings";
function Workspace() {
  const [path, setPath] = useState(window.location.pathname === "/" ? "/margin-analysis" : window.location.pathname);
  const [selected, setSelected] = useState<number | null>(null);
  const store = useStore();
  useEffect(() => { const update = () => { setPath(window.location.pathname === "/" ? "/margin-analysis" : window.location.pathname); setSelected(null); }; window.addEventListener("popstate", update); return () => window.removeEventListener("popstate", update); }, []);
  useEffect(() => setSelected(null), [store.merchantId]);
  function navigate(next: string) { if (next !== path) window.history.pushState({}, "", next); setPath(next); setSelected(null); window.scrollTo?.(0, 0); }
  const product = store.catalog?.products.find(item => item.id === selected);
  return <Shell path={path} navigate={navigate}><div key={store.merchantId ?? "no-store"}>{path === "/margin-analysis" ? <MarginAnalysis navigate={navigate} /> : path === "/buyer" && store.merchantId ? <Buyer merchantId={store.merchantId} /> : path === "/growth" ? <GrowthConsole /> : path === "/account-settings" ? <AccountSettings /> : path === "/store-management" ? <StoreManagement mode="products" /> : path === "/sales" ? <StoreManagement mode="sales" /> : path === "/notifications" ? <StoreManagement mode="notifications" /> : path === "/integrations" ? <Integrations /> : path === "/dashboard" ? <Dashboard onDetails={setSelected} navigate={navigate} /> : path === "/products" ? <Products onDetails={setSelected} /> : path === "/inventory" ? <InventoryPage onDetails={setSelected} /> : path === "/ai-manager" ? <AIManager onDetails={setSelected} /> : path === "/recommendations" ? <Recommendations /> : path === "/agent-activity" ? <AgentActivity /> : path === "/approvals" ? <Approvals /> : path === "/action-history" ? <ActionHistory /> : <EmptyState>Page not found. <button className="text-btn" onClick={() => navigate("/dashboard")}>Return to Dashboard</button></EmptyState>}{product && <ProductDrawer product={product} close={() => setSelected(null)} />}</div></Shell>;
}
export function App() { const publicShop = /^\/shop\/([1-9]\d*)\/?$/.exec(window.location.pathname); if (publicShop) return <Buyer key={publicShop[1]} merchantId={Number(publicShop[1])} standalone />; return <AccountGate><StoreProvider><Workspace /></StoreProvider></AccountGate>; }
export default App;
