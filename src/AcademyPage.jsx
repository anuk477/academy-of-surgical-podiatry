import React, { useEffect, useState } from "react";
import {
  BookOpen, GraduationCap, UsersRound, Microscope, ShieldCheck,
  HeartHandshake, Footprints, ChevronRight, Menu, X, Mail, FileText, Download, ExternalLink,
} from "lucide-react";
import { academy, navigation, pages } from "./academy-content.js";
import { siteConfig } from "./site-config.js";
import ContactForm from "./ContactForm.jsx";

const basePath = import.meta.env.BASE_URL.slice(0, -1);
const githubPages = import.meta.env.MODE === "github-pages";
const sitePath = path => basePath + path;
const handbookUrl = sitePath("/documents/asp-governance-membership-handbook-2026.pdf");

function Logo() {
  return <a className="brand" href={sitePath("/")} aria-label="Academy of Surgical Podiatry home">
    <img className="brand-logo" src={sitePath("/images/academy-logo.png")}
      alt="Academy of Surgical Podiatry - Education, Research, Excellence, Collaboration"
      width="748" height="345" />
  </a>;
}

function Action({ href, children, outline = false }) {
  return <a className={outline ? "button button-outline" : "button button-primary"} href={sitePath(href)}>
    {children}<ChevronRight size={16} aria-hidden="true" />
  </a>;
}

function Section({ section }) {
  return <section className={"spec-block" + (section.quote ? " founder-block" : "")}>
    <h2>{section.title}</h2>
    <div className="spec-prose">
      {section.paragraphs?.map(text => <p key={text}>{text}</p>)}
      {section.items && <ul className="spec-list">{section.items.map((text, i) =>
        <li key={text}><span className="objective-number" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span><span>{text}</span></li>
      )}</ul>}
      {section.quote && <figure><blockquote><p>{section.quote}</p></blockquote><figcaption>{section.attribution}</figcaption></figure>}
    </div>
  </section>;
}

