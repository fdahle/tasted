<script setup>
import { me, dismissEmailNudge } from '../session.js'

// On the home page, for accounts without a confirmed email: new accounts give one when signing up and see a
// reminder until they've clicked the link; accounts from before email was asked for are asked once to add one
// ("Not now" hides it for good, Settings still offers it).
</script>

<template>
  <div v-if="me.emailState === 'pending'" class="nudge card">
    <span class="grow">📬 Confirm your email: click the link we sent you (check your spam folder too).
      Not there? <router-link to="/settings" class="inline-link">Send it again in Settings</router-link>.</span>
  </div>
  <div v-else-if="me.emailState === 'none' && !me.emailNudgeOff" class="nudge card">
    <span class="grow">📧 Add an email, so you can reset a forgotten password yourself. Nothing else is ever sent to it.</span>
    <div class="row actions">
      <router-link to="/settings" class="btn small primary">Add email</router-link>
      <button class="btn small" @click="dismissEmailNudge">Not now</button>
    </div>
  </div>
</template>

<style scoped>
.nudge { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; font-size: .9rem; background: var(--soft); }
.actions { gap: .4rem; }
</style>
