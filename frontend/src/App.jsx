import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowUpRight, CarFront, CheckCircle2, CircleParking,
  Clock3, LayoutDashboard, LogOut, Menu, RefreshCw, Search, Ticket, X, Bike, Truck,
  CalendarDays, Wallet, Gauge, AlertCircle, Users, FileBarChart2, UserRound, Play,
  Square, Printer, Download, QrCode, ChevronDown, CreditCard, Banknote, ClipboardList, UserPlus, UserCheck, UserX
} from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
const money = (value) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(value || 0));
const date = (value) => value ? new Date(value).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const day = (value) => { if(!value) return '—'; const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(Number(m[1]),Number(m[2])-1,Number(m[3])).toLocaleDateString('de-DE') : new Date(value).toLocaleDateString('de-DE'); };
const duration = (mins = 0) => `${Math.floor(Number(mins) / 60)}h ${Math.max(0, Number(mins) % 60)}m`;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

async function request(path, options = {}) {
  let response;
  try { const token = sessionStorage.getItem('parkeaseToken'); response = await fetch(`${API}${path}`, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } }); }
  catch { throw new Error('Cannot reach the backend. Check that Spring Boot is running on port 8080.'); }
  const text = await response.text(); let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) throw new Error(body?.message || body?.detail || body?.error || (typeof body === 'string' ? body : '') || `Request failed (${response.status})`);
  return body;
}
const emptyDashboard = { totalSpots:0, freeSpots:0, occupiedSpots:0, parkedVehicles:0, totalRevenue:0, todayRevenue:0, spots:[], activeVehicles:[] };
const today = iso(new Date());
const sixMonthsAgo = (() => { const d = new Date(); d.setMonth(d.getMonth()-6); return iso(d); })();

