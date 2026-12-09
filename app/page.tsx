'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { Building2, CheckCircle2, Clock, Receipt, Printer, Search, Send, Loader2, X, Users, MessageSquareWarning } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { SocietyFlat, MaintenanceBill, SocietyComplaint } from '@/lib/supabase'

const CATEGORIES = ['Plumbing', 'Electrical', 'Cleanliness', 'Other']
const DEFAULT_FLAT = 'A-101'

const STATUS_STYLES: Record<SocietyComplaint['status'], string> = {
  OPEN: 'border-red-400/30 bg-red-400/10 text-red-300',
  IN_PROGRESS: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  RESOLVED: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
}

const STATUS_LABELS: Record<SocietyComplaint['status'], string> = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN PROGRESS',
  RESOLVED: 'RESOLVED',
}

function rupees(value: number): string {
  return `₹${value.toLocaleString('en-IN')}`
}

function longDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
}

function stamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function Page() {
  const [flats, setFlats] = useState<SocietyFlat[]>([])
  const [flatsLoaded, setFlatsLoaded] = useState<boolean>(false)
  const [lookupInput, setLookupInput] = useState<string>(DEFAULT_FLAT)
  const [activeFlat, setActiveFlat] = useState<string>(DEFAULT_FLAT)
  const [bills, setBills] = useState<MaintenanceBill[]>([])
  const [billsLoading, setBillsLoading] = useState<boolean>(true)
  const [complaints, setComplaints] = useState<SocietyComplaint[]>([])
  const [complaintsLoading, setComplaintsLoading] = useState<boolean>(true)
  const [receipt, setReceipt] = useState<MaintenanceBill | null>(null)

  const [formFlat, setFormFlat] = useState<string>(DEFAULT_FLAT)
  const [formCategory, setFormCategory] = useState<string>(CATEGORIES[0])
  const [formDescription, setFormDescription] = useState<string>('')
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [formMessage, setFormMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const resident = useMemo(
    () => flats.find((flat) => flat.flat_no.toUpperCase() === activeFlat.toUpperCase()) ?? null,
    [flats, activeFlat]
  )

  const fetchFlats = useCallback(async () => {
    const { data, error } = await supabase.from('society_flats').select('*').order('flat_no', { ascending: true })
    if (error) {
      setLoadError(error.message)
    } else {
      setFlats((data ?? []) as SocietyFlat[])
    }
    setFlatsLoaded(true)
  }, [])

  const fetchBills = useCallback(async (flatNo: string) => {
    setBillsLoading(true)
    const { data, error } = await supabase
      .from('maintenance_bills')
      .select('*')
      .eq('flat_no', flatNo)
      .order('created_at', { ascending: false })
    if (error) {
      setLoadError(error.message)
      setBills([])
    } else {
      setBills((data ?? []) as MaintenanceBill[])
    }
    setBillsLoading(false)
  }, [])

  const fetchComplaints = useCallback(async () => {
    const { data, error } = await supabase
      .from('society_complaints')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) {
      setLoadError(error.message)
    } else {
      setComplaints((data ?? []) as SocietyComplaint[])
    }
    setComplaintsLoading(false)
  }, [])

  useEffect(() => {
    fetchFlats()
    fetchComplaints()
  }, [fetchFlats, fetchComplaints])

  useEffect(() => {
    fetchBills(activeFlat)
  }, [activeFlat, fetchBills])

  useEffect(() => {
    const channel = supabase
      .channel('flattrack-home-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'society_complaints' }, () => {
        fetchComplaints()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'maintenance_bills' }, () => {
        fetchBills(activeFlat)
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeFlat, fetchBills, fetchComplaints])

  useEffect(() => {
    if (resident) setFormFlat(resident.flat_no)
  }, [resident])

  const handleLookup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = lookupInput.trim().toUpperCase()
    if (value) setActiveFlat(value)
  }

  const handleQuickSelect = (value: string) => {
    setLookupInput(value)
    if (value) setActiveFlat(value)
  }

  const handleComplaint = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormMessage(null)
    if (!formFlat) {
      setFormMessage({ type: 'error', text: 'Select a flat number.' })
      return
    }
    if (!formDescription.trim()) {
      setFormMessage({ type: 'error', text: 'Describe the problem in a few words.' })
      return
    }
    setSubmitting(true)
    const { error } = await supabase.from('society_complaints').insert({
      flat_no: formFlat,
      category: formCategory,
      description: formDescription.trim(),
      status: 'OPEN',
    })
    setSubmitting(false)
    if (error) {
      setFormMessage({ type: 'error', text: `Could not raise complaint: ${error.message}` })
      return
    }
    setFormDescription('')
    setFormMessage({ type: 'ok', text: 'Complaint raised and visible on the board.' })
    fetchComplaints()
  }

  const paidTotal = useMemo(
    () => bills.filter((bill) => bill.status === 'PAID').reduce((sum, bill) => sum + bill.amount, 0),
    [bills]
  )
  const pendingTotal = useMemo(
    () => bills.filter((bill) => bill.status === 'PENDING').reduce((sum, bill) => sum + bill.amount, 0),
    [bills]
  )

  return (
    <main className="min-h-screen bg-[#090D16] text-slate-100">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #receipt-print, #receipt-print * { visibility: visible !important; }
          #receipt-print {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
              <Building2 className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">FlatTrack</h1>
              <p className="text-sm text-slate-400">A-Wing Residency · Kalyan</p>
            </div>
          </div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <Users className="h-4 w-4" />
            Committee
          </Link>
        </header>

        {loadError && (
          <div className="mt-6 rounded-2xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">
            Could not load some data: {loadError}
          </div>
        )}

        <section className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">
          <h2 className="text-lg font-bold">Check your dues</h2>
          <form onSubmit={handleLookup} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={lookupInput}
                onChange={(event) => setLookupInput(event.target.value)}
                placeholder="Flat no, e.g. A-101"
                aria-label="Flat number"
                className="w-full rounded-xl border border-white/10 bg-black/30 py-2.5 pl-10 pr-3 text-sm placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
              />
            </div>
            <select
              value={flats.some((flat) => flat.flat_no.toUpperCase() === activeFlat.toUpperCase()) ? activeFlat : ''}
              onChange={(event) => handleQuickSelect(event.target.value)}
              aria-label="Quick select flat"
              className="rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
            >
              <option value="" className="bg-[#090D16]">
                Quick select
              </option>
              {flats.map((flat) => (
                <option key={flat.id} value={flat.flat_no} className="bg-[#090D16]">
                  {flat.flat_no} · {flat.resident_name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
            >
              Look up
            </button>
          </form>

          {!flatsLoaded ? (
            <div className="mt-6 flex items-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading flats…
            </div>
          ) : resident ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <p className="text-xs text-slate-400">Resident</p>
                <p className="mt-1 text-lg font-bold">{resident.resident_name}</p>
                <p className="text-sm text-slate-400">
                  {resident.flat_no} · Floor {resident.floor_no}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <p className="text-xs text-slate-400">Monthly dues</p>
                <p className="mt-1 text-lg font-bold">{rupees(resident.monthly_dues)}</p>
                <p className="text-sm text-slate-400">Pending {rupees(pendingTotal)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <p className="text-xs text-slate-400">Paid so far</p>
                <p className="mt-1 text-lg font-bold text-emerald-300">{rupees(paidTotal)}</p>
                <p className="text-sm text-slate-400">{bills.filter((bill) => bill.status === 'PAID').length} bills</p>
              </div>
            </div>
          ) : (
            <p className="mt-6 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-300">
              No flat found for {activeFlat}. Check the number or pick one from Quick select.
            </p>
          )}

          <div className="mt-6">
            <h3 className="text-sm font-semibold text-slate-300">Bills for {activeFlat}</h3>
            {billsLoading ? (
              <div className="mt-4 flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading bills…
              </div>
            ) : bills.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">No bills found for this flat yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {bills.map((bill) => (
                  <li
                    key={bill.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-4 py-3"
                  >
                    <div>
                      <p className="font-semibold">{bill.billing_month}</p>
                      <p className="text-sm text-slate-400">{rupees(bill.amount)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {bill.status === 'PAID' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          PAID
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
                          <Clock className="h-3.5 w-3.5" />
                          PENDING
                        </span>
                      )}
                      {bill.status === 'PAID' && (
                        <button
                          type="button"
                          onClick={() => setReceipt(bill)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm font-semibold text-slate-100 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                        >
                          <Receipt className="h-4 w-4" />
                          Receipt
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="mt-8 grid gap-6 pb-10 lg:grid-cols-5">
          <form onSubmit={handleComplaint} className="h-fit rounded-2xl border border-white/10 bg-white/5 p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <MessageSquareWarning className="h-5 w-5 text-indigo-300" />
              <h2 className="text-lg font-bold">Raise a complaint</h2>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="c-flat" className="mb-1.5 block text-sm font-medium text-slate-300">
                  Flat no
                </label>
                <select
                  id="c-flat"
                  value={formFlat}
                  onChange={(event) => setFormFlat(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                >
                  {!flats.some((flat) => flat.flat_no === formFlat) && (
                    <option value={formFlat} className="bg-[#090D16]">
                      {formFlat}
                    </option>
                  )}
                  {flats.map((flat) => (
                    <option key={flat.id} value={flat.flat_no} className="bg-[#090D16]">
                      {flat.flat_no} · {flat.resident_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="c-category" className="mb-1.5 block text-sm font-medium text-slate-300">
                  Category
                </label>
                <select
                  id="c-category"
                  value={formCategory}
                  onChange={(event) => setFormCategory(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category} className="bg-[#090D16]">
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="c-description" className="mb-1.5 block text-sm font-medium text-slate-300">
                  Description
                </label>
                <textarea
                  id="c-description"
                  rows={3}
                  value={formDescription}
                  onChange={(event) => setFormDescription(event.target.value)}
                  placeholder="e.g. Water leakage near the 3rd floor staircase"
                  className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                />
              </div>
              {formMessage && (
                <p
                  role="status"
                  className={`rounded-xl border px-3 py-2 text-sm ${
                    formMessage.type === 'ok'
                      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                      : 'border-red-400/30 bg-red-400/10 text-red-300'
                  }`}
                >
                  {formMessage.text}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Raise complaint
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 lg:col-span-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Live complaints</h2>
              <span className="text-xs text-slate-400">{complaints.length} total</span>
            </div>
            {complaintsLoading ? (
              <div className="mt-6 flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading complaints…
              </div>
            ) : complaints.length === 0 ? (
              <p className="mt-6 py-8 text-center text-sm text-slate-400">No complaints yet. Raise the first one from the form.</p>
            ) : (
              <ul className="mt-4 max-h-[30rem] space-y-3 overflow-y-auto pr-1">
                {complaints.map((complaint) => (
                  <li key={complaint.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-indigo-500/20 px-2 py-0.5 text-xs font-bold text-indigo-200">
                          {complaint.flat_no}
                        </span>
                        <span className="text-sm font-semibold">{complaint.category}</span>
                      </div>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[complaint.status]}`}>
                        {STATUS_LABELS[complaint.status]}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-300">{complaint.description}</p>
                    <p className="mt-2 text-xs text-slate-500">{stamp(complaint.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {receipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Maintenance receipt"
          onClick={() => setReceipt(null)}
        >
          <div className="w-full max-w-md" onClick={(event) => event.stopPropagation()}>
            <div id="receipt-print" className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 sm:p-8">
              <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-4">
                <div>
                  <p className="text-base font-bold">A-Wing Residency</p>
                  <p className="text-xs text-slate-500">Kalyan · Maintenance Receipt</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  PAID
                </span>
              </div>
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Receipt no</dt>
                  <dd className="font-semibold">{receipt.receipt_no ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Flat no</dt>
                  <dd className="font-semibold">{receipt.flat_no}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Resident</dt>
                  <dd className="font-semibold">{resident ? resident.resident_name : '—'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Billing month</dt>
                  <dd className="font-semibold">{receipt.billing_month}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Payment mode</dt>
                  <dd className="font-semibold">{receipt.payment_mode ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Paid on</dt>
                  <dd className="font-semibold">{longDate(receipt.paid_at)}</dd>
                </div>
              </dl>
              <div className="mt-6 flex items-center justify-between rounded-xl bg-slate-100 px-4 py-4">
                <span className="text-sm font-medium text-slate-600">Amount paid</span>
                <span className="text-2xl font-bold text-emerald-600">{rupees(receipt.amount)}</span>
              </div>
              <p className="mt-5 text-center text-xs text-slate-400">Computer-generated receipt. No signature required.</p>
            </div>
            <div className="no-print mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Printer className="h-4 w-4" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="h-4 w-4" />
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}