import { Toaster } from "@/components/ui/sonner";
import NotFound from "@/pages/NotFound";
import AdminPage from "@/pages/AdminPage";
import EmailMarketingPage from "./pages/EmailMarketingPage";
import SettingsPage from "./pages/SettingsPage";
import AdminLoginPage from "@/pages/AdminLoginPage";
import AssessmentPage from "@/pages/AssessmentPage";
import Dashboard from "@/pages/Dashboard";
import Home from "@/pages/Home";
import ReportPage from "@/pages/ReportPage";
import ResultPage from "@/pages/ResultPage";
import StartPage from "@/pages/StartPage";
import SignInPage from "@/pages/SignInPage";
import SharedResultPage from "@/pages/SharedResultPage";
import PlanningView from "@/pages/PlanningView";
import PlanningWorkspace from "@/pages/PlanningWorkspace";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/app" component={Dashboard} />
      <Route path="/comecar" component={StartPage} />
      <Route path="/entrar" component={SignInPage} />
      <Route path="/r/:token" component={SharedResultPage} />
      <Route path="/diagnostico" component={AssessmentPage} />
      <Route path="/resultado/:id" component={ResultPage} />
      <Route path="/relatorio/:id" component={ReportPage} />
      <Route path="/admin" component={AdminPage} />
      <Route path="/admin/email-marketing" component={EmailMarketingPage} />
      <Route path="/admin/configuracoes" component={SettingsPage} />
      <Route path="/admin/planejamento/:id" component={PlanningWorkspace} />
      <Route path="/planejamento/:id" component={PlanningView} />
      <Route path="/admin-login" component={AdminLoginPage} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <Toaster />
        <Router />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
