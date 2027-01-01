
import { Link } from "react-router-dom";
import {
  Building2,
  Users,
  BedDouble,
  ClipboardCheck,
  ArrowRight,
  ShieldCheck,
  Wrench,
  BarChart3
} from "lucide-react";

const features = [
  {
    icon: Building2,
    title: "Dormitory Management",
    text: "Organize dormitories, blocks, floors, rooms and beds."
  },
  {
    icon: Users,
    title: "Student Management",
    text: "Maintain student records and accommodation information."
  },
  {
    icon: BedDouble,
    title: "Smart Bed Allocation",
    text: "Help administrators manage available beds and assignments."
  },
  {
    icon: ClipboardCheck,
    title: "Transfer Requests",
    text: "Manage student room transfer requests through approval."
  },
  {
    icon: Wrench,
    title: "Maintenance Tracking",
    text: "Monitor repair requests and maintenance progress."
  },
  {
    icon: BarChart3,
    title: "Reports & Monitoring",
    text: "Review occupancy and accommodation activities."
  }
];

function Home() {
  return (
    <div className="home-page">
      <header className="home-navbar">
        <div className="home-nav-container">
          <Link to="/" className="brand">
            <span className="brand-icon">D</span>
            Dorm<span>Care</span>
          </Link>

          <nav className="home-links">
            <a href="#home">Home</a>
            <a href="#about">About</a>
            <a href="#features">Features</a>
            <a href="#roles">User Roles</a>
            <a href="#contact">Contact</a>
          </nav>

          <Link to="/login" className="nav-login">
            Login <ArrowRight size={16} />
          </Link>
        </div>
      </header>

      <section className="home-hero" id="home">
        <div className="hero-container">
          <div className="hero-text">
            <span className="eyebrow">
              <span className="live-dot"></span>
              UNIVERSITY ACCOMMODATION PLATFORM
            </span>

            <h1>
              Better Living.
              <br />
              <span>Smarter Dormitory</span>
              <br />
              Management.
            </h1>

            <p>
              A centralized digital platform for managing university
              accommodation, room allocation, student requests,
              and dormitory maintenance.
            </p>

            <div className="hero-actions">
              <Link to="/login" className="primary-btn">
                Access the System <ArrowRight size={18} />
              </Link>
              <a href="#features" className="outline-btn">
                Explore Features
              </a>
            </div>

            <div className="hero-note">
              <ShieldCheck size={19} />
              Organized accommodation. Better campus living.
            </div>
          </div>

          <div className="hero-illustration">
            <div className="hero-image-card">
              <div className="mock-header">
                <div>
                  <small>DORMITORY OVERVIEW</small>
                  <h3>Management Summary</h3>
                </div>
                <span className="mock-status">● Active</span>
              </div>

              <div className="mock-stats">
                <div>
                  <Building2 />
                  <small>Dormitories</small>
                  <strong>08</strong>
                </div>
                <div>
                  <Users />
                  <small>Students</small>
                  <strong>1,200</strong>
                </div>
                <div>
                  <BedDouble />
                  <small>Rooms</small>
                  <strong>240</strong>
                </div>
              </div>

              <div className="mock-occupancy">
                <div className="mock-occupancy-title">
                  <strong>Room Occupancy</strong>
                  <b>85%</b>
                </div>
                <div className="mock-progress">
                  <span></span>
                </div>
                <small>Illustrative sample dashboard data</small>
              </div>

              <div className="mock-bottom">
                <span className="mock-avatar">A</span>
                <div>
                  <strong>Administrator</strong>
                  <small>Management portal</small>
                </div>
                <ShieldCheck className="mock-check" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="home-about section-space" id="about">
        <div className="section-title">
          <span>ABOUT THE SYSTEM</span>
          <h2>One Platform. Better Accommodation.</h2>
          <p>
            Connect students and university accommodation teams
            through one organized management system.
          </p>
        </div>

        <div className="about-highlight">
          <div className="about-icon"><Building2 size={30} /></div>
          <div>
            <h3>Centralized Accommodation Management</h3>
            <p>
              Administrators manage the accommodation process,
              while students, proctors, and maintenance staff
              access the services relevant to their responsibilities.
            </p>
          </div>
        </div>
      </section>

      <section className="home-features section-space" id="features">
        <div className="section-title">
          <span>OUR FEATURES</span>
          <h2>Everything in One Place</h2>
          <p>Tools designed for efficient university dormitory operations.</p>
        </div>

        <div className="feature-grid">
          {features.map(({ icon: Icon, title, text }) => (
            <article className="home-feature-card" key={title}>
              <div className="feature-icon">
                <Icon size={24} />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-roles section-space" id="roles">
        <div className="section-title">
          <span>WHO USES THE SYSTEM?</span>
          <h2>Designed for Every Role</h2>
        </div>

        <div className="roles-grid">
          {[
            ["Administrator", "Controls student records, room management and final bed allocations."],
            ["Student", "Views assigned accommodation and submits requests or Report Issues."],
            ["Proctor", "Monitors assigned dormitories and reports student accommodation issues."],
            ["Maintenance", "Receives repair requests and updates maintenance progress."]
          ].map(([title, description]) => (
            <article className="role-card" key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link to="/login">Access portal <ArrowRight size={15} /></Link>
            </article>
          ))}
        </div>
      </section>

      <section className="home-cta">
        <div>
          <span>SMARTER CAMPUS LIVING</span>
          <h2>Bring Your Dormitory Management Together.</h2>
          <p>Start using one organized accommodation platform.</p>
        </div>
        <Link to="/login" className="cta-button">
          Get Started <ArrowRight size={17} />
        </Link>
      </section>

      <footer className="home-footer" id="contact">
        <div className="footer-content">
          <div>
            <Link to="/" className="brand footer-brand">
              <span className="brand-icon">D</span>
              Dorm<span>Care</span>
            </Link>
            <p>University Dormitory Management System.</p>
          </div>
          <div>
            <h4>Quick Links</h4>
            <a href="#about">About</a>
            <a href="#features">Features</a>
            <a href="#roles">User Roles</a>
          </div>
          <div>
            <h4>Account</h4>
            <Link to="/login">Login</Link>
          </div>
        </div>
        <div className="copyright">
          © {new Date().getFullYear()} DormCare. All rights reserved.
        </div>
      </footer>
    </div>
  );
}

export default Home;
