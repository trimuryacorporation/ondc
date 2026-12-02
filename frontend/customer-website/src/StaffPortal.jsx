import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { createStaffUser, getStaffOndcSummary, getStaffSession, listStaffUsers, loginStaff, logoutStaff, updateStaffUser } from "./api.js";

const roleLabels = { superadmin: "Super Admin", admin: "Admin", rider: "Rider" };
const roleHomes = { superadmin: "/superadmin", admin: "/admin", rider: "/rider" };

export function StaffLoginPage() {
  const { role = "admin" } = useParams();
  const navigate = useNavigate();
  const validRole = roleLabels[role] ? role : "admin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const result = await loginStaff({ role: validRole, email, password });
      navigate(roleHomes[result.user.role], { replace: true });
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <main className="staff-page"><div className="staff-login-card">
    <Link to="/" className="staff-brand"><span className="brand-icon">t</span><span>trimurya<span>.</span></span></Link>
    <span className="app-eyebrow">TRIMURYA OPERATIONS</span><h1>{roleLabels[validRole]} sign in</h1>
    <p>Use the {roleLabels[validRole].toLowerCase()} account created for your team.</p>
    <form onSubmit={submit} className="staff-form"><label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254}/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={128}/></label><button className="staff-primary" disabled={busy}>{busy ? "Signing in…" : `Continue as ${roleLabels[validRole]}`}<span>→</span></button></form>
    {message && <div className="staff-alert" role="alert">{message}</div>}
    <div className="staff-role-links"><span>Sign in as</span>{Object.entries(roleLabels).map(([key,label])=><Link key={key} to={`/${key}/login`}>{label}</Link>)}</div>
    <Link className="staff-back" to="/">← Back to food discovery</Link>
  </div><div className="staff-side"><div className="staff-side-mark">T</div><span>TRIMURYA CORPORATION PVT. LTD.</span><h2>One operations space.<br/>Every team in sync.</h2><p>Secure access for food network operations.</p></div></main>;
}

