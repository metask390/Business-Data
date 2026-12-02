export type Owner = { id: string; name: string; phone: string; photoUrl: string | null; initials: string; totalInvestment: number; profit: number; color: string }
export type User = { id: string; name: string; phone: string; trackingId: string; photoUrl: string | null; model: string; actualAmount: number; markup: number; totalPrice: number; advance: number; monthly: number; pending: number; startDate: string; paidMonths: number[] }
export type Payment = { id: string; month: string; amount: number; date: string; profit: number; paid: boolean }

export const money = (value: number) => new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(value)
export const profitForPayment = (amount: number, markupPercent: number) => Math.round(amount * (markupPercent / 100))
export const capitalForPayment = (amount: number, markupPercent: number) => amount - profitForPayment(amount, markupPercent)