export default function App() {
  const [session,setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('parkeaseSession') || 'null'); } catch { return null; }
  });
  const role = session?.user?.role || null;
  const workerId = session?.user?.workerId ? String(session.user.workerId) : '';
  const selectedWorker = session?.user || null;
  const [tab,setTab] = useState(role==='WORKER'?'operations':'overview');
  const [workers,setWorkers] = useState([]);
  const [dashboard,setDashboard] = useState(emptyDashboard);
  const [history,setHistory] = useState([]);
  const [reports,setReports] = useState(null);
  const [reportFrom,setReportFrom] = useState(sixMonthsAgo);
  const [reportTo,setReportTo] = useState(today);
  const [plate,setPlate] = useState('');
  const [vehicleType,setVehicleType] = useState('CAR');
  const [ticketSearch,setTicketSearch] = useState('');
  const [ticketResult,setTicketResult] = useState(null);
  const [paymentMethod,setPaymentMethod] = useState('CASH');
  const [historyQuery,setHistoryQuery] = useState('');
  const [notice,setNotice] = useState(null);
  const [loading,setLoading] = useState(true);
  const [submitting,setSubmitting] = useState(false);
  const [mobileNav,setMobileNav] = useState(false);
  const [shift,setShift] = useState({active:false});
  const [lastTicket,setLastTicket] = useState(null);
  const [pendingWorkers,setPendingWorkers] = useState([]);
  const [adminForm,setAdminForm] = useState({fullName:'',email:'',username:'',password:''});
  const [adminBusy,setAdminBusy] = useState(false);

  const refresh = useCallback(async (quiet=false) => {
    if(!session) return;
    if(!quiet) setLoading(true);
    try {
      if(role==='ADMIN') {
        const [summary,people,records] = await Promise.all([
          request('/dashboard'), request('/workers'), request(`/history?from=${sixMonthsAgo}&to=${today}`)
        ]);
        setDashboard({...emptyDashboard,...summary}); setWorkers(people || []); setHistory(records || []);
      } else {
        const summary = await request('/worker/dashboard');
        setDashboard({...emptyDashboard,...summary}); setWorkers([]); setHistory([]);
      }
      setNotice(null);
    } catch(e) { setNotice({type:'error',message:e.message}); }
    finally { setLoading(false); }
  }, [session,role]);

  const loadShift = useCallback(async (id) => {
    if(!id) return;
    try { setShift(await request(`/workers/${id}/shift`)); } catch(e) { setShift({active:false}); setNotice({type:'error',message:e.message}); }
  },[]);
  const loadPendingWorkers = useCallback(async () => {
    try { setPendingWorkers(await request('/auth/admin/pending-workers') || []); }
    catch(e) { setNotice({type:'error',message:e.message}); }
  },[]);
  const loadReports = useCallback(async (from=reportFrom,to=reportTo) => {
    try { const [data,records]=await Promise.all([request(`/admin/reports?from=${from}&to=${to}`),request(`/history?from=${from}&to=${to}`)]); setReports(data); setHistory(records||[]); }
    catch(e) { setNotice({type:'error',message:e.message}); }
  },[reportFrom,reportTo]);

  useEffect(()=>{if(session) refresh();},[session,refresh]);
  useEffect(()=>{if(role==='WORKER'&&workerId) loadShift(workerId);},[role,workerId,loadShift]);
  useEffect(()=>{if(role==='ADMIN' && ['reports','workers'].includes(tab)) loadReports();},[role,tab,loadReports]);
  useEffect(()=>{if(role==='ADMIN' && tab==='access') loadPendingWorkers();},[role,tab,loadPendingWorkers]);
  useEffect(()=>{if(!session)return;const timer=window.setInterval(()=>refresh(true),30000);return()=>window.clearInterval(timer);},[session,refresh]);

  const show=(type,message)=>setNotice({type,message});
  const handleLogin=(result)=>{
    sessionStorage.setItem('parkeaseToken',result.token);
    sessionStorage.setItem('parkeaseSession',JSON.stringify(result));
    setSession(result); setTab(result.user.role==='ADMIN'?'overview':'operations'); setNotice(null); setLoading(true);
  };
  const logout=async()=>{
    try { await request('/auth/logout',{method:'POST'}); } catch {}
    sessionStorage.removeItem('parkeaseToken'); sessionStorage.removeItem('parkeaseSession');
    setSession(null); setWorkers([]); setHistory([]); setReports(null); setShift({active:false}); setDashboard(emptyDashboard); setNotice(null);
  };
  const enter=async(e)=>{
    e.preventDefault(); if(!workerId) return show('error','Your worker account is not linked to a worker profile. Contact the administrator.');
    setSubmitting(true);
    try {
      const result=await request('/vehicles/entry',{method:'POST',body:JSON.stringify({plateNumber:plate.trim().toUpperCase(),vehicleType})});
      setLastTicket(result); setPlate(''); await refresh(true); show('success',`Ticket ${result.ticketCode} created. Assigned space ${result.spotNumber}. Use the print button below to issue the customer ticket.`);
    } catch(e){show('error',e.message);} finally{setSubmitting(false);}
  };
  const findTicket=async(e)=>{
    e?.preventDefault(); if(!ticketSearch.trim()) return;
    try {const t=await request(`/tickets/${encodeURIComponent(ticketSearch.trim())}`);setTicketResult(t);show('success','Ticket found. Review the parking details and collect payment.');}
    catch(e){setTicketResult(null);show('error',e.message);}
  };
  const checkout=async()=>{
    if(!ticketResult || !workerId) return;
    setSubmitting(true);
    try {const result=await request(`/vehicles/ticket/${encodeURIComponent(ticketResult.ticketCode)}/exit`,{method:'POST',body:JSON.stringify({paymentMethod})});setTicketResult({...result});await refresh(true);show('success',`Payment of ${money(result.fee)} recorded. Ticket closed and space ${result.spotNumber} released.`);}
    catch(e){show('error',e.message);} finally{setSubmitting(false);}
  };
  const decideWorker=async(userId,decision)=>{
    try { await request(`/auth/admin/workers/${userId}/${decision}`,{method:'POST'}); await loadPendingWorkers(); await refresh(true); show('success',decision==='approve'?'Worker account approved.':'Worker registration rejected.'); }
    catch(e){show('error',e.message);}
  };
  const createAdmin=async(e)=>{
    e.preventDefault(); setAdminBusy(true);
    try { await request('/auth/admin/accounts',{method:'POST',body:JSON.stringify(adminForm)}); setAdminForm({fullName:'',email:'',username:'',password:''}); show('success','Administrator account created successfully.'); }
    catch(e){show('error',e.message);}
    finally{setAdminBusy(false);}
  };
  const shiftAction=async()=>{
    if(!workerId) return show('error','Your worker account is not linked to a worker profile.');
    try {const result=await request(`/workers/${workerId}/shift/${shift.active?'end':'start'}`,{method:'POST'});await loadShift(workerId);show('success',shift.active?`Shift ended. Total time: ${duration(result.minutesWorked)}.`:'Shift started. Attendance time is now being recorded.');}
    catch(e){show('error',e.message);}
  };

  const filteredHistory=useMemo(()=>history.filter(x=>`${x.plateNumber} ${x.ticketCode} ${x.spotNumber} ${x.status} ${x.entryWorker||''} ${x.exitWorker||''}`.toLowerCase().includes(historyQuery.toLowerCase())),[history,historyQuery]);
  const utilization=dashboard.totalSpots?Math.round(dashboard.occupiedSpots/dashboard.totalSpots*100):0;
  const adminNav=[['overview','Overview',LayoutDashboard],['workers','Workers',Users],['access','Access management',UserCheck],['reports','Reports & analytics',FileBarChart2],['history','Parking history',Clock3]];
  const workerNav=[['operations','Parking operations',CarFront],['attendance','My attendance',Clock3]];
  const nav=role==='ADMIN'?adminNav:workerNav;
  const title=({overview:'Overview',workers:'Worker management',reports:'Reports & analytics',access:'Access management',history:'Parking history',operations:'Parking operations',attendance:'My attendance'})[tab]||'ParkEase';

  if(!session) return <LoginPage onLogin={handleLogin}/>;

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'sidebar-open':''}`}>
      <div className="brand"><span className="brand-mark"><CircleParking size={24}/></span><span><b>ParkEase</b><small>PARKING OPERATIONS</small></span><button className="mobile-close" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="side-label">{role==='ADMIN'?'ADMIN WORKSPACE':'WORKER WORKSPACE'}</div>
      <nav>{nav.map(([id,label,Icon])=><button key={id} className={`nav-item ${tab===id?'active':''}`} onClick={()=>{setTab(id);setMobileNav(false);}}><Icon size={18}/><span>{label}</span>{id==='operations'&&<em>{dashboard.parkedVehicles}</em>}</button>)}</nav>
      <div className="sidebar-bottom"><span className="online-dot"/><div><b>System status</b><small>Live facility monitoring</small></div></div>
      <div className="sidebar-foot">PARKEASE · {role}</div>
    </aside>
    <main className="main-content">
      <header className="topbar">
        <div className="topbar-left"><button className="mobile-menu" onClick={()=>setMobileNav(true)}><Menu/></button><div><div className="breadcrumb">PARKING FACILITY <span>/</span> {title.toUpperCase()}</div><h1>{role==='ADMIN'?'Good day, Admin':`Hello, ${selectedWorker?.fullName||'Worker'}`}</h1><p>{role==='ADMIN'?'Monitor the facility, workforce and historical performance.':'Manage vehicle entry, ticket checkout and your attendance.'}</p></div></div>
        <div className="top-actions"><span className="live-pill"><i/> LIVE SYSTEM</span><button className="icon-button" onClick={()=>refresh()} title="Refresh"><RefreshCw size={17}/></button><div className="avatar">{(selectedWorker?.fullName||'A').charAt(0)}</div><button className="secondary-button logout-button" onClick={logout}><LogOut size={15}/> Log out</button></div>
      </header>
      {role==='WORKER'&&<div className="worker-context"><UserRound size={16}/><span>{selectedWorker?.fullName} · {selectedWorker?.username}</span><span className={`shift-chip ${shift.active?'on':'off'}`}>{shift.active?'SHIFT ACTIVE':'SHIFT NOT STARTED'}</span></div>}
      {notice&&<div className={`notice ${notice.type}`}><span className="notice-icon">{notice.type==='success'?<CheckCircle2 size={18}/>:<AlertCircle size={18}/>}</span><span>{notice.message}</span><button onClick={()=>setNotice(null)}><X size={16}/></button></div>}

      {role==='ADMIN'&&tab==='overview'&&<>
        <section className="welcome-row"><div><span className="section-kicker">FACILITY SNAPSHOT</span><h2>Today at a glance</h2><p>Live occupancy and parking activity across your facility.</p></div><div className="updated-label"><span className="online-dot"/> Auto-refreshes every 30 seconds</div></section>
        <section className="metric-grid"><Metric icon={CircleParking} label="Total spaces" value={dashboard.totalSpots} note="Registered parking spaces" tone="blue" loading={loading}/><Metric icon={CheckCircle2} label="Available spaces" value={dashboard.freeSpots} note={`${100-utilization}% capacity available`} tone="green" loading={loading}/><Metric icon={CarFront} label="Vehicles inside" value={dashboard.parkedVehicles} note="Active parking sessions" tone="amber" loading={loading}/><Metric icon={Gauge} label="Occupancy" value={`${utilization}%`} note={`${dashboard.occupiedSpots} occupied spaces`} tone="violet" loading={loading}/><Metric icon={Wallet} label="Total revenue" value={money(dashboard.totalRevenue)} note="Completed sessions" tone="blue" loading={loading}/><Metric icon={Activity} label="Revenue today" value={money(dashboard.todayRevenue)} note="Completed checkouts today" tone="green" loading={loading}/></section>
        <section className="overview-grid"><div className="panel occupancy-panel"><PanelHeading icon={Gauge} title="Space occupancy" subtitle="Current parking capacity"/><div className="occupancy-content"><div className="donut" style={{'--progress':`${utilization}%`}}><div><strong>{utilization}%</strong><small>OCCUPIED</small></div></div><div className="occupancy-legend"><Legend color="green" label="Available" value={dashboard.freeSpots}/><Legend color="amber" label="Occupied" value={dashboard.occupiedSpots}/><Legend color="grey" label="Total spaces" value={dashboard.totalSpots}/></div></div><div className="progress-track"><span style={{width:`${utilization}%`}}/></div></div><div className="panel quick-panel"><PanelHeading icon={Activity} title="Workforce" subtitle="Registered active workers"/><div className="big-number">{workers.length}</div><p className="muted-small">Workers available for parking operations</p><button className="primary-button full-width" onClick={()=>setTab('workers')}>View worker performance <ArrowUpRight size={16}/></button></div></section>
        <section className="panel parking-panel"><PanelHeading icon={CircleParking} title="Live parking map" subtitle="Automatic allocation chooses the first available space" action={<div className="map-legend"><span><i className="free-key"/> Available</span><span><i className="busy-key"/> Occupied</span></div>}/><ParkingMap spots={dashboard.spots}/></section>
        <section className="panel table-panel"><PanelHeading icon={CarFront} title="Currently parked" subtitle="Active parking sessions" action={<button className="text-button" onClick={()=>setTab('history')}>View history <ArrowUpRight size={15}/></button>}/><VehicleTable rows={(dashboard.activeVehicles||[]).slice(0,6)} showWorker/></section>
      </>}

      {role==='ADMIN'&&tab==='workers'&&<>
        <section className="welcome-row compact"><div><span className="section-kicker">WORKFORCE ANALYTICS</span><h2>Worker performance</h2><p>Entry and exit activity, completed shifts and working time.</p></div><div className="count-chip">{workers.length} WORKERS</div></section>
        <div className="panel table-panel"><div className="history-toolbar"><div><b>Performance summary</b><p className="muted-small">Based on the last six months · Change the period in Reports & analytics</p></div><button className="text-button" onClick={()=>setTab('reports')}>Open date filters <ArrowUpRight size={15}/></button></div><WorkerTable rows={reports?.workers||[]} loading={!reports}/></div>
        <div className="panel table-panel"><PanelHeading icon={Users} title="Registered workers" subtitle="Live shift status · updates automatically every 30 seconds"/><div className="worker-cards">{workers.map(w=><div className="worker-card" key={w.id}><div className="worker-avatar">{w.fullName.split(' ').map(x=>x[0]).join('').slice(0,2)}</div><div><b>{w.fullName}</b><small>{w.workerCode}</small></div><span className={`status-pill ${w.workStatus==='ON_DUTY'?'status-on-duty':w.workStatus==='OFF_DUTY'?'status-off-duty':'status-disabled'}`}>{w.workStatus==='ON_DUTY'?'ON DUTY':w.workStatus==='OFF_DUTY'?'OFF DUTY':'DEACTIVATED'}</span></div>)}</div></div>
      </>}

      {role==='ADMIN'&&tab==='access'&&<>
        <section className="welcome-row compact"><div><span className="section-kicker">ACCOUNT CONTROL</span><h2>Access management</h2><p>Approve worker registrations and create additional administrator accounts.</p></div><div className="count-chip">ADMIN CONTROLLED</div></section>
        <section className="panel table-panel"><PanelHeading icon={UserCheck} title="Pending worker registrations" subtitle="Workers cannot sign in until an administrator approves their request." action={<button className="secondary-button" onClick={loadPendingWorkers}><RefreshCw size={15}/> Refresh</button>}/>
          {pendingWorkers.length===0?<div className="empty-state"><UserCheck size={28}/><b>No pending registrations</b><span>New worker requests will appear here.</span></div>:<div className="worker-cards">{pendingWorkers.map(w=><div className="worker-card" key={w.userId}><div className="worker-avatar">{w.fullName.split(' ').map(x=>x[0]).join('').slice(0,2)}</div><div className="access-worker-info"><b>{w.fullName}</b><small>{w.email} · @{w.username}</small><small>Requested {date(w.requestedAt)}</small></div><div className="access-actions"><button className="primary-button" onClick={()=>decideWorker(w.userId,'approve')}><UserCheck size={15}/> Approve</button><button className="secondary-button" onClick={()=>decideWorker(w.userId,'reject')}><UserX size={15}/> Reject</button></div></div>)}</div>}
        </section>
        <section className="panel quick-panel"><PanelHeading icon={UserPlus} title="Create administrator account" subtitle="Only a signed-in administrator can create another administrator."/><form className="entry-form admin-create-form" onSubmit={createAdmin}><label>FULL NAME</label><input value={adminForm.fullName} onChange={e=>setAdminForm({...adminForm,fullName:e.target.value})} required minLength={2} maxLength={100} placeholder="Administrator name"/><label>EMAIL</label><input type="email" value={adminForm.email} onChange={e=>setAdminForm({...adminForm,email:e.target.value})} required placeholder="admin@example.com"/><label>USERNAME</label><input value={adminForm.username} onChange={e=>setAdminForm({...adminForm,username:e.target.value})} required minLength={3} maxLength={50} placeholder="Choose a username"/><label>TEMPORARY PASSWORD</label><input type="password" value={adminForm.password} onChange={e=>setAdminForm({...adminForm,password:e.target.value})} required minLength={8} maxLength={100} placeholder="At least 8 characters"/><button className="primary-button" type="submit" disabled={adminBusy}>{adminBusy?'Creating…':'Create administrator'}<UserPlus size={16}/></button></form></section>
      </>}

      {role==='ADMIN'&&tab==='reports'&&<>
        <section className="welcome-row compact"><div><span className="section-kicker">HISTORICAL REPORTING</span><h2>Reports & analytics</h2><p>Retrieve parking and worker records for any selected period, including six months.</p></div><div className="count-chip">CUSTOM DATE RANGE</div></section>
        <section className="panel report-filter"><div className="filter-fields"><label>FROM DATE<input type="date" value={reportFrom} max={reportTo} onChange={e=>setReportFrom(e.target.value)}/></label><label>TO DATE<input type="date" value={reportTo} min={reportFrom} max={today} onChange={e=>setReportTo(e.target.value)}/></label><button className="primary-button" onClick={()=>loadReports()}><Search size={16}/> Generate report</button><button className="secondary-button" onClick={()=>{setReportFrom(sixMonthsAgo);setReportTo(today);loadReports(sixMonthsAgo,today);}}>Last 6 months</button></div></section>
        {reports&&<><section className="metric-grid report-metrics"><Metric icon={ArrowDownToLine} label="Vehicle entries" value={reports.totals?.entries||0} note="Sessions started in period" tone="blue"/><Metric icon={CheckCircle2} label="Completed exits" value={reports.totals?.completed||0} note="Sessions completed in period" tone="green"/><Metric icon={Wallet} label="Revenue" value={money(reports.totals?.revenue)} note="Completed parking fees" tone="violet"/></section><section className="panel table-panel"><PanelHeading icon={Users} title="Worker performance" subtitle={`${day(reports.from)} – ${day(reports.to)}`}/><WorkerTable rows={reports.workers||[]} loading={false}/></section><section className="panel table-panel"><PanelHeading icon={Activity} title="Daily activity" subtitle="Vehicle entries by entry date and revenue by exit date" action={<button className="secondary-button" onClick={()=>downloadCsv(reports.daily||[],'parkease-daily-report.csv') }><Download size={15}/> Export CSV</button>}/><DailyTable rows={reports.daily||[]}/></section><section className="panel table-panel"><PanelHeading icon={ClipboardList} title="Historical parking records" subtitle="All sessions that started in the selected period" action={<button className="secondary-button" onClick={()=>downloadCsv(history,'parkease-parking-history.csv')}><Download size={15}/> Export visible history</button>}/><HistoryTable rows={history.slice(0,1000)}/></section></>}
      </>}

      {role==='ADMIN'&&tab==='history'&&<><section className="welcome-row compact"><div><span className="section-kicker">PARKING RECORDS</span><h2>Parking history</h2><p>Six-month history with ticket and worker attribution.</p></div><div className="count-chip">{history.length} RECORDS</div></section><section className="panel table-panel"><div className="history-toolbar"><div className="search-input"><Search size={17}/><input value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Search plate, ticket, worker or space…"/></div><button className="secondary-button" onClick={()=>downloadCsv(filteredHistory,'parkease-history.csv')}><Download size={15}/> Export CSV</button></div><HistoryTable rows={filteredHistory}/></section></>}

      {role==='WORKER'&&tab==='operations'&&<>
        <section className="welcome-row compact"><div><span className="section-kicker">FRONT DESK OPERATIONS</span><h2>Vehicle entry & exit</h2><p>Register incoming vehicles, issue tickets and process customer payments.</p></div><div className="count-chip">{dashboard.freeSpots} SPACES AVAILABLE</div></section>
        {!shift.active&&<div className="shift-warning"><Clock3 size={18}/><div><b>Start your shift before processing vehicles</b><span>Working time and parking activity are recorded against the selected worker.</span></div><button className="primary-button" onClick={()=>setTab('attendance')}>Go to attendance</button></div>}<section className="worker-operation-grid"><div className="panel quick-panel"><PanelHeading icon={ArrowDownToLine} title="Vehicle entry" subtitle="Register the vehicle and issue its ticket"/><form className="entry-form" onSubmit={enter}><label>REGISTRATION NUMBER</label><input value={plate} onChange={e=>setPlate(e.target.value)} placeholder="e.g. HD AB 1234" maxLength={20} required/><label>VEHICLE CATEGORY</label><div className="vehicle-types">{[['CAR','Car',CarFront],['MOTORCYCLE','Motorcycle',Bike],['VAN','Van',Truck]].map(([v,l,I])=><button type="button" key={v} className={`type-option ${vehicleType===v?'selected':''}`} onClick={()=>setVehicleType(v)}><I size={17}/>{l}</button>)}</div><div className="form-hint"><Ticket size={16}/><span>Ticket ID and QR code will be generated. The first available space is assigned automatically.</span></div><button className="primary-button" type="submit" disabled={submitting||dashboard.freeSpots<1||!shift.active}>{submitting?'Registering…':'Register vehicle & create ticket'}<Printer size={16}/></button>{dashboard.freeSpots<1&&<small className="field-help">No parking spaces are currently available.</small>}</form></div>
          <div className="panel quick-panel"><PanelHeading icon={Ticket} title="Vehicle exit" subtitle="Scan or enter the ticket code returned by the customer"/><form className="entry-form" onSubmit={findTicket}><label>TICKET ID</label><input value={ticketSearch} onChange={e=>setTicketSearch(e.target.value.toUpperCase())} placeholder="e.g. PE-261124-A1B2C3D4" required/><button className="secondary-button full-width" type="submit"><Search size={16}/> Find ticket</button></form>{ticketResult&&<div className="ticket-result"><div className="ticket-result-head"><span className="section-kicker">{ticketResult.status==='COMPLETED'?'CLOSED TICKET':'ACTIVE PARKING TICKET'}</span><b>{ticketResult.ticketCode}</b></div><div className="ticket-detail-grid"><div><small>Vehicle</small><b>{ticketResult.plateNumber}</b></div><div><small>Parking space</small><b>{ticketResult.spotNumber}</b></div><div><small>Entry time</small><b>{date(ticketResult.entryTime)}</b></div><div><small>Current fee / Paid fee</small><b>{ticketResult.fee!=null?money(ticketResult.fee):money(ticketResult.accruedFee)}</b></div></div>{ticketResult.status==='ACTIVE'&&<><label className="payment-label">PAYMENT METHOD</label><div className="vehicle-types"><button type="button" className={`type-option ${paymentMethod==='CASH'?'selected':''}`} onClick={()=>setPaymentMethod('CASH')}><Banknote size={17}/> Cash</button><button type="button" className={`type-option ${paymentMethod==='CARD'?'selected':''}`} onClick={()=>setPaymentMethod('CARD')}><CreditCard size={17}/> Card</button></div><button className="primary-button full-width" onClick={checkout} disabled={submitting||!shift.active}>{submitting?'Processing…':`Confirm ${money(ticketResult.accruedFee)} received & close ticket`}<CheckCircle2 size={16}/></button></>}</div>}</div></section>
        <section className="panel parking-panel"><PanelHeading icon={CircleParking} title="Available parking spaces" subtitle="System automatically allocates the first available space"/><ParkingMap spots={dashboard.spots}/></section>
        <section className="panel table-panel"><PanelHeading icon={CarFront} title="Vehicles currently inside" subtitle="Active sessions across the facility"/><VehicleTable rows={dashboard.activeVehicles||[]} showWorker/></section>
        {lastTicket&&<section className="panel last-ticket"><div><span className="section-kicker">LATEST ISSUED TICKET</span><h3>{lastTicket.ticketCode}</h3><p>{lastTicket.plateNumber} · Space {lastTicket.spotNumber}</p></div><button className="secondary-button" onClick={()=>openTicketPrint(lastTicket,selectedWorker?.fullName||'Parking attendant')}><Printer size={15}/> Print again</button></section>}
      </>}

      {role==='WORKER'&&tab==='attendance'&&<><section className="welcome-row compact"><div><span className="section-kicker">TIME & ATTENDANCE</span><h2>My attendance</h2><p>Start your shift before handling parking operations and end it when finished.</p></div><div className={`count-chip ${shift.active?'green-chip':''}`}>{shift.active?'SHIFT IN PROGRESS':'OFF SHIFT'}</div></section><section className="panel attendance-panel"><div className={`attendance-icon ${shift.active?'active':''}`}><Clock3 size={30}/></div><h2>{shift.active?'Your shift is active':'You are not clocked in'}</h2><p>{shift.active?`Started at ${date(shift.startTime)}. Your working time is being recorded.`:'Start your shift to record working hours and link your parking activity to your worker profile.'}</p><button className={`primary-button attendance-button ${shift.active?'end-shift':''}`} onClick={shiftAction}>{shift.active?<><Square size={17}/> End shift</>:<><Play size={17}/> Start shift</>}</button></section></>}

      <footer className="footer"><span>© {new Date().getFullYear()} ParkEase Parking Management</span><span><CalendarDays size={14}/> Local facility dashboard · Auto-refreshes every 30 seconds</span></footer>
    </main>
  </div>;
}

function LoginPage({onLogin}){
  const [mode,setMode]=useState('login');
  const [username,setUsername]=useState(''); const [password,setPassword]=useState('');
  const [fullName,setFullName]=useState(''); const [email,setEmail]=useState('');
  const [error,setError]=useState(''); const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false);
  const submit=async(e)=>{
    e.preventDefault(); setError(''); setMessage(''); setBusy(true);
    try {
      if(mode==='register') {
        const result=await request('/auth/register',{method:'POST',body:JSON.stringify({fullName,email,username,password})});
        setMessage(result.message || 'Registration submitted. Wait for administrator approval.');
        setMode('login'); setPassword(''); setFullName(''); setEmail('');
      } else {
        const result=await request('/auth/login',{method:'POST',body:JSON.stringify({username,password})}); onLogin(result);
      }
    } catch(err){setError(err.message||'Unable to complete your request.');}
    finally{setBusy(false);}
  };
  return <div className="login-screen"><div className="login-card"><div className="login-brand"><span className="brand-mark"><CircleParking size={27}/></span><div><b>ParkEase</b><small>PARKING OPERATIONS</small></div></div><span className="section-kicker">SECURE STAFF ACCESS</span><h1>{mode==='login'?'Welcome back':'Create worker account'}</h1><p className="login-subtitle">{mode==='login'?'Sign in with your administrator or approved worker account to open your workspace.':'Register as a worker. An administrator must approve your account before you can sign in.'}</p><form className="login-form" onSubmit={submit}>
    {mode==='register'&&<><label htmlFor="register-name">FULL NAME</label><input id="register-name" autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Your full name" required minLength={2} maxLength={100}/><label htmlFor="register-email">EMAIL</label><input id="register-email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></>}
    <label htmlFor="login-username">USERNAME</label><input id="login-username" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Choose or enter username" required minLength={mode==='register'?3:1}/><label htmlFor="login-password">PASSWORD</label><input id="login-password" type="password" autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==='register'?'At least 8 characters':'Enter your password'} required minLength={mode==='register'?8:1}/>
    {error&&<div className="login-error"><AlertCircle size={16}/>{error}</div>}{message&&<div className="login-success"><CheckCircle2 size={16}/>{message}</div>}
    <button className="primary-button login-submit" type="submit" disabled={busy}>{busy?(mode==='login'?'Signing in…':'Submitting…'):(mode==='login'?'Sign in':'Submit registration')}<ArrowUpRight size={17}/></button></form><div className="login-mode-switch">{mode==='login'?<>New worker? <button type="button" onClick={()=>{setMode('register');setError('');setMessage('');}}>Create an account</button></>:<>Already registered? <button type="button" onClick={()=>{setMode('login');setError('');setMessage('');}}>Back to sign in</button></>}</div><div className="login-footer"><span><span className="online-dot"/> Protected staff portal</span><span>ParkEase · Parking Management</span></div></div></div>;
}

function openTicketPrint(t,attendant){
  const qrData=encodeURIComponent(t.ticketCode);
  const w=window.open('','_blank','width=440,height=720'); if(!w)return;
  w.document.write(`<!doctype html><html><head><title>ParkEase ${t.ticketCode}</title><style>body{font-family:Arial,sans-serif;margin:0;padding:28px;color:#152238}.ticket{max-width:340px;margin:auto;border:1px dashed #9aa7b8;padding:22px;text-align:center}.brand{font-size:25px;font-weight:800;color:#2563eb}.muted{color:#64748b;font-size:12px}.code{font-size:19px;font-weight:800;letter-spacing:1px;margin:18px 0}.qr{width:170px;height:170px;object-fit:contain;margin:8px auto}.row{display:flex;justify-content:space-between;border-bottom:1px solid #e5eaf0;padding:9px 0;text-align:left;font-size:13px}.note{font-size:11px;line-height:1.5;margin-top:18px;color:#64748b}@media print{button{display:none}}</style></head><body><div class="ticket"><div class="brand">ParkEase</div><div class="muted">PARKING TICKET · KEEP THIS TICKET</div><div class="code">${t.ticketCode}</div><img class="qr" src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${qrData}"/><div class="row"><span>Registration</span><b>${t.plateNumber}</b></div><div class="row"><span>Vehicle type</span><b>${t.vehicleType}</b></div><div class="row"><span>Parking space</span><b>${t.spotNumber}</b></div><div class="row"><span>Entry time</span><b>${date(t.entryTime)}</b></div><div class="row"><span>Issued by</span><b>${attendant}</b></div><p class="note">Please keep this ticket safe and hand it to the parking attendant when leaving. Parking fees are calculated at checkout. The QR code contains the ticket reference.</p><button onclick="window.print()">Print ticket</button></div><script>window.onload=()=>setTimeout(()=>window.print(),500)</script></body></html>`);
  w.document.close();
}
function downloadCsv(rows,name){if(!rows?.length)return;const keys=Object.keys(rows[0]);const esc=v=>`"${String(v??'').replaceAll('"','""')}"`;const csv=[keys.join(','),...rows.map(r=>keys.map(k=>esc(r[k])).join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
function Metric({icon:Icon,label,value,note,tone,loading=false}){return <article className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={20}/></div><span className="metric-label">{label}</span><strong>{loading?'—':value}</strong><small>{note}</small></article>;}
function PanelHeading({icon:Icon,title,subtitle,action}){return <div className="panel-heading"><div className="panel-heading-title"><span className="panel-icon"><Icon size={18}/></span><div><h3>{title}</h3><p>{subtitle}</p></div></div>{action}</div>;}
function Legend({color,label,value}){return <div className="legend-row"><span className={`legend-dot ${color}`}/><span>{label}</span><b>{value}</b></div>;}
function ParkingMap({spots=[]}){const groups=[...new Set(spots.map(s=>String(s.spotNumber||'').charAt(0)))].sort();return spots.length?<div className="parking-map">{groups.map(zone=><div className="parking-zone" key={zone}><div className="zone-heading">ZONE {zone}<span/></div><div className="spot-grid">{spots.filter(s=>String(s.spotNumber).startsWith(zone)).map(spot=><div key={spot.id} className={`parking-spot ${spot.status==='FREE'?'is-free':'is-occupied'}`} title={`${spot.spotNumber} · ${spot.status}`}><CarFront size={18}/><b>{spot.spotNumber}</b><small>{spot.status==='FREE'?'AVAILABLE':'OCCUPIED'}</small></div>)}</div></div>)}</div>:<div className="empty-state"><CircleParking size={28}/><b>No parking spaces found</b><span>Check your parking_spots table.</span></div>;}
function VehicleTable({rows=[],showWorker=false}){return rows.length?<div className="table-wrap"><table><thead><tr><th>VEHICLE / TICKET</th><th>SPACE</th><th>ENTRY TIME</th><th>DURATION</th><th>ACCRUED FEE</th>{showWorker&&<th>ENTRY WORKER</th>}</tr></thead><tbody>{rows.map(v=><tr key={v.id}><td><b className="plate-cell">{v.plateNumber}</b><small className="table-sub">{v.vehicleType} · {v.ticketCode}</small></td><td><span className="space-badge">{v.spotNumber}</span></td><td>{date(v.entryTime)}</td><td>{duration(v.minutesParked)}</td><td><b>{money(v.accruedFee)}</b></td>{showWorker&&<td>{v.entryWorker||'—'}</td>}</tr>)}</tbody></table></div>:<div className="empty-state"><CarFront size={28}/><b>No vehicles currently parked</b><span>New active sessions appear here after vehicle entry.</span></div>;}
function WorkerTable({rows=[],loading}){return loading?<div className="empty-state">Loading worker report…</div>:rows.length?<div className="table-wrap"><table><thead><tr><th>WORKER</th><th>VEHICLE ENTRIES</th><th>VEHICLE EXITS</th><th>WORKING HOURS</th><th>EXIT REVENUE</th></tr></thead><tbody>{rows.map(w=><tr key={w.id}><td><b>{w.fullName}</b><small className="table-sub">{w.workerCode}</small></td><td>{w.entries||0}</td><td>{w.exits||0}</td><td><b>{duration(w.minutesWorked||0)}</b></td><td><b>{money(w.revenue)}</b></td></tr>)}</tbody></table></div>:<div className="empty-state"><Users size={28}/><b>No worker activity in this period</b><span>Start shifts and process parking transactions to populate this report.</span></div>;}
function HistoryTable({rows=[]}){return rows.length?<div className="table-wrap"><table><thead><tr><th>VEHICLE / TICKET</th><th>SPACE</th><th>ENTRY</th><th>EXIT</th><th>FEE</th><th>ENTRY / EXIT WORKER</th><th>STATUS</th></tr></thead><tbody>{rows.map(v=><tr key={v.id}><td><b className="plate-cell">{v.plateNumber}</b><small className="table-sub">{v.ticketCode}</small></td><td><span className="space-badge">{v.spotNumber}</span></td><td>{date(v.entryTime)}</td><td>{date(v.exitTime)}</td><td><b>{v.fee==null?'—':money(v.fee)}</b></td><td><small>In: {v.entryWorker||'—'}</small><small className="table-sub">Out: {v.exitWorker||'—'}</small></td><td><span className={`status-pill ${v.status==='ACTIVE'?'status-active':'status-done'}`}>{v.status}</span></td></tr>)}</tbody></table></div>:<div className="empty-state"><Clock3 size={28}/><b>No parking records found</b><span>Try another date range or search term.</span></div>;}
function DailyTable({rows=[]}){return rows.length?<div className="table-wrap"><table><thead><tr><th>DATE</th><th>VEHICLE ENTRIES</th><th>REVENUE</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td>{day(r.day)}</td><td>{r.entries}</td><td><b>{money(r.revenue)}</b></td></tr>)}</tbody></table></div>:<div className="empty-state">No daily activity in the selected period.</div>;}
