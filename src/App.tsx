import { useEffect, useMemo, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { BarChart3, Bell, Check, ChevronLeft, ChevronRight, CircleDollarSign, ImagePlus, LogOut, Pencil, Plus, Search, Settings, ShieldCheck, Smartphone, Trash2, UserPlus, Users as UsersIcon, X } from 'lucide-react'
import { adminEmail, supabase } from './lib/supabase'
import { money, profitForPayment, type Owner, type Payment, type User } from './types'
import { approveInstallment, createOwner, createUserWithDeal, deleteOwner, loadPayments, loadWorkspace, updateOwner, uploadOwnerPhoto, uploadUserPhoto } from './lib/data'

const configuredAdmin = adminEmail || 'sartajahmad693@gmail.com'
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const todayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

export default function App(){
  const [loggedIn, setLoggedIn] = useState(() => Boolean(supabase ? false : localStorage.getItem('business-data-session') === 'true'))
  const [users, setUsers] = useState<User[]>([])
  const [ownerRows, setOwnerRows] = useState<Owner[]>([])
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
    <Route path="/users" element={<UsersPage users={users} onCreate={async input=>{const created=await createUserWithDeal(input);setUsers(value=>[created,...value])}}/>}/>
    <Route path="/owners" element={<OwnersPage owners={ownerRows} onChange={setOwnerRows}/>}/>
    <Route path="/users/:id" element={<UserDetail users={users} onUpdate={(id, patch)=>setUsers(value=>value.map(item=>item.id===id?{...item,...patch}:item))} onApprove={async (userId, month, amount)=>{if(!supabase){const current=users.find(item=>item.id===userId);return {pending:Math.max(0,(current?.pending||0)-amount),profit:profitForPayment(amount,current?.markup||0)}};const result=await approveInstallment(userId, month, amount);setUsers(value=>value.map(item=>item.id===userId?{...item,pending:result.pending,paidMonths:[...item.paidMonths, months.indexOf(month)]}:item));await refreshWorkspace();return result}}/>}/>
    <Route path="/settings" element={<SettingsPage/>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></Layout>
}

function Login({onLogin}:{onLogin:(email:string,password:string)=>Promise<void>}){const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const submit=async(e:React.FormEvent)=>{e.preventDefault();setError('');setBusy(true);try{await onLogin(email,password)}catch(x){setError(x instanceof Error?x.message:'Sign in failed.')}finally{setBusy(false)}};return <main className="login-page"><form className="login-card" onSubmit={submit}><Brand/><h1>Welcome back.</h1><p>Private operations dashboard for your installment business. Only the configured administrator can access this workspace.</p><Field label="Email"><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Enter your email" required/></Field><Field label="Password"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></Field>{error&&<div className="alert">{error}</div>}<button className="button primary full" disabled={busy}>{busy?'Signing in…':'Sign in securely'} <ShieldCheck size={15}/></button></form></main>}
function Brand(){return <div className="brand"><div className="brand-mark">B</div><span>Business Data</span></div>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <div className="field"><label>{label}</label>{children}</div>}
function Layout({children,email,onLogout}:{children:React.ReactNode;email:string;onLogout:()=>void}){return <div className="app"><div className="shell"><aside className="sidebar"><Brand/><nav className="nav"><NavLink to="/"><BarChart3 size={18}/><span>Overview</span></NavLink><NavLink to="/users"><UsersIcon size={18}/><span>Users & deals</span></NavLink><NavLink to="/owners"><UsersIcon size={18}/><span>Owners</span></NavLink><NavLink to="/settings"><Settings size={18}/><span>Settings</span></NavLink></nav><div className="side-note">Private admin workspace<br/><strong>{email}</strong></div><button className="button ghost" onClick={onLogout}><LogOut size={16}/><span>Sign out</span></button></aside><main className="main">{children}</main></div></div>}
function Header({eyebrow,title,action}:{eyebrow:string;title:string;action?:React.ReactNode}){return <header className="topbar"><div><div className="eyebrow">{eyebrow}</div><h1 className="page-title">{title}</h1></div><div className="top-actions">{action}<div className="avatar">SA</div></div></header>}
function Stat({label,value,foot,icon}:{label:string;value:string;foot:string;icon:React.ReactNode}){return <div className="card stat-card"><div className="stat-head"><span>{label}</span>{icon}</div><div className="stat-value">{value}</div><div className="stat-foot">{foot}</div></div>}
  function Dashboard({users,owners}:{users:User[];owners:Owner[]}){const pending=users.reduce((a,u)=>a+u.pending,0),capital=users.reduce((a,u)=>a+u.totalPrice-u.pending,0),distributed=owners.reduce((a,o)=>a+o.profit,0);return <><Header eyebrow={todayLabel} title="Good morning, admin." action={<button className="button ghost"><Bell size={16}/> Notifications</button>}/><section className="grid stats"><Stat label="Total users" value={String(users.length)} foot="All active records" icon={<UsersIcon size={18}/>}/><Stat label="Active deals" value={String(users.length)} foot="Installments in progress" icon={<Smartphone size={18}/>}/><Stat label="Pending collection" value={money(pending)} foot="Across all active deals" icon={<CircleDollarSign size={18}/>}/><Stat label="Profit distributed" value={money(distributed)} foot="Equal split across owners" icon={<BarChart3 size={18}/>}/></section><section className="grid section-grid"><div className="card"><CardTitle title="Owner performance" subtitle="Capital collected and profit share"/><div className="owner-list">{owners.length?owners.map(o=><div className="owner-row" key={o.id}><OwnerAvatar owner={o}/><div className="grow"><div className="owner-name">{o.name}</div><div className="owner-meta">Investment {money(o.totalInvestment)}</div><div className="progress"><i style={{width:`${o.totalInvestment>0?Math.min(100,o.totalInvestment/2500):0}%`,background:o.color}}/></div></div><div className="owner-profit">{money(o.profit)}</div></div>):<EmptyState text="No data available. Please add owners from the Owners page."/>}</div></div><div className="card"><CardTitle title="Money flow" subtitle="Current portfolio snapshot"/><div className="kv"><K label="Capital collected" value={money(capital)}/><K label="Pending amount" value={money(pending)}/><K label="Owner profit" value={money(distributed)}/></div><div className="flow"><div className="stat-head"><span>Portfolio collected</span><strong>{capital+pending?Math.round(capital/(capital+pending)*100):0}%</strong></div><div className="progress tall"><i style={{width:`${capital+pending?capital/(capital+pending)*100:0}%`}}/></div><p className="muted">Every approved payment applies its deal markup, then distributes generated profit equally among the owners currently stored in the database.</p></div></div></section><div className="card space-top"><CardTitle title="Recent users" subtitle="Your latest installment accounts" action={<NavLink to="/users" className="button ghost">View all <ChevronRight size={14}/></NavLink>}/>{users.length?<UserTable users={users}/>:<EmptyState text="No data available. Please add users from Users & deals."/>}</div></>}
function CardTitle({title,subtitle,action}:{title:string;subtitle:string;action?:React.ReactNode}){return <div className="card-title"><div><h2>{title}</h2><span className="muted">{subtitle}</span></div>{action}</div>}
function K({label,value}:{label:string;value:string}){return <div><small>{label}</small><strong>{value}</strong></div>}
function UserAvatar({user}:{user:User}){return user.photoUrl?<img className="avatar user-photo" src={user.photoUrl} alt={user.name}/>:<div className="avatar">{user.name.split(' ').map(x=>x[0]).join('').slice(0,2)}</div>}
function UserTable({users}:{users:User[]}){const nav=useNavigate();return <div className="table-wrap"><table className="table"><thead><tr><th>User</th><th>Tracking ID</th><th>Mobile</th><th>Total price</th><th>Pending</th><th>Status</th></tr></thead><tbody>{users.length?users.map(u=><tr key={u.id} className="clickable" onClick={()=>nav(`/users/${u.id}`)}><td><div className="profile"><UserAvatar user={u}/><div><strong>{u.name}</strong><div className="muted">{u.phone}</div></div></div></td><td>{u.trackingId}</td><td>{u.model}</td><td>{money(u.totalPrice)}</td><td>{money(u.pending)}</td><td><span className={`badge ${u.pending?'warn':''}`}>{u.pending?'Active':'Completed'}</span></td></tr>):<tr><td colSpan={6}><div className="empty">No users found.</div></td></tr>}</tbody></table></div>}
function UsersPage({users,onCreate}:{users:User[];onCreate:(u:User)=>Promise<void>}){const [q,setQ]=useState(''),[open,setOpen]=useState(false);const filtered=useMemo(()=>users.filter(u=>`${u.name} ${u.phone} ${u.trackingId}`.toLowerCase().includes(q.toLowerCase())),[users,q]);return <><Header eyebrow="Customer portfolio" title="Users & deals" action={<button className="button primary" onClick={()=>setOpen(true)}><UserPlus size={16}/> Add new user</button>}/><div className="card"><div className="toolbar"><div className="search"><Search size={16}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search name, number or tracking ID"/></div><span className="muted">{filtered.length} records</span></div><UserTable users={filtered}/></div>{open&&<AddUser onClose={()=>setOpen(false)} onCreate={async u=>{await onCreate(u);setOpen(false)}}/>}</>}
function AddUser({onClose,onCreate}:{onClose:()=>void;onCreate:(u:User)=>Promise<void>}){
  const [f,setF]=useState({name:'',phone:'',trackingId:'',model:'',actual:'',markup:'',totalOverride:'',advance:'',monthly:'',start:new Date().toISOString().slice(0,10)})
  const [photo,setPhoto]=useState<File|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const set=(k:string,v:string)=>setF(value=>({...value,[k]:v}))
  const actual=+f.actual||0, markup=+f.markup||0, calculatedTotal=Math.round(actual*(1+markup/100)), total=+f.totalOverride||calculatedTotal, advance=+f.advance||0, monthly=+f.monthly||0, pending=Math.max(0,total-advance), duration=monthly>0?Math.ceil(pending/monthly):0
  const submit=async()=>{
    setBusy(true);setError('')
    try{
      const photoUrl=supabase&&photo?await uploadUserPhoto(photo):null
      await onCreate({id:`u${Date.now()}`,name:f.name,phone:f.phone,trackingId:f.trackingId,photoUrl,model:f.model,actualAmount:actual,markup,totalPrice:total,advance,monthly,pending,startDate:f.start,paidMonths:[]})
      onClose()
    }catch(cause){setError(cause instanceof Error?cause.message:'Unable to upload the user photo.')}
    finally{setBusy(false)}
  }
  return <div className="modal-backdrop"><form className="modal wide-modal" onSubmit={e=>{e.preventDefault();void submit()}}><div className="modal-head"><div><div className="eyebrow">New account</div><h2>Add user & deal</h2></div><button type="button" className="close" onClick={onClose}><X size={16}/></button></div><p className="muted">Create the customer profile and first installment deal together.</p>{error&&<div className="alert">{error}</div>}<div className="form-section"><h3>Customer profile</h3><div className="form-grid"><Field label="Full name"><input required value={f.name} onChange={e=>set('name',e.target.value)} placeholder="Customer name"/></Field><Field label="WhatsApp number"><input required value={f.phone} onChange={e=>set('phone',e.target.value)} placeholder="+92 300 0000000"/></Field><Field label="Tracking ID"><input required value={f.trackingId} onChange={e=>set('trackingId',e.target.value.toUpperCase())} placeholder="BD-1001"/></Field><Field label="Customer photo"><label className="upload-field"><ImagePlus size={18}/><span>{photo?.name||'Choose a photo'}</span><input type="file" accept="image/*" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></label></Field></div></div><div className="form-section"><h3>Deal details</h3><div className="form-grid"><Field label="Mobile model"><input required value={f.model} onChange={e=>set('model',e.target.value)} placeholder="Phone model"/></Field><Field label="Start date"><input type="date" required value={f.start} onChange={e=>set('start',e.target.value)}/></Field><Field label="Actual amount (PKR)"><input type="number" min="0" required value={f.actual} onChange={e=>set('actual',e.target.value)} placeholder="20000"/></Field><Field label="Markup percentage"><input type="number" min="0" step="0.01" required value={f.markup} onChange={e=>set('markup',e.target.value)} placeholder="Enter percentage"/></Field><Field label="Total selling price"><input type="number" min="0" value={f.totalOverride} onChange={e=>set('totalOverride',e.target.value)} placeholder={String(calculatedTotal)}/></Field><Field label="Advance payment"><input type="number" min="0" required value={f.advance} onChange={e=>set('advance',e.target.value)} placeholder="0"/></Field><Field label="Monthly installment"><input type="number" min="1" required value={f.monthly} onChange={e=>set('monthly',e.target.value)} placeholder="5000"/></Field></div></div><div className="card formula"><div className="kv four"><K label="Total price" value={money(total)}/><K label="Pending amount" value={money(pending)}/><K label="Estimated months" value={duration?String(duration):'—'}/><K label="Estimated finish" value={duration?`${Math.ceil(duration/12)} year${Math.ceil(duration/12)===1?'':'s'}`:'—'}/></div></div><div className="modal-actions"><button type="button" className="button ghost" onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy?'Saving…':'Create user'} <Plus size={15}/></button></div></form></div>
}
function UserDetail({users,onUpdate,onApprove}:{users:User[];onUpdate:(id:string,patch:Partial<User>)=>void;onApprove:(userId:string,month:string,amount:number)=>Promise<{pending:number;profit:number}>}){
  const {id}=useParams(), nav=useNavigate(), user=users.find(item=>item.id===id)
  const [activeUser,setActiveUser]=useState(user)
  const [payments,setPayments]=useState<Payment[]>([])
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const currentYear=new Date().getFullYear()
  const [selectedYear,setSelectedYear]=useState(currentYear)
  const [years,setYears]=useState<number[]>([currentYear])
  useEffect(()=>{
    if(!user)return
    setActiveUser(user)
    const load=async()=>{
      try{
        if(supabase){const result=await loadPayments(user.id,selectedYear);setActiveUser(result.user);setPayments(result.payments);onUpdate(user.id,result.user)}
        else setPayments(months.map((month,i)=>({id:`${user.id}-${selectedYear}-${i}`,month:`${selectedYear} ${month}`,amount:user.monthly,date:user.paidMonths.includes(i)?new Date().toISOString().slice(0,10):'',profit:profitForPayment(user.monthly,user.markup),paid:user.paidMonths.includes(i)})))
      }catch(cause){setMessage(cause instanceof Error?cause.message:'Unable to load payment history.')}
    }
    void load()
  },[id,selectedYear])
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
  return <><Header eyebrow={`Users / ${activeUser.trackingId}`} title={activeUser.name} action={<button className="button ghost" onClick={()=>nav('/users')}><ChevronLeft size={15}/> Back</button>}/>{message&&<div className="alert">{message}</div>}<div className="card detail"><div className="profile"><UserAvatar user={activeUser}/><div><h2>{activeUser.name}</h2><div className="muted">{activeUser.phone} · {activeUser.trackingId}</div></div></div><div className="kv six"><K label="Mobile" value={activeUser.model}/><K label="Actual price" value={money(activeUser.actualAmount)}/><K label="Markup" value={`${activeUser.markup}%`}/><K label="Total price" value={money(activeUser.totalPrice)}/><K label="Advance" value={money(activeUser.advance)}/><K label="Pending" value={money(activeUser.pending)}/></div></div><div className="card"><CardTitle title={`Installment tracker · ${selectedYear}`} subtitle={`${money(activeUser.monthly)} per month · database markup applied to each approved payment`} action={<div className="tracker-actions"><select className="year-select" value={selectedYear} onChange={e=>setSelectedYear(Number(e.target.value))}>{years.map(year=><option key={year} value={year}>{year}</option>)}</select><button className="button ghost" onClick={()=>{const next=Math.max(...years)+1;setYears(value=>[...value,next]);setSelectedYear(next)}}><Plus size={15}/> Add year</button><button className="button dark" disabled={busy} onClick={()=>void approveUnpaid()}><Check size={15}/> Approve unpaid</button></div>}/><div className="installments">{months.map((month,index)=>{const key=`${selectedYear} ${month}`;const payment=payments.find(item=>item.month===key)||{id:`${activeUser.id}-${key}`,month:key,amount:activeUser.monthly,date:'',profit:profitForPayment(activeUser.monthly,activeUser.markup),paid:false};return <div className="month-wrap" key={payment.id}><button className={`month ${payment.paid?'paid':''}`} disabled={busy||payment.paid} onClick={()=>void approve(index)}><div className="month-top"><span>{month}</span>{payment.paid?<Check size={14}/>:<span>Unpaid</span>}</div><span className="month-amt">{money(payment.amount)}</span><small>{payment.paid?`Paid ${payment.date}`:'Click to approve'}</small></button>{!payment.paid&&<button className="button ghost reminder" onClick={()=>remind(payment)}>WhatsApp</button>}</div>})}</div></div><div className="card space-top"><CardTitle title="Payment history" subtitle="Approved payments and reminder actions"/><div className="table-wrap"><table className="table"><thead><tr><th>Month</th><th>Payment</th><th>Profit generated</th><th>Date</th><th>Action</th></tr></thead><tbody>{payments.filter(payment=>payment.paid||payment.month.startsWith(`${selectedYear} `)).map(payment=><tr key={payment.id}><td>{payment.month}</td><td>{money(payment.amount)}</td><td>{money(payment.profit)}</td><td>{payment.date||'—'}</td><td>{!payment.paid&&<button className="button ghost" onClick={()=>remind(payment)}>WhatsApp reminder</button>}</td></tr>)}</tbody></table></div></div></>
}
function SettingsPage(){return <><Header eyebrow="Workspace controls" title="Settings"/><div className="grid section-grid"><div className="card"><CardTitle title="Owner management" subtitle="Manage the people who receive distributed profit" action={<NavLink to="/owners" className="button primary"><Plus size={15}/> Manage owners</NavLink>}/><EmptyState text="Owner names, contacts, investments, photos, and profit totals are loaded from Supabase."/></div><div className="card"><CardTitle title="Database connection" subtitle="Live workspace status"/><div className="alert success">This dashboard reads and writes users, deals, installments, owners, and owner profits through Supabase.</div></div></div></>}

function EmptyState({text}:{text:string}){return <div className="empty-state"><div className="empty-icon"><UsersIcon size={18}/></div><p>{text}</p></div>}
function OwnerAvatar({owner}:{owner:Owner}){return owner.photoUrl?<img className="avatar owner-photo" src={owner.photoUrl} alt={owner.name}/>:<div className="avatar pale">{owner.initials}</div>}
function OwnersPage({owners,onChange}:{owners:Owner[];onChange:React.Dispatch<React.SetStateAction<Owner[]>>}){
  const [open,setOpen]=useState(false),[editing,setEditing]=useState<Owner|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const save=async(input:{name:string;phone:string;investment:number;photo:File|null})=>{setBusy(true);setMessage('');try{let photoUrl=editing?.photoUrl??null;if(input.photo)photoUrl=await uploadOwnerPhoto(input.photo);const saved=editing?await updateOwner(editing.id,{name:input.name,phone:input.phone,investment:input.investment,photoUrl}):await createOwner({name:input.name,phone:input.phone,investment:input.investment,photoUrl});onChange(value=>editing?value.map(item=>item.id===saved.id?{...saved,profit:item.profit,color:item.color}:item):[...value,saved]);setOpen(false);setEditing(null)}catch(cause){setMessage(cause instanceof Error?cause.message:'Unable to save owner.')}finally{setBusy(false)}}
  const remove=async(owner:Owner)=>{if(!window.confirm(`Delete ${owner.name}?`))return;try{await deleteOwner(owner.id);onChange(value=>value.filter(item=>item.id!==owner.id))}catch(cause){setMessage(cause instanceof Error?cause.message:'Unable to delete owner.')}}
  return <><Header eyebrow="Capital partners" title="Owners" action={<button className="button primary" onClick={()=>{if(owners.length>=4){setMessage('The workspace supports up to four owners. Edit or remove an existing owner first.');return}setEditing(null);setOpen(true)}}><Plus size={16}/> Add owner</button>}/>{message&&<div className="alert">{message}</div>}<div className="card"><CardTitle title="Owner directory" subtitle={`${owners.length} owner${owners.length===1?'':'s'} in the database · maximum 4`}/>{owners.length?<div className="owner-directory">{owners.map(owner=><div className="owner-management-row" key={owner.id}><OwnerAvatar owner={owner}/><div className="grow"><strong>{owner.name}</strong><div className="muted">{owner.phone||'No WhatsApp number'} · Investment {money(owner.totalInvestment)}</div></div><div className="owner-profit">{money(owner.profit)}</div><button className="icon-button" onClick={()=>{setEditing(owner);setOpen(true)}} aria-label={`Edit ${owner.name}`}><Pencil size={16}/></button><button className="icon-button danger" onClick={()=>void remove(owner)} aria-label={`Delete ${owner.name}`}><Trash2 size={16}/></button></div>)}</div>:<EmptyState text="No data available. Please add an owner from this page."/>}</div>{open&&<OwnerModal owner={editing} busy={busy} onClose={()=>{setOpen(false);setEditing(null)}} onSave={save}/>}</>}
function OwnerModal({owner,busy,onClose,onSave}:{owner:Owner|null;busy:boolean;onClose:()=>void;onSave:(input:{name:string;phone:string;investment:number;photo:File|null})=>Promise<void>}){const [name,setName]=useState(owner?.name||''),[phone,setPhone]=useState(owner?.phone||''),[investment,setInvestment]=useState(owner?String(owner.totalInvestment):''),[photo,setPhoto]=useState<File|null>(null);return <div className="modal-backdrop"><form className="modal" onSubmit={e=>{e.preventDefault();void onSave({name,phone,investment:Number(investment)||0,photo})}}><div className="modal-head"><h2>{owner?'Edit owner':'Add owner'}</h2><button type="button" className="close" onClick={onClose}><X size={16}/></button></div><p className="muted">Owner information is saved directly to Supabase.</p><div className="form-grid"><Field label="Owner name"><input required value={name} onChange={e=>setName(e.target.value)} placeholder="Enter owner name"/></Field><Field label="WhatsApp number"><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Enter WhatsApp number"/></Field><Field label="Total investment"><input type="number" min="0" required value={investment} onChange={e=>setInvestment(e.target.value)} placeholder="Enter amount"/></Field><Field label="Owner photo"><label className="upload-field"><ImagePlus size={18}/><span>{photo?.name||'Choose a photo'}</span><input type="file" accept="image/*" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></label></Field></div><div className="modal-actions"><button type="button" className="button ghost" onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy?'Saving…':owner?'Save changes':'Add owner'}</button></div></form></div>}
