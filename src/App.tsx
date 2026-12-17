import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, CarFront, Check, ChevronRight,
  CircleDollarSign, ClipboardList, CreditCard, Gauge, LayoutDashboard, LogOut, Pencil, Trash2,
  Menu, Plus, Receipt, Settings, ShieldCheck, Users, Wallet, Wrench, X
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { Database } from './types/database';

type Driver = Database['public']['Tables']['drivers']['Row'];
type Rental = Database['public']['Tables']['rentals']['Row'];
type Payment = Database['public']['Tables']['payments']['Row'];
type Expense = Database['public']['Tables']['expenses']['Row'];
type VehicleSettings = Database['public']['Tables']['settings']['Row'];
type Tab = 'dashboard' | 'drivers' | 'rentals' | 'accounts' | 'expenses' | 'vehicle' | 'reports';
type Period = 'today' | 'week' | 'month' | 'all';

const money = (value: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value || 0);
const dateLabel = (value: string) => new Date(value).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
const localDateTime = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const isInPeriod = (value: string, period: Period) => {
  const date = new Date(value);
  const now = new Date();
  if (period === 'all') return true;
  if (period === 'today') return date >= startOfDay(now);
  if (period === 'week') {
    const monday = startOfDay(now);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return date >= monday;
  }
  return date >= new Date(now.getFullYear(), now.getMonth(), 1);
};

