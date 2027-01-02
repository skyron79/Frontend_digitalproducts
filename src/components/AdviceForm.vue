<script setup>
import { computed, ref } from 'vue'
import { API_BASE_URL } from '../api.js'
import paperUrl from '../assets/Paper.png'
import logoUrl from '../assets/Toss a bottle _logo.png'
import HandwrittenText from './HandwrittenText.vue'

const emit = defineEmits(['submitted', 'back'])
const step = ref('name')
const username = ref('')
const isAnonymous = ref(false)
const text = ref('')
const submitting = ref(false)
const error = ref('')
const displayName = computed(() => isAnonymous.value
  ? 'Anoniem'
  : username.value.trim() || 'Jouw naam')
const characterCount = computed(() => text.value.length)

function continueToAdvice() {
  if (submitting.value) return

  if (!isAnonymous.value && !username.value.trim()) {
    error.value = 'Vul je naam in of kies anoniem.'
    return
  }

  error.value = ''
  step.value = 'advice'
}

function returnToName() {
  error.value = ''
  step.value = 'name'
}

async function submitAdvice() {
  if (submitting.value) return

  const trimmedUsername = isAnonymous.value
    ? 'Anonieme gebruiker'
    : username.value.trim()
  const trimmedText = text.value.trim()
  if (!trimmedText) {
    error.value = 'Schrijf je advies voordat je het verstuurt.'
    return
  }

  submitting.value = true
  error.value = ''

  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/messages`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: trimmedUsername,
        text: trimmedText,
      }),
    })
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(result?.message || 'Je advies kon niet worden verstuurd.')
    }

    emit('submitted')
  } catch (requestError) {
    error.value = requestError instanceof Error
       ? requestError.message === 'Failed to fetch'
        ? 'De server kon niet worden bereikt. Controleer je internetverbinding.'
        : requestError.message
      : 'Je advies kon niet worden verstuurd.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="advice-overlay" :aria-labelledby="`advice-${step}-title`">
    <img :src="logoUrl" alt="Toss a bottle" class="advice-logo">

    <div
      class="advice-layout"
      :class="{ 'advice-layout--name': step === 'name' }"
    >
      <form
        v-if="step === 'name'"
        class="advice-panel advice-form"
        @submit.prevent="continueToAdvice"
      >
        <h1 id="advice-name-title">Wat is je naam?</h1>

        <div class="advice-name-field">
          <label for="advice-name">Jouw naam</label>
          <input
            id="advice-name"
            v-model="username"
            autocomplete="name"
            maxlength="60"
            name="username"
            placeholder="Vul je naam in"
            :required="!isAnonymous"
            :disabled="isAnonymous"
          >
        </div>

        <fieldset class="advice-identity">
          <legend>Hoe wil je je advies ondertekenen?</legend>
          <label class="advice-anonymous-option">
            <input v-model="isAnonymous" type="checkbox" name="anonymous">
            <span>Schrijf anoniem</span>
          </label>
        </fieldset>

        <p v-if="error" class="advice-error" role="alert">{{ error }}</p>
        <div class="advice-actions">
          <button class="advice-back" type="button" @click="emit('back')">
            <span aria-hidden="true">←</span> Terug
          </button>
          <button class="advice-submit" type="submit">
            Volgende <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>

      <form
        v-else
        class="advice-panel advice-form"
        @submit.prevent="submitAdvice"
      >
        <h1 id="advice-advice-title">
          Welk advies wil je meegeven aan je jongere zelf?
        </h1>

        <div class="advice-message-label">
          <label for="advice-message">Jouw advies</label>
          <span>{{ characterCount }} / 200</span>
        </div>
        <textarea
          id="advice-message"
          v-model="text"
          maxlength="200"
          name="text"
          placeholder="Schrijf hier jouw boodschap..."
          required
          rows="5"
        ></textarea>

        <p v-if="error" class="advice-error" role="alert">{{ error }}</p>
        <p class="advice-moderation-note">
          Je advies verschijnt in de oceaan nadat het is goedgekeurd.
        </p>
        <div class="advice-actions">
          <button
            class="advice-back"
            type="button"
            :disabled="submitting"
            @click="returnToName"
          >
            <span aria-hidden="true">←</span> Terug
          </button>
          <button class="advice-submit" type="submit" :disabled="submitting">
            {{ submitting ? 'Versturen...' : 'Verstuur bericht' }}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>

      <div
        v-if="step === 'advice'"
        class="advice-paper"
        aria-label="Voorbeeld van jouw advies op papier"
      >
        <img :src="paperUrl" alt="" class="advice-paper-image">
        <div class="advice-paper-content" aria-live="polite">
          <p class="advice-paper-name">{{ displayName }}</p>
          <HandwrittenText
            v-if="text.trim()"
            :text="text.trim()"
            class="advice-paper-text"
          />
          <p v-else class="advice-paper-text">Jouw advies verschijnt hier...</p>
        </div>
      </div>
    </div>
  </section>
</template>
