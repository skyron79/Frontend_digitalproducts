<script setup>
import { computed, ref } from 'vue'
import { API_BASE_URL } from '../api.js'
import paperUrl from '../assets/Paper.png'

const emit = defineEmits(['submitted', 'back'])
const username = ref('')
const text = ref('')
const submitting = ref(false)
const error = ref('')
const remainingCharacters = computed(() => 280 - text.value.length)

async function submitAdvice() {
  if (submitting.value) return

  const trimmedUsername = username.value.trim()
  const trimmedText = text.value.trim()
  if (!trimmedUsername || !trimmedText) {
    error.value = 'Vul je naam en advies in.'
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
      ? requestError.message
      : 'Je advies kon niet worden verstuurd.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="advice-overlay" aria-labelledby="advice-title">
    <div class="advice-panel">
      <button class="advice-back" type="button" @click="emit('back')">
        <span aria-hidden="true">←</span> Terug
      </button>
      <h1 id="advice-title">Schrijf jouw advies</h1>
      <p class="advice-intro">
        Wat zou jij tegen je jongere zelf willen zeggen?
      </p>

      <form class="advice-form" @submit.prevent="submitAdvice">
        <label for="advice-name">Jouw naam</label>
        <input
          id="advice-name"
          v-model="username"
          autocomplete="name"
          maxlength="60"
          name="username"
          placeholder="Vul je naam in"
          required
        >

        <div class="advice-message-label">
          <label for="advice-message">Jouw advies</label>
          <span>{{ remainingCharacters }} tekens over</span>
        </div>
        <textarea
          id="advice-message"
          v-model="text"
          maxlength="280"
          name="text"
          placeholder="Schrijf hier jouw boodschap..."
          required
          rows="5"
        ></textarea>

        <p v-if="error" class="advice-error" role="alert">{{ error }}</p>
        <p class="advice-moderation-note">
          Je advies verschijnt in de oceaan nadat het is goedgekeurd.
        </p>
        <button class="advice-submit" type="submit" :disabled="submitting">
          {{ submitting ? 'Versturen...' : 'Verstuur mijn advies' }}
        </button>
      </form>
    </div>

    <div class="advice-paper" aria-label="Voorbeeld van jouw advies op papier">
      <img :src="paperUrl" alt="" class="advice-paper-image">
      <div class="advice-paper-content" aria-live="polite">
        <p class="advice-paper-name">{{ username.trim() || 'Jouw naam' }}</p>
        <p class="advice-paper-text">{{ text.trim() || 'Jouw advies verschijnt hier...' }}</p>
      </div>
    </div>
  </section>
</template>
