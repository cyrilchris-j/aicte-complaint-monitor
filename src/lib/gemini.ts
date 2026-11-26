/**
 * Hybrid Gemini AI + Offline Heuristic Engine for AICTE CaseSync
 * Provides: complaint summarization, APH clause tagging, case dossiers, and show-cause notice drafting.
 * Uses Google Gemini when online with a valid AIza* VITE_AI_API_KEY, and transparently falls back
 * to a deterministic domain-tuned AICTE heuristic engine when offline or unconfigured.
 */

import { suggestCategory } from './overlap'

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']

export type AiEngineMode = 'gemini' | 'offline-heuristic'

function getValidGeminiKey(): string | null {
  const env = (typeof import.meta !== 'undefined' && import.meta.env) as Record<string, string> | undefined
  const key = env?.VITE_AI_API_KEY?.trim()
  if (!key || !key.startsWith('AIza') || key.includes(' ')) return null
  return key
}

async function callGeminiWithFallback(prompt: string): Promise<string | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null
  const key = getValidGeminiKey()
  if (!key) return null

  for (const model of GEMINI_MODELS) {
    try {
      const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${encodeURIComponent(key)}`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 1200,
          },
        }),
      })
      if (!res.ok) continue
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[]
      }
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
      if (text) return text
    } catch {
      // Try next model or offline fallback
    }
  }
  return null
}

function parseJsonSafe<T>(raw: string | null): T | null {
  if (!raw) return null
  try {
    const cleaned = raw.replace(/```json\n?|\n?```/g, '').trim()
    return JSON.parse(cleaned) as T
  } catch {
    return null
  }
}

// ─── APH Clause Database (Approval Process Handbook) ─────────────────────────
export const APH_CLAUSES = [
  { id: 'APH-6.1', title: 'Fee Regulation & Collection', description: 'Prohibits charging of capitation, unauthorized, or excess fees.' },
  { id: 'APH-6.3', title: 'Fee Refund Policy', description: 'Mandates refund of fees upon cancellation of admission.' },
  { id: 'APH-8.2', title: 'Admission Irregularities', description: 'Covers eligibility violations, seat blocking, and quota fraud.' },
  { id: 'APH-9.1', title: 'Infrastructure Standards', description: 'Minimum infrastructure and amenity requirements for approved institutions.' },
  { id: 'APH-10.1', title: 'Compliance & Show Cause', description: 'Procedure for issuing show cause notice under regulatory violation.' },
  { id: 'APH-10.4', title: 'Disciplinary Action & Penalty', description: 'Grounds for reduction of intake, withdrawal of approval.' },
  { id: 'APH-11.2', title: 'Anti-Ragging Provisions', description: 'Zero-tolerance mandate, UGC Regulation 2009, immediate FIR requirement.' },
  { id: 'APH-12.1', title: 'Faculty Qualification & Service', description: 'Minimum qualification, pay scale, and service condition requirements.' },
  { id: 'APH-13.3', title: 'Student Welfare & Grievance Cell', description: 'Mandatory student welfare officers and grievance redressal mechanism.' },
  { id: 'APH-15.1', title: 'Hostel Safety & Standards', description: 'Infrastructure, safety, and warden appointment rules for hostels.' },
  { id: 'APH-16.2', title: 'Scholarship & Financial Aid', description: 'Obligations related to scholarship disbursement and financial assistance.' },
  { id: 'APH-17.0', title: 'NAAC/NBA Accreditation Compliance', description: 'Quality standards and accreditation renewal obligations.' },
]

function extractMonetaryAmount(text: string): string | null {
  const match = text.match(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/i)
  return match ? `₹${match[1]}` : null
}

function inferUrgency(text: string, category: string): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
  const lower = text.toLowerCase()
  if (
    ['Ragging / Harassment', 'Women Safety', 'Child Safety', 'Cyber / Online Harassment'].includes(category) ||
    /(ragging|harass|assault|threat|suicide|unsafe|extort|withhold.*certificate|blackmail)/.test(lower)
  ) {
    return 'CRITICAL'
  }
  if (
    ['Fees / Financial Issues', 'Admission', 'Accreditation / Approval'].includes(category) ||
    /(capitation|unauthorized fee|refund|salary|unpaid|exam|degree|fraud)/.test(lower)
  ) {
    return 'HIGH'
  }
  if (/(delay|hostel|water|lab|wifi|maintenance)/.test(lower)) return 'MEDIUM'
  return 'LOW'
}

// ─── 1. Complaint Summarization ───────────────────────────────────────────────
export interface ComplaintSummary {
  oneLineSummary: string
  keyAllegations: string[]
  monetaryAmount: string | null
  urgencyLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  suggestedCategory: string
  suggestedSubCategory: string
  engineMode?: AiEngineMode
}

export async function summarizeComplaint(args: {
  category: string
  subject: string
  description: string
  complainantType: string
  institutionName: string
}): Promise<ComplaintSummary> {
  const prompt = `
You are an AI assistant for AICTE (All India Council for Technical Education), the Indian regulatory body for technical education. Analyze this complaint and respond ONLY with a JSON object (no markdown).

Complaint Category: ${args.category}
Subject: ${args.subject}
Description: ${args.description}
Complainant Type: ${args.complainantType}
Institution: ${args.institutionName}

Respond with this exact JSON structure:
{
  "oneLineSummary": "<25-word summary of the complaint>",
  "keyAllegations": ["<allegation 1>", "<allegation 2>", "<allegation 3>"],
  "monetaryAmount": "<amount like '₹14,500' or null if no amount mentioned>",
  "urgencyLevel": "<LOW|MEDIUM|HIGH|CRITICAL>",
  "suggestedCategory": "<best matching AICTE category>",
  "suggestedSubCategory": "<specific sub-category>"
}
`.trim()

  const live = parseJsonSafe<ComplaintSummary>(await callGeminiWithFallback(prompt))
  if (live) return { ...live, engineMode: 'gemini' }

  // Deterministic offline heuristic fallback
  const fullText = `${args.subject}. ${args.description}`
  const sentences = args.description
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15)
  const catSuggestion = suggestCategory(fullText)
  const monetaryAmount = extractMonetaryAmount(fullText)
  const urgencyLevel = inferUrgency(fullText, args.category)

  return {
    oneLineSummary: `${args.complainantType} reported ${args.category.toLowerCase()} grievance against ${args.institutionName}: ${args.subject.replace(/\.$/, '')}.`,
    keyAllegations:
      sentences.length > 0
        ? sentences.slice(0, 3)
        : [
            `Primary issue raised: ${args.subject}`,
            `Category flagged: ${args.category}`,
            monetaryAmount ? `Financial demand / dispute noted: ${monetaryAmount}` : 'Requires institutional verification and supporting records.',
          ],
    monetaryAmount,
    urgencyLevel,
    suggestedCategory: catSuggestion.confidence > 0.5 ? catSuggestion.category : args.category,
    suggestedSubCategory: `${args.category} — Compliance Review`,
    engineMode: 'offline-heuristic',
  }
}

// ─── 2. APH Clause Tagging ────────────────────────────────────────────────────
export interface AphTagResult {
  primaryClause: { id: string; title: string; relevance: string }
  additionalClauses: { id: string; title: string; relevance: string }[]
  violationSeverity: 'MINOR' | 'MODERATE' | 'SERIOUS' | 'SEVERE'
  complianceRiskNote: string
  engineMode?: AiEngineMode
}

const CATEGORY_CLAUSE_MAP: Record<string, string[]> = {
  'Fees / Financial Issues': ['APH-6.1', 'APH-6.3', 'APH-10.1'],
  Admission: ['APH-8.2', 'APH-6.3', 'APH-10.1'],
  'Ragging / Harassment': ['APH-11.2', 'APH-13.3', 'APH-10.4'],
  'Women Safety': ['APH-11.2', 'APH-13.3', 'APH-10.4'],
  'Child Safety': ['APH-11.2', 'APH-13.3', 'APH-10.4'],
  'Cyber / Online Harassment': ['APH-11.2', 'APH-13.3'],
  Infrastructure: ['APH-9.1', 'APH-10.1'],
  'Faculty / Staff Issues': ['APH-12.1', 'APH-10.1'],
  Hostel: ['APH-15.1', 'APH-13.3'],
  Scholarship: ['APH-16.2', 'APH-6.1'],
  'Accreditation / Approval': ['APH-17.0', 'APH-10.4'],
  'Student Welfare': ['APH-13.3', 'APH-10.1'],
  'Academic / Examination': ['APH-13.3', 'APH-10.1'],
}

export async function tagAphClauses(args: {
  category: string
  subject: string
  description: string
}): Promise<AphTagResult> {
  const clauseList = APH_CLAUSES.map((c) => `${c.id}: ${c.title} — ${c.description}`).join('\n')
  const prompt = `
You are a regulatory compliance expert for AICTE. Given this complaint, identify which sections of the AICTE Approval Process Handbook (APH) are potentially violated. Respond ONLY with JSON (no markdown).

Complaint Category: ${args.category}
Subject: ${args.subject}
Description: ${args.description}

Available APH Clauses:
${clauseList}

Respond with this exact JSON:
{
  "primaryClause": { "id": "<APH-X.X>", "title": "<title>", "relevance": "<why this clause applies in 1-2 sentences>" },
  "additionalClauses": [
    { "id": "<APH-X.X>", "title": "<title>", "relevance": "<why>" }
  ],
  "violationSeverity": "<MINOR|MODERATE|SERIOUS|SEVERE>",
  "complianceRiskNote": "<2 sentences on regulatory risk and recommended next step>"
}
`.trim()

  const live = parseJsonSafe<AphTagResult>(await callGeminiWithFallback(prompt))
  if (live) return { ...live, engineMode: 'gemini' }

  const ids = CATEGORY_CLAUSE_MAP[args.category] ?? ['APH-10.1', 'APH-13.3']
  const primaryDef = APH_CLAUSES.find((c) => c.id === ids[0]) ?? APH_CLAUSES[4]
  const extraDefs = ids
    .slice(1)
    .map((id) => APH_CLAUSES.find((c) => c.id === id))
    .filter((c): c is (typeof APH_CLAUSES)[number] => Boolean(c))

  const urgency = inferUrgency(`${args.subject} ${args.description}`, args.category)
  const violationSeverity: AphTagResult['violationSeverity'] =
    urgency === 'CRITICAL' ? 'SEVERE' : urgency === 'HIGH' ? 'SERIOUS' : urgency === 'MEDIUM' ? 'MODERATE' : 'MINOR'

  return {
    primaryClause: {
      id: primaryDef.id,
      title: primaryDef.title,
      relevance: `Complaint directly implicates ${primaryDef.title} (${primaryDef.description}) based on allegations concerning "${args.subject}".`,
    },
    additionalClauses: extraDefs.map((d) => ({
      id: d.id,
      title: d.title,
      relevance: d.description,
    })),
    violationSeverity,
    complianceRiskNote: `Classified as ${violationSeverity} potential non-compliance under ${primaryDef.id}. Issue para-wise explanation notice and verify supporting institutional registers before enforcement.`,
    engineMode: 'offline-heuristic',
  }
}

// ─── 3. Show Cause Notice AI Draft ────────────────────────────────────────────
export interface NoticeDraftResult {
  subject: string
  recitals: string
  directives: string
  legalBasis: string
  responseDeadlineDays: number
  engineMode?: AiEngineMode
}

export async function draftShowCauseNotice(args: {
  caseId: string
  institutionName: string
  noticeType: string
  category: string
  subject: string
  description: string
  aphClause: string
  issuingBureau: string
}): Promise<NoticeDraftResult> {
  const prompt = `
You are a senior regulatory officer at AICTE drafting an official ${args.noticeType} under the AICTE Act 1987 and Approval Process Handbook (APH) ${args.aphClause}. Draft formal, authoritative government language. Respond ONLY with JSON (no markdown).

Case Reference: ${args.caseId}
Institution: ${args.institutionName}
Issuing Bureau: ${args.issuingBureau}
Complaint Category: ${args.category}
Complaint Subject: ${args.subject}
Complaint Details: ${args.description}

Respond with this exact JSON:
{
  "subject": "<formal subject line for the notice>",
  "recitals": "<2-3 formal paragraphs: what AICTE has received/observed, quoting the complaint substance>",
  "directives": "<3 numbered specific directives the institution must comply with, citing APH ${args.aphClause}>",
  "legalBasis": "<1 paragraph citing AICTE Act 1987, APH section, and consequences of non-compliance>",
  "responseDeadlineDays": <7 or 14 or 21 as appropriate for severity>
}
`.trim()

  const live = parseJsonSafe<NoticeDraftResult>(await callGeminiWithFallback(prompt))
  if (live) return { ...live, engineMode: 'gemini' }

  const clause = APH_CLAUSES.find((c) => c.id === args.aphClause) ?? APH_CLAUSES[4]
  const urgency = inferUrgency(`${args.subject} ${args.description}`, args.category)
  const amount = extractMonetaryAmount(`${args.subject} ${args.description}`)
  const days = urgency === 'CRITICAL' ? 3 : args.noticeType.toLowerCase().includes('hearing') ? 14 : 7

  return {
    subject: `${args.noticeType} under ${clause.id} (${clause.title}) — Allegation of ${args.category}: ${args.subject} [Case #${args.caseId}]`,
    recitals: `WHEREAS, the All India Council for Technical Education (${args.issuingBureau}) is in receipt of a verified grievance registered as Case #${args.caseId} concerning ${args.institutionName} regarding "${args.subject}".\n\nAND WHEREAS, preliminary examination of the complaint indicates prima facie non-compliance with ${clause.id} (${clause.title}) of the AICTE Approval Process Handbook${amount ? `, including disputed financial demand of ${amount}` : ''}.`,
    directives: `1. Furnish para-wise factual comments along with certified institutional records, fee notifications, and committee minutes addressing "${args.subject}" under ${clause.id}.\n2. Submit authenticated copies of complainant-related registers, receipts${amount ? ` pertaining to ${amount}` : ''}, and internal Grievance Redressal Cell action taken report.\n3. Confirm corrective compliance measures or show cause why punitive action under APH 10.4 (including intake reduction or withdrawal of approval) should not be initiated.`,
    legalBasis: `Issued under Section 10 of the AICTE Act, 1987 read with ${clause.id} and ${clause.title} of the Approval Process Handbook. Failure to respond within ${days} days shall compel the Council to proceed ex-parte.`,
    responseDeadlineDays: days,
    engineMode: 'offline-heuristic',
  }
}

// ─── 4. AI Case Dossier Summary ───────────────────────────────────────────────
export interface CaseDossierSummary {
  executiveSummary: string
  keyFindings: string[]
  riskFactors: string[]
  recommendedActions: string[]
  disposalRecommendation: string
  engineMode?: AiEngineMode
}

export async function generateCaseDossier(args: {
  caseId: string
  category: string
  subject: string
  description: string
  status: string
  priority: string
  daysPending: number
  relatedCasesCount: number
  institutionName: string
  complainantType: string
  hasDocuments: boolean
  hasInstitutionResponse: boolean
}): Promise<CaseDossierSummary> {
  const prompt = `
You are an AI case officer assistant for AICTE. Generate a professional case dossier summary for an AICTE regulatory case. Respond ONLY with JSON (no markdown).

Case Reference: ${args.caseId}
Institution: ${args.institutionName}
Category: ${args.category}
Subject: ${args.subject}
Description: ${args.description}
Status: ${args.status}
Priority: ${args.priority}
Days Pending: ${args.daysPending}
Related Cases: ${args.relatedCasesCount}
Complainant Type: ${args.complainantType}
Documents Submitted: ${args.hasDocuments ? 'Yes' : 'No'}
Institution Response: ${args.hasInstitutionResponse ? 'Received' : 'Pending'}

Respond with this exact JSON:
{
  "executiveSummary": "<3-4 sentence formal summary suitable for a senior AICTE official>",
  "keyFindings": ["<finding 1>", "<finding 2>", "<finding 3>"],
  "riskFactors": ["<risk 1>", "<risk 2>"],
  "recommendedActions": ["<action 1>", "<action 2>", "<action 3>"],
  "disposalRecommendation": "<DISPOSE_SATISFIED|ESCALATE|TRANSFER|FURTHER_INQUIRY|PENALTY_RECOMMENDED> with brief reason"
}
`.trim()

  const live = parseJsonSafe<CaseDossierSummary>(await callGeminiWithFallback(prompt))
  if (live) return { ...live, engineMode: 'gemini' }

  const amount = extractMonetaryAmount(`${args.subject} ${args.description}`)
  const riskFactors: string[] = []
  if (!args.hasInstitutionResponse) riskFactors.push('Institution formal response / Action Taken Report (ATR) is still awaited.')
  if (args.relatedCasesCount > 0) riskFactors.push(`${args.relatedCasesCount} related/overlapping case(s) detected across AICTE records.`)
  if (args.daysPending > 21) riskFactors.push(`Case pending for ${args.daysPending} days — heightened SLA breach risk.`)
  if (riskFactors.length === 0) riskFactors.push('Standard regulatory turnaround risk within Citizen Charter SLA.')

  const disposalRecommendation =
    args.priority === 'CRITICAL' && !args.hasInstitutionResponse
      ? 'FURTHER_INQUIRY — Issue immediate Show Cause Notice with 3-to-7 day statutory compliance mandate.'
      : args.relatedCasesCount > 0
        ? 'FURTHER_INQUIRY — Coordinate with linked AICTE Bureau before passing final disposal order.'
        : args.hasInstitutionResponse && args.hasDocuments
          ? 'DISPOSE_SATISFIED — Verify submitted institutional records against complainant evidence prior to closure.'
          : 'FURTHER_INQUIRY — Collect pending documentation and institutional para-wise explanation.'

  return {
    executiveSummary: `Case #${args.caseId} involves a ${args.priority} priority ${args.category} complaint filed by a ${args.complainantType} against ${args.institutionName} regarding "${args.subject}". Currently at ${args.status.replaceAll('_', ' ')} (${args.daysPending} days elapsed), with ${args.hasDocuments ? 'supporting documents on record' : 'supporting evidence pending'} and ${args.hasInstitutionResponse ? 'institution explanation received' : 'institution clarification awaited'}.`,
    keyFindings: [
      `Core grievance: ${args.subject}${amount ? ` (Disputed amount: ${amount})` : ''}`,
      `Evidence status: ${args.hasDocuments ? 'Documentary proofs uploaded' : 'Awaiting documentary verification'}`,
      `Cross-Bureau footprint: ${args.relatedCasesCount} linked or overlapping complaint file(s)`,
    ],
    riskFactors,
    recommendedActions: [
      args.hasInstitutionResponse
        ? 'Cross-verify institution reply against complainant records.'
        : 'Issue formal Notice / Clarification Directive via Official Notice Studio.',
      args.relatedCasesCount > 0
        ? 'Review linked cross-bureau files in Overlap Center before unilateral disposal.'
        : 'Maintain Citizen Charter SLA tracking and log next milestone.',
      'Record final reasoned speaking order in the SHA-256 verified Case Diary.',
    ],
    disposalRecommendation,
    engineMode: 'offline-heuristic',
  }
}
