// Auditoria da conta Wialon (Fase 1, v2) — corre na tua máquina, nunca imprime o token.
//
//   node --env-file=.env.local scripts/wialon-audit.mjs
//   node --env-file=.env.local scripts/wialon-audit.mjs --test-write --resource=NOME_DO_RECURSO
//
// Por omissão só LEITURA. --test-write cria e apaga o modelo "HULA_AGRO_PROBE"
// e EXIGE --resource=<nome exacto de um recurso teu> (nunca escreve em recursos de clientes).

const token = (process.env.WIALON_FLEET_TOKEN || process.env.WIALON_TOKEN || '').trim()
const host = (process.env.WIALON_FLEET_API_HOST || process.env.WIALON_API_HOST || 'https://hst-api.wialon.com').replace(/\/+$/, '')
const testWrite = process.argv.includes('--test-write')
const resourceArg = (process.argv.find((a) => a.startsWith('--resource=')) || '').slice('--resource='.length)

if (!token) { console.error('Sem token no .env.local'); process.exit(1) }
if (testWrite && !resourceArg) { console.error('--test-write exige --resource=NOME (um recurso teu).'); process.exit(1) }

async function call(svc, params, sid) {
  const url = new URL(`${host}/wialon/ajax.html`)
  url.searchParams.set('svc', svc)
  url.searchParams.set('params', JSON.stringify(params))
  if (sid) url.searchParams.set('sid', sid)
  const data = await (await fetch(url, { method: 'POST' })).json()
  if (data && typeof data === 'object' && !Array.isArray(data) && data.error) throw new Error(`erro Wialon ${data.error} em ${svc}`)
  return data
}
const search = (sid, itemsType, flags) => call('core/search_items', {
  spec: { itemsType, propName: 'sys_name', propValueMask: '*', sortType: 'sys_name' }, force: 1, flags, from: 0, to: 0,
}, sid).then((d) => d.items || [])

const results = []
async function step(name, fn) {
  try { const detail = await fn(); results.push(true); console.log(`OK     ${name}${detail ? ' — ' + detail : ''}`) }
  catch (e) { results.push(false); console.log(`FALHA  ${name} — ${e.message}`) }
}

let sid = ''
let units = []
let resources = []

await step('Autenticação (token/login)', async () => {
  const d = await call('token/login', { token, fl: 256 + 512 })
  sid = d.eid
  return `utilizador "${d.au || d.user?.nm || 'n/d'}", host ${host}`
})
if (!sid) process.exit(1)

await step('Unidades', async () => {
  units = await search(sid, 'avl_unit', 1 + 1024 + 4096 + 2097152)
  return `${units.length} unidades`
})

await step('Recursos e modelos de relatório', async () => {
  resources = await search(sid, 'avl_resource', 1 + 128 + 8192)
  return '\n      ' + resources.map((r) => `${r.nm}: ${Object.keys(r.rep || {}).length} modelos`).join('\n      ')
})

await step('Tabelas usadas nos modelos existentes', async () => {
  const count = new Map()
  for (const r of resources) for (const t of Object.values(r.rep || {})) for (const tb of t.tbl || []) count.set(tb.n, (count.get(tb.n) || 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n}×${c}`).join(', ') || 'nenhuma'
})

await step('Execução real de relatório (7 dias, até encontrar dados)', async () => {
  const now = Math.floor(Date.now() / 1000)
  const candidates = []
  for (const r of resources) for (const t of Object.values(r.rep || {})) if (t.ct === 'avl_unit') candidates.push({ r, t })
  if (!candidates.length || !units.length) throw new Error('sem modelos de unidade ou sem unidades')
  const tried = []
  for (const { r, t } of candidates.slice(0, 6)) {
    for (const u of units.slice(0, 4)) {
      try {
        const res = await call('report/exec_report', {
          reportResourceId: r.id, reportTemplateId: t.id, reportObjectId: u.id, reportObjectSecId: 0,
          interval: { from: now - 7 * 86400, to: now, flags: 0 },
        }, sid)
        const tables = res.reportResult?.tables || []
        const total = tables.reduce((s, x) => s + Number(x.rows || 0), 0)
        tried.push(`${t.n}@${u.nm}: ${tables.length} tab/${total} linhas`)
        if (total > 0) {
          const first = tables.find((x) => x.rows > 0)
          const rows = await call('report/get_result_rows', { tableIndex: tables.indexOf(first), indexFrom: 0, indexTo: 0 }, sid)
          await call('report/cleanup_result', {}, sid)
          return `modelo "${t.n}" em "${u.nm}": ${tables.length} tabelas, ${total} linhas; get_result_rows devolveu ${Array.isArray(rows) ? rows.length : 0} linha(s)`
        }
      } catch (e) { tried.push(`${t.n}@${u.nm}: ${e.message}`) }
      await call('report/cleanup_result', {}, sid).catch(() => {})
    }
  }
  throw new Error('nenhuma combinação devolveu linhas. Tentadas: ' + tried.join(' | '))
})

if (testWrite) {
  const resource = resources.find((r) => r.nm === resourceArg)
  const sample = resources.flatMap((r) => Object.values(r.rep || {}))[0]
  console.log('\nEstrutura de um modelo existente (para clonar):', sample ? JSON.stringify(sample).slice(0, 700) : 'n/d')
  const sch = { f1: 0, f2: 0, t1: 0, t2: 0, m: 0, y: 0, w: 0 }
  const variants = [
    ['A: tabela unit_trips com colunas', {
      n: 'HULA_AGRO_PROBE', ct: 'avl_unit', p: '',
      tbl: [{ n: 'unit_trips', l: 'Viagens', c: 'time_begin,time_end,duration_ival,mileage', cl: 'Início,Fim,Duração,Distância', cp: '[]', s: '', sl: '', sp: '', sch, f: 0 }],
    }],
  ]
  if (sample && Array.isArray(sample.tbl) && sample.tbl.length) {
    variants.push(['B: clone da estrutura de um modelo existente', { n: 'HULA_AGRO_PROBE', ct: sample.ct, p: sample.p || '', tbl: sample.tbl }])
  }
  for (const [label, body] of variants) {
    await step(`Criar modelo (${label}) em "${resourceArg}"`, async () => {
      if (!resource) throw new Error('recurso não encontrado; nomes: ' + resources.map((r) => r.nm).join(', '))
      const d = await call('report/update_report', { itemId: resource.id, id: 0, callMode: 'create', ...body }, sid)
      const created = Array.isArray(d) ? d[0] : d
      const id = Array.isArray(created) ? created[0] : created?.id
      if (!id) throw new Error('resposta inesperada: ' + JSON.stringify(d).slice(0, 150))
      await call('report/update_report', { itemId: resource.id, id, callMode: 'delete' }, sid)
      return 'criado e apagado'
    })
  }
} else {
  console.log('\n(Criação de modelos não testada: usa --test-write --resource=NOME)')
}

await call('core/logout', {}, sid).catch(() => {})
console.log(`\n${results.filter(Boolean).length}/${results.length} verificações OK`)