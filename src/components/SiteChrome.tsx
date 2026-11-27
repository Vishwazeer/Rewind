import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { LogoMark } from './LogoMark';
import { ThemeToggle } from './ThemeToggle';

export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link to="/" className="brand" aria-label="Rewind home">
          <LogoMark size={22} className="brand__mark" />
          <span>Rewind</span>
        </Link>
        {children}
        <nav className="site-nav" aria-label="Main">
          <NavLink to="/recover" className="hide-sm">
            Recovery demo
          </NavLink>
          <NavLink to="/case-study">Case study</NavLink>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <span>Rewind is a portfolio project by Vishwajeet. Every system in it is simulated.</span>
        <span className="site-footer__links">
          <a href="https://github.com/Vishwazeer/rewind">Source on GitHub</a>
          <a href="https://rewind-vishwajeet.vercel.app">Live site</a>
        </span>
      </div>
    </footer>
  );
}
