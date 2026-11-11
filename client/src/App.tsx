import RelicEditorPage from "./pages/RelicEditorPage";
import EffectCreatorPage from "./pages/EffectCreatorPage";
// Ashen Reliquary style note: routing stays quiet and direct so the archive and the game chamber feel like two faces of one local ledger.

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import MainPage from "./pages/MainPage";
import ProfilePage from "./pages/ProfilePage";
import RunResultsPage from "./pages/RunResultsPage";
import StatisticsPage from "./pages/StatisticsPage";
import RoomPage from "./pages/RoomPage";
import BossRestPage from "./pages/BossRestPage";
import WorldMapPage from "./pages/WorldMapPage";
import TestArea from "./pages/TestArea";
import CursesPage from "./pages/CursesPage";
import RelicsGalleryPage from "./pages/RelicsGalleryPage";
import SpellsPage from "./pages/SpellsPage";
import MonstersPage from "./pages/MonstersPage";
import RoomsPage from "./pages/RoomsPage";
import ProgressionTreePage from "./pages/ProgressionTreePage";
import BodyAscensionPage from "./pages/BodyAscensionPage";
import RoomLabPage from "./pages/RoomLabPage";
import DeveloperRoomFightPage from "./pages/DeveloperRoomFightPage";
import { ProgressionNoticeQueue } from "./components/ProgressionNoticeQueue";
import { useLocation } from "wouter";

function Router() {
  return (
    <Switch>
      <Route path="/" component={ProfilePage} />
      <Route path="/main" component={MainPage} />
      <Route path="/boss-rest/:runId" component={BossRestPage} />
      <Route path="/world-map/:runId" component={WorldMapPage} />
      <Route path="/run-results/:runId" component={RunResultsPage} />
      <Route path="/statistics" component={StatisticsPage} />
      <Route path="/room/:runId/:roomId" component={RoomPage} />
      <Route path="/test-area/multi">
        {() => <TestArea key="multi" multiTarget />}
      </Route>
      <Route path="/test-area">{() => <TestArea key="single" />}</Route>
      <Route path="/developer/relics/:relicId" component={RelicEditorPage} />
      <Route path="/developer/relics" component={RelicEditorPage} />
      <Route path="/developer/effect-creator" component={EffectCreatorPage} />
      <Route path="/developer/room-lab" component={RoomLabPage} />
      <Route path="/developer/room-fight" component={DeveloperRoomFightPage} />
      <Route path="/relics">{() => <RelicsGalleryPage />}</Route>
      <Route path="/curses" component={CursesPage} />
      <Route path="/spells" component={SpellsPage} />
      <Route path="/monsters" component={MonstersPage} />
      <Route path="/rooms" component={RoomsPage} />
      <Route path="/progression-tree" component={ProgressionTreePage} />
      <Route path="/body-ascension" component={BodyAscensionPage} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [location] = useLocation();
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <ProgressionNoticeQueue
            releaseDeferred={location.startsWith("/run-results/") || location === "/main"}
          />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
