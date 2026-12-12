<script setup>
import { computed, onMounted, ref } from 'vue'
import { API_BASE_URL } from '../api.js'

const emit = defineEmits(['navigate'])
const messages = ref([])
const loading = ref(true)
const error = ref('')
const notice = ref('')
const selectedMessage = ref(null)
const keptIds = ref(new Set(JSON.parse(localStorage.getItem('digital-products-kept-messages') || '[]')))

const session = computed(() => {
  try {
    return JSON.parse(localStorage.getItem('digital-products-admin') || 'null')
  } catch {
    return null
  }
})

async function loadMessages() {
  loading.value = true
  error.value = ''

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/messages`,
      { headers: { Accept: 'application/json' } },
    )
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(result?.message || 'Berichten konden niet worden geladen.')
    }

    const data = Array.isArray(result?.data)
      ? result.data
      : Array.isArray(result)
        ? result
        : []
    messages.value = data
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : 'Berichten konden niet worden geladen.'
  } finally {
    loading.value = false
  }
}

function keepMessage(message) {
  const id = message._id || message.id
  if (!id) return

  keptIds.value.add(id)
  localStorage.setItem(
    'digital-products-kept-messages',
    JSON.stringify([...keptIds.value]),
  )
  notice.value = 'Bericht opgeslagen als behouden.'
}

async function deleteMessage(message) {
  const id = message._id || message.id
  if (!id || !window.confirm('Dit bericht verwijderen?')) return

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/messages/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    )
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(result?.message || 'Bericht kon niet worden verwijderd.')
    }

    messages.value = messages.value.filter((item) => (item._id || item.id) !== id)
    keptIds.value.delete(id)
    localStorage.setItem(
      'digital-products-kept-messages',
      JSON.stringify([...keptIds.value]),
    )
    selectedMessage.value = null
    notice.value = 'Bericht succesvol verwijderd.'
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : 'Bericht kon niet worden verwijderd.'
  }
}

function logout() {
  localStorage.removeItem('digital-products-admin')
  emit('navigate', '/admin-login')
}

function isKept(message) {
  const id = message._id || message.id
  return Boolean(id && keptIds.value.has(id))
}

onMounted(() => {
  if (!session.value) {
    emit('navigate', '/admin-login')
    return
  }
  loadMessages()
})
</script>

<template>
  <main class="min-h-screen bg-base-200">
    <div class="navbar border-b border-base-300 bg-base-100 px-4 md:px-8">
      <div class="flex-1">
        <h1 class="text-xl font-bold">Berichtenbeheer</h1>
      </div>
      <button class="btn btn-ghost btn-sm" type="button" @click="logout">
        Uitloggen
      </button>
    </div>

    <section class="mx-auto max-w-6xl p-4 md:p-8">
      <div class="mb-6 flex items-center justify-between gap-4">
        <div>
          <p class="text-sm opacity-70">Ingelogd als {{ session?.username }}</p>
          <p class="mt-1 text-2xl font-bold">{{ messages.length }} berichten</p>
        </div>
        <button class="btn btn-outline" type="button" @click="loadMessages" :disabled="loading">
          Vernieuwen
        </button>
      </div>

      <div class="alert alert-error mb-4" role="alert" v-if="error">
        <span>{{ error }}</span>
      </div>
      <div class="alert alert-success mb-4" role="status" v-if="notice">
        <span>{{ notice }}</span>
      </div>

      <div v-if="loading" class="grid place-items-center py-20">
        <span class="loading loading-spinner loading-lg"></span>
      </div>

      <div v-else-if="messages.length === 0" class="card bg-base-100 shadow">
        <div class="card-body items-center text-center">
          <h2 class="card-title">Geen berichten gevonden</h2>
          <p>Er staan momenteel geen gebruikersberichten in de database.</p>
        </div>
      </div>

      <div v-else class="grid gap-4 md:grid-cols-2">
        <article
          v-for="message in messages"
          :key="message._id || message.id"
          class="card bg-base-100 shadow"
        >
          <div class="card-body">
            <div class="flex items-start justify-between gap-3">
              <h2 class="card-title text-lg">{{ message.username || 'Anonieme gebruiker' }}</h2>
              <span v-if="isKept(message)" class="badge badge-success">Behouden</span>
            </div>
            <p class="line-clamp-3 whitespace-pre-wrap opacity-80">
              {{ message.text || message.message || 'Geen berichttekst' }}
            </p>
            <div class="card-actions mt-2 justify-end">
              <button
                class="btn btn-ghost btn-sm"
                type="button"
                @click="selectedMessage = message"
              >
                Openen
              </button>
              <button
                class="btn btn-outline btn-sm"
                type="button"
                :disabled="isKept(message)"
                @click="keepMessage(message)"
              >
                {{ isKept(message) ? 'Behouden' : 'Houden' }}
              </button>
              <button
                class="btn btn-error btn-sm"
                type="button"
                @click="deleteMessage(message)"
              >
                Verwijderen
              </button>
            </div>
          </div>
        </article>
      </div>
    </section>

    <dialog class="modal" :open="Boolean(selectedMessage)">
      <div class="modal-box">
        <h3 class="text-lg font-bold">{{ selectedMessage?.username || 'Bericht' }}</h3>
        <p class="py-4 whitespace-pre-wrap">
          {{ selectedMessage?.text || selectedMessage?.message || 'Geen berichttekst' }}
        </p>
        <div class="modal-action">
          <button class="btn" type="button" @click="selectedMessage = null">Sluiten</button>
          <button
            v-if="selectedMessage"
            class="btn btn-error"
            type="button"
            @click="deleteMessage(selectedMessage)"
          >
            Verwijderen
          </button>
        </div>
      </div>
      <button
        class="modal-backdrop"
        type="button"
        aria-label="Dialoog sluiten"
        @click="selectedMessage = null"
      ></button>
    </dialog>
  </main>
</template>