const navItems: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Resumen', icon: LayoutDashboard },
  { id: 'drivers', label: 'Conductores', icon: Users },
  { id: 'rentals', label: 'Registro diario', icon: ClipboardList },
  { id: 'accounts', label: 'Cuenta corriente', icon: Wallet },
  { id: 'expenses', label: 'Gastos', icon: Receipt },
  { id: 'vehicle', label: 'Vehículo', icon: CarFront },
  { id: 'reports', label: 'Informes', icon: Activity }
];

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [period, setPeriod] = useState<Period>('month');
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<VehicleSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  const loadData = useCallback(async () => {
    if (!supabase || !session) return;
    setLoading(true);
    setError('');
    const [d, r, p, e, s] = await Promise.all([
      supabase.from('drivers').select('*').order('created_at'),
      supabase.from('rentals').select('*').order('started_at', { ascending: false }),
      supabase.from('payments').select('*').order('paid_at', { ascending: false }),
      supabase.from('expenses').select('*').order('incurred_at', { ascending: false }),
      supabase.from('settings').select('*').limit(1).maybeSingle()
    ]);
    const firstError = d.error || r.error || p.error || e.error || s.error;
    if (firstError) setError(firstError.message);
    setDrivers(d.data || []);
    setRentals(r.data || []);
    setPayments(p.data || []);
    setExpenses(e.data || []);
    let vehicleSettings = s.data;
    if (!s.error && !vehicleSettings) {
      const inserted = await supabase.from('settings').insert({ id: '00000000-0000-0000-0000-000000000001', vehicle_name: 'Vehículo Uber', hourly_rate: 0, currency: 'ARS' }).select().single();
      if (inserted.data) vehicleSettings = inserted.data;
      if (inserted.error && !inserted.error.message.includes('duplicate')) setError(inserted.error.message);
    }
    if (vehicleSettings) setSettings(vehicleSettings);
    setLoading(false);
  }, [session]);

  useEffect(() => { void loadData(); }, [loadData]);

  const filteredRentals = useMemo(() => rentals.filter(x => isInPeriod(x.started_at, period)), [rentals, period]);
  const filteredPayments = useMemo(() => payments.filter(x => isInPeriod(x.paid_at, period)), [payments, period]);
  const filteredExpenses = useMemo(() => expenses.filter(x => isInPeriod(x.incurred_at, period)), [expenses, period]);
  const totals = useMemo(() => ({
    accrued: filteredRentals.reduce((a, x) => a + Number(x.total_amount || 0), 0),
    collected: filteredPayments.reduce((a, x) => a + Number(x.amount || 0), 0),
    spent: filteredExpenses.reduce((a, x) => a + Number(x.amount || 0), 0),
    hours: filteredRentals.reduce((a, x) => a + Number(x.hours || 0), 0)
  }), [filteredRentals, filteredPayments, filteredExpenses]);
  const totalDebt = drivers.reduce((acc, driver) => {
    const due = rentals.filter(x => x.driver_id === driver.id).reduce((a, x) => a + Number(x.total_amount || 0), 0);
    const paid = payments.filter(x => x.driver_id === driver.id).reduce((a, x) => a + Number(x.amount || 0), 0);
    return acc + Math.max(0, due - paid);
  }, 0);

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true); setAuthError('');
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) setAuthError(signInError.message);
    setAuthBusy(false);
  };

  const notify = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 3500);
  };

  if (!isSupabaseConfigured) return <SetupScreen />;
  if (!authReady) return <div className="loading-screen"><div className="brand-mark"><CarFront /></div><span>Cargando AutoControl...</span></div>;
  if (!session) return <LoginScreen email={email} setEmail={setEmail} password={password} setPassword={setPassword} onSubmit={handleLogin} error={authError} busy={authBusy} />;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand"><div className="brand-mark"><CarFront size={22} /></div><div><strong>AutoControl</strong><span>GESTIÓN VEHICULAR</span></div><button className="icon-button close-nav" onClick={() => setMobileNav(false)} aria-label="Cerrar menú"><X size={18}/></button></div>
        <div className="sidebar-label">MENÚ PRINCIPAL</div>
        <nav>{navItems.map(item => <button key={item.id} className={`nav-link ${tab === item.id ? 'active' : ''}`} onClick={() => { setTab(item.id); setMobileNav(false); }}><item.icon size={18}/><span>{item.label}</span>{tab === item.id && <ChevronRight size={15} className="nav-chevron"/>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="secure-note"><ShieldCheck size={16}/><span>Acceso privado de administrador</span></div><button className="nav-link logout" onClick={() => supabase?.auth.signOut()}><LogOut size={18}/><span>Cerrar sesión</span></button></div>
      </aside>
      {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Cerrar menú"/>}
      <main className="main-area">
        <header className="topbar"><div className="topbar-left"><button className="icon-button menu-button" onClick={() => setMobileNav(true)} aria-label="Abrir menú"><Menu/></button><div><div className="eyebrow">ADMINISTRACIÓN / {navItems.find(x => x.id === tab)?.label.toUpperCase()}</div><h1>{navItems.find(x => x.id === tab)?.label}</h1></div></div><div className="topbar-right"><span className="live-dot"/> <span className="admin-label">Administrador</span><div className="avatar">AD</div></div></header>
        <section className="page-content">
          {error && <div className="alert error"><span>{error}</span><button onClick={() => setError('')}><X size={16}/></button></div>}
          {notice && <div className="toast"><Check size={17}/>{notice}</div>}
          {loading && <div className="inline-loading">Actualizando información…</div>}
          {tab === 'dashboard' && <Dashboard drivers={drivers} rentals={filteredRentals} payments={filteredPayments} expenses={filteredExpenses} totals={totals} totalDebt={totalDebt} allRentals={rentals} allPayments={payments} period={period} setPeriod={setPeriod} onNavigate={setTab}/>}
          {tab === 'drivers' && <DriversPage drivers={drivers} onRefresh={loadData} notify={notify} setError={setError}/>}
          {tab === 'rentals' && <RentalsPage drivers={drivers.filter(x => x.active)} rentals={rentals} payments={payments} settings={settings} onRefresh={loadData} notify={notify} setError={setError}/>}
          {tab === 'accounts' && <AccountsPage drivers={drivers} rentals={rentals} payments={payments} onRefresh={loadData} notify={notify} setError={setError}/>}
          {tab === 'expenses' && <ExpensesPage expenses={expenses} onRefresh={loadData} notify={notify} setError={setError}/>}
          {tab === 'vehicle' && <VehiclePage settings={settings} onRefresh={loadData} notify={notify} setError={setError}/>}
          {tab === 'reports' && <ReportsPage drivers={drivers} rentals={rentals} payments={payments} expenses={expenses}/>}
        </section>
        <footer className="footer"><span>AutoControl Uber <b>•</b> Panel de administración</span><span>Datos sincronizados con Supabase</span></footer>
      </main>
    </div>
  );
}

function LoginScreen(props: { email: string; setEmail: (v: string) => void; password: string; setPassword: (v: string) => void; onSubmit: (e: FormEvent) => void; error: string; busy: boolean }) {
  return <div className="auth-layout"><div className="auth-decoration"><div className="auth-logo"><div className="brand-mark"><CarFront/></div><span>AutoControl</span></div><div className="auth-message"><span className="kicker">CONTROL TOTAL, EN UN SOLO LUGAR</span><h1>Tu vehículo.<br/><em>Tus números.</em><br/>Tu control.</h1><p>Administrá alquileres, cobros y gastos de forma simple y ordenada.</p><div className="auth-stat"><div className="stat-icon"><Gauge/></div><span>Gestión clara del rendimiento de tu vehículo</span></div></div><div className="auth-deco-bottom">AUTO CONTROL · GESTIÓN VEHICULAR</div></div><div className="auth-form-side"><form className="login-card" onSubmit={props.onSubmit}><div className="login-icon"><ShieldCheck/></div><span className="kicker">BIENVENIDO</span><h2>Ingresar al panel</h2><p>Accedé con tu cuenta de administrador.</p><label>Correo electrónico<input type="email" autoComplete="username" required value={props.email} onChange={e => props.setEmail(e.target.value)} placeholder="tu@email.com"/></label><label>Contraseña<input type="password" autoComplete="current-password" required value={props.password} onChange={e => props.setPassword(e.target.value)} placeholder="Tu contraseña"/></label>{props.error && <div className="alert error">{props.error}</div>}<button className="primary-button full" disabled={props.busy}>{props.busy ? 'Ingresando…' : 'Ingresar'} <ChevronRight size={17}/></button><div className="login-foot"><ShieldCheck size={14}/> Acceso exclusivo para el administrador</div></form></div></div>;
}

function SetupScreen() {
  return <div className="setup-screen"><div className="brand-mark"><Wrench/></div><span className="kicker">CONFIGURACIÓN PENDIENTE</span><h1>Conectemos AutoControl</h1><p>La aplicación ya está preparada. Falta cargar las variables de conexión de Supabase en el entorno de publicación para habilitar el acceso.</p><div className="setup-steps"><span>1</span><div><b>Conexión con Supabase</b><small>URL del proyecto y clave pública de cliente.</small></div></div><div className="setup-steps"><span>2</span><div><b>Acceso del administrador</b><small>La cuenta se habilitará de forma privada, sin registro público.</small></div></div></div>;
}

function Dashboard({ drivers, rentals, payments, expenses, totals, totalDebt, allRentals, allPayments, period, setPeriod, onNavigate }: { drivers: Driver[]; rentals: Rental[]; payments: Payment[]; expenses: Expense[]; totals: { accrued: number; collected: number; spent: number; hours: number }; totalDebt: number; allRentals: Rental[]; allPayments: Payment[]; period: Period; setPeriod: (value: Period) => void; onNavigate: (tab: Tab) => void }) {
  const driverStats = drivers.filter((d: Driver) => d.active).map((d: Driver) => {
    const dr = allRentals.filter((x: Rental) => x.driver_id === d.id);
    const dp = allPayments.filter((x: Payment) => x.driver_id === d.id);
    const due = dr.reduce((a: number, x: Rental) => a + Number(x.total_amount || 0), 0);
    const paid = dp.reduce((a: number, x: Payment) => a + Number(x.amount || 0), 0);
    return { ...d, hours: dr.reduce((a: number, x: Rental) => a + Number(x.hours || 0), 0), due, paid, debt: Math.max(0, due - paid) };
  });
  const cashIncome = payments.filter((p: Payment) => (p.payment_method || '').toLowerCase().includes('efectivo')).reduce((sum: number, p: Payment) => sum + Number(p.amount || 0), 0);
  const transferIncome = payments.filter((p: Payment) => (p.payment_method || '').toLowerCase().includes('transferencia')).reduce((sum: number, p: Payment) => sum + Number(p.amount || 0), 0);
  const otherIncome = payments.filter((p: Payment) => !['efectivo','transferencia'].some(method => (p.payment_method || '').toLowerCase().includes(method))).reduce((sum: number, p: Payment) => sum + Number(p.amount || 0), 0);
  const periodLabels: Record<Period, string> = { today: 'Hoy', week: 'Esta semana', month: 'Este mes', all: 'Todo' };
  return <><div className="welcome-row"><div><h2>Panel general</h2><p>Un vistazo a la actividad de tu vehículo.</p></div><div className="period-switch">{(['today','week','month','all'] as Period[]).map(p => <button key={p} className={period === p ? 'selected' : ''} onClick={() => setPeriod(p)}>{periodLabels[p]}</button>)}</div></div>
    <div className="metric-grid">
      <Metric title="Ingresos generados" value={money(totals.accrued)} detail="Alquileres registrados" icon={CircleDollarSign} tone="green"/>
      <Metric title="Cobros recibidos" value={money(totals.collected)} detail="Pagos efectivamente cobrados" icon={Wallet} tone="green"/>
      <Metric title="Gastos del vehículo" value={money(totals.spent)} detail="Gastos registrados" icon={Receipt} tone="red"/>
      <Metric title="Deuda pendiente" value={money(totalDebt)} detail="Saldo acumulado de conductores" icon={CreditCard} tone="blue"/>
    </div>
    <div className="summary-strip"><div><span>Horas alquiladas · {periodLabels[period]}</span><strong>{totals.hours.toLocaleString('es-AR', { maximumFractionDigits: 1 })} h</strong></div><div><span>Resultado de caja · {periodLabels[period]}</span><strong className={totals.collected - totals.spent >= 0 ? 'positive' : 'negative'}>{money(totals.collected - totals.spent)}</strong><small>Cobros reales menos gastos</small></div><div><span>Resultado devengado</span><strong>{money(totals.accrued - totals.spent)}</strong><small>Alquileres generados menos gastos</small></div></div>
    <div className="payment-breakdown">
      <div className="payment-breakdown-heading"><h3>Detalle de cobros</h3><span>{periodLabels[period]}</span></div>
      <div className="payment-breakdown-grid">
        <div className="payment-method-card cash"><span>Ingresos en efectivo</span><strong>{money(cashIncome)}</strong></div>
        <div className="payment-method-card transfer"><span>Ingresos por transferencia</span><strong>{money(transferIncome)}</strong></div>
        <div className="payment-method-card other"><span>Otros medios de pago</span><strong>{money(otherIncome)}</strong></div>
      </div>
    </div>
    <div className="section-heading"><div><h3>Rendimiento por conductor</h3><p>Saldo histórico de cada cuenta corriente.</p></div><button className="text-button" onClick={() => onNavigate('accounts')}>Ver cuentas <ChevronRight size={15}/></button></div>
    <div className="driver-card-grid">{driverStats.length ? driverStats.map((d: any, i: number) => <div className="driver-summary-card" key={d.id}><div className="driver-card-top"><div className={`driver-avatar avatar-${i % 2}`}>{d.name.slice(0,1).toUpperCase()}</div><div className="driver-name"><b>{d.name}</b><span>Conductor activo</span></div><span className={`debt-pill ${d.debt > 0 ? 'owing' : 'clear'}`}>{d.debt > 0 ? 'Con deuda' : 'Al día'}</span></div><div className="driver-numbers"><div><span>Horas</span><b>{d.hours.toFixed(1)} h</b></div><div><span>Ingreso generado</span><b>{money(d.due)}</b></div><div><span>Pagado</span><b>{money(d.paid)}</b></div></div><div className="driver-balance"><span>Deuda pendiente</span><strong>{money(d.debt)}</strong></div></div>) : <EmptyState text="Todavía no hay conductores cargados." action="Agregar conductor" onClick={() => onNavigate('drivers')}/>}</div>
    <div className="section-heading"><div><h3>Actividad reciente</h3><p>Últimos movimientos registrados.</p></div><button className="text-button" onClick={() => onNavigate('rentals')}>Ver registros <ChevronRight size={15}/></button></div>
    <div className="table-card"><RecentActivity rentals={rentals} payments={payments} expenses={expenses}/></div>
  </>;
}

function Metric({ title, value, detail, icon: Icon, tone }: any) { return <div className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={20}/></div><span className="metric-title">{title}</span><strong>{value}</strong><small>{detail}</small></div>; }
function EmptyState({ text, action, onClick }: any) { return <div className="empty-state"><div className="empty-icon"><ClipboardList/></div><p>{text}</p>{action && <button className="secondary-button" onClick={onClick}><Plus size={15}/>{action}</button>}</div>; }

function DriversPage({ drivers, onRefresh, notify, setError }: any) {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const addDriver = async (e: FormEvent) => {
    e.preventDefault(); if (!supabase) return; setBusy(true);
    const { error } = await supabase.from('drivers').insert({ name: name.trim(), notes: notes.trim() || null });
    if (error) setError(error.message); else { setName(''); setNotes(''); notify('Conductor agregado correctamente.'); await onRefresh(); }
    setBusy(false);
  };
  const toggle = async (driver: Driver) => {
    if (!supabase) return;
    const { error } = await supabase.from('drivers').update({ active: !driver.active }).eq('id', driver.id);
    if (error) setError(error.message); else { notify(driver.active ? 'Conductor desactivado.' : 'Conductor activado.'); await onRefresh(); }
  };
  return <><div className="page-intro"><div><h2>Conductores</h2><p>Administrá quiénes utilizan el vehículo y su estado.</p></div><span className="count-tag">{drivers.length} registrados</span></div><div className="content-two-col"><form className="form-card" onSubmit={addDriver}><h3><Plus size={18}/> Nuevo conductor</h3><label>Nombre y apellido<input required value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Juan Pérez"/></label><label>Notas (opcional)<textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Información adicional"/></label><button className="primary-button" disabled={busy}>Guardar conductor</button></form><div className="list-card"><div className="card-heading"><h3>Listado de conductores</h3><span>{drivers.length} total</span></div>{drivers.length ? drivers.map((d: Driver) => <div className="list-row" key={d.id}><div className="driver-avatar">{d.name.slice(0,1).toUpperCase()}</div><div className="list-main"><b>{d.name}</b><small>{d.notes || 'Sin notas'}</small></div><span className={`status-tag ${d.active ? 'status-active' : 'status-off'}`}>{d.active ? 'Activo' : 'Inactivo'}</span><button className="small-button" onClick={() => toggle(d)}>{d.active ? 'Desactivar' : 'Activar'}</button></div>) : <EmptyState text="Agregá el primer conductor para comenzar."/>}</div></div></>;
}

function RentalsPage({ drivers, rentals, payments, settings, onRefresh, notify, setError }: any) {
  const [driverId, setDriverId] = useState('');
  const [rentalDate, setRentalDate] = useState(localDateTime().slice(0, 10));
  const [rate, setRate] = useState(String(settings?.hourly_rate || ''));
  const [notes, setNotes] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('pending');
  const [paymentMethod, setPaymentMethod] = useState('Efectivo');
  const [busy, setBusy] = useState(false);
  const [durationPreset, setDurationPreset] = useState<number | null>(null);
  useEffect(() => { if (settings?.hourly_rate) setRate(String(settings.hourly_rate)); }, [settings?.hourly_rate]);
  const hours = durationPreset ?? 0;
  const total = hours * Number(rate || 0);
  const incomeTotal = rentals.reduce((sum: number, rental: Rental) => sum + Number(rental.total_amount || 0), 0);
  const editRental = async (r: Rental) => {
    const day=window.prompt('Día (AAAA-MM-DD)',r.started_at.slice(0,10)); if(day===null)return;
    const hours=Number(window.prompt('Horas (1 a 6)',String(r.hours)));
    const hourlyRate=Number(window.prompt('Tarifa por hora',String(r.hourly_rate)));
    if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(day)||!Number.isInteger(hours)||hours<1||hours>6||hourlyRate<=0){setError('Revisá el día, las horas y la tarifa.');return;}
    const amount=hours*hourlyRate;
    const currentPayment=payments.find((p:Payment)=>p.notes?.includes(r.id));
    const status=window.prompt('Estado: escribí PAGADO o DEUDA',currentPayment?'PAGADO':'DEUDA'); if(status===null)return;
    const normalized=status.trim().toUpperCase();
    if(!['PAGADO','DEUDA'].includes(normalized)){setError('Indicá PAGADO o DEUDA.');return;}
    let method=currentPayment?.payment_method || 'Efectivo';
    if(normalized==='PAGADO'){const chosen=window.prompt('Medio de pago: Efectivo, Transferencia, Mercado Pago, Tarjeta u Otro',method);if(chosen===null)return;method=chosen;}
    const start=new Date(day+'T00:00:00'); const end=new Date(start.getTime()+hours*3600000);
    const updated=await supabase!.from('rentals').update({started_at:start.toISOString(),ended_at:end.toISOString(),hourly_rate:hourlyRate}).eq('id',r.id);
    if(updated.error){setError(updated.error.message);return;}
    if(normalized==='PAGADO'){
      if(currentPayment){const p=await supabase!.from('payments').update({amount, payment_method:method, paid_at:new Date().toISOString(), notes:'Alquiler '+r.id+' · Pago del día '+day}).eq('id',currentPayment.id);if(p.error){setError(p.error.message);return;}}
      else {const p=await supabase!.from('payments').insert({driver_id:r.driver_id,amount,paid_at:new Date().toISOString(),payment_method:method,notes:'Alquiler '+r.id+' · Pago del día '+day});if(p.error){setError(p.error.message);return;}}
    } else if(currentPayment){const p=await supabase!.from('payments').delete().eq('id',currentPayment.id);if(p.error){setError(p.error.message);return;}}
    notify('Alquiler y estado de pago actualizados.'); await onRefresh();
  };
  const deleteRental = async (r: Rental) => { if (!window.confirm('¿Eliminar este alquiler?')) return; const linked = payments.filter((p: Payment) => p.notes?.includes(r.id)); for (const p of linked) { const d = await supabase!.from('payments').delete().eq('id', p.id); if (d.error) { setError(d.error.message); return; } } const d = await supabase!.from('rentals').delete().eq('id', r.id); if (d.error) setError(d.error.message); else { notify('Alquiler eliminado.'); await onRefresh(); } };
  const addRental = async (e: FormEvent) => {
    e.preventDefault(); if (!supabase) return;
    if (!driverId) { setError('Seleccioná un conductor.'); return; }
    if (!rentalDate || hours < 1 || hours > 6) { setError('Seleccioná el día y una duración de 1 a 6 horas.'); return; }
    if (paymentStatus === 'paid' && !paymentMethod) { setError('Seleccioná el medio de pago.'); return; }
    setBusy(true);
    const startDate = new Date(`${rentalDate}T00:00:00`);
    const endDate = new Date(startDate.getTime() + hours * 3600000);
    const { data: rental, error } = await supabase.from('rentals').insert({ driver_id: driverId, started_at: startDate.toISOString(), ended_at: endDate.toISOString(), hourly_rate: Number(rate), notes: notes.trim() || null }).select().single();
    if (error) {
      setError(error.message);
    } else {
      if (paymentStatus === 'paid' && rental) {
        const { error: paymentError } = await supabase.from('payments').insert({
          driver_id: driverId,
          amount: total,
          paid_at: new Date().toISOString(),
          payment_method: paymentMethod,
          notes: `Alquiler ${rental.id} · Pago del día ${rentalDate}`
        });
        if (paymentError) setError(`El alquiler quedó registrado, pero no se pudo registrar el pago: ${paymentError.message}`);
      }
      setNotes('');
      setRentalDate(localDateTime().slice(0, 10));
      setDurationPreset(null);
      setPaymentStatus('pending');
      setPaymentMethod('Efectivo');
      notify(paymentStatus === 'paid' ? 'Alquiler y pago registrados correctamente.' : 'Alquiler registrado como pendiente de pago.');
      await onRefresh();
    }
    setBusy(false);
  };
  return <><div className="page-intro"><div><h2>Registro diario</h2><p>Indicá el día, las horas y si el alquiler fue pagado o quedó pendiente.</p></div><span className="count-tag">{rentals.length} registros</span></div><div className="metric-grid three rental-income-grid"><Metric title="Ingreso total generado" value={money(incomeTotal)} detail="Suma de todos los alquileres registrados" icon={CircleDollarSign} tone="blue"/><Metric title="Horas alquiladas" value={rentals.reduce((sum: number, rental: Rental) => sum + Number(rental.hours || 0), 0).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' h'} detail="Total acumulado" icon={Gauge} tone="green"/><Metric title="Alquileres registrados" value={String(rentals.length)} detail="Movimientos cargados" icon={ClipboardList} tone="orange"/></div><div className="content-two-col rental-layout"><form className="form-card" onSubmit={addRental}><h3><ClipboardList size={18}/> Registrar alquiler</h3><label>Conductor<select required value={driverId} onChange={e => setDriverId(e.target.value)}><option value="">Seleccionar conductor</option>{drivers.map((d: Driver) => <option value={d.id} key={d.id}>{d.name}</option>)}</select></label><label>Día del alquiler<input type="date" required value={rentalDate} onChange={e => setRentalDate(e.target.value)}/></label><div className="duration-picker"><span>Cantidad de horas</span><div className="duration-options">{[1, 2, 3, 4, 5, 6].map(value => <button type="button" key={value} className={durationPreset === value ? 'selected' : ''} onClick={() => setDurationPreset(value)}>{value} h</button>)}</div></div><label>Tarifa por hora (ARS)<input type="number" min="0" step="0.01" required value={rate} onChange={e => setRate(e.target.value)} placeholder="Ej. 5000"/></label><div className="payment-status-picker"><span>Estado del alquiler</span><div className="payment-status-options"><button type="button" className={paymentStatus === 'paid' ? 'selected paid' : ''} onClick={() => setPaymentStatus('paid')}><Check size={15}/> Pagó</button><button type="button" className={paymentStatus === 'pending' ? 'selected pending' : ''} onClick={() => setPaymentStatus('pending')}><CreditCard size={15}/> Queda en deuda</button></div></div>{paymentStatus === 'paid' && <label>Medio de pago<select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>{['Efectivo','Transferencia','Mercado Pago','Tarjeta','Otro'].map(method => <option key={method}>{method}</option>)}</select></label>}<label>Observaciones (opcional)<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Detalle del turno"/></label><div className="calculation-box"><div><span>Duración</span><b>{hours > 0 ? hours.toFixed(0) : '0'} h</b></div><div><span>Total a cobrar</span><strong>{money(total)}</strong></div></div><button className="primary-button" disabled={busy || hours < 1 || Number(rate) <= 0}>{busy ? 'Guardando…' : 'Guardar alquiler'}</button></form><div className="table-card"><div className="card-heading"><h3>Últimos alquileres</h3><span>{rentals.length} total</span></div><div className="table-scroll"><table><thead><tr><th>Conductor</th><th>Día</th><th>Horas</th><th>Importe</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{rentals.slice(0, 20).map((r: Rental) => { const paid = payments.filter((p: Payment) => p.driver_id === r.driver_id && Boolean(p.notes?.includes(r.id))).reduce((sum: number, p: Payment) => sum + Number(p.amount || 0), 0); const isPaid = paid >= Number(r.total_amount || 0); return <tr key={r.id}><td>{drivers.find((d: Driver) => d.id === r.driver_id)?.name || 'Conductor'}</td><td>{dateLabel(r.started_at)}</td><td>{Number(r.hours || 0).toFixed(1)} h</td><td className="cell-strong">{money(Number(r.total_amount || 0))}</td><td><span className={`status-tag ${isPaid ? 'status-active' : 'status-off'}`}>{isPaid ? 'Pagado' : 'Pendiente'}</span></td><td><div className='row-actions'><button type='button' onClick={()=>editRental(r)} title='Editar'><Pencil size={14}/></button><button type='button' onClick={()=>deleteRental(r)} title='Eliminar'><Trash2 size={14}/></button></div></td></tr>; })}{!rentals.length && <tr><td colSpan={6} className="empty-cell">Todavía no hay alquileres.</td></tr>}</tbody></table></div></div></div></>;
}
function AccountsPage({ drivers, rentals, payments, onRefresh, notify, setError }: any) {
  const [selected, setSelected] = useState('all');
  const [driverId, setDriverId] = useState('');
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(localDateTime);
  const [method, setMethod] = useState('Transferencia');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = drivers.map((d: Driver) => {
    const dr = rentals.filter((x: Rental) => x.driver_id === d.id);
    const dp = payments.filter((x: Payment) => x.driver_id === d.id);
    const due = dr.reduce((a: number, x: Rental) => a + Number(x.total_amount || 0), 0);
    const paid = dp.reduce((a: number, x: Payment) => a + Number(x.amount || 0), 0);
    return { ...d, due, paid, balance: due - paid, hours: dr.reduce((a: number, x: Rental) => a + Number(x.hours || 0), 0) };
  });
  const recordPayment = async (e: FormEvent) => {
    e.preventDefault(); if (!supabase) return; setBusy(true);
    const { error } = await supabase.from('payments').insert({ driver_id: driverId, amount: Number(amount), paid_at: new Date(paidAt).toISOString(), payment_method: method, notes: notes.trim() || null });
    if (error) setError(error.message); else { setAmount(''); setNotes(''); notify('Pago registrado en la cuenta corriente.'); await onRefresh(); }
    setBusy(false);
  };
  const visiblePayments = payments.filter((p: Payment) => selected === 'all' || p.driver_id === selected);
  return <><div className="page-intro"><div><h2>Cuenta corriente</h2><p>Separá lo generado por alquileres de los pagos efectivamente recibidos.</p></div></div><div className="account-summary">{[{label:'Total generado',value:rows.reduce((a: number,x:any)=>a+x.due,0)},{label:'Total cobrado',value:rows.reduce((a: number,x:any)=>a+x.paid,0)},{label:'Deuda acumulada',value:rows.reduce((a: number,x:any)=>a+x.balance,0)}].map(x => <div key={x.label}><span>{x.label}</span><b>{money(x.value)}</b></div>)}</div><div className="section-heading"><div><h3>Saldo por conductor</h3><p>Balance acumulado desde el primer registro.</p></div></div><div className="account-grid">{rows.map((d:any) => <div className="account-card" key={d.id}><div className="account-card-head"><div className="driver-avatar">{d.name.slice(0,1).toUpperCase()}</div><b>{d.name}</b><span className={`debt-pill ${d.balance > 0 ? 'owing' : 'clear'}`}>{d.balance > 0 ? 'Pendiente' : 'Al día'}</span></div><div className="account-card-balance"><small>Saldo pendiente</small><strong>{money(d.balance)}</strong></div><div className="account-line"><span>Alquileres generados</span><b>{money(d.due)}</b></div><div className="account-line"><span>Pagos recibidos</span><b>{money(d.paid)}</b></div><div className="account-line"><span>Horas registradas</span><b>{d.hours.toFixed(1)} h</b></div></div>)}</div><div className="content-two-col account-lower"><form className="form-card" onSubmit={recordPayment}><h3><Wallet size={18}/> Registrar un pago</h3><label>Conductor<select required value={driverId} onChange={e => setDriverId(e.target.value)}><option value="">Seleccionar conductor</option>{drivers.map((d: Driver) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>Importe recibido<input type="number" min="1" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} placeholder="0"/></label><label>Fecha del pago<input type="datetime-local" value={paidAt} onChange={e => setPaidAt(e.target.value)}/></label><label>Medio de pago<select value={method} onChange={e => setMethod(e.target.value)}>{['Efectivo','Transferencia','Mercado Pago','Otro'].map(x => <option key={x}>{x}</option>)}</select></label><label>Notas (opcional)<input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Referencia o detalle"/></label><button className="primary-button" disabled={busy || !driverId}>Guardar pago</button></form><div className="table-card"><div className="card-heading"><h3>Pagos registrados</h3><select className="compact-select" value={selected} onChange={e => setSelected(e.target.value)}><option value="all">Todos</option>{drivers.map((d: Driver) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div><div className="table-scroll"><table><thead><tr><th>Fecha</th><th>Conductor</th><th>Medio</th><th>Importe</th></tr></thead><tbody>{visiblePayments.map((p: Payment)=><tr key={p.id}><td>{dateLabel(p.paid_at)}</td><td>{drivers.find((d:Driver)=>d.id===p.driver_id)?.name}</td><td>{p.payment_method}</td><td className="cell-strong">{money(Number(p.amount))}</td></tr>)}{!visiblePayments.length && <tr><td colSpan={4} className="empty-cell">No hay pagos cargados.</td></tr>}</tbody></table></div></div></div></>;
}

function ExpensesPage({ expenses, onRefresh, notify, setError }: any) {
  const [category, setCategory] = useState('Combustible');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(localDateTime);
  const [method, setMethod] = useState('Efectivo');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const categories = ['Mecánica','Mantenimiento','Combustible','Seguro','Patente','Limpieza','Peajes','Multas','Otros'];
  const editExpense = async (x: Expense) => { const desc=window.prompt('Descripción',x.description); if(desc===null)return; const val=window.prompt('Importe (ARS)',String(x.amount)); if(val===null)return; const amountValue=Number(val); if(!desc.trim()||!Number.isFinite(amountValue)||amountValue<=0){setError('Datos inválidos.');return;} const result=await supabase!.from('expenses').update({description:desc.trim(),amount:amountValue}).eq('id',x.id); if(result.error)setError(result.error.message);else{notify('Gasto actualizado.');await onRefresh();} };
  const deleteExpense = async (x: Expense) => { if(!window.confirm('¿Eliminar este gasto?'))return; const result=await supabase!.from('expenses').delete().eq('id',x.id); if(result.error)setError(result.error.message);else{notify('Gasto eliminado.');await onRefresh();} };
  const addExpense = async (e: FormEvent) => {
    e.preventDefault(); if (!supabase) return; setBusy(true);
    const { error } = await supabase.from('expenses').insert({ category, description: description.trim(), amount: Number(amount), incurred_at: new Date(date).toISOString(), payment_method: method, notes: notes.trim() || null });
    if (error) setError(error.message); else { setDescription(''); setAmount(''); setNotes(''); notify('Gasto registrado correctamente.'); await onRefresh(); }
    setBusy(false);
  };
  return <><div className="page-intro"><div><h2>Gastos del vehículo</h2><p>Registrá todos los costos para conocer el resultado real.</p></div><span className="count-tag">{expenses.length} movimientos</span></div><div className="content-two-col"><form className="form-card" onSubmit={addExpense}><h3><Receipt size={18}/> Nuevo gasto</h3><label>Categoría<select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(x => <option key={x}>{x}</option>)}</select></label><label>Descripción<input required value={description} onChange={e => setDescription(e.target.value)} placeholder="Ej. Cambio de aceite"/></label><label>Importe (ARS)<input type="number" min="1" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} placeholder="0"/></label><label>Fecha<input type="datetime-local" value={date} onChange={e => setDate(e.target.value)}/></label><label>Medio de pago<select value={method} onChange={e => setMethod(e.target.value)}>{['Efectivo','Transferencia','Mercado Pago','Tarjeta','Otro'].map(x => <option key={x}>{x}</option>)}</select></label><label>Notas (opcional)<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)}/></label><button className="primary-button" disabled={busy}>Guardar gasto</button></form><div className="table-card"><div className="card-heading"><h3>Historial de gastos</h3><b>{money(expenses.reduce((a:number,x:Expense)=>a+Number(x.amount),0))}</b></div><div className="table-scroll"><table><thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Importe</th><th>Acciones</th></tr></thead><tbody>{expenses.map((x:Expense)=><tr key={x.id}><td>{dateLabel(x.incurred_at)}</td><td>{x.description}</td><td><span className="category-tag">{x.category}</span></td><td className="cell-strong">{money(Number(x.amount))}</td><td><div className="row-actions"><button type="button" title="Editar" onClick={()=>editExpense(x)}><Pencil size={14}/></button><button type="button" title="Eliminar" onClick={()=>deleteExpense(x)}><Trash2 size={14}/></button></div></td></tr>)}{!expenses.length && <tr><td colSpan={5} className="empty-cell">Todavía no hay gastos registrados.</td></tr>}</tbody></table></div></div></div></>;
}

