import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { getOndcStatus, readApiHealth, readOndcSearch, requestLoginOtp, requestOndcSearch } from "./api.js";
import { StaffDashboard, StaffLoginPage } from "./StaffPortal.jsx";

const categories = [
  { name: "Biryani", code: "BI", tone: "tangerine" },
  { name: "North Indian", code: "NI", tone: "lilac" },
  { name: "South Indian", code: "SI", tone: "lime" },
  { name: "Chinese", code: "CH", tone: "sky" },
  { name: "Continental", code: "CO", tone: "pink" },
  { name: "Pizza", code: "PZ", tone: "butter" },
  { name: "Desserts", code: "DE", tone: "lilac" },
  { name: "Beverages", code: "DR", tone: "sky" },
];

const cities = ["Bhubaneswar", "Cuttack"];

function BagIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l1 12H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>;
}

function CustomerHome() {
  const [city, setCity] = useState("Bhubaneswar");
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [activeSearch, setActiveSearch] = useState(null);
  const [searchState, setSearchState] = useState("idle");
  const [searchMessage, setSearchMessage] = useState("");
  const [apiHealth, setApiHealth] = useState({ reachable: false, database: "checking" });
  const [ondcStatus, setOndcStatus] = useState({ configured: false, environment: "preprod", missing: [] });
  const [deliveryGps, setDeliveryGps] = useState("");
  const [locating, setLocating] = useState(false);
  const [liveCatalogs, setLiveCatalogs] = useState([]);

  useEffect(() => {
    let mounted = true;
    const checkApi = async () => {
      try {
        const status = await readApiHealth();
        if (mounted) setApiHealth(status);
      } catch {
        if (mounted) setApiHealth({ reachable: false, database: "unavailable" });
      }
    };

    void checkApi();
    getOndcStatus().then((status) => mounted && setOndcStatus(status)).catch(() => {});
    const timer = window.setInterval(checkApi, 15000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!authOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setAuthOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [authOpen]);

  function locateDeliveryAddress() {
    if (!navigator.geolocation) {
      setSearchState("error");
      setSearchMessage("This browser does not provide location access. Allow location or use another device.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDeliveryGps(`${position.coords.latitude},${position.coords.longitude}`);
        setLocating(false);
      },
      () => {
        setSearchState("error");
        setSearchMessage("Location permission is required to search nearby ONDC food sellers.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }

  async function runSearch({ query = searchText, category = selectedCategory, searchCity = city } = {}) {
    const normalizedQuery = query.trim();
    setActiveSearch({ query: normalizedQuery, category, city: searchCity });
    setLiveCatalogs([]);
    if (!deliveryGps) {
      setSearchState("error");
      setSearchMessage("Set your delivery location to search the ONDC network.");
      return;
    }
    setSearchState("loading");
    setSearchMessage("Sending a signed search request to ONDC…");

    try {
      const submitted = await requestOndcSearch({ city: searchCity, query: [normalizedQuery, category].filter(Boolean).join(" "), gps: deliveryGps });
      setSearchMessage("Request acknowledged. Waiting for seller catalogues…");
      for (let attempt = 0; attempt < 12; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        const snapshot = await readOndcSearch(submitted.transactionId);
        if (snapshot.catalogs?.length || snapshot.state === "on_search") {
          setLiveCatalogs(snapshot.catalogs || []);
          setSearchState("ready");
          setSearchMessage(snapshot.catalogs?.length ? "Live catalogue received from ONDC sellers." : "The network replied without a seller catalogue.");
          break;
        }
      }
      setSearchState((current) => current === "loading" ? "pending" : current);
      setSearchMessage((current) => current.includes("Waiting") ? "The signed request was accepted. Seller replies may arrive later." : current);
    } catch (error) {
      setLiveCatalogs([]);
      setSearchState(error.status === 503 ? "unavailable" : "error");
      setSearchMessage(error.message);
    }

    document.getElementById("restaurants")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function chooseCategory(categoryName) {
    setSelectedCategory(categoryName);
    setSearchText("");
    void runSearch({ query: "", category: categoryName });
  }

  function chooseCity(nextCity) {
    setCity(nextCity);
    setCityMenuOpen(false);
    setActiveSearch(null);
    setSelectedCategory("");
    setSearchState("idle");
    setSearchMessage("");
    setLiveCatalogs([]);
    setDeliveryGps("");
  }

  async function handleOtpRequest(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthMessage("");
    try {
      await requestLoginOtp(phoneNumber.replace(/[\s-]/g, ""));
      setAuthMessage("Verification code sent. Enter the code received on your phone.");
    } catch (error) {
      setAuthMessage(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  const apiText = !apiHealth.reachable
    ? "API offline"
    : apiHealth.database === "connected"
      ? "Services online"
      : "Database disconnected";
  const discoveredProviders = liveCatalogs.flatMap(({ catalog }) =>
    (catalog?.["bpp/providers"] || []).map((provider) => ({ provider, bpp: catalog["bpp/descriptor"] })),
  );

  return (
    <main className="food-home application-home">
      <div className="top-ribbon"><span className={`ribbon-dot ${apiHealth.reachable && ondcStatus.configured ? "is-online" : "is-offline"}`} />TRIMURYA FOOD NETWORK<span className="ribbon-aside">{apiText.toUpperCase()} <b>/</b> ONDC B2C {ondcStatus.contractVersion || "1.2.5"} {ondcStatus.configured ? "READY" : "NOT CONFIGURED"}</span></div>

      <header className="main-header app-header">
        <a className="brand" href="#home" aria-label="Trimurya home"><span className="brand-icon">t</span><span className="brand-word">trimurya<span>.</span></span></a>
        <div className="city-picker"><button className="delivery-location" aria-expanded={cityMenuOpen} aria-haspopup="menu" onClick={() => setCityMenuOpen((open) => !open)}><span className="location-icon">LOC</span><span><small>DELIVERING TO</small><strong>{city} <b>v</b></strong></span></button>{cityMenuOpen && <div className="city-menu" role="menu"><span className="menu-caption">CHOOSE YOUR CITY</span>{cities.map((name) => <button role="menuitem" className={city === name ? "chosen" : ""} key={name} onClick={() => chooseCity(name)}>{name}<span>{city === name ? "Selected" : "Select"}</span></button>)}</div>}</div>
        <nav className={`main-nav ${mobileMenuOpen ? "mobile-open" : ""}`} aria-label="Main navigation"><a className="nav-active" href="#discover" onClick={() => setMobileMenuOpen(false)}>Discover</a><a href="#categories" onClick={() => setMobileMenuOpen(false)}>Cuisines</a><a href="#network" onClick={() => setMobileMenuOpen(false)}>About ONDC</a></nav>
        <div className="header-controls"><button className="sign-in" onClick={() => { setAuthMessage(""); setAuthOpen(true); }}>Sign in</button><div className="basket-wrap"><button className="bag-button" aria-label="Open basket" aria-expanded={basketOpen} onClick={() => setBasketOpen((open) => !open)}><BagIcon/><span>0</span></button>{basketOpen && <div className="basket-popover"><strong>Your basket is empty</strong><p>Choose a live menu to add food to your basket.</p><button onClick={() => { setBasketOpen(false); document.getElementById("categories")?.scrollIntoView({ behavior: "smooth" }); }}>Browse cuisines</button></div>}</div><button className="menu-button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)}><i/><i/></button></div>
      </header>

      <div className="app-layout" id="home">
        <aside className="app-sidebar" aria-label="Browse Trimurya">
          <div className="sidebar-label">BROWSE</div>
          <a className="sidebar-link sidebar-link-active" href="#discover"><span className="side-glyph">01</span>Discover food</a>
          <a className="sidebar-link" href="#categories"><span className="side-glyph">02</span>Cuisines</a>
          <button className="sidebar-link" onClick={() => { setAuthMessage(""); setAuthOpen(true); }}><span className="side-glyph">03</span>Your orders</button>
          <div className="sidebar-rule"/>
          <div className="sidebar-label">YOUR CITY</div>
          <div className="sidebar-city"><i/>{city}<span>v</span></div>
          <div className="sidebar-help"><span className="help-mark">?</span><strong>Food, more openly.</strong><p>Discover participating kitchens through the ONDC network.</p><a href="#network">How it works <span>-&gt;</span></a></div>
        </aside>

        <section className="app-main" aria-label="Food discovery">
          <div className="app-welcome"><div><div className="app-eyebrow">GOOD FOOD AROUND YOU</div><h1>What are you craving?</h1><p>Search participating food businesses in {city}.</p></div><div className={`service-pill ${apiHealth.reachable ? "service-up" : "service-down"}`}><i/>{apiHealth.reachable ? "App connected" : "Connecting to app"}</div></div>

          <form className="app-search" onSubmit={(event) => { event.preventDefault(); setSelectedCategory(""); void runSearch({ query: searchText, category: "" }); }}><span className="app-search-icon"/><input value={searchText} onChange={(event) => setSearchText(event.target.value)} aria-label="Search dishes and restaurants" placeholder="Search dishes, cuisines or restaurants"/><button type="button" className={`location-action ${deliveryGps ? "location-set" : ""}`} onClick={locateDeliveryAddress} disabled={locating}>{locating ? "Locating…" : deliveryGps ? "Location set ✓" : "Use my location"}</button><button type="submit" disabled={searchState === "loading"}>{searchState === "loading" ? "Searching..." : "Search"}</button></form>

          <section className="app-categories" id="categories"><div className="app-section-heading"><div><span className="app-eyebrow">BROWSE BY CRAVING</span><h2>Popular cuisines</h2></div><span className="category-count">{categories.length} categories</span></div><div className="app-category-grid">{categories.map((category) => <button type="button" aria-pressed={selectedCategory === category.name} className={`app-category ${selectedCategory === category.name ? "app-category-active" : ""}`} onClick={() => chooseCategory(category.name)} key={category.name}><span className={`app-category-icon ${category.tone}`}>{category.code}</span><span>{category.name}</span><b>-&gt;</b></button>)}</div></section>

          <section className="restaurants-section" id="restaurants"><div className="restaurants-heading"><div><span className="app-eyebrow">DISCOVER ON THE OPEN NETWORK</span><h2>{activeSearch?.category || activeSearch?.query ? "Your search" : "Restaurants near you"}</h2></div><span className={`catalogue-status ${ondcStatus.configured ? "catalogue-live" : ""}`}><i/>{ondcStatus.configured ? "ONDC B2C READY" : "ONDC SETUP REQUIRED"}</span></div>{activeSearch && <div className="active-search-line"><span>{activeSearch.category || activeSearch.query || "All food"}</span><span>{activeSearch.city}</span><button onClick={() => { setActiveSearch(null); setSelectedCategory(""); setSearchState("idle"); setSearchMessage(""); setLiveCatalogs([]); }}>Clear</button></div>}{discoveredProviders.length > 0 ? <div className="ondc-provider-grid">{discoveredProviders.map(({provider,bpp},index)=><article className="ondc-provider-card" key={`${provider.id || provider.descriptor?.name || "seller"}-${index}`}><span className="app-eyebrow">{bpp?.name || "ONDC SELLER"}</span><h3>{provider.descriptor?.name || "Seller"}</h3><p>{provider.descriptor?.short_desc || provider.descriptor?.long_desc || "Live seller catalogue"}</p><div className="ondc-provider-items">{(provider.items || []).slice(0,4).map((item)=><div key={item.id}><span>{item.descriptor?.name || item.id}</span><b>{item.price?.currency || ""} {item.price?.value || ""}</b></div>)}</div></article>)}</div> : <div className="app-empty-state"><div className="empty-icon-wrap"><span className="empty-ring ring-a"/><span className="empty-ring ring-b"/><span className="empty-search-icon"/></div><div className="app-empty-copy"><span className="app-eyebrow">{searchState === "loading" ? "SIGNED ONDC SEARCH" : "YOUR LOCAL FOOD FEED"}</span><h3>{searchState === "loading" ? "Waiting for seller catalogues…" : activeSearch ? "No live seller results yet." : "Food discovery is ready."}</h3><p>{activeSearch ? searchMessage || "Seller responses arrive asynchronously from ONDC." : ondcStatus.configured ? "Use your location and search to discover live RET11 seller catalogues." : `ONDC network onboarding is required before live seller discovery. Missing: ${(ondcStatus.missing || []).join(", ") || "participant settings"}. No sample sellers are displayed.`}</p>{!deliveryGps && <button className="app-empty-action" onClick={locateDeliveryAddress}>Set delivery location <span>-&gt;</span></button>}</div><span className="empty-state-badge">{ondcStatus.configured ? "LIVE NETWORK" : "ONBOARDING REQUIRED"}</span></div>}</section>

          <section className="network-info" id="network"><div className="network-info-symbol">T</div><div><span className="app-eyebrow">OPEN NETWORK FOR DIGITAL COMMERCE</span><h2>One app. More local choices.</h2><p>Trimurya will search participating seller apps through ONDC and show verified live menus here.</p></div><a href="https://ondc.org/" target="_blank" rel="noreferrer">About ONDC <span>-&gt;</span></a></section>
        </section>

        <aside className="app-right-rail" aria-label="App status"><section className="rail-card status-card"><div className="rail-card-head"><span className="rail-icon">i</span><span className="app-eyebrow">SERVICE STATUS</span></div><h3>{apiText}</h3><div className="status-row"><span>Website API</span><b className={apiHealth.reachable ? "status-good" : "status-bad"}>{apiHealth.reachable ? "Online" : "Offline"}</b></div><div className="status-row"><span>MongoDB</span><b className={apiHealth.database === "connected" ? "status-good" : "status-bad"}>{apiHealth.database === "connected" ? "Connected" : apiHealth.database === "checking" ? "Checking" : "Disconnected"}</b></div><div className="status-row"><span>ONDC B2C</span><b className={ondcStatus.configured ? "status-good" : "status-pending"}>{ondcStatus.configured ? "Configured" : "Needs onboarding"}</b></div></section><section className="rail-card location-card"><span className="app-eyebrow">DELIVERY AREA</span><h3>{city}</h3><p>{deliveryGps ? "Delivery location is set for this search." : "Set your GPS location before searching ONDC sellers."}</p><button onClick={locateDeliveryAddress}>{deliveryGps ? "Update location" : "Set location"} <span>-&gt;</span></button></section><section className="rail-note"><span>TRIMURYA</span><p>Built for discovering food from India's open network.</p></section></aside>
      </div>

      <footer className="app-footer"><a className="brand footer-brand" href="#home"><span className="brand-icon">t</span><span className="brand-word">trimurya<span>.</span></span></a><span>Food discovery by Trimurya Corporation Pvt. Ltd.</span><nav><a href="#network">About ONDC</a><a href="#help">Help</a><a href="#privacy">Privacy</a><Link to="/superadmin/login">Staff portal</Link></nav></footer>

      {authOpen && <div className="auth-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}><section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="auth-close" aria-label="Close sign-in" onClick={() => setAuthOpen(false)}>x</button><div className="auth-logo"><span className="brand-icon">t</span></div><span className="app-eyebrow">WELCOME TO TRIMURYA</span><h2 id="auth-title">Sign in to your account</h2><p className="auth-intro">Enter your mobile number. We will send a one-time verification code.</p><form onSubmit={handleOtpRequest}><label htmlFor="phone-number">Mobile number</label><div className="phone-input"><span>+91</span><input id="phone-number" autoComplete="tel-national" inputMode="numeric" maxLength={10} pattern="[6-9][0-9]{9}" placeholder="98765 43210" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value.replace(/\D/g, "").slice(0, 10))} required/></div><button className="auth-submit" type="submit" disabled={authBusy || phoneNumber.length !== 10}>{authBusy ? "Please wait..." : "Continue with OTP"}<span>-&gt;</span></button></form>{authMessage && <p className="auth-message" role="status">{authMessage}</p>}<p className="auth-terms">By continuing, you agree to Trimurya&apos;s Terms and Privacy Policy.</p></section></div>}
    </main>
  );
}

export default function App() {
  return <Routes>
    <Route path="/" element={<CustomerHome/>}/>
    <Route path="/:role/login" element={<StaffLoginPage/>}/>
    <Route path="/:role" element={<StaffDashboard/>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>;
}
