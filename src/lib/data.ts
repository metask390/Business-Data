import { supabase } from './supabase'
import { profitForPayment, type Owner, type Payment, type User } from '../types'

export type Workspace = { users: User[]; owners: Owner[] }
const colors = ['#ef4444','#f97316','#dc2626','#b91c1c']
const initials = (name: string) => name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()
const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  return supabase
}

export async function loadWorkspace(): Promise<Workspace> {
  const client = requireClient()
  const [{ data: ownerRows, error: ownerError }, { data: userRows, error: userError }, { data: dealRows, error: dealError }, { data: profitRows, error: profitError }] = await Promise.all([
    client.from('owners').select('id,name,whatsapp_number,photo_url,total_investment').order('created_at'),
    client.from('users').select('id,name,whatsapp_number,tracking_id,photo_url,created_at').order('created_at', { ascending: false }),
    client.from('deals').select('id,user_id,mobile_model,actual_amount,markup_percentage,total_price,advance_paid,monthly_installment,pending_amount,start_date'),
    client.from('owner_profits').select('owner_id,profit_amount'),
  ])
  if (ownerError) throw ownerError
  if (userError) throw userError
  if (dealError) throw dealError
  if (profitError) throw profitError
  const profitByOwner = new Map<string, number>()
  ;(profitRows ?? []).forEach(row => profitByOwner.set(row.owner_id, (profitByOwner.get(row.owner_id) ?? 0) + Number(row.profit_amount ?? 0)))
  const owners: Owner[] = (ownerRows ?? []).map((row, index) => ({ id: row.id, name: row.name, phone: row.whatsapp_number ?? '', photoUrl: row.photo_url, initials: initials(row.name), totalInvestment: Number(row.total_investment ?? 0), profit: profitByOwner.get(row.id) ?? 0, color: colors[index % colors.length] }))
  const deals = dealRows ?? []
  const users: User[] = (userRows ?? []).map(row => {
    const deal = deals.find(item => item.user_id === row.id)
    return { id: row.id, name: row.name, phone: row.whatsapp_number, trackingId: row.tracking_id, photoUrl: row.photo_url ?? null, model: deal?.mobile_model ?? 'No deal', actualAmount: Number(deal?.actual_amount ?? 0), markup: Number(deal?.markup_percentage ?? 0), totalPrice: Number(deal?.total_price ?? 0), advance: Number(deal?.advance_paid ?? 0), monthly: Number(deal?.monthly_installment ?? 0), pending: Number(deal?.pending_amount ?? 0), startDate: deal?.start_date ?? row.created_at, paidMonths: [] }
  })
  return { users, owners }
}

export async function loadPayments(userId: string, year = new Date().getFullYear()): Promise<{ user: User; payments: Payment[] }> {
  const client = requireClient()
  const [{ data: userRow, error: userError }, { data: dealRow, error: dealError }] = await Promise.all([
    client.from('users').select('id,name,whatsapp_number,tracking_id,photo_url,created_at').eq('id', userId).single(),
    client.from('deals').select('id,user_id,mobile_model,actual_amount,markup_percentage,total_price,advance_paid,monthly_installment,pending_amount,start_date').eq('user_id', userId).single(),
  ])
  if (userError) throw userError
  if (dealError) throw dealError
  const { data: installmentRows, error: installmentError } = await client.from('installments').select('id,month_name,amount_paid,is_paid,payment_date,profit_generated').eq('deal_id', dealRow.id).order('payment_date')
  if (installmentError) throw installmentError
  const user: User = { id: userRow.id, name: userRow.name, phone: userRow.whatsapp_number, trackingId: userRow.tracking_id, photoUrl: userRow.photo_url ?? null, model: dealRow.mobile_model, actualAmount: Number(dealRow.actual_amount), markup: Number(dealRow.markup_percentage), totalPrice: Number(dealRow.total_price), advance: Number(dealRow.advance_paid), monthly: Number(dealRow.monthly_installment), pending: Number(dealRow.pending_amount), startDate: dealRow.start_date, paidMonths: [] }
  const saved = new Map((installmentRows ?? []).map(row => [row.month_name, row]))
  const currentPayments = months.map((month, index) => { const key = `${year} ${month}`; const row = saved.get(key) ?? (year === new Date().getFullYear() ? saved.get(month) : undefined); return { id: row?.id ?? `${dealRow.id}-${year}-${index}`, month: key, amount: Number(row?.amount_paid ?? dealRow.monthly_installment), date: row?.payment_date ?? '', profit: Number(row?.profit_generated ?? profitForPayment(Number(dealRow.monthly_installment), Number(dealRow.markup_percentage))), paid: Boolean(row?.is_paid) } })
  const currentKeys = new Set(currentPayments.map(payment => payment.month))
  const historicalPayments = (installmentRows ?? []).filter(row => !currentKeys.has(row.month_name) && !(year === new Date().getFullYear() && months.includes(row.month_name))).map(row => ({ id: row.id, month: row.month_name, amount: Number(row.amount_paid), date: row.payment_date ?? '', profit: Number(row.profit_generated ?? 0), paid: Boolean(row.is_paid) }))
  const payments = [...currentPayments, ...historicalPayments]
  user.paidMonths = currentPayments.flatMap(payment => payment.paid ? [months.indexOf(payment.month.split(' ').pop() ?? '')] : [])
  return { user, payments }
}

