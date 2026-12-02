import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, ArrowUpRight, BarChart3, CheckCircle2, ChevronDown, Clock3, DollarSign, Gauge, Search, Server, ShieldAlert, Sparkles } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import './App.css'

type Service = { service: string; total_requests: number; error_rate: number | null; avg_p95_ms: number | null; total_cost_usd: number; data_points: number; status: string }
type Trend = { date: string; requests: number; errors: number }
type Insight = { type: string; service: string | null; message: string }
type DashboardData = { metrics: { total_requests: number; average_error_rate: number | null; total_cost_usd: number; average_p95_ms: number | null; records: number; cost_records: number; latency_records: number }; daily_trends: Trend[]; services: Service[]; insights: Insight[] }

const fmt = (n: number | null | undefined, digits = 0) => n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: digits })
const compact = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}k` : String(n)
const displayDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function App() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [availableServices, setAvailableServices] = useState<string[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [service, setService] = useState('all')
  const [query, setQuery] = useState('')
  const [start, setStart] = useState('2026-10-01')
  const [end, setEnd] = useState('2026-10-30')

  useEffect(() => {
    fetch('/api/services/')
      .then(async response => { if (!response.ok) throw new Error('Could not load service names.'); return response.json() as Promise<Service[]> })
      .then(result => setAvailableServices(result.map(item => item.service)))
      .catch(() => setAvailableServices([]))
  }, [])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ start, end })
    if (service !== 'all') params.set('service', service)
    fetch(`/api/dashboard/?${params}`)
      .then(async response => { if (!response.ok) throw new Error('The dashboard data could not be loaded.'); return response.json() as Promise<DashboardData> })
      .then(result => { if (active) { setData(result); setError('') } })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to connect to the API.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [service, start, end, refreshKey])

  const visibleServices = useMemo(() => (data?.services ?? []).filter(item => item.service.includes(query.trim().toLowerCase())), [data, query])
  const metrics = data?.metrics
  const maxRequests = Math.max(...(data?.daily_trends.map(d => d.requests) ?? [1]))
  const metricCards = [
    { label: 'Total requests', value: fmt(metrics?.total_requests), detail: `${fmt(metrics?.records)} service-day records`, icon: Activity, color: 'blue', trend: 'Traffic volume' },
    { label: 'Average error rate', value: metrics?.average_error_rate == null ? '—' : `${fmt(metrics.average_error_rate, 2)}%`, detail: 'Weighted by request volume', icon: ShieldAlert, color: 'amber', trend: 'Across selected services' },
    { label: 'Total cost', value: metrics ? `$${fmt(metrics.total_cost_usd, 2)}` : '—', detail: 'Valid cost entries only', icon: DollarSign, color: 'green', trend: 'USD · selected period' },
    { label: 'Average p95 latency', value: metrics?.average_p95_ms == null ? '—' : `${fmt(metrics.average_p95_ms)} ms`, detail: `${fmt(metrics?.latency_records)} records with latency`, icon: Gauge, color: 'purple', trend: 'Mean of available values' },
  ]

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity size={19} strokeWidth={2.7}/></div><span>pulse<span className="brand-dot">.</span></span></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav><a className="nav-item active"><BarChart3 size={17}/> Overview</a><a className="nav-item"><Server size={17}/> Services <span className="nav-count">8</span></a></nav>
      <div className="sidebar-bottom"><div className="live-dot"/> All systems operational<div className="avatar">OP</div></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <strong>Service usage</strong></div><div className="topbar-right"><span className="updated"><span className="live-dot"/> Live data</span><div className="avatar">OP</div></div></header>
      <div className="page-wrap">
        <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/> OPERATIONS · OVERVIEW</div><h1>Service Usage Overview</h1><p className="subtitle">Monitor traffic, reliability, and spend across your services.</p></div><div className="filters">
          <label className="filter-control"><span>From</span><input type="date" value={start} onChange={e => setStart(e.target.value)} aria-label="Start date"/></label>
          <label className="filter-control"><span>To</span><input type="date" value={end} onChange={e => setEnd(e.target.value)} aria-label="End date"/></label>
          <label className="filter-control select-control"><span>Service</span><select value={service} onChange={e => setService(e.target.value)}><option value="all">All services</option>{availableServices.map(name => <option key={name} value={name}>{name}</option>)}</select><ChevronDown size={14}/></label>
        </div></section>

        {error && <div className="state-card error-state"><AlertTriangle size={20}/><div><strong>Couldn’t load dashboard</strong><p>{error} Make sure the backend is running, then try again.</p></div><button onClick={() => { setError(''); setRefreshKey(key => key + 1) }}>Retry</button></div>}
        {loading && !data && <div className="state-card">Loading service metrics…</div>}
        {data && <>
          <section className="metrics-grid">{metricCards.map(({label,value,detail,icon:Icon,color,trend}) => <article className="metric-card" key={label}><div className="metric-top"><span>{label}</span><div className={`metric-icon ${color}`}><Icon size={18}/></div></div><div className="metric-value">{value}</div><div className="metric-footer"><span>{detail}</span><span className="metric-context">{trend}</span></div></article>)}</section>

          <section className="charts-grid">
            <article className="panel trend-panel"><div className="panel-heading"><div><h2>Daily usage trend</h2><p>Request volume over the selected period</p></div><span className="legend"><i/> Requests</span></div><div className="chart-area"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.daily_trends} margin={{top:10,right:12,left:0,bottom:0}}><CartesianGrid stroke="#eef1f5" vertical={false}/><XAxis dataKey="date" tickFormatter={displayDate} tickLine={false} axisLine={false} tick={{fill:'#8792a2',fontSize:11}} minTickGap={30}/><YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={43} tick={{fill:'#8792a2',fontSize:11}}/><Tooltip labelFormatter={v => displayDate(String(v))} formatter={v => [fmt(Number(v)), 'Requests']} contentStyle={{borderRadius:10,border:'1px solid #e7ebf1',fontSize:12}}/><Line type="monotone" dataKey="requests" stroke="#4f73ed" strokeWidth={2.5} dot={false} activeDot={{r:5,fill:'#4f73ed',stroke:'#fff',strokeWidth:2}}/></LineChart></ResponsiveContainer></div><div className="chart-foot"><span><b>{data.daily_trends.length}</b> days in range</span><span>Peak <b>{fmt(maxRequests)}</b> requests</span></div></article>
            <article className="panel compare-panel"><div className="panel-heading"><div><h2>Service comparison</h2><p>Requests by service</p></div><span className="soft-tag">Volume</span></div><div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.services} layout="vertical" margin={{top:2,right:20,left:6,bottom:0}}><CartesianGrid stroke="#eef1f5" horizontal={false}/><XAxis type="number" tickFormatter={compact} tickLine={false} axisLine={false} tick={{fill:'#8792a2',fontSize:11}}/><YAxis type="category" dataKey="service" width={104} tickLine={false} axisLine={false} tick={{fill:'#596578',fontSize:11}}/><Tooltip formatter={v => [fmt(Number(v)), 'Requests']} contentStyle={{borderRadius:10,border:'1px solid #e7ebf1',fontSize:12}}/><Bar dataKey="total_requests" radius={[0,5,5,0]} barSize={15}>{data.services.map((entry, i) => <Cell key={entry.service} fill={entry.service === 'search' ? '#ed9e51' : ['#5978ef','#748ef2','#8ca3f5','#a6b7f8','#c0ccfa','#7f94d8','#5369be','#96a4cb'][i % 8]}/>)}</Bar></BarChart></ResponsiveContainer></div><div className="chart-foot"><span>{data.services.length} services compared</span><span>Highest <b>{data.services.reduce<Service | null>((best,s) => !best || s.total_requests > best.total_requests ? s : best, null)?.service ?? '—'}</b></span></div></article>
          </section>

          <section className="lower-grid"><article className="panel table-panel"><div className="panel-heading table-heading"><div><h2>Service performance</h2><p>Reliability and cost by service</p></div><label className="search-box"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search services" aria-label="Search services"/></label></div><div className="table-scroll"><table><thead><tr><th>Service</th><th>Total requests</th><th>Error rate</th><th>Avg p95</th><th>Total cost</th><th>Status</th></tr></thead><tbody>{visibleServices.map(item => <tr key={item.service}><td><span className="service-badge">{item.service.slice(0,1).toUpperCase()}</span><strong className="service-name">{item.service}</strong></td><td>{fmt(item.total_requests)}</td><td><span className={item.error_rate != null && item.error_rate >= 2 ? 'text-critical' : ''}>{item.error_rate == null ? '—' : `${fmt(item.error_rate,2)}%`}</span></td><td>{item.avg_p95_ms == null ? '—' : `${fmt(item.avg_p95_ms)} ms`}</td><td>${fmt(item.total_cost_usd,2)}</td><td><span className={`status-pill ${item.status}`}><i/>{item.status}</span></td></tr>)}{!visibleServices.length && <tr><td colSpan={6} className="empty-row">No services match “{query}”.</td></tr>}</tbody></table></div><div className="table-foot">Showing <b>{visibleServices.length}</b> of <b>{data.services.length}</b> services <span>·</span> cost excludes invalid values</div></article>

            <article className="panel insights-panel"><div className="panel-heading"><div><h2>Needs attention</h2><p>Signals from the selected data</p></div><div className="insight-spark"><Sparkles size={16}/></div></div><div className="insights-list">{data.insights.map((insight, index) => <div className={`insight-item ${insight.type}`} key={`${insight.type}-${index}`}><div className="insight-icon">{insight.type === 'positive' ? <CheckCircle2 size={16}/> : insight.type === 'critical' ? <AlertTriangle size={16}/> : insight.type === 'usage' ? <ArrowUpRight size={16}/> : <Clock3 size={16}/>}</div><div><strong>{insight.service ?? (insight.type === 'usage' ? 'Usage trend' : insight.type === 'positive' ? 'Looking good' : 'Monitoring')}</strong><p>{insight.message}</p></div></div>)}</div><div className="threshold-note"><span className="live-dot"/> Evaluated against current thresholds</div></article></section>
          <footer className="page-footer"><span>Pulse service monitoring</span><span>Data period · {data.daily_trends[0]?.date ?? '—'} <span>→</span> {data.daily_trends.at(-1)?.date ?? '—'}</span></footer>
        </>}
      </div>
    </main>
  </div>
}

export default App