export function StaffDashboard() {
  const { role = "admin" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "admin" });
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState(null);
  const [updatingId, setUpdatingId] = useState("");

  useEffect(() => {
    let active = true;
    getStaffSession().then(({ user }) => {
      if (!active) return;
      setSession(user);
      if (user.role !== role) navigate(roleHomes[user.role], { replace: true });
    }).catch(error => {
      if (!active) return;
      if (error.status === 503) setNotice(error.message);
      else navigate(`/${role}/login`, { replace: true, state: { from: location.pathname } });
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [role, navigate, location.pathname]);

  useEffect(() => {
    if (role !== "superadmin" || !session) return;
    listStaffUsers().then(({ users: rows }) => setUsers(rows)).catch(error => setNotice(error.message));
  }, [role, session]);

  useEffect(() => {
    if (!session || role === "rider") return;
    getStaffOndcSummary().then(setSummary).catch(error => setNotice(error.message));
  }, [role, session]);

  async function submitStaff(event) {
    event.preventDefault(); setSaving(true); setNotice("");
    try {
      await createStaffUser(form);
      setNotice(`${roleLabels[form.role]} account created.`);
      setForm({ name: "", email: "", password: "", role: form.role });
      const result = await listStaffUsers(); setUsers(result.users);
    } catch (error) { setNotice(error.message); }
    finally { setSaving(false); }
  }

  async function toggleStaff(user) {
    setUpdatingId(user.id); setNotice("");
    try {
      const { user: updated } = await updateStaffUser(user.id, { isActive: !user.isActive });
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(`${updated.name} account ${updated.isActive ? "enabled" : "disabled"}.`);
    } catch (error) { setNotice(error.message); }
    finally { setUpdatingId(""); }
  }

  async function signOut() { await logoutStaff().catch(()=>{}); navigate(`/${role}/login`, { replace: true }); }
  if (loading) return <main className="staff-loading">Checking secure session…</main>;
  if (!session) return <Navigate to={`/${role}/login`} replace/>;

  return <main className="staff-dashboard"><aside className="staff-nav"><Link to="/" className="staff-brand"><span className="brand-icon">t</span><span>trimurya<span>.</span></span></Link><div className="staff-nav-caption">WORKSPACE</div><div className="staff-nav-item active">Overview</div>{role === "superadmin" && <div className="staff-nav-item">Team accounts</div>}<div className="staff-nav-bottom"><div className="staff-avatar">{session.name?.slice(0,1).toUpperCase()}</div><div><strong>{session.name}</strong><small>{roleLabels[session.role]}</small></div><button onClick={signOut}>Sign out</button></div></aside>
    <section className="staff-content"><header className="staff-topbar"><div><span className="app-eyebrow">TRIMURYA / {roleLabels[role]?.toUpperCase()}</span><h1>{role === "superadmin" ? "Platform overview" : role === "admin" ? "Operations workspace" : "Rider workspace"}</h1></div><span className="staff-secure">● Secure session</span></header>
      {notice && <div className="staff-alert" role="status">{notice}</div>}
      <section className="staff-welcome"><span className="app-eyebrow">SIGNED IN AS {roleLabels[role]?.toUpperCase()}</span><h2>Welcome, {session.name}</h2><p>Your account is authenticated. Operational modules will appear as they are connected to verified platform data.</p></section>
      {role !== "rider" && summary && <section className="staff-metrics"><article><span>ONDC environment</span><strong>{summary.ondc.environment.toUpperCase()}</strong><small>{summary.ondc.configured ? "Buyer settings ready" : "Onboarding settings missing"}</small></article><article><span>Network transactions</span><strong>{summary.transactions}</strong><small>Recorded in MongoDB</small></article><article><span>Verified callbacks</span><strong>{summary.callbacks}</strong><small>Recorded in MongoDB</small></article></section>}
      {role === "superadmin" && <section className="staff-panel"><div className="staff-panel-heading"><div><span className="app-eyebrow">ACCESS MANAGEMENT</span><h2>Create and manage team accounts</h2></div><span>{users.length} accounts</span></div><form className="staff-create-form" onSubmit={submitStaff}><label>Full name<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required minLength={2} maxLength={80}/></label><label>Email<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required maxLength={254}/></label><label>Temporary password<input type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required minLength={8} maxLength={128}/></label><label>Role<select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}><option value="admin">Admin</option><option value="rider">Rider</option></select></label><button className="staff-primary" disabled={saving}>{saving ? "Creating…" : "Create account"}<span>＋</span></button></form><div className="staff-users"><div className="staff-user-row staff-user-head"><span>Name</span><span>Email</span><span>Role</span><span>Status</span><span>Manage</span></div>{users.map(user=><div className="staff-user-row" key={user.id}><span>{user.name}</span><span>{user.email}</span><span>{roleLabels[user.role] || user.role}</span><span>{user.isActive ? "Active" : "Disabled"}</span><span>{user.role === "superadmin" ? <small>Protected</small> : <button className="staff-inline-action" disabled={updatingId===user.id} onClick={()=>void toggleStaff(user)}>{updatingId===user.id ? "Saving…" : user.isActive ? "Disable" : "Enable"}</button>}</span></div>)}{users.length===0 && <p className="staff-no-users">No team accounts available yet.</p>}</div></section>}
      {role === "admin" && <section className="staff-panel staff-role-panel"><span className="staff-role-mark">A</span><div><span className="app-eyebrow">OPERATIONS CONTROL</span><h2>Network activity</h2><p>Transaction and callback totals above update from MongoDB. Access to staff account administration remains with Super Admin.</p><div className="staff-ondc-config">{summary?.ondc.configured ? "ONDC participant settings are present." : `ONDC setup incomplete: ${(summary?.ondc.missing || []).join(", ") || "checking settings"}.`}</div></div></section>}
      {role === "rider" && <section className="staff-panel staff-role-panel"><span className="staff-role-mark">R</span><div><span className="app-eyebrow">RIDER PROFILE</span><h2>{session.name}</h2><p>Signed in with the active rider account {session.email}. This buyer app does not assign or override seller delivery fulfillment; rider tasks will appear when the connected fulfillment system supplies them.</p></div></section>}
    </section></main>;
}
