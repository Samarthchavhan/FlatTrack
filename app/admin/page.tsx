'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Wallet,
  Wrench,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { SocietyFlat, MaintenanceBill, SocietyComplaint } from '@/lib/supabase'

const PASSCODE = 'Sai@1234'
const AUTH_KEY = 'flattrack_admin_auth'
const UPI_KEY = 'flattrack_upi'
const DEFAULT_UPI = 'society@upi'
const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer']
const BILL_FILTERS = ['All', 'PENDING', 'PAID'] as const
const COMPLAINT_STATUSES: SocietyComplaint['status'][] = ['OPEN', 'IN_PROGRESS', 'RESOLVED']

type BillFilter = (typeof BILL_FILTERS)[number]

const STATUS_ACTIVE: Record<SocietyComplaint['status'], string> = {
  OPEN: 'border-red-400/40 bg-red-400/20 text-red-200',
  IN_PROGRESS: 'border-amber-400/40 bg-amber-400/20 text-amber-200',
  RESOLVED: 'border-emerald-400/40 bg-emerald-400/20 text-emerald-200',
}

function rupees(value: number): string {
  return `₹${value.toLocaleString('en-IN')}`
}

function stamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function whatsappLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '')
  const full = digits.length === 10 ? `91${digits}` : digits
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`
}

export default function AdminPage() {
  const [authReady, setAuthReady] = useState<boolean>(false)
  const [authed, setAuthed] = useState<boolean>(false)
  const [passInput, setPassInput] = useState<string>('')
  const [passError, setPassError] = useState<string | null>(null)

  const [upi, setUpi] = useState<string>(DEFAULT_UPI)
  const [flats, setFlats] = useState<SocietyFlat[]>([])
  const [bills, setBills] = useState<MaintenanceBill[]>([])
  const [complaints, setComplaints] = useState<SocietyComplaint[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [billFilter, setBillFilter] = useState<BillFilter>('All')
  const [modes, setModes] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    try {
      setAuthed(window.localStorage.getItem(AUTH_KEY) === 'true')
      const savedUpi = window.localStorage.getItem(UPI_KEY)
      if (savedUpi) setUpi(savedUpi)
    } catch {
      setAuthed(false)
    }
    setAuthReady(true)
  }, [])

  const fetchFlats = useCallback(async () => {
    const { data, error } = await supabase.from('society_flats').select('*').order('flat_no', { ascending: true })
    if (error) {
      setLoadError(error.message)
      return
    }
    setFlats((data ?? []) as SocietyFlat[])
  }, [])

  const fetchBills = useCallback(async () => {
    const { data, error } = await supabase
      .from('maintenance_bills')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) {
      setLoadError(error.message)
      return
    }
    setBills((data ?? []) as MaintenanceBill[])
  }, [])

  const fetchComplaints = useCallback(async () => {
    const { data, error } = await supabase
      .from('society_complaints')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) {
      setLoadError(error.message)
      return
    }
    setComplaints((data ?? []) as SocietyComplaint[])
  }, [])

  useEffect(() => {
    if (!authed) return
    let active = true
    const load = async () => {
      await Promise.all([fetchFlats(), fetchBills(), fetchComplaints()])
      if (active) setLoading(false)
    }
    load()
    const channel = supabase
      .channel('flattrack-admin-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'maintenance_bills' }, () => {
        fetchBills()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'society_complaints' }, () => {
        fetchComplaints()
      })
      .subscribe()
    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [authed, fetchFlats, fetchBills, fetchComplaints])

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (passInput === PASSCODE) {
      try {
        window.localStorage.setItem(AUTH_KEY, 'true')
      } catch {
        setPassError(null)
      }
      setAuthed(true)
      setPassError(null)
      setPassInput('')
      return
    }
    setPassError('Incorrect passcode. Try again.')
  }

  const handleLogout = () => {
    try {
      window.localStorage.removeItem(AUTH_KEY)
    } catch {
      setAuthed(false)
    }
    setAuthed(false)
    setLoading(true)
  }

  const handleUpiChange = (value: string) => {
    setUpi(value)
    try {
      window.localStorage.setItem(UPI_KEY, value)
    } catch {
      setUpi(value)
    }
  }

  const flatMap = useMemo(() => {
    const map = new Map<string, SocietyFlat>()
    flats.forEach((flat) => map.set(flat.flat_no, flat))
    return map
  }, [flats])

  const collected = useMemo(
    () => bills.filter((bill) => bill.status === 'PAID').reduce((sum, bill) => sum + bill.amount, 0),
    [bills]
  )
  const pendingAmount = useMemo(
    () => bills.filter((bill) => bill.status === 'PENDING').reduce((sum, bill) => sum + bill.amount, 0),
    [bills]
  )
  const pendingFlats = useMemo(
    () => new Set(bills.filter((bill) => bill.status === 'PENDING').map((bill) => bill.flat_no)).size,
    [bills]
  )

  const visibleBills = useMemo(
    () => bills.filter((bill) => billFilter === 'All' || bill.status === billFilter),
    [bills, billFilter]
  )

  const markPaid = async (bill: MaintenanceBill) => {
    setActionError(null)
    setBusyId(bill.id)
    const { error } = await supabase
      .from('maintenance_bills')
      .update({
        status: 'PAID',
        payment_mode: modes[bill.id] ?? PAYMENT_MODES[0],
        receipt_no: 'REC-' + bill.flat_no + '-' + Date.now().toString().slice(-4),
        paid_at: new Date().toISOString(),
      })
      .eq('id', bill.id)
    setBusyId(null)
    if (error) {
      setActionError(`Could not mark ${bill.flat_no} as paid: ${error.message}`)
      return
    }
    fetchBills()
  }

  const setComplaintStatus = async (complaint: SocietyComplaint, status: SocietyComplaint['status']) => {
    if (complaint.status === status) return
    setActionError(null)
    setBusyId(complaint.id)
    const { error } = await supabase.from('society_complaints').update({ status }).eq('id', complaint.id)
    setBusyId(null)
    if (error) {
      setActionError(`Could not update complaint: ${error.message}`)
      return
    }
    fetchComplaints()
  }

  if (!authReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#090D16] text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </main>
    )
  }

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#090D16] px-4 text-slate-100">
        <form onSubmit={handleLogin} className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/5 p-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
            <Lock className="h-5 w-5 text-indigo-300" />
          </div>
          <h1 className="mt-4 text-xl font-bold">Committee access</h1>
          <p className="mt-1 text-sm text-slate-400">Enter the passcode to manage bills and complaints.</p>
          <input
            type="password"
            value={passInput}
            onChange={(event) => setPassInput(event.target.value)}
            placeholder="Passcode"
            aria-label="Passcode"
            autoFocus
            className="mt-5 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
          />
          {passError && (
            <p role="alert" className="mt-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-300">
              {passError}
            </p>
          )}
          <button
            type="submit"
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          >
            <ShieldCheck className="h-4 w-4" />
            Unlock
          </button>
          <Link
            href="/"
            className="mt-4 flex items-center justify-center gap-1.5 text-sm text-slate-400 transition hover:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to resident portal
          </Link>
        </form>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#090D16] text-slate-100">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
              <Building2 className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">FlatTrack Committee</h1>
              <p className="text-sm text-slate-400">A-Wing Residency · Kalyan</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <ArrowLeft className="h-4 w-4" />
              Resident portal
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <LogOut className="h-4 w-4" />
              Lock
            </button>
          </div>
        </header>

        {(loadError || actionError) && (
          <div role="alert" className="mt-6 rounded-2xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">
            {actionError ?? `Could not load some data: ${loadError}`}
          </div>
        )}

        <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Collection summary">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Collected
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            </div>
            <p className="mt-3 text-2xl font-bold text-emerald-300">{rupees(collected)}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Pending
              <Clock className="h-5 w-5 text-amber-400" />
            </div>
            <p className="mt-3 text-2xl font-bold text-amber-300">{rupees(pendingAmount)}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Pending flats
              <Building2 className="h-5 w-5 text-indigo-300" />
            </div>
            <p className="mt-3 text-2xl font-bold">{pendingFlats}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <label htmlFor="upi-id" className="flex items-center justify-between text-sm text-slate-400">
              UPI ID
              <Wallet className="h-5 w-5 text-indigo-300" />
            </label>
            <input
              id="upi-id"
              type="text"
              value={upi}
              onChange={(event) => handleUpiChange(event.target.value)}
              className="mt-3 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
            />
          </div>
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Maintenance bills</h2>
            <div className="flex rounded-xl border border-white/10 bg-white/5 p-1" role="tablist" aria-label="Filter bills">
              {BILL_FILTERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={billFilter === item}
                  onClick={() => setBillFilter(item)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    billFilter === item ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 py-14 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading bills…
            </div>
          ) : visibleBills.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-white/10 bg-white/5 py-14 text-center text-sm text-slate-400">
              No bills in this view. Switch the filter to All to see every bill.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {visibleBills.map((bill) => {
                const flat = flatMap.get(bill.flat_no)
                const reminder = `Hello ${flat ? flat.resident_name : 'Resident'}, maintenance for flat ${bill.flat_no} (${bill.billing_month}) of ${rupees(bill.amount)} is pending. Please pay via UPI: ${upi}`
                return (
                  <li key={bill.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold">
                          {bill.flat_no}
                          <span className="ml-2 font-normal text-slate-400">{flat ? flat.resident_name : ''}</span>
                        </p>
                        <p className="text-sm text-slate-400">
                          {bill.billing_month} · {rupees(bill.amount)}
                        </p>
                      </div>
                      {bill.status === 'PAID' ? (
                        <div className="text-right">
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            PAID
                          </span>
                          <p className="mt-1.5 text-xs text-slate-400">
                            {bill.receipt_no ?? '—'} · {bill.payment_mode ?? '—'}
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
                          <Clock className="h-3.5 w-3.5" />
                          PENDING
                        </span>
                      )}
                    </div>
                    {bill.status === 'PENDING' && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                        {flat ? (
                          <a
                            href={whatsappLink(flat.whatsapp_phone, reminder)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                          >
                            <MessageCircle className="h-4 w-4" />
                            WhatsApp Reminder
                          </a>
                        ) : (
                          <span className="text-xs text-slate-500">No phone on file for this flat</span>
                        )}
                        <select
                          value={modes[bill.id] ?? PAYMENT_MODES[0]}
                          onChange={(event) => setModes((prev) => ({ ...prev, [bill.id]: event.target.value }))}
                          aria-label={`Payment mode for ${bill.flat_no}`}
                          className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                        >
                          {PAYMENT_MODES.map((mode) => (
                            <option key={mode} value={mode} className="bg-[#090D16]">
                              {mode}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => markPaid(bill)}
                          disabled={busyId === bill.id}
                          className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {busyId === bill.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                          Mark Paid
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="mt-12 pb-10">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-indigo-300" />
            <h2 className="text-lg font-bold">Complaints</h2>
            <span className="text-xs text-slate-400">{complaints.length} total</span>
          </div>
          {loading ? (
            <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 py-14 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading complaints…
            </div>
          ) : complaints.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-white/10 bg-white/5 py-14 text-center text-sm text-slate-400">
              No complaints raised yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {complaints.map((complaint) => (
                <li key={complaint.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-indigo-500/20 px-2 py-0.5 text-xs font-bold text-indigo-200">
                        {complaint.flat_no}
                      </span>
                      <span className="text-sm font-semibold">{complaint.category}</span>
                    </div>
                    <span className="text-xs text-slate-500">{stamp(complaint.created_at)}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-300">{complaint.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {COMPLAINT_STATUSES.map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setComplaintStatus(complaint, status)}
                        disabled={busyId === complaint.id}
                        aria-pressed={complaint.status === status}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-60 ${
                          complaint.status === status
                            ? STATUS_ACTIVE[status]
                            : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-100'
                        }`}
                      >
                        {status === 'IN_PROGRESS' ? 'IN PROGRESS' : status}
                      </button>
                    ))}
                    {busyId === complaint.id && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}