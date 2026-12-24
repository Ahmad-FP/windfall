import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from "react";
import { captureWindfallError } from "./lib/sentry";
import { AuditPage } from "./pages/AuditPage";
import { Home } from "./pages/Home";
import { VerifyPage } from "./pages/VerifyPage";

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || "Unexpected display error." };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureWindfallError(error, { componentStack: info.componentStack?.slice(0, 300) });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F4] px-6 text-center text-[#181715]">
          <h1 className="font-serif text-2xl font-semibold">Something broke on this screen</h1>
          <p className="mt-2 max-w-md text-sm text-[#57534E]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: "" });
              window.location.href = "/";
            }}
            className="mt-5 rounded-xl bg-[#181715] px-4 py-2 text-sm font-medium text-[#FAF8F4]"
          >
            Reload Windfall
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (path: string) => {
    if (path !== window.location.pathname) {
      window.history.pushState(null, "", path);
      setPathname(path);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  };

  const auditMatch = pathname.match(/^\/audit\/([a-z0-9]+)\/?$/i);

  return (
    <AppErrorBoundary>
      {auditMatch ? (
        <AuditPage shareCode={auditMatch[1]} onNavigate={navigate} />
      ) : pathname === "/verify" ? (
        <VerifyPage onNavigate={navigate} />
      ) : (
        <Home onNavigate={navigate} />
      )}
    </AppErrorBoundary>
  );
}