function Home() {
  const icons = [BookOpen, UsersRound, Microscope, HeartHandshake];
  return <>
    <section className="hero" aria-labelledby="hero-heading">
      <div className="container hero-grid">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" />{academy.title}</div>
          <h1 id="hero-heading">Advancing excellence in <span>surgical podiatry</span></h1>
          <p className="academy-strapline">{academy.strapline}</p>
          <div className="hero-buttons">
            <Action href={sitePath("/contact#interest")}>Register your interest</Action>
            <a className="button button-outline" href={sitePath("/membership")}>Explore membership</a>
          </div>
          <div className="hero-footnote">
            <span className="footnote-icon"><GraduationCap size={22} strokeWidth={1.5} aria-hidden="true" /></span>
            <span>An independent professional community.<br /><strong>Education, scholarship and collaboration.</strong></span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-image-wrap">
            <img className="hero-image" src={sitePath("/images/clinical-care.jpg")} alt="A practitioner providing clinical foot care" fetchPriority="high" width="1600" height="1067" />
            <div className="image-shade" />
            <span className="image-kicker"><span />KNOWLEDGE. SKILL. PURPOSE.</span>
            <span className="corner-mark" aria-hidden="true">+</span>
            <div className="image-caption"><span>Knowledge shared.<br />Practice advanced.</span><span className="caption-circle"><Footprints size={29} strokeWidth={1.3} aria-hidden="true" /></span></div>
          </div>
          <div className="hero-note"><span className="note-icon"><HeartHandshake size={26} strokeWidth={1.4} aria-hidden="true" /></span><div><strong>A multidisciplinary approach.</strong><p>United by the future of foot and ankle healthcare.</p></div></div>
          <div className="hero-side-label">EDUCATION. RESEARCH. COLLABORATION.</div>
        </div>
      </div>
    </section>
    <section className="section">
      <div className="container welcome-grid">
        <div className="section-heading"><div><div className="eyebrow">THE ACADEMY</div><h2>Welcome to<br />the Academy</h2></div></div>
        <div className="academy-prose">{academy.welcome.map(text => <p key={text}>{text}</p>)}<a className="text-link academy-link" href={sitePath("/about")}>About the Academy <ChevronRight size={17} aria-hidden="true" /></a></div>
      </div>
    </section>
    <section className="section pillars-section">
      <div className="container">
        <div className="section-heading"><div><div className="eyebrow">A SHARED COMMITMENT</div><h2>Our four pillars</h2></div></div>
        <div className="pillars-grid">{academy.pillars.map((pillar, i) => {
          const Icon = icons[i];
          return <article className="pillar-card" key={pillar.href}><Icon size={30} strokeWidth={1.3} aria-hidden="true" /><h3><a href={sitePath(pillar.href)}>{pillar.title}</a></h3><p>{pillar.text}</p><a className="text-link" href={sitePath(pillar.href)} aria-label={"Explore " + pillar.title}>Explore <ChevronRight size={15} aria-hidden="true" /></a></article>;
        })}</div>
      </div>
    </section>
    <section className="section membership-section">
      <div className="container">
        <div className="section-heading"><div><div className="eyebrow">RECOGNITION & CONTRIBUTION</div><h2>Find your membership pathway</h2></div></div>
        <ul className="membership-grid">{academy.grades.map((grade, index) =>
          <li className="membership-card" key={grade.postNominal}><span className="membership-index" aria-hidden="true">0{index + 1}</span><h3>{grade.name}<span className="sr-only"> - </span><span className="membership-postnominal">{grade.postNominal}</span></h3></li>
        )}</ul>
        <div className="membership-next"><p>{academy.pathway}</p><a className="text-link academy-link" href={sitePath("/membership")}>Explore membership <ChevronRight size={17} aria-hidden="true" /></a></div>
      </div>
    </section>
    <section className="contact-band community-band">
      <div className="container contact-band-inner"><div><div className="eyebrow">CONNECT. CONTRIBUTE. DEVELOP.</div><h2>Join our developing professional community</h2><p>{academy.join}</p></div><a href={sitePath("/contact#interest")} className="button button-light">Register your interest <Mail size={18} aria-hidden="true" /></a></div>
    </section>
  </>;
}

function ContentPage({ path, page }) {
  return <>
    <section className="page-heading">
      <div className="container">
        <a href={sitePath("/")} className="breadcrumb">Home <ChevronRight size={13} aria-hidden="true" /></a>
        <div className="eyebrow">{page.eyebrow}</div>
        <h1>{page.title}</h1>
        {page.intro && <div className="page-intro">{page.intro.map(text => <p key={text}>{text}</p>)}</div>}
      </div>
    </section>
    <div className="container spec-content">
      {path === "/governance" && <section className="handbook-card" id="handbook" aria-labelledby="handbook-heading">
        <div className="handbook-icon"><FileText size={34} strokeWidth={1.3} aria-hidden="true" /></div>
        <div className="handbook-details">
          <span className="eyebrow">ACADEMY DOCUMENTS</span>
          <h2 id="handbook-heading">Governance &amp; Membership Handbook</h2>
          <p className="handbook-metadata">Version 0.4 | November 2026 | PDF | 8 pages | 490 KB</p>
          <div className="handbook-actions">
            <a className="button button-primary" href={handbookUrl} target="_blank" rel="noopener noreferrer">View handbook <ExternalLink size={16} aria-hidden="true" /><span className="sr-only"> (PDF, opens in a new tab)</span></a>
            <a className="button button-outline" href={handbookUrl} download="ASP_Governance_Membership_Handbook_2026.pdf">Download PDF <Download size={16} aria-hidden="true" /></a>
          </div>
        </div>
      </section>}
      {path === "/membership" && <div className="grade-details">{academy.grades.map((grade, i) =>
        <section className="grade-row" key={grade.postNominal}><div className="grade-heading"><span className="eyebrow">0{i + 1}</span><h2>{grade.name}<span className="sr-only"> - </span><span>{grade.postNominal}</span></h2></div><p>{grade.text}</p></section>
      )}</div>}
      {page.sections.map(section => <Section key={section.title} section={section} />)}
      {path === "/contact" && <>
        <section className="spec-block" id={githubPages ? "interest" : undefined}><h2>Contact</h2><div className="spec-prose"><p>General enquiries</p><a className="contact-email" href={"mailto:" + siteConfig.contactEmail}>{siteConfig.contactEmail}</a></div></section>
        {!githubPages && <ContactForm />}
      </>}
      {page.cta && <div className="page-action"><Action href={page.cta.href}>{page.cta.label}</Action></div>}
    </div>
  </>;
}

