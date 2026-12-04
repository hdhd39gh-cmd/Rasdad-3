import { Suspense } from 'react';
import { lazyWithRetry as lazy } from './lib/lazy';
import { Route, Routes } from 'react-router-dom';
import { RequireAuth, RequirePerm } from './auth/guards';
import { AppLayout } from './components/layout/AppLayout';
import { Spinner } from './components/ui/ui';
import { envReady } from './lib/env';
import { P } from './lib/permissions';
import { ConfigMissing } from './pages/ConfigMissing';
import { NetworkBanner } from './components/ui/NetworkBanner';

// تحميل كسول لكل صفحة لتسريع الفتح على الجوال
const LoginPage = lazy(() => import('./pages/LoginPage'));
const CodeLoginPage = lazy(() => import('./pages/CodeLoginPage'));
const SetupPage = lazy(() => import('./pages/SetupPage'));
const VerifyPage = lazy(() => import('./pages/VerifyPage'));
const SurveyPage = lazy(() => import('./pages/SurveyPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const KpiPage = lazy(() => import('./pages/KpiPage'));
const PlansPage = lazy(() => import('./pages/PlansPage'));
const PlanDetailPage = lazy(() => import('./pages/PlanDetailPage'));
const ProgramsPage = lazy(() => import('./pages/ProgramsPage'));
const ProgramDetailPage = lazy(() => import('./pages/ProgramDetailPage'));
const AssignmentsPage = lazy(() => import('./pages/AssignmentsPage'));
const MyTasksPage = lazy(() => import('./pages/MyTasksPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const ReportFormPage = lazy(() => import('./pages/ReportFormPage'));
const ReportViewPage = lazy(() => import('./pages/ReportViewPage'));
const OfficialReportPage = lazy(() => import('./pages/OfficialReportPage'));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage'));
const TeachersPage = lazy(() => import('./pages/TeachersPage'));
const TeacherFilePage = lazy(() => import('./pages/TeacherFilePage'));
const EvidencePage = lazy(() => import('./pages/EvidencePage'));
const FolderPage = lazy(() => import('./pages/FolderPage'));
const ImpactPage = lazy(() => import('./pages/ImpactPage'));
const ImpactDetailPage = lazy(() => import('./pages/ImpactDetailPage'));
const IndicatorsPage = lazy(() => import('./pages/IndicatorsPage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const StatisticsPage = lazy(() => import('./pages/StatisticsPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const SignaturesPage = lazy(() => import('./pages/SignaturesPage'));
const AuditPage = lazy(() => import('./pages/AuditPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

export function App() {
  if (!envReady) return <ConfigMissing />;
  return (
    <>
    {/* شريط انقطاع الشبكة عام لكل الصفحات حتى أثناء تحميلها */}
    <NetworkBanner />
    <Suspense fallback={<Spinner className="min-h-dvh" />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/t" element={<CodeLoginPage />} />
        <Route path="/setup" element={<SetupPage />} />
        <Route path="/verify/:token" element={<VerifyPage />} />
        <Route path="/s/:token" element={<SurveyPage />} />
        <Route path="/reports/:id/official" element={<RequireAuth><OfficialReportPage /></RequireAuth>} />
        <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
          <Route index element={<HomePage />} />
          <Route path="kpis" element={<RequirePerm perm={P.statsAll}><KpiPage /></RequirePerm>} />
          <Route path="plans" element={<PlansPage />} />
          <Route path="plans/:id" element={<PlanDetailPage />} />
          <Route path="programs" element={<ProgramsPage />} />
          <Route path="programs/:id" element={<ProgramDetailPage />} />
          <Route path="assignments" element={<RequirePerm perm={P.programsAssign}><AssignmentsPage /></RequirePerm>} />
          <Route path="my-tasks" element={<MyTasksPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="reports/:id" element={<ReportViewPage />} />
          <Route path="reports/:id/edit" element={<ReportFormPage />} />
          <Route path="reviews" element={<RequirePerm anyOf={[P.reportsReview, P.reportsApprove, P.reportsSupervise]}><ReviewsPage /></RequirePerm>} />
          <Route path="teachers" element={<TeachersPage />} />
          <Route path="teachers/:id" element={<TeacherFilePage />} />
          <Route path="evidence" element={<EvidencePage />} />
          <Route path="evidence/folders/:id" element={<FolderPage />} />
          <Route path="impact" element={<ImpactPage />} />
          <Route path="impact/:id" element={<ImpactDetailPage />} />
          <Route path="indicators" element={<IndicatorsPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="statistics" element={<RequirePerm perm={P.statsAll}><StatisticsPage /></RequirePerm>} />
          <Route path="users" element={<RequirePerm anyOf={[P.usersManage, P.codesManage]}><UsersPage /></RequirePerm>} />
          <Route path="signatures" element={<RequirePerm anyOf={[P.signaturesManage, P.signaturesOwn]}><SignaturesPage /></RequirePerm>} />
          <Route path="audit" element={<RequirePerm perm={P.auditRead}><AuditPage /></RequirePerm>} />
          <Route path="settings" element={<RequirePerm anyOf={[P.settingsManage, P.backupExport]}><SettingsPage /></RequirePerm>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
    </>
  );
}
