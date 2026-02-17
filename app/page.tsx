'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useScheduler, cronToHuman, pauseSchedule, resumeSchedule } from '@/lib/scheduler'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { HiOutlineTrendingUp, HiOutlineClock, HiOutlineMail, HiOutlineX, HiOutlinePlus, HiOutlineSearch, HiOutlinePlay, HiOutlinePause, HiOutlineChartBar, HiOutlineCog, HiOutlineDocumentReport, HiOutlineHome } from 'react-icons/hi'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Report {
  id: string
  date: string
  stocks_analyzed: string
  overall_sentiment: string
  top_mover: string
  top_mover_change: string
  email_status: string
  email_recipient: string
  summary: string
  key_highlights: { highlight: string }[]
  status: string
  analysis_date: string
}

interface Settings {
  includeNews: boolean
  includeSector: boolean
  detailLevel: 'brief' | 'standard' | 'detailed'
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MANAGER_AGENT_ID = '6994ab67e81b0b33f3fabd03'
const SCHEDULE_ID = '6994ab6c399dfadeac378ec4'

const LS_WATCHLIST = 'stockpulse_watchlist'
const LS_REPORTS = 'stockpulse_reports'
const LS_EMAIL = 'stockpulse_email'
const LS_SETTINGS = 'stockpulse_settings'

const POPULAR_TICKERS = ['AAPL', 'GOOGL', 'TSLA', 'MSFT', 'AMZN', 'NVDA']

const AGENTS = [
  { id: '6994ab67e81b0b33f3fabd03', name: 'Stock Analysis Coordinator', role: 'Manager -- orchestrates the full analysis workflow' },
  { id: '6994ab4014bd90046817c353', name: 'Market Research Agent', role: 'Sub-agent -- gathers market data and news' },
  { id: '6994ab537a77c964155b7e8c', name: 'Report & Delivery Agent', role: 'Sub-agent -- formats reports and sends email' },
]

function buildSampleReports(): Report[] {
  return [
    {
      id: 'sample-1',
      date: '2026-02-16T14:30:00.000Z',
      stocks_analyzed: 'AAPL, GOOGL, TSLA, MSFT, NVDA',
      overall_sentiment: 'Bullish',
      top_mover: 'NVDA',
      top_mover_change: '+4.2%',
      email_status: 'Sent',
      email_recipient: 'investor@example.com',
      summary: 'Markets showed strong momentum today led by technology stocks. NVDA surged on continued AI demand expectations, while AAPL held steady after its latest product announcements. GOOGL benefited from robust ad revenue forecasts. Overall market breadth was positive with the S&P 500 closing at new highs.',
      key_highlights: [
        { highlight: 'NVDA up 4.2% on record data center revenue guidance' },
        { highlight: 'AAPL stable at $185 after mixed earnings reaction' },
        { highlight: 'TSLA rebounded 2.1% following delivery numbers beat' },
        { highlight: 'S&P 500 index reached all-time high, closing above 5,200' },
      ],
      status: 'completed',
      analysis_date: '2026-02-16T14:30:00.000Z',
    },
    {
      id: 'sample-2',
      date: '2026-02-15T14:30:00.000Z',
      stocks_analyzed: 'AAPL, MSFT, AMZN',
      overall_sentiment: 'Neutral',
      top_mover: 'AMZN',
      top_mover_change: '+1.8%',
      email_status: 'Sent',
      email_recipient: 'investor@example.com',
      summary: 'Mixed signals across major indices as investors weighed inflation data against corporate earnings. AMZN edged higher on AWS growth optimism. MSFT traded flat awaiting cloud segment results. AAPL dipped slightly on supply chain concerns out of Asia.',
      key_highlights: [
        { highlight: 'AMZN rose 1.8% on strong AWS growth projections' },
        { highlight: 'MSFT flat as investors await Azure revenue update' },
        { highlight: 'AAPL down 0.3% on supply chain headwinds' },
      ],
      status: 'completed',
      analysis_date: '2026-02-15T14:30:00.000Z',
    },
    {
      id: 'sample-3',
      date: '2026-02-14T14:30:00.000Z',
      stocks_analyzed: 'TSLA, NVDA, GOOGL',
      overall_sentiment: 'Bearish',
      top_mover: 'TSLA',
      top_mover_change: '-3.5%',
      email_status: 'Sent',
      email_recipient: 'investor@example.com',
      summary: 'Broad market sell-off driven by rising bond yields and hawkish Fed commentary. TSLA led losses amid concerns over margin pressure from price cuts. NVDA pulled back from recent highs on profit-taking. GOOGL declined on regulatory scrutiny headlines.',
      key_highlights: [
        { highlight: 'TSLA dropped 3.5% on margin compression fears' },
        { highlight: 'NVDA fell 2.1% as traders locked in gains' },
        { highlight: 'GOOGL down 1.4% on antitrust news from the EU' },
        { highlight: '10-year Treasury yield climbed to 4.35%' },
      ],
      status: 'completed',
      analysis_date: '2026-02-14T14:30:00.000Z',
    },
  ]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-sans font-medium text-sm mt-3 mb-1 tracking-wide">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-serif font-medium text-base mt-3 mb-1 tracking-wide">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-serif font-medium text-lg mt-4 mb-2 tracking-wide">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm font-sans font-light leading-relaxed">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm font-sans font-light leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm font-sans font-light leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-medium">{part}</strong> : part
  )
}

