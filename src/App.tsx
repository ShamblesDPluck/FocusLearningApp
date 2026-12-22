import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppErrorBoundary } from '@/components/layout/AppErrorBoundary';
import { AppShell } from '@/components/layout/AppShell';
import { Toaster } from '@/components/layout/Toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import Dashboard from '@/pages/Dashboard';
import Focus from '@/pages/Focus';
import Planner from '@/pages/Planner';
import Calendar from '@/pages/Calendar';
import Tasks from '@/pages/Tasks';
import Modules from '@/pages/Modules';
import Exams from '@/pages/Exams';
import Stats from '@/pages/Stats';
import Flashcards from '@/pages/Flashcards';
import Notes from '@/pages/Notes';
import Habits from '@/pages/Habits';
import Achievements from '@/pages/Achievements';
import Room from '@/pages/Room';
import Settings from '@/pages/Settings';
import { Compass } from 'lucide-react';

function NotFound() {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card text-primary">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </span>
      <h1 className="text-2xl font-semibold">Seite nicht gefunden</h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        Diese Adresse existiert nicht in FocusFlow. Vielleicht hilft dir die globale Suche oder das Dashboard weiter.
      </p>
      <Link
        to="/"
        className="mt-5 inline-flex h-9 items-center rounded-xl bg-primary px-4 text-sm font-medium text-[var(--primary-foreground)]"
      >
        Zum Dashboard
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <TooltipProvider delayDuration={300}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/fokus" element={<Focus />} />
            <Route path="/lernplaner" element={<Planner />} />
            <Route path="/kalender" element={<Calendar />} />
            <Route path="/aufgaben" element={<Tasks />} />
            <Route path="/module" element={<Modules />} />
            <Route path="/pruefungen" element={<Exams />} />
            <Route path="/statistiken" element={<Stats />} />
            <Route path="/karteikarten" element={<Flashcards />} />
            <Route path="/notizen" element={<Notes />} />
            <Route path="/gewohnheiten" element={<Habits />} />
            <Route path="/erfolge" element={<Achievements />} />
            <Route path="/lernzimmer" element={<Room />} />
            <Route path="/einstellungen" element={<Settings />} />
            <Route path="/probeklausur" element={<Navigate to="/pruefungen?tab=probeklausur" replace />} />
            <Route path="/journal" element={<Navigate to="/statistiken?tab=journal" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        <Toaster />
      </TooltipProvider>
    </AppErrorBoundary>
  );
}
