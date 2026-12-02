import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { CaseLink, ComplaintCase, Institution, Profile } from '../types'
import { computeAllIri, TIER_STYLES, type InstitutionRiskProfile } from '../lib/iri'
import { isPendingStatus, slaState } from '../lib/utils'
import { MapPin, ShieldAlert, AlertTriangle, CheckCircle2, ArrowUpRight, Layers, Clock } from 'lucide-react'

type MapMetric = 'iri' | 'overdue' | 'volume'

interface StateShape {
  id: string
  name: string
  abbr: string
  region: string
  path: string
  lx: number
  ly: number
}

/**
 * Offline-safe SVG geographic polygons for Indian states & UTs (viewBox 0 0 600 660).
 * No external map tiles required — renders instantaneously inside the PWA.
 */
const INDIA_STATES: StateShape[] = [
  {
    id: 'JK',
    name: 'Jammu & Kashmir',
    abbr: 'J&K',
    region: 'Northern',
    path: 'M165,42 L205,28 L235,45 L228,88 L195,102 L162,88 L152,65 Z',
    lx: 192,
    ly: 68,
  },
  {
    id: 'LA',
    name: 'Ladakh',
    abbr: 'LA',
    region: 'Northern',
    path: 'M205,28 L272,22 L292,52 L272,96 L228,88 L235,45 Z',
    lx: 252,
    ly: 60,
  },
  {
    id: 'HP',
    name: 'Himachal Pradesh',
    abbr: 'HP',
    region: 'North-West',
    path: 'M195,102 L228,88 L254,116 L236,144 L204,138 Z',
    lx: 224,
    ly: 120,
  },
  {
    id: 'PB',
    name: 'Punjab',
    abbr: 'PB',
    region: 'North-West',
    path: 'M162,110 L195,102 L204,138 L178,158 L154,142 Z',
    lx: 179,
    ly: 132,
  },
  {
    id: 'UK',
    name: 'Uttarakhand',
    abbr: 'UK',
    region: 'Northern',
    path: 'M236,144 L254,116 L284,136 L268,172 L240,164 Z',
    lx: 258,
    ly: 147,
  },
  {
    id: 'HR',
    name: 'Haryana',
    abbr: 'HR',
    region: 'North-West',
    path: 'M178,158 L204,138 L224,162 L212,198 L178,194 Z',
    lx: 198,
    ly: 176,
  },
  {
    id: 'DL',
    name: 'Delhi',
    abbr: 'DL',
    region: 'Northern',
    path: 'M210,180 L226,180 L226,196 L210,196 Z',
    lx: 218,
    ly: 190,
  },
  {
    id: 'RJ',
    name: 'Rajasthan',
    abbr: 'RJ',
    region: 'North-West',
    path: 'M92,195 L154,142 L178,158 L178,194 L212,198 L210,254 L176,288 L128,284 L85,244 Z',
    lx: 148,
    ly: 224,
  },
  {
    id: 'UP',
    name: 'Uttar Pradesh',
    abbr: 'UP',
    region: 'Northern',
    path: 'M212,172 L240,164 L268,172 L322,205 L335,248 L302,272 L252,268 L212,248 Z',
    lx: 274,
    ly: 222,
  },
  {
    id: 'BR',
    name: 'Bihar',
    abbr: 'BR',
    region: 'Eastern',
    path: 'M322,226 L388,224 L396,266 L332,272 L322,248 Z',
    lx: 360,
    ly: 248,
  },
  {
    id: 'SK',
    name: 'Sikkim',
    abbr: 'SK',
    region: 'Eastern',
    path: 'M394,200 L412,200 L412,224 L394,224 Z',
    lx: 403,
    ly: 215,
  },
  {
    id: 'AS',
    name: 'Assam & North-East',
    abbr: 'NE',
    region: 'Eastern',
    path: 'M418,214 L495,186 L546,214 L526,274 L488,308 L466,272 L428,266 L418,242 Z',
    lx: 482,
    ly: 240,
  },
  {
    id: 'JH',
    name: 'Jharkhand',
    abbr: 'JH',
    region: 'Eastern',
    path: 'M332,272 L392,266 L388,312 L338,318 L322,294 Z',
    lx: 358,
    ly: 294,
  },
  {
    id: 'WB',
    name: 'West Bengal',
    abbr: 'WB',
    region: 'Eastern',
    path: 'M392,224 L426,224 L428,266 L418,325 L386,338 L388,266 Z',
    lx: 406,
    ly: 292,
  },
  {
    id: 'GJ',
    name: 'Gujarat',
    abbr: 'GJ',
    region: 'Central',
    path: 'M65,288 L128,284 L166,292 L168,354 L134,376 L92,356 L62,324 Z',
    lx: 116,
    ly: 332,
  },
  {
    id: 'MP',
    name: 'Madhya Pradesh',
    abbr: 'MP',
    region: 'Central',
    path: 'M166,288 L210,254 L252,268 L302,272 L322,294 L292,344 L212,348 L168,342 Z',
    lx: 238,
    ly: 308,
  },
  {
    id: 'CG',
    name: 'Chhattisgarh',
    abbr: 'CG',
    region: 'Central',
    path: 'M302,272 L338,318 L334,386 L296,396 L284,344 Z',
    lx: 312,
    ly: 344,
  },
  {
    id: 'OR',
    name: 'Odisha',
    abbr: 'OD',
    region: 'Eastern',
    path: 'M338,318 L388,312 L414,348 L374,404 L334,386 Z',
    lx: 368,
    ly: 360,
  },
  {
    id: 'MH',
    name: 'Maharashtra',
    abbr: 'MH',
    region: 'Western',
    path: 'M134,376 L168,342 L284,344 L296,396 L248,434 L178,452 L144,442 L134,404 Z',
    lx: 204,
    ly: 396,
  },
  {
    id: 'GA',
    name: 'Goa',
    abbr: 'GA',
    region: 'Western',
    path: 'M146,452 L166,452 L166,472 L146,472 Z',
    lx: 156,
    ly: 465,
  },
  {
    id: 'TS',
    name: 'Telangana',
    abbr: 'TS',
    region: 'South-Central',
    path: 'M248,434 L296,396 L326,418 L302,466 L252,462 Z',
    lx: 282,
    ly: 436,
  },
  {
    id: 'AP',
    name: 'Andhra Pradesh',
    abbr: 'AP',
    region: 'South-Central',
    path: 'M252,462 L302,466 L354,412 L340,468 L288,528 L256,516 Z',
    lx: 294,
    ly: 490,
  },
  {
    id: 'KA',
    name: 'Karnataka',
    abbr: 'KA',
    region: 'South-West',
    path: 'M166,452 L248,434 L256,516 L224,548 L178,538 L162,486 Z',
    lx: 206,
    ly: 496,
  },
  {
    id: 'KL',
    name: 'Kerala',
    abbr: 'KL',
    region: 'South-West',
    path: 'M178,538 L210,548 L224,616 L202,624 L176,576 Z',
    lx: 196,
    ly: 582,
  },
  {
    id: 'TN',
    name: 'Tamil Nadu',
    abbr: 'TN',
    region: 'Southern',
    path: 'M210,548 L256,516 L284,536 L264,598 L224,622 L224,616 Z',
    lx: 248,
    ly: 572,
  },
]