function sentimentBadge(sentiment: string) {
  const s = (sentiment ?? '').toLowerCase()
  if (s.includes('bullish') || s.includes('positive')) {
    return <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-sans font-normal tracking-wide text-xs">{sentiment}</Badge>
  }
  if (s.includes('bearish') || s.includes('negative')) {
    return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 font-sans font-normal tracking-wide text-xs">{sentiment}</Badge>
  }
  return <Badge variant="outline" className="bg-muted text-muted-foreground font-sans font-normal tracking-wide text-xs">{sentiment}</Badge>
}

function formatDate(dateStr: string) {
  if (!dateStr) return ''
  try {
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

function generateId() {
  return Math.random().toString(36).substring(2) + Date.now().toString(36)
}

// ---------------------------------------------------------------------------
// Main Page Component
// ---------------------------------------------------------------------------

export default function Page() {
  // Navigation
  const [activeTab, setActiveTab] = useState<'dashboard' | 'reports' | 'settings'>('dashboard')

  // Watchlist
  const [watchlist, setWatchlist] = useState<string[]>([])
  const [tickerInput, setTickerInput] = useState('')

  // Reports
  const [reports, setReports] = useState<Report[]>([])
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null)
  const [reportSearch, setReportSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  // Settings
  const [email, setEmail] = useState('')
  const [settings, setSettings] = useState<Settings>({ includeNews: true, includeSector: true, detailLevel: 'standard' })
  const [settingsSaved, setSettingsSaved] = useState(false)

  // Agent state
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)

  // Sample data toggle
  const [showSample, setShowSample] = useState(false)

  // Scheduler
  const { schedules, loading: schedLoading, error: schedError, fetchSchedules } = useScheduler()
  const [scheduleToggling, setScheduleToggling] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)

  // Agent activity
  const agentActivity = useLyzrAgentEvents(sessionId)

  // Mounted ref to avoid hydration issues
  const hasMounted = useRef(false)

  // ---------------------------------------------------------------------------
  // localStorage persistence
  // ---------------------------------------------------------------------------

  useEffect(() => {
    hasMounted.current = true
    try {
      const savedWatchlist = localStorage.getItem(LS_WATCHLIST)
      if (savedWatchlist) setWatchlist(JSON.parse(savedWatchlist))
    } catch { /* ignore */ }
    try {
      const savedReports = localStorage.getItem(LS_REPORTS)
      if (savedReports) setReports(JSON.parse(savedReports))
    } catch { /* ignore */ }
    try {
      const savedEmail = localStorage.getItem(LS_EMAIL)
      if (savedEmail) setEmail(savedEmail)
    } catch { /* ignore */ }
    try {
      const savedSettings = localStorage.getItem(LS_SETTINGS)
      if (savedSettings) setSettings(JSON.parse(savedSettings))
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    if (!hasMounted.current) return
    localStorage.setItem(LS_WATCHLIST, JSON.stringify(watchlist))
  }, [watchlist])

  useEffect(() => {
    if (!hasMounted.current) return
    localStorage.setItem(LS_REPORTS, JSON.stringify(reports))
  }, [reports])

  useEffect(() => {
    if (!hasMounted.current) return
    localStorage.setItem(LS_EMAIL, email)
  }, [email])

  useEffect(() => {
    if (!hasMounted.current) return
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings))
  }, [settings])

  // Fetch schedules on mount
  useEffect(() => {
    fetchSchedules({ agentId: MANAGER_AGENT_ID })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------------------------------------------------------------------------
  // Watchlist handlers
  // ---------------------------------------------------------------------------

  const addTicker = useCallback((ticker: string) => {
    const t = ticker.trim().toUpperCase()
    if (!t) return
    setWatchlist(prev => prev.includes(t) ? prev : [...prev, t])
    setTickerInput('')
  }, [])

  const removeTicker = useCallback((ticker: string) => {
    setWatchlist(prev => prev.filter(t => t !== ticker))
  }, [])

  // ---------------------------------------------------------------------------
  // Agent call
  // ---------------------------------------------------------------------------

  const runAnalysis = useCallback(async () => {
    const currentWatchlist = showSample && watchlist.length === 0 ? POPULAR_TICKERS : watchlist
    if (currentWatchlist.length === 0) return

    setAnalyzing(true)
    setAnalysisError(null)
    setActiveAgentId(MANAGER_AGENT_ID)
    agentActivity.reset()
    agentActivity.setProcessing(true)

    const deliveryEmail = email || 'not specified'
    const message = `Analyze the following stocks: ${currentWatchlist.join(', ')}. Send the report to ${deliveryEmail}. Report detail level: ${settings.detailLevel}.${settings.includeNews ? ' Include news summaries.' : ''}${settings.includeSector ? ' Include sector comparison.' : ''}`

    try {
      const result = await callAIAgent(message, MANAGER_AGENT_ID)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result?.success) {
        const data = result?.response?.result ?? {}
        const newReport: Report = {
          id: generateId(),
          date: data?.analysis_date ?? new Date().toISOString(),
          stocks_analyzed: data?.stocks_analyzed ?? currentWatchlist.join(', '),
          overall_sentiment: data?.overall_sentiment ?? 'N/A',
          top_mover: data?.top_mover ?? 'N/A',
          top_mover_change: data?.top_mover_change ?? 'N/A',
          email_status: data?.email_status ?? 'N/A',
          email_recipient: data?.email_recipient ?? deliveryEmail,
          summary: data?.summary ?? '',
          key_highlights: Array.isArray(data?.key_highlights) ? data.key_highlights : [],
          status: data?.status ?? 'completed',
          analysis_date: data?.analysis_date ?? new Date().toISOString(),
        }
        setReports(prev => [newReport, ...prev])
      } else {
        setAnalysisError(result?.error ?? 'Analysis failed. Please try again.')
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'An unexpected error occurred.')
    } finally {
      setAnalyzing(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlist, email, settings, showSample])

  // ---------------------------------------------------------------------------
  // Schedule handlers
  // ---------------------------------------------------------------------------

  const currentSchedule = schedules.find(s => s.id === SCHEDULE_ID) ?? schedules[0] ?? null

  const handleToggleSchedule = useCallback(async () => {
    if (!currentSchedule) return
    setScheduleToggling(true)
    setScheduleError(null)

    try {
      if (currentSchedule.is_active) {
        const res = await pauseSchedule(currentSchedule.id)
        if (!res.success) setScheduleError(res.error ?? 'Failed to pause schedule')
      } else {
        const res = await resumeSchedule(currentSchedule.id)
        if (!res.success) setScheduleError(res.error ?? 'Failed to resume schedule')
      }
      await fetchSchedules({ agentId: MANAGER_AGENT_ID })
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Schedule toggle failed')
    } finally {
      setScheduleToggling(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSchedule])

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  const sampleReports = useMemo(() => buildSampleReports(), [])
  const displayReports = showSample && reports.length === 0 ? sampleReports : reports
  const lastReport = displayReports.length > 0 ? displayReports[0] : null

  const filteredReports = displayReports.filter(r => {
    if (reportSearch) {
      const q = reportSearch.toLowerCase()
      const matchesSearch = (r.summary ?? '').toLowerCase().includes(q) || (r.stocks_analyzed ?? '').toLowerCase().includes(q) || (r.top_mover ?? '').toLowerCase().includes(q) || (r.overall_sentiment ?? '').toLowerCase().includes(q)
      if (!matchesSearch) return false
    }
    if (dateFrom) {
      try { if (new Date(r.date) < new Date(dateFrom)) return false } catch { /* ignore */ }
    }
    if (dateTo) {
      try { if (new Date(r.date) > new Date(dateTo + 'T23:59:59')) return false } catch { /* ignore */ }
    }
    return true
  })

  const displayWatchlist = showSample && watchlist.length === 0 ? POPULAR_TICKERS : watchlist

  // ---------------------------------------------------------------------------
  // Save settings
  // ---------------------------------------------------------------------------

  const handleSaveSettings = useCallback(() => {
    try {
      localStorage.setItem(LS_EMAIL, email)
      localStorage.setItem(LS_SETTINGS, JSON.stringify(settings))
      setSettingsSaved(true)
      setTimeout(() => setSettingsSaved(false), 3000)
    } catch { /* ignore */ }
  }, [email, settings])

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Navigation */}
      <nav className="border-b border-border bg-card">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <h1 className="font-serif text-xl font-light tracking-[0.15em] text-foreground">STOCKPULSE</h1>
            <div className="flex items-center gap-8">
              <button onClick={() => setActiveTab('dashboard')} className={cn('font-sans text-xs tracking-[0.15em] uppercase transition-colors duration-200 pb-1', activeTab === 'dashboard' ? 'text-foreground border-b border-foreground' : 'text-muted-foreground hover:text-foreground')}>
                <span className="flex items-center gap-2"><HiOutlineHome className="w-4 h-4" />Dashboard</span>
              </button>
              <button onClick={() => setActiveTab('reports')} className={cn('font-sans text-xs tracking-[0.15em] uppercase transition-colors duration-200 pb-1', activeTab === 'reports' ? 'text-foreground border-b border-foreground' : 'text-muted-foreground hover:text-foreground')}>
                <span className="flex items-center gap-2"><HiOutlineDocumentReport className="w-4 h-4" />Report History</span>
              </button>
              <button onClick={() => setActiveTab('settings')} className={cn('font-sans text-xs tracking-[0.15em] uppercase transition-colors duration-200 pb-1', activeTab === 'settings' ? 'text-foreground border-b border-foreground' : 'text-muted-foreground hover:text-foreground')}>
                <span className="flex items-center gap-2"><HiOutlineCog className="w-4 h-4" />Settings</span>
              </button>
              <div className="flex items-center gap-2 ml-4 pl-4 border-l border-border">
                <Label htmlFor="sample-toggle" className="font-sans text-xs tracking-[0.1em] uppercase text-muted-foreground cursor-pointer">Sample Data</Label>
                <Switch id="sample-toggle" checked={showSample} onCheckedChange={setShowSample} />
              </div>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-10">

        {/* ================================================================ */}
        {/* DASHBOARD */}
        {/* ================================================================ */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
            {/* Left: Watchlist (3/5) */}
            <div className="lg:col-span-3 space-y-6">
              <div>
                <h2 className="font-serif text-lg font-light tracking-[0.12em] text-foreground mb-1">WATCHLIST</h2>
                <p className="font-sans text-xs text-muted-foreground tracking-wide font-light leading-relaxed">Manage the stocks you want analyzed daily.</p>
              </div>

              {/* Add Stock input */}
              <div className="flex gap-3">
                <Input placeholder="Enter ticker symbol (e.g. AAPL)" value={tickerInput} onChange={(e) => setTickerInput(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === 'Enter') addTicker(tickerInput) }} className="font-sans font-light tracking-wide text-sm rounded-none" />
                <Button onClick={() => addTicker(tickerInput)} disabled={!tickerInput.trim()} variant="default" className="rounded-none font-sans text-xs tracking-[0.1em] uppercase">
                  <HiOutlinePlus className="w-4 h-4 mr-1" /> Add
                </Button>
              </div>

              {/* Popular tickers */}
              <div>
                <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Popular</span>
                <div className="flex flex-wrap gap-2 mt-2">
                  {POPULAR_TICKERS.map(t => (
                    <button key={t} onClick={() => addTicker(t)} className={cn('font-sans text-xs tracking-wide px-3 py-1.5 border border-border transition-colors duration-200', displayWatchlist.includes(t) ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground hover:bg-secondary')}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Watchlist grid */}
              {displayWatchlist.length === 0 ? (
                <div className="py-16 text-center">
                  <HiOutlineChartBar className="w-10 h-10 mx-auto text-muted-foreground mb-4" />
                  <p className="font-sans text-sm text-muted-foreground tracking-wide font-light">Your watchlist is empty.</p>
                  <p className="font-sans text-xs text-muted-foreground tracking-wide font-light mt-1">Add ticker symbols above or click a popular ticker to get started.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {displayWatchlist.map(ticker => (
                    <Card key={ticker} className="rounded-none border border-border shadow-none hover:shadow-sm transition-shadow duration-200">
                      <CardContent className="p-4 flex items-center justify-between">
                        <div>
                          <p className="font-serif text-base font-light tracking-[0.08em]">{ticker}</p>
                          <p className="font-sans text-xs text-muted-foreground tracking-wide font-light">Equity</p>
                        </div>
                        {!showSample || watchlist.length > 0 ? (
                          <button onClick={() => removeTicker(ticker)} className="text-muted-foreground hover:text-destructive transition-colors">
                            <HiOutlineX className="w-4 h-4" />
                          </button>
                        ) : null}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Sidebar (2/5) */}
            <div className="lg:col-span-2 space-y-6">
              {/* Last Analysis Card */}
              <Card className="rounded-none border border-border shadow-none">
                <CardHeader className="pb-3">
                  <CardTitle className="font-serif text-sm font-light tracking-[0.12em] uppercase">Last Analysis</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {lastReport ? (
                    <>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <HiOutlineClock className="w-4 h-4 flex-shrink-0" />
                        <span className="font-sans text-xs tracking-wide font-light">{formatDate(lastReport.date)}</span>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Sentiment</span>
                          {sentimentBadge(lastReport.overall_sentiment)}
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Top Mover</span>
                          <span className="font-sans text-sm font-light tracking-wide">{lastReport.top_mover ?? 'N/A'} <span className={cn('text-xs', (lastReport.top_mover_change ?? '').startsWith('-') ? 'text-red-600' : 'text-emerald-600')}>{lastReport.top_mover_change ?? ''}</span></span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Stocks</span>
                          <span className="font-sans text-sm font-light tracking-wide">{lastReport.stocks_analyzed ?? 'N/A'}</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="font-sans text-xs text-muted-foreground tracking-wide font-light">No analysis run yet. Add stocks and click the button below.</p>
                  )}
                </CardContent>
              </Card>

              {/* Schedule indicator */}
              <Card className="rounded-none border border-border shadow-none">
                <CardContent className="p-5">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <HiOutlineClock className="w-4 h-4 flex-shrink-0" />
                    <span className="font-sans text-xs tracking-[0.15em] uppercase font-normal">Scheduled Run</span>
                  </div>
                  <p className="font-sans text-sm font-light tracking-wide text-foreground">
                    {currentSchedule?.cron_expression ? cronToHuman(currentSchedule.cron_expression) : 'Every day at 7:00'} (ET)
                  </p>
                  {currentSchedule && (
                    <p className="font-sans text-xs text-muted-foreground tracking-wide font-light mt-1">
                      Status: {currentSchedule.is_active ? 'Active' : 'Paused'}
                      {currentSchedule.next_run_time ? ` \u00B7 Next: ${formatDate(currentSchedule.next_run_time)}` : ''}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Run Analysis Now */}
              <Button onClick={runAnalysis} disabled={analyzing || (displayWatchlist.length === 0)} className="w-full rounded-none font-sans text-xs tracking-[0.12em] uppercase py-6 transition-all duration-200">
                {analyzing ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-primary-foreground border-t-transparent animate-spin" style={{ borderRadius: '50%' }} />
                    Analyzing your portfolio...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <HiOutlineChartBar className="w-4 h-4" />
                    Run Analysis Now
                  </span>
                )}
              </Button>

              {displayWatchlist.length === 0 && !showSample && (
                <p className="font-sans text-xs text-muted-foreground tracking-wide font-light text-center">Add stocks to your watchlist first.</p>
              )}

              {analysisError && (
                <div className="bg-red-50 border border-red-200 p-3">
                  <p className="font-sans text-xs text-red-700 tracking-wide font-light">{analysisError}</p>
                  <button onClick={runAnalysis} className="font-sans text-xs text-red-700 underline mt-1 tracking-wide">Retry</button>
                </div>
              )}

              {/* Agent Activity Panel */}
              <AgentActivityPanel
                isConnected={agentActivity.isConnected}
                events={agentActivity.events}
                thinkingEvents={agentActivity.thinkingEvents}
                lastThinkingMessage={agentActivity.lastThinkingMessage}
                activeAgentId={agentActivity.activeAgentId}
                activeAgentName={agentActivity.activeAgentName}
                isProcessing={agentActivity.isProcessing}
              />
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* REPORT HISTORY */}
        {/* ================================================================ */}
        {activeTab === 'reports' && (
          <div className="space-y-6">
            <div>
              <h2 className="font-serif text-lg font-light tracking-[0.12em] text-foreground mb-1">REPORT HISTORY</h2>
              <p className="font-sans text-xs text-muted-foreground tracking-wide font-light leading-relaxed">View and search past analysis reports.</p>
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search reports..." value={reportSearch} onChange={(e) => setReportSearch(e.target.value)} className="pl-9 rounded-none font-sans font-light tracking-wide text-sm" />
              </div>
              <div className="flex gap-2">
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-none font-sans font-light tracking-wide text-xs w-36" />
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-none font-sans font-light tracking-wide text-xs w-36" />
              </div>
            </div>

            <Separator />

            {filteredReports.length === 0 ? (
              <div className="py-20 text-center">
                <HiOutlineDocumentReport className="w-10 h-10 mx-auto text-muted-foreground mb-4" />
                <p className="font-sans text-sm text-muted-foreground tracking-wide font-light">No reports yet.</p>
                <p className="font-sans text-xs text-muted-foreground tracking-wide font-light mt-1 mb-4">Add stocks to your watchlist and run your first analysis.</p>
                <Button variant="outline" onClick={() => setActiveTab('dashboard')} className="rounded-none font-sans text-xs tracking-[0.1em] uppercase">
                  Go to Dashboard
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredReports.map(report => {
                  const isExpanded = expandedReportId === report.id
                  return (
                    <Card key={report.id} className="rounded-none border border-border shadow-none">
                      <button onClick={() => setExpandedReportId(isExpanded ? null : report.id)} className="w-full text-left">
                        <CardContent className="p-5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-4">
                              <div>
                                <p className="font-sans text-xs text-muted-foreground tracking-wide font-light">{formatDate(report.date)}</p>
                                <p className="font-serif text-sm font-light tracking-[0.06em] mt-0.5">{report.stocks_analyzed ?? 'N/A'}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4">
                              {sentimentBadge(report.overall_sentiment)}
                              <div className="text-right">
                                <p className="font-sans text-xs tracking-[0.1em] uppercase text-muted-foreground font-normal">Top Mover</p>
                                <p className="font-sans text-sm font-light tracking-wide">
                                  {report.top_mover ?? 'N/A'}{' '}
                                  <span className={cn('text-xs', (report.top_mover_change ?? '').startsWith('-') ? 'text-red-600' : 'text-emerald-600')}>
                                    {report.top_mover_change ?? ''}
                                  </span>
                                </p>
                              </div>
                              <span className="text-muted-foreground text-xs">{isExpanded ? '\u25B2' : '\u25BC'}</span>
                            </div>
                          </div>
                          {!isExpanded && (report.summary ?? '').length > 0 && (
                            <p className="font-sans text-xs text-muted-foreground font-light tracking-wide mt-3 leading-relaxed line-clamp-2">{(report.summary ?? '').slice(0, 200)}...</p>
                          )}
                        </CardContent>
                      </button>
                      {isExpanded && (
                        <div className="border-t border-border">
                          <CardContent className="p-5 space-y-4">
                            {/* Summary */}
                            <div>
                              <h4 className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal mb-2">Summary</h4>
                              <div className="font-sans text-sm font-light tracking-wide leading-relaxed text-foreground">
                                {renderMarkdown(report.summary ?? '')}
                              </div>
                            </div>

                            {/* Key Highlights */}
                            {Array.isArray(report.key_highlights) && report.key_highlights.length > 0 && (
                              <div>
                                <h4 className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal mb-2">Key Highlights</h4>
                                <ul className="space-y-1.5">
                                  {report.key_highlights.map((kh, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                      <HiOutlineTrendingUp className="w-3.5 h-3.5 mt-0.5 text-primary flex-shrink-0" />
                                      <span className="font-sans text-sm font-light tracking-wide leading-relaxed">{kh?.highlight ?? ''}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Meta */}
                            <Separator />
                            <div className="flex flex-wrap gap-6">
                              <div>
                                <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Email Status</span>
                                <p className="font-sans text-sm font-light tracking-wide mt-0.5">{report.email_status ?? 'N/A'}</p>
                              </div>
                              <div>
                                <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Recipient</span>
                                <p className="font-sans text-sm font-light tracking-wide mt-0.5">{report.email_recipient ?? 'N/A'}</p>
                              </div>
                              <div>
                                <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Status</span>
                                <p className="font-sans text-sm font-light tracking-wide mt-0.5">{report.status ?? 'N/A'}</p>
                              </div>
                              <div>
                                <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Analysis Date</span>
                                <p className="font-sans text-sm font-light tracking-wide mt-0.5">{formatDate(report.analysis_date ?? report.date)}</p>
                              </div>
                            </div>
                          </CardContent>
                        </div>
                      )}
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* SETTINGS */}
        {/* ================================================================ */}
        {activeTab === 'settings' && (
          <div className="max-w-2xl space-y-8">
            <div>
              <h2 className="font-serif text-lg font-light tracking-[0.12em] text-foreground mb-1">SETTINGS</h2>
              <p className="font-sans text-xs text-muted-foreground tracking-wide font-light leading-relaxed">Configure email delivery, schedule, and analysis preferences.</p>
            </div>

            {/* Email Configuration */}
            <Card className="rounded-none border border-border shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="font-serif text-sm font-light tracking-[0.12em] uppercase flex items-center gap-2">
                  <HiOutlineMail className="w-4 h-4 text-muted-foreground" />Email Configuration
                </CardTitle>
                <CardDescription className="font-sans text-xs text-muted-foreground tracking-wide font-light">Reports will be delivered to this email address.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Label htmlFor="email" className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Delivery Email</Label>
                  <Input id="email" type="email" placeholder="investor@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-none font-sans font-light tracking-wide text-sm" />
                  {email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && (
                    <p className="font-sans text-xs text-red-600 tracking-wide font-light">Please enter a valid email address.</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Schedule Management */}
            <Card className="rounded-none border border-border shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="font-serif text-sm font-light tracking-[0.12em] uppercase flex items-center gap-2">
                  <HiOutlineClock className="w-4 h-4 text-muted-foreground" />Schedule Management
                </CardTitle>
                <CardDescription className="font-sans text-xs text-muted-foreground tracking-wide font-light">Control the daily automated analysis schedule.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {schedLoading && !currentSchedule ? (
                  <div className="space-y-3">
                    <Skeleton className="h-4 w-3/4 rounded-none" />
                    <Skeleton className="h-4 w-1/2 rounded-none" />
                    <Skeleton className="h-8 w-32 rounded-none" />
                  </div>
                ) : currentSchedule ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Schedule</span>
                        <span className="font-sans text-sm font-light tracking-wide">{cronToHuman(currentSchedule.cron_expression)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Timezone</span>
                        <span className="font-sans text-sm font-light tracking-wide">{currentSchedule.timezone ?? 'America/New_York'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Status</span>
                        <Badge variant="outline" className={cn('font-sans text-xs font-normal tracking-wide rounded-none', currentSchedule.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-muted text-muted-foreground')}>
                          {currentSchedule.is_active ? 'Active' : 'Paused'}
                        </Badge>
                      </div>
                      {currentSchedule.next_run_time && (
                        <div className="flex justify-between">
                          <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Next Run</span>
                          <span className="font-sans text-sm font-light tracking-wide">{formatDate(currentSchedule.next_run_time)}</span>
                        </div>
                      )}
                      {currentSchedule.last_run_at && (
                        <div className="flex justify-between">
                          <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Last Run</span>
                          <span className="font-sans text-sm font-light tracking-wide">{formatDate(currentSchedule.last_run_at)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Schedule ID</span>
                        <span className="font-sans text-xs text-muted-foreground tracking-wide font-mono">{currentSchedule.id}</span>
                      </div>
                    </div>

                    <Separator />

                    <Button variant="outline" onClick={handleToggleSchedule} disabled={scheduleToggling} className="rounded-none font-sans text-xs tracking-[0.1em] uppercase">
                      {scheduleToggling ? (
                        <span className="flex items-center gap-2">
                          <span className="w-3 h-3 border-2 border-foreground border-t-transparent animate-spin" style={{ borderRadius: '50%' }} />
                          Processing...
                        </span>
                      ) : currentSchedule.is_active ? (
                        <span className="flex items-center gap-2"><HiOutlinePause className="w-4 h-4" />Pause Schedule</span>
                      ) : (
                        <span className="flex items-center gap-2"><HiOutlinePlay className="w-4 h-4" />Resume Schedule</span>
                      )}
                    </Button>
                  </>
                ) : (
                  <p className="font-sans text-xs text-muted-foreground tracking-wide font-light">No schedule found. The schedule may not be configured yet.</p>
                )}

                {scheduleError && <p className="font-sans text-xs text-red-600 tracking-wide font-light">{scheduleError}</p>}
                {schedError && <p className="font-sans text-xs text-red-600 tracking-wide font-light">{schedError}</p>}
              </CardContent>
            </Card>

            {/* Analysis Preferences */}
            <Card className="rounded-none border border-border shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="font-serif text-sm font-light tracking-[0.12em] uppercase flex items-center gap-2">
                  <HiOutlineChartBar className="w-4 h-4 text-muted-foreground" />Analysis Preferences
                </CardTitle>
                <CardDescription className="font-sans text-xs text-muted-foreground tracking-wide font-light">Customize what gets included in your reports.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="font-sans text-sm font-light tracking-wide">Include News Summaries</Label>
                    <p className="font-sans text-xs text-muted-foreground tracking-wide font-light mt-0.5">Add recent news headlines for each stock.</p>
                  </div>
                  <Switch checked={settings.includeNews} onCheckedChange={(val) => setSettings(prev => ({ ...prev, includeNews: val }))} />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div>
                    <Label className="font-sans text-sm font-light tracking-wide">Include Sector Comparison</Label>
                    <p className="font-sans text-xs text-muted-foreground tracking-wide font-light mt-0.5">Compare performance against sector peers.</p>
                  </div>
                  <Switch checked={settings.includeSector} onCheckedChange={(val) => setSettings(prev => ({ ...prev, includeSector: val }))} />
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label className="font-sans text-xs tracking-[0.15em] uppercase text-muted-foreground font-normal">Report Detail Level</Label>
                  <Select value={settings.detailLevel} onValueChange={(val) => setSettings(prev => ({ ...prev, detailLevel: val as Settings['detailLevel'] }))}>
                    <SelectTrigger className="rounded-none font-sans font-light tracking-wide text-sm w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-none">
                      <SelectItem value="brief" className="font-sans font-light tracking-wide text-sm">Brief</SelectItem>
                      <SelectItem value="standard" className="font-sans font-light tracking-wide text-sm">Standard</SelectItem>
                      <SelectItem value="detailed" className="font-sans font-light tracking-wide text-sm">Detailed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Save button */}
            <div className="flex items-center gap-4">
              <Button onClick={handleSaveSettings} className="rounded-none font-sans text-xs tracking-[0.12em] uppercase px-8 py-5">
                Save Settings
              </Button>
              {settingsSaved && <span className="font-sans text-xs text-emerald-600 tracking-wide font-light">Settings saved successfully.</span>}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* AGENT INFO */}
        {/* ================================================================ */}
        <div className="mt-16">
          <Separator className="mb-8" />
          <div>
            <h3 className="font-serif text-xs font-light tracking-[0.15em] uppercase text-muted-foreground mb-4">Powered By</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {AGENTS.map(agent => (
                <div key={agent.id} className="border border-border p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={cn('w-2 h-2 flex-shrink-0', activeAgentId === agent.id ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/30')} style={{ borderRadius: '50%' }} />
                    <span className="font-sans text-xs font-normal tracking-wide">{agent.name}</span>
                  </div>
                  <p className="font-sans text-xs text-muted-foreground font-light tracking-wide leading-relaxed">{agent.role}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
