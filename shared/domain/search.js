// HowToCook (Unlicense). Only resolve paths from our bundled catalog, never caller-supplied URLs.
const https = require('node:https')
const catalog = require('./catalog.json')
const cache = new Map()
const alias = s => s.toLowerCase().replace(/西红柿/g,'番茄').replace(/马铃薯/g,'土豆').replace(/\s/g,'')

function search(keyword) {
  const q = alias(String(keyword || '').slice(0, 30))
  return catalog.map(([name, path], id) => ({ name, id, category: path.split('/')[1] }))
    .filter(r => q && alias(r.name).includes(q))
    .sort((a,b) => a.name.length - b.name.length).slice(0, 36)
}

function request(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, res => {
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error('source unavailable'))
        return
      }
      let data = ''
      res.setEncoding('utf8')
      res.on('data', chunk => {
        data += chunk
        if (data.length > 120000) req.destroy(new Error('file too large'))
      })
      res.on('end', () => resolve(data))
      res.on('error', reject)
    })
    const timeout = setTimeout(() => req.destroy(new Error('timeout')), 4200)
    req.on('error', reject)
    req.on('close', () => clearTimeout(timeout))
  })
}

function parseRecipe(md) {
  const sections = md.split(/^##\s+/m).slice(1)
  const clean = section => (section || '').split('\n').slice(1).map(s => s.trim()
    .replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1')
    .replace(/^(?:[-*+] |\d+[.、] |#+ )/,'').replace(/\*\*|\x60/g,''))
    .filter(s => s && !s.startsWith('<')).join('\n')
  const tools = clean(sections.find(s => /^必备|^原料|^食材/.test(s)))
  const amounts = clean(sections.find(s => /^计算|^用量/.test(s)))
  const steps = clean(sections.find(s => /^(操作|步骤|做法|制作)/.test(s)))
  const note = clean(sections.find(s => /^附加|^注意/.test(s)))
  if (!steps) throw new Error('No recipe steps')
  const ingredients = amounts.length > 15 ? amounts : tools
  return { ingredients: ingredients.slice(0,1800), steps: steps.slice(0,4000), note: note.slice(0,500) }
}

async function lookup(id) {
  if (!Number.isInteger(id) || !catalog[id]) return null
  const existing = cache.get(id)
  if (existing && existing.until > Date.now()) return existing.recipe
  const [name, file] = catalog[id]
  const path = file.split('/').map(encodeURIComponent).join('/')
  for (const origin of [
    'https://raw.githubusercontent.com/Anduin2017/HowToCook/master/',
    'https://cdn.jsdelivr.net/gh/Anduin2017/HowToCook@master/'
  ]) {
    try {
      const parsed = parseRecipe(await request(origin + path))
      const recipe = { name, ...parsed, source: 'HowToCook', sourceUrl: 'https://github.com/Anduin2017/HowToCook/blob/master/' + path }
      cache.set(id, { recipe, until: Date.now() + 86400000 })
      return recipe
    } catch { /* Try the mirror, then let the user write a recipe. */ }
  }
  return null
}
module.exports = { search, lookup, parseRecipe }
