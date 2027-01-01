import { setupAgent } from './agente.mjs'

// Keep the engine's own chat mounted and isolate both sets of styles.
const host = document.createElement('boreal-agent')
document.body.append(host)
const ui = host.attachShadow({ mode: 'open' })
ui.innerHTML = `
<style>
  :host{color-scheme:dark;font:14px/1.55 system-ui,sans-serif;color:#eeeefa}
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  button,input,select,textarea,a{font:inherit;color:inherit;border-radius:10px}
  button,a{border:0;padding:9px 14px;background:#644bd0;color:white;cursor:pointer;font-weight:600;text-decoration:none}
  button:hover,a:hover{filter:brightness(1.18)}
  button:disabled{opacity:.5;cursor:default}
  .soft,a{background:#303143;color:#e0dcff}
  #dock{position:fixed;z-index:2147483646;top:12px;left:50%;transform:translateX(-50%);display:flex;
    align-items:center;gap:5px;background:#20202b;padding:4px;border:1px solid #49495f;
    box-shadow:0 4px 18px #0004;border-radius:24px;color:#97f2df;white-space:nowrap}
  #dock button{border-radius:22px;padding:7px 14px}
  #launch{color:#97f2df;background:transparent}
  @media(min-width:1620px){#dock{top:auto;bottom:22px;right:20px;left:auto;transform:none}}
  #skills{max-width:730px;height:auto}
  #skills section{padding:18px 24px}
  dialog{background:#15151f;color:inherit;width:min(1140px,96vw);height:min(860px,94dvh);
    border:1px solid #3f4055;border-radius:20px;padding:0;overflow:auto}
  dialog::backdrop{background:#070711bf}
  header,.spread,.tools{display:flex;align-items:center;gap:9px;flex-wrap:wrap;justify-content:space-between}
  header{position:sticky;top:0;background:#1e1e2d;padding:14px 22px;border-bottom:1px solid #39384b;z-index:1}
  header b{color:#88f1dc;letter-spacing:.08em}
  .tools{justify-content:start;margin:12px 0}
  section{padding:clamp(14px,3vw,28px);overflow-wrap:anywhere}
  #agentApproval{background:#222236;border-radius:16px;margin-top:16px}
  h2,h3{margin:0}
  small{display:block;color:#c2c3db;font-size:13px;margin:8px 0}
  .workspace,.pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:26px}
  .pair{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  label{display:block;margin:16px 0 7px;font-weight:600}
  input,select,textarea{width:100%;background:#101019;border:1px solid #45465e;padding:12px}
  textarea{resize:vertical;min-height:112px}
  #agentFiles{display:grid;gap:3px;max-height:320px;overflow:auto}
  #agentFiles button{background:#202030;text-align:left;font-weight:400;overflow-wrap:anywhere}
  #agentFiles button[aria-current=true]{background:#3f356b}
  pre,#agentLog p{white-space:pre-wrap;background:#242435;padding:13px;border-radius:10px}
  pre{max-height:350px;overflow:auto}
  #agentAfter,#agentLog .result{background:#173b36;color:#b6ffed}
  #agentBefore,#agentLog .error{background:#452733;color:#ffd4dc}
  #agentStatus{color:#a9e7ff}
  @media(max-width:720px){.workspace,.pair{grid-template-columns:minmax(0,1fr);gap:4px}header{padding:10px}header b{font-size:12px}}
</style>
<div id="dock">
  <button id="launch" aria-haspopup="dialog">✦ Agente</button>
  <button id="openSkills" aria-haspopup="dialog">Skills</button>
</div>
<dialog id="agent" aria-label="Agente local de Boreal">
  <header><b>BOREAL · AGENTE LOCAL</b><button class="soft" id="back">Volver al chat</button></header>
  <section id="loading">Preparando el explorador…</section>
</dialog>
<dialog id="skills" aria-label="Skills del chat">
  <header><b>BOREAL · SKILLS</b><button class="soft" id="exitSkills">Volver al chat</button></header>
  <section dark id="library"></section>
</dialog>`
const $ = id => ui.getElementById(id)
const dialog = $('agent')
// Some chat navigations rebuild the body after loading a saved conversation.
new MutationObserver(() => {
  if (!host.isConnected) document.body.append(host)
}).observe(document.body, {childList:true})
let sync, timer, loading
async function refresh() {
  try {
    const r = await fetch('/gestor/estado', {cache:'no-store'})
    if (!r.ok) throw Error()
    sync(await r.json())
  } catch { sync({}) }
}
async function mount() {
  const r = await fetch('/gestor')
  const panel = new DOMParser().parseFromString(await r.text(),'text/html').getElementById('agentPanel')
  if (!panel) throw Error()
  panel.hidden = false
  $('loading').replaceWith(panel)
  $('agentChange').onclick = () => window.open('/gestor','_blank','noopener')
  sync = setupAgent($)
}
$('launch').onclick = async () => {
  dialog.showModal()
  try {
    await (loading ??= mount())
    if (!dialog.open) return
    clearInterval(timer)
    timer = setInterval(refresh, 3000)
    await refresh()
  } catch {
    loading = null
    if ($('loading')) $('loading').textContent = 'No se pudo abrir el agente. Reinicia Boreal e inténtalo de nuevo.'
  }
}
$('back').onclick = () => dialog.close()
dialog.onclose = () => clearInterval(timer)

const skills = $('skills')
let library
async function openSkills(id) {
  skills.showModal()
  try {
    const {setupSkills} = await import('./skills.mjs')
    library ??= setupSkills($('library'), {chat:true,insert})
    library(id)
  } catch {
    $('library').textContent = 'No se pudo abrir la biblioteca. Reinicia Boreal y recarga la página.'
  }
}
$('openSkills').onclick = () => openSkills()
$('exitSkills').onclick = () => skills.close()
const startSkill = new URLSearchParams(location.search).get('skills')
if (startSkill) openSkills(startSkill)

function insert(text, target, notice) {
  const editor = [...document.querySelectorAll('.cm-content[contenteditable=true]')].find(el => el.getClientRects().length)
  if (!text || !editor) return notice('Comprueba el mensaje o usa Copiar para pegarlo en el chat.')
  const draft = editor.querySelector('.cm-placeholder') ? '' : editor.innerText.trim()
  const data = new DataTransfer()
  data.setData('text/plain', (draft ? '\n\n' : '') + text)
  skills.close()
  editor.focus()
  const range = document.createRange()
  range.selectNodeContents(editor)
  range.collapse(false)
  window.getSelection().removeAllRanges()
  window.getSelection().addRange(range)
  // CodeMirror updates its selection asynchronously.
  setTimeout(() => {
    if (editor.isConnected && editor.contains(document.activeElement) && window.getSelection().isCollapsed) {
      editor.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
      if (editor.innerText.includes(text.slice(0,35))) return
    }
    skills.showModal()
    notice('Revisa el borrador. Si falta la tarea, usa Copiar y pégala en el chat.')
  },80)
}