export default function AcademyPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = window.location.pathname;
  const path = (pathname === basePath || pathname.startsWith(sitePath("/"))
    ? pathname.slice(basePath.length) : pathname).replace(/\/+$/, "") || "/";
  const page = pages[path];
  useEffect(() => {
    document.title = path === "/" ? academy.title + " | Advancing excellence" : (page?.title || "Page not found") + " | " + academy.title;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = page?.intro?.[0] || academy.welcome[0];
    // Deep-link targets are created by React after the browser first parses the URL.
    if (window.location.hash) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [path, page]);

  return <>
    <div className="announcement"><span>{academy.strapline}</span><a href={sitePath("/membership")}>Discover membership <ChevronRight size={14} aria-hidden="true" /></a></div>
    <header className="header" id="home"><div className="container header-inner">
      <Logo />
      <nav className={mobileOpen ? "navigation mobile-open" : "navigation"} aria-label="Main navigation" id="main-navigation">
        {navigation.map(item => <a key={item.href} href={sitePath(item.href)} aria-current={path === item.href ? "page" : undefined} className={item.href === "/contact" ? "button button-primary nav-cta" : undefined} onClick={() => setMobileOpen(false)}>{item.label}</a>)}
      </nav>
      <button className="menu-toggle icon-button" onClick={() => setMobileOpen(!mobileOpen)} aria-label={mobileOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileOpen} aria-controls="main-navigation">{mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}</button>
    </div></header>
    <main id="main" className="academy-page" tabIndex="-1">
      {path === "/" ? <Home /> : page ? <ContentPage path={path} page={page} /> : <section className="section"><div className="container page-heading"><h1>Page not found</h1><p>The page you are looking for is not available.</p><Action href={sitePath("/")}>Return home</Action></div></section>}
    </main>
    <footer><div className="container">
      <div className="footer-main">
        <div className="footer-about"><Logo /><p>Education | Research |<br />Professional Development</p><span className="footer-domain">{siteConfig.primaryDomain}</span></div>
        <div className="footer-links"><h2>The Academy</h2><a href={sitePath("/about")}>About</a><a href={sitePath("/membership")}>Membership</a><a href={sitePath("/governance")}>Governance</a></div>
        <div className="footer-links"><h2>Explore</h2><a href={sitePath("/education")}>Education & CPD</a><a href={sitePath("/research")}>Research</a><a href={sitePath("/faculty")}>Faculty</a><a href={sitePath("/contact")}>Contact</a></div>
        <div className="footer-connect"><span className="footer-connect-icon"><UsersRound size={25} strokeWidth={1.3} aria-hidden="true" /></span><h2>A shared commitment.<br />A stronger profession.</h2><p>Join our developing professional community.</p></div>
      </div>
      <div className="footer-standards"><ShieldCheck size={20} aria-hidden="true" /><p>Membership and education do not confer statutory registration or an independent extension of clinical scope. <a href={sitePath("/governance")}>Read our professional standards.</a></p></div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} {academy.title}</span><nav aria-label="Footer information"><a href={sitePath("/privacy")}>Privacy</a><a href={sitePath("/terms")}>Website terms</a><a href={sitePath("/contact")}>Contact</a><a href={sitePath("/accessibility")}>Accessibility</a></nav></div>
    </div></footer>
  </>;
}
