// Collects the newest videos and the leaderboards into data.json. Anything that fails keeps its previous value.
import { readFile, writeFile } from 'node:fs/promises'
const FILE = process.env.DATA_FILE || 'data.json'
const channels = { main: 'UCs6pldEdpaiI0hh61OcWQlg', clips: 'UCDZ6s2gVNko7RBK_E5vxOEA' }
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }
const get = async url => {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0' } })
      if (!res.ok) throw Error('HTTP ' + res.status)
      return await res.text()
    } catch (e) { if (i === 2) throw e; await new Promise(r => setTimeout(r, 3000)) }
  }
}
const old = await readFile(FILE, 'utf8').then(JSON.parse).catch(() => ({}))
const data = { videos: { ...old.videos }, watch: old.watch, gifts: old.gifts }
const failed = []
const step = async (name, run) => { try { await run(); console.log('ok  ', name) } catch (e) { failed.push(name); console.log('FAIL', name, e.message) } }
const people = (list, value) => {
  const rows = list.filter(x => typeof x.name === 'string' && Number.isFinite(x[value])).slice(0, 10)
  if (!rows.length) throw Error('empty list')
  return rows
}
await Promise.all([
  ...Object.entries(channels).map(([key, id]) => step('videos ' + key, async () => {
    const xml = await get('https://www.youtube.com/feeds/videos.xml?channel_id=' + id)
    const videos = xml.split('<entry>').slice(1).map(entry => {
      const tag = n => entry.split('<' + n + '>')[1]?.split('</' + n + '>')[0] || ''
      const title = tag('title').replace(/&(amp|quot|apos|lt|gt|#\d+);/g, (_, s) => entities[s] || String.fromCodePoint(Number(s.slice(1))))
      return { id: tag('yt:videoId'), title, publishedAt: tag('published') }
    }).filter(v => /^[\w-]{11}$/.test(v.id) && v.title && Date.parse(v.publishedAt))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 8)
    if (!videos.length) throw Error('no videos')
    data.videos[key] = videos
  })),
  step('watch time', async () => {
    const list = JSON.parse(await get('https://botrix.live/api/public/leaderboard?platform=kick&user=igz'))
    data.watch = people(list, 'watchtime').map(({ name, watchtime }) => ({ name, watchtime }))
  }),
  step('gifts', async () => {
    const { gifts } = JSON.parse(await get('https://kick.com/api/v2/channels/igz/leaderboards'))
    data.gifts = people(gifts.map(g => ({ name: g.username, quantity: g.quantity })), 'quantity')
  })
])
const next = JSON.stringify(data, null, 1) + '\n'
if (next !== JSON.stringify(old, null, 1) + '\n') { await writeFile(FILE, next); console.log('data.json updated') } else console.log('no change')
if (failed.length === 4) process.exit(1)
