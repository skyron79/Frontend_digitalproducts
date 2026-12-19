<script setup>
import { computed, onMounted, ref } from 'vue'
import { API_BASE_URL } from '../api.js'
import {
  clearAdminSession,
  getAdminHeaders,
  getAdminSession,
} from '../adminSession.js'

const emit = defineEmits(['navigate'])
const admins = ref([])
const username = ref('')
const password = ref('')
const loading = ref(true)
const creating = ref(false)
const deleting = ref(false)
const error = ref('')
const deleteError = ref('')
const notice = ref('')
const session = computed(() => getAdminSession())
const adminToDelete = ref(null)
const confirmLogoutVisible = ref(false)

function getMessage(result, fallback) {
  return result?.message || result?.error || fallback
}

function getAdminList(result) {
  const data = result?.data ?? result
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.admins)) return data.admins
  return []
}

async function loadAdmins() {
  loading.value = true
  error.value = ''

  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/admin`, {
      headers: getAdminHeaders({ Accept: 'application/json' }),
    })
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(getMessage(result, 'Admins konden niet worden geladen.'))
    }

    admins.value = getAdminList(result)
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : 'Admins konden niet worden geladen.'
  } finally {
    loading.value = false
  }
}

async function createAdmin() {
  creating.value = true
  error.value = ''
  notice.value = ''

  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/admin/signup/`, {
      method: 'POST',
      headers: getAdminHeaders({
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        username: username.value,
        password: password.value,
      }),
    })
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(getMessage(result, 'Admin kon niet worden aangemaakt.'))
    }

    username.value = ''
    password.value = ''
    notice.value = 'Admin succesvol aangemaakt.'
    await loadAdmins()
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : 'Admin kon niet worden aangemaakt.'
  } finally {
    creating.value = false
  }
}

function requestDeleteAdmin(admin) {
  adminToDelete.value = admin
  deleteError.value = ''
}

function cancelDeleteAdmin() {
  if (!deleting.value) adminToDelete.value = null
}

async function confirmDeleteAdmin() {
  const admin = adminToDelete.value
  if (!admin) return

  const adminId = admin._id || admin.id
  if (!adminId) {
    adminToDelete.value = null
    return
  }

  deleting.value = true
  deleteError.value = ''
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/admin/${encodeURIComponent(adminId)}/`,
      {
        method: 'DELETE',
        headers: getAdminHeaders({ Accept: 'application/json' }),
      },
    )
    const result = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(getMessage(result, 'Admin kon niet worden verwijderd.'))
    }

    admins.value = admins.value.filter((item) => (item._id || item.id) !== adminId)
    adminToDelete.value = null
    notice.value = 'Admin succesvol verwijderd.'
  } catch (requestError) {
    deleteError.value =
      requestError instanceof Error
        ? requestError.message
        : 'Admin kon niet worden verwijderd.'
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
  loadAdmins()
})
</script>

<template>
  <main class="min-h-screen bg-base-200">
    <div class="navbar border-b border-base-300 bg-base-100 px-4 md:px-8">
      <div class="flex-1">
        <h1 class="text-xl font-bold">Adminbeheer</h1>
      </div>
       <span class="px-2 text-sm opacity-70">
        Goeiedag {{ session?.name || session?.username || 'onbekend' }}
      </span>
      <button
        class="btn btn-ghost btn-sm"
        type="button"
        @click="emit('navigate', '/admin/messages')"
      >
        Berichten
      </button>
     
      <button class="btn btn-ghost btn-sm" type="button" @click="logout">
        Uitloggen
      </button>
    </div>

    <section class="mx-auto grid max-w-6xl gap-6 p-4 md:grid-cols-[1fr_20rem] md:p-8">
      <div>
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-2xl font-bold">{{ admins.length }} admins</h2>
          <button class="btn btn-outline" type="button" @click="loadAdmins" :disabled="loading">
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
        <div v-else-if="admins.length === 0" class="card bg-base-100 shadow">
          <div class="card-body text-center">
            <h3 class="card-title justify-center">Geen admins gevonden</h3>
          </div>
        </div>
        <div v-else class="grid gap-3">
          <article v-for="admin in admins" :key="admin._id || admin.id || admin.name || admin.username" class="card bg-base-100 shadow">
            <div class="card-body py-4">
              <h3 class="card-title text-lg">{{ admin.name || admin.username || 'Admin' }}</h3>
              <div class="card-actions justify-end">
                <button
                  v-if="admin._id || admin.id"
                  class="btn btn-error btn-sm"
                  type="button"
                  @click="requestDeleteAdmin(admin)"
                >
                  Verwijderen
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>

      <aside>
        <form class="card bg-base-100 shadow" @submit.prevent="createAdmin">
          <div class="card-body gap-4">
            <h2 class="card-title">Nieuwe admin</h2>
            <label class="form-control">
              <span class="label-text mb-2">Gebruikersnaam</span>
              <input v-model="username" class="input input-bordered" type="text" required />
            </label>
            <label class="form-control">
              <span class="label-text mb-2">Paswoord</span>
              <input v-model="password" class="input input-bordered" type="password" autocomplete="new-password" required />
            </label>
            <button class="btn btn-primary" type="submit" :disabled="creating">
              <span v-if="creating" class="loading loading-spinner"></span>
              {{ creating ? 'Bezig...' : 'Admin aanmaken' }}
            </button>
          </div>
        </form>
      </aside>
    </section>

    <dialog class="modal" :open="Boolean(adminToDelete)" aria-modal="true">
      <div class="modal-box">
        <h2 class="text-lg font-bold">Admin verwijderen?</h2>
        <p class="py-4">
          Wil je admin "{{ adminToDelete?.name || adminToDelete?.username }}" echt verwijderen?
        </p>
        <div v-if="deleteError" class="alert alert-error mb-4" role="alert">
          <span>{{ deleteError }}</span>
        </div>
        <div class="modal-action">
          <button class="btn" type="button" :disabled="deleting" @click="cancelDeleteAdmin">
            Annuleren
          </button>
          <button
            class="btn btn-error"
            type="button"
            :disabled="deleting"
            @click="confirmDeleteAdmin"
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
        @click="cancelDeleteAdmin"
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