interface StateAggregate {
  shape: StateShape
  institutions: InstitutionRiskProfile[]
  totalCases: number
  activeCases: number
  overdueCases: number
  crossBureauLinks: number
  maxIri: number
  avgIri: number
  dominantCategory: string | null
}

interface IndiaGeoHeatmapProps {
  institutions: Institution[]
  cases: ComplaintCase[]
  links: CaseLink[]
  profile: Profile
}

export function IndiaGeoHeatmap({ institutions, cases, links, profile }: IndiaGeoHeatmapProps) {
  const [metric, setMetric] = useState<MapMetric>('iri')
  const [regionFilter, setRegionFilter] = useState<string>(
    profile.role === 'REGIONAL_OFFICER' && profile.region ? profile.region : 'ALL',
  )

  const iriProfiles = useMemo(
    () => computeAllIri(institutions, cases, links),
    [institutions, cases, links],
  )

  const stateAggregates = useMemo<StateAggregate[]>(() => {
    const iriByInst = new Map(iriProfiles.map((p) => [p.institution.id, p]))

    return INDIA_STATES.map((shape) => {
      const stateInsts = institutions.filter(
        (i) => i.state.toLowerCase() === shape.name.toLowerCase(),
      )
      const instIds = new Set(stateInsts.map((i) => i.id))
      const stateCases = cases.filter((c) => instIds.has(c.institution_id))
      const activeCases = stateCases.filter((c) => isPendingStatus(c.status))
      const overdueCases = stateCases.filter((c) => slaState(c) === 'OVERDUE')
      const stateCaseIds = new Set(stateCases.map((c) => c.id))
      const crossBureauLinks = links.filter(
        (l) =>
          !l.dismissed &&
          l.relationship_type === 'CROSS_BUREAU_OVERLAP' &&
          (stateCaseIds.has(l.source_case_id) || stateCaseIds.has(l.target_case_id)),
      ).length

      const stateIris = stateInsts
        .map((i) => iriByInst.get(i.id))
        .filter((p): p is InstitutionRiskProfile => Boolean(p))
        .sort((a, b) => b.iri - a.iri)

      const maxIri = stateIris[0]?.iri ?? 0
      const avgIri = stateIris.length
        ? Math.round(stateIris.reduce((acc, p) => acc + p.iri, 0) / stateIris.length)
        : 0

      const catCounts: Record<string, number> = {}
      for (const c of activeCases) {
        catCounts[c.complaint_category] = (catCounts[c.complaint_category] ?? 0) + 1
      }
      const dominantCategory =
        Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null

      return {
        shape,
        institutions: stateIris,
        totalCases: stateCases.length,
        activeCases: activeCases.length,
        overdueCases: overdueCases.length,
        crossBureauLinks,
        maxIri,
        avgIri,
        dominantCategory,
      }
    })
  }, [institutions, cases, links, iriProfiles])

  // Default selected state: highest IRI state within current region filter (or Tamil Nadu fallback)
  const defaultSelectedId = useMemo(() => {
    const candidate = stateAggregates
      .filter((s) => (regionFilter === 'ALL' ? true : s.shape.region === regionFilter))
      .filter((s) => s.institutions.length > 0)
      .sort((a, b) => b.maxIri - a.maxIri || b.activeCases - a.activeCases)[0]
    return candidate?.shape.id ?? 'TN'
  }, [stateAggregates, regionFilter])

  const [selectedStateId, setSelectedStateId] = useState<string>(defaultSelectedId)
  const activeState =
    stateAggregates.find((s) => s.shape.id === selectedStateId) ??
    stateAggregates.find((s) => s.shape.id === defaultSelectedId) ??
    stateAggregates[0]

  const allRegions = useMemo(
    () => [...new Set(INDIA_STATES.map((s) => s.region))].sort(),
    [],
  )

  const hotspotStates = useMemo(
    () =>
      stateAggregates
        .filter((s) => s.institutions.length > 0)
        .filter((s) => (regionFilter === 'ALL' ? true : s.shape.region === regionFilter))
        .sort((a, b) => b.maxIri - a.maxIri || b.overdueCases - a.overdueCases || b.activeCases - a.activeCases),
    [stateAggregates, regionFilter],
  )

  function getFillColor(agg: StateAggregate): string {
    const dimmed = regionFilter !== 'ALL' && agg.shape.region !== regionFilter
    if (dimmed) return '#e2e8f0'
    if (agg.institutions.length === 0) return '#f1f5f9'

    if (metric === 'iri') {
      if (agg.maxIri >= 60) return '#dc2626' // RED
      if (agg.maxIri >= 30) return '#f59e0b' // AMBER
      return '#16a34a' // GREEN
    }
    if (metric === 'overdue') {
      if (agg.overdueCases >= 3) return '#dc2626'
      if (agg.overdueCases >= 1) return '#f59e0b'
      return '#16a34a'
    }
    // volume
    if (agg.activeCases >= 6) return '#003366'
    if (agg.activeCases >= 3) return '#0b5cab'
    if (agg.activeCases >= 1) return '#38bdf8'
    return '#bae6fd'
  }

  function getTextColor(agg: StateAggregate): string {
    const dimmed = regionFilter !== 'ALL' && agg.shape.region !== regionFilter
    if (dimmed || agg.institutions.length === 0) return '#64748b'
    if (metric === 'volume' && agg.activeCases < 3) return '#0f172a'
    return '#ffffff'
  }

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="rounded-[3px] border border-[#cbd5e1] bg-white p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b] mr-1">
            Heatmap Layer:
          </span>
          {([
            { id: 'iri' as MapMetric, label: 'IRI Risk Tier' },
            { id: 'overdue' as MapMetric, label: 'Overdue SLA Breaches' },
            { id: 'volume' as MapMetric, label: 'Active Complaint Density' },
          ]).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMetric(m.id)}
              className={`px-3 py-1 rounded-[3px] text-[12px] font-bold transition cursor-pointer ${
                metric === m.id
                  ? 'bg-[#003366] text-white shadow-xs'
                  : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
            AICTE Region:
          </label>
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-[3px] border border-[#cbd5e1] bg-white px-2.5 py-1 text-[12px] font-bold text-[#003366]"
          >
            <option value="ALL">All India (8 Regions)</option>
            {allRegions.map((r) => (
              <option key={r} value={r}>
                {r} Region
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split: Left Map + Right State Intelligence Drawer */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Interactive India SVG Map */}
        <div className="lg:col-span-7 rounded-[3px] border border-[#cbd5e1] bg-white p-4 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#e2e8f0]">
            <div>
              <h3 className="text-[14px] font-bold text-[#003366] uppercase tracking-wide flex items-center gap-1.5">
                <MapPin size={15} className="text-[#ff9933]" />
                Interactive State &amp; Regional Risk Map
              </h3>
              <p className="text-[11px] text-[#64748b]">
                Click any state to inspect its Regional Office load, IRI score, and active cases.
              </p>
            </div>
            {/* Color Legend */}
            <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-bold">
              {metric === 'volume' ? (
                <>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#003366]" /> 6+ Active</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#0b5cab]" /> 3–5 Active</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#38bdf8]" /> 1–2 Active</span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#dc2626]" /> High Risk / Breach</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#f59e0b]" /> Watch / Warning</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#16a34a]" /> Compliant</span>
                </>
              )}
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#f1f5f9] border border-[#cbd5e1]" /> No Active Campuses</span>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center bg-[#f8fafc] rounded-[3px] border border-[#e2e8f0] p-2">
            <svg
              viewBox="0 0 580 650"
              className="w-full max-w-[520px] h-auto select-none"
              role="img"
              aria-label="Interactive India Grievance and Institutional Risk Heatmap"
            >
              {stateAggregates.map((agg) => {
                const isSelected = agg.shape.id === activeState.shape.id
                const fill = getFillColor(agg)
                const textColor = getTextColor(agg)
                const hasData = agg.institutions.length > 0

                return (
                  <g
                    key={agg.shape.id}
                    onClick={() => setSelectedStateId(agg.shape.id)}
                    className="cursor-pointer transition-opacity hover:opacity-90"
                  >
                    <path
                      d={agg.shape.path}
                      fill={fill}
                      stroke={isSelected ? '#001730' : '#ffffff'}
                      strokeWidth={isSelected ? 3 : 1.5}
                      strokeLinejoin="round"
                    />
                    <text
                      x={agg.shape.lx}
                      y={agg.shape.ly}
                      textAnchor="middle"
                      fontSize={agg.shape.id === 'DL' || agg.shape.id === 'GA' || agg.shape.id === 'SK' ? 8 : 10}
                      fontWeight="700"
                      fill={textColor}
                      pointerEvents="none"
                    >
                      {agg.shape.abbr}
                    </text>
                    {hasData && (
                      <circle
                        cx={agg.shape.lx}
                        cy={agg.shape.ly + 11}
                        r={agg.maxIri >= 60 ? 4.5 : 3.5}
                        fill={agg.maxIri >= 60 ? '#fef08a' : '#ffffff'}
                        stroke="#002244"
                        strokeWidth={1}
                        pointerEvents="none"
                      />
                    )}
                    <title>
                      {`${agg.shape.name} (${agg.shape.region} Region): ${agg.institutions.length} institution(s), ${agg.activeCases} active cases, ${agg.overdueCases} overdue, Peak IRI ${agg.maxIri}/100`}
                    </title>
                  </g>
                )
              })}
            </svg>
          </div>
        </div>

        {/* Right: State Intelligence Drawer */}
        <div className="lg:col-span-5 rounded-[3px] border border-[#cbd5e1] bg-white p-4 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="border-b border-[#e2e8f0] pb-3 flex items-start justify-between gap-2">
              <div>
                <span className="inline-block bg-[#eef4fa] text-[#003366] text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-[#cbd5e1]">
                  {activeState.shape.region} Regional Office
                </span>
                <h3 className="text-[20px] font-black text-[#003366] mt-1 leading-tight">
                  {activeState.shape.name}
                </h3>
              </div>
              {activeState.maxIri >= 60 ? (
                <span className="bg-[#fee2e2] text-[#b91c1c] border border-[#fecaca] px-2.5 py-1 rounded text-[11px] font-bold">
                  RED · Peak IRI {activeState.maxIri}
                </span>
              ) : activeState.maxIri >= 30 ? (
                <span className="bg-[#fef3c7] text-[#b45309] border border-[#fde68a] px-2.5 py-1 rounded text-[11px] font-bold">
                  AMBER · Peak IRI {activeState.maxIri}
                </span>
              ) : activeState.institutions.length > 0 ? (
                <span className="bg-[#dcfce7] text-[#15803d] border border-[#bbf7d0] px-2.5 py-1 rounded text-[11px] font-bold">
                  GREEN · Peak IRI {activeState.maxIri}
                </span>
              ) : null}
            </div>

            {/* State KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-[3px] border border-[#e2e8f0] bg-[#f8fafc] p-2">
                <span className="text-[10px] font-bold uppercase text-[#64748b] block">Campuses</span>
                <span className="text-[20px] font-black text-[#003366] font-mono">
                  {activeState.institutions.length}
                </span>
              </div>
              <div className="rounded-[3px] border border-[#e2e8f0] bg-[#f8fafc] p-2">
                <span className="text-[10px] font-bold uppercase text-[#64748b] block">Active Cases</span>
                <span className="text-[20px] font-black text-[#0b5cab] font-mono">
                  {activeState.activeCases}
                </span>
              </div>
              <div className="rounded-[3px] border border-[#e2e8f0] bg-[#f8fafc] p-2">
                <span className="text-[10px] font-bold uppercase text-[#64748b] block">Overdue SLA</span>
                <span className={`text-[20px] font-black font-mono ${activeState.overdueCases > 0 ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}>
                  {activeState.overdueCases}
                </span>
              </div>
              <div className="rounded-[3px] border border-[#e2e8f0] bg-[#f8fafc] p-2">
                <span className="text-[10px] font-bold uppercase text-[#64748b] block">Overlaps</span>
                <span className="text-[20px] font-black text-[#7c3aed] font-mono">
                  {activeState.crossBureauLinks}
                </span>
              </div>
            </div>

            {activeState.dominantCategory ? (
              <div className="rounded-[3px] bg-[#fff7ed] border border-[#fed7aa] px-3 py-2 text-[12px] text-[#9a3412] flex items-center gap-2">
                <AlertTriangle size={14} className="text-[#ea580c] shrink-0" />
                <span>
                  Top active grievance cluster: <strong>{activeState.dominantCategory}</strong>
                </span>
              </div>
            ) : null}

            {/* Campus Breakdown */}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-2">
                Monitored Institutions in {activeState.shape.name}
              </p>
              {activeState.institutions.length === 0 ? (
                <div className="rounded-[3px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-6 text-center text-[12px] text-[#64748b]">
                  No monitored institutions with grievances currently recorded in {activeState.shape.name}.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {activeState.institutions.map((p) => {
                    const styles = TIER_STYLES[p.tier]
                    return (
                      <div
                        key={p.institution.id}
                        className={`rounded-[3px] border border-[#cbd5e1] bg-[#f8fafc] p-3 ${styles.row}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/institutions/${p.institution.id}`}
                              className="font-bold text-[13px] text-[#003366] hover:underline flex items-center gap-1"
                            >
                              <span>{p.institution.institution_name}</span>
                              <ArrowUpRight size={12} />
                            </Link>
                            <p className="text-[11px] text-[#64748b] font-mono">
                              {p.institution.aicte_permanent_id} · {p.institution.city}
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${styles.badge}`}>
                            IRI {p.iri}/100
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[#475569]">
                          <span className="flex items-center gap-1">
                            <Layers size={11} /> Active: <strong>{p.totalActive}</strong>
                          </span>
                          <span className={`flex items-center gap-1 ${p.overdueCount > 0 ? 'text-[#b91c1c] font-bold' : ''}`}>
                            <Clock size={11} /> Overdue: <strong>{p.overdueCount}</strong>
                          </span>
                          {p.dominantCategory ? (
                            <span className="text-[#64748b]">Top: {p.dominantCategory}</span>
                          ) : null}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-[#64748b]">
              Regional Officer view highlights jurisdiction hotspots
            </span>
            {(profile.role === 'SUPER_ADMIN' || profile.role === 'SENIOR_MANAGEMENT' || profile.role === 'BUREAU_HEAD') ? (
              <Link to="/iri" className="font-bold text-[#003366] hover:underline">
                Open Full IRI &amp; Inspection Dossiers →
              </Link>
            ) : null}
          </div>
        </div>
      </div>

      {/* Quick State Hotspot Strip */}
      <div className="rounded-[3px] border border-[#cbd5e1] bg-white p-3.5 shadow-xs">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b] mb-2.5 flex items-center gap-1.5">
          <ShieldAlert size={13} className="text-[#b91c1c]" />
          State Hotspot Leaderboard (Click to Inspect)
        </p>
        <div className="flex flex-wrap gap-2">
          {hotspotStates.map((s) => {
            const isActive = s.shape.id === activeState.shape.id
            const badgeStyle =
              s.maxIri >= 60
                ? 'border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c]'
                : s.maxIri >= 30
                  ? 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]'
                  : 'border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]'
            return (
              <button
                key={s.shape.id}
                type="button"
                onClick={() => setSelectedStateId(s.shape.id)}
                className={`px-3 py-1.5 rounded-[3px] border text-[12px] font-bold transition cursor-pointer flex items-center gap-2 ${
                  isActive ? 'ring-2 ring-[#003366] shadow-xs ' : ''
                }${badgeStyle}`}
              >
                <span>{s.shape.name}</span>
                <span className="font-mono text-[11px] opacity-85">
                  IRI {s.maxIri} · {s.activeCases} active
                  {s.overdueCases > 0 ? ` · ${s.overdueCases} overdue` : ''}
                </span>
                {s.maxIri < 30 ? <CheckCircle2 size={12} /> : null}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