function VehiclePage({ settings, onRefresh, notify, setError }: any) {
  const [name, setName] = useState(settings?.vehicle_name || 'Vehículo Uber');
  const [rate, setRate] = useState(String(settings?.hourly_rate || 0));
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (settings) { setName(settings.vehicle_name); setRate(String(settings.hourly_rate)); } }, [settings]);
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!supabase || !settings) return; setBusy(true);
    const { error } = await supabase.from('settings').update({ vehicle_name: name.trim(), hourly_rate: Number(rate) }).eq('id', settings.id);
    if (error) setError(error.message); else { notify('Datos del vehículo actualizados.'); await onRefresh(); }
    setBusy(false);
  };
  return <><div className="page-intro"><div><h2>Configuración del vehículo</h2><p>Definí los datos principales y la tarifa que se propone al cargar alquileres.</p></div></div><div className="content-two-col vehicle-layout"><div className="vehicle-visual"><div className="vehicle-visual-icon"><CarFront size={54}/></div><span>VEHÍCULO ADMINISTRADO</span><h2>{settings?.vehicle_name || 'Vehículo Uber'}</h2><div className="vehicle-rate"><small>Tarifa por hora</small><b>{money(Number(settings?.hourly_rate || 0))}</b></div></div><form className="form-card" onSubmit={save}><h3><Settings size={18}/> Datos generales</h3><label>Nombre o identificación del vehículo<input required value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Chevrolet Onix"/></label><label>Tarifa de alquiler por hora (ARS)<input type="number" min="0" step="0.01" required value={rate} onChange={e => setRate(e.target.value)}/></label><div className="form-hint">La tarifa queda guardada para sugerirla automáticamente al registrar un nuevo alquiler. Los alquileres anteriores conservan la tarifa con la que fueron cargados.</div><button className="primary-button" disabled={busy || !settings}>Guardar configuración</button></form></div></>;
}

