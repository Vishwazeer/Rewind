import { Link } from 'react-router';
import { SiteHeader } from '../components/SiteChrome';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="not-found">
        <h1 className="cs-h2">This page does not exist</h1>
        <p className="muted">The link may be old. The recovery demo and the case study are both one click away.</p>
        <div className="hero__actions">
          <Link to="/recover" className="btn btn--primary">
            Start recovery demo
          </Link>
          <Link to="/" className="btn">
            Go to the home page
          </Link>
        </div>
      </main>
    </>
  );
}
