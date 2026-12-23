<script setup>
import { computed, onMounted, ref } from 'vue'
import { API_BASE_URL } from '../api.js'
import {
  clearAdminSession,
  getAdminHeaders,
  getAdminSession,
} from '../adminSession.js'

const emit = defineEmits(['navigate'])
const messages = ref([])
const loading = ref(true)
const error = ref('')
const deleteError = ref('')
const notice = ref('')
const selectedMessage = ref(null)
const messageToDelete = ref(null)
const deleting = ref(false)
const updatingMessageId = ref(null)
const confirmLogoutVisible = ref(false)

const session = computed(() => getAdminSession())

async function loadMessages() {
  loading.value = true
  error.value = ''

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/messages/admin`,
      {
        headers: getAdminHeaders({ Accept: 'application/json' }),
      },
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

function formatTimestamp(value) {
  if (!value) return 'Onbekend'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Onbekend' : date.toLocaleString('nl-BE')
}

async function updateMessageStatus(message, status) {
  const id = message._id || message.id
  if (!id || !['approved', 'rejected'].includes(status)) return

  updatingMessageId.value = id
  error.value = ''
  notice.value = ''

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/messages/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: getAdminHeaders({
          Accept: 'application/json',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ status }),
      },
    )
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(result?.message || 'Berichtstatus kon niet worden aangepast.')
    }

    const updatedMessage = result?.data ?? result
    const updatedStatus = updatedMessage?.status || status
    messages.value = messages.value.map((item) =>
      (item._id || item.id) === id ? { ...item, status: updatedStatus } : item,
    )
    notice.value = 'Berichtstatus bijgewerkt.'
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : 'Berichtstatus kon niet worden aangepast.'
  } finally {
    updatingMessageId.value = null
  }
}

function requestDeleteMessage(message) {
  messageToDelete.value = message
  selectedMessage.value = null
  deleteError.value = ''
}

function cancelDeleteMessage() {
  if (!deleting.value) messageToDelete.value = null
}

async function confirmDeleteMessage() {
  const message = messageToDelete.value
  if (!message) return

  const id = message._id || message.id
  if (!id) {
    messageToDelete.value = null
    return
  }

  deleting.value = true
  deleteError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/messages/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: getAdminHeaders({ Accept: 'application/json' }),
      },
    )
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(result?.message || 'Bericht kon niet worden verwijderd.')
    }

    messages.value = messages.value.filter((item) => (item._id || item.id) !== id)
    messageToDelete.value = null
    notice.value = 'Bericht succesvol verwijderd.'
  } catch (requestError) {
    deleteError.value =
      requestError instanceof Error
        ? requestError.message
        : 'Bericht kon niet worden verwijderd.'
  } finally {
    deleting.value = false
  }
}

function logout() {
  if (session.value?.rememberMe) {
    confirmLogoutVisible.value = true
    return
  }

  confirmLogout()
}

function confirmLogout() {
  confirmLogoutVisible.value = false
  clearAdminSession()
  emit('navigate', '/admin-login')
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
       <span class="px-2 text-sm opacity-70">
        Goeiedag {{ session?.name || session?.username || 'onbekend' }}
      </span>
      <button
        class="btn btn-ghost btn-sm"
        type="button"
        @click="emit('navigate', '/admin/admins')"
      >
        Admins
      </button>
      <button class="btn btn-ghost btn-sm" type="button" @click="logout">
        Uitloggen
      </button>
    </div>

    <section class="mx-auto max-w-6xl p-4 md:p-8">
      <div class="mb-6 flex items-center justify-between gap-4">
        <div>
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
              <span
                class="badge shrink-0"
                :class="{
                  'badge-success': message.status === 'approved',
                  'badge-error': message.status === 'rejected',
                  'badge-ghost': !['approved', 'rejected'].includes(message.status),
                }"
              >
                {{ message.status || 'status onbekend' }}
              </span>
            </div>
            <div class="text-sm">
              <time :datetime="message.createdAt">
                {{ formatTimestamp(message.createdAt) }}
              </time>
            </div>
            <p class="line-clamp-3 whitespace-pre-wrap opacity-80">
              {{ message.text || message.message || 'Geen berichttekst' }}
            </p>
            <div class="card-actions mt-2 w-full flex-wrap items-end justify-between gap-6">
              <div class="flex gap-2">
                <button
                  class="btn btn-success btn-sm"
                  type="button"
                  :disabled="updatingMessageId !== null || message.status === 'approved'"
                  @click="updateMessageStatus(message, 'approved')"
                >
                  {{ updatingMessageId === (message._id || message.id) ? 'Bezig...' : 'Approve' }}
                </button>
                <button
                  class="btn btn-warning btn-sm"
                  type="button"
                  :disabled="updatingMessageId !== null || message.status === 'rejected'"
                  @click="updateMessageStatus(message, 'rejected')"
                >
                  Reject
                </button>
              </div>
              <div class="flex gap-2">
                <button
                  class="btn btn-ghost btn-sm"
                  type="button"
                  @click="selectedMessage = message"
                >
                  Openen
                </button>
                <button
                  class="btn btn-error btn-sm"
                  type="button"
                  @click="requestDeleteMessage(message)"
                >
                  Verwijderen
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>

    <dialog @close="selectedMessage = null" @cancel.prevent="" class="modal" :open="Boolean(selectedMessage)">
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
            @click="requestDeleteMessage(selectedMessage)"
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

    <dialog class="modal" :open="Boolean(messageToDelete)" aria-modal="true">
      <div class="modal-box">
        <h2 class="text-lg font-bold">Bericht verwijderen?</h2>
        <p class="py-4">Weet je zeker dat je dit bericht wilt verwijderen?</p>
        <div v-if="deleteError" class="alert alert-error mb-4" role="alert">
          <span>{{ deleteError }}</span>
        </div>
        <div class="modal-action">
          <button class="btn" type="button" :disabled="deleting" @click="cancelDeleteMessage">
            Annuleren
          </button>
          <button
            class="btn btn-error"
            type="button"
            :disabled="deleting"
            @click="confirmDeleteMessage"
          >
            <span v-if="deleting" class="loading loading-spinner"></span>
            {{ deleting ? 'Bezig...' : 'Verwijderen' }}
          </button>
        </div>
      </div>
      <button
        class="modal-backdrop"
        type="button"
        aria-label="Dialoog sluiten"
        :disabled="deleting"
        @click="cancelDeleteMessage"
      ></button>
    </dialog>

    <dialog class="modal" :open="confirmLogoutVisible" aria-modal="true">
      <div class="modal-box">
        <h2 class="text-lg font-bold">Uitloggen?</h2>
        <p class="py-4">Weet je zeker dat je wilt uitloggen? Je moet daarna opnieuw inloggen.</p>
        <div class="modal-action">
          <button class="btn" type="button" @click="confirmLogoutVisible = false">
            Annuleren
          </button>
          <button class="btn btn-error" type="button" @click="confirmLogout">
            Uitloggen
          </button>
        </div>
      </div>
      <button
        class="modal-backdrop"
        type="button"
        aria-label="Uitloggen annuleren"
        @click="confirmLogoutVisible = false"
      ></button>
    </dialog>
  </main>
</template>