function ReportsPage({ drivers, rentals, payments, expenses }: any) {
  const generated = rentals.reduce((a:number,x:Rental)=>a+Number(x.total_amount||0),0);
  const collected = payments.reduce((a:number,x:Payment)=>a+Number(x.amount||0),0);
  const spent = expenses.reduce((a:number,x:Expense)=>a+Number(x.amount||0),0);
  const csv = () => {
    const lines = [['Tipo','Fecha','Concepto','Conductor','Importe'], ...rentals.map((r:Rental)=>['Alquiler',r.started_at,'Alquiler por horas',drivers.find((d:Driver)=>d.id===r.driver_id)?.name || '',r.total_amount]), ...payments.map((p:Payment)=>['Pago',p.paid_at,p.payment_method,drivers.find((d:Driver)=>d.id===p.driver_id)?.name || '',p.amount]), ...expenses.map((e:Expense)=>['Gasto',e.incurred_at,e.description,e.category,e.amount])];
    const csvText = lines.map(row => row.map((value: unknown) => `"${String(value ?? '').replaceAll('"','""')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff'+csvText], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a'); link.href = url; link.download = 'autocontrol-informe.csv'; link.click(); URL.revokeObjectURL(url);
  };
  return <><div className="page-intro"><div><h2>Informes</h2><p>Resumen histórico y exportación de todos los movimientos registrados.</p></div><button className="primary-button" onClick={csv}><ArrowDownRight size={16}/> Exportar CSV</button></div><div className="metric-grid three"><Metric title="Ingresos generados" value={money(generated)} detail={rentals.length+' alquileres'} icon={ArrowUpRight} tone="blue"/><Metric title="Cobros recibidos" value={money(collected)} detail={payments.length+' pagos'} icon={Wallet} tone="green"/><Metric title="Gastos registrados" value={money(spent)} detail={expenses.length+' gastos'} icon={ArrowDownRight} tone="orange"/></div><div className="report-result"><span>Resultado de caja (cobros menos gastos)</span><strong className={collected-spent>=0?'positive':'negative'}>{money(collected-spent)}</strong><small>Resultado devengado: {money(generated-spent)} · Saldo pendiente total: {money(generated-collected)}</small></div><div className="table-card report-table"><div className="card-heading"><h3>Totales por conductor</h3></div><div className="table-scroll"><table><thead><tr><th>Conductor</th><th>Alquileres</th><th>Pagos</th><th>Saldo</th></tr></thead><tbody>{drivers.map((d:Driver)=>{const due=rentals.filter((r:Rental)=>r.driver_id===d.id).reduce((a:number,r:Rental)=>a+Number(r.total_amount||0),0);const paid=payments.filter((p:Payment)=>p.driver_id===d.id).reduce((a:number,p:Payment)=>a+Number(p.amount||0),0);return <tr key={d.id}><td>{d.name}</td><td>{money(due)}</td><td>{money(paid)}</td><td className="cell-strong">{money(due-paid)}</td></tr>})}</tbody></table></div></div></>;
}

function RecentActivity({ rentals, payments, expenses }: any) {
  const activity = [
    ...rentals.map((x:Rental)=>({ type:'Alquiler', title:'Alquiler registrado', date:x.started_at, amount:Number(x.total_amount||0), kind:'blue' })),
    ...payments.map((x:Payment)=>({ type:'Cobro', title:'Pago recibido', date:x.paid_at, amount:Number(x.amount||0), kind:'green' })),
    ...expenses.map((x:Expense)=>({ type:'Gasto', title:x.description, date:x.incurred_at, amount:Number(x.amount||0), kind:'orange' }))
  ].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,8);
  if (!activity.length) return <EmptyState text="Cuando cargues alquileres, pagos o gastos, vas a verlos acá." />;
  return <div className="activity-list">{activity.map((a,i)=><div className="activity-row" key={i}><span className={`activity-icon ${a.kind}`}>{a.type==='Alquiler'?<CarFront size={17}/>:a.type==='Cobro'?<Wallet size={17}/>:<Receipt size={17}/>}</span><div className="activity-main"><b>{a.title}</b><small>{a.type} · {dateLabel(a.date)}</small></div><strong className={a.type==='Gasto'?'negative':''}>{a.type==='Gasto'?'-':''}{money(a.amount)}</strong></div>)}</div>;
}
