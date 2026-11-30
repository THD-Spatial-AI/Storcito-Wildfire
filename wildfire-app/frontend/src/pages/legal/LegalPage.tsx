import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BackButton } from "@/components/ui/BackButton";
import { useDocumentTitle } from "@/hooks/use-document-title";
import PrivacyPolicy from "./PrivacyPolicy";
import Impressum from "./Impressum";
import Consent from "./Consent";
import Disclaimer from "./Disclaimer";
import TermsAndConditions from "./TermsAndConditions";
import { Shield, Building, CheckCircle, AlertTriangle } from "lucide-react";

// tab config
const TABS: { key: string; label: string; icon: typeof Shield }[] = [
  { key: "privacy", label: "Privacy Policy", icon: Shield },
  { key: "impressum", label: "Imprint", icon: Building },
  { key: "consent", label: "Consent", icon: CheckCircle },
  { key: "disclaimer", label: "Disclaimer", icon: AlertTriangle },
];

type TabKey =
  | "privacy"
  | "impressum"
  | "consent"
  | "disclaimer"
  | "terms";

// tab per url
const TAB_PATH: Record<TabKey, string> = {
  privacy: "/privacy",
  impressum: "/impressum",
  consent: "/consent",
  disclaimer: "/disclaimer",
  terms: "/terms-and-conditions",
};

const LegalPage: React.FC = () => {
  useDocumentTitle("Legal");
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabKey>("privacy");

  // page keeps url
  const openTab = (tab: TabKey) => {
    navigate(TAB_PATH[tab], { replace: true });
  };

  useEffect(() => {
    const match = (Object.keys(TAB_PATH) as TabKey[]).find((key) => TAB_PATH[key] === location.pathname);
    setActiveTab(match ?? "privacy"); // legal default
  }, [location.pathname]);

  const renderContent = () => {
    switch (activeTab) {
      case "privacy":
        return <PrivacyPolicy />;
      case "impressum":
        return <Impressum />;
      case "consent":
        return <Consent />;
      case "disclaimer":
        return <Disclaimer />;
      case "terms":
        return <TermsAndConditions />;
      default:
        return <PrivacyPolicy />;
    }
  };

  return (
    <div className="flex h-full bg-background">
      {/* legal menu */}
      <div className="w-64 bg-card border-r border-border flex flex-col">
        <div className="p-6 border-b border-border">
          <BackButton className="mb-4" />
          <h1 className="text-2xl font-bold text-foreground">Legal</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Privacy, terms, and legal information
          </p>
        </div>
        <nav className="flex-1 p-4">
          <div className="space-y-2">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => openTab(tab.key as TabKey)}
                      aria-current={activeTab === tab.key ? "page" : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                        activeTab === tab.key
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-sm font-medium">{tab.label}</span>
                    </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* page content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6">{renderContent()}</div>
      </div>
    </div>
  );
};

export default LegalPage;
