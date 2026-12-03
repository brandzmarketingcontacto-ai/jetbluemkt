// Convierte dist/demo/index.html en una página de Artifact (sin doctype/html/head/body).
import fs from 'node:fs'
const dir = new URL('../../dist/demo/', import.meta.url)
const html = fs.readFileSync(new URL('index.html', dir), 'utf8')
const inline = [...html.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0])
const tags = [...inline, ...[...html.matchAll(/<(script|link)\b[^>]*\b(src|href)=[^>]*>(<\/script>)?/g)].map((m) => m[0]).filter((t) => !t.includes('icon'))]
const page = `<title>Sesiones Demo</title>
<meta name="description" content="Demo navegable de sesiones.site con datos de ejemplo">
<style>html,body{margin:0}</style>
${tags.join('\n')}
<div id="root"></div>
`
fs.writeFileSync(new URL('sesiones-demo.html', dir), page)
console.log('artifact page ok', tags.length, 'tags')