export async function createUserWithDeal(input: Omit<User, 'id' | 'paidMonths'>): Promise<User> {
  const client = requireClient()
  const { data: userRow, error: userError } = await client.from('users').insert({ name: input.name, whatsapp_number: input.phone, tracking_id: input.trackingId, photo_url: input.photoUrl }).select('id').single()
  if (userError) throw userError
  const { data: dealRow, error: dealError } = await client.from('deals').insert({ user_id: userRow.id, mobile_model: input.model, actual_amount: input.actualAmount, markup_percentage: input.markup, total_price: input.totalPrice, advance_paid: input.advance, monthly_installment: input.monthly, pending_amount: input.pending, start_date: input.startDate }).select('id').single()
  if (dealError) { await client.from('users').delete().eq('id', userRow.id); throw dealError }
  if (input.advance > 0) {
    const { error: advanceError } = await client.from('installments').insert({ deal_id: dealRow.id, month_name: `Advance ${input.startDate}`, amount_paid: input.advance, is_paid: true, payment_date: input.startDate, profit_generated: profitForPayment(input.advance, input.markup) })
    if (advanceError) throw advanceError
  }
  return { ...input, id: userRow.id, paidMonths: [] }
}

export async function approveInstallment(userId: string, month: string, amount: number) {
  const client = requireClient()
  const { data: deal, error: dealError } = await client.from('deals').select('id').eq('user_id', userId).single()
  if (dealError) throw dealError
  const { data, error } = await client.rpc('approve_installment', { p_deal_id: deal.id, p_month_name: month, p_amount: amount })
  if (error) throw error
  return { pending: Number(data.pending_amount), profit: Number(data.profit_generated) }
}

export async function uploadOwnerPhoto(file: File) {
  const client = requireClient()
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${crypto.randomUUID()}.${extension}`
  const { error } = await client.storage.from('owner-photos').upload(path, file, { upsert: false, contentType: file.type })
  if (error) throw error
  return client.storage.from('owner-photos').getPublicUrl(path).data.publicUrl
}

export async function uploadUserPhoto(file: File) {
  const client = requireClient()
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${crypto.randomUUID()}.${extension}`
  const { error } = await client.storage.from('user-photos').upload(path, file, { upsert: false, contentType: file.type })
  if (error) throw error
  return client.storage.from('user-photos').getPublicUrl(path).data.publicUrl
}

export async function createOwner(input: { name: string; phone: string; investment: number; photoUrl: string | null }): Promise<Owner> {
  const client = requireClient()
  const { data, error } = await client.from('owners').insert({ name: input.name, whatsapp_number: input.phone, total_investment: input.investment, photo_url: input.photoUrl }).select('id,name,whatsapp_number,photo_url,total_investment').single()
  if (error) throw error
  return { id: data.id, name: data.name, phone: data.whatsapp_number ?? '', photoUrl: data.photo_url, initials: initials(data.name), totalInvestment: Number(data.total_investment), profit: 0, color: colors[0] }
}

export async function updateOwner(id: string, input: { name: string; phone: string; investment: number; photoUrl: string | null }): Promise<Owner> {
  const client = requireClient()
  const { data, error } = await client.from('owners').update({ name: input.name, whatsapp_number: input.phone, total_investment: input.investment, photo_url: input.photoUrl }).eq('id', id).select('id,name,whatsapp_number,photo_url,total_investment').single()
  if (error) throw error
  return { id: data.id, name: data.name, phone: data.whatsapp_number ?? '', photoUrl: data.photo_url, initials: initials(data.name), totalInvestment: Number(data.total_investment), profit: 0, color: colors[0] }
}

export async function deleteOwner(id: string) {
  const client = requireClient()
  const { error } = await client.from('owners').delete().eq('id', id)
  if (error) throw error
}
