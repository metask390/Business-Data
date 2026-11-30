import { useEffect, useMemo, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { BarChart3, Bell, Check, ChevronLeft, ChevronRight, CircleDollarSign, LogOut, Search, Settings, ShieldCheck, Smartphone, UserPlus, Users as UsersIcon, X } from 'lucide-react'
import { adminEmail, supabase } from './lib/supabase'
import { money, profitForPayment, type Owner, type Payment, type User } from './types'
import { approveInstallment, createUserWithDeal, loadPayments, loadWorkspace } from './lib/data'

const configuredAdmin = adminEmail || 'sartajahmad693@gmail.com'
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const owners: Owner[] = [
  {id:'1',name:'Owner One',initials:'O1',totalInvestment:250000,profit:28600,color:'#79b75b'},
  {id:'2',name:'Owner Two',initials:'O2',totalInvestment:180000,profit:28600,color:'#e5a84d'},
  {id:'3',name:'Owner Three',initials:'O3',totalInvestment:150000,profit:28600,color:'#6f9bd4'},
  {id:'4',name:'Owner Four',initials:'O4',totalInvestment:120000,profit:28600,color:'#c47cb4'},
]
const starterUsers: User[] = [
  {id:'u1',name:'Ali Raza',phone:'0300 1234567',trackingId:'BD-1024',model:'iPhone 13',actualAmount:145000,markup:40,totalPrice:203000,advance:43000,monthly:13333,pending:160000,startDate:'2026-01-12',paidMonths:[0,1,2]},
  {id:'u2',name:'Hassan Ahmed',phone:'0321 7654321',trackingId:'BD-1025',model:'Samsung S24',actualAmount:180000,markup:35,totalPrice:243000,advance:60000,monthly:15250,pending:183000,startDate:'2026-02-05',paidMonths:[0,1]},
  {id:'u3',name:'Fatima Noor',phone:'0333 5559012',trackingId:'BD-1026',model:'Google Pixel 8',actualAmount:110000,markup:30,totalPrice:143000,advance:23000,monthly:10000,pending:120000,startDate:'2026-03-20',paidMonths:[0]},
]

export default function App(){
  const [loggedIn, setLoggedIn] = useState(() => Boolean(supabase ? false : localStorage.getItem('business-data-session') === 'true'))
  const [users, setUsers] = useState<User[]>(supabase ? [] : starterUsers)
  const [ownerRows, setOwnerRows] = useState<Owner[]>(supabase ? [] : owners)
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(Boolean(supabase))
  const [error, setError] = useState('')

  const refreshWorkspace = async () => {
    if (!supabase) return
    setLoading(true)
    try {
      const workspace = await loadWorkspace()
      setUsers(workspace.users)
      setOwnerRows(workspace.owners)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load Supabase data.')
    } finally { setLoading(false) }
  }

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    client.auth.getSession().then(({ data }) => {
      const currentEmail = data.session?.user.email?.toLowerCase() || ''
      if (data.session && currentEmail === configuredAdmin.toLowerCase()) {
        setEmail(data.session.user.email || '')
        setLoggedIn(true)
        void refreshWorkspace()
      } else if (data.session) {
        void client.auth.signOut()
      } else setLoading(false)
    })
    const { data: listener } = client.auth.onAuthStateChange((_event, authSession) => {
      const currentEmail = authSession?.user.email?.toLowerCase() || ''
      if (authSession && currentEmail === configuredAdmin.toLowerCase()) {
        setEmail(authSession.user.email || '')
        setLoggedIn(true)
        void refreshWorkspace()
      }
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const login = async (mail: string, password: string) => {
    if (mail.trim().toLowerCase() !== configuredAdmin.toLowerCase()) throw new Error('Only the authorized admin email can sign in.')
    if (supabase) {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: mail.trim(), password })
      if (authError) throw authError
      if ((data.user?.email || '').toLowerCase() !== configuredAdmin.toLowerCase()) {
        await supabase.auth.signOut()
        throw new Error('This account is not authorized.')
      }
      setEmail(data.user?.email || mail)
      setLoggedIn(true)
      await refreshWorkspace()
    } else {
      if (!password) throw new Error('Enter the configured admin password.')
      localStorage.setItem('business-data-session', 'true')
      setEmail(mail.trim())
      setLoggedIn(true)
    }
  }

  const logout = async () => {
    if (supabase) await supabase.auth.signOut()
    localStorage.removeItem('business-data-session')
    setLoggedIn(false)
    setEmail('')
  }

  if (loading && !loggedIn) return <main className="login-page"><div className="login-card"><Brand/><p>Checking your secure session…</p></div></main>
  if (!loggedIn) return <Login onLogin={login}/>
  if (error) return <Layout email={email || configuredAdmin} onLogout={logout}><div className="alert">{error}</div><button className="button primary" onClick={()=>{setError('');void refreshWorkspace()}}>Retry data connection</button></Layout>
  return <Layout email={email || configuredAdmin} onLogout={logout}><Routes>
    <Route path="/" element={<Dashboard users={users} owners={ownerRows}/>}/>
    <Route path="/users" element={<UsersPage users={users} onCreate={async input=>{const created=supabase ? await createUserWithDeal(input) : input;setUsers(value=>[created,...value])}}/>}/>
    <Route path="/users/:id" element={<UserDetail users={users} onUpdate={(id, patch)=>setUsers(value=>value.map(item=>item.id===id?{...item,...patch}:item))} onApprove={async (userId, month, amount)=>{if(!supabase){const current=users.find(item=>item.id===userId);return {pending:Math.max(0,(current?.pending||0)-amount),profit:profitForPayment(amount,current?.markup||0)}};const result=await approveInstallment(userId, month, amount);setUsers(value=>value.map(item=>item.id===userId?{...item,pending:result.pending,paidMonths:[...item.paidMonths, months.indexOf(month)]}:item));await refreshWorkspace();return result}}/>}/>
    <Route path="/settings" element={<SettingsPage email={configuredAdmin}/>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></Layout>
}

function Login({onLogin}:{onLogin:(email:string,password:string)=>Promise<void>}){const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const submit=async(e:React.FormEvent)=>{e.preventDefault();setError('');setBusy(true);try{await onLogin(email,password)}catch(x){setError(x instanceof Error?x.message:'Sign in failed.')}finally{setBusy(false)}};return <main className="login-page"><form className="login-card" onSubmit={submit}><Brand/><h1>Welcome back.</h1><p>Private operations dashboard for your installment business. Only the configured administrator can access this workspace.</p><Field label="Admin email"><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="sartajahmad693@gmail.com" required/></Field><Field label="Password"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></Field>{error&&<div className="alert">{error}</div>}<button className="button primary full" disabled={busy}>{busy?'Signing in…':'Sign in securely'} <ShieldCheck size={15}/></button><p className="tiny">Public signup is disabled. Connect Supabase Auth before production.</p></form></main>}
function Brand(){return <div className="brand"><div className="brand-mark">B</div><span>Business Data</span></div>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <div className="field"><label>{label}</label>{children}</div>}
function Layout({children,email,onLogout}:{children:React.ReactNode;email:string;onLogout:()=>void}){return <div className="app"><div className="shell"><aside className="sidebar"><Brand/><nav className="nav"><NavLink to="/"><BarChart3 size={18}/><span>Overview</span></NavLink><NavLink to="/users"><UsersIcon size={18}/><span>Users & deals</span></NavLink><NavLink to="/settings"><Settings size={18}/><span>Settings</span></NavLink></nav><div className="side-note">Private admin workspace<br/><strong>{email}</strong></div><button className="button ghost" onClick={onLogout}><LogOut size={16}/><span>Sign out</span></button></aside><main className="main">{children}</main></div></div>}
function Header({eyebrow,title,action}:{eyebrow:string;title:string;action?:React.ReactNode}){return <header className="topbar"><div><div className="eyebrow">{eyebrow}</div><h1 className="page-title">{title}</h1></div><div className="top-actions">{action}<div className="avatar">SA</div></div></header>}
function Stat({label,value,foot,icon}:{label:string;value:string;foot:string;icon:React.ReactNode}){return <div className="card stat-card"><div className="stat-head"><span>{label}</span>{icon}</div><div className="stat-value">{value}</div><div className="stat-foot">{foot}</div></div>}
function Dashboard({users,owners}:{users:User[];owners:Owner[]}){const pending=users.reduce((a,u)=>a+u.pending,0),capital=users.reduce((a,u)=>a+u.totalPrice-u.pending,0),distributed=owners.reduce((a,o)=>a+o.profit,0);return <><Header eyebrow="Monday, 30 November 2026" title="Good morning, admin." action={<button className="button ghost"><Bell size={16}/> Notifications</button>}/><section className="grid stats"><Stat label="Total users" value={String(users.length)} foot="All active records" icon={<UsersIcon size={18}/>}/><Stat label="Active deals" value={String(users.length)} foot="Installments in progress" icon={<Smartphone size={18}/>}/><Stat label="Pending collection" value={money(pending)} foot="Across all active deals" icon={<CircleDollarSign size={18}/>}/><Stat label="Profit distributed" value={money(distributed)} foot="Equal split across owners" icon={<BarChart3 size={18}/>}/></section><section className="grid section-grid"><div className="card"><CardTitle title="Owner performance" subtitle="Capital collected and profit share"/><div className="owner-list">{owners.map(o=><div className="owner-row" key={o.id}><div className="avatar pale">{o.initials}</div><div className="grow"><div className="owner-name">{o.name}</div><div className="owner-meta">Investment {money(o.totalInvestment)}</div><div className="progress"><i style={{width:`${Math.min(100,o.totalInvestment/2500)}%`,background:o.color}}/></div></div><div className="owner-profit">{money(o.profit)}</div></div>)}</div></div><div className="card"><CardTitle title="Money flow" subtitle="Current portfolio snapshot"/><div className="kv"><K label="Capital collected" value={money(capital)}/><K label="Pending amount" value={money(pending)}/><K label="Owner profit" value={money(distributed)}/></div><div className="flow"><div className="stat-head"><span>Portfolio collected</span><strong>{capital+pending?Math.round(capital/(capital+pending)*100):0}%</strong></div><div className="progress tall"><i style={{width:`${capital+pending?capital/(capital+pending)*100:0}%`}}/></div><p className="muted">Every approved payment applies its deal markup, then distributes generated profit equally among the four owners.</p></div></div></section><div className="card space-top"><CardTitle title="Recent users" subtitle="Your latest installment accounts" action={<NavLink to="/users" className="button ghost">View all <ChevronRight size={14}/></NavLink>}/><UserTable users={users}/></div></>}
function CardTitle({title,subtitle,action}:{title:string;subtitle:string;action?:React.ReactNode}){return <div className="card-title"><div><h2>{title}</h2><span className="muted">{subtitle}</span></div>{action}</div>}
function K({label,value}:{label:string;value:string}){return <div><small>{label}</small><strong>{value}</strong></div>}
function UserTable({users}:{users:User[]}){const nav=useNavigate();return <div className="table-wrap"><table className="table"><thead><tr><th>User</th><th>Tracking ID</th><th>Mobile</th><th>Total price</th><th>Pending</th><th>Status</th></tr></thead><tbody>{users.length?users.map(u=><tr key={u.id} className="clickable" onClick={()=>nav(`/users/${u.id}`)}><td><div className="profile"><div className="avatar">{u.name.split(' ').map(x=>x[0]).join('').slice(0,2)}</div><div><strong>{u.name}</strong><div className="muted">{u.phone}</div></div></div></td><td>{u.trackingId}</td><td>{u.model}</td><td>{money(u.totalPrice)}</td><td>{money(u.pending)}</td><td><span className={`badge ${u.pending?'warn':''}`}>{u.pending?'Active':'Completed'}</span></td></tr>):<tr><td colSpan={6}><div className="empty">No users found.</div></td></tr>}</tbody></table></div>}
function UsersPage({users,onCreate}:{users:User[];onCreate:(u:User)=>void}){const [q,setQ]=useState(''),[open,setOpen]=useState(false);const filtered=useMemo(()=>users.filter(u=>`${u.name} ${u.phone} ${u.trackingId}`.toLowerCase().includes(q.toLowerCase())),[users,q]);return <><Header eyebrow="Customer portfolio" title="Users & deals" action={<button className="button primary" onClick={()=>setOpen(true)}><UserPlus size={16}/> Add new user</button>}/><div className="card"><div className="toolbar"><div className="search"><Search size={16}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search name, number or tracking ID"/></div><span className="muted">{filtered.length} records</span></div><UserTable users={filtered}/></div>{open&&<AddUser onClose={()=>setOpen(false)} onCreate={u=>{onCreate(u);setOpen(false)}}/>}</>}
function AddUser({onClose,onCreate}:{onClose:()=>void;onCreate:(u:User)=>void}){const [f,setF]=useState({name:'',phone:'',model:'',actual:'',markup:'40',totalOverride:'',advance:'',monthly:'',start:new Date().toISOString().slice(0,10)});const set=(k:string,v:string)=>setF({...f,[k]:v});const actual=+f.actual||0,markup=+f.markup||0,calculatedTotal=Math.round(actual*(1+markup/100)),total=+f.totalOverride||calculatedTotal,advance=+f.advance||0;return <div className="modal-backdrop"><form className="modal" onSubmit={e=>{e.preventDefault();onCreate({id:`u${Date.now()}`,name:f.name,phone:f.phone,trackingId:`BD-${Math.floor(1000+Math.random()*8999)}`,model:f.model,actualAmount:actual,markup,totalPrice:total,advance,monthly:+f.monthly||0,pending:Math.max(0,total-advance),startDate:f.start,paidMonths:[]})}}><div className="modal-head"><h2>Add user & deal</h2><button type="button" className="close" onClick={onClose}><X size={16}/></button></div><p className="muted">Create the profile and first mobile deal together.</p><div className="form-grid"><Field label="Full name"><input required value={f.name} onChange={e=>set('name',e.target.value)}/></Field><Field label="WhatsApp number"><input required value={f.phone} onChange={e=>set('phone',e.target.value)}/></Field><Field label="Mobile model"><input required value={f.model} onChange={e=>set('model',e.target.value)}/></Field><Field label="Start date"><input type="date" required value={f.start} onChange={e=>set('start',e.target.value)}/></Field><Field label="Actual amount (PKR)"><input type="number" required value={f.actual} onChange={e=>set('actual',e.target.value)}/></Field><Field label="Markup %"><input type="number" required value={f.markup} onChange={e=>set('markup',e.target.value)}/></Field><Field label="Total selling price (optional override)"><input type="number" value={f.totalOverride} onChange={e=>set('totalOverride',e.target.value)} placeholder={String(calculatedTotal)}/></Field><Field label="Advance payment"><input type="number" required value={f.advance} onChange={e=>set('advance',e.target.value)}/></Field><Field label="Monthly installment"><input type="number" required value={f.monthly} onChange={e=>set('monthly',e.target.value)}/></Field></div><div className="card formula"><div className="kv"><K label="Total price" value={money(total)}/><K label="Pending" value={money(Math.max(0,total-advance))}/><K label="Advance profit" value={money(profitForPayment(advance,markup))}/></div></div><div className="modal-actions"><button type="button" className="button ghost" onClick={onClose}>Cancel</button><button className="button primary">Create user</button></div></form></div>}
function UserDetail({users,onUpdate,onApprove}:{users:User[];onUpdate:(id:string,patch:Partial<User>)=>void;onApprove:(userId:string,month:string,amount:number)=>Promise<{pending:number;profit:number}>}){
  const {id}=useParams(), nav=useNavigate(), user=users.find(item=>item.id===id)
  const [activeUser,setActiveUser]=useState(user)
  const [payments,setPayments]=useState<Payment[]>([])
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    if(!user)return
    setActiveUser(user)
    const load=async()=>{
      try{
        if(supabase){const result=await loadPayments(user.id);setActiveUser(result.user);setPayments(result.payments);onUpdate(user.id,result.user)}
        else setPayments(months.map((month,i)=>({id:`${user.id}-${i}`,month,amount:user.monthly,date:user.paidMonths.includes(i)?new Date().toISOString().slice(0,10):'',profit:profitForPayment(user.monthly,user.markup),paid:user.paidMonths.includes(i)})))
      }catch(cause){setMessage(cause instanceof Error?cause.message:'Unable to load payment history.')}
    }
    void load()
  },[id])
  if(!activeUser)return <><Header eyebrow="Not found" title="User not found"/><button className="button ghost" onClick={()=>nav('/users')}><ChevronLeft size={15}/> Back</button></>
  const approve=async(index:number)=>{
    const payment=payments[index]
    if(!payment||payment.paid||busy)return
    setBusy(true);setMessage('')
    try{
      const result=await onApprove(activeUser.id,payment.month,payment.amount)
      setPayments(value=>value.map((item,n)=>n===index?{...item,paid:true,date:new Date().toISOString().slice(0,10),profit:result.profit}:item))
      const updated={...activeUser,pending:result.pending,paidMonths:[...new Set([...activeUser.paidMonths,index])]}
      setActiveUser(updated);onUpdate(activeUser.id,updated)
    }catch(cause){setMessage(cause instanceof Error?cause.message:'Payment approval failed.')}
    finally{setBusy(false)}
  }
  const approveUnpaid=async()=>{for(let index=0;index<payments.length;index+=1)if(!payments[index].paid)await approve(index)}
  const remind=(payment:Payment)=>{const text=encodeURIComponent(`Hello ${activeUser.name}, your ${payment.month} installment of ${money(payment.amount)} for ${activeUser.model} is pending. Please arrange payment. Tracking ID: ${activeUser.trackingId}`);window.open(`https://wa.me/${activeUser.phone.replace(/\D/g,'')}?text=${text}`,'_blank')}
  return <><Header eyebrow={`Users / ${activeUser.trackingId}`} title={activeUser.name} action={<button className="button ghost" onClick={()=>nav('/users')}><ChevronLeft size={15}/> Back</button>}/>{message&&<div className="alert">{message}</div>}<div className="card detail"><div className="profile"><div className="profile-avatar">{activeUser.name.split(' ').map(x=>x[0]).join('').slice(0,2)}</div><div><h2>{activeUser.name}</h2><div className="muted">{activeUser.phone} · {activeUser.trackingId}</div></div></div><div className="kv six"><K label="Mobile" value={activeUser.model}/><K label="Actual price" value={money(activeUser.actualAmount)}/><K label="Markup" value={`${activeUser.markup}%`}/><K label="Total price" value={money(activeUser.totalPrice)}/><K label="Advance" value={money(activeUser.advance)}/><K label="Pending" value={money(activeUser.pending)}/></div></div><div className="card"><CardTitle title="Installment tracker · 2026" subtitle={`${money(activeUser.monthly)} per month · ${activeUser.markup}% profit applied to every payment`} action={<button className="button dark" disabled={busy} onClick={()=>void approveUnpaid()}><Check size={15}/> Approve unpaid</button>}/><div className="installments">{months.map((month,index)=>{const payment=payments.find(item=>item.month===month)||{id:`${activeUser.id}-${index}`,month,amount:activeUser.monthly,date:'',profit:profitForPayment(activeUser.monthly,activeUser.markup),paid:false};return <div className="month-wrap" key={payment.id}><button className={`month ${payment.paid?'paid':''}`} disabled={busy||payment.paid} onClick={()=>void approve(index)}><div className="month-top"><span>{month}</span>{payment.paid?<Check size={14}/>:<span>Unpaid</span>}</div><span className="month-amt">{money(payment.amount)}</span><small>{payment.paid?`Paid ${payment.date}`:'Click to approve'}</small></button>{!payment.paid&&<button className="button ghost reminder" onClick={()=>remind(payment)}>WhatsApp</button>}</div>})}</div></div><div className="card space-top"><CardTitle title="Payment history" subtitle="Profit generated and reminder actions"/><div className="table-wrap"><table className="table"><thead><tr><th>Month</th><th>Payment</th><th>Profit generated</th><th>Date</th><th>Action</th></tr></thead><tbody>{payments.filter(payment=>payment.paid||months.indexOf(payment.month)<new Date().getMonth()).map(payment=><tr key={payment.id}><td>{payment.month} 2026</td><td>{money(payment.amount)}</td><td>{money(payment.profit)}</td><td>{payment.date||'—'}</td><td>{!payment.paid&&<button className="button ghost" onClick={()=>remind(payment)}>WhatsApp reminder</button>}</td></tr>)}</tbody></table></div></div></>
}
function SettingsPage({email}:{email:string}){return <><Header eyebrow="Workspace controls" title="Settings"/><div className="grid section-grid"><div className="card"><CardTitle title="Admin access" subtitle="Only this email is allowed to sign in"/><Field label="Allowlisted admin email"><input readOnly value={email}/></Field><div className="alert success">Public signup is disabled. Configure the same allowlist in Supabase RLS.</div></div><div className="card"><CardTitle title="Profit rule" subtitle="Applied automatically on payment approval"/><p className="muted">Markup is calculated on every amount received, including advance and bulk payments. Generated profit is divided equally between the four owners; the remainder is treated as business capital.</p><div className="formula"><div className="stat-head"><span>Example payment</span><strong>PKR 10,000</strong></div><div className="stat-head"><span>40% owner profit</span><strong>PKR 4,000</strong></div><div className="stat-head"><span>Each owner receives</span><strong>PKR 1,000</strong></div></div></div></div></>}
