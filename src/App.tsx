import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { BootLoader } from './components/BootLoader';
import Landing from './routes/Landing';

const Recover = lazy(() => import('./routes/Recover'));
const CaseStudy = lazy(() => import('./routes/CaseStudy'));
const NotFound = lazy(() => import('./routes/NotFound'));

export default function App() {
  return (
    <Suspense fallback={<BootLoader />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/recover" element={<Recover />} />
        <Route path="/case-study" element={<CaseStudy />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
