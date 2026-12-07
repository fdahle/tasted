<script setup>
import { ref, onMounted } from 'vue'
import { api } from '../api.js'

// An admin's lasting invite link (api/invites.js): unlike the single-use invites it works for anyone, as often
// as it's used, until it's renewed or turned off, so it's one link to keep sending around.
const url = ref(null)
const error = ref('')
const copied = ref(false)

async function run(fn) {
  error.value = ''
  try {
    url.value = (await fn()).url
  } catch (e) {
    error.value = e.message
  }
}
onMounted(() => run(() => api('/admin/invite-link')))
const create = () => run(() => api('/admin/invite-link', { method: 'POST' }))
const renew = () => confirm('Make a new link? The current one stops working.')
  && run(() => api('/admin/invite-link', { method: 'POST' }))
const turnOff = () => confirm('Turn the link off? It stops working; you can make a new one any time.')
  && run(() => api('/admin/invite-link', { method: 'DELETE' }))

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1500)
  } catch {
    prompt('Copy this:', url.value)
  }
}
const canShare = typeof navigator !== 'undefined' && !!navigator.share
const share = () => navigator.share({ title: 'Tasted', text: 'Join me on Tasted:', url: url.value }).catch(() => {})
</script>

<template>
  <div class="invite-link">
    <h4>Lasting invite link</h4>
    <p class="muted small">
      One link for everyone you invite: it works as often as it’s used, until you renew it or turn it off.
      Whoever joins through it is your friend straight away. Only send it to people you know.
    </p>
    <div v-if="url" class="row">
      <input :value="url" readonly class="grow mono" @focus="$event.target.select()" />
      <button class="btn small" @click="copy">{{ copied ? '✓ Copied' : 'Copy' }}</button>
      <button v-if="canShare" class="btn small" @click="share">Share</button>
    </div>
    <div v-if="url" class="row actions">
      <button class="link muted" @click="renew">New link</button>
      <button class="link muted" @click="turnOff">Turn off</button>
    </div>
    <button v-else class="btn small primary start" @click="create">Make a lasting link</button>
    <p v-if="error" class="error">{{ error }}</p>
  </div>
</template>

<style scoped>
.invite-link { display: flex; flex-direction: column; gap: .5rem; background: var(--soft); border-radius: .6rem; padding: .7rem; }
h4 { margin: 0; font-size: .95rem; }
.small { font-size: .8rem; margin: 0; }
.mono { font-family: ui-monospace, monospace; font-size: .8rem; }
.actions { gap: .8rem; }
.actions .link { padding: 0; font-size: .85rem; }
.start { align-self: flex-start; }
.error { margin: 0; }
</style>
