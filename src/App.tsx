import { useEffect, useState } from "react";
import { HashRouter, Link, NavLink, Route, Routes } from "react-router-dom";
import UsersPage from "./pages/UsersPage";
import SettingsPage from "./pages/SettingsPage";
import ImportPage from "./pages/ImportPage";
import CardMigrationPage from "./pages/CardMigrationPage";
import { ThemeProvider, useTheme } from "./components/ThemeProvider";
import { loadSettings } from "./services/settingsStore";
import { Button } from "@/components/ui/button";
import { Users, Upload, Settings, CreditCard, Sun, Moon, Monitor, Globe, AlertTriangle } from "lucide-react";

function formatTenantHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function AppShell() {
  const { theme, cycleTheme } = useTheme();
  const [tenantUrl, setTenantUrl] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);

  useEffect(() => {
    let active = true;

    const refreshTenant = () => {
      loadSettings()
        .then((settings) => {
          if (!active) return;
          setTenantUrl(settings?.tenantUrl || null);
          setHasApiKey(Boolean(settings?.apiKey));
        })
        .catch(() => {
          if (!active) return;
          setTenantUrl(null);
          setHasApiKey(false);
        });
    };

    refreshTenant();
    window.addEventListener("sqc:settings-updated", refreshTenant);
    return () => {
      active = false;
      window.removeEventListener("sqc:settings-updated", refreshTenant);
    };
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
      isActive ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    }`;

  const themeLabel = theme === "light" ? "Theme: Light" : theme === "dark" ? "Theme: Dark" : "Theme: System";
  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const isConfigured = Boolean(tenantUrl && hasApiKey);

  return (
    <HashRouter>
      <div className="flex h-screen flex-col bg-background text-foreground">
        <header className="border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
          <div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-6 py-3">
            <div className="flex items-center gap-6">
              <Link to="/" className="flex items-center gap-2.5 focus:outline-none">
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 120 120" className="text-primary shrink-0">
                  <circle cx="60" cy="60" r="58" fill="currentColor" opacity="0.12" />
                  <g transform="translate(30, 35)">
                    <circle cx="15" cy="12" r="8" fill="currentColor" opacity="0.9" />
                    <path d="M 5 32 Q 5 22 15 22 Q 25 22 25 32 L 5 32" fill="currentColor" opacity="0.9" />
                    <circle cx="45" cy="12" r="8" fill="currentColor" opacity="0.9" />
                    <path d="M 35 32 Q 35 22 45 22 Q 55 22 55 32 L 35 32" fill="currentColor" opacity="0.9" />
                    <line x1="25" y1="27" x2="35" y2="27" stroke="currentColor" strokeWidth="2" opacity="0.6" />
                  </g>
                  <g transform="translate(75, 75)" opacity="0.8">
                    <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
                    <circle cx="12" cy="12" r="3" fill="currentColor" />
                    <line x1="12" y1="3" x2="12" y2="6" stroke="currentColor" strokeWidth="2" />
                    <line x1="12" y1="18" x2="12" y2="21" stroke="currentColor" strokeWidth="2" />
                    <line x1="3" y1="12" x2="6" y2="12" stroke="currentColor" strokeWidth="2" />
                    <line x1="18" y1="12" x2="21" y2="12" stroke="currentColor" strokeWidth="2" />
                  </g>
                </svg>
                <span className="text-base font-bold tracking-tight whitespace-nowrap">SAFEQ Cloud User Manager</span>
              </Link>

              <nav className="flex items-center gap-1" aria-label="Main navigation">
                <NavLink to="/" end className={navLinkClass}>
                  <Users className="h-4 w-4" />
                  Users
                </NavLink>
                <NavLink to="/import" className={navLinkClass}>
                  <Upload className="h-4 w-4" />
                  Import
                </NavLink>
                <NavLink to="/cards" className={navLinkClass}>
                  <CreditCard className="h-4 w-4" />
                  Card Migration
                </NavLink>
                <NavLink to="/settings" className={navLinkClass}>
                  <Settings className="h-4 w-4" />
                  Settings
                </NavLink>
              </nav>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/settings"
                title={isConfigured ? `Connected tenant: ${tenantUrl}` : "Configure SAFEQ Cloud connection in Settings"}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  isConfigured
                    ? "border-border bg-muted/60 text-foreground hover:bg-muted"
                    : "border-yellow-300 bg-yellow-50 text-yellow-900 hover:bg-yellow-100 dark:border-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-200"
                }`}
              >
                {isConfigured ? (
                  <>
                    <Globe className="h-3.5 w-3.5 text-primary" />
                    <span className="max-w-[200px] truncate">{formatTenantHost(tenantUrl!)}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Not configured</span>
                  </>
                )}
              </Link>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={cycleTheme}
                title={`${themeLabel} (click to switch)`}
                aria-label={themeLabel}
                className="h-8 w-8"
              >
                <ThemeIcon className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={<UsersPage />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="/cards" element={<CardMigrationPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

export default App;
